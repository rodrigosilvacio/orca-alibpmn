import {consultarAudio} from './audio'
import {Fragment} from 'react'
import {useAcervo,Organizacao,Gestao,nomeDe,opcoes} from './Acervo'
import { filtros, atualizarFiltro } from './filtros';
import { useState, useEffect, useRef } from 'react';
import { Button, Carregando, DesenhoFluxo, Modal, Opcoes } from './ui';
import { Sparkles, Search, MessagesSquare, PencilLine, Upload, Workflow, Info, FileUp } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import {primeiraPendencia,hoje,entrega,sugestoes,etapas,futuro,simulacao} from './Fluxo'
import { useDiscovery } from './useDiscovery';
import { filtro } from './busca';
import Editor from './Editor';
export function Relatorio({ r }) {
    return <details open><summary>{r.total} elementos · {r.gerados.length} posições geradas · {r.avisos.length} avisos</summary>
 <ul>{r.itens.map(({quantidade,nome,tipo,motivo},i)=><li key={i}><strong>{quantidade} × {tipo}</strong> · {nome} — {motivo}</li>)}</ul>
 {r.avisos.length ? r.avisos.map((s, i) => <p key={i}>{s}</p>) : 'Nenhum descarte identificado.'}</details>;
}
function Alteracao({ valor }) {
    if(!valor)return 'Sem data'
    const data = new Date(valor);
    const hoje = new Date();
    const ontem = new Date(hoje);
    ontem.setDate(hoje.getDate() - 1);
    const dia = data.toDateString();
    const relativo = dia === hoje.toDateString() ? 'Hoje' : dia === ontem.toDateString() ? 'Ontem' : '';
    const completo = data.toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'});
    return <time dateTime={data.toISOString()} title={completo}>
        {relativo ? relativo + ', ' + data.toLocaleTimeString('pt-BR', {timeStyle:'short'}) : data.toLocaleDateString('pt-BR')}
    </time>;
}

export function Alternar({titulo,opcoes,ativo,escolher}){
    return <div role="group" aria-label={titulo}>{opcoes.map((texto,i)=>
        <button key={texto} aria-pressed={ativo===!!i} onClick={()=>{if(ativo!==!!i) escolher(!!i)}}>{texto}</button>)}</div>
}
export function Tabela({titulos,children,classe='desktop',agrupada=false}){
    return <div className={classe+' tabela'}><table>
        <thead><tr>{titulos.map(t=><th scope="col" key={t}><span>{t}</span></th>)}</tr></thead>
        {agrupada?children:<tbody>{children}</tbody>}
    </table></div>
}
import {Etiqueta,Ocorrencias} from './Visao'
export default function Lista({ db,rpc,w,admin,conversa, lista, leitor, acao, mais, info, espacos, meus = false, filtrar, estado = "pronto", consultar }) {
    const [audio,mostrarAudio]=useState(false)
    useEffect(()=>{
        if(!db||leitor||!conversa)return
        let atual=true
        consultarAudio(db,w).then(res=>{if(atual)mostrarAudio(res.disponivel===true)}).catch(()=>{})
        return ()=>{atual=false}
    },[db,w,leitor,conversa])
    const arquivo = useRef(null);
    const discovery = useDiscovery(consultar);
    const [arrastando, arrastar] = useState(false);
    const [q, definirBusca] = useState(filtros().get('busca') || '');
    function busca(valor) {
        atualizarFiltro('busca', valor);
        definirBusca(valor);
    }
    const [modal, abrir] = useState(), [erro, aviso] = useState(''), [prev, prever] = useState(), [busy, esperar] = useState(false);
    const base=useAcervo(rpc,w)
    const [params,atualizar]=useState(filtros)
    const [expandido,expandir]=useState(false)
    const [gestao,gerir]=useState()
    function aplicar(nome,valor){
        atualizarFiltro(nome,valor)
        atualizar(filtros())
    }
    const tem=!!base.areas?.length
    const selecionado=(chave,lista)=>{
        const valor=params.get(chave)
        return tem&&(valor==='sem'||lista.some(x=>x.id===valor))?valor:''
    }
    const area=params.get('bloco')==='cadeia'?params.get('area'):selecionado('area',base.areas),dono=selecionado('dono',base.pessoas)
    const agrupar=base.areas?.length>1&&!q&&!meus&&!area&&!dono
    const grupos=agrupar&&params.get('agrupar')
    const quantidade=[area,dono,meus,grupos].filter(Boolean).length
    const lugar=p=>base.mapa?.[p.id]||{}
    const grupo=p=>[nomeDe(base.areas,lugar(p).area)||'Sem área',nomeDe(base.macros,lugar(p).macro)].filter(Boolean).join(' · ')
    const dados=lista.filter(p=>(!area||area===(lugar(p).area??p.area??'sem'))&&(!dono||dono===(lugar(p).dono||'sem'))&&filtro(p.nome).includes(filtro(q)))
    const prioridade=p=>lugar(p).aguarda?0:lugar(p).pendente?1:2
    dados.sort((a,b)=>prioridade(a)-prioridade(b)||(grupos?grupo(a).localeCompare(grupo(b),'pt-BR'):0))
    const inicioGrupo=(p,i)=>grupos&&(!i||grupo(p)!==grupo(dados[i-1]))
    const carregarTudo=!!(q||area||dono||grupos||base.itens?.some(x=>(x.aguarda||x.pendente)&&!lista.some(p=>p.id===x.id)))

    const [carregando, carregar] = useState(false);
    const [falhaPagina, falhou] = useState(false);
    async function proxima() {
        if (carregando || !mais) return;
        carregar(true);
        falhou(false);
        try { await mais(); }
        catch { falhou(true); }
        finally { carregar(false); }
    }
    useEffect(() => {
        if (carregarTudo && mais && !falhaPagina && !carregando) void proxima();
    }, [carregarTudo, lista, carregando, falhaPagina]);
    function importar(files) {
        if (files.length !== 1)
            return aviso('Envie um arquivo por vez.');
        const file = files[0];
        if (!/\.(xml|bpmn)$/i.test(file.name))
            return aviso('Escolha um arquivo .bpmn ou .xml.');
        esperar(true);
        aviso('');
        const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = ({ data }) => {
            esperar(false);
            w.terminate();
            if (data.erro)
                return aviso(data.erro);
            prever({ ...data, file, nome: data.nome || file.name.replace(/\.[^.]+$/, '') });
        };
        w.onerror = () => { w.terminate(); esperar(false); aviso('Falha ao ler. Tente outro arquivo.'); };
        w.postMessage(file);
    }
    async function confirmar(ev) {
        ev.preventDefault();
        const nome = new FormData(ev.target).get('nome')?.trim();
        if (nome != null && (!nome || nome.length > 150))
            return aviso('Informe de 1 a 150 caracteres.');
        esperar(true);
        try {
            await acao(prev ? 'Importar' : modal.tipo, prev || modal.p, nome);
            abrir(null);
            prever(null);
            aviso('');
        }
        catch {
            aviso('Operação não concluída. Confira seu acesso e tente novamente.');
        }
        finally {
            esperar(false);
        }
    }
    if (prev)
        return <div className="editor"><form className="bar" onSubmit={confirmar}><label>Nome sugerido<input name="nome" defaultValue={prev.nome}/></label><Button type="submit" disabled={busy}>Confirmar importação</Button><button type="button" disabled={busy} onClick={() => { prever(null); aviso(''); }}>Cancelar</button><span role="alert">{erro}</span></form><Relatorio r={prev}/><Editor processo={{ nome: prev.nome, bpmn_xml: prev.xml }} leitor preview/></div>;
    function icone(p){
        const dica=(p.situacao?'Ver sugestões':leitor?'Sugestões disponíveis após análise de um Editor':'Pedir sugestões')+' — '+p.nome+(p.situacao?' · '+p.situacao:'')
        return <Tooltip.Root><Tooltip.Trigger asChild><button className="atalho-sugestoes" aria-label={dica}
            onClick={()=>location.assign('/processo/'+p.id+sugestoes.caminho+location.search)}>
            <Sparkles size={18}/>{p.situacao&&<small>{p.situacao==='Em análise'?'…':p.situacao==='Desatualizada'?'!':'✓'}</small>}
        </button></Tooltip.Trigger><Tooltip.Portal><Tooltip.Content className="dica-discovery" collisionPadding={12}>{dica}</Tooltip.Content></Tooltip.Portal></Tooltip.Root>
    }
    const controles = p => <div className="acoes-processo">
        {icone(p)}{discovery.botao(p)}
        {!leitor && <Opcoes titulo="Ações" itens={Object.fromEntries(['Renomear', ...(rpc?['Organização']:[]), 'Duplicar', 'Excluir'].map(tipo => [tipo, origem => abrir({ tipo, p, origem })]))}/>}
    </div>;

    const nome = p => {
        const {aguarda,pendente,publicada}=lugar(p)
        const pendencia=aguarda?'Aguardando você':pendente?'Leitura pendente':primeiraPendencia(p)||(publicada?'Publicado':'')
        const busca=filtros()
        if(!aguarda&&pendente)busca.set('vista','passos')
        return <div className="identificacao">
        <Workflow size={18}/>
        <div><a className="processo-link" title={p.nome} href={'/processo/' + p.id + (aguarda?'/entrega':'')+(busca.size?'?'+busca:'')+(aguarda?'#aprovar':'')}>{p.nome}</a>
        <Ocorrencias p={p} params={params}/>
        <span>{tem&&!grupos&&grupo(p)+' · '}{p.autor || 'Pessoa removida'} · {p.origem==='conversa'?'Conversa':p.origem==='importado'?'Importado':'Manual'}{pendencia&&' · '+pendencia}</span></div>
    </div>
    }
    const vazio = !params.has('filtro') && estado==='pronto' && !meus && !q && !lista.length;
    const original='Crie um rascunho a partir de um texto.'
    const caminhos = [
        {icone:MessagesSquare,nome:'Usar conversa ou documento',frase:audio?<span className="descricao-audio"><span aria-hidden="true">{original}</span><span>Grave a reunião ou use um texto.</span></span>:original,disponivel:!leitor&&conversa,
            executar:()=>location.assign('/conversa')},
        {icone:PencilLine, nome:'Desenhar', frase:'Monte o processo do zero, etapa por etapa.', disponivel:!leitor,
            executar:ev => abrir({ tipo:'Criar', origem:ev.currentTarget })},
        {icone:Upload, nome:'Importar BPMN', frase:'Traga um diagrama feito em outra ferramenta, no formato BPMN.', disponivel:!leitor,
            executar:()=>arquivo.current.click()}
    ].filter(c => c.disponivel);
    function autoria(valor) {
        falhou(false);
        filtrar?.(valor);
    }
    return <main className="processos" onDragOver={ev => {
        ev.preventDefault();
        if (!leitor && !busy && ev.dataTransfer.types.includes('Files')) arrastar(true);
    }} onDragLeave={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget))arrastar(false)}} onDrop={ev => {
        ev.preventDefault();
        arrastar(false);
        if (!leitor && !busy) importar(ev.dataTransfer.files);
    }}>
 <div className="conteudo-lista">
 <header className="titulo-lista"><h1>Processos</h1>{typeof espacos==='function'?espacos(admin&&tem?gerir:null):espacos}</header>
 {info && <p className="nota">{info}</p>}
 {leitor && <p className="nota leitura"><Info size={17}/>Você pode consultar e exportar processos. Para desenhar, crie seu próprio espaço ou peça acesso de Editor à equipe.</p>}
 {arrastando && <div className="soltar"><FileUp size={32}/>Solte o arquivo para ver a prévia</div>}
 {estado==='pronto'&&<Etiqueta params={params} itens={dados} area={nomeDe(base.areas,area)}/>}
 {vazio && leitor && <p>A equipe ainda não criou processos.</p>}
 {caminhos.length>0 && <section className={vazio?'inicio vazio':'inicio'}>
    <div>
        {vazio && <p>Ainda não há processos</p>}
        <h2>Como você quer começar?</h2>
        <div className="acoes-lista">{caminhos.map(({icone:Icon,nome,frase,executar},i)=>
            <button key={nome} className={i?'outline':'default'} disabled={busy} onClick={executar}>
                <Icon size={20}/><span><strong>{nome}</strong><span>{frase}</span></span>
            </button>)}</div>
        <input ref={arquivo} hidden aria-label="Arquivo BPMN" type="file" accept=".xml,.bpmn" disabled={busy} onChange={ev => { if(ev.target.files.length) importar(ev.target.files); ev.target.value = ''; }}/>
        {vazio && <small>Você também pode arrastar um arquivo .bpmn ou .xml de até 5 MB para cá.</small>}
    </div>
    {vazio && <div className="passos"><DesenhoFluxo/><ol>
        <li>{conversa?'Traga uma conversa, um documento ou um desenho.':'Desenhe ou importe um processo.'}</li>
        {etapas.includes(hoje)&&<li>Em {hoje.nome}, confira como o trabalho é feito.</li>}
        {etapas.includes(sugestoes)&&<li>Em {sugestoes.nome}, veja o que atrapalha e como melhorar.</li>}
        {etapas.includes(futuro)&&<li>Em {futuro.nome}{etapas.includes(simulacao)?' e Simulação, desenhe a mudança e compare o resultado.':', desenhe a mudança.'}</li>}
        {etapas.includes(entrega)&&<li>Em {entrega.nome}, publique e leve para quem vai fazer, inclusive para o OpenSpec.</li>}
    </ol></div>}
 </section>}
 {rpc&&base.falha&&base.aviso}
 {!vazio&&<Button v="outline" aria-expanded={expandido} className="filtro-compacto outline" onClick={()=>expandir(!expandido)}>Filtrar{quantidade ? " · "+quantidade : ""}</Button>}
 {!vazio && <div className={'ferramentas-lista'+(!expandido?' recolher-filtros':'')}>
    <Alternar titulo="Autoria" opcoes={['Todos','Criados por mim']} ativo={meus} escolher={autoria}/>
    <label className="campo-icone"><Search size={17}/><input aria-label="Buscar pelo nome" placeholder="Buscar pelo nome" type="search" value={q} onChange={ev => busca(ev.target.value)}/></label>
    {tem&&<>
        <select aria-label="Área" value={area||''} onChange={e=>aplicar('area',e.target.value)}><option value="">Todas as áreas</option><option value="sem">Sem área</option>{opcoes(base.areas)}</select>
        <select aria-label="Dono" value={dono||''} onChange={e=>aplicar('dono',e.target.value)}><option value="">Todos os donos</option><option value="sem">Sem dono</option>{opcoes(base.pessoas)}</select>
        {agrupar&&<Button v="outline" aria-pressed={!!grupos} onClick={()=>aplicar('agrupar',grupos?'':'area')}>Agrupar por área</Button>}

    </>}
    <span>{estado==='pronto' && !mais ? dados.length + (dados.length===1?' processo':' processos') : ''}</span>
 </div>}
 {busy && <p role="status">Processando…</p>}{!modal && erro && <p role="alert">{erro}</p>}
 {discovery.descricao}
 {discovery.mensagem}
 {estado==='carregando' ? <Carregando/> :
 estado==='erro' ? <div className="sem-resultado" role="alert">Não foi possível carregar os dados. Confira sua conexão. <Button onClick={()=>autoria(meus)}>Tentar novamente</Button></div> :
 !dados.length ? vazio || mais ? null : <div className="sem-resultado" role="status">
    {meus && <strong>Criados por mim · </strong>}
    {meus && !lista.length ? 'Você ainda não criou processos neste espaço.' : !q?'Nenhum processo com esses filtros.':'Nenhum resultado para “'+q+'”.'}
    <Button v="link" onClick={()=>{if(params.has('filtro'))return location.assign('/');busca('');aplicar('area','');aplicar('dono',''); if(meus) autoria(false)}}>{meus?'Ver todos':area||dono||params.has('filtro')?'Limpar filtros':'Limpar busca'}</Button>
 </div> :
 <Tooltip.Provider delayDuration={300}>
    <Tabela titulos={['Nome','Alterado','Ações']}>{dados.map((p,i) => <Fragment key={p.id}>{inicioGrupo(p,i)&&<tr><th className="grupo-area" colSpan={3}>{grupo(p)}</th></tr>}<tr>
            <td>{nome(p)}</td><td><Alteracao valor={p.alterado_em}/></td><td>{controles(p)}</td>
        </tr></Fragment>)}</Tabela>
    <div className="mobile">{dados.map((p,i) => <Fragment key={p.id}>{inicioGrupo(p,i)&&<h3>{grupo(p)}</h3>}<article className="card">
        {nome(p)}<footer><Alteracao valor={p.alterado_em}/>{controles(p)}</footer>
    </article></Fragment>)}</div>
 </Tooltip.Provider>}
 {falhaPagina && <p role="alert">A lista está incompleta. Não foi possível carregar os próximos processos.</p>}
 {carregando && <p role="status">Carregando mais processos…</p>}
 {mais && <Button v="outline" disabled={carregando} onClick={proxima}>{falhaPagina ? 'Tentar novamente' : 'Carregar mais'}</Button>}
 </div>
 {gestao&&<Gestao base={base} origem={gestao} fechar={()=>gerir(null)}/>}
 {modal?.tipo==='Organização'?<Modal titulo={'Organização · '+modal.p.nome} origem={modal.origem} fechar={()=>abrir(null)}><Organizacao base={base} p={modal.p} fechar={()=>abrir(null)}/></Modal>:modal && <Modal mostrarFechar={!['Excluir','Duplicar'].includes(modal.tipo)} origem={modal.origem} titulo={modal.tipo + ' processo'} fechar={() => { abrir(null); aviso(''); }}><form onSubmit={confirmar}>
 {modal.tipo==='Excluir'&&lugar(modal.p).publicada?<p>Peça ao dono para retirar a publicação em Entrega antes de excluir.</p>:modal.tipo === 'Excluir' ? <><p>Excluir {modal.p.nome}? {base.itens?.filter(x=>x.links?.includes(modal.p.id)).map(x=><span key={x.id}>{x.nome} ficará sem ligação. </span>)} {modal.p.temFuturo&&'O futuro também será excluído.'} {modal.p.melhorias>0&& (modal.p.melhorias===1?'Uma melhoria será excluída.':modal.p.melhorias+' melhorias serão excluídas.')} Esta ação não pode ser desfeita.</p></> : modal.tipo === 'Duplicar' ? <p>Duplicar {modal.p.nome}? A cópia não inclui o futuro.</p> : <label>Nome<input name="nome" defaultValue={modal.p?.nome} autoFocus/></label>}
 <p role="alert">{erro}</p><footer>{(modal.tipo==='Duplicar'||modal.tipo==='Excluir'&&!lugar(modal.p).publicada)&&<Button v="outline" onClick={()=>abrir(null)}>Cancelar</Button>}{modal.tipo==='Excluir'&&lugar(modal.p).publicada?<Button onClick={()=>abrir(null)}>Voltar</Button>:<Button disabled={busy} v={modal.tipo === 'Excluir' ? 'destructive' : 'default'} type="submit">{modal.tipo==='Excluir'?'Excluir':'Confirmar'}</Button>}</footer></form></Modal>}
 </main>;
}
