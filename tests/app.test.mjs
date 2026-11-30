import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createApp } from '../server/index.mjs';
import { createStore } from '../server/db.mjs';
import { ruleExtract, detectTime, validateExtraction } from '../server/extractor.mjs';

let app,base,dir;
before(async()=>{dir=mkdtempSync(join(tmpdir(),'shiguang-test-'));app=createApp({dataDir:dir});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${app.server.address().port}`;});
after(async()=>{await new Promise(r=>app.server.close(r));app.store.close();rmSync(dir,{recursive:true,force:true});});
async function req(path,method='GET',body) { const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:res.status,data:await res.json()}; }

test('新讲述按发生时间插入，而不是追加到人生末尾',async()=>{
  const a=await req('/api/memories','POST',{text:'1983年，我和老伴结婚了。',dialogue:false});
  const b=await req('/api/memories','POST',{text:'1958年，奶奶带我在河边散步。',dialogue:false});
  assert.equal(a.status,201);assert.equal(b.status,201);
  const {data}=await req('/api/state');assert.deepEqual(data.stories.map(s=>s.year),[1958,1983]);
});
test('一段讲述里的不同年份可以分别归位，原始来源相同',async()=>{
  const {data,status}=await req('/api/memories','POST',{text:'1966年，我开始上学。1978年，我开始工作。',dialogue:false});
  assert.equal(status,201);const stories=data.stories.filter(s=>data.storyIds.includes(s.id));assert.equal(stories.length,2);assert.equal(stories[0].sourceId,stories[1].sourceId);assert.deepEqual(stories.map(s=>s.year),[1966,1978]);
});
test('隐私排除在故事书 API 和文字导出均生效，重新纳入后可见',async()=>{
  const secret='私密测试标记橙色海鸥';
  const {data}=await req('/api/memories','POST',{text:`1990年，${secret}。`,included:false,dialogue:false});const id=data.storyIds[0];
  const book=await req('/api/book','POST',{});assert.ok(!JSON.stringify(book.data).includes(secret));
  const exported=await(await fetch(base+'/api/export')).text();assert.ok(!exported.includes(secret));
  const state=await req('/api/state');assert.ok(state.data.stories.some(s=>s.id===id));
  await req(`/api/stories/${id}`,'PATCH',{included:true});const included=await req('/api/book','POST',{});assert.ok(JSON.stringify(included.data).includes(secret));
  await req(`/api/stories/${id}`,'PATCH',{included:false});
});
test('校对改变故事与排序，但不覆盖原始文字，数据库也禁止覆盖来源',async()=>{
  const text='1980年，我坐火车去北京。';const {data}=await req('/api/memories','POST',{text,dialogue:false});const id=data.storyIds[0];
  await req(`/api/stories/${id}`,'PATCH',{year:1972,content:'1972年，我坐火车去北京。',title:'第一次远行'});
  const {data:state}=await req('/api/state');const s=state.stories.find(s=>s.id===id);assert.equal(s.year,1972);assert.equal(s.original,text);assert.equal(s.content,'1972年，我坐火车去北京。');
  assert.throws(()=>app.store.db.prepare('UPDATE sources SET text=? WHERE id=?').run('覆盖',s.sourceId),/immutable/);
});
test('原声上传、读回与删除来源级联清除',async()=>{
  const bytes=Buffer.from('test-audio-evidence');const res=await fetch(base+'/api/audio',{method:'POST',headers:{'Content-Type':'audio/webm'},body:bytes});const audio=await res.json();assert.equal(res.status,201);
  const {data}=await req('/api/memories','POST',{audioId:audio.id,dialogue:false});assert.equal(data.storyIds.length,1);
  const read=await fetch(base+`/api/audio/${audio.id}`);assert.deepEqual(Buffer.from(await read.arrayBuffer()),bytes);
  await req(`/api/sources/${data.sourceId}`,'DELETE');assert.equal((await fetch(base+`/api/audio/${audio.id}`)).status,404);
  const state=await req('/api/state');assert.ok(!state.data.stories.some(s=>s.sourceId===data.sourceId));
});
test('问答开关关闭时不产生 AI 消息，开启时产生本地回应',async()=>{
  const a=await req('/api/memories','POST',{text:'今天我想起一个老朋友。',dialogue:false});assert.equal(a.data.response,null);
  const b=await req('/api/memories','POST',{text:'小时候我常常去看外婆。',dialogue:true});assert.equal(b.data.response.mode,'local');assert.ok(b.data.response.text.includes('什么时候'));
});
test('无时间保持未知，有出生年才按年龄推算',()=>{
  assert.equal(detectTime('我十八岁时进工厂。').year,null);
  assert.equal(detectTime('我十八岁时进工厂。',{birthYear:1950}).year,1968);
  assert.equal(detectTime('我出生于一九四九年。').year,1949);
  assert.equal(detectTime('大概1982年，我搬了家。').precision,'approximate');
  assert.equal(detectTime('七十年代，我上学。').year,1970);
});
test('模型提供无来源年份或引文时拒绝，而非默默接受',()=>{
  assert.throws(()=>validateExtraction({stories:[{quote:'我小时候上过学。',year:1966}]},'我小时候上过学。'),/UNSUPPORTED_YEAR/);
  assert.throws(()=>validateExtraction({stories:[{quote:'他是一名医生。',year:null}]},'我小时候上过学。'),/UNSUPPORTED_QUOTE/);
});
test('输入校验、跨站写入、恶意 Host、无授权 ASR 均被拦截',async()=>{
  assert.equal((await req('/api/memories','POST',{text:' '})).status,400);
  assert.equal((await req('/api/settings','PATCH',{name:''})).status,400);
  assert.equal((await req('/api/settings','PATCH',{birthYear:'1949'})).status,400);
  assert.equal((await req('/api/settings','PATCH',{cloudConsent:'true'})).status,400);
  assert.equal((await req('/api/settings','PATCH',{apiKey:'secret'})).status,400);
  const csrf=await fetch(base+'/api/settings',{method:'PATCH',headers:{Origin:'https://untrusted.invalid','Content-Type':'application/json'},body:'{"name":"bad"}'});assert.equal(csrf.status,403);
  const hostile=await new Promise((resolve,reject)=>{const r=request(base+'/api/state',{headers:{Host:'untrusted.invalid'}},res=>{res.resume();resolve(res.statusCode);});r.on('error',reject);r.end();});assert.equal(hostile,403);
  assert.equal((await fetch(base+'/api/audio',{method:'POST',headers:{'Content-Type':'text/html'},body:'bad'})).status,415);
  const recording=await fetch(base+'/api/audio',{method:'POST',headers:{'Content-Type':'audio/webm'},body:Buffer.from('consent-test')});const {id}=await recording.json();
  assert.equal((await req('/api/transcribe','POST',{audioId:id})).status,503);
});
test('SQLite 重开后保留原文与隐私设置',()=>{
  const path=mkdtempSync(join(tmpdir(),'shiguang-persist-'));let db=createStore(path);db.updateSettings({name:'测试用户'});const source=db.addSource('原话');db.addStories(source,ruleExtract('1981年，我上班了。'),false);db.close();
  db=createStore(path);assert.equal(db.settings().name,'测试用户');assert.equal(db.allStories()[0].included,false);assert.equal(db.allStories()[0].original,'原话');db.close();rmSync(path,{recursive:true,force:true});
});
test('演示数据不会混入已有用户故事',async()=>{assert.equal((await req('/api/demo','POST',{})).status,409);});
test('同一提交重试不会重复保存原文或故事，变更内容会被拒绝',async()=>{
  const input={submissionId:'test-retry-0001',text:'1986年，我学习种花。',dialogue:false};
  const a=await req('/api/memories','POST',input);const b=await req('/api/memories','POST',input);
  assert.equal(a.status,201);assert.equal(b.status,200);assert.equal(a.data.sourceId,b.data.sourceId);assert.deepEqual(a.data.storyIds,b.data.storyIds);
  assert.equal((await req('/api/memories','POST',{...input,text:'改了内容'})).status,409);
  const state=await req('/api/state');assert.equal(state.data.stories.filter(s=>s.sourceId===a.data.sourceId).length,1);
});
test('“叫什么”不会被错误当成人名',()=>{assert.deepEqual(ruleExtract('女儿问我那个地方叫什么。')[0].people,['女儿']);});
