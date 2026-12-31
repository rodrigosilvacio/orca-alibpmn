import {useEffect,useState} from 'react'
import {Button,Carregando,Modal} from './ui'
import {filtro} from './busca'

export function useAcervo(rpc,w){
 const [base,set]=useState(),[tentativa,repetir]=useState(0)
 useEffect(()=>{
    if(!w||!rpc)return
    let ativo=true
    set(undefined)
    rpc('acervo',{w}).then(d=>{if(ativo)set(d?.itens?d:null)}).catch(()=>{if(ativo)set(null)})
    return ()=>{ativo=false}
 },[w,tentativa])
 if(!base)return {falha:base===null,aviso:base===null?<p role="alert">Falha ao consultar a organização. <Button v="link" onClick={()=>repetir(tentativa+1)}>Tentar novamente</Button></p>:<Carregando/>}
 const mapa=Object.fromEntries(base.itens.map(x=>[x.id,x]))
 return {...base,mapa,async recarregar(){set(await rpc("acervo",{w}))},async executar(fn,args){
    await rpc(fn,{w,...args})
    set(await rpc('acervo',{w}))
 }}
}
export const opcoes=lista=>lista.map(x=><option key={x.id} value={x.id}>{x.nome}</option>)
export const nomeDe=(lista,id)=>lista?.find(x=>x.id===id)?.nome
export function Organizacao({base,p,leitor,fechar}){
 const {areas,macros,pessoas,mapa,executar}=base
 const item=mapa?.[p.id]
 const [a,area]=useState(),[m,macro]=useState(),[d,dono]=useState(),[msg,avisar]=useState(''),[busy,esperar]=useState(false)
 if(!item)return base.aviso||<p>Recarregue a lista para consultar este processo.</p>
 const atual=a??nomeDe(areas,item.area)??''
 const daArea=macros.filter(x=>x.area===areas.find(y=>filtro(y.nome)===filtro(atual.trim()))?.id)
 const sub=m??nomeDe(macros,item.macro)??''
 if(leitor)return <p>{[atual||'Sem área',sub,nomeDe(pessoas,item.dono)||'Sem dono'].filter(Boolean).join(' · ')}</p>
 async function gravar(){
    esperar(true)
    try{
        await executar('organizar',{p:p.id,a:atual,m:sub,d:(d??item.dono)||null})
        area(undefined);macro(undefined);dono(undefined);avisar('Organização salva.');fechar?.()
    }catch{avisar('Não foi possível salvar. Confira seu acesso e tente novamente.')}
    finally{esperar(false)}
 }
 function campo(rotulo,id,valor,lista,mudar){
    const igual=lista.find(x=>filtro(x.nome)===filtro(valor.trim()))
    return <label>{rotulo}<input list={id} maxLength={100} value={valor} placeholder={'Sem '+rotulo.toLowerCase()} onChange={ev=>mudar(ev.target.value)}/>
        <datalist id={id}>{lista.map(x=><option key={x.id} value={x.nome}/>)}</datalist>
        {igual&&igual.nome!==valor&&<small>Será usado o nome existente, {igual.nome}.</small>}</label>
 }
 return <div className="organizacao">
    {campo('Área','areas',atual,areas,x=>{area(x);if(filtro(x.trim())!==filtro(atual.trim()))macro('')})}
    {atual.trim()&&campo('Macroprocesso','macros',sub,daArea,macro)}
    <label>Dono<select value={d??item.dono??''} onChange={e=>dono(e.target.value)}><option value="">Sem dono</option>{opcoes(pessoas)}</select></label>
    <Button disabled={busy} onClick={gravar}>Salvar organização</Button>
    {msg&&<p role="status">{msg}</p>}
 </div>
}
export function Gestao({base,fechar,origem}){
 const {areas,macros,itens,executar}=base
 const [id,selecionar]=useState(areas[0].id),[acao,mudar]=useState('Renomear'),[erro,avisar]=useState(''),[busy,esperar]=useState(false)
 const item=[...areas,...macros].find(x=>x.id===id)
 const macro=!!item.area
 const outros=(macro?macros:areas).filter(x=>x.id!==id&&x.area===item.area)
 const total=itens.filter(x=>x[macro?'macro':'area']===id).length
 async function enviar(e){
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    esperar(true)
    try{await executar('gerir_area',{i:id,macro,n:form.get('nome'),d:form.get('destino')});fechar()}
    catch{avisar('Confira se o nome já existe e se você tem acesso de Administrador.')}
    finally{esperar(false)}
 }
 return <Modal titulo="Gerenciar áreas" {...{fechar,origem}}><form onSubmit={enviar}>
    <label>Área ou macroprocesso<select value={id} onChange={e=>{selecionar(e.target.value);mudar('Renomear')}}>
        {areas.map(a=><optgroup key={a.id} label={a.nome}><option value={a.id}>Área · {a.nome}</option>{opcoes(macros.filter(x=>x.area===a.id))}</optgroup>)}
    </select></label>
    <label>Ação<select value={acao} onChange={e=>mudar(e.target.value)}><option>Renomear</option>{!!outros.length&&<option>Juntar</option>}<option>Excluir</option></select></label>
    {acao==='Renomear'?<label>Novo nome<input name="nome" key={id} defaultValue={item.nome} maxLength={100} required/></label>:
     acao==='Juntar'?<label>Juntar em<select name="destino">{opcoes(outros)}</select></label>:
     <p>Excluir {item.nome}? {total===1?'Um processo ficará':total+' processos ficarão'} em “{macro?'Sem macroprocesso':'Sem área'}”. Nenhum processo será excluído.</p>}
    {erro&&<p role="alert">{erro}</p>}<Button type="submit" disabled={busy} v={acao==='Excluir'?'destructive':'default'}>{acao}</Button>
 </form></Modal>
}

export function Ligacao({base,id,valor,editar,salvar}){
 const {itens,mapa}=base
 const [erro,avisar]=useState('')
 if(!itens)return base.aviso
 function circular(destino,vistos=new Set()){
    if(destino===id)return true
    if(vistos.has(destino))return false
    vistos.add(destino)
    return mapa[destino]?.links.some(x=>circular(x,vistos))
 }
 return <>
    {editar?<label>Processo ligado<select name="processoLigado" value={valor||''} onChange={e=>{
        if(circular(e.target.value)){e.stopPropagation();avisar('Ligação circular. Escolha um processo que não leve de volta a este.');return}
        avisar('')
    }}><option value="">Sem ligação</option>{opcoes(itens)}</select></label>:<p>{mapa[valor]?.nome}</p>}
    {erro&&<p role="alert">{erro}</p>}
    {mapa[valor]&&<button type="button" onClick={async()=>{if(await salvar())location.assign('/processo/'+valor+'?origem='+id);else avisar('Aguarde o salvamento e tente de novo.')}}>Abrir</button>}
 </>
}
