import {test} from 'node:test';import assert from 'node:assert/strict';
import {CloudSpeech} from '../public/cloud-speech.js';
function fixture(){const text=[],status=[],completions=[],sent=[];let released=0,stoppedTracks=0;
  const socket={readyState:1,bufferedAmount:0,send:value=>sent.push(value),close(){this.readyState=3;}};
  const node={connect(){},disconnect(){},port:{postMessage(){queueMicrotask(()=>node.port.onmessage({data:{type:'flushed'}}));}}};
  const input={connect(){},disconnect(){}},context={audioWorklet:{addModule:async()=>{}},createMediaStreamSource:()=>input,destination:{},resume:async()=>{},close:async()=>{released++;}};
  const stream={getTracks:()=>[{stop(){stoppedTracks++;}}]};
  const controller=new CloudSpeech({stream,url:'ws://fixture.invalid',createSocket:()=>socket,createContext:()=>context,createNode:()=>node,onText:v=>text.push(v),onStatus:v=>status.push(v),onComplete:v=>completions.push(v)});
  return {controller,socket,node,text,status,completions,sent,get released(){return released;},get stoppedTracks(){return stoppedTracks;},message:async value=>{await socket.onmessage({data:JSON.stringify(value)});}};
}
test('云端字幕采用完整快照替换，等待最终修正后才完成停止与保存',async()=>{
  const f=fixture();f.controller.start('手写前言。');await f.message({type:'ready'});assert.equal(f.controller.running,true);
  await f.message({type:'transcript',text:'徐家会',final:false});await f.message({type:'transcript',text:'徐家汇',final:false});assert.equal(f.text.at(-1).text,'手写前言。徐家汇');
  const stopped=f.controller.stop();assert.equal(f.controller.stopping,true);await new Promise(r=>setImmediate(r));assert.deepEqual(JSON.parse(f.sent.at(-1)),{type:'finish'});
  let resolved=false;stopped.then(()=>resolved=true);await new Promise(r=>setImmediate(r));assert.equal(resolved,false);
  await f.message({type:'complete',text:'徐家汇。',transcriptId:'fixed-evidence'});assert.equal(await stopped,'手写前言。徐家汇。');assert.equal(f.completions[0].transcriptId,'fixed-evidence');assert.equal(f.text.at(-1).interimText,'');assert.ok(f.released);assert.equal(f.stoppedTracks,0);
});
test('云端失败与销毁不会停止独立原声轨道，过期结果不污染新草稿',async()=>{
  const f=fixture();f.controller.start();await f.message({type:'ready'});f.socket.onerror();assert.equal(f.controller.running,false);assert.equal(f.status.at(-1).phase,'error');assert.equal(f.stoppedTracks,0);
  const before=f.text.length;await f.message({type:'complete',text:'失败后迟到的消息'});assert.equal(f.text.length,before);
  f.controller.dispose();const n=f.text.length;await f.message({type:'complete',text:'过期文字'});assert.equal(f.text.length,n);
});
test('连接尚未就绪便停止或失败，也会释放等待，不让保存卡住',async()=>{
  const f=fixture();f.controller.start();const stopped=f.controller.stop();f.socket.onerror();assert.equal(await stopped,'');assert.equal(f.controller.stopping,false);
});
