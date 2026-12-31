import {useState,useEffect,useRef} from 'react'
import {flushSync} from 'react-dom'
import {ChevronDown,ChevronRight} from 'lucide-react'
import {Carregando,Button,Modal} from './ui'
import {Alternar,Tabela} from './Lista'
import {sugestoes} from './Fluxo'
import {prioridades,sugerir} from './prioridade'

const estados=['A fazer','Em andamento','Feita','Cancelada']
const grupos=['Atrasadas',...prioridades,'Feitas','Canceladas']
function classificar(s,hoje){
    const [nivel,motivo]=sugerir(s)
    const dias=(hoje-Date.parse(s.prazo))/86400000
    const grupo=s.execucao==='Feita'?'Feitas':s.execucao==='Cancelada'?'Canceladas':dias>0?'Atrasadas':nivel
    return {...s,nivel,motivo,grupo,dias}
}
function opcoes(mapa){
    return Object.entries(mapa).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,nome])=><option key={id} value={id}>{nome}</option>)
}
const url=p=>'/processo/'+p+sugestoes.caminho
function Prazo({valor,ocupada,alterar}){
    const [aberto,abrir]=useState(false)
    const campo=useRef()
    const texto=valor?.split('-').reverse().join('/')||'Sem prazo'
    function escolher(){
        flushSync(()=>abrir(true))
        campo.current.focus()
        try{campo.current.showPicker?.()}catch{ /* O campo nativo continua acessível pelo teclado. */ }
    }
    if(!aberto)return <button className="prazo" disabled={ocupada} onClick={escolher}
        aria-label={'Prazo, '+texto}>
        {texto}</button>
    return <input type="date" aria-label="Prazo" ref={campo} defaultValue={valor||''}
        onBlur={()=>abrir(false)} onKeyDown={e=>{if(e.key==='Escape')abrir(false)}}
        onChange={e=>{abrir(false);alterar(e.target.value||null)}}/>
}
export default function Melhorias({w,uid,rpc,leitor,menu}){
    const [abertos,expandir]=useState(history.state?.abertos||{})
    const [filtrosAbertos,mostrar]=useState(history.state?.filtrosAbertos||false)
    const [base,definir]=useState(),[erro,avisar]=useState(''),[msg,anunciar]=useState('')
    const [ocupada,bloquear]=useState(''),[modal,perguntar]=useState()
    const [params,filtrar]=useState(()=>new URLSearchParams(location.search))
    const [limite,ampliar]=useState(history.state?.limite||30)
    const retorno=useRef(history.state?.topo)
    const alvo=useRef(location.hash.slice(1)),pagina=useRef()
    function mudar(k,v){
        const novos=new URLSearchParams(k?params:'')
        if(k==='filtro'&&!v)novos.delete('bloco')
        if(v)novos.set(k,v)
        else novos.delete(k)
        history.replaceState(null,'',location.pathname+(novos.size?'?'+novos:''))
        alvo.current=''
        expandir({})
        filtrar(novos)
        ampliar(30)
        anunciar('')
    }
    const atrasadas=params.get('filtro')==='atraso'
    async function carregar(){
        avisar('')
        definir(null)
        try{
            const [plano,visao]=await Promise.all([rpc('melhorias',{w}),atrasadas?rpc('visao',{w,bloco:'atencao',filtro:'atraso'}):null])
            definir({...plano,ids:new Set(visao?.itens.flatMap(p=>p.marcas.atraso))})
        }
        catch(e){avisar(e.message==='Sem acesso'?'Você perdeu o acesso ao espaço. Volte a Processos.':'Não foi possível carregar as melhorias. Confira sua conexão.')}
    }
    useEffect(()=>{void carregar()},[])
    const {itens=[],pessoas={},pendentes={}}=base||{}
    const agora=new Date()
    const hoje=Date.UTC(agora.getFullYear(),agora.getMonth(),agora.getDate())
    const processo=params.get('processo'),responsavel=params.get('responsavel'),situacao=params.get('situacao')
    const lista=itens.filter(s=>(!atrasadas||base?.ids.has(s.id))&&(!processo||s.processo===processo)&&(!situacao||s.execucao===situacao)&&
        (!responsavel||(s.responsavel||'sem')===(responsavel==='eu'?uid:responsavel)))
        .map(s=>classificar(s,hoje)).sort((a,b)=>grupos.indexOf(a.grupo)-grupos.indexOf(b.grupo)||(a.grupo==='Atrasadas'?b.dias-a.dias:0))
    useEffect(()=>{
        if(!base)return
        if(alvo.current){
            const i=lista.findIndex(s=>'melhoria-'+s.id===alvo.current)
            if(i>=limite){ampliar(i+1);return}
            if(i>=0&&!document.getElementById(alvo.current)){
                expandir(atual=>({...atual,[lista[i].grupo]:true}))
                return
            }
            const linha=document.getElementById(alvo.current)
            alvo.current=''
            if(linha){
                linha.focus()
            }else pagina.current.querySelector('h1').focus()
        }else if(retorno.current){pagina.current.scrollTop=retorno.current;retorno.current=0}
    },[base,limite,abertos])
    async function salvar(s,d){
        bloquear(s.id)
        anunciar('')
        avisar('')
        try{
            const versao=await rpc('acompanhar',{w,i:s.id,v:s.versao,anterior:s.responsavel??null,d})
            const atual={...s,...d,versao}
            if(atual.execucao!=='Feita'){atual.resultado=null;atual.comentario_resultado=null}
            alvo.current='melhoria-'+s.id
            if(atrasadas)await carregar()
            else definir({...base,itens:itens.map(x=>x.id===s.id?atual:x)})
            anunciar('Alterações salvas. '+atual.execucao+'.')
            perguntar(null)
        }catch(e){
            avisar(e.message==='Conflito'?'Outra pessoa alterou esta melhoria. Recarregue antes de editar.':
                e.message==='Sem acesso'?'Sem permissão para editar esta melhoria. Confira seu acesso.':'Não foi possível salvar. Verifique a conexão e tente novamente.')
        }finally{bloquear('')}
    }
    const falha=erro&&<p role="alert">{erro} <Button v="outline" onClick={()=>{perguntar(null);carregar()}}>Recarregar</Button></p>
    function linha(s){
        const editar=!leitor||s.responsavel===uid
        const nome=pessoas[s.responsavel]||'Sem responsável'
        const concluir=origem=>perguntar({s,origem:origem.closest('tr')})
        return <tr key={s.id} tabIndex={-1} id={'melhoria-'+s.id}>
            <td><div className="identificacao"><div>
                <a className="processo-link" href={url(s.processo)+'#sugestao-'+s.id}
                    onClick={()=>history.replaceState({topo:pagina.current.scrollTop,limite,abertos,filtrosAbertos},'',location.href)}>{s.mudanca}</a>
                <span>{s.nome} · {s.problema}</span>
                {s.grupo==='Atrasadas'&&<strong className="atraso">Atrasada há {s.dias===1?'1 dia':s.dias+' dias'}</strong>}
            </div></div></td>
            <td>{leitor?s.nivel:<span className="valor-editavel"><select aria-label="Prioridade" disabled={!!ocupada} value={s.prioridade||''} onChange={e=>salvar(s,{prioridade:e.target.value||null})}>
                <option value="">{s.prioridade?'Usar sugestão':s.nivel+' sugerida'}</option>{prioridades.map(x=><option key={x}>{x}</option>)}</select></span>}
                <small>{s.motivo}</small></td>
            <td>{leitor?<strong>{nome}</strong>:<span className="valor-editavel"><select className={!s.responsavel?'sem-pessoa':''} aria-label="Responsável" disabled={!!ocupada} value={s.responsavel||''}
                onChange={e=>salvar(s,{responsavel:e.target.value||null})}><option value="">Sem responsável</option>{opcoes(pessoas)}</select></span>}</td>
            <td>{leitor?s.prazo?.split('-').reverse().join('/')||'Sem prazo':<Prazo valor={s.prazo} ocupada={!!ocupada} alterar={prazo=>salvar(s,{prazo})}/>}</td>
            <td>{editar?<span className="valor-editavel"><select aria-label="Situação" disabled={!!ocupada} value={s.execucao}
                onChange={e=>e.target.value==='Feita'?concluir(e.target):salvar(s,{execucao:e.target.value})}>
                {estados.map(x=><option key={x}>{x}</option>)}</select></span>:s.execucao}
                {s.execucao==='Feita'&&(editar?<button className="link" onClick={e=>concluir(e.currentTarget)}>{resultado(s)}</button>:<small>{resultado(s)}</small>)}</td>
        </tr>
    }
    function resultado(s){return s.resultado==='Ainda não sei'?'Resultado a confirmar':'Resolvido? '+s.resultado}
    return <main ref={pagina} className="processos melhorias"><div className="conteudo-lista">
        <header className="titulo-lista"><h1 tabIndex={-1}>Melhorias</h1>{menu}</header>
        {atrasadas&&<p className="recorte"><button className="outline" onClick={()=>mudar('filtro','')} aria-label="Remover filtro de melhorias atrasadas">Melhorias atrasadas ×</button></p>}
        {!modal&&falha}
        {!base&&!erro&&!msg?<Carregando/>:<div role="status">{ocupada?'Salvando…':msg}</div>}
        {base&&(!itens.length?<section className="sem-resultado"><h2>Nenhuma melhoria ainda</h2>
            <p>As sugestões aceitas nos processos aparecem aqui.</p>
            {Object.keys(pendentes).length?Object.entries(pendentes).map(([id,n])=><p key={id}><a href={url(id)}>Sugestões a decidir em {n}</a></p>):<a href="/">Ver processos</a>}</section>:<>
        <div className="ferramentas-lista">
            <Alternar titulo="Melhorias" opcoes={['Todas','Minhas']} ativo={responsavel==='eu'} escolher={v=>mudar('responsavel',v?'eu':'')}/>
            <button className="outline filtrar" aria-expanded={filtrosAbertos} aria-controls="filtros-plano" onClick={()=>mostrar(!filtrosAbertos)}>Filtrar{(processo||responsavel||situacao)?' ('+[processo,responsavel,situacao].filter(Boolean).length+')':''}</button>
            <div id="filtros-plano">
            <label>Processo<select value={processo||''} onChange={e=>mudar('processo',e.target.value)}><option value="">Todos</option>{opcoes(Object.fromEntries(itens.map(s=>[s.processo,s.nome])))}</select></label>
            <label>Responsável<select value={responsavel==='eu'?uid:responsavel||''} onChange={e=>mudar('responsavel',e.target.value)}>
                <option value="">Todos</option><option value="sem">Sem responsável</option>{opcoes(pessoas)}</select></label>
            <label>Situação<select value={situacao||''} onChange={e=>mudar('situacao',e.target.value)}><option value="">Todas</option>{estados.map(x=><option key={x}>{x}</option>)}</select></label>
            </div>
            <span>{lista.length} {lista.length===1?'melhoria':'melhorias'}</span>
        </div>
        {!lista.length&&<div className="sem-resultado" role="status">Nenhuma melhoria atende aos filtros. <Button onClick={()=>mudar()}>Limpar filtros</Button></div>}
        {!!lista.length&&<Tabela agrupada classe="plano" titulos={['O que muda','Prioridade','Responsável','Prazo','Situação']}>
        {grupos.map((grupo,i)=>{
            const parte=lista.filter(x=>x.grupo===grupo)
            if(!parte.length)return null
            const titulo=grupo+' ('+parte.length+')'
            const linhas=lista.slice(0,limite).filter(x=>x.grupo===grupo)
            if(!linhas.length)return null
            const aberto=i<=3||(abertos[grupo]??!!situacao)
            return <tbody key={grupo} aria-labelledby={'grupo-'+i}>
                <tr className="grupo"><th id={'grupo-'+i} scope="rowgroup" colSpan={5}>
                    {i<=3?titulo:<button aria-expanded={aberto} onClick={()=>expandir({...abertos,[grupo]:!aberto})}>
                        {aberto?<ChevronDown size={16}/>:<ChevronRight size={16}/>}{titulo}</button>}
                </th></tr>
                {aberto&&linhas.map(linha)}
            </tbody>
        })}
        </Tabela>}
        {lista.length>limite&&<Button v="outline" onClick={()=>ampliar(limite+30)}>Carregar mais</Button>}
        </>)}
        {modal&&<Modal titulo="O problema foi resolvido?" origem={modal.origem} fechar={()=>perguntar(null)}>
            <form onSubmit={e=>{e.preventDefault();salvar(modal.s,{execucao:'Feita',...Object.fromEntries(new FormData(e.target))})}}>
                <p>{modal.s.problema}</p>
                <label>Resultado<select name="resultado" defaultValue={modal.s.resultado||'Ainda não sei'}>{['Sim','Em parte','Não','Ainda não sei'].map(x=><option key={x}>{x}</option>)}</select></label>
                <label>Comentário opcional<textarea name="comentario_resultado" maxLength={500} defaultValue={modal.s.comentario_resultado}/></label>
                {falha}<Button type="submit" disabled={!!ocupada}>Salvar resultado</Button>
            </form></Modal>}
    </div></main>
}
