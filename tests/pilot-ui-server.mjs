// Isolated browser QA. The speech service returns a fixed synthetic sentence, never contacts a provider.
import {EventEmitter} from 'node:events';
import {gzipSync} from 'node:zlib';
import {createApp} from '../server/index.mjs';
import {securityConfig,hashPassword} from '../server/auth.mjs';
import WebSocket from 'ws';
class SyntheticSpeech extends EventEmitter {
  constructor(){super();this.readyState=WebSocket.CONNECTING;this.bufferedAmount=0;queueMicrotask(()=>{this.readyState=WebSocket.OPEN;this.emit('open');});}
  send(packet){if(packet[1]>>4!==2)return;const final=packet[1]===0x22,text=final?'1978年，我在徐家汇工作。':'1978年，我在徐家会工作。';const payload=gzipSync(Buffer.from(JSON.stringify({result:{text,utterances:[{text,definite:final,start_time:0,end_time:1000}]}}))),size=Buffer.alloc(4);size.writeUInt32BE(payload.length);setTimeout(()=>{if(this.readyState===WebSocket.OPEN)this.emit('message',Buffer.concat([Buffer.from([0x11,final?0x92:0x90,0x11,0]),size,payload]));},20);}
  terminate(){this.readyState=WebSocket.CLOSED;this.emit('close');}
}
const security=securityConfig({APP_MODE:'pilot',HOST:'127.0.0.1',PUBLIC_ORIGIN:'http://127.0.0.1:3211',AUTH_USERNAME:'family',AUTH_PASSWORD_HASH:await hashPassword('qa-synthetic-password-123')});
const app=createApp({dataDir:'./test-results/pilot-ui-data',security,speechOptions:{available:()=>true,connect:()=>new SyntheticSpeech()}});
// Local-only, reset consent on every QA run. No production stories are loaded.
app.store.updateSettings({cloudConsent:false,asrCloudConsent:false});
app.server.listen(3211,'127.0.0.1',()=>console.log('隔离的模拟服务界面核验：http://127.0.0.1:3211（不会发送到云端）'));
process.on('SIGINT',()=>{app.speech.close();app.server.close(()=>{app.store.close();process.exit(0);});});
