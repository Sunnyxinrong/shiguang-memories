import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RealtimeSpeech } from '../public/speech.js';

const result=(text,isFinal)=>Object.assign([{transcript:text}],{isFinal});
function fixture() {
  let now=0,id=0;const timers=new Map(),engines=[],texts=[],statuses=[];
  class Engine {
    start(){this.started=true;}
    stop(){this.stopRequested=true;}
    abort(){this.aborted=true;this.onend?.();}
    emit(...results){this.onresult?.({results});}
  }
  const speech=new RealtimeSpeech({
    createRecognition:()=>{const r=new Engine();engines.push(r);return r;},
    onText:r=>texts.push(r),onStatus:s=>statuses.push(s),
    schedule:(fn,ms)=>{timers.set(++id,{fn,time:now+ms});return id;},cancel:key=>timers.delete(key),
  });
  const next=()=>{const entry=[...timers].sort((a,b)=>a[1].time-b[1].time)[0];if(entry){timers.delete(entry[0]);now=entry[1].time;entry[1].fn();}};
  return {speech,engines,texts,statuses,next,timers};
}
test('中间结果实时更新且替换旧词，不重复追加',()=>{
  const f=fixture();f.speech.start('原先写下的话。');const e=f.engines[0];e.onstart();
  e.emit(result('我小时',false));assert.equal(f.texts.at(-1).interimText,'我小时');
  e.emit(result('我小时候',false));assert.equal(f.texts.at(-1).text,'原先写下的话。我小时候');
  e.emit(result('我小时候住在村里。',true));assert.equal(f.texts.at(-1).interimText,'');
  e.emit(result('我小时候住在村里。',true),result('外婆',false));
  assert.equal(f.texts.at(-1).text,'原先写下的话。我小时候住在村里。外婆');f.speech.dispose();
});
test('引擎自动断开后继续识别，已经转写的内容完整保留',()=>{
  const f=fixture();f.speech.start();f.engines[0].onstart();f.engines[0].emit(result('第一句。',true));f.engines[0].onend();assert.equal(f.speech.phase,'reconnecting');
  f.next();assert.equal(f.engines.length,2);f.engines[1].onstart();f.engines[1].emit(result('第二句。',true));assert.equal(f.texts.at(-1).text,'第一句。第二句。');f.speech.dispose();
});
test('停止时等待最后的识别结果，再解锁文字校对',async()=>{
  const f=fixture();f.speech.start();const e=f.engines[0];e.onstart();e.emit(result('最后一',false));
  const stopped=f.speech.stop();assert.equal(f.speech.phase,'stopping');assert.ok(e.stopRequested);
  e.emit(result('最后一句。',true));e.onend();assert.equal(await stopped,'最后一句。');assert.equal(f.speech.phase,'stopped');assert.equal(f.texts.at(-1).interimText,'');f.speech.dispose();
});
test('没有 end 事件的浏览器也能在超时后结束，不会卡住保存',async()=>{
  const f=fixture();f.speech.start();f.engines[0].onstart();f.engines[0].emit(result('已收到的文字',false));const promise=f.speech.stop();f.next();assert.equal(await promise,'已收到的文字');assert.equal(f.speech.stopping,false);f.speech.dispose();
});
test('权限拒绝后不反复申请或自动重试',()=>{
  const f=fixture();f.speech.start();f.engines[0].onerror({error:'not-allowed'});assert.equal(f.speech.phase,'error');assert.equal(f.speech.running,false);assert.match(f.statuses.at(-1).message,/权限/);f.next();assert.equal(f.engines.length,1);f.speech.dispose();
});
test('连续网络中断有重试上限，录音可独立继续',()=>{
  const f=fixture();f.speech.start();for(let i=0;i<4;i++){const e=f.engines.at(-1);e.onstart();e.onerror({error:'network'});e.onend();if(i<3)f.next();}
  assert.equal(f.engines.length,4);assert.equal(f.speech.running,false);assert.match(f.statuses.at(-1).message,/网络/);f.speech.dispose();
});
test('旧识别事件不会写进新的讲述草稿',()=>{
  const f=fixture();f.speech.start();const old=f.engines[0];old.onstart();old.emit(result('原来的话',true));f.speech.dispose();const count=f.texts.length;old.emit(result('迟到的事件',true));old.onend();assert.equal(f.texts.length,count);assert.equal(f.timers.size,0);
});
test('缺少语音 API 时给出真实兼容性提示，不显示正在转写',()=>{
  const statuses=[];const speech=new RealtimeSpeech({onStatus:s=>statuses.push(s)});speech.start();assert.equal(speech.running,false);assert.equal(speech.phase,'unsupported');assert.match(statuses.at(-1).message,/Chrome/);speech.dispose();
});
test('识别服务不响应时停止等待，并说明原声仍在',()=>{
  const f=fixture();f.speech.start();f.next();assert.equal(f.speech.phase,'error');assert.equal(f.speech.running,false);assert.match(f.statuses.at(-1).message,/没有响应/);f.speech.dispose();
});
