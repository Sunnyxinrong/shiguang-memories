import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter,once} from 'node:events';
import {request} from 'node:http';
import {gunzipSync,gzipSync} from 'node:zlib';
import WebSocket from 'ws';
import {createApp} from '../server/index.mjs';
import {securityConfig,hashPassword} from '../server/auth.mjs';
import {encodePacket,decodePacket,recognitionRequest} from '../server/volc-speech.mjs';
import {createStore} from '../server/db.mjs';
import {encryptedBackup,restoreBackup} from '../scripts/backup-lib.mjs';
import {PcmResampler} from '../public/pcm.js';
import {parsePcmWav} from '../public/wav-speech.js';
import {characterErrors,evaluateTrials} from '../server/asr-evaluation.mjs';

const password='synthetic-test-password-001';
// Use the HTTP client when testing proxy Host headers: fetch normalizes Host.
function fetch(url,options={}) {return new Promise((resolve,reject)=>{const req=request(url,{method:options.method || 'GET',headers:options.headers},res=>{const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>{const raw=Buffer.concat(chunks).toString();resolve({status:res.statusCode,headers:new Headers(Object.entries(res.headers).map(([k,v])=>[k,Array.isArray(v)?v.join(', '):v])),json:async()=>JSON.parse(raw),text:async()=>raw});});});req.on('error',reject);req.end(options.body);});}
async function fixture(options={}){
  const dir=mkdtempSync(join(tmpdir(),'shiguang-pilot-')),origin='http://127.0.0.1:3213';
  const security=securityConfig({APP_MODE:'pilot',HOST:'127.0.0.1',PUBLIC_ORIGIN:origin,AUTH_USERNAME:'family',AUTH_PASSWORD_HASH:await hashPassword(password)});
  const app=createApp({dataDir:dir,security,...options});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${app.server.address().port}`,headers={Host:'127.0.0.1:3213',Origin:origin,'Content-Type':'application/json'};
  const login=await fetch(base+'/api/login',{method:'POST',headers,body:JSON.stringify({username:'family',password})});
  const session=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0];
  return {app,dir,base,headers,session,cookie,async close(){app.speech.close();await new Promise(r=>app.server.close(r));app.store.close();rmSync(dir,{recursive:true,force:true});}};
}
test('对外监听必须开启登录保护；公网来源必须 HTTPS，缺少口令拒绝启动',()=>{
  assert.throws(()=>securityConfig({HOST:'0.0.0.0'}),/pilot/);
  assert.throws(()=>securityConfig({APP_MODE:'pilot',HOST:'0.0.0.0',PUBLIC_ORIGIN:'http://example.com'}),/HTTPS/);
  assert.throws(()=>securityConfig({APP_MODE:'pilot',PUBLIC_ORIGIN:'https://example.com'}),/口令/);
});
test('家庭登录保护状态、原声、导出及转写；CSRF、来源和 Host 均校验，退出撤销会话',async()=>{
  const f=await fixture();try{
    for(const path of ['/api/state','/api/export','/api/audio/any','/api/speech/trials'])assert.equal((await fetch(f.base+path,{headers:f.headers})).status,401);
    assert.equal((await fetch(f.base+'/api/session',{headers:f.headers})).status,200);
    const headers={...f.headers,Cookie:f.cookie,'X-CSRF-Token':f.session.csrfToken};
    assert.equal((await fetch(f.base+'/api/state',{headers})).status,200);
    assert.equal((await fetch(f.base+'/api/settings',{method:'PATCH',headers:{...headers,'X-CSRF-Token':'wrong'},body:'{"name":"bad"}'})).status,403);
    assert.equal((await fetch(f.base+'/api/settings',{method:'PATCH',headers:{...headers,Origin:'https://evil.invalid'},body:'{"name":"bad"}'})).status,403);
    assert.equal((await fetch(f.base+'/api/settings',{method:'PATCH',headers:{...headers,Origin:''},body:'{"name":"bad"}'})).status,403);
    assert.equal((await fetch(f.base+'/api/state',{headers:{...headers,Host:'evil.invalid'}})).status,403);
    assert.equal((await fetch(f.base+'/api/settings',{method:'PATCH',headers,body:'{"name":"家人"}'})).status,200);
    const row=f.app.store.db.prepare('SELECT * FROM sessions').get();assert.ok(!JSON.stringify(row).includes(f.cookie.split('=')[1]));
    assert.equal((await fetch(f.base+'/api/logout',{method:'POST',headers,body:'{}'})).status,200);
    assert.equal((await fetch(f.base+'/api/state',{headers})).status,401);
  }finally{await f.close();}
});
test('公网登录 cookie 使用 Secure、HttpOnly、SameSite 且有失败次数限制',async()=>{
  const security=securityConfig({APP_MODE:'pilot',HOST:'0.0.0.0',PUBLIC_ORIGIN:'https://family.example.com',AUTH_USERNAME:'family',AUTH_PASSWORD_HASH:await hashPassword(password)});
  const dir=mkdtempSync(join(tmpdir(),'shiguang-auth-')),app=createApp({dataDir:dir,security});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  try{const url=`http://127.0.0.1:${app.server.address().port}/api/login`,headers={Host:'family.example.com',Origin:security.origin,'Content-Type':'application/json'};
    const ok=await fetch(url,{method:'POST',headers,body:JSON.stringify({username:'family',password})});assert.match(ok.headers.get('set-cookie'),/__Host-shiguang_session=.*HttpOnly; SameSite=Strict.*Secure/);
    for(let i=0;i<5;i++)assert.equal((await fetch(url,{method:'POST',headers,body:'{"username":"family","password":"wrong"}'})).status,401);
    assert.equal((await fetch(url,{method:'POST',headers,body:JSON.stringify({username:'family',password})})).status,429);
  }finally{app.speech.close();await new Promise(r=>app.server.close(r));app.store.close();rmSync(dir,{recursive:true,force:true});}
});
function responsePacket(text,last=false){const data=gzipSync(Buffer.from(JSON.stringify({result:{text,utterances:[{text,definite:last,start_time:0,end_time:100}]}}))),header=Buffer.from([0x11,last?0x93:0x91,0x11,0]),seq=Buffer.alloc(4),size=Buffer.alloc(4);seq.writeInt32BE(last?-2:1);size.writeUInt32BE(data.length);return Buffer.concat([header,seq,size,data]);}
export class FakeSpeech extends EventEmitter {
  constructor(){super();this.readyState=WebSocket.CONNECTING;this.bufferedAmount=0;queueMicrotask(()=>{this.readyState=WebSocket.OPEN;this.emit('open');});}
  send(packet){const type=packet[1]>>4;if(type===1){const request=JSON.parse(gunzipSync(packet.subarray(8)));assert.equal(request.request.enable_nonstream,true);assert.equal(request.audio.rate,16000);}else if(packet[1]===0x22){queueMicrotask(()=>this.emit('message',responsePacket('1978年，我在徐家汇工作。',true)));}else queueMicrotask(()=>this.emit('message',responsePacket('1978年，我在徐家会工作。')));}
  terminate(){this.readyState=WebSocket.CLOSED;this.emit('close');}
}
test('语音二进制协议解码最终修正及负序号，拒绝畸形包；上海话不伪造语言码',()=>{
  assert.equal(decodePacket(responsePacket('最终',true)).last,true);assert.equal(decodePacket(responsePacket('最终',true)).data.result.text,'最终');
  assert.equal(encodePacket(Buffer.alloc(2),{audio:true,last:true})[1],0x22);
  assert.equal(recognitionRequest('test').audio.language,undefined);
  assert.throws(()=>decodePacket(Buffer.from([1,2,3])));const bad=responsePacket('bad');bad.writeUInt32BE(1000000,8);assert.throws(()=>decodePacket(bad));
});
test('上海话 WebSocket 仅在登录和独立授权后连接；最终文字、原声和试录报告形成闭环',async()=>{
  let connects=0;const f=await fixture({speechOptions:{available:()=>true,connect:()=>{connects++;return new FakeSpeech();}}});
  try{
    const wsBase=f.base.replace('http','ws')+'/api/speech/live',headers={Host:f.headers.Host,Origin:f.headers.Origin,Cookie:f.cookie};
    async function rejected(h){const ws=new WebSocket(wsBase,{headers:h});ws.on('error',()=>{});const [,response]=await once(ws,'unexpected-response');response.resume();ws.terminate();assert.equal(response.statusCode,403);}
    await rejected(headers);assert.equal(connects,0);f.app.store.updateSettings({asrCloudConsent:true});
    await rejected({...headers,Cookie:''});await rejected({...headers,Origin:'https://evil.invalid'});assert.equal(connects,0);
    const ws=new WebSocket(wsBase,{headers});const messages=[];
    const completed=new Promise((resolve,reject)=>{ws.on('error',reject);ws.on('message',raw=>{const m=JSON.parse(raw);messages.push(m);if(m.type==='ready'){ws.send(Buffer.alloc(3200));ws.send(JSON.stringify({type:'finish'}));}if(m.type==='complete')resolve(m);if(m.type==='error')reject(Error(m.message));});});
    const result=await completed;ws.close();assert.equal(result.text,'1978年，我在徐家汇工作。');assert.ok(messages.some(m=>m.text?.includes('徐家会')));assert.equal(connects,1);
    const transcript=f.app.store.transcript(result.transcriptId);assert.equal(transcript.evidence.secondPass,true);assert.throws(()=>f.app.store.db.prepare('UPDATE transcriptions SET text=? WHERE id=?').run('覆盖',result.transcriptId),/immutable/);
    const wav=f.app.store.audio(result.audioId);assert.equal(wav.mime,'audio/wav');assert.equal(parsePcmWav(wav.data.buffer.slice(wav.data.byteOffset,wav.data.byteOffset+wav.data.byteLength)).byteLength,3200);
    const apiHeaders={...f.headers,Cookie:f.cookie,'X-CSRF-Token':f.session.csrfToken},payload={transcriptId:result.transcriptId,speaker:'sh01',region:'上海',reference:result.text,criticalTerms:['1978','徐家汇'],consent:true};
    const saved=await fetch(f.base+'/api/speech/trials',{method:'POST',headers:apiHeaders,body:JSON.stringify(payload)});assert.equal(saved.status,201);const trial=await saved.json();
    const report=await(await fetch(f.base+'/api/speech/trials',{headers:apiHeaders})).json();assert.equal(report.cer,0);assert.equal(report.criticalMatches,2);assert.equal(f.app.store.allStories().length,0);
    assert.equal((await fetch(f.base+'/api/speech/trials/'+trial.id,{method:'DELETE',headers:apiHeaders})).status,200);assert.equal(f.app.store.audio(result.audioId),undefined);assert.equal(f.app.store.transcript(result.transcriptId),null);
  }finally{await f.close();}
});
test('PCM 重采样在不同输入块大小下结果一致，WAV 校验拒绝错误采样率',()=>{
  const input=Float32Array.from({length:44100},(_,i)=>Math.sin(i/13)),a=[],b=[];const one=new PcmResampler(44100,x=>a.push(Buffer.from(x))),many=new PcmResampler(44100,x=>b.push(Buffer.from(x)));
  one.push(input);one.flush();for(let i=0;i<input.length;i+=127)many.push(input.subarray(i,i+127));many.flush();assert.equal(Buffer.concat(a).length,32000);assert.deepEqual(Buffer.concat(a),Buffer.concat(b));assert.throws(()=>parsePcmWav(new ArrayBuffer(50)),/WAV/);
});
test('CER 按实际字符编辑距离聚合，没有标注时不生成准确率',()=>{
  assert.deepEqual(characterErrors('徐家汇。','徐家会'),{edits:1,characters:3,cer:1/3});assert.equal(evaluateTrials([]).cer,null);
  const report=evaluateTrials([{speaker:'sh01',reference:'一二三四',hypothesis:'一二三五',criticalTerms:['四']},{speaker:'sh02',reference:'一',hypothesis:'一'}]);assert.equal(report.cer,1/5);assert.equal(report.speakers,2);assert.equal(report.criticalMatches,0);
});
test('在线 WAL 快照加密后可恢复原话、录音、隐私；错误口令及覆盖恢复被拒绝',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'shiguang-backup-')),data=join(dir,'data'),db=createStore(data),backupPassword='synthetic-backup-password-123';
  try{const audio=db.addAudio(Buffer.from('原声证据'),'audio/webm'),id=db.addSource('不该在备份中明文出现的标记',audio);db.addStories(id,[{year:1978,title:'测试',people:[]}],false);db.db.exec("CREATE TABLE sessions(token_hash TEXT); INSERT INTO sessions VALUES('old-session')");
    const file=join(dir,'test.sgbak');await encryptedBackup(data,file,backupPassword);assert.ok(!readFileSync(file).includes(Buffer.from('不该在备份中明文出现的标记')));
    await assert.rejects(()=>restoreBackup(file,join(dir,'wrong'),'wrong-password-long-enough'),/口令/);assert.equal(existsSync(join(dir,'wrong')),false);
    const target=join(dir,'restored');await restoreBackup(file,target,backupPassword);const restored=createStore(target);try{assert.equal(restored.allStories()[0].included,false);assert.equal(restored.source(id).text,'不该在备份中明文出现的标记');assert.deepEqual(Buffer.from(restored.audio(audio).data),Buffer.from('原声证据'));assert.equal(restored.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0);}finally{restored.close();}
    await assert.rejects(()=>restoreBackup(file,target,backupPassword),/新目录/);await assert.rejects(()=>encryptedBackup(data,file,backupPassword),/EEXIST/);
  }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
