import {dialogo} from './ui'
import {useEffect,useState} from 'react'

export function useConferencia(p,rpc,e,elementos,erro){
    const [dados,definir]=useState({fontes:[],notas:[]})
    const [aviso,informar]=useState('')
    const ativo=p.origem==='conversa'&&!!rpc
    async function carregar(){
        try{definir(await rpc('conferencia',{w:p.workspace_id,p:p.id}))}
        catch{erro('Não foi possível consultar as origens. Recarregue a página.')}
    }
    useEffect(()=>{if(ativo)void carregar()},[ativo])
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
    return {ativo,dados,deduzidos,perguntas,abertas,rotulo,obter,salvar,confirmar,aviso,informar,total:deduzidos.length+abertas.length}
}

export function Conferir({revisao:r,editar,selecionar}){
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
        {!!r.abertas.length&&<><h3>Perguntas para a área · {r.abertas.length}</h3>
            {r.abertas.map(n=><article key={n.id}><strong>{r.rotulo(n.elemento)}</strong><p>{n.texto}</p>
                {n.trecho&&<blockquote>{n.trecho}</blockquote>}
                {editar&&<button className="acao-revisao" onClick={()=>r.salvar({nota:n.id,resolver:true})}>Marcar como respondida</button>}
            </article>)}<button className="acao-revisao" onClick={copiar}>Copiar perguntas</button></>}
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
        {!grupo&&f&&<section><strong>{f.deduzido?'Deduzido pela IA':'Dito na conversa'}{f.conferido_em?' · Conferido':''}</strong>
            {f.trecho&&<blockquote>{[f.horario,f.falante,f.trecho].filter(Boolean).join(' · ')}</blockquote>}
            {editar&&f.deduzido&&!f.conferido_em&&<button className="acao-revisao" onClick={()=>r.confirmar(f.elemento)}>Confirmar</button>}
        </section>}
        {grupo&&(notas.length||editar)?grupo('Problemas e ideias',notas.length,<>
        {!notas.length&&<p>Nenhuma anotação.</p>}{notas.map(n=><article key={n.id}><strong>{n.tipo==='ideia'?'Ideia':'Problema'}</strong>
            <p>{n.texto}</p>{n.trecho&&<blockquote>{n.trecho}</blockquote>}
            {editar&&<><button className="acao-revisao" onClick={async ev=>{const novo=await dialogo('Corrigir anotação','O texto atualizado ficará visível no processo.', 'Salvar',n.texto,2000,'Cancelar',ev.currentTarget);if(novo)r.salvar({nota:n.id,novo})}}>Editar</button>
                <button className="acao-revisao" onClick={async ev=>{if(await dialogo('Excluir anotação?', 'Esta anotação será perdida definitivamente.', 'Excluir',undefined,150,'Cancelar',ev.currentTarget))r.salvar({nota:n.id})}}>Excluir anotação</button></>}
        </article>)}</>):null}
    </>
}
