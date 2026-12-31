import {useState,useEffect} from 'react'
import {lerRiscos,substituirRiscos} from './bpmn'
import {Button} from './ui'

export function Riscos({e,el,editar,grupo,confirmar,normas=[]}){
 const b=el.businessObject
 const dados=b.extensionElements?.values?.find(v=>v.$type==='gp:Dados')
 const lista=lerRiscos(dados)
 const [indice,abrir]=useState(null),[form,mudar]=useState({}),[removido,avisar]=useState(null)
 useEffect(()=>{
    if(!removido)return
    const limpar=()=>avisar(null)
    e.on('commandStack.changed',limpar)
    return ()=>e.off('commandStack.changed',limpar)
 },[e,removido])
 function gravar(itens,excluido=false){
    const extensionElements=substituirRiscos(e.get('moddle'),b,itens)
    e.get('modeling').updateProperties(el,{extensionElements})
    confirmar(el.id)
    avisar(excluido?extensionElements:null)
    abrir(null)
 }
 function iniciar(i){
    mudar(lista[i]||{})
    abrir(i)
 }
 const campo=(k,label,opcoes)=>{
    const props={value:form[k]||'',onChange:ev=>mudar({...form,[k]:ev.target.value,...(opcoes?{nivel:''}:{})})}
    return <label>{label}{opcoes?<select {...props}><option value="">Não informado</option>{opcoes.map(v=><option key={v}>{v}</option>)}</select>:
        <input {...props} autoFocus={k==='descricao'} list={k==='norma'?'normas':undefined} onBlur={()=>{if(k==='descricao'&&!form.descricao?.trim()&&!lista[indice])abrir(null)}}/>}</label>
 }
 const nivel=lerRiscos({lista:[form]})[0].nivel
 return grupo('Riscos',lista.length,<div className="registros">
    {lista.map((r,i)=>i!==indice&&<details key={i}>
        <summary>{r.descricao||'Risco sem descrição'} · {r.nivel}</summary>
        {r.chance&&<p>Chance {r.chance.toLowerCase()}</p>}
        {r.impacto&&<p>Impacto {r.impacto.toLowerCase()}</p>}
        <p>{r.controle?'Controle · '+r.controle:'Sem controle'}</p>
        {r.norma&&<p>Norma · {r.norma}</p>}
        {editar&&indice===null&&<><Button v="outline" onClick={()=>iniciar(i)}>Editar risco</Button>
        <Button v="ghost" onClick={()=>gravar(lista.filter((_,j)=>j!==i),true)}>Remover risco</Button></>}
    </details>)}
    {!lista.length&&indice===null&&<p>Nenhum risco registrado.</p>}
    {editar&&(indice===null?<Button v="outline" onClick={()=>iniciar(lista.length)}>Adicionar risco</Button>:<>
        {campo('descricao','Descrição do risco')}
        {campo('chance','Chance',['Baixa','Média','Alta'])}
        {campo('impacto','Impacto',['Baixo','Médio','Alto'])}
        <p role="status">{nivel}{form.chance&&form.impacto?' · chance '+form.chance.toLowerCase()+' e impacto '+form.impacto.toLowerCase():''}</p>
        {campo('controle','Controle')}
        {campo('norma','Norma')}
        <datalist id="normas">{[...new Set([...normas,...lista.map(r=>r.norma)])].filter(Boolean).map(n=><option key={n}>{n}</option>)}</datalist>
        <Button disabled={!form.descricao?.trim()} onClick={()=>{lista[indice]={...form,nivel};gravar(lista)}}>Salvar risco</Button>
        <Button v="outline" onClick={()=>abrir(null)}>Cancelar</Button>
    </>)}
    <div role="status">{removido&&removido===b.extensionElements&&<>Risco removido. <Button v="outline" onClick={()=>{e.get('commandStack').undo();avisar(null)}}>Desfazer</Button></>}</div>
 </div>)
}
