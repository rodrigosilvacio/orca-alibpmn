import {useEffect,useState} from 'react'
import {Button,Card,Modal} from './ui'
import {opcoes,nomeDe} from './Acervo'
import {Mudancas} from './Futuro'
import {modelo} from './Versoes'
import {comparar} from './mudancas'

const data=x=>x?new Date(x).toLocaleDateString('pt-BR'):'Sem data'
const removida='Pessoa removida'
const falha='Não foi possível concluir. Confira seu acesso e recarregue o processo para tentar novamente.'
export function usePublicacao(acervo,p,rpc,usuario,leitor){
 const item=acervo.mapa?.[p.id], k=item?.publicada
 const [versao,guardar]=useState(),[leituras,listar]=useState(),[erro,avisar]=useState('')
 const [ocupado,esperar]=useState(false),[mensagem,informar]=useState('')
 useEffect(()=>{
    guardar();listar()
    if(!k)return
    let ativo=true
    rpc('versoes',{p:p.id,k}).then(([v])=>{
        if(!v?.xml||v.numero!==k)throw Error()
        if(ativo)guardar(v)
    }).catch(()=>{if(ativo)avisar(falha)})
    rpc('leituras',{p:p.id,k}).then(l=>{if(ativo)listar(l)}).catch(()=>{if(ativo)listar(null)})
    return ()=>{ativo=false}
 },[k,p.id])
 async function executar(acao,args={}){
    esperar(true);avisar('');informar('')
    try{
        await rpc('publicar',{acao,p:p.id,r:k,...args})
        if(acao==='ler'||acao==='escolher')listar(await rpc('leituras',{p:p.id,k}))
        else await acervo.recarregar()
        informar(({aprovar:'Versão publicada.',devolver:'Processo devolvido. O motivo está em Conferir.',cancelar:'Pedido cancelado.',retirar:'Publicação retirada.',pedir:'Pedido enviado.',escolher:'Participantes atualizados.'})[acao])
        return true
    }catch{avisar(falha);return false}
    finally{esperar(false)}
 }
 const publicada=k&&versao?.numero===k?{...p,bpmn_xml:versao.xml,revision:versao.revisao,rotulo:'Publicada · Versão '+k}:null
 const vale=k?'Vale desde '+data(item.desde)+', aprovado por '+(item.aprovador||removida):item?.retirada?'Rascunho · Não siga este processo. Publicação retirada. '+item.motivo:'Rascunho'
 return {item,publicada,vale,acervo,usuario,leitor,rpc,p,leituras,erro,ocupado,mensagem,executar,dono:!!usuario&&item?.dono===usuario}
}

export function Diferencas({pub,antes,depois,pronto}){
 const [lista,mostrar]=useState()
 useEffect(()=>{
    let ativo=true
    async function ler(k){
        if(!k)return new Map()
        const [v]=await pub.rpc('versoes',{p:pub.p.id,k})
        return modelo(v.xml)
    }
    Promise.all([ler(antes),ler(depois)]).then(([a,b])=>{
        if(ativo){mostrar(comparar(a,b));pronto?.(true)}
    }).catch(()=>{if(ativo)mostrar(null)})
    return ()=>{ativo=false}
 },[antes,depois])
 return lista===null?<p role="alert">{falha}</p>:!lista?<p role="status">Comparando versões…</p>:<Mudancas historico plano={{lista,aceitas:[]}}/>
}

function Acompanhamento({pub}){
 const {acervo,leituras,dono,ocupado,executar}=pub
 const [escolha,marcar]=useState()
 if(!leituras)return <p role="status">{leituras===null?falha:'Consultando leituras…'}</p>
 const faltam=leituras.filter(l=>!l.data)
 return <details className="acompanhamento">
    <summary>Leituras · {leituras.length-faltam.length===1?'1 confirmada':(leituras.length-faltam.length)+' confirmadas'} · {faltam.length===1?'1 pendente':faltam.length+' pendentes'}</summary>
    {escolha?<><fieldset disabled={ocupado}><legend>Quem precisa ler?</legend>
        {acervo.pessoas.map(x=><label key={x.id}><input type="checkbox" checked={escolha.includes(x.id)}
            onChange={e=>marcar(e.target.checked?[...escolha,x.id]:escolha.filter(id=>id!==x.id))}/>{x.nome}</label>)}
    </fieldset><div className="bar"><Button v="outline" disabled={ocupado} onClick={()=>marcar()}>Cancelar</Button>
    <Button v="outline" disabled={ocupado} onClick={async()=>{if(await executar('escolher',{pessoas:escolha}))marcar()}}>Salvar participantes</Button></div></>:<>
    {!leituras.some(l=>l.esperada)&&<p>Ninguém foi escolhido. A leitura é opcional.</p>}
    <ul>{[...faltam,...leituras.filter(l=>l.data)].map((l,i)=><li key={l.id||i}><strong>{nomeDe(acervo.pessoas,l.id)||removida}</strong> {l.data?'Leu em '+data(l.data):'Leitura pendente'}</li>)}</ul>
    {dono&&<Button v="outline" onClick={()=>marcar(leituras.filter(l=>l.esperada).map(l=>l.id))}>Escolher participantes</Button>}</>}
 </details>
}

export function Publicacao({pub,erros,voltar}){
 const {acervo,item,p,dono,leitor,publicada,vale,executar,erro,mensagem,ocupado}=pub
 const [acao,abrir]=useState(item?.aguarda&&location.hash==='#aprovar'?'decidir':'')
 const [texto,escrever]=useState(''),[id,escolher]=useState(''),[pronto,comparou]=useState(false)
 if(!item)return acervo.aviso||null
 const pedido=item.solicitacao
 const mudou=publicada&&publicada.bpmn_xml!==p.bpmn_xml
 const podePedir=!leitor&&!pedido&&(!item.publicada||mudou)
 const fechar=()=>{
    if(location.hash==='#aprovar')history.replaceState(null,'',location.pathname+location.search)
    abrir('');escrever('');comparou(false)}
 async function enviar(tipo){
    if(await executar(tipo,{texto,pedido_id:pedido?.id,...(tipo==='pedir'?{r:p.revision,responsavel:item.dono||id}:{})}))fechar()
 }
 const motivo=acao==='devolver'||acao==='retirar'
 const titulos={pedir:'Pedir aprovação',decidir:'Aprovar ou devolver',devolver:'Devolver',retirar:'Retirar publicação',cancelar:'Cancelar pedido'}
 const botao=(tipo,v='outline')=><Button v={v} onClick={()=>abrir(tipo)}>{titulos[tipo]}</Button>
 return <div className="publicacao"><Card titulo="Publicação" descricao={vale+(mudou?' · Há alterações em preparo.':'')}>
    {pedido&&<p>Aguardando {nomeDe(acervo.pessoas,item.dono)||'definição do dono'} desde {data(pedido.data)} · Versão {pedido.versao}. A decisão vale para essa versão, mesmo que o desenho mude.</p>}
    <div className="bar">
        {podePedir&&(erros?<Button onClick={()=>voltar(true)}>Corrigir erros em Hoje</Button>:botao('pedir','default'))}
        {pedido&&dono&&botao('decidir','default')}
        {pedido?.cancelar&&botao('cancelar')}
        {item.publicada&&dono&&botao('retirar')}
    </div>
    {item.publicada&&(dono||!leitor)&&<Acompanhamento pub={pub}/>}
    <div role="status">{ocupado?'Salvando…':mensagem}</div>
    {!acao&&erro&&<p role="alert">{erro}</p>}
 </Card>
 {acao&&<Modal mostrarFechar={acao!=='cancelar'} titulo={titulos[acao]} fechar={()=>!ocupado&&fechar()}>
    {acao==='pedir'&&(item.dono?<p>Enviar a {nomeDe(acervo.pessoas,item.dono)} o desenho de Hoje?</p>:<label>Dono<select value={id} onChange={e=>escolher(e.target.value)}><option value="">Escolha uma pessoa</option>{opcoes(acervo.pessoas)}</select></label>)}
    {acao==='decidir'&&pedido&&<>
        <p>Versão {pedido.versao} · Pedido de {pedido.autor||removida}</p><p>{pedido.comentario}</p>
        <h3>Mudanças</h3><Diferencas pub={pub} antes={item.publicada} depois={pedido.versao} pronto={comparou}/>
        <div className="bar"><Button v="outline" disabled={ocupado} onClick={()=>abrir('devolver')}>Devolver</Button>
        <Button disabled={!pronto||ocupado} onClick={()=>enviar('aprovar')}>Aprovar</Button></div></>}
    {acao==='cancelar'&&<p>Cancelar o pedido? A versão guardada será mantida.</p>}
    {acao==='retirar'&&<p>O processo voltará a ser um rascunho e não deverá ser seguido.</p>}
    {(motivo||acao==='pedir')&&<label>{motivo?'Motivo':'Comentário opcional'}<textarea maxLength={500} value={texto} onChange={e=>escrever(e.target.value)}/></label>}
    {acao!=='decidir'&&<footer>{acao==='cancelar'&&<Button v="outline" onClick={fechar}>Cancelar</Button>}<Button disabled={ocupado||motivo&&!texto.trim()||acao==='pedir'&&!item.dono&&!id} onClick={()=>enviar(acao)}>{titulos[acao]}</Button></footer>}
    {erro&&<p role="alert">{erro}</p>}
 </Modal>}</div>
}
export function Leitura({pub,edicao}){
 const {leituras,usuario,erro,executar,ocupado}=pub
 const lida=leituras?.find(l=>l.id===usuario)?.data
 return <div role="status" className="confirmar-leitura">{!leituras?leituras===null?falha:'Consultando leitura…':lida?'Você leu esta versão em '+data(lida):
 <Button disabled={ocupado||!!edicao} onClick={()=>executar('ler')}>Li e entendi</Button>}{erro&&<p>{erro}</p>}</div>
}
