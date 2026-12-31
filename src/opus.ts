// Ogg Opus mono. Uma página por segundo, pacotes de 20 ms, relógio de 48 kHz.
const ascii=(s:string)=>new TextEncoder().encode(s)
const tabela=Uint32Array.from({length:256},(_,i)=>{
 let x=i<<24
 for(let k=0;k<8;k++)x=(x<<1)^((x>>>31)*0x04c11db7)
 return x
})
export function ogg(pacotes:Uint8Array[],amostras:number){
 const paginas:Uint8Array[]=[]
 function pagina(tipo:number,fim:number,dados:Uint8Array[]){
  const tamanhos:number[]=[]
  let total=0
  for(const d of dados){
   total+=d.length
   let n=d.length
   while(n>=255){tamanhos.push(255);n-=255}
   tamanhos.push(n)
  }
  if(tamanhos.length>255)throw Error()
  const p=new Uint8Array(27+tamanhos.length+total),v=new DataView(p.buffer)
  p.set(ascii('OggS'));p[5]=tipo
  v.setUint32(6,fim,true);v.setUint32(14,1,true);v.setUint32(18,paginas.length,true)
  p[26]=tamanhos.length;p.set(tamanhos,27)
  let i=27+tamanhos.length
  for(const d of dados){p.set(d,i);i+=d.length}
  let crc=0
  for(const b of p)crc=(crc<<8)^tabela[(crc>>>24)^b]
  v.setUint32(22,crc,true)
  paginas.push(p)
 }
 pagina(2,0,[Uint8Array.of(...ascii('OpusHead'),1,1,56,1,128,62,0,0,0,0,0)])
 pagina(0,0,[Uint8Array.of(...ascii('OpusTags'),3,0,0,0,...ascii('Ali'),0,0,0,0)])
 for(let k=0;k<pacotes.length;k+=50){
  const ultima=k+50>=pacotes.length
  pagina(ultima?4:0,ultima?amostras*3+312:(k+50)*960,pacotes.slice(k,k+50))
 }
 const arquivo=new Uint8Array(paginas.reduce((n,p)=>n+p.length,0))
 let i=0
 for(const p of paginas){arquivo.set(p,i);i+=p.length}
 return arquivo
}
// Aceita somente o contêiner canônico e confere a duração pelo TOC de cada pacote.
export function conferirOpus(bytes:Uint8Array){
 if(bytes.length>400000)throw Error()
 const pacotes:Uint8Array[]=[]
 let fim=0
 for(let k=0,p=0;p<bytes.length;k++){
  const segmentos=bytes[p+26]
  if(!segmentos)throw Error()
  fim=new DataView(bytes.buffer,bytes.byteOffset+p,27).getUint32(6,true)
  let inicio=p+27+segmentos,n=0
  for(let j=0;j<segmentos;j++){
   const s=bytes[p+27+j]
   n+=s
   if(s===255)continue
   if(k>=2){
    const toc=bytes[inicio],config=toc>>3
    const quadro=config<12?[10,20,40,60][config%4]:config<16?[10,20][config%2]:[2.5,5,10,20][config%4]
    const quantos=[1,2,2,bytes[inicio+1]&63][toc&3]
    if(!n||n>1275||quadro*quantos!==20||toc&4)throw Error()
    pacotes.push(bytes.subarray(inicio,inicio+n))
   }
   inicio+=n;n=0
  }
  if(n||inicio>bytes.length)throw Error()
  p=inicio
 }
 const amostras=(fim-312)/3
 if(!Number.isInteger(amostras)||amostras<1||amostras>960000||Math.ceil(fim/960)!==pacotes.length)throw Error()
 const esperado=ogg(pacotes,amostras)
 if(bytes.length!==esperado.length||bytes.some((b,i)=>b!==esperado[i]))throw Error()
 return Math.ceil(amostras/16)
}
