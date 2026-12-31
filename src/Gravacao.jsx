import {useEffect,useRef,useState} from 'react'
import {Circle,Pause,Mic,Play,Square} from 'lucide-react'
import {Button,dialogo} from './ui'
import {consultarAudio,captar,confirmado,decodificar,guardar,hora,linha,locais,agrupar,prepararArquivo,suportaOpus} from './audio'

const aviso='A OpenAI processará o áudio fora do Brasil. O Ali apaga o áudio em 30 dias.'
const formatos='MP3, MP4, M4A, WAV, WebM, OGG ou FLAC compatível com seu navegador, até 25 MB. Você também pode gravar aqui ou colar o texto.'
const falha='Não foi possível concluir. Confira sua conexão e tente novamente.'
export default function Gravacao({db,w,texto,preencher,ocupar,vinculo,anexar,selecionar,habilitar}){
 const [lista,listar]=useState(),[modo,mudar]=useState(''),[aceito,aceitar]=useState(false)
 const [mensagem,avisar]=useState(''),[sinal,mostrar]=useState({tempo:0}),[partes,definir]=useState([])
 const [tocando,tocar]=useState(null)
 const [busy,aguardar]=useState(false),[arquivo,escolher]=useState()
 const atual=useRef(),microfone=useRef(),player=useRef(),montado=useRef(true)
 const r=atual.current
 async function chamar(acao,params={},blob){
  const dados={acao,w,...params}
  let body=dados
  if(blob){
   body=new FormData()
   body.append('dados',JSON.stringify(dados))
   body.append('audio',blob,'audio.ogg')
  }
  const {data,error}=await db.functions.invoke('ali-processos-audio',{body})
  if(error||!data)throw Error()
  return data
 }
 async function consultar(){
  const res=await consultarAudio(db,w)
  if(montado.current){listar(res.disponivel?res.lista:null);habilitar(!!res.disponivel)}
 }
 useEffect(()=>{
  montado.current=true
  consultar().catch(()=>{})
  locais(null).catch(()=>{})
  return ()=>{montado.current=false;microfone.current?.parar();limparSom()}
 },[])
 useEffect(()=>{ocupar(busy||!!modo&&modo!=='revisao');return ()=>ocupar(false)},[busy,modo])
 async function executar(fn){
  if(busy)return
  aguardar(true);avisar('')
  try{await fn()}catch{avisar(falha)}finally{aguardar(false)}
 }
 function limparSom(){
  if(player.current){player.current.pause();URL.revokeObjectURL(player.current.src);player.current=null;tocar(null)}
 }
 function sair(){
  limparSom();atual.current=null;aceitar(false);escolher(null);mudar('');mostrar({tempo:0});avisar('');definir([])
  consultar().catch(()=>{})
 }
 async function preparar(f){
  if(!await suportaOpus()||!f&&!window.AudioWorkletNode){
   avisar('Este navegador não consegue preparar o áudio. Atualize o navegador ou cole o texto.')
   return
  }
  escolher(f);avisar('');mudar(f?'arquivo':'gravar')
 }
 async function criar(){
  if(!aceito)throw Error()
  if(!atual.current){
   const novo=await chamar('iniciar',{aviso:'audio-v1',ciencia:true})
   atual.current={...novo,tempo:0,proximo:0}
  }
  return atual.current
 }
 async function parar(terminar){
  aguardar(true)
  const captura=microfone.current
  microfone.current=null
  if(captura)await captura.parar()
  aguardar(false)
  mudar(terminar?'pronto':'pausa')
  mostrar({tempo:atual.current.tempo})
  avisar(terminar?'Gravação encerrada.':'Gravação em pausa.')
  if(atual.current.falhou)return avisar('Falha ao guardar um trecho. Confira o espaço no aparelho. Os demais trechos estão disponíveis.')
  if(terminar){
   aguardar(true)
   try{await enviar()}catch{avisar(falha)}finally{aguardar(false)}
  }
 }
 async function iniciar(){
  const registro=await criar()
  let stream
  try{
   if(!montado.current)return
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(document.hidden||!montado.current){stream.getTracks().forEach(t=>t.stop());avisar('A gravação não começou. Mantenha a tela aberta e tente novamente.');return}
   microfone.current=await captar(stream,registro,mostrar,parar,async()=>{
    if(microfone.current)await parar(false)
    avisar('Falha ao guardar um trecho. Confira o espaço no aparelho antes de retomar.')
   })
   if(!montado.current||document.hidden){await microfone.current.parar();microfone.current=null;return}
   mudar('ativa');avisar('')
  }catch{
   stream?.getTracks().forEach(t=>t.stop())
   if(stream)return avisar('Não foi possível iniciar a gravação. Atualize o navegador ou cole o texto.')
   avisar('Libere o microfone nas permissões do navegador e tente novamente. Ou descarte para enviar áudio ou colar o texto.')
  }
 }
 async function importar(){
  let amostras
  try{amostras=await decodificar(arquivo)}catch{return avisar('Não foi possível ler o áudio. A duração máxima é de duas horas. '+formatos)}
  let fila
  try{fila=await prepararArquivo(amostras,arquivo.size)}catch{return avisar('Não foi possível comprimir este áudio. '+formatos)}
  const registro=await criar()
  for(const [n,b] of fila.entries())await guardar(registro.id,n,b,registro.validade)
  mudar('pronto');escolher(null)
  await enviar()
 }
 async function enviar(){
  const {id:i}=atual.current
  avisar('Preparando áudio…')
  const fila=await locais(i)
  let k=0
  for await(const b of agrupar(fila)){
   if(!montado.current)return
   avisar('Enviando trecho '+(++k)+'…')
   await chamar('enviar',{i,n:b.n,marcas:b.marcas},b.blob)
   await confirmado(i,b.indices)
  }
  const registro=await chamar('abrir',{i})
  let inicio=0
  const itens=Object.entries(registro.blocos).map(([n,b])=>{
   const parte={...b,n:Number(n),inicio}
   inicio+=b.ms
   return parte
  })
  if(!itens.length)return avisar('Não há trechos disponíveis. Se a gravação foi interrompida, abra o Ali no aparelho em que gravou.')
  await transcrever(itens,false)
 }
 async function transcrever(itens,repetir){
  const i=atual.current.id
  const fila=itens.filter(b=>!b.texto),total=fila.length
  let erro='',feitos=0
  async function proximo(){
   while(fila.length&&!erro&&montado.current){
    const b=fila.shift()
    avisar('Transcrevendo trecho '+(++feitos)+' de '+total+'…')
    try{
     const resposta=await chamar('transcrever',{i,n:b.n})
     erro=resposta.erro||erro
     b.texto=resposta.texto
    }catch{b.texto=null}
   }
  }
  await Promise.all(Array.from({length:4},proximo))
  if(!montado.current)return
  const conteudo=itens.some(b=>b.texto)
  let novo=conteudo?itens.map(linha).join('\n'):''
  if(repetir&&texto){
   novo=texto
   itens.forEach((b,k)=>{
    if(b.texto&&!partes[k].texto){
     const antes=linha(partes[k])
     novo=novo.includes(antes)?novo.replace(antes,()=>linha(b)):novo+'\n'+linha(b)
    }
   })
  }
  if(!repetir&&texto&&novo){
   if(vinculo.current===i)novo=texto
   else novo=texto+'\n'+novo
  }
  if(novo){preencher(novo);vinculo.current=i}
  definir(itens);mudar('revisao')
  avisar(erro||(itens.some(b=>b.texto==null)?'Alguns trechos falharam. O áudio está guardado.':!conteudo?'Nenhuma fala reconhecida. Tente novamente ou digite o texto.':'Texto pronto para revisão.'))
 }
 async function abrir(item){
  const fila=await locais(item.id)
  atual.current={...item,tempo:fila.reduce((t,b)=>t+b.ms,0)}
  aceitar(true);mudar('pronto')
  avisar(fila.length?'Áudio recuperado neste aparelho. Continue o envio.':'Áudio guardado. Confira a transcrição.')
 }
 async function excluir(origem){
  if(microfone.current)await parar(false)
  if(!await dialogo('Excluir áudio?','O áudio será apagado do aparelho e do Ali. O texto em revisão e o processo continuam.','Excluir áudio',undefined,150,'Cancelar',origem))return
  limparSom()
  mudar('pronto')
  await chamar('excluir',{i:r.id})
  await locais(r.id,true)
  if(vinculo.current===r.id)vinculo.current=null
  sair()
 }
 async function ouvir(n){
  limparSom()
  const blob=await chamar('ouvir',{i:r.id,n})
  const url=URL.createObjectURL(blob.slice(0,blob.size,partes.find(b=>b.n===n)?.opus?'audio/ogg':'audio/wav'))
  const audio=new Audio(url)
  player.current=audio
  tocar(n)
  audio.onended=limparSom
  setTimeout(()=>URL.revokeObjectURL(url),60000)
  try{await audio.play()}catch{limparSom();throw Error()}
 }
 useEffect(()=>{
  selecionar.current=f=>{
   if(!f.size||f.size>25000000||!/[.](mp3|mp4|m4a|wav|webm|ogg|flac)$/i.test(f.name)){
    avisar('Arquivo não aceito. '+formatos);return
   }
   preparar(f)
  }
 },[selecionar])
 function trecho(b){
  const acao=tocando===b.n?'Parar':'Ouvir'
  return <Button key={b.n} v="outline" disabled={busy} aria-label={acao+' '+hora(b.inicio)+' '+b.marcas.join(', ')+' '+(b.texto??'Falha')} onClick={()=>tocando===b.n?limparSom():executar(()=>ouvir(b.n))}>
   {tocando===b.n?<Square size={14}/>:<Play size={14}/>}{hora(b.inicio)} <span>{b.marcas.length>0&&<><strong>{b.marcas.join(', ')}</strong> · </>}{b.texto==null?<strong className="erro">Falha na transcrição</strong>:b.texto||'Sem fala'}</span>
  </Button>
 }
 const destaque=b=>b.marcas.length||b.texto==null
 const outros=partes.filter(b=>!destaque(b))
 if(!lista)return null
 const ativa=modo==='ativa',pausa=modo==='pausa',revisao=modo==='revisao'
 return <div className="audio" data-modo={modo}>
 {!modo?<><div className="alternativa">
 <Button v="outline" ref={anexar} onClick={()=>document.getElementById('arquivo-conversa').click()}>Usar arquivo</Button>
 <Button v="outline" onClick={()=>preparar()}><Mic size={16}/>Gravar</Button>

 </div>
 <small>Word (.docx), PDF com texto, TXT, MD, VTT ou SRT até 10 MB · Áudio até 25 MB</small>
 {!!lista.length&&<details><summary>Áudios guardados · {lista.length}</summary>
 {lista.map(item=><Button key={item.id} v="link" disabled={busy} onClick={()=>executar(()=>abrir(item))}>Abrir {new Date(item.consentimento).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</Button>)}</details>}</>:
 <>
 <h2>{revisao?'Trechos da reunião':modo==='arquivo'?'Enviar áudio':'Gravação da reunião'}</h2>
 {!revisao&&<p>{aviso}</p>}
 {modo==='gravar'&&<p>Até 2 horas. Bloquear a tela ou trocar de aba interrompe a gravação. Os trechos ficam neste aparelho até o envio.</p>}
 {modo==='arquivo'&&<p>{arquivo?.name}</p>}
 {!r&&<label className="ciencia"><input type="checkbox" disabled={busy} checked={aceito} onChange={e=>aceitar(e.target.checked)}/>Avisei os participantes e todos concordaram com a gravação e o envio.</label>}
 {(ativa||pausa)&&<div className="nivel"><strong role="status">{ativa?<><Circle aria-hidden="true" className="erro" size={14} fill="currentColor"/>Gravando</>:<><Pause aria-hidden="true" size={14} fill="currentColor"/>Em pausa</>}</strong><strong>{hora(sinal.tempo)}</strong><label>Nível do som
 <meter aria-label="Nível do som" value={sinal.nivel||0}/></label></div>}
 {ativa&&sinal.silencio&&<p role="alert">Sem som há 10 segundos. Confira o microfone.</p>}
 {ativa&&<div className="marcas">{['Problema','Decisão','Dúvida'].map(m=><Button key={m} v="outline" onClick={()=>{microfone.current?.marcar(m);avisar(m+' em '+hora(sinal.tempo))}}>{m}</Button>)}</div>}
 {revisao&&<><p>O texto não identifica quem falou. Inclua nomes ou áreas no texto se necessário.</p>
 <div className="trechos">{partes.filter(destaque).map(trecho)}
 {!!outros.length&&<details><summary>Ver todos os trechos</summary>{outros.map(trecho)}</details>}</div>
</>}
 <div className={ativa||pausa?'controles':'alternativa'}>
 {(modo==='gravar'||pausa)&&<Button disabled={!aceito||busy} onClick={()=>executar(iniciar)}>{pausa?'Retomar':'Iniciar gravação'}</Button>}
 {modo==='arquivo'&&<Button disabled={!aceito||!arquivo||busy} onClick={()=>executar(importar)}>Enviar e transcrever</Button>}
 {ativa&&<Button disabled={busy} v="outline" onClick={()=>parar(false)}>Pausar</Button>}
 {(ativa||pausa)&&<Button disabled={busy} v={pausa?'outline':'default'} onClick={()=>parar(true)}>Terminar</Button>}
 {modo==='pronto'&&!busy&&<Button disabled={busy} onClick={()=>executar(enviar)}>Transcrever</Button>}
 {revisao&&partes.some(b=>!b.texto)&&<Button v="outline" disabled={busy} onClick={()=>executar(()=>transcrever(partes.map(b=>({...b})),true))}>Tentar novamente</Button>}
 {r&&<Button v={ativa||pausa?'link':'outline'} disabled={busy} onClick={e=>{const origem=e.currentTarget;executar(()=>excluir(origem))}}>{ativa||pausa?'Descartar':'Excluir áudio'}</Button>}
 {!ativa&&!pausa&&<Button v="link" disabled={busy} onClick={sair}>{r?'Fechar':'Cancelar'}</Button>}
 </div></>}
 <div role="status">{mensagem}</div>
 </div>
}
