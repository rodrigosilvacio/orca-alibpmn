import {Publicacao} from './Publicacao'
import {Procedimento} from './Passos'
import Simulacao from './Simulacao'
import {Comeco} from './Futuro'
import {useEffect,useRef,useState} from 'react'
import Sugestoes from './Sugestoes'
import {ChevronRight} from 'lucide-react'
import {Card,Opcoes} from './ui'

export const hoje={
    nome:'Hoje', caminho:'', ferramentas:true,
    pendencia:({pendentes,propostas})=>propostas?propostas+(propostas===1?" mudança":" mudanças")+" a decidir":pendentes>0?pendentes+' a conferir':''
}
export const entrega={nome:'Entrega',caminho:'/entrega',Tela:Entrega}
export const sugestoes={nome:'Sugestões',caminho:'/sugestoes',Tela:Sugestoes,pendencia:({situacao})=>situacao||''}
export const futuro={nome:'Futuro',caminho:'/futuro',Tela:Comeco,ferramentas:true,pendencia:({montando,conferirFuturo})=>montando?'Montando':conferirFuturo?conferirFuturo+' a conferir':''}
export const simulacao={nome:'Simulação',caminho:'/simulacao',Tela:Simulacao,pendencia:({vencida})=>vencida?'Desatualizada':''}
export const etapas=[hoje,sugestoes,futuro,simulacao,entrega]

export function primeiraPendencia(dados,opcoes=etapas){
    for(const etapa of opcoes){
        const texto=etapa.pendencia?.(dados)
        if(texto&&texto!=='Em dia')return texto==='Em análise'?'Analisando':texto
    }
    return ''
}

export function Trilha({atual,trocar,dados,opcoes=etapas}){
    const itens=opcoes.map((etapa,i)=>{
        const pendencia=etapa.pendencia?.(dados)
        const temConteudo=etapa===hoje?dados.conteudo:etapa===futuro?dados.temFuturo:etapa===simulacao&&dados.temSimulacao
        const situacao=pendencia||(temConteudo?'Em dia':'')
        const nome=[etapa.nome+(situacao?' '+situacao:''),(i+1)+' de '+opcoes.length].filter(Boolean).join(', ')
        return {...etapa,situacao,nomeAcessivel:nome}
    })
    return <div className="trilha" role="group" aria-label="Etapas do processo">
        {itens.map(({nome,nomeAcessivel,situacao,caminho},i)=><div key={caminho}>
            {i>0&&<ChevronRight size={14} aria-hidden="true"/>}
            <button aria-current={atual.caminho===caminho?'step':undefined} aria-label={nomeAcessivel}
                onClick={()=>trocar(opcoes[i])}>{nome} {situacao&&<small>{situacao}</small>}</button>
        </div>)}
        <select aria-label={'Etapa atual, '+itens.find(i=>i.caminho===atual.caminho).nomeAcessivel}
            value={atual.caminho} onChange={ev=>trocar(opcoes[ev.target.selectedIndex])}>
            {itens.map(i=><option key={i.caminho} value={i.caminho} aria-label={i.nomeAcessivel}>
                {i.nome}{i.situacao?' · '+i.situacao:''}
            </option>)}
        </select>
    </div>
}

export function useEtapa(preview,salvar,erro,aoTrocar){
    const base=location.pathname.match(/^\/processo\/[^/]+/)?.[0]||'/fila'
    const ler=()=>etapas.find(x=>base+x.caminho===location.pathname)||hoje
    const [atual,definir]=useState(()=>preview?hoje:ler())
    const navegacao=useRef(0)
    const falha='Não foi possível salvar. Você continua nesta etapa e nada foi perdido.'
    const url=etapa=>base+etapa.caminho+location.search+location.hash
    async function trocar(destino,voltar=false){
        const versao=++navegacao.current
        if(destino===atual)return
        if(document.activeElement?.closest('.area'))document.activeElement.blur()
        const ok=await salvar()
        if(versao!==navegacao.current)return
        if(!ok){
            if(voltar)history.pushState(null,'',url(atual))
            erro(falha)
            return
        }
        if(!voltar)history.pushState(null,'',url(destino))
        erro(mensagem=>mensagem===falha?'':mensagem)
        aoTrocar(destino)
        definir(destino)
    }
    useEffect(()=>{
        if(preview)return
        if(location.pathname!==base+atual.caminho)history.replaceState(null,'',url(atual))
        const voltar=()=>trocar(ler(),true)
        addEventListener('popstate',voltar)
        return ()=>removeEventListener('popstate',voltar)
    },[atual,preview])
    return {atual,trocar}
}

function Entrega({pub,erros,rpc,processo,espaco,revisao,discovery,baixar,pendentes:n,conteudo,voltar}){
    const [aberto,mostrar]=useState(false)
    const [preparo,selecionar]=useState(false)
    const k=pub?.item?.publicada
    const documento=k&&!preparo?pub.publicada:rpc?{...processo,rotulo:k?'Em preparo':'Hoje · Rascunho'}:processo
    if(aberto)return <Procedimento processo={documento} espaco={espaco} revisao={revisao} fechar={()=>mostrar(false)}/>
    return <main className="entrega">
        <h1>{entrega.nome}</h1>
        <p>O que levo para quem vai fazer?</p>
        {rpc&&<Publicacao key={pub.item?.solicitacao?.id||'inicio'} {...{pub,erros,voltar}}/>}
        {(!conteudo||n>0)&&!(pub.item&&erros&&!pub.leitor&&!pub.item?.solicitacao)&&<div className="nota">
            <span>{!conteudo?'Adicione uma atividade em Hoje para gerar o Discovery.':
                'Ainda há '+n+(n===1?' item':' itens')+' a conferir em Hoje. Você pode gerar assim mesmo.'}</span>
            <button className="link" onClick={()=>voltar(n>0)}>{n?'Conferir em Hoje':'Ir para Hoje'}</button>
        </div>}
        {k&&<label className="versao-entrega">Versão do procedimento e do desenho<select value={preparo?'preparo':'publicada'} onChange={e=>selecionar(e.target.value==='preparo')}>
            <option value="publicada">Publicada · Versão {k}</option><option value="preparo">Em preparo</option>
        </select></label>}
        <div className="opcoes-entrega">
            <Card titulo="Discovery para o OpenSpec" descricao="Para quem vai construir a solução. Inclui o processo e as dúvidas em aberto.">
                {discovery.botao(undefined,!!rpc&&!!pub.item&&(pub.item.aguarda||!pub.leitor&&!pub.item.solicitacao&&(!k||pub.publicada?.bpmn_xml!==processo.bpmn_xml)))}{discovery.descricao}
            </Card>
            {revisao.ativo&&<Card titulo="Procedimento" descricao="Para quem executa o trabalho.">
                <button className="btn outline" disabled={!revisao.pronto||!documento} onClick={()=>mostrar(true)}>Ver procedimento</button>
            </Card>}
            <Card titulo="Desenho do processo" descricao="Use BPMN para editar em outras ferramentas ou SVG para ilustrar documentos.">
                 {documento&&<Opcoes titulo="Exportar" itens={{BPMN:()=>baixar('bpmn',documento),SVG:()=>baixar('svg',documento)}}/>}
            </Card>
        </div>
        {discovery.mensagem}
    </main>
}
