export class CloudSpeech {
  constructor({stream,onText=()=>{},onStatus=()=>{},onComplete=()=>{},createSocket=url=>new WebSocket(url),createContext=()=>new AudioContext(),createNode=context=>new AudioWorkletNode(context,'shiguang-pcm'),url}={}){Object.assign(this,{stream,onText,onStatus,onComplete,createSocket,createContext,createNode,url});this.running=false;this.stopping=false;this.disposed=false;this.text='';}
  status(phase,message){if(!this.disposed)this.onStatus({phase,message});}
  start(prefix='') {
    this.prefix=prefix;this.text=prefix;this.running=true;
    this.done=new Promise(resolve=>this.resolveDone=resolve);
    this.ready=new Promise(resolve=>this.resolveReady=resolve);
    this.status('starting','正在连接上海话识别，请稍等字幕就绪…');
    try {
      this.socket=this.createSocket(this.url || `${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/speech/live`);
      this.timer=setTimeout(()=>this.fail(),15_000);
      this.socket.onmessage=async event=>{
        if(this.disposed || this.completed)return;
        try {
          const message=JSON.parse(event.data);
          if(message.type==='ready') {
            this.context=this.createContext();await this.context.audioWorklet.addModule('/pcm-worklet.js');
            if(this.disposed || this.completed)return this.release();
            this.node=this.createNode(this.context);this.input=this.context.createMediaStreamSource(this.stream);
            this.node.port.onmessage=event=>{if(event.data.type==='pcm'){if(this.socket.readyState===1 && this.socket.bufferedAmount<256*1024)this.socket.send(event.data.buffer);else this.fail();}if(event.data.type==='flushed')this.resolveFlushed?.();};
            this.input.connect(this.node);this.node.connect(this.context.destination);await this.context.resume();
            if(this.disposed || this.completed)return this.release();
            clearTimeout(this.timer);this.resolveReady(true);this.status('listening','正在听上海话 · 结束后还会修正最后一句');
          } else if(message.type==='transcript') {
            this.text=(this.prefix+message.text).slice(0,8000);this.onText({text:this.text,finalText:message.final?this.text:this.prefix,interimText:message.final?'':message.text});
          } else if(message.type==='complete') {
            this.text=(this.prefix+message.text).slice(0,8000);this.onText({text:this.text,finalText:this.text,interimText:''});this.onComplete(message);this.finish();
          } else if(message.type==='error')this.fail(message.message);
        }catch{this.fail();}
      };
      this.socket.onerror=()=>this.fail();this.socket.onclose=()=>{if(!this.completed)this.fail();};
    }catch{this.fail();}
  }
  async stop(){
    if(this.stopping)return this.done;if(!this.running)return this.text;
    this.stopping=true;this.status('stopping','正在等待上海话最终修正，请稍候…');
    const ready=await this.ready;
    if(!ready || this.completed)return this.done;
    this.flushDone=new Promise(resolve=>this.resolveFlushed=resolve);
    this.node.port.postMessage('finish');
    await Promise.race([this.flushDone,new Promise(resolve=>setTimeout(resolve,1000))]);
    if(this.completed)return this.done;
    if(this.socket.readyState===1)this.socket.send(JSON.stringify({type:'finish'}));else this.fail();
    clearTimeout(this.timer);this.timer=setTimeout(()=>this.fail(),22_000);
    return this.done;
  }
  release(){this.input?.disconnect();this.node?.disconnect();this.context?.close().catch(()=>{});}
  finish(){if(this.completed)return;this.completed=true;clearTimeout(this.timer);this.running=false;this.stopping=false;this.resolveReady?.(false);this.resolveDone?.(this.text);this.release();this.status('stopped','最终转写已收到，请对照原声校对人名、地点和年份。');}
  fail(message='上海话转写暂不可用。请检查语音配置、授权和网络，原声录音仍在。'){if(this.completed)return;this.finish();this.status('error',message);this.socket?.close();}
  dispose(){this.disposed=true;this.finish();this.socket?.close();}
}
