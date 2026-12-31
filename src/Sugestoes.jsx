import {useState,useEffect,useRef} from 'react'
import {Sparkles,ArrowRight} from 'lucide-react'
import {Adicionar,Tipo} from './Conferencia'
import {Carregando,Badge,Button,Card} from './ui'
import {perguntas,caminhos} from './opcoes'

export const mensagens={
    acesso:'Peça acesso de Editor ao Administrador para analisar.',
    insuficiente:'Ainda há pouca informação para analisar. Acrescente outra atividade ou descreva a atual e salve.',
    grande:'O conteúdo ultrapassa 60.000 caracteres. Reduza os textos ou divida o processo em Hoje.',
    limite:'Você usou os pedidos de hoje. Tente novamente amanhã.',
    teto:'O limite mensal foi atingido. As sugestões salvas continuam disponíveis.',
    andamento:'Este processo já está em análise. Aguarde o resultado.',
    falha:'Não foi possível concluir a análise. O processo não mudou. Tente novamente.',
    indisponivel:'A análise por IA não está disponível no momento.'
}
const data=d=>new Date(d).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
const fonte=x=>x.origens?.length?<p className="evidencia">Com base em: {x.origens.join(' • ')}</p>:null

function Decisao({s,r,editar}){
    const [modo,mudar]=useState(''),[texto,ajustar]=useState(s.ajuste||s.original),[motivo,escolher]=useState('')
    const [ocupado,bloquear]=useState(false)
    const titulo=useRef(null)
    async function salvar(estado,novo,mot){
        bloquear(true)
        if(await r.alterar('decidir',{i:s.id,estado,novo,mot}))mudar('')
        bloquear(false)
        requestAnimationFrame(()=> (titulo.current||document.querySelector('.sugestoes h1'))?.focus())
    }
    useEffect(()=>{
        if(location.hash==='#sugestao-'+s.id)requestAnimationFrame(()=>titulo.current?.focus())
    },[s.id])
    const d=s.dados
    return <article className="decisao">
        <h3 id={'sugestao-'+s.id} ref={titulo} tabIndex={-1}>{s.ajuste||s.original}</h3>
        {s.ajuste&&<details><summary>Texto original</summary>{s.original}</details>}
        <p>{d.motivo}</p>
        {d.caminho&&<p><strong>{d.caminho}</strong> · {d.necessidade}</p>}
        {d.reconsideracao&&<p>O que mudou · {d.reconsideracao}</p>}
        {fonte(d)}
        <dl>{[['Esforço',d.esforco],['Risco',d.risco],['Primeiro passo',d.passo]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {s.data&&<p><strong>{s.situacao==='aceita'?'Aceita':s.situacao==='nova'?'Recuperada':'Descartada'}</strong> · {s.nome||'Perfil encerrado'} · {data(s.data)} {s.situacao==='descartada'&&s.motivo}</p>}
        {s.situacao==='aceita'&&<p>{s.execucao||'A fazer'} · {s.responsavel_nome||'Sem responsável'} · {s.prazo?s.prazo.split('-').reverse().join('/'):'Sem prazo'} · <a href={'/melhorias#melhoria-'+s.id}>Ver em Melhorias</a></p>}
        {editar&&<fieldset disabled={ocupado}>
            {modo==='ajuste'?<><label>O que muda<textarea autoFocus maxLength={2000} value={texto} onChange={e=>ajustar(e.target.value)}/></label>
                <Button disabled={!texto.trim()} onClick={()=>salvar('aceita',texto)}>Confirmar ajuste</Button></>:
            modo==='descarte'?<><label>Motivo opcional<select autoFocus value={motivo} onChange={e=>escolher(e.target.value)}>
                <option value="">Sem motivo</option>{['Não resolve','Difícil de fazer','Já tentamos','Outro'].map(t=><option key={t}>{t}</option>)}
            </select></label><Button onClick={()=>salvar('descartada',null,motivo)}>Confirmar descarte</Button></>:
            s.situacao==='descartada'?<Button v="outline" onClick={()=>salvar('nova')}>Recuperar</Button>:
            <div className="bar">{s.situacao!=='aceita'&&<Button v="outline" onClick={()=>salvar('aceita')}>Aceitar</Button>}
                <Button v="outline" onClick={()=>mudar('ajuste')}>Ajustar</Button>
                <Button v="ghost" onClick={()=>mudar('descarte')}>Descartar</Button></div>}
            {modo&&<button onClick={()=>{mudar('');titulo.current.focus()}}>Cancelar</button>}
        </fieldset>}
    </article>
}

export default function Sugestoes({revisao:r,leitor,analisar,situacao,seguir,proxima,voltar}){
    const {analise:a,ultima,sugestoes:itens=[],notas}=r.dados
    const problemas=notas.filter(n=>n.tipo==='problema')
    const [respostas,definir]=useState(null),[novo,abrir]=useState(false),[erro,avisar]=useState(''),[enviando,enviar]=useState(false)
    const q=respostas||a?.respostas||[0,0,0,0,0]
    const ocupado=enviando||ultima==='andamento'
    const titulo=useRef(null)
    const editar=!leitor&&!!analisar
    const resultado=a?.resultado
    const principal=resultado?.comparacao.find(c=>c.caminho===resultado.principal)
    const descartadas=itens.filter(s=>s.situacao==='descartada')
    const pendentes=itens.filter(s=>s.situacao==='nova').length
    const aceitas=itens.filter(s=>s.situacao==='aceita').length
    const grupos=new Set([...(resultado?.problemas||[]).map(n=>n.texto),...itens.map(s=>s.problema)])
    const codigo=erro||(!ocupado&&ultima==='falha'?'falha':'')
    useEffect(()=>{if(a)abrir(false)},[a?.id])
    async function pedir(){
        r.informar('')
        enviar(true)
        avisar('')
        titulo.current.focus()
        const timer=setTimeout(r.carregar,1000)
        try{avisar(await analisar(q)||'')}catch{avisar('falha')}
        finally{clearTimeout(timer);await r.carregar();enviar(false)}
    }
    return <main className="sugestoes">
        <h1 tabIndex={-1} ref={titulo}>O que atrapalha e como melhorar?</h1>
        {r.ativo&&r.pronto===null?<p role="alert">Falha na consulta. <Button v="outline" onClick={r.carregar}>Tentar novamente</Button></p>:r.ativo&&!r.pronto&&!ocupado?<Carregando/>:<p role="status">{ocupado?'Analisando o processo. Você pode continuar em outra etapa.':!r.ativo?'Abra um processo conectado para consultar sugestões.':r.aviso||(resultado?'Análise concluída.':'')}</p>}
        {codigo&&<p role="alert">{mensagens[codigo]||mensagens.falha} {['insuficiente','grande'].includes(codigo)&&<button className="link" onClick={()=>voltar(false)}>Ir para Hoje</button>}</p>}
        {r.pronto&&!editar&&!a&&!ocupado&&<p>Um Editor precisa iniciar a análise.</p>}
        {r.pronto&&editar&&!ocupado&&(!a||novo)&&<div className="grade-analise">
            <Card titulo="Problemas registrados" descricao={problemas.length?'Inclua o que ainda falta.':'Sem problemas registrados, as sugestões serão menos precisas.'}>
                {problemas.map(n=><article key={n.id}><strong>{n.texto}</strong><p>{r.rotulo(n.elemento)}</p><Tipo n={n} r={r} editar/></article>)}
                <Adicionar r={r} mostrarAviso={false}/>
            </Card>
            <Card titulo="Contexto do processo" descricao="Responda o que souber.">
                {perguntas.map(([pergunta,...opcoes],i)=><label key={pergunta}>{pergunta}
                    <select value={q[i]} onChange={e=>definir(q.map((v,k)=>k===i?Number(e.target.value):v))}>
                        {['Não sei',...opcoes].map((t,k)=><option key={t} value={k}>{t}</option>)}
                    </select></label>)}
                <p className="aviso-envio">O conteúdo deste processo será enviado à Anthropic, fora do Brasil. Retire dados pessoais antes.</p>
                <Button onClick={pedir}><Sparkles size={16}/>Pedir sugestões</Button>
                {a&&<button onClick={()=>abrir(false)}>Cancelar</button>}
            </Card>
        </div>}
        {resultado&&<>
            <div className="grade-analise resultado">
                <section className="recomendacao">
                    <Badge> Sugestão da IA, a confirmar </Badge>
                    {resultado.preliminar&&<strong> Preliminar</strong>}
                    {situacao==='Desatualizada'&&<strong> Desatualizada</strong>}
                    <h2>{resultado.principal}</h2>
                    <p>{caminhos[resultado.principal]}</p>
                    <p><strong>Por que este caminho?</strong> {principal.motivo} {resultado.desempate}</p>
                    {fonte(principal)}
                    <p><strong>Confiança {resultado.confianca.toLowerCase()}</strong> · {resultado.porque}</p>
                    <div className="bar"><strong>{pendentes?pendentes+' a decidir':aceitas+(aceitas===1?' aceita':' aceitas')}</strong>
                        <Button v={pendentes?'outline':'default'} onClick={seguir}>Ir para {proxima}<ArrowRight size={16}/></Button></div>
                </section>
                <div>
                    {!grupos.size&&<p>Nenhum problema identificado. Registre um problema e peça de novo.</p>}
                    {[...grupos].map(texto=>{
                        const n=problemas.find(x=>x.texto===texto)
                        const x=resultado.problemas.find(x=>x.texto===texto)
                        const lista=itens.filter(s=>s.problema===texto&&s.situacao!=='descartada')
                        return <Card key={texto} titulo={texto} descricao={n?r.rotulo(n.elemento):x?.observado?'Observado pela IA':'Registro da análise'}>
                            {n?.resolvida&&<p>Problema resolvido</p>}{n&&<Tipo {...{n,r,editar}}/>}
                            {!n&&x?.observado&&<>{fonte(x)}{editar&&<button className="outline" onClick={()=>r.alterar('problema',{t:texto,el:x.refs[0]})}>Confirmar problema</button>}</>}
                            {!lista.length&&<p>{x?.falta||'Sem sugestão nesta análise.'}</p>}
                            {lista.map(s=><Decisao key={s.id} {...{s,r,editar}}/>)}
                        </Card>
                    })}
                </div>
            </div>
            {descartadas.length>0&&<details><summary>Descartadas · {descartadas.length}</summary>{descartadas.map(s=><Decisao key={s.id} {...{s,r,editar}}/>)}</details>}
            <details><summary>Comparar os sete caminhos</summary>{resultado.comparacao.map(c=><article key={c.caminho}><strong>{c.caminho} · Aderência {c.aderencia.toLowerCase()}</strong><p>{c.motivo}</p>{fonte(c)}</article>)}</details>
            {resultado.humanas&&<details><summary>Decisões que ficam com pessoas</summary>{resultado.humanas}</details>}
            {resultado.duvidas&&<details><summary>O que pode mudar esta recomendação</summary>{resultado.duvidas}</details>}
            <footer className="bar">Revisão {a.revision} · {a.nome||'Perfil encerrado'} · {data(a.inicio)} · {a.fornecedor} · {a.modelo}
                {editar&&!ocupado&&!novo&&<Button v="outline" onClick={()=>{abrir(true);titulo.current.focus()}}>Pedir de novo</Button>}
            </footer>
        </>}
    </main>
}
