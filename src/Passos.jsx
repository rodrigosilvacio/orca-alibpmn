import {Diferencas,Leitura} from './Publicacao'
import {resumoMeta} from './resultados'
import {useEffect,useRef,useState} from 'react'
import {Check,Printer,Download} from 'lucide-react'
import {Button,Card} from './ui'
import {passos} from './lerPassos'
import {baixar} from './useDiscovery'
import {dado} from './discovery'

function usePassos(xml){
    const [resultado,definir]=useState({})
    useEffect(()=>{
        let ativo=true
        if(xml)passos(xml).then(lista=>{if(ativo)definir({xml,lista})},()=>{if(ativo)definir({xml,lista:null})})
        return ()=>{ativo=false}
    },[xml])
    return resultado.xml===xml?resultado.lista:undefined
}
const normalizar=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v)
function mudou(x,c){
    if(!c||normalizar(x.marca)===normalizar(c.marca))return ''
    const antes=c.marca
    if(antes.responsavel!==x.marca.responsavel)return x.marca.responsavel?'Quem faz agora é '+x.marca.responsavel+'.':'O responsável foi removido.'
    if(antes.titulo!==x.titulo)return 'O nome mudou.'
    if(normalizar(antes.ligacoes)!==normalizar(x.marca.ligacoes))return 'O caminho mudou.'
    const campos={sistema:'Sistema',tempo:'Tempo',espera:'Espera',entradas:'Entradas',saidas:'Saídas',riscos:'Riscos',controles:'Controles',nivel:'Nível de risco'}
    return 'Dados alterados: '+(Object.keys(campos).filter(k=>antes.dados?.[k]!==x.marca.dados?.[k]||normalizar(antes[k])!==normalizar(x.marca[k])).map(k=>campos[k]).join(', ')||'detalhes da atividade')+'.'
}
export function respostas(dados,id){
    const filtrar=itens=>(itens||[]).filter(n=>n.processo===id)
    return {correcoes:filtrar(dados.correcoes),confirmacoes:filtrar(dados.confirmacoes)}
}
export function ResumoArea({processo,dados}){
    const {correcoes,confirmacoes}=respostas(dados,processo.id)
    const lista=usePassos(confirmacoes.length?processo.bpmn_xml:null)
    const pessoas=new Set([...correcoes,...confirmacoes].map(n=>n.chave).filter(Boolean)).size
    const total=lista?.filter(x=>confirmacoes.some(c=>c.elemento===x.id&&!mudou(x,c))).length||0
    return <p>{pessoas===1?'1 pessoa respondeu':pessoas+' pessoas responderam'} · {total===1?'1 passo confirmado':total+' passos confirmados'}</p>
}
function Texto({x}){
    return <>{x.linhas.map((linha,i)=><p key={i}>{linha}</p>)}</>
}
export function Passos({pub,processo:p,rpc,revisao:r,alvo,selecionar,editar}){
    const lista=usePassos(p.bpmn_xml)
    const {correcoes,confirmacoes}=respostas(r.dados,p.id)
    const [edicao,editarTexto]=useState(null),[texto,digitar]=useState('')
    const [erro,falha]=useState(''),[aviso,avisar]=useState(''),[ocupado,aguardar]=useState(false)
    const [ativo,destacar]=useState(alvo)
    const [falhou,identificar]=useState()
    const inicial=useRef(true),destino=useRef(null)
    function situacao(x){
        const c=confirmacoes.find(n=>n.minha&&n.elemento===x.id)
        const nota=correcoes.filter(n=>n.minha&&n.elemento===x.id).at(-1)
        const alteracao=mudou(x,c)
        return {nota,alteracao,confirmado:c&&!alteracao,respondido:!!nota||c&&!alteracao}
    }
    const pendentes=lista?.filter(x=>!situacao(x).respondido)||[]
    const proximo=pendentes[0]
    function focar(id){
        const el=document.getElementById('passo-'+id)
        if(!el)return
        destacar(id)
        selecionar(id)
        el.focus({preventScroll:true})
        el.scrollIntoView({block:'nearest'})
    }
    useEffect(()=>{
        if(!lista||!r.pronto||ocupado)return
        if(inicial.current){
            inicial.current=false
            if(alvo||pendentes.length<lista.length)focar(lista.some(x=>x.id===alvo)?alvo:proximo?.id)
        }else if(destino.current){
            const n=destino.current
            destino.current=null
            focar(pendentes.find(x=>x.numero>n)?.id||proximo?.id||lista[n-1]?.id)
        }
    },[lista,r.pronto,ocupado])
    async function responder(x,acao){
        identificar(x.id)
        if(acao==='corrigir'&&!texto.trim())return falha('Escreva uma frase sobre o que está diferente.')
        aguardar(true);falha('');avisar('')
        try{
            if(p.rotulo&&acao==='corrigir')await rpc('publicar',{p:p.id,acao:'duvida',r:pub.item.publicada,elemento:x.id,titulo:x.titulo,texto})
            else await rpc('responder_passo',{p:p.id,v:p.revision,el:x.id,marca:x.marca,acao,t:acao==='corrigir'?texto.trim():null})
            editarTexto(null);digitar('')
            await r.carregar()
            destino.current=acao==='desfazer'?x.numero-1:x.numero
            avisar(acao==='corrigir'?'Correção enviada.':acao==='desfazer'?'Confirmação desfeita.':'Passo '+x.numero+' confirmado.')
        }catch(e){
            falha(e.message==='Sem acesso'?'Seu acesso mudou. Fale com o administrador.':e.message==='Atualize o processo'?'O processo mudou. Recarregue a página.':acao==='corrigir'?'Sua correção ainda não foi enviada. Tente novamente.':'Não foi possível salvar. Tente novamente.')
        }finally{aguardar(false)}
    }
    const total=lista?.length||0
    return <main className="entrega leitura-passos">
        <h1>Confira como o trabalho é feito</h1>
        {lista===null?<p role="alert">Não foi possível ler o processo. Confira o desenho.</p>:!lista||r.pronto===false?<p role="status">Lendo os passos…</p>:r.pronto===null?<Button onClick={r.carregar}>Tentar novamente</Button>:!total?<p>Este processo ainda não tem atividades.{editar?' Use Desenho para adicionar a primeira.':''}</p>:<>
        {p.rotulo&&!!pub.item.anterior&&<section><h2>O que mudou</h2><Diferencas pub={pub} antes={pub.item.anterior} depois={pub.item.publicada}/></section>}
        {!p.rotulo&&<div className="andamento"  role="status">
            <strong>{total-pendentes.length} de {total} {total===1?'passo respondido':'passos respondidos'}</strong>
            <div className="trilho-respostas" role="progressbar" aria-label="Respostas" aria-valuenow={total-pendentes.length} aria-valuemax={total}>
                <div style={{width:100*(total-pendentes.length)/total+'%'}}/>
            </div>
            <span>{pendentes.length?aviso:'Obrigado. Suas respostas já estão com quem cuida do processo.'}</span>
        </div>}
        {lista.map(x=>{
            const {nota,alteracao,confirmado}=situacao(x)
            const editando=edicao===x.id
            return <article key={x.id} id={'passo-'+x.id} tabIndex={-1} aria-label={[x.numero+'. '+x.titulo,x.linhas.find(l=>l.startsWith('Quem faz')),nota?nota.resolvida?'Tratada':'Correção enviada':confirmado?'Confirmado':'Sem resposta'].filter(Boolean).join('. ')}
                className={(ativo===x.id?'destacado ':'')+(x.recuo?'desvio':'')}
                onClick={()=>{destacar(x.id);selecionar(x.id)}}>
                <Card titulo={<span id={'titulo-'+x.id}>{x.numero}. {x.titulo}</span>} descricao={x.fora?'Fora do fluxo':null}>
                    <div className="detalhes-passo"><Texto x={x}/></div>
                    <div className="resposta-passo">
                    {nota?<p><strong>{nota.resolvida?'Tratada':'Correção enviada'}</strong> · {nota.texto}</p>:confirmado&&!p.rotulo?<div className="bar"><Check size={18}/>Você confirmou<Button v="outline" disabled={ocupado||!!edicao} onClick={()=>responder(x,'desfazer')}>Desfazer</Button></div>:<>
                    {alteracao&&<p>Este passo mudou depois da sua confirmação. {alteracao}</p>}
                    {editando?<><label>O que está diferente?<textarea autoFocus maxLength={500} value={texto} onChange={e=>digitar(e.target.value)}/></label>
                        <div className="bar"><Button disabled={ocupado} onClick={()=>responder(x,'corrigir')}>Enviar correção</Button>
                        <Button v="outline" disabled={ocupado} onClick={()=>{editarTexto(null);digitar('');falha('');focar(x.id)}}>Cancelar</Button></div></>:
                        <div className="bar">{!p.rotulo&&<Button v={!edicao&&x===proximo?'default':'outline'} disabled={ocupado||!!edicao} onClick={()=>responder(x,'confirmar')}>Está certo</Button>}
                        <Button v="outline" disabled={ocupado||!!edicao} onClick={()=>{falha('');editarTexto(x.id)}}>Corrigir</Button></div>}
                    </>}
                    {erro&&falhou===x.id&&<p role="alert">{erro}</p>}
                    </div>
                </Card>
            </article>
        })}
        {p.rotulo&&<Leitura pub={pub} edicao={edicao}/>}
        </>}
    </main>
}

export function Procedimento({processo,espaco,revisao:r,fechar}){
    const [futuro,escolher]=useState(false)
    const p=futuro&&r.dados.futuro||processo
    const lista=usePassos(p.bpmn_xml)
    const titulo=processo.nome+' · '+(futuro?'Futuro':processo.rotulo||'Hoje')
    const dados=[espaco,new Date().toLocaleDateString('pt-BR'),'Revisão '+p.revision].filter(Boolean).join(' · ')
    const pendente=respostas(r.dados,p.id).correcoes.some(n=>!n.resolvida)||(!futuro&&r.deduzidos.length)
    const metas=processo.rotulo?.startsWith('Publicada')&&!futuro?[]:(r.dados.metas||[]).map(resumoMeta)
    const aviso=pendente&&(!processo.rotulo?.startsWith('Publicada')||futuro)?'Versão em conferência':''
    function salvar(){
        const texto=['# Procedimento — '+dado(titulo),dado(dados),aviso,...metas.map(x=>dado(x)),...lista.flatMap(x=>[
            '## '+x.numero+'. '+dado(x.titulo),x.fora?'Fora do fluxo':'',...x.linhas.map(l=>'- '+dado(l))
        ])].filter(Boolean).join('\n\n')
        baixar({arquivo:'Procedimento-'+(futuro?'Futuro':'Hoje')+'-'+p.revision+'.md',texto})
    }
    return <main className="entrega procedimento">
        <div className="bar"><Button v="outline" onClick={fechar} aria-label="Voltar à Entrega">Voltar<span> à Entrega</span></Button>
        {r.dados.futuro&&<label><span>Versão</span><select aria-label="Versão" value={Number(futuro)} onChange={e=>escolher(e.target.value==='1')}><option value="0">Hoje</option><option value="1">Futuro</option></select></label>}
        {!!lista?.length&&<><Button aria-label="Imprimir ou salvar em PDF" title="Imprimir ou salvar em PDF" onClick={()=>window.print()}><Printer size={16}/><span>Imprimir ou salvar em PDF</span></Button>
        <Button v="outline" aria-label="Baixar Markdown" title="Baixar Markdown" onClick={salvar}><Download size={16}/><span>Baixar Markdown</span></Button></>}</div>
        <div className="documento"><header><div><div><h1>Procedimento · {titulo}</h1><p>{dados}</p>{metas.map((x,i)=><p key={i}>{x}</p>)}{aviso&&<strong>{aviso}</strong>}</div></div></header><section>
        {lista===null?<p role="alert">Não foi possível ler o processo. Confira o desenho.</p>:!lista?<p role="status">Lendo os passos…</p>:!lista.length?<p>Este processo ainda não tem atividades.</p>:lista.map(x=>
            <article className={x.recuo?'desvio':''} key={x.id}><div><h2>{x.numero}. {x.titulo}</h2>{x.fora&&<strong>Fora do fluxo</strong>}<Texto x={x}/></div></article>)}</section>
        </div>
    </main>
}
