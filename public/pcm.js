// Integrate each input sample over output intervals; carry fractional intervals across blocks.
export class PcmResampler {
  constructor(inputRate,onChunk,chunkSize=1600) {if(inputRate<16000)throw new Error('采样率不足');this.ratio=inputRate/16000;this.onChunk=onChunk;this.chunkSize=chunkSize;this.output=[];this.sum=0;this.weight=0;}
  push(samples) {
    for(const sample of samples){let rest=1;while(rest>1e-8){const take=Math.min(rest,this.ratio-this.weight);this.sum+=sample*take;this.weight+=take;rest-=take;if(this.weight>=this.ratio-1e-8){this.output.push(Math.max(-32768,Math.min(32767,Math.round(this.sum/this.weight*32767))));this.sum=0;this.weight=0;if(this.output.length>=this.chunkSize)this.emit();}}}
  }
  emit() {if(!this.output.length)return;const data=new ArrayBuffer(this.output.length*2),view=new DataView(data);this.output.forEach((value,i)=>view.setInt16(i*2,value,true));this.output=[];this.onChunk(data);}
  flush(){if(this.weight>1e-8){this.output.push(Math.max(-32768,Math.min(32767,Math.round(this.sum/this.weight*32767))));this.weight=0;this.sum=0;}this.emit();}
}
