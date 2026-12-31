import {useEffect,useRef,useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {Card,Carregando,Button} from './ui'

const titulos={atencao:'Precisa de atenção',cadeia:'Cadeia de valor',riscos:'Riscos',sistemas:'Sistemas usados'}
const tipos=['Gestão','Negócio','Apoio']
const nomes={
 alto:['risco alto sem controle','riscos altos sem controle'],
 meta:['meta fora','metas fora'],
 atraso:['melhoria atrasada','melhorias atrasadas'],
 aprovacao:['aprovação parada há mais de 7 dias','aprovações paradas há mais de 7 dias'],
 dono:['processo sem dono','processos sem dono'],
 processos:['processo','processos'],publicado:['publicado','publicados']
}
const contar=(itens,k)=>itens.reduce((s,p)=>s+(p.marcas[k]?.length||0),0)
const rotulo=(k,n)=>n+' '+nomes[k][Number(n!==1)]
function destino(bloco,filtro,area){
 const params=new URLSearchParams({bloco,filtro})
 if(area)params.set('area',area)
 return (bloco==='atencao'&&filtro==='atraso'?'/melhorias':'/')+'?'+params
}
export function Etiqueta({params,itens,area}){
 const chave=params.get('filtro'),bloco=params.get('bloco')
 if(!chave)return null
 const n=contar(itens,chave)
 const texto=bloco==='sistemas'?'Sistema · '+(itens[0]?.marcas[chave]?.[0]||chave):
 chave==='processos'?area||'Sem área':
 bloco==='riscos'?chave.replace('/',' / ')+' · '+n+(n===1?' risco':' riscos'):nomes[chave]?rotulo(chave,n):chave
 const limpar=new URLSearchParams(params)
 if(bloco==='cadeia')limpar.delete('area')
 limpar.delete('bloco');limpar.delete('filtro')
 return <p className="recorte"><a href={limpar.size?'/?'+limpar:'/'} aria-label={'Remover filtro · '+texto}>{bloco==='cadeia'&&chave!=='processos'?(area||'Sem área')+' · ':''}{texto} ×</a></p>
}
export function Ocorrencias({p,params}){
 const k=params.get('filtro'),b=params.get('bloco')
 if(!k||!p.marcas)return null
 const riscos=b==='riscos'||b==='atencao'&&k==='alto'
 if(!riscos&&!(b!=='sistemas'&&k==='meta'))return null
 return p.marcas[k].map((r,i)=><small key={i}>{riscos?[r.etapa||'Etapa sem nome',r.descricao||'Risco sem descrição',r.controle?'Controle · '+r.controle:'Sem controle'].join(' · '):r}</small>)
}
function Atencao({itens}){
 const linhas=['alto','meta','atraso','aprovacao','dono'].filter(k=>contar(itens,k))
 if(!linhas.length)return <p>Nada pendente</p>
 return linhas.map(k=>{
    const n=contar(itens,k)
    return <a className="acao-geral" key={k} href={destino('atencao',k)}>
        <strong>{k==='dono'&&n===itens.length?'Definir donos dos processos':rotulo(k,n)}</strong>
        <span>{k==='atraso'?'Ver melhorias':'Ver processos'} <ArrowRight size={16}/></span>
    </a>
 })
}
function Area({area,itens,macros,admin,classificar,leitor}){
 const [erro,aviso]=useState(false),[salvando,salvar]=useState(false)
 const grupos=new Map()
 for(const p of itens){
    if(!grupos.has(p.macro))grupos.set(p.macro,[])
    grupos.get(p.macro).push(p)
 }
 return <article>
    <details>
        <summary data-area={area.id}>{area.nome}</summary>
        {Array.from(grupos,([id,lista])=><div key={id||'sem'}>
            {id&&<strong>{macros.find(m=>m.id===id)?.nome}</strong>}
            {lista.map(p=><a key={p.id} href={'/processo/'+p.id}>{p.nome}</a>)}
        </div>)}
        {!itens.length&&<p>Sem processos</p>}
        {admin&&area.id&&<label>Classificação<select aria-label={'Classificação de '+area.nome} value={area.tipo||''} disabled={salvando} onChange={async e=>{
            aviso(false);salvar(true)
            try{await classificar(area.id,e.target.value||null)}catch{aviso(true)}finally{salvar(false)}
        }}><option value="">Sem classificação</option>{tipos.map(t=><option key={t}>{t}</option>)}</select></label>}
        {erro&&<p role="alert">Não foi possível classificar. Selecione novamente.</p>}
    </details>
    {!area.id&&!leitor&&<p>Para organizar, abra Organização nas ações de Processos.</p>}
    <div className="numeros">{['processos','publicado','meta'].map(k=>{
        const n=contar(itens,k)
        return n?<a key={k} className={k==='meta'?'pendencia':undefined} href={destino('cadeia',k,area.id||'sem')}>{rotulo(k,n)}</a>:null
    })}</div>
 </article>
}
function Cadeia({itens,areas,macros,...props}){
 const lista=areas.slice()
 if(itens.some(p=>!p.area))lista.push({nome:'Sem área',id:null})
 const classificada=areas.some(a=>a.tipo)
 return [...tipos,null].map(tipo=>{
    const grupo=lista.filter(a=>(a.tipo||null)===tipo)
    if(!grupo.length)return null
    return <div key={tipo||'sem'}>
        {classificada&&<h3>{tipo||'Sem classificação'}</h3>}
        <div className="areas-gerais">{grupo.map(a=><Area key={a.id||'sem'} area={a} macros={macros} {...props} itens={itens.filter(p=>p.area===a.id)}/>)}</div>
    </div>
 })
}
function Riscos({itens}){
 const sem=contar(itens,'Sem avaliação')
 const impactos=['Baixo','Médio','Alto']
 return <>
 {itens.some(p=>Object.keys(p.marcas).some(k=>k!=='Sem avaliação'))?
 <table className="matriz" aria-label="Chance por impacto">
 <thead><tr><th rowSpan={2} scope="col">Chance</th><th colSpan={3} scope="colgroup">Impacto</th></tr><tr>{impactos.map(i=><th key={i} scope="col">{i}</th>)}</tr></thead>
 <tbody>{['Alta','Média','Baixa'].map(c=><tr key={c}><th scope="row">{c}</th>{impactos.map(i=>{
    const k=c+'/'+i,lista=itens.flatMap(p=>p.marcas[k]||[])
    const n=lista.length,com=lista.filter(r=>r.controle).length
    const semControle=lista.filter(r=>r.alto&&!r.controle).length
    const alerta=semControle?semControle+' sem controle':''
    const descricao='Chance '+c+', impacto '+i+', '+n+(n===1?' risco':' riscos')+', '+com+' com controle'+(alerta?', '+alerta:'')
    return <td key={k}>{n?<a href={destino('riscos',k)} aria-label={descricao}><strong>{n}</strong><small>{com} com controle</small>{alerta&&<small className="pendencia">{alerta}</small>}</a>:<span aria-label={descricao} role="img">—</span>}</td>
 })}</tr>)}</tbody></table>:<p>Registre a chance e o impacto em Propriedades da etapa, em Riscos.</p>}
 {sem>0&&<a href={destino('riscos','Sem avaliação')}>{sem} sem avaliação</a>}
 </>
}
function Sistemas({itens}){
 const [todos,mostrar]=useState(false)
 const sistemas=new Map()
 for(const p of itens)for(const [k,[nome]] of Object.entries(p.marcas)){
    const dado=sistemas.get(k)||{nome,n:0}
    dado.n++
    sistemas.set(k,dado)
 }
 const lista=[...sistemas].sort((a,b)=>b[1].n-a[1].n||a[1].nome.localeCompare(b[1].nome,'pt-BR'))
 if(!lista.length)return <p>Informe o sistema em Propriedades da etapa.</p>
 return <>{lista.slice(0,todos?undefined:10).map(([k,{nome,n}])=><a key={k} className="acao-geral" href={destino('sistemas',k)}>
    <strong>{nome}</strong><span>{rotulo('processos',n)}</span></a>)}
    {lista.length>10&&<Button v="link" aria-expanded={todos} onClick={()=>mostrar(!todos)}>{todos?'Mostrar menos':'Ver todos'}</Button>}</>
}
const componentes={atencao:Atencao,cadeia:Cadeia,riscos:Riscos,sistemas:Sistemas}
export default function Visao({rpc,w,admin,leitor,menu}){
 const [dados,definir]=useState({})
 const pagina=useRef(),retorno=useRef(history.state?.posicao)
 async function carregar(bloco){
    const atualizar=d=>definir(base=>({...base,[bloco]:d}))
    atualizar(undefined)
    try{atualizar(await rpc('visao',{w,bloco}))}catch{atualizar(null)}
 }
 useEffect(()=>{
    function abrir(){Object.keys(titulos).forEach(carregar)}
    const voltar=e=>{if(e.persisted){retorno.current=history.state?.posicao;abrir()}}
    abrir()
    addEventListener('pageshow',voltar)
    return ()=>removeEventListener('pageshow',voltar)
 },[w])
 useEffect(()=>{
    if(retorno.current&&Object.keys(titulos).every(k=>dados[k]!==undefined)){
        pagina.current.scrollTop=retorno.current
        retorno.current=null
    }
 },[dados])
 async function classificar(a,t){
    await rpc('classificar_area',{w,a,t})
    definir(d=>({...d,cadeia:{...d.cadeia,areas:d.cadeia.areas.map(x=>x.id===a?{...x,tipo:t}:x)}}))
    requestAnimationFrame(()=>pagina.current.querySelector('[data-area="'+a+'"]')?.focus())
 }
 function bloco(k){
    const d=dados[k],Componente=componentes[k]
    return <Card titulo={titulos[k]}>{d===undefined?<Carregando/>:d===null?<p role="alert">Não foi possível carregar este bloco. <Button v="outline" onClick={()=>carregar(k)}>Tentar novamente</Button></p>:<Componente {...d} admin={admin} leitor={leitor} classificar={classificar}/>}</Card>
 }
 const base=Object.values(dados).find(Boolean)
 return <main ref={pagina} className="processos geral" onClick={e=>{
    if(e.target.closest('a'))history.replaceState({posicao:pagina.current.scrollTop},'',location.href)
 }}><div className="conteudo-lista">
    <header className="titulo-lista"><h1>Visão geral</h1>{menu}</header>
    {base?.itens.some(p=>p.incompleto)&&<p role="status">Dados incompletos. Alguns riscos e sistemas não puderam ser lidos.</p>}
    {base&&!base.itens.length?<Card titulo="Ainda não há processos" descricao="Aqui você verá as pendências, as áreas, os riscos e os sistemas do espaço.">
        <Button onClick={()=>location.assign('/')}>{leitor?'Ver processos':'Começar o primeiro processo'}</Button></Card>:
    <>{bloco('atencao')}{bloco('cadeia')}<div className="dupla-geral">{bloco('riscos')}{bloco('sistemas')}</div></>}
 </div></main>
}
