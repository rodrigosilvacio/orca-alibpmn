import { useEffect, useId, useRef, useState } from 'react'
import { FileText, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { gerarDiscovery } from './discovery'

const mensagens = {
    offline:'Sem conexão. O Discovery fica disponível após o salvamento.',
    pendente:'Aguarde o salvamento para gerar o Discovery.',
    local:'O Discovery requer um processo salvo no servidor. Abra um processo conectado.',
    semAcesso:'Este processo não está disponível para você. Volte à lista ou fale com o Administrador.',
    sessao:'Sessão vencida. Entre novamente para gerar o Discovery.',
    vazio:'Adicione ao menos uma atividade e salve para gerar o Discovery.',
    falha:'Não foi possível gerar o Discovery. O processo não mudou. Tente novamente.'
}

export async function consultarDiscovery(db,id) {
    const {data,error,status} = await db.from('processes')
        .select('id,nome,bpmn_xml,revision,alterado_em').eq('id',id).maybeSingle().retry(false)
    if (status===401) throw Error('sessao')
    if (status===403) return null
    if (error || (data && data.id!==id)) throw Error('falha')
    return data
}

function baixar({arquivo,texto}) {
    const a=document.createElement('a')
    a.download=arquivo
    a.href=URL.createObjectURL(new Blob([texto],{type:'text/markdown;charset=utf-8'}))
    try { a.click() } finally { setTimeout(()=>URL.revokeObjectURL(a.href),30000) }
}

export function useDiscovery(consultar,pendente,revisao) {
    const [online,conexao]=useState(navigator.onLine)
    const [ocupado,ocupar]=useState(false)
    const [resultado,informar]=useState(null)
    const tratando=useRef(false), ativo=useRef(true), descricao=useId()
    useEffect(()=>{
        ativo.current=true
        const atualizar=()=>conexao(navigator.onLine)
        addEventListener('online',atualizar)
        addEventListener('offline',atualizar)
        return ()=>{
            ativo.current=false
            removeEventListener('online',atualizar)
            removeEventListener('offline',atualizar)
        }
    },[])
    function impedimento() {
        if (!consultar) return mensagens.local
        if (!online || !navigator.onLine) return mensagens.offline
        return pendente() ? mensagens.pendente : ''
    }
    async function solicitar() {
        if (tratando.current) return
        const motivo=impedimento()
        if (motivo) return informar({motivo})
        tratando.current=true
        ocupar(true)
        informar(null)
        const anterior=revisao()
        try {
            const processo=await consultar()
            if (!ativo.current) return
            if (!processo) return informar({erro:mensagens.semAcesso})
            const hoje=new Date()
            const data=[hoje.getFullYear(),hoje.getMonth()+1,hoje.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
            const gerado=await gerarDiscovery(processo,data)
            if (!ativo.current) return
            if (!gerado) return informar({erro:mensagens.vazio})
            baixar(gerado)
            const q=gerado.perguntas
            const aviso=processo.revision>anterior?' O arquivo usa a revisão '+processo.revision+', mais nova que a da tela. Recarregue para vê-la.':''
            informar({sucesso:'Discovery gerado: '+gerado.arquivo+'. '+q+(q===1?' pergunta':' perguntas')+' em aberto. Confira dados pessoais antes de compartilhar.'+aviso})
        } catch (ex) {
            if (ativo.current) informar({erro:ex.message==='sessao'?mensagens.sessao:mensagens.falha,repetir:true})
        } finally {
            tratando.current=false
            if (ativo.current) ocupar(false)
        }
    }
    const motivo=impedimento()
    const dica=ocupado?'Gerando…':motivo
    const texto=resultado && (resultado.erro || resultado.sucesso || (resultado.motivo && motivo))
    const Icone=resultado?.erro?TriangleAlert:resultado?.sucesso?CircleCheck:Info
    const rotulo=ocupado?'Gerando…':'Gerar Discovery'
    return {
        botao:<>
            <button className="outline discovery" type="button" aria-label={rotulo} title={dica || rotulo}
                aria-disabled={!!dica} aria-busy={ocupado} aria-describedby={dica?descricao:undefined} onClick={solicitar}>
                <FileText size={17}/><span>{rotulo}</span>
            </button>
            {dica && <span hidden id={descricao}>{dica}</span>}
        </>,
        mensagem:texto && <div className="retorno-discovery" role={resultado.erro?'alert':'status'} aria-atomic="true">
            <Icone size={18}/><span>{texto}</span>
            {resultado.repetir && !motivo && <button onClick={solicitar}>Tentar novamente</button>}
            <button title="Dispensar" aria-label="Dispensar" onClick={()=>informar(null)}><X size={16}/></button>
        </div>
    }
}
