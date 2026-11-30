import {PcmResampler} from './pcm.js';
class Recorder extends AudioWorkletProcessor {
  constructor(){super();this.sampler=new PcmResampler(sampleRate,buffer=>this.port.postMessage({type:'pcm',buffer},[buffer]));this.done=false;this.port.onmessage=event=>{if(event.data==='finish'){this.done=true;this.sampler.flush();this.port.postMessage({type:'flushed'});}};}
  process(inputs,outputs){for(const output of outputs)for(const channel of output)channel.fill(0);if(!this.done && inputs[0]?.[0])this.sampler.push(inputs[0][0]);return true;}
}
registerProcessor('shiguang-pcm',Recorder);
