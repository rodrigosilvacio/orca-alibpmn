import { useEffect, useId, useRef, useState } from 'react'
import { FileText, CircleCheck, Copy, Hourglass, Info, TriangleAlert, X } from 'lucide-react'
import { Tooltip } from 'radix-ui'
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
        .select('id,nome,bpmn_xml,revision,alterado_em,origem,futuro_de,workspace_id').eq('id',id).maybeSingle().retry(false)
    if (status===401) throw Error('sessao')
    if (data?.futuro_de || status===403) return null
    if (error || (data && data.id!==id)) throw Error('falha')
    if(data?.workspace_id){
        const r=await db.rpc('conferencia',{w:data.workspace_id,p:id})
        if(r.error)throw Error('falha')
        data.conferencia=r.data
    }
    return data
}

export function baixar({arquivo,texto}) {
    const a=document.createElement('a')
    a.download=arquivo
    a.href=URL.createObjectURL(new Blob([texto],{type:'text/markdown;charset=utf-8'}))
    try { a.click() } finally { setTimeout(()=>URL.revokeObjectURL(a.href),30000) }
}

export function useDiscovery(consultar,pendente,revisao) {
    const [online,conexao]=useState(navigator.onLine)
    const [ocupados,ocupar]=useState(new Set())
    const [resultado,informar]=useState(null)
    const tratando=useRef(new Set()), ativo=useRef(true), descricao=useId()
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
        return pendente?.() ? mensagens.pendente : ''
    }
    function emAndamento(id,estado) {
        if (estado) tratando.current.add(id)
        else tratando.current.delete(id)
        ocupar(new Set(tratando.current))
    }
    async function solicitar(item,origem) {
        const id=item?.id
        if (tratando.current.has(id)) return
        const lista=item&&origem?.closest('main.processos')
        const mostrar=retorno=>informar({item,origem,posicao:lista?.scrollTop,...retorno})
        const motivo=impedimento()
        if (motivo) return mostrar({motivo})
        emAndamento(id,true)
        informar(null)
        const anterior=item?.revision ?? revisao?.()
        try {
            const processo=await consultar(id)
            if (!ativo.current) return
            if (!processo) return mostrar({erro:mensagens.semAcesso})
            const hoje=new Date()
            const data=[hoje.getFullYear(),hoje.getMonth()+1,hoje.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
            const gerado=await gerarDiscovery(processo,data)
            if (!ativo.current) return
            if (!gerado) return mostrar({erro:mensagens.vazio})
            baixar(gerado)
            const q=gerado.perguntas
            const novas=processo.conferencia?.sugestoes?.filter(s=>s.situacao==='nova').length
            const aviso=(novas?' Sugestões sem decisão fora do arquivo: '+novas+'.':'')+(processo.revision>anterior?' O arquivo usa a revisão '+processo.revision+', mais nova que a da tela. Recarregue para vê-la.':'')
            mostrar({markdown:gerado.texto,sucesso:'Discovery gerado: '+gerado.arquivo+'. '+q+(q===1?' pergunta':' perguntas')+' em aberto. Confira dados pessoais antes de compartilhar.'+aviso})
        } catch (ex) {
            if (ativo.current) mostrar({erro:ex.message==='sessao'?mensagens.sessao:mensagens.falha,repetir:true})
        } finally {
            if (ativo.current) emAndamento(id,false)
        }
    }
    async function copiar() {
        let copia
        try {
            await navigator.clipboard.writeText(resultado.markdown)
            copia='Texto copiado.'
        } catch {
            copia='Não foi possível copiar o texto. Use o arquivo baixado.'
        }
        // A resposta do navegador pode chegar após dispensar ou gerar outro arquivo.
        informar(atual=>atual===resultado?{...atual,copia}:atual)
    }
    const motivo=impedimento()
    const texto=resultado && (resultado.erro || resultado.sucesso || (resultado.motivo && motivo))
    const Icone=resultado?.erro?TriangleAlert:resultado?.sucesso?CircleCheck:Info
    function botao(item,secundario=false) {
        const ocupado=ocupados.has(item?.id)
        const rotulo=ocupado?'Gerando…':'Gerar Discovery'
        const dica=ocupado?rotulo:motivo || 'Gerar Discovery — resumo do processo e das dúvidas em aberto.'
        const acao=<button className={item?'ghost icon-size discovery':secundario?'outline discovery':'default discovery'} type="button"
            aria-label={item?(ocupado?'Gerando Discovery de ':'Gerar Discovery de ')+item.nome:rotulo}
            title={item?undefined:dica} aria-disabled={ocupado || !!motivo} aria-busy={ocupado}
            aria-describedby={motivo?descricao:undefined} onClick={ev=>solicitar(item,ev.currentTarget)}>
            {ocupado?<Hourglass size={17}/>:<FileText size={17}/>}{!item && <span>{rotulo}</span>}
        </button>
        if (!item) return acao
        return <Tooltip.Root>
            <Tooltip.Trigger asChild>{acao}</Tooltip.Trigger>
            <Tooltip.Portal><Tooltip.Content className="dica-discovery" align="end" sideOffset={6} collisionPadding={12}>
                {dica}
            </Tooltip.Content></Tooltip.Portal>
        </Tooltip.Root>
    }
    function fechar(repetir=false) {
        resultado.origem?.focus({preventScroll:true})
        // O navegador pode rolar o aviso fixo ao focar Copiar ou Dispensar.
        const lista=resultado.origem?.closest('main.processos')
        if(lista&&resultado.posicao!=null)lista.scrollTop=resultado.posicao
        if (repetir) void solicitar(resultado.item,resultado.origem)
        else informar(null)
    }
    return {
        botao,
        descricao:motivo && <span hidden id={descricao}>{motivo}</span>,
        mensagem:texto && <div className="retorno-discovery" role={resultado.erro?'alert':'status'} aria-atomic="true">
            <Icone size={18}/><span>
                {resultado.item && !resultado.sucesso && <strong>{resultado.item.nome} — </strong>}
                {texto}{resultado.sucesso&&" Leve o texto ao OpenSpec para planejar a implementação."}{resultado.copia && <strong> {resultado.copia}</strong>}
            </span>
            <div className="comandos-discovery">
                {resultado.markdown && <button type="button" className="outline sm-size" onClick={copiar}><Copy size={16}/>Copiar texto</button>}
                {resultado.repetir && !motivo && <button type="button" className="sm-size" onClick={()=>fechar(true)}>Tentar novamente</button>}
                <button type="button" className="ghost icon-size" title="Dispensar" aria-label="Dispensar" onClick={()=>fechar()}><X size={16}/></button>
            </div>
        </div>
    }
}
