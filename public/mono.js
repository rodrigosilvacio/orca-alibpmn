
class Mono extends AudioWorkletProcessor {
 constructor(){
  super()
  this.fase=this.soma=this.n=0
  this.port.onmessage=()=>{this.port.postMessage(null);this.fim=true}
 }
 process([entrada]){
  if(this.fim)return false
  if(!entrada.length)return true
  const saida=[]
  for(const x of entrada[0]){
   this.soma+=x;this.n++;this.fase+=16000
   if(this.fase>=sampleRate){
    saida.push(this.soma/this.n)
    this.soma=this.n=0;this.fase-=sampleRate
   }
  }
  this.port.postMessage(Float32Array.from(saida))
  return true
 }
}
registerProcessor('mono',Mono)
