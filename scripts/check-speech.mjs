// A handshake probe sends no personal recording. It is not an ASR accuracy test.
import '../server/config.mjs';
import {volcConfig,volcAvailable} from '../server/config.mjs';
import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';
if(!volcAvailable()) {console.log('尚未填写语音凭据。请在本机 .env.speech.local 配置后重试；不要在聊天里发送密钥。');process.exitCode=2;}
else {
  const config=volcConfig(),headers={'X-Api-Resource-Id':config.resource,'X-Api-Connect-Id':randomUUID()};
  if(config.key)headers['X-Api-Key']=config.key;else {headers['X-Api-App-Key']=config.appId;headers['X-Api-Access-Key']=config.accessKey;}
  await new Promise(resolve=>{const socket=new WebSocket(config.endpoint,{headers,handshakeTimeout:12_000});let complete=false;const timer=setTimeout(()=>done(false),15_000);function done(ok){if(complete)return;complete=true;clearTimeout(timer);socket.terminate();console.log(ok?'语音 WebSocket 握手通过。未发送人声；资源调用与上海话效果仍需试录核验。':'语音握手未通过。请检查凭据、资源开通情况和网络；没有输出供应商原始错误或凭据。');if(!ok)process.exitCode=1;resolve();}socket.on('open',()=>done(true));socket.on('error',()=>done(false));socket.on('unexpected-response',(_req,res)=>{res.resume();done(false);});});
}
