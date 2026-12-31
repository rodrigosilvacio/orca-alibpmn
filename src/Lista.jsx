import { filtros, atualizarFiltro } from './filtros';
import { useState, useEffect, useRef } from 'react';
import { Button, DesenhoFluxo, Modal, Opcoes } from './ui';
import { Search, MessagesSquare, PencilLine, Upload, Workflow, Info, FileUp } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { useDiscovery } from './useDiscovery';
import { filtro } from './busca';
import Editor from './Editor';
export function Relatorio({ r }) {
    return <details open><summary>{r.total} elementos · {r.gerados.length} posições geradas · {r.avisos.length} avisos</summary>
 <ul>{r.itens.map(({quantidade,nome,tipo,motivo},i)=><li key={i}><strong>{quantidade} × {tipo}</strong> · {nome} — {motivo}</li>)}</ul>
 {r.avisos.length ? r.avisos.map((s, i) => <p key={i}>{s}</p>) : 'Nenhum descarte identificado.'}</details>;
}
function Alteracao({ valor }) {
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

export default function Lista({ conversa, lista, leitor, acao, mais, info, espacos, meus = false, filtrar, estado = "pronto", consultar }) {
    const arquivo = useRef(null);
    const discovery = useDiscovery(consultar);
    const [arrastando, arrastar] = useState(false);
    const [q, definirBusca] = useState(filtros().get('busca') || '');
    function busca(valor) {
        atualizarFiltro('busca', valor);
        definirBusca(valor);
    }
    const [modal, abrir] = useState(), [erro, aviso] = useState(''), [prev, prever] = useState(), [busy, esperar] = useState(false);
    const dados = lista.filter(p => filtro(p.nome).includes(filtro(q)));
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
        if (q && mais && !falhaPagina && !carregando) void proxima();
    }, [q, lista, carregando, falhaPagina]);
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
    const controles = p => <div className="acoes-processo">
        {discovery.botao(p)}
        {!leitor && <Opcoes titulo="Ações" itens={Object.fromEntries(['Renomear', 'Duplicar', 'Excluir'].map(tipo => [tipo, origem => abrir({ tipo, p, origem })]))}/>}
    </div>;
    const params = filtros();
    const nome = p => <div className="identificacao">
        <Workflow size={18}/>
        <div><a className="processo-link" title={p.nome} href={'/processo/' + p.id + (params.size ? '?' + params : '')}>{p.nome}</a>
        <span>{p.autor || 'Pessoa removida'} · {p.origem==='conversa'?'Conversa · '+p.pendentes+' a conferir':p.origem==='importado'?'Importado':'Manual'}</span></div>
    </div>;
    const vazio = estado==='pronto' && !meus && !q && !lista.length;
    const caminhos = [
        {icone:MessagesSquare,nome:'Usar uma conversa',frase:'Transforme uma reunião em um rascunho.',disponivel:!leitor&&conversa,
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
 <header className="titulo-lista"><h1>Processos</h1>{espacos}</header>
 {info && <p className="nota">{info}</p>}
 {leitor && <p className="nota leitura"><Info size={17}/>Você pode consultar e exportar processos. Para desenhar, crie seu próprio espaço ou peça acesso de Editor à equipe.</p>}
 {arrastando && <div className="soltar"><FileUp size={32}/>Solte o arquivo para ver a prévia</div>}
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
        <li>{conversa?'Use uma conversa, desenhe ou importe.':'Desenhe ou importe.'}</li><li>Complete os detalhes.</li><li>Gere o Discovery, um resumo do processo e das dúvidas.</li><li>Continue no OpenSpec para planejar a implementação.</li>
    </ol></div>}
 </section>}
 {!vazio && <div className="ferramentas-lista">
    <div role="group" aria-label="Autoria">{['Todos','Criados por mim'].map((texto,i)=>
        <button key={texto} aria-pressed={meus===!!i} onClick={()=>{if(meus!==!!i) autoria(!!i)}}>{texto}</button>)}</div>
    <label className="campo-icone"><Search size={17}/><input aria-label="Buscar pelo nome" placeholder="Buscar pelo nome" type="search" value={q} onChange={ev => busca(ev.target.value)}/></label>
    <span>{estado==='pronto' && !mais ? dados.length + (dados.length===1?' processo':' processos') : ''}</span>
 </div>}
 {busy && <p role="status">Processando…</p>}{!modal && erro && <p role="alert">{erro}</p>}
 {discovery.descricao}
 {discovery.mensagem}
 {estado==='carregando' ? <div className="espera" role="status">Carregando…</div> :
 estado==='erro' ? <div className="sem-resultado" role="alert">Não foi possível carregar os dados. Confira sua conexão. <Button onClick={()=>autoria(meus)}>Tentar novamente</Button></div> :
 !dados.length ? vazio || mais ? null : <div className="sem-resultado" role="status">
    {meus && <strong>Criados por mim · </strong>}
    {meus && !lista.length ? 'Você ainda não criou processos neste espaço.' : 'Nenhum resultado para “'+q+'”.'}
    <Button v="link" onClick={()=>{busca(''); if(meus) autoria(false)}}>{meus?'Ver todos':'Limpar busca'}</Button>
 </div> :
 <Tooltip.Provider delayDuration={300}>
    <div className="desktop tabela"><table>
        <thead><tr>{['Nome', 'Alterado', 'Ações'].map(t => <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{dados.map(p => <tr key={p.id}>
            <td>{nome(p)}</td><td><Alteracao valor={p.alterado_em}/></td><td>{controles(p)}</td>
        </tr>)}</tbody>
    </table></div>
    <div className="mobile">{dados.map(p => <article className="card" key={p.id}>
        {nome(p)}<footer><Alteracao valor={p.alterado_em}/>{controles(p)}</footer>
    </article>)}</div>
 </Tooltip.Provider>}
 {falhaPagina && <p role="alert">A lista está incompleta. Não foi possível carregar os próximos processos.</p>}
 {carregando && <p role="status">Carregando mais processos…</p>}
 {mais && <Button v="outline" disabled={carregando} onClick={proxima}>{falhaPagina ? 'Tentar novamente' : 'Carregar mais'}</Button>}
 </div>
 {modal && <Modal mostrarFechar={modal.tipo!=='Excluir'} origem={modal.origem} titulo={modal.tipo + ' processo'} fechar={() => { abrir(null); aviso(''); }}><form onSubmit={confirmar}>
 {modal.tipo === 'Excluir' ? <><p>Excluir {modal.p.nome}? Esta ação não pode ser desfeita.</p><Button v="outline" onClick={()=>abrir(null)}>Cancelar</Button></> : modal.tipo === 'Duplicar' ? <p>Duplicar {modal.p.nome}?</p> : <label>Nome<input name="nome" defaultValue={modal.p?.nome} autoFocus/></label>}
 <p role="alert">{erro}</p><Button disabled={busy} v={modal.tipo === 'Excluir' ? 'destructive' : 'default'} type="submit">{modal.tipo==='Excluir'?'Excluir':'Confirmar'}</Button></form></Modal>}
 </main>;
}
