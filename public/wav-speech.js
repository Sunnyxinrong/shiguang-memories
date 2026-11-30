export function parsePcmWav(buffer) {
  const v=new DataView(buffer),tag=(offset)=>String.fromCharCode(...new Uint8Array(buffer,offset,4));
  if(buffer.byteLength<44 || tag(0)!=='RIFF' || tag(8)!=='WAVE')throw new Error('请选择 WAV 格式的实录。');
  let offset=12,format=null,pcm=null;
  while(offset+8<=buffer.byteLength){const name=tag(offset),size=v.getUint32(offset+4,true);offset+=8;if(offset+size>buffer.byteLength)throw new Error('WAV 文件不完整。');if(name==='fmt ' && size>=16)format={codec:v.getUint16(offset,true),channels:v.getUint16(offset+2,true),rate:v.getUint32(offset+4,true),bits:v.getUint16(offset+14,true)};if(name==='data')pcm=buffer.slice(offset,offset+size);offset+=size+(size%2);}
  if(!format || format.codec!==1 || format.channels!==1 || format.rate!==16000 || format.bits!==16 || !pcm?.byteLength || pcm.byteLength%2 || pcm.byteLength>9_600_000)throw new Error('试录文件需为单声道、16kHz、16bit PCM WAV，最长 5 分钟。');
  return pcm;
}
export function transcribeWav(pcm,{onText=()=>{},onStatus=()=>{}}={}) {
  return new Promise((resolve,reject)=>{
    const socket=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/speech/live`);let timer,finished=false,offset=0;
    const timeout=setTimeout(()=>end(new Error('语音服务超时，请重试。')),330_000);
    function end(error,value){if(finished)return;finished=true;clearInterval(timer);clearTimeout(timeout);socket.close();error?reject(error):resolve(value);}
    socket.onerror=()=>end(new Error('语音连接失败，请检查配置与授权。'));socket.onclose=()=>{if(!finished)end(new Error('语音连接中断，尚未获得最终结果。'));};
    socket.onmessage=event=>{try{const message=JSON.parse(event.data);if(message.type==='ready'){onStatus('已连接，正在按原速发送实录…');timer=setInterval(()=>{if(socket.bufferedAmount>256*1024)return end(new Error('网络发送过慢，请重试。'));if(offset>=pcm.byteLength){clearInterval(timer);socket.send(JSON.stringify({type:'finish'}));onStatus('正在等待最终修正…');return;}socket.send(pcm.slice(offset,offset+3200));offset+=3200;},100);}else if(message.type==='transcript')onText(message.text);else if(message.type==='complete')end(null,message);else if(message.type==='error')end(new Error(message.message));}catch{end(new Error('语音服务返回异常。'));}};
  });
}
