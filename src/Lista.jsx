import { useState, useEffect, useRef } from 'react';
import { Badge, Button, Card, DesenhoFluxo, Modal, Opcoes } from './ui';
import { Search, Plus, Upload, Workflow, Info, FileUp } from 'lucide-react';
import { filtro } from './busca';
import Editor from './Editor';
export function Relatorio({ r }) {
    return <details open><summary>{r.total} elementos · {r.gerados.length} posições geradas · {r.avisos.length} avisos</summary>
 <ul>{r.itens.map(({quantidade,nome,tipo,motivo},i)=><li key={i}><strong>{quantidade} × {tipo}</strong> · {nome} — {motivo}</li>)}</ul>
 {r.avisos.length ? r.avisos.map((s, i) => <p key={i}>{s}</p>) : 'Nenhum descarte identificado.'}</details>;
}
export default function Lista({ lista, leitor, acao, mais, info, espacos, rodape }) {
    const arquivo = useRef(null);
    const [arrastando, arrastar] = useState(false);
    const [q, busca] = useState(''), [modal, abrir] = useState(), [erro, aviso] = useState(''), [prev, prever] = useState(), [busy, esperar] = useState(false);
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
    const controles = p => <Opcoes titulo="Ações" itens={Object.fromEntries(['Renomear', 'Duplicar', 'Excluir'].map(tipo => [tipo, origem => abrir({ tipo, p, origem })]))}/>;
    const link = p => <a className="processo-link" href={'/processo/' + p.id}><Workflow size={18}/>{p.nome}</a>;
    const meta = p => [p.autor || 'Pessoa removida', p.origem==='importado'?'Importado':'Manual', new Date(p.alterado_em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})];
    const acoes = !leitor && <div className="acoes-lista">
        <Button disabled={busy} onClick={ev => abrir({ tipo:'Criar', origem:ev.currentTarget })}><Plus size={18}/>Criar processo</Button>
        <Button v="outline" disabled={busy} onClick={()=>arquivo.current.click()}><Upload size={16}/>Importar BPMN</Button>
        <input ref={arquivo} hidden aria-label="Arquivo BPMN" type="file" accept=".xml,.bpmn" disabled={busy} onChange={ev => { if(ev.target.files.length) importar(ev.target.files); ev.target.value = ''; }}/>
    </div>;
    return <main className="processos" onDragOver={ev => {
        ev.preventDefault();
        if (!leitor && !busy && ev.dataTransfer.types.includes('Files')) arrastar(true);
    }} onDragLeave={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget))arrastar(false)}} onDrop={ev => {
        ev.preventDefault();
        arrastar(false);
        if (!leitor && !busy) importar(ev.dataTransfer.files);
    }}>
 {espacos}
 <div className="conteudo-lista">
 <header className="titulo-lista"><h1>Processos</h1>{lista.length>0 && acoes}</header>
 {info && <p className="nota">{info}</p>}
 {leitor && <p className="nota leitura"><Info size={17}/>Você pode consultar e exportar processos. Para desenhar, crie seu próprio espaço ou peça acesso de Editor à equipe.</p>}
 {arrastando && <div className="soltar"><FileUp size={32}/>Solte o arquivo para ver a prévia</div>}
 {lista.length>0 && <div className="ferramentas-lista">
    <label className="campo-icone"><Search size={17}/><input aria-label="Buscar pelo nome" placeholder="Buscar pelo nome" type="search" value={q} onChange={ev => busca(ev.target.value)}/></label>
    {!mais && <span>{dados.length} {dados.length===1?'processo':'processos'}</span>}
 </div>}
 {busy && <p role="status">Processando…</p>}{!modal && <p role="alert">{erro}</p>}
 {!dados.length ? q ? mais ? null : <p className="sem-resultado">Nenhum resultado para “{q}”. <button onClick={() => busca('')}>Limpar busca</button></p> :
 <section className="vazio"><div><h2>Ainda não há processos</h2>
 <p>{leitor ? 'A equipe ainda não criou processos.' : 'Comece com um diagrama em branco ou traga um arquivo BPMN da sua equipe.'}</p>
 {acoes}{!leitor && <small>Você também pode arrastar um arquivo .bpmn ou .xml de até 5 MB para cá.</small>}</div><DesenhoFluxo/></section> : <>
 <div className="desktop tabela"><table><thead><tr>{['Nome', 'Autor', 'Origem', 'Última alteração', ...leitor ? [] : ['Opções']].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{dados.map(p => <tr key={p.id}><td>{link(p)}</td>{meta(p).map((v, i) => <td key={i}>{i === 1 ? <Badge v="secondary">{v}</Badge> : v}</td>)}{!leitor && <td>{controles(p)}</td>}</tr>)}</tbody></table></div>
 <div className="mobile">{dados.map(p => <Card key={p.id} titulo={link(p)} descricao={meta(p).join(' · ')}>{!leitor && controles(p)}</Card>)}</div></>}
 {falhaPagina && <p role="alert">A lista está incompleta. Não foi possível carregar os próximos processos.</p>}
 {carregando && <p role="status">Carregando mais processos…</p>}
 {mais && <Button v="outline" disabled={carregando} onClick={proxima}>{falhaPagina ? 'Tentar novamente' : 'Carregar mais'}</Button>}
 </div>{rodape}
 {modal && <Modal origem={modal.origem} titulo={modal.tipo + ' processo'} fechar={() => { abrir(null); aviso(''); }}><form onSubmit={confirmar}>
 {modal.tipo === 'Excluir' ? <p>Excluir {modal.p.nome}? Esta ação não pode ser desfeita.</p> : modal.tipo === 'Duplicar' ? <p>Duplicar {modal.p.nome}?</p> : <label>Nome<input name="nome" defaultValue={modal.p?.nome} autoFocus/></label>}
 <p role="alert">{erro}</p><Button disabled={busy} v={modal.tipo === 'Excluir' ? 'destructive' : 'default'} type="submit">Confirmar</Button></form></Modal>}
 </main>;
}
