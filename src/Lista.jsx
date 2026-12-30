import { useState, useEffect } from 'react';
import { Badge, Button, Card, Modal, Opcoes } from './ui';
import { filtro } from './busca';
import Editor from './Editor';
export function Relatorio({ r }) {
    return <details open><summary>{r.total} elementos · {r.gerados.length} posições geradas · {r.avisos.length} avisos</summary>
 <ul>{r.itens.map(({quantidade,nome,tipo,motivo},i)=><li key={i}><strong>{quantidade} × {tipo}</strong> · {nome} — {motivo}</li>)}</ul>
 {r.avisos.length ? r.avisos.map((s, i) => <p key={i}>{s}</p>) : 'Nenhum descarte identificado.'}</details>;
}
export default function Lista({ lista, leitor, acao, mais, info, espacos, trocar }) {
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
    const link = p => <a href={'/processo/' + p.id}>{p.nome}</a>;
    const meta = p => [p.autor || 'Pessoa removida', p.origem, new Date(p.alterado_em).toLocaleString('pt-BR')];
    return <main onDragOver={ev => ev.preventDefault()} onDrop={ev => { ev.preventDefault(); if (!leitor && !busy)
        importar(ev.dataTransfer.files); }}>
 {espacos}<h1>Processos</h1><p>{info}</p>{trocar}
 <div className="bar"><label>Buscar pelo nome<input type="search" value={q} onChange={ev => busca(ev.target.value)}/></label>
 {!leitor && <><Button onClick={() => abrir({ tipo: 'Criar' })}>Criar processo</Button>
 <label>Importar BPMN ou arrastar aqui<input type="file" accept=".xml,.bpmn" disabled={busy} onChange={ev => { importar(ev.target.files); ev.target.value = ''; }}/></label></>}</div>
 {busy && <p role="status">Processando…</p>}{!modal && <p role="alert">{erro}</p>}
 {!dados.length ? q ? mais ? null : <p>Nenhum resultado para “{q}”. <button onClick={() => busca('')}>Limpar busca</button></p> : <Card titulo="Ainda não há processos" descricao={leitor ? 'A equipe ainda não criou processos.' : 'Crie um processo ou importe um arquivo BPMN.'}/> : <>
 <table className="desktop"><thead><tr>{['Nome', 'Autor', 'Origem', 'Última alteração', ...leitor ? [] : ['Opções']].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{dados.map(p => <tr key={p.id}><td>{link(p)}</td>{meta(p).map((v, i) => <td key={i}>{i === 1 ? <Badge v="secondary">{v}</Badge> : v}</td>)}{!leitor && <td>{controles(p)}</td>}</tr>)}</tbody></table>
 <div className="mobile">{dados.map(p => <Card key={p.id} titulo={link(p)} descricao={meta(p).join(' · ')}>{!leitor && controles(p)}</Card>)}</div></>}
 {falhaPagina && <p role="alert">A lista está incompleta. Não foi possível carregar os próximos processos.</p>}
 {carregando && <p role="status">Carregando mais processos…</p>}
 {mais && <Button v="outline" disabled={carregando} onClick={proxima}>{falhaPagina ? 'Tentar novamente' : 'Carregar mais'}</Button>}
 {modal && <Modal origem={modal.origem} titulo={modal.tipo + ' processo'} fechar={() => { abrir(null); aviso(''); }}><form onSubmit={confirmar}>
 {modal.tipo === 'Excluir' ? <p>Excluir {modal.p.nome}? Esta ação não pode ser desfeita.</p> : modal.tipo === 'Duplicar' ? <p>Duplicar {modal.p.nome}?</p> : <label>Nome<input name="nome" defaultValue={modal.p?.nome} autoFocus/></label>}
 <p role="alert">{erro}</p><Button disabled={busy} v={modal.tipo === 'Excluir' ? 'destructive' : 'default'} type="submit">Confirmar</Button></form></Modal>}
 </main>;
}
