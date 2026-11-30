import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { extract, reply, compose, transcribe } from '../server/providers.mjs';
import { createApp } from '../server/index.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
let mock,mode='normal',requests=[],app,dir,base;
before(async()=>{
  mock=createServer(async(req,res)=>{
    const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks).toString();requests.push({url:req.url,raw,authorization:req.headers.authorization});
    res.setHeader('Content-Type','application/json');
    if(mode==='outage'){res.writeHead(503);return res.end('{}');}
    if(req.url==='/asr/audio/transcriptions')return res.end(JSON.stringify({text:'1980年，我第一次上班。'}));
    const body=JSON.parse(raw);let output;
    if(req.url==='/extract/chat/completions')output=JSON.stringify({stories:[{quote:JSON.parse(body.messages.at(-1).content).transcript,title:'第一次上班',year:mode==='invented'?1888:1980,people:[],place:null,theme:'工作岁月'}]});
    else if(req.url==='/chat/chat/completions')output='那天上班，你最记得什么？';
    else if(req.url==='/writer/chat/completions')output=JSON.stringify({chapters:JSON.parse(body.messages.at(-1).content).map(c=>({period:c.period,narrative:c.stories.map(s=>s.content).join('\n')}))});
    else {res.writeHead(404);return res.end('{}');}
    res.end(JSON.stringify({choices:[{message:{content:output}}]}));
  });
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));const address=`http://127.0.0.1:${mock.address().port}`;
  for(const kind of ['EXTRACT','CHAT','WRITER','ASR']){process.env[`${kind}_BASE_URL`]=`${address}/${kind.toLowerCase()}`;process.env[`${kind}_API_KEY`]=`test-${kind}`;process.env[`${kind}_MODEL`]=`test-model-${kind}`;}
  dir=mkdtempSync(join(tmpdir(),'shiguang-provider-'));app=createApp({dataDir:dir});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${app.server.address().port}`;
});
after(async()=>{await new Promise(r=>mock.close(r));await new Promise(r=>app.server.close(r));app.store.close();rmSync(dir,{recursive:true,force:true});});
test('独立 Provider 路径、模型、密钥生效，兼容 JSON 输出协议',async()=>{
  requests=[];const r=await extract('1980年，我第一次上班。',{},true);assert.equal(r.mode,'cloud');assert.equal(r.stories[0].year,1980);assert.equal(requests[0].url,'/extract/chat/completions');
  const body=JSON.parse(requests[0].raw);assert.equal(body.model,'test-model-EXTRACT');assert.deepEqual(body.response_format,{type:'json_object'});assert.equal(requests[0].authorization,'Bearer test-EXTRACT');
});
test('未授权时，即使配置所有模型也不发出请求',async()=>{
  requests=[];assert.equal((await extract('1980年，我第一次上班。',{},false)).mode,'local');assert.equal((await reply('今天很开心',null,[],false)).mode,'local');await assert.rejects(()=>transcribe(Buffer.from('audio'),'audio/webm',false),/ASR_UNAVAILABLE/);assert.equal(requests.length,0);
});
test('模型虚构年份或接口故障时回退到原文规则',async()=>{
  mode='invented';const unsupported=await extract('1980年，我第一次上班。',{},true);assert.equal(unsupported.mode,'local');assert.equal(unsupported.stories[0].year,1980);assert.ok(unsupported.warning);
  mode='outage';const failed=await extract('1980年，我第一次上班。',{},true);assert.equal(failed.mode,'local');assert.equal(failed.stories[0].content,'1980年，我第一次上班。');mode='normal';
});
test('对话只带调用方明确选择的会话历史，使用独立 CHAT 配置',async()=>{
  requests=[];const r=await reply('后来我去上班了',null,[{role:'user',text:'前一轮'},{role:'assistant',text:'上一问'}],true);assert.equal(r.mode,'cloud');const body=JSON.parse(requests[0].raw);assert.equal(requests[0].url,'/chat/chat/completions');assert.equal(body.messages[1].content,'前一轮');assert.equal(body.messages[2].content,'上一问');
});
test('ASR 使用 multipart 和独立模型配置',async()=>{
  requests=[];assert.equal(await transcribe(Buffer.from('test-audio'),'audio/webm',true),'1980年，我第一次上班。');assert.equal(requests[0].url,'/asr/audio/transcriptions');assert.ok(requests[0].raw.includes('test-model-ASR'));assert.ok(requests[0].raw.includes('test-audio'));
});
test('被排除的故事不会发送给云端写作模型，撤回后重新编排不带旧内容',async()=>{
  const headers={'Content-Type':'application/json'};
  const post=(path,body,method='POST')=>fetch(base+path,{method,headers,body:JSON.stringify(body)});
  await post('/api/settings',{cloudConsent:true},'PATCH');
  const allowed=await(await post('/api/memories',{text:'1980年，我第一次上班。',included:true,dialogue:false})).json();
  await post('/api/memories',{text:'1980年，绝不能进入故事书的私密标记。',included:false,dialogue:false});
  requests=[];const book=await(await post('/api/book',{})).json();const writer=requests.find(r=>r.url==='/writer/chat/completions');assert.equal(book.mode,'cloud');assert.ok(writer);assert.ok(!writer.raw.includes('私密标记'));assert.ok(!JSON.stringify(book).includes('私密标记'));
  await post(`/api/stories/${allowed.storyIds[0]}`,{included:false},'PATCH');requests=[];const empty=await(await post('/api/book',{})).json();assert.equal(empty.count,0);assert.equal(requests.length,0);
});
