import WebSocket, { WebSocketServer } from 'ws';
import { gzipSync, gunzipSync } from 'node:zlib';
import { randomUUID, createHash } from 'node:crypto';
import { volcConfig, volcAvailable } from './config.mjs';

export function encodePacket(value, {audio=false,last=false} = {}) {
  const payload = gzipSync(audio ? value : Buffer.from(JSON.stringify(value)));
  const header=Buffer.from([0x11,audio ? (last ? 0x22 : 0x20) : 0x10,audio ? 0x01 : 0x11,0]);
  const size=Buffer.alloc(4);size.writeUInt32BE(payload.length);
  return Buffer.concat([header,size,payload]);
}
export function decodePacket(buffer) {
  if (buffer.length < 8 || buffer[0] >> 4 !== 1) throw new Error('INVALID_PROTOCOL');
  const type=buffer[1]>>4,flags=buffer[1]&15,serialization=buffer[2]>>4,compression=buffer[2]&15;
  let offset=(buffer[0]&15)*4;
  if(offset<4 || offset>buffer.length-4)throw new Error('INVALID_HEADER');
  if(type===15)throw new Error('PROVIDER_ERROR'); // Never forward a vendor error body or credentials.
  if(type!==9)throw new Error('INVALID_MESSAGE');
  if(flags&1)offset+=4;
  if(offset+4>buffer.length)throw new Error('INVALID_LENGTH');
  const size=buffer.readUInt32BE(offset);offset+=4;
  if(size!==buffer.length-offset || size>1024*1024)throw new Error('INVALID_LENGTH');
  let payload=buffer.subarray(offset);
  if(compression===1)payload=gunzipSync(payload,{maxOutputLength:2*1024*1024});
  else if(compression!==0)throw new Error('INVALID_COMPRESSION');
  if(serialization!==1)throw new Error('INVALID_SERIALIZATION');
  const data=JSON.parse(payload.toString('utf8'));
  return {data,last:Boolean(flags&2)};
}
export function pcmWav(pcm) {
  const b=Buffer.alloc(44);b.write('RIFF');b.writeUInt32LE(pcm.length+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);
  return Buffer.concat([b,pcm]);
}
export function recognitionRequest(uid) {
  return {user:{uid},audio:{format:'pcm',codec:'raw',rate:16000,bits:16,channel:1},request:{model_name:'bigmodel',enable_nonstream:true,enable_lid:true,show_utterances:true,result_type:'full',enable_punc:true,enable_itn:false,enable_ddc:false}};
}
export function attachSpeech(server, {store,auth,available=volcAvailable,providerConfig=volcConfig,connect=(url,options)=>new WebSocket(url,options)} = {}) {
  const wss=new WebSocketServer({noServer:true,maxPayload:16*1024,perMessageDeflate:false});
  const peers=new Set();let active=0;
  server.on('upgrade',(req,socket,head)=>{
    try {
      if(new URL(req.url,'http://localhost').pathname!=='/api/speech/live')throw Error();
      auth.checkHost(req);auth.sameOrigin(req,true);
      if(!auth.session(req))throw Error();
      if(!store.settings().asrCloudConsent || !available() || active>=2)throw Error();
      wss.handleUpgrade(req,socket,head,client=>wss.emit('connection',client));
    } catch { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); }
  });
  wss.on('connection',client=>{
    active++;peers.add(client);
    const started=Date.now(),id=randomUUID(),cfg=providerConfig();
    const headers={'X-Api-Resource-Id':cfg.resource,'X-Api-Connect-Id':id};
    if(cfg.key)headers['X-Api-Key']=cfg.key;else {headers['X-Api-App-Key']=cfg.appId;headers['X-Api-Access-Key']=cfg.accessKey;}
    let upstream,ended=false,finishing=false,ready=false,bytes=0,text='',firstTextMs=null,utterances=[],lastReply=null,finishTimer,idleTimer;
    const pcm=[];
    const send=value=>{if(client.readyState===WebSocket.OPEN)client.send(JSON.stringify(value));};
    const cleanup=()=>{if(ended)return;ended=true;active--;peers.delete(client);clearTimeout(limitTimer);clearTimeout(finishTimer);clearTimeout(idleTimer);if(upstream?.readyState===WebSocket.CONNECTING || upstream?.readyState===WebSocket.OPEN)upstream.terminate();};
    const fail=()=>{if(ended)return;send({type:'error',message:'上海话转写连接未完成，原声录音仍会保留。请检查语音凭据、服务资源和网络后重试。'});client.close(1011,'speech unavailable');cleanup();};
    const touch=()=>{clearTimeout(idleTimer);idleTimer=setTimeout(fail,35_000);idleTimer.unref?.();};
    const limitTimer=setTimeout(fail,315_000);limitTimer.unref?.();touch();
    const finish=()=>{
      if(ended)return;
      if(!bytes || !text.trim())return fail();
      try {
        const audioId=store.addAudio(pcmWav(Buffer.concat(pcm)),'audio/wav');
        const evidence={provider:'volcengine',endpoint:'bigmodel_async',resource:cfg.resource,secondPass:true,dialect:'上海话（待人工核验）',audioId,pcmSha256:createHash('sha256').update(Buffer.concat(pcm)).digest('hex'),firstTextMs,finalMs:Date.now()-started,audioMs:Math.round(bytes/32),utterances,response:lastReply};
        const transcriptId=store.addTranscript(text,evidence);
        send({type:'complete',text,transcriptId,audioId,firstTextMs,finalMs:evidence.finalMs});client.close(1000,'complete');cleanup();
      } catch {fail();}
    };
    try {upstream=connect(cfg.endpoint,{headers,handshakeTimeout:12_000,maxPayload:2*1024*1024,perMessageDeflate:false});}catch{return fail();}
    upstream.on('open',()=>{if(ended)return;upstream.send(encodePacket(recognitionRequest(id)));ready=true;send({type:'ready'});touch();});
    upstream.on('message',buffer=>{
      if(ended)return;
      try {
        const result=decodePacket(Buffer.from(buffer));
        if(result.data.code && ![1000,20000000].includes(result.data.code))throw Error();
        const value=Array.isArray(result.data.result)?result.data.result[0]:result.data.result;
        if(value && typeof value.text==='string') {
          text=value.text.slice(0,8000);utterances=Array.isArray(value.utterances)?value.utterances.slice(0,1000):[];
          lastReply={result:{text,utterances},audio_info:result.data.audio_info};
          if(text && firstTextMs===null)firstTextMs=Date.now()-started;
          send({type:'transcript',text,final:result.last});
        }
        touch();if(result.last)finish();
      } catch {fail();}
    });
    upstream.on('error',fail);upstream.on('close',()=>{if(!ended)fail();});
    client.on('message',(buffer,isBinary)=>{
      if(ended)return;
      try {
        touch();
        if(isBinary) {
          if(!ready || finishing || buffer.length%2 || buffer.length>12_800 || !buffer.length || bytes+buffer.length>9_600_000 || upstream.bufferedAmount>256*1024)throw Error();
          bytes+=buffer.length;pcm.push(Buffer.from(buffer));upstream.send(encodePacket(buffer,{audio:true}));
        } else {
          const message=JSON.parse(buffer.toString());
          if(message.type!=='finish' || !ready || finishing)throw Error();
          finishing=true;upstream.send(encodePacket(Buffer.alloc(0),{audio:true,last:true}));
          finishTimer=setTimeout(fail,20_000);finishTimer.unref?.();
        }
      }catch{fail();}
    });
    client.on('error',cleanup);client.on('close',cleanup);
  });
  return {close(){for(const client of peers)client.terminate();wss.close();}};
}
