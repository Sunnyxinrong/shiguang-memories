// Exercise the deployable image with synthetic data and a local CA, never real provider credentials.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {request} from 'node:https';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {hashPassword} from '../server/auth.mjs';
import {restoreBackup} from './backup-lib.mjs';

const exec=promisify(execFile),configOnly=process.argv.includes('--config-only');
const id=randomUUID(),project='shiguang-engineering-smoke-'+id.slice(0,8),base=resolve('.private','smoke'),work=join(base,'run-'+id);
// Cleanup is restricted to this run's newly created fixture directory and Compose project.
if(!work.startsWith(base+sep) || !/^shiguang-engineering-smoke-[a-f0-9]{8}$/.test(project))throw Error('不正确的测试隔离路径。');
await mkdir(work,{recursive:true,mode:0o700});
const password=randomBytes(24).toString('base64url'),backupPassword=randomBytes(32).toString('base64url'),envFile=join(work,'deploy.env');
// The temporary parent is 0700. The bind-mounted synthetic secret must be readable
// by container UID 1000 even when the host runner uses a different UID.
await writeFile(join(work,'backup-password'),backupPassword,{flag:'wx',mode:0o444});
await writeFile(envFile,`SMOKE_PASSWORD_HASH=${await hashPassword(password)}\nSMOKE_BACKUP_FILE=${join(work,'backup-password').replaceAll('\\','/')}\n`,{flag:'wx',mode:0o600});
const args=['compose','-f','tests/compose.smoke.yaml','--env-file',envFile,'--project-name',project];
const report={generatedAt:new Date().toISOString(),scope:'isolated-local-synthetic',status:'running',checks:[],engine:null};
let created=false,stage='configuration';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function docker(extra,timeout=30_000){return exec('docker',[...args,...extra],{windowsHide:true,timeout,maxBuffer:4*1024*1024});}
async function longDocker(extra){await new Promise((done,reject)=>{const child=spawn('docker',[...args,...extra],{windowsHide:true,stdio:'inherit'});child.on('error',reject);child.on('exit',code=>code===0?done():reject(new Error('Docker 操作未完成。')));});}
function passed(name){report.checks.push(name);console.log('通过：'+name);}
async function waitFor(check,seconds=45){let last;for(let i=0;i<seconds;i++){try{return await check();}catch(e){last=e;await pause(1000);}}throw last;}
let ca;
function https(path,{method='GET',headers={},body}={}){return new Promise((done,reject)=>{const req=request('https://localhost:13443'+path,{method,headers,ca,family:4,timeout:5000},res=>{const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>{const bytes=Buffer.concat(chunks);done({status:res.statusCode,headers:res.headers,bytes,json:()=>JSON.parse(bytes.toString())});});});req.on('error',reject);req.on('timeout',()=>req.destroy(new Error('HTTPS 请求超时。')));req.end(body);});}
try{
  await docker(['config','--quiet']);passed('Compose configuration');
  if(configOnly){report.status='configuration-only';console.log('仅完成配置校验，未执行容器运行验收。');}
  else {
    stage='docker-engine';
    try{report.engine=(await exec('docker',['info','--format','{{.ServerVersion}}'],{timeout:15_000,windowsHide:true})).stdout.trim();}catch{report.status='blocked';throw new Error('Docker 引擎未就绪；未执行容器验收。');}
    stage='image-and-services';await longDocker(['build','app']);created=true;await longDocker(['up','-d','--wait','--wait-timeout','90']);passed('Image build, nonroot app, service health');
    await waitFor(()=>docker(['cp','caddy:/data/caddy/pki/authorities/local/root.crt',join(work,'root.crt')]));ca=await readFile(join(work,'root.crt'));
    stage='https-auth';
    await waitFor(async()=>assert.equal((await https('/api/health')).status,200));
    for(const path of ['/api/state','/api/export','/api/audio/unknown','/api/speech/trials'])assert.equal((await https(path)).status,401);
    const origin='https://localhost:13443',inputHeaders={Origin:origin,'Content-Type':'application/json'};
    const login=await https('/api/login',{method:'POST',headers:inputHeaders,body:JSON.stringify({username:'family',password})});assert.equal(login.status,200);
    assert.match(login.headers['set-cookie'][0],/__Host-shiguang_session=.*HttpOnly; SameSite=Strict.*Secure/);
    const authHeaders={...inputHeaders,Cookie:login.headers['set-cookie'][0].split(';')[0],'X-CSRF-Token':login.json().csrfToken};
    assert.match(login.headers['strict-transport-security'],/max-age/);passed('HTTPS verified against local CA; secure session; anonymous access denied');
    assert.equal((await https('/api/settings',{method:'PATCH',headers:{...authHeaders,'X-CSRF-Token':'invalid'},body:'{"name":"bad"}'})).status,403);
    assert.equal((await https('/api/settings',{method:'PATCH',headers:{...authHeaders,Origin:'https://wrong.invalid'},body:'{"name":"bad"}'})).status,403);passed('CSRF and Origin enforcement through proxy');
    stage='evidence-and-persistence';
    const wav=Buffer.alloc(3244);wav.write('RIFF');wav.writeUInt32LE(3236,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(3200,40);
    const uploaded=await https('/api/audio',{method:'POST',headers:{...authHeaders,'Content-Type':'audio/wav'},body:wav});assert.equal(uploaded.status,201);const audioId=uploaded.json().id;
    const original='1978年，我在徐家汇工作。这是隔离的部署测试样本。';
    const saved=await https('/api/memories',{method:'POST',headers:authHeaders,body:JSON.stringify({text:original,audioId,dialogue:false,included:false,submissionId:'deploy-smoke-'+id})});assert.equal(saved.status,201);
    assert.deepEqual((await https('/api/audio/'+audioId,{headers:authHeaders})).bytes,wav);
    const book=await https('/api/book',{method:'POST',headers:authHeaders,body:'{}'});assert.ok(!book.bytes.toString().includes(original));
    await docker(['restart','app']);await waitFor(async()=>assert.equal((await https('/api/state',{headers:authHeaders})).status,200));
    const state=(await https('/api/state',{headers:authHeaders})).json();assert.equal(state.stories[0].original,original);assert.equal(state.stories[0].included,false);assert.deepEqual((await https('/api/audio/'+audioId,{headers:authHeaders})).bytes,wav);passed('Original text, audio and privacy persist across container restart');
    const runtime=await docker(['exec','-T','app','node','-e',"const fs=require('node:fs');if(process.getuid()!==1000)process.exit(1);try{fs.writeFileSync('/app/root-write-test','x');process.exit(2)}catch(e){if(e.code!=='EROFS')process.exit(3)}"]);assert.equal(runtime.stderr.trim(),'');passed('UID 1000 and read-only application root');
    stage='wss';
    await new Promise((done,reject)=>{const socket=new WebSocket('wss://localhost:13443/api/speech/live',{ca,family:4,headers:{Origin:origin,Cookie:authHeaders.Cookie},handshakeTimeout:5000});socket.on('error',()=>{});socket.on('unexpected-response',(_req,res)=>{res.resume();try{assert.equal(res.statusCode,403);done();}catch(e){reject(e);}finally{socket.terminate();}});socket.on('open',()=>{socket.terminate();reject(Error('未授权语音连接没有被拦截。'));});setTimeout(()=>{socket.terminate();reject(Error('WSS 验证超时。'));},6000).unref();});passed('WSS proxy reaches consent gate; no provider credentials or audio transmitted');
    stage='backup-and-restore';
    await docker(['exec','-T','backup','node','scripts/backup.mjs','/app/backups/smoke.sgbak']);await docker(['cp','backup:/app/backups/smoke.sgbak',join(work,'smoke.sgbak')]);
    const restored=join(work,'restored');await restoreBackup(join(work,'smoke.sgbak'),restored,backupPassword);const db=new DatabaseSync(join(restored,'shiguang.sqlite'),{readOnly:true});
    try{assert.equal(db.prepare('SELECT text FROM sources').get().text,original);assert.equal(db.prepare('SELECT included FROM stories').get().included,0);assert.deepEqual(Buffer.from(db.prepare('SELECT data FROM audio WHERE id=?').get(audioId).data),wav);assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,0);}finally{db.close();}passed('Container backup secret readable; encrypted backup restores evidence and clears sessions');
    assert.equal((await https('/api/logout',{method:'POST',headers:authHeaders,body:'{}'})).status,200);assert.equal((await https('/api/state',{headers:authHeaders})).status,401);passed('Logout revokes session through HTTPS proxy');report.status='passed';
  }
}catch(e){if(report.status!=='blocked')report.status='failed';report.failedStage=stage;console.error(report.status==='blocked'?'Docker 引擎未就绪；容器运行验收尚未执行。':'部署演练未通过，阶段：'+stage+'。请查看本机输出排查。');if(e.stderr)console.error(e.stderr.replaceAll(password,'[redacted]').replaceAll(backupPassword,'[redacted]').slice(0,2000));process.exitCode=report.status==='blocked'?2:1;}
finally{
  if(created){try{await docker(['down','--volumes','--remove-orphans'],60_000);}catch{report.cleanup='failed';process.exitCode=1;console.error('测试容器清理未完成；隔离项目名：'+project);}}
  await mkdir('reports',{recursive:true});await writeFile('reports/deployment-smoke-latest.json',JSON.stringify(report,null,2)+'\n');
  if(work.startsWith(base+sep))await rm(work,{recursive:true,force:true});
  console.log('结果：'+report.status+'；详情仅包含检查状态，见 reports/deployment-smoke-latest.json。');
}
