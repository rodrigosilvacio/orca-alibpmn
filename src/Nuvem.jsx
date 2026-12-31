import Conversa from './Conversa';
import { DropdownMenu as Menu } from 'radix-ui';
import { filtros, atualizarFiltro } from './filtros';
import { useEffect, useState, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Button, Card, Carregando, Sidebar, produto, Modal, Marca, DesenhoFluxo } from './ui';
import { ArrowRight, LockKeyhole, Mail, ShieldCheck, Plus, Layers, ChevronDown } from 'lucide-react';
import Editor from './Editor';
import { consultarDiscovery } from './useDiscovery';
import Visao from './Visao'
import Melhorias from './Melhorias'
import Lista, { Tabela, Relatorio } from './Lista';
import { inicio } from './bpmn';
import {dialogo} from './ui';
import { limpar, sairComAviso } from './salvar';
const url = import.meta.env.VITE_SUPABASE_URL;
const chavePublicavel = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const configurado = Boolean(url && chavePublicavel);
let db;
const rpc = async (fn, args) => {
    const { error, data, status } = await db.rpc(fn, args);
    if (fn === 'save_process' && status === 401)
        throw new Error('Sessão vencida. Entre novamente com a mesma conta para recuperar a edição.');
    if (error)
        throw Error(error.message);
    return data;
};
const ir = id => location.assign('/processo/' + id + (filtros().size ? '?' + filtros() : ''));
const link = new URL(location.href);
const parametros = new URLSearchParams(link.hash.slice(1));
const token = parametros.get('convite');
const retornoDeSenha = parametros.get('type') === 'recovery' && parametros.has('access_token') && !token;
const linkComErro = [link.searchParams, parametros].some(p => p.has('error') || p.has('error_code'));
if (token) {
    sessionStorage.setItem('ali-processos-convite', token);
    history.replaceState(null, '', link.pathname);
}
function Abertura({ children }) {
    return <main className="entrada">
        <section className="hero">
            <Marca/>
            <h1>{produto}</h1>
            <p>Transforme conversas em processos claros, descubra o que melhorar e veja o resultado antes de mudar.</p>
            <DesenhoFluxo/>
        </section>
        <section className="acesso">{children}</section>
    </main>;
}
function Entrada({ recuperar }) {
    const [ocupado, ocupar] = useState(false);
    const [modo, set] = useState(recuperar ? 'Nova senha' : 'Entrar');
    const [msg, avisar] = useState((retornoDeSenha && !recuperar) || linkComErro
        ? 'Link inválido ou vencido. Escolha Recuperar senha ou Reenviar confirmação para pedir outro.' : '');
    async function enviar(ev) {
        ev.preventDefault();
        if (ocupado) return;
        const form = ev.currentTarget;
        const { email, password, outras } = Object.fromEntries(new FormData(form));
        if (password && password.length < 10 && modo !== 'Entrar')
            return avisar('Use pelo menos 10 caracteres.');
        ocupar(true);
        avisar('Aguarde…');
        const retorno = location.origin + location.pathname;
        try {
            let r;
            if (modo === 'Cadastro')
                r = await db.auth.signUp({ email, password, options: { emailRedirectTo: retorno } });
            else if (modo === 'Recuperar senha')
                r = await db.auth.resetPasswordForEmail(email, { redirectTo: retorno });
            else if (modo === 'Reenviar confirmação')
                r = await db.auth.resend({ type: 'signup', email, options:{emailRedirectTo:retorno} });
            else if (modo === 'Nova senha') {
                r = await db.auth.updateUser({ password });
                if (!r.error) {
                    if (outras && (await db.auth.signOut({ scope: 'others' })).error) return avisar('Senha alterada. Não foi possível encerrar as outras sessões. Entre novamente.');
                    return location.assign('/');
                }
            }
            else
                r = await db.auth.signInWithPassword({ email, password });
            if (modo === 'Entrar' && r.error?.status === 429)
                return avisar('Muitas tentativas. Aguarde ou recupere a senha.');
            if (r.error && (!r.error.status || r.error.status>=500))
                return avisar('Serviço indisponível. Tente novamente mais tarde.');
            if (modo === 'Entrar')
                avisar(r.error ? 'E-mail e senha não conferem. Tente novamente.' : 'Abrindo…');
            else if (modo === 'Nova senha')
                avisar('Link inválido ou vencido. Peça outro.');
            else {
                if (form.elements.password) form.elements.password.value = '';
                avisar(modo === 'Recuperar senha'
                    ? 'Se houver uma conta para este e-mail, você receberá um link para redefinir a senha.'
                    : 'Confira seu e-mail para continuar. Se a confirmação não chegar em alguns minutos, este endereço pode já ter uma conta em outra aplicação do ambiente. Escolha Entrar ou Recuperar senha.');
            }
        }
        catch {
            avisar('Falha de conexão. Tente novamente.');
        } finally {
            ocupar(false);
        }
    }
    const descricoes = {
        'Entrar': 'Acesse seu espaço de trabalho com e-mail e senha.',
        'Cadastro': 'Use um e-mail que você possa confirmar. Crie uma senha com pelo menos 10 caracteres.',
        'Recuperar senha': 'Informe seu e-mail para receber um link de recuperação.',
        'Reenviar confirmação': 'Informe o e-mail usado no cadastro para solicitar outro link.',
        'Nova senha': 'Escolha uma senha com pelo menos 10 caracteres.'
    };
    const trocar = m => <Button key={m} v="link" disabled={ocupado} onClick={() => { set(m); avisar(''); }}>{m}</Button>;
    return <Abertura><Card titulo={modo} descricao={descricoes[modo]}>
        <form onSubmit={enviar} aria-busy={ocupado}>
            {modo !== 'Nova senha' && <label>E-mail<span className="campo-icone"><Mail size={17}/><input name="email" type="email" placeholder="nome@empresa.com" autoComplete="email" readOnly={ocupado} required/></span></label>}
            {['Entrar', 'Cadastro', 'Nova senha'].includes(modo) && <label>Senha<span className="campo-icone"><LockKeyhole size={17}/><input key={modo} type="password" name="password" autoComplete={modo==='Entrar'?'current-password':'new-password'} readOnly={ocupado} aria-describedby="aviso-entrada" required/></span></label>}
            {modo === 'Nova senha' && <label className="ciencia"><input type="checkbox" disabled={ocupado} name="outras"/> Encerrar as outras sessões, inclusive nas demais aplicações</label>}
            <p id="aviso-entrada" role="status" aria-live="polite" aria-atomic="true">{msg}</p>
            <Button type="submit" disabled={ocupado}>{modo}<ArrowRight size={17}/></Button>
        </form>
        <div className="alternar">{modo==='Entrar'?<>Ainda não tem conta? {trocar('Cadastro')}</>:trocar('Entrar')}</div>
        <div className="links-acesso">{['Recuperar senha','Reenviar confirmação',...(!['Entrar','Cadastro'].includes(modo)?['Cadastro']:[])].filter(m=>m!==modo).map(trocar)}</div>
        <p className="nota"><ShieldCheck size={18}/>O login é compartilhado com outras aplicações do ambiente. A mesma senha vale para todas elas.</p>
    </Card></Abertura>;
}
const papeis = <><option value="leitor">Leitor</option><option value="editor">Editor</option><option value="admin">Administrador</option></>;
function Pessoas({ w, menu }) {
    const [enviando, ocupar] = useState(false);
    const pendentes = () => db.from('invitations').select('id,email,papel')
        .eq('workspace_id', w).is('cancelado_em', null).is('aceito_em', null);
    async function enviarConvite(e,p) {
        if (enviando) return;
        ocupar(true);
        avisar('Enviando convite…');
        let resultado = 'Não foi possível confirmar o envio. Confira os convites pendentes e tente novamente.';
        try {
            const {data,error} = await db.functions.invoke('ali-processos-convidar',{body:{w,e,p}});
            if (!error && data?.enviado) resultado = 'Convite enviado. O link vale por sete dias.';
            else if (!error && data?.aviso) resultado = data.aviso;
        } catch {
            resultado = 'Falha de conexão. Confira os convites pendentes e tente novamente.';
        }
        try {
            const resposta = await pendentes();
            if (resposta.error) throw resposta.error;
            conv(resposta.data);
            avisar(resultado);
        } catch {
            conv([]);
            avisar(resultado+' Atualize a página para consultar os convites pendentes.');
        } finally {
            ocupar(false);
        }
    }
    const [lista, set] = useState([]), [convites, conv] = useState([]), [msg, avisar] = useState('Carregando…');
    useEffect(() => {
        Promise.all([db.from('memberships').select('*,profiles(nome)').eq('workspace_id', w), pendentes()]).then(([a, b]) => {
            if (a.error || b.error)
                return avisar('Falha ao consultar. Atualize a página.');
            set(a.data);
            conv(b.data);
            avisar('');
        });
    }, [w]);
    async function mudar(fn, args) {
        try {
            await rpc(fn, args);
            location.reload();
        }
        catch {
            avisar('Verifique o acesso e mantenha pelo menos um administrador.');
        }
    }
    const titulo=<header className="titulo-lista"><h1>Participantes</h1>{menu}</header>
    if(msg.startsWith('Carregando'))return <main className="pessoas">{titulo}<Carregando/></main>
    return <main className="pessoas">{titulo}<p role="status">{msg}{msg.startsWith('Falha ao consultar')&&<Button v="outline" onClick={()=>location.reload()}>Tentar novamente</Button>}</p>
 <form className="convidar" onSubmit={async (ev) => {
            ev.preventDefault();
            const { e, p } = Object.fromEntries(new FormData(ev.target));
            await enviarConvite(e,p);
        }}><label>E-mail<input name="e" type="email" required/></label><label>Papel<select name="p">{papeis}</select></label><Button type="submit" disabled={enviando}>Convidar</Button></form>
 <Tabela classe="equipe" titulos={['Nome','Papel','Ações']}>{lista.map(({ user_id: u, profiles, papel }) => <tr className="pessoa" key={u}><td><strong>{profiles?.nome}</strong></td><td><select aria-label={'Papel de '+profiles?.nome} value={papel} onChange={ev => mudar('participante', { w, u, novo: ev.target.value })}>{papeis}</select></td><td><button onClick={async ev => await dialogo('Remover participante?', 'A pessoa perderá o acesso a este espaço.', 'Remover',undefined,150,'Cancelar',ev.currentTarget) && mudar('participante', { w, u, novo: null })}>Remover</button></td></tr>)}</Tabela>
 {convites.length>0 && <section><h2>Convites pendentes</h2>
 <p>Reenviar invalida o link anterior e mantém o papel escolhido.</p>
 <Tabela classe="equipe" titulos={['E-mail','Papel','Ações']}>{convites.map(c => <tr className="pessoa" key={c.id}>
 <td>{c.email}</td><td>{c.papel==='admin'?'Administrador':c.papel==='editor'?'Editor':'Leitor'}</td><td>
 <Button v="outline" disabled={enviando} aria-label={'Reenviar convite para '+c.email}
 onClick={() => enviarConvite(c.email,c.papel)}>Reenviar convite</Button>
 <Button v="link" disabled={enviando} aria-label={'Cancelar convite para '+c.email}
 onClick={async ev => await dialogo('Cancelar convite?', 'O convite para '+c.email+' perderá a validade.', 'Cancelar convite',undefined,150,'Manter convite',ev.currentTarget) && mudar('cancelar', { i: c.id })}>Cancelar convite</Button>
 </td></tr>)}</Tabela></section>}</main>;
}
function Original({registro}) {
    const [ocupado, ocupar] = useState(false);
    const [mensagem, informar] = useState('');
    async function baixar() {
        ocupar(true);
        informar('Verificando o arquivo original…');
        try {
            const {data,error} = await db.storage.from('ali-processos-originais')
                .createSignedUrl(registro.arquivo_path, 60, {download:true});
            if (error) throw error;
            const resposta = await fetch(data.signedUrl, {cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
            if (!resposta.ok) throw Error();
            const bytes = await resposta.arrayBuffer();
            const resumo = await crypto.subtle.digest('SHA-256', bytes);
            const hash = Array.from(new Uint8Array(resumo), n=>n.toString(16).padStart(2,'0')).join('');
            if (hash !== registro.sha256) {
                informar('O arquivo recebido difere do original. Download interrompido. Tente novamente ou avise o administrador.');
                return;
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}));
            link.download = 'original.bpmn';
            link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),30000);
            informar('Arquivo verificado. Download iniciado.');
        } catch {
            informar('Não foi possível baixar o original. Confira a conexão e tente novamente.');
        } finally {
            ocupar(false);
        }
    }
    return <><Button v="outline" disabled={ocupado} onClick={baixar}>Baixar original</Button>
        <p role="status">{mensagem}</p></>;
}
function EncerrarAcesso({ uid, origem, fechar }) {
    const [ocupado, ocupar] = useState(false);
    const [mensagem, avisar] = useState('');
    async function confirmar(ev) {
        ev.preventDefault();
        if (ocupado) return;
        const campo = ev.currentTarget.elements.senha;
        const password = campo.value;
        campo.value = '';
        ocupar(true);
        avisar('');
        try {
            const { data, error } = await db.functions.invoke('ali-processos-encerrar-acesso', { body: { password } });
            if (error?.context?.status === 400)
                return avisar('Encerramento recusado. Confira a senha e tente novamente.');
            if (data?.bloqueado) return avisar('Promova outro administrador antes de sair.');
            if (error || !(data?.encerrado || data?.limpezaPendente))
                return avisar('Não foi possível confirmar o encerramento. Atualize a página e confira seu acesso.');
            if (data.limpezaPendente)
                await dialogo('Acesso encerrado','Acesso encerrado. Solicite ao administrador a limpeza dos arquivos restantes.');
            try {
                localStorage.removeItem('ali-processos-espaco:' + uid);
                localStorage.removeItem('ali-processos-guia:' + uid);
                await limpar(uid + ':');
            } catch {
                await dialogo('Acesso encerrado','Limpe os dados deste site para apagar as edições locais.');
            }
            const saida = await db.auth.signOut({ scope: 'local' });
            if (saida.error) await dialogo('Acesso encerrado','Acesso encerrado. Limpe os dados deste site para sair neste navegador.');
            location.assign('/');
        } catch {
            avisar('Não foi possível confirmar o encerramento. Atualize a página e confira seu acesso.');
        } finally {
            ocupar(false);
        }
    }
    return <Modal origem={origem} titulo="Encerrar meu acesso" fechar={fechar}>
        <p>Seu e-mail e senha permanecem no login compartilhado. Para excluir o login completo, solicite a exclusão ao administrador do ambiente. As edições locais serão apagadas. Esta ação é definitiva. Espaços onde você é a única pessoa e seus processos serão excluídos. Promova outro administrador nos espaços compartilhados antes de continuar.</p>
        <form onSubmit={confirmar} aria-busy={ocupado}>
            <label>Confirme sua senha<input type="password" autoComplete="current-password" name="senha" readOnly={ocupado} required/></label>
            <p role="alert">{mensagem}</p>
            <p role="status">{ocupado && 'Encerrando o acesso…'}</p>
            <Button type="submit" v="destructive" disabled={ocupado}>Encerrar acesso</Button>
        </form>
    </Modal>;
}
function Espaco({ uid }) {
    const [todos, set] = useState([]), [atual, trocar] = useState(), [lista, dados] = useState([]), [mais, paginar] = useState(false), [p, processo] = useState(), [msg, avisar] = useState('Carregando…');
    const [conta, excluir] = useState(false), [motivo, falha] = useState('');
    const key = 'ali-processos-espaco:' + uid, w = atual?.workspace_id;
    const path = location.pathname, id = path.match(/^\/processo\/([a-f0-9-]+)(?:\/.*)?$/)?.[1];
    const [novo, abrir] = useState(false);
    const [estado, indicar] = useState('carregando');
    const [meus, selecionar] = useState(filtros().get('autor') === 'eu');
    const consulta = useRef(0);
    const origem = useRef(null);
    const [situacoes,mapear]=useState({})
    useEffect(()=>{
        if(!w||id||path!=='/')return
        let ativo=true,timer
        mapear({})
        async function atualizar(){
            try{
                const estados=await rpc('situacoes',{w})
                if(!ativo)return
                mapear(estados||{})
                if(Object.values(estados).includes('Em análise'))timer=setTimeout(atualizar,5000)
            }catch{if(ativo)timer=setTimeout(atualizar,5000)}
        }
        atualizar()
        return ()=>{ativo=false;clearTimeout(timer)}
    },[w,id])
    async function pagina(workspace, offset, pessoal = meus) {
        const numero = ++consulta.current;
        if (!offset) {
            dados([]);
            paginar(false);
            indicar('carregando');
        }
        try {
            const query = db.from('processes').select('id,nome,revision,origem,alterado_em,profiles!processes_criado_por_fkey(nome)').is('futuro_de',null).eq('workspace_id', workspace);
            if (pessoal) query.eq('criado_por', uid);
            const bloco=filtros().get('bloco'),filtro=filtros().get('filtro')
            const recorte=bloco&&filtro
            const { data, error } = recorte?
                {data:(await rpc('visao',{w:workspace,bloco,filtro,meus:pessoal})).itens}:await query.order('alterado_em', { ascending: false }).order('id').range(offset, offset + 50);
            if (numero !== consulta.current) return;
            if (error) throw error;
            const totais=data.length?await rpc('conferencia',{w:workspace}):{}
            if(numero!==consulta.current)return
            dados(old => [...old.slice(0, offset), ...data.slice(0,recorte?undefined:50).map(x => ({ ...x, propostas:totais.propostas?.[x.id], temFuturo:!!totais.futuros?.[x.id], melhorias:totais.melhorias?.[x.id]||0, pendentes:totais[x.id]||0, autor: x.profiles?.nome }))]);
            paginar(!recorte&&data.length > 50);
            indicar('pronto');
        } catch (erro) {
            if (numero !== consulta.current) return;
            if (offset) throw erro;
            indicar('erro');
        }
    }
    function filtrar(pessoal) {
        atualizarFiltro('autor', pessoal ? 'eu' : '');
        selecionar(pessoal);
        return pagina(w, 0, pessoal);
    }
    async function carregar() {
        try {
            let ultimo = localStorage.getItem(key);
            const convite = sessionStorage.getItem('ali-processos-convite');
            if (convite) {
                try {
                    ultimo = await rpc('aceitar', { token: convite });
                    sessionStorage.removeItem('ali-processos-convite');
                }
                catch (ex) {
                    if (ex.message.includes('outro e-mail'))
                        return avisar('Convite para outro e-mail. Saia e entre com a conta convidada.');
                    if (ex.message.includes('Convite vencido')) {
                        sessionStorage.removeItem('ali-processos-convite');
                        return avisar('Convite vencido, cancelado ou usado. Peça outro.');
                    }
                    return avisar('Não foi possível aceitar o convite. Confira a conexão e tente novamente.');
                }
            }
            const { data, error } = await db.from('memberships').select('*,workspaces(nome)').eq('user_id', uid);
            if (error)
                throw error;
            set(data);
            if (id) {
                const r = await db.from('processes').select('*,import_records(*)').eq('id', id).maybeSingle();
                if (r.error || !r.data || r.data.futuro_de)
                    return avisar('Processo inexistente ou sem acesso. Volte à lista.');
                processo(r.data);
                ultimo = r.data.workspace_id;
            }
            const ativo = data.find(m => m.workspace_id === ultimo) || data[0];
            if (ativo) {
                trocar(ativo);
                localStorage.setItem(key, ativo.workspace_id);
                if (path === '/')
                    void pagina(ativo.workspace_id, 0);
            }
            avisar('');
        }
        catch {
            avisar('Não foi possível carregar os dados. Tente novamente.');
        }
    }
    useEffect(() => { carregar(); }, []);
    async function sair(controle) {
        await sairComAviso(uid, async () => {
            const { error } = await db.auth.signOut({ scope: 'local' });
            if (error)
                return avisar('Falha ao sair. Confira a conexão e tente novamente.');
            location.assign('/');
        },controle);
    }
    async function acao(tipo, item, n) {
        const i = item?.id;
        if (tipo === 'Criar')
            return ir(await rpc('criar', { w, n, x: inicio }));
        if (tipo === 'Importar') {
            const body = new FormData();
            body.append('arquivo', item.file);
            body.append('w', w);
            body.append('nome', n);
            const r = await db.functions.invoke('ali-processos-importar', { body });
            if (r.error)
                throw r.error;
            return ir(r.data);
        }
        if (tipo === 'Excluir') {
            const r = await db.functions.invoke('ali-processos-excluir', { body: { i } });
            if (r.error)
                throw r.error;
        }
        else if (tipo === 'Renomear')
            await rpc('save_process', { i, r: item.revision, x: null, n });
        else
            await rpc('duplicate_process', { i });
        location.reload();
    }
    const admin = atual?.papel === 'admin', leitor = atual?.papel === 'leitor';
    const original = p?.import_records;
    const criarEspaco = <form className="criar-espaco" onSubmit={async ev=>{
        ev.preventDefault();
        const n=ev.target.elements.nome.value.trim();
        if(!n) return falha('Informe o nome do espaço.');
        try {
            localStorage.setItem(key,await rpc('novo_espaco',{n}));
            location.assign('/');
        } catch { falha('Não foi possível criar o espaço. Tente novamente.'); }
    }}><label>Nome do espaço<input required name="nome" placeholder="Ex. Operações"/></label><p role="alert">{motivo}</p><Button type="submit">Criar espaço<ArrowRight size={16}/></Button></form>;
    const papel = admin ? 'Administrador' : leitor ? 'Leitor' : 'Editor';
    const [disponivel,habilitar]=useState(null);
    useEffect(()=>{
        if(w&&!leitor&&(path==='/'||path==='/conversa'))
            db.functions.invoke('ali-processos-conversar',{body:{consulta:true,w}}).then(({data})=>habilitar(data?.disponivel===true)).catch(()=>habilitar(false))
    },[w,leitor,path])
    const menuEspaco = gerir => atual && <Menu.Root modal={false}>
        <Menu.Trigger ref={origem} className="seletor-espaco outline" aria-label={`Espaço atual: ${atual.workspaces.nome} · ${papel}`}>
            <Layers size={16}/><span title={atual.workspaces.nome}>{atual.workspaces.nome}</span> · {papel}<ChevronDown size={16}/>
        </Menu.Trigger>
        <Menu.Portal><Menu.Content className="menu espacos" align="end" sideOffset={6} collisionPadding={8}>
            {todos.map(m => <Menu.Item key={m.workspace_id} aria-current={m.workspace_id===w} onSelect={()=>{
                if (m.workspace_id===w) return;
                localStorage.setItem(key, m.workspace_id);
                location.assign('/');
            }}>{m.workspaces.nome}</Menu.Item>)}
            {gerir&&<Menu.Item onSelect={()=>gerir(origem.current)}>Gerenciar áreas</Menu.Item>}
            <Menu.Item onSelect={()=>{falha(''); abrir(true)}}><Plus size={16}/>Criar espaço</Menu.Item>
        </Menu.Content></Menu.Portal>
    </Menu.Root>;
    const menu=menuEspaco()
    return <><Sidebar editor={!!id} admin={admin} sair={sair} encerrar={path==='/' ? controle=>excluir(controle) : undefined}/>
 {conta && <EncerrarAcesso origem={conta} uid={uid} fechar={() => excluir(false)}/>}
 {novo && <Modal titulo="Criar espaço" origem={origem.current} fechar={()=>abrir(false)}>{criarEspaco}</Modal>}
 {msg?.startsWith('Carregando')?<main><Carregando/></main>:msg ? <main role="status">{msg}<><button onClick={() => location.reload()}>Tentar novamente</button><a href="/" onClick={()=>sessionStorage.removeItem('ali-processos-convite')}>Voltar à lista</a></></main> :
            path==='/visao-geral'&&w ? <Visao {...{w,rpc,admin,leitor,menu}}/> : path==='/melhorias'&&w ? <Melhorias {...{w,uid,rpc,leitor,menu}}/> : path === '/' ? w ? <Lista key={w} {...{db,rpc,w,admin}} conversa={disponivel} lista={lista.map(x=>({...x,situacao:situacoes[x.id]}))} leitor={leitor} espacos={menuEspaco} estado={estado} meus={meus} filtrar={filtrar} acao={acao} consultar={i=>consultarDiscovery(db,i)} mais={mais ? () => pagina(w, lista.length) : null}/> :
                <main className="primeiro-espaco"><section><DesenhoFluxo/><h1>Crie seu primeiro espaço</h1>
                    <p>Escolha um nome para reunir os processos da sua equipe. Você poderá desenhar, importar arquivos e convidar pessoas.</p>{criarEspaco}
                </section></main> :
                    path==='/conversa'&&w&&!leitor?<Conversa db={db} rpc={rpc} w={w} disponivel={disponivel}/> : path === '/pessoas' ? admin ? <div className="pagina-pessoas"><Pessoas menu={menu} w={w}/></div> : <main>É necessário ser Administrador. <a href="/">Voltar</a></main> :
                        p ? <div className="editor">{original && <details><summary>{atual.workspaces.nome} · Detalhes</summary><Relatorio r={original.relatorio}/><Original registro={original}/></details>}
 <Editor espaco={atual.workspaces.nome} analisar={async (q,futuro,substituir)=>{
    const {data,error}=await db.functions.invoke('ali-processos-analisar',{body:{p:p.id,q,futuro,substituir}})
    return error?'falha':data.erro
 }} rpc={rpc} processo={p} usuario={uid} consultar={()=>consultarDiscovery(db,p.id)} reentrar={async () => {
     // Preservar a fila desta conta até a recuperação. A saída voluntária limpa a fila.
     const {error} = await db.auth.signOut({scope:'local'});
     if (error) throw error;
 }} leitor={leitor} enviar={c => rpc('save_process', { i: id, x: c.xml, r: c.rev })} copiar={async (x) => {
     const novo = await rpc('duplicate_process', { i: id, x });
     return () => ir(novo);
 }} renomear={async (revision,controle) => { const nome = await dialogo('Renomear processo','O novo nome aparecerá para toda a equipe.', 'Renomear',p.nome,150,'Cancelar',controle); if (nome)
                            await acao('Renomear', {...p,revision}, nome); }}/></div> :
                            <main>Página inexistente. <a href="/">Voltar à lista</a></main>}
 </>;
}
function Acesso({uid}) {
    const [estado,mudar]=useState('verificando'), [erro,falha]=useState('');
    useEffect(()=>{
        db.from('profiles').select('id').eq('id',uid).maybeSingle().then(({data,error})=>{
            mudar(error?'erro':data?'ativo':'novo');
        });
    },[uid]);
    if(estado==='ativo') return <Espaco uid={uid}/>;
    if(estado==='verificando') return <main role="status">Verificando acesso…</main>;
    return <Abertura><Card titulo="Ativar acesso" descricao="Informe o nome que sua equipe verá nos processos.">
        {estado==='erro'? <p role="alert">Não foi possível verificar o acesso. <a href={location.pathname}>Tentar novamente</a></p>:
        <form onSubmit={async ev=>{
            ev.preventDefault();
            const n=ev.target.elements.nome.value.trim();
            if(!n) return falha('Informe seu nome.');
            try {await rpc('ativar',{n,ciencia:true}); mudar('ativo');}
            catch {falha('Confira se confirmou o e-mail e tente novamente.');}
        }}>
        <label>Seu nome<input required name="nome" autoComplete="name"/></label>
        <label className="ciencia"><input type="checkbox" required/> Estou ciente de que o login é compartilhado com outras aplicações do ambiente.</label>
        <Button type="submit">Ativar meu acesso</Button></form>}
        <p role="alert">{erro}</p>
        <Button v="link" onClick={async()=>{if((await db.auth.signOut({scope:'local'})).error) falha('Falha ao sair. Tente novamente.');}}>Desistir e sair</Button>
    </Card></Abertura>;
}
export default function Nuvem() {
    const [user, set] = useState(), [contaEmRecuperacao, recuperar] = useState(null);
    useEffect(() => {
        if (!configurado)
            return;
        // Inscreva a tela na mesma execução que inicia a leitura do link pelo Supabase.
        db ??= createClient(url, chavePublicavel, { db:{schema:'ali_processos'}, auth:{storageKey:'ali-processos-auth'} });
        const { data } = db.auth.onAuthStateChange((evt, s) => {
            if (evt === 'INITIAL_SESSION' && (retornoDeSenha || linkComErro)) {
                // O SDK limpa o fragmento ao validar o link e mantém a sessão anterior em caso de erro.
                if (!linkComErro && s && !location.hash) return;
                history.replaceState(null, '', link.pathname);
                set(null);
                return;
            }
            if (evt === 'PASSWORD_RECOVERY' && retornoDeSenha && s?.access_token === parametros.get('access_token'))
                recuperar(s.user.id);
            if (!s) recuperar(null);
            set(s?.user?.id || null);
        });
        return () => data.subscription.unsubscribe();
    }, []);
    if (!configurado)
        return <main><h1>{produto}</h1><p>O acesso ainda não está disponível. Peça ao administrador para concluir a configuração.</p></main>;
    if (user === undefined)
        return <main><Carregando/></main>;
    const reset = user !== null && user === contaEmRecuperacao;
    return user && !reset ? <Acesso key={user} uid={user}/> : <Entrada key={String(reset)} recuperar={reset}/>;
}
