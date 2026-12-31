import {openDB} from 'idb'
export async function consultarAudio(db,w){
 const {data,error}=await db.functions.invoke('ali-processos-audio',{body:{acao:'consultar',w}})
 if(error||!data)throw Error()
 return data
}
let banco
const abrir=()=>banco??=openDB('ali-processos-audio',1,{upgrade:db=>db.createObjectStore('partes')})
export async function guardar(i,n,parte,validade){
 const db=await abrir()
 const {blob,...info}=parte
 await db.put('partes',{...info,validade,bytes:await blob.arrayBuffer(),tipo:blob.type},[i,n])
}
export async function locais(i,apagar=false){
 const db=await abrir(),tx=db.transaction('partes','readwrite'),lista=[]
 let cursor=await tx.store.openCursor()
 while(cursor){
  const [id,n]=cursor.key
  if(Date.parse(cursor.value.validade)<=Date.now()||apagar&&id===i)await cursor.delete()
  else if(id===i){
   const {ms,marcas,final,sessao}=cursor.value
   lista.push({ms,marcas,final,sessao,n,ler:async()=>{
    const {bytes,tipo}=await db.get('partes',[i,n])
    return new Blob([bytes],{type:tipo})
   }})
  }
  cursor=await cursor.continue()
 }
 await tx.done
 return lista
}
export async function confirmado(i,n){
 const tx=(await abrir()).transaction('partes','readwrite')
 for(const k of n)tx.store.delete([i,k])
 await tx.done
}
export function hora(ms){
 return new Date(ms).toISOString().slice(11,19)
}
export function linha(b){
 return '['+hora(b.inicio)+'] '+b.marcas.map(x=>'['+x+'] ').join('')+(b.texto|| (b.texto===''?'[Sem fala]':'[Falha na transcrição]'))
}
export function wav(amostras){
 const bytes=new ArrayBuffer(44+amostras.length*2),v=new DataView(bytes)
 const tag=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)))
 tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data')
 for(const [i,n] of [[4,bytes.byteLength-8],[16,16],[20,65537],[24,16000],[28,32000],[32,1048578],[40,bytes.byteLength-44]])v.setUint32(i,n,true)
 amostras.forEach((x,i)=>v.setInt16(44+i*2,Math.min(1,Math.max(-1,x))*32767,true))
 return new Blob([bytes],{type:'audio/wav'})
}
export async function decodificar(blob){
 const ctx=new OfflineAudioContext(1,1,16000)
 const audio=await ctx.decodeAudioData(await blob.arrayBuffer())
 if(!audio.length||audio.duration>7200)throw Error()
 const mono=new Float32Array(audio.length)
 for(let c=0;c<audio.numberOfChannels;c++){
  const canal=audio.getChannelData(c)
  for(let k=0;k<mono.length;k++)mono[k]+=canal[k]/audio.numberOfChannels
 }
 return mono
}
import {ogg,conferirOpus} from './opus.ts'
const formato={codec:'opus',sampleRate:16000,numberOfChannels:1}
export async function suportaOpus(){
 try{
  return !!window.AudioData&&!!window.AudioEncoder&&(await AudioEncoder.isConfigSupported({...formato,bitrate:32000})).supported
 }catch{return false}
}
export async function comprimir(mono,limite=Math.ceil(mono.length/3)+400){
 let bitrate=32000
 for(let tentativa=0;tentativa<5;tentativa++){
  const pacotes=[]
  let falha
  const encoder=new AudioEncoder({output:c=>{
   const dados=new Uint8Array(c.byteLength)
   c.copyTo(dados);pacotes.push(dados)
  },error:e=>{falha=e}})
  try{
   encoder.configure({...formato,bitrate})
   const total=Math.ceil((mono.length+104)/320)
   const data=new Float32Array(total*320)
   data.set(mono)
   const audio=new AudioData({format:'f32',...formato,numberOfFrames:data.length,timestamp:0,data})
   encoder.encode(audio);audio.close()
   await encoder.flush()
   if(falha||pacotes.length<total)throw Error()
   const bytes=ogg(pacotes.slice(0,total),mono.length)
   if(bytes.length<=limite){
    conferirOpus(bytes)
    return new Blob([bytes],{type:'audio/ogg'})
   }
   bitrate=Math.max(6000,Math.floor(bitrate*limite/bytes.length*0.85))
  }finally{if(encoder.state!=='closed')encoder.close()}
 }
 throw Error('Tamanho')
}
// O mesmo detector opera sobre o fluxo contínuo e sobre arquivos decodificados.
export function divisor(emitir){
 let dados=new Float32Array(128000),usados=0,total=0,silencio=0
 function fechar(final){
  if(usados)emitir(dados.slice(0,usados),final)
  usados=0
  if(final)total=silencio=0
 }
 function adicionar(amostras){
  for(const x of amostras){
   dados[usados++]=x;total++
   silencio=Math.abs(x)<0.012?silencio+1:0
   if(total===960000||total>=880000&&silencio>=4800&&total%16===0)fechar(true)
   else if(usados===dados.length)fechar(false)
  }
 }
 return {adicionar,terminar:()=>fechar(true)}
}
export async function prepararArquivo(mono,tamanho){
 const fila=[]
 let quantidade=0
 const corte=divisor((dados,final)=>{
  quantidade+=dados.length
  if(final){fila.push(quantidade);quantidade=0}
 })
 corte.adicionar(mono);corte.terminar()
 if(quantidade)fila.push(quantidade)
 let inicio=0
 const prontos=[]
 for(const n of fila){
  const blob=await comprimir(mono.subarray(inicio,inicio+n),Math.floor(tamanho*n/mono.length))
  prontos.push({blob,ms:Math.ceil(n/16),marcas:[],final:true})
  inicio+=n
 }
 return prontos
}
export async function* agrupar(fila){
 let grupo=[]
 for(const [k,b] of fila.entries()){
  b.blob=await b.ler()
  grupo.push(b)
  if(b.final===false&&fila[k+1]?.sessao===b.sessao)continue
  let blob=b.blob
  if(blob.type!=='audio/ogg'){
   const partes=await Promise.all(grupo.map(p=>decodificar(p.blob)))
   const mono=new Float32Array(partes.reduce((n,a)=>n+a.length,0))
   let inicio=0
   for(const a of partes){mono.set(a,inicio);inicio+=a.length}
   blob=await comprimir(mono)
  }
  yield {blob,n:grupo[0].n,indices:grupo.map(p=>p.n),marcas:[...new Set(grupo.flatMap(p=>p.marcas))]}
  for(const p of grupo)delete p.blob
  grupo=[]
 }
}
// Um único relógio de amostras evita lacunas e sobreposição ao trocar arquivos.
// O processador não depende do contêiner padrão de MediaRecorder no Safari.
export async function captar(stream,r,mostrar,pausar,erro){
 const ctx=new AudioContext()
 const url='/mono.js'
 let no
 try{
  if(!(await AudioEncoder.isConfigSupported({...formato,bitrate:32000})).supported)throw Error()
  await ctx.audioWorklet.addModule(url)
  await ctx.resume()
  no=new AudioWorkletNode(ctx,'mono',{channelCount:1,channelCountMode:'explicit'})
  ctx.createMediaStreamSource(stream).connect(no).connect(ctx.destination)
 }catch(e){ctx.close();throw e}
 let ultimo=performance.now(),inicio=ultimo,atual=ultimo,nivel=0,fim=false,marcas=[],liberar
 const drenado=new Promise(ok=>{liberar=ok}),pendentes=[]
 let restantes=Math.round((7200000-r.tempo)*16)
 const sessao=r.proximo
 const corte=divisor((dados,final)=>{
  const ms=dados.length/16
  r.tempo+=ms
  pendentes.push(guardar(r.id,r.proximo++,{blob:wav(dados),marcas,ms,final,sessao},r.validade).catch(()=>{r.falhou=true;erro()}))
  marcas=[]
 })
 no.port.onmessage=({data})=>{
  if(!data){liberar();return}
  const parte=data.subarray(0,restantes)
  restantes-=parte.length
  corte.adicionar(parte)
  for(const x of parte)nivel=Math.max(nivel,Math.abs(x))
  const agora=performance.now()
  if(fim||agora-atual<90)return
  atual=agora
  if(nivel>0.01)ultimo=agora
  mostrar({tempo:7200000-restantes/16,nivel,silencio:agora-ultimo>=10000})
  nivel=0
  if(!restantes||agora-inicio>=7200000)pausar(true)
 }
 function ocultar(){if(document.hidden)pausar(false)}
 async function parar(){
  if(fim)return
  fim=true
  document.removeEventListener('visibilitychange',ocultar)
  window.removeEventListener('pagehide',parar)
  no.port.postMessage('fim')
  stream.getTracks().forEach(t=>t.stop())
  await Promise.race([drenado,new Promise(ok=>setTimeout(ok,250))])
  no.port.onmessage=null
  corte.terminar()
  ctx.close()
  await Promise.all(pendentes)
 }
 document.addEventListener('visibilitychange',ocultar)
 window.addEventListener('pagehide',parar)
 stream.getTracks().forEach(t=>t.onended=()=>pausar(false))
 return {parar,marcar(m){if(!marcas.includes(m))marcas.push(m)}}
}
