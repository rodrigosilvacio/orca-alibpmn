import {aplicar,conflitos} from "./aplicar"
import {useEffect,useState,useRef} from 'react'
import {GitCompare,Copy,Sparkles} from 'lucide-react'
import {Carregando,Card,Button,dialogo} from './ui'
import {mensagens} from './Sugestoes'
import {lerDiscovery} from './lerDiscovery'
import {comparar,etapasDoModelo,quantidade} from './mudancas'
import {propriedades} from './bpmn'

export const painelFuturo={'Mudanças':GitCompare}
const titulo=s=>s.ajuste||s.original
export function Comeco({leitor,irSugestoes,plano,revisao}){
 const {aceitas,criar,ocupado,pronto}=plano
 return <main className="entrega inicio-futuro">
    <h1>Como ele deveria funcionar?</h1>
    {!pronto?pronto===null?<p role="alert">Falha ao consultar o futuro. <Button v="outline" onClick={revisao.carregar}>Tentar novamente</Button></p>:<Carregando/>:
    leitor?<p>Ainda não há futuro. Um Editor pode criar o desenho.</p>:
    <div className="opcoes-entrega">
        <Card titulo="Sugestões aceitas" descricao={aceitas.length?'Veja o que pode mudar no processo.':'Você ainda não aceitou sugestões.'}>
            {aceitas.map(s=><p key={s.id}>{titulo(s)}</p>)}
            <Button v="link" onClick={irSugestoes}>Ir para Sugestões</Button>
        </Card>
        <Card titulo="Desenho futuro" descricao="O processo de hoje fica preservado. Você pode ajustar o futuro depois.">
            {!!aceitas.length&&<Button disabled={ocupado} onClick={()=>criar(true)}><Sparkles size={16}/>Montar com as sugestões aceitas</Button>}
            <Button disabled={ocupado} v={aceitas.length?'outline':'default'} onClick={()=>criar(false)}><Copy size={16}/>Começar de uma cópia de hoje</Button>
        </Card>
    </div>}
 </main>
}

export function useFuturo({base,hoje,futuro,revisao,analisar,rpc,salvar,e,xml,rev,erro,publicar}){
 const [lista,listar]=useState([]),[ocupado,bloquear]=useState(false),[aviso,dizer]=useState('')
 const alteradas=useRef(new Set())
 const editarEtapa=id=>{
    if(lista.some(c=>c.id===id&&c.pendente))alteradas.current.add(id)
 }
 useEffect(()=>{
    if(!futuro||futuro.bpmn_xml!==xml||!alteradas.current.size)return
    const ids=[...alteradas.current]
    alteradas.current.clear()
    for(const id of ids)void atualizar('confirmar',{id})
 },[futuro?.revision])
 const aceitas=(base.sugestoes||[]).filter(s=>s.situacao==='aceita')
 const montando=ocupado||!!base.montando
 const compararXml=futuro?xml:base.futuro?.bpmn_xml
 useEffect(()=>{
    let ativo=true
    if(!compararXml){listar([]);return}
    Promise.all([hoje.bpmn_xml,compararXml].map(async x=>etapasDoModelo(await lerDiscovery(x)))).then(([a,b])=>{
        if(ativo)listar(comparar(a,b,base.mudancas))
    }).catch(()=>{if(ativo)erro('Não foi possível comparar os desenhos. Recarregue a página.')})
    return ()=>{ativo=false}
 },[hoje.bpmn_xml,compararXml,base.mudancas])
 useEffect(()=>{
    if(!e||!futuro)return
    const overlays=e.get('overlays')
    overlays.remove({type:'mudanca'})
    for(const c of lista)if(c.depois&&e.get('elementRegistry').get(c.id)){
        const html=document.createElement('span')
        html.className='etiqueta-ia etiqueta-mudanca'
        html.textContent=c.tipo
        overlays.add(c.id,'mudanca',{position:{top:-24,left:0},html})
    }
 },[e,lista,futuro])
 async function criar(ia,controle){
    if(montando)return
    if(futuro&&!await dialogo('Substituir o futuro?','O desenho futuro e as conferências serão substituídos. Hoje ficará igual.','Substituir',undefined,150,'Cancelar',controle))return
    if(!await salvar())return erro('Aguarde o salvamento e tente novamente.')
    bloquear(true)
    dizer(ia?'Montando o futuro com '+aceitas.length+(aceitas.length===1?' sugestão.':' sugestões.')+' Você pode continuar em outra etapa.':'Copiando o processo de hoje…')
    try{
        if(ia){
            const falha=await analisar(undefined,true,futuro?{id:futuro.id,revision:rev()}:null)
            if(falha){
                await revisao.carregar()
                return dizer(falha==='conflito'?'O futuro mudou. Confira a versão salva.':falha!=='falha'&&mensagens[falha]||'Não foi possível montar o futuro. Nada mudou. Tente novamente ou comece de uma cópia.')
            }
        }else await rpc('copiar_hoje',{p:hoje.id})
        await revisao.carregar()
        dizer('Confira as mudanças. O processo de hoje não foi alterado.')
    }catch{dizer('Não foi possível consultar o resultado. Recarregue a página.')}
    finally{bloquear(false)}
 }
 async function atualizar(acao,c,ids){
    try{
        if(!await salvar())throw Error()
        await rpc('rever_futuro',{acao,f:futuro.id,r:rev(),el:c?.id,t:c?.tipo,ids,v:hoje.revision})
        await revisao.carregar()
        dizer(acao==='descartar'?'Futuro descartado. Hoje ficou igual.':'Mudanças atualizadas.')
    }catch{erro('Não foi possível atualizar o futuro. Confira a conexão e a revisão salva.')}
 }
 async function descartar(ev){
    if(await dialogo('Descartar o futuro?','Você perderá o desenho futuro, os motivos e as conferências. Hoje e as sugestões serão preservados.','Descartar',undefined,150,'Cancelar',ev.currentTarget))await atualizar('descartar')
 }
 async function trazer(c){
    const n=c.antes
    try{
        const model=e.get('modeling'),registro=e.get('elementRegistry'),m=e.get('moddle')
        const bo=m.create('bpmn:'+n.classe,{id:n.id})
        Object.assign(bo,propriedades(m,bo,{nome:n.nome,...n.props}))
        const forma=e.get('elementFactory').createShape({type:bo.$type,businessObject:bo})
        const raia=registro.getAll().find(x=>x.type==='bpmn:Lane'&&x.businessObject.name===n.raia)
        const v=e.get('canvas').viewbox()
        model.createShape(forma,{x:v.x+v.width/2,y:raia?raia.y+raia.height/2:v.y+v.height/2},raia?.parent||e.get('canvas').getRootElement())
        let falta=false
        for(const l of n.links){
            const a=registro.get(l.de),b=registro.get(l.para)
            try{
                if(!a||!b||!e.get('rules').allowed('connection.create',{source:a,target:b}))throw Error()
                const f=model.connect(a,b)
                model.updateProperties(f,{name:l.nome,conditionExpression:l.condicao?m.create('bpmn:FormalExpression',{body:l.condicao}):undefined})
                if(l.padrao)model.updateProperties(a,{default:f.businessObject})
            }catch{falta=true}
        }
        if(falta)await atualizar('pendente',{...c,tipo:'Ligação'},[])
        else if(c.pendente)await atualizar('confirmar',c)
    }catch{erro('Confira a posição da etapa e refaça as ligações em Estrutura.')}
 }
 useEffect(()=>{if(revisao.pronto)publicar(revisao.dados)},[revisao.dados,revisao.pronto])
 return {lista,aceitas,editarEtapa,criar,descartar,atualizar,trazer,ocupado:montando,pronto:revisao.pronto,aviso:aviso||(base.montando?'Montando o futuro. Você pode continuar em outra etapa.':''),
    mudou:futuro&&hoje.revision>futuro.hoje_visto,pendentes:lista.filter(x=>x.pendente).length}
}

function Frase({texto}){
 const ref=useRef()
 const [longo,medir]=useState(false),[aberto,abrir]=useState(false)
 useEffect(()=>{
    const el=ref.current
    const obs=new ResizeObserver(()=>{if(!aberto)medir(el.scrollHeight>el.clientHeight+1)})
    obs.observe(el)
    return ()=>obs.disconnect()
 },[texto,aberto])
 return <><p ref={ref} className={aberto?'':'resumo-mudanca'}>{texto.charAt(0).toLocaleUpperCase('pt-BR')+texto.slice(1)}</p>
    {longo&&<button className="link" aria-expanded={aberto} onClick={()=>abrir(!aberto)}>{aberto?'Recolher':'Ler mudança completa'}</button>}</>
}
export function Mudancas({proposta,contexto,historico,plano,editar,localizar,conferir,desenhar,seguir,proxima}){
 if(proposta)return <Decisoes key={proposta.conversa} {...contexto} proposta={proposta} localizar={localizar}/>
 const {lista,aceitas,criar,atualizar,trazer,ocupado,mudou}=plano
 const sem=aceitas.filter(s=>!lista.some(c=>c.sugestoes.includes(s.id)))
 return <div className="mudancas">
    {historico&&!lista.length&&<p>Nenhuma mudança nas etapas.</p>}
    {!historico&&!conferir&&<>
        <p className="nota" role="status">{plano.aviso||'Confira as mudanças. O processo de hoje não foi alterado.'}</p>
        {mudou&&<div className="nota">Hoje mudou depois deste desenho. {editar&&<button onClick={()=>atualizar('dispensar')}>Dispensar aviso</button>}</div>}
        <p>{lista.length?quantidade(lista.length):'O futuro é igual ao processo de hoje.'}</p>
    </>}
    {['Nova','Alterada','Removida'].map(tipo=>{
        const itens=lista.filter(c=>c.tipo===tipo&&(!conferir||c.pendente))
        return itens.length>0&&<section key={tipo}><h3>{tipo}s · {itens.length}</h3>
            {itens.map(c=><article key={c.id}>
                {historico?<strong>{c.nome}</strong>:c.depois?<><button className="link" onClick={()=>localizar(c.id)}>{c.nome}</button><Frase texto={c.descricao}/></>:<details><summary>{c.nome}</summary>
                    <p>{[c.antes.raia,...Object.values(c.antes.props)].filter(Boolean).join(' · ')||'Sem outros dados em Hoje.'}</p>
                </details>}
                {(historico||!c.depois)&&<Frase texto={c.descricao}/>}
                {aceitas.filter(s=>c.sugestoes.includes(s.id)).map(s=><p key={s.id}><strong>Motivo:</strong> {titulo(s)}</p>)}
                {editar&&aceitas.length>0&&<details><summary>{c.sugestoes.length?'Trocar sugestão':'Ligar a uma sugestão'}</summary>
                    <label>Sugestão aceita<select value={c.sugestoes[0]||''} onChange={ev=>atualizar('ligar',c,ev.target.value?[ev.target.value]:[])}>
                        <option value="">Sem sugestão</option>
                        {aceitas.map(s=><option key={s.id} value={s.id}>{titulo(s)}</option>)}
                    </select></label>
                </details>}
                {c.pendente&&(editar?<button className="acao-revisao" onClick={()=>atualizar('confirmar',c)}>Confirmar mudança</button>:<p>A conferir</p>)}
                {desenhar&&!c.depois&&<button className="acao-revisao" onClick={()=>trazer(c)}>Trazer de Hoje</button>}
            </article>)}
        </section>
    })}
    {!conferir&&!!sem.length&&<><h3>Sem mudança no desenho</h3>{sem.map(s=><p key={s.id}>{titulo(s)}</p>)}</>}
    {!historico&&!conferir&&<Button v={plano.pendentes?'outline':'default'} onClick={seguir}>Ir para {proxima}</Button>}
    {!conferir&&editar&&!!aceitas.length&&<Button v="outline" disabled={ocupado} onClick={ev=>criar(true,ev.currentTarget)}>Montar nova proposta</Button>}
 </div>
}

function Decisoes({proposta:v,p,salvar,rpc,localizar,revisao,e,xml,rev,concluir}){
 const [ocupado,ocupar]=useState(false),[aviso,dizer]=useState('')
 const [afetadas,definir]=useState()
 const [decisoes,marcar]=useState(v.decisoes)
 const sequencia=useRef(v.sequencia)
 const fila=useRef({salvo:v.decisoes,gravando:false})
 const [pendente,aguardar]=useState(false)
 async function escolher(d){
    const f=fila.current
    marcar(d)
    f.proxima=d
    if(f.gravando)return
    f.gravando=true
    aguardar(true)
    dizer('')
    try{
        while(f.proxima){
            const atual=f.proxima
            f.proxima=null
            await rpc('decidir_respostas',{p:p.id,c:v.conversa,s:sequencia.current,acao:'marcar',d:atual})
            sequencia.current++
            f.salvo=atual
        }
        void revisao.carregar()
    }catch{
        f.proxima=null
        marcar(f.salvo)
        dizer('Não foi possível salvar. Voltamos à última seleção salva. Recarregue para conferir alterações de outras pessoas.')
    }finally{f.gravando=false;aguardar(false)}
 }
 useEffect(()=>{
    let ativo=true
    conflitos(p.bpmn_xml,v.propostas).then(a=>{if(ativo)definir(a)}).catch(()=>dizer('Não foi possível comparar. Recarregue o processo.'))
    return ()=>{ativo=false}
 },[p.bpmn_xml,v.propostas])
 useEffect(()=>{
    if(!e)return
    const overlays=e.get('overlays')
    return ()=>overlays.remove({type:'previa-resposta'})
 },[e])
 const aceitas=decisoes.map((d,i)=>d&&!afetadas?.[i])
 const total=aceitas.filter(Boolean).length
 async function enviar(acao,d,origem){
    if(acao==='descartar'&&!await dialogo('Descartar mudanças?', 'As decisões serão perdidas. O desenho continuará igual.', 'Descartar',undefined,150,'Cancelar',origem))return
    ocupar(true);dizer('')
    try{
        const args={p:p.id,c:v.conversa,s:sequencia.current,acao,d}
        if(acao==='aplicar'){
            if(!await salvar())throw Error()
            args.r=rev()
            const antes=xml()
            try{args.x=await aplicar(antes,v.propostas.filter((_,i)=>d[i]))}
            catch{return dizer('Confira as ligações e os valores alterados. Nenhuma mudança foi aplicada.')}
            if(antes!==xml()||rev()!==args.r)throw Error()
        }
        await rpc('decidir_respostas',args)
        sequencia.current++
if(acao==='aplicar')concluir({...p,bpmn_xml:args.x,revision:args.r+1},quantidade(total)+(total===1?' aplicada.':' aplicadas.')+' A versão anterior está no histórico.')
        else {await revisao.carregar();concluir(null,'Mudanças descartadas.')}
    }catch{dizer('Não foi possível salvar. Recarregue para conferir as alterações de outras pessoas.')}
    finally{ocupar(false)}
 }
 function ver(c){
    if(!e)return
    localizar(c.id)
    const overlays=e.get('overlays')
    overlays.remove({type:'previa-resposta'})
    if(!e.get('elementRegistry').get(c.id))return
    const html=document.createElement('span')
    html.className='previa-resposta'
    html.textContent=c.depois
    overlays.add(c.id,'previa-resposta',{position:{top:-40,left:0},html})
 }
 return <div className="mudancas decisoes">
    <p>A conversa sugere {quantidade(v.propostas.length)}. Nada foi alterado ainda.</p>
    {!afetadas&&<p role="status">Comparando com Hoje…</p>}
    {v.propostas.map((c,i)=><article key={i}>
        {c.contradiz&&<strong>Contradiz o que foi confirmado</strong>}
        <button className="link" onClick={()=>ver(c)}>{c.nome}</button>
        {c.questao&&<p>{c.questao}</p>}
        <p>Hoje · {c.antes||'Sem valor'}</p>
        <p>Proposta · {c.depois||'Sem valor'}</p>
        {c.base&&<small>Etapas e ligações dependentes são decididas juntas.</small>}
        {(c.trechos||[c.trecho]).map(t=><blockquote key={t}>{t}</blockquote>)}
        {afetadas?.[i]?<p>Esta parte mudou desde a conversa. Confira em Hoje. A proposta ficou de fora.</p>:
        <label><input type="checkbox" checked={aceitas[i]} disabled={ocupado} onChange={()=>escolher(aceitas.map((d,k)=>i===k?!d:d))}/>
            Aceitar {({responsavel:'responsável',descricao:'descrição',tempo:'tempo em minutos',saidas:'saídas'})[c.campo]||c.campo}</label>}
    </article>)}
    <p role="status">{aviso||quantidade(total)+(total===1?' aceita':' aceitas')}</p>
    <Button disabled={!total||ocupado||pendente||!afetadas||!e} onClick={()=>enviar('aplicar',aceitas)}>Aplicar {quantidade(total)}</Button>
    <Button v="outline" disabled={ocupado||pendente} onClick={ev=>enviar('descartar',aceitas,ev.currentTarget)}>Descartar mudanças</Button>
 </div>
}
