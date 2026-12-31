import {ResumoArea,respostas} from './Passos'
import {dialogo} from './ui'
import {useEffect,useRef,useState} from 'react'

export function useConferencia(p,rpc,e,elementos,erro){
    const [dados,definir]=useState({fontes:[],notas:[]})
    const [aviso,informar]=useState('')
    const ativo=!!rpc
    const [pronto,preparar]=useState(false)
    const consulta=useRef(0)
    async function carregar(){
        const rodada=++consulta.current
        try{
            const base=await rpc('conferencia',{w:p.workspace_id,p:p.id})
            if(rodada!==consulta.current)return
            if(!base?.notas||!base?.fontes)throw Error()
            definir(base)
            preparar(true)
        }
        catch{preparar(null);erro('Não foi possível consultar os problemas. Recarregue a página.')}
    }
    useEffect(()=>{if(ativo)void carregar()},[ativo])
    useEffect(()=>{
        if(!dados.montando&&dados.ultima!=='andamento')return
        const timer=setInterval(carregar,5000)
        return ()=>clearInterval(timer)
    },[dados.ultima,dados.montando])
    const obter=id=>elementos.find(n=>n.id===id)
    const deduzidos=dados.fontes.filter(f=>f.deduzido&&!f.conferido_em&&obter(f.elemento))
    const perguntas=dados.notas.filter(n=>n.tipo==='pergunta')
    const abertas=perguntas.filter(n=>!n.resolvida)
    const rotulo=id=>obter(id)?.businessObject.name||p.nome
    useEffect(()=>{
        if(!e||!ativo)return
        const canvas=e.get('canvas')
        const overlays=e.get('overlays')
        overlays.remove({type:'origem-ia'})
        const contagem=new Map()
        for(const n of dados.notas)if(n.tipo==='problema'&&obter(n.elemento))contagem.set(n.elemento,(contagem.get(n.elemento)||0)+1)
        for(const [id,n] of contagem){
            const selo=document.createElement('span')
            selo.className='sinal-problema'
            selo.textContent='! '+n
            selo.title=n+' problema(s)'
            overlays.add(id,'origem-ia',{position:{right:16,bottom:12},html:selo})
        }
        for(const f of dados.fontes)if(obter(f.elemento)){
            if(f.deduzido&&!f.conferido_em){
                const etiqueta=document.createElement('span')
                etiqueta.className='etiqueta-ia'
                etiqueta.textContent='Deduzido pela IA'
                overlays.add(f.elemento,'origem-ia',{position:{top:-26,left:0},html:etiqueta})
            }
            canvas[f.deduzido&&!f.conferido_em?'addMarker':'removeMarker'](f.elemento,'deduzido')
        }
    },[e,dados,elementos.length])
    async function salvar(args){
        try{
            await rpc('revisar',{p:p.id,...args})
            await carregar()
            informar('Conferência atualizada.')
        }catch{erro('Não foi possível salvar a conferência. Tente novamente.')}
    }
    const confirmar=elemento_id=>{if(deduzidos.some(f=>f.elemento===elemento_id))void salvar({elemento_id})}
    async function alterar(fn,args){
        try{
            await rpc(fn,{p:p.id,...args})
            await carregar()
            informar(fn==='decidir'?'Decisão salva.':'Problema salvo.')
            return true
        }catch{informar('Não foi possível salvar. Confira seu acesso e tente novamente.');return false}
    }
    return {ativo,pronto,alterar,carregar,dados,deduzidos,perguntas,abertas,rotulo,obter,salvar,confirmar,aviso,informar,total:deduzidos.length+abertas.length}
}

export function Conferir({trazer,processo,futuro,revisao:r,editar,selecionar}){
    const {correcoes,confirmacoes}=respostas(r.dados,processo.id)
    const area=!!(correcoes.length||confirmacoes.length)&&<>
        <h3>Respostas da área</h3>
        <ResumoArea processo={processo} dados={r.dados}/>
        {correcoes.filter(n=>!n.resolvida).map(n=><article key={n.id}>
            {r.obter(n.elemento)?<button onClick={()=>selecionar(r.obter(n.elemento))}>{r.rotulo(n.elemento)}</button>:<strong>{n.titulo} · Etapa removida</strong>}
            <p>{n.pessoa||'Acesso encerrado'} · {new Date(n.criado).toLocaleDateString('pt-BR')}</p>
            <p>{n.texto}</p>
            {editar&&<button className="acao-revisao" onClick={()=>r.salvar({p:processo.id,nota:n.id,resolver:true})}>Marcar como tratada</button>}
        </article>)}
    </>
    if(futuro)return area
    async function copiar(){
        try{
            await navigator.clipboard.writeText(r.abertas.map(n=>r.rotulo(n.elemento)+' — '+n.texto).join('\n'))
            r.informar('Perguntas copiadas.')
        }catch{r.informar('Não foi possível copiar. Selecione o texto das perguntas.')}
    }
    return <>
        {r.dados.fontes.length>60&&<p>Mais de 60 etapas. Considere dividir o fluxo em subprocessos.</p>}
        {!!r.deduzidos.length&&<><h3>Deduzidos pela IA · {r.deduzidos.length}</h3>
            {r.deduzidos.map(f=><article key={f.elemento}>
                <button onClick={()=>selecionar(r.obter(f.elemento))}>{r.rotulo(f.elemento)}</button>
                {editar&&<button className="acao-revisao" onClick={()=>r.confirmar(f.elemento)}>Confirmar</button>}
            </article>)}</>}
        {area}
        {!!r.abertas.length&&<><h3>Perguntas para a área · {r.abertas.length}</h3>
            {r.abertas.map(n=><article key={n.id}><strong>{r.rotulo(n.elemento)}</strong><p>{n.texto}</p>
                {n.trecho&&<blockquote>{n.trecho}</blockquote>}
                {editar&&<button className="acao-revisao" onClick={()=>r.salvar({nota:n.id,resolver:true})}>Marcar como respondida</button>}
            </article>)}<button className="acao-revisao" onClick={copiar}>Copiar perguntas</button></>}
        {trazer&&r.pronto&&!r.dados.proposta&&<button className="acao-revisao" onClick={trazer}>{r.abertas.length?'Trazer respostas':'Trazer nova conversa'}</button>}
        {r.perguntas.some(n=>n.resolvida)&&<details><summary>Perguntas respondidas</summary>
            {r.perguntas.filter(n=>n.resolvida).map(n=><p key={n.id}>{n.texto}
                {editar&&<button className="acao-revisao" onClick={()=>r.salvar({nota:n.id,resolver:false})}>Reabrir</button>}</p>)}
        </details>}
        <p role="status">{r.aviso}</p>
    </>
}
export function Origens({revisao:r,alvo,editar,grupo}){
    const f=r.dados.fontes.find(x=>x.elemento===alvo.id)
    const notas=r.dados.notas.filter(n=>n.tipo!=='pergunta'&&(r.obter(n.elemento)?.id??null)===(alvo.parent?alvo.id:null))
    return <>
        {!grupo&&f&&<section><strong>{f.deduzido?'Deduzido pela IA':'Presente no texto'}{f.conferido_em?' · Conferido':''}</strong>
            {f.trecho&&<blockquote>{[f.horario,f.falante,f.trecho].filter(Boolean).join(' · ')}</blockquote>}
            {editar&&f.deduzido&&!f.conferido_em&&<button className="acao-revisao" onClick={()=>r.confirmar(f.elemento)}>Confirmar</button>}
        </section>}
        {grupo&&(notas.length||editar)?grupo('Problemas e ideias',notas.length,<>
        {editar&&r.ativo&&<Adicionar key={alvo.id} r={r} el={alvo.parent?alvo.id:null}/>}
        {!notas.length&&<p>Nenhuma anotação.</p>}{notas.map(n=><article key={n.id}><strong>{n.tipo==='ideia'?'Ideia':'Problema'}</strong>
            <p>{n.texto}</p>{n.tipo==='problema'&&<Tipo {...{n,r,editar}}/>}{n.trecho&&<blockquote>{n.trecho}</blockquote>}
            {editar&&<><button className="acao-revisao" onClick={async ev=>{const novo=await dialogo('Corrigir anotação','O texto atualizado ficará visível no processo.', 'Salvar',n.texto,n.origem==='manual'?500:2000,'Cancelar',ev.currentTarget);if(novo)r.salvar({nota:n.id,novo})}}>Editar</button>
                <button className="acao-revisao" onClick={async ev=>{if(await dialogo('Excluir anotação?', 'Esta anotação será perdida definitivamente.', 'Excluir',undefined,150,'Cancelar',ev.currentTarget))r.salvar({nota:n.id})}}>Excluir anotação</button></>}
        </article>)}</>):null}
    </>
}

import {tipos} from './opcoes'
export function Tipo({n,r,editar}){
    return <div className="tipo-problema">
        {editar?<label>Tipo do problema<select value={n.tipo_problema||''} onChange={e=>r.alterar('problema',{n:n.id,classe:e.target.value||null})}>
            <option value="">Sem tipo</option>{Object.keys(tipos).map(t=><option key={t}>{t}</option>)}
        </select></label>:n.tipo_problema&&<strong>{n.tipo_problema}</strong>}
        {n.tipo_problema&&<span>{tipos[n.tipo_problema]}{n.tipo_por==='ia'?' · Sugestão da IA':''}</span>}
    </div>
}
export function Adicionar({r,el=null,mostrarAviso=true}){
    const [t,escrever]=useState(''),[erro,avisar]=useState(''),[ocupado,bloquear]=useState(false)
    return <form onSubmit={async e=>{
        e.preventDefault()
        if(!t.trim())return avisar('Descreva o problema antes de adicionar.')
        bloquear(true)
        if(await r.alterar('problema',{t,el}))escrever('')
        bloquear(false)
    }}>
        <label>Descreva o problema<input maxLength={500} value={t} onChange={e=>{escrever(e.target.value);avisar('')}}/></label>
        {erro&&<p role="alert">{erro}</p>}
        <button className="outline" disabled={ocupado}>Adicionar</button>
        {mostrarAviso&&<p role="status">{r.aviso}</p>}
    </form>
}
