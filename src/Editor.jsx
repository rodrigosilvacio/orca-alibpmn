import {ajustarTela} from './ajustarTela'
import {useAcervo,Organizacao,Ligacao} from './Acervo'
import {usePublicacao} from './Publicacao'
import {Versoes} from './Versoes'
import {Metas} from './Metas'
import {Riscos} from './Riscos'
import {Passos,respostas} from './Passos'
import {desatualizada} from './resumoSimulacao'
import {useFuturo,Mudancas,painelFuturo} from './Futuro'
import {useConferencia,Conferir,Origens} from './Conferencia';
import { useEffect, useState, useRef } from 'react';
import Viewer from 'bpmn-js/lib/NavigatedViewer';
import minimap from 'diagram-js-minimap';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import 'diagram-js-minimap/assets/diagram-js-minimap.css';
import { gp, validar, propriedades } from './bpmn';
import { Fila, recuperar, confirmar } from './salvar';
import { exportar } from './exportar';
import {useEtapa,Trilha,etapas,hoje,futuro,sugestoes} from './Fluxo'
import { useDiscovery } from './useDiscovery';
import {Carregando, Button, Modal, dialogo } from './ui';
import { Plus, Minus, Maximize, Undo2, Redo2, HelpCircle, ListTree, SlidersHorizontal, TriangleAlert, CloudCheck, Eye, Clock3, ChevronDown, X, Circle, Map as Mapa, ArrowRight } from 'lucide-react';
const nomes = { responsavel: 'Responsável', sistema: 'Sistema', entradas: 'Entradas', saidas: 'Saídas', espera: 'Tempo de espera (minutos)', tempo: 'Tempo estimado (minutos)', riscos: 'Riscos', nivel: 'Nível', controles: 'Controles' };
const tipos = { Task: 'Tarefa', StartEvent: 'Início', EndEvent: 'Fim', ExclusiveGateway: 'Decisão', SubProcess: 'Subprocesso', TextAnnotation: 'Anotação', DataObjectReference: 'Objeto de dados', DataStoreReference: 'Depósito de dados', Group: 'Grupo', Participant: 'Pool' };
const tiposExibidos = { ...tipos, Collaboration:'Processo',Participant:'Participante',ManualTask:'Tarefa manual',InclusiveGateway:'Decisão inclusiva',IntermediateCatchEvent:'Evento intermediário',SequenceFlow:'Fluxo de sequência', MessageFlow:'Fluxo de mensagem', Process:'Processo', Lane:'Raia', UserTask:'Tarefa de usuário', ServiceTask:'Tarefa de serviço', ParallelGateway:'Decisão paralela' };
const paineis = { Estrutura: ListTree, Propriedades: SlidersHorizontal, Conferir: TriangleAlert };
function nomeTipo(el) {
    const tipo = el?.type?.slice(5);
    return tiposExibidos[tipo] || (tipo?.endsWith('Task')?'Tarefa':tipo?.endsWith('Event')?'Evento':tipo?.endsWith('Gateway')?'Decisão':'Elemento');
}



function ControlesCanvas({ mapa, canvas, eventos, inicio, criar, ajustar }) {
    const [vista, mudar] = useState(() => canvas.viewbox());
    useEffect(() => {
        const atualizar = ({viewbox}) => mudar(viewbox);
        eventos.on('canvas.viewbox.changed', atualizar);
        return () => eventos.off('canvas.viewbox.changed', atualizar);
    }, [eventos]);
    const [aberto,exibir]=useState(!!mapa.isOpen())
    const escala = vista.scale;
    return <>
        {inicio && <div className="primeira" style={{left:'min(calc(100% - 265px), '+(inicio.x+inicio.width-vista.x)*escala+'px)',top:(inicio.y+inicio.height/2-vista.y)*escala}}>
            <button onClick={criar}><Plus size={17}/>Criar primeira tarefa</button>
        </div>}
        <div className="zoom" role="group" aria-label="Zoom do diagrama">
            <button title="Diminuir" aria-label="Diminuir" onClick={() => canvas.zoom(canvas.zoom() / 1.2)}><Minus size={16}/></button>
            <span>{Math.round(escala*100)}%</span>
            <button title="Ampliar" aria-label="Ampliar" onClick={() => canvas.zoom(canvas.zoom() * 1.2)}><Plus size={16}/></button>
            <button title="Ajustar à tela" aria-label="Ajustar à tela" onClick={ajustar}><Maximize size={16}/></button>
            <button title={aberto?'Fechar minimapa':'Abrir minimapa'} aria-label="Minimapa" aria-pressed={aberto} onClick={()=>{mapa.toggle();exibir(!!mapa.isOpen())}}><Mapa size={16}/></button>
        </div>
    </>;
}
function Painel({ rpc,w,acervo,id,salvar,grupo, confirmar, e, el, editar, foco }) {
    const b = el.businessObject, d = b.extensionElements?.values?.find(x => x.$type === 'gp:Dados');
    const decisao = b.$type === 'bpmn:SequenceFlow' &&
        ['bpmn:ExclusiveGateway','bpmn:InclusiveGateway','bpmn:ComplexGateway'].includes(b.sourceRef?.$type);
    const [invalido,invalidar]=useState('')
    const [valores,atualizar]=useState({})
    const [sistemas,sugerir]=useState()
    async function completar(){
        if(!rpc||sistemas)return
        try{
            const {itens}=await rpc('visao',{w,bloco:'sistemas'})
            sugerir(Object.values(Object.assign(Object.create(null),...itens.map(p=>p.marcas))).flat())
        }catch{/* O preenchimento livre continua disponível. */}
    }
    const atividade=b.$instanceOf('bpmn:Activity')
    const valor=k=>valores[k]??(['tempo','espera'].includes(k)?d?.[k]?.replace(/^PT(.*)M$/, '$1'):d?.[k])
    const quantidade=ks=>ks.filter(k=>valor(k)?.trim()).length
    const campo=k=>!editar?(valor(k)&&<p key={k}><strong>{nomes[k]}</strong><br/>{valor(k)}</p>):
        <label key={k}>{nomes[k]}{k==='nivel'?<select name={k} defaultValue={d?.nivel}><option/><option>baixo</option><option>médio</option><option>alto</option></select>:
        <input name={k} list={k==='sistema'?'sistemas':undefined} onFocus={k==='sistema'?completar:undefined} aria-invalid={k===(invalido.includes('espera')?'espera':'tempo')&&!!invalido} defaultValue={valor(k)}/>}
        {k==='sistema'&&<datalist id="sistemas">{sistemas?.map(n=><option key={n} value={n}/>)}</datalist>}
        {k===(invalido.includes('espera')?'espera':'tempo')&&invalido&&<span role="alert">{invalido}</span>}</label>
    function extras(titulo,ks){
        const n=quantidade(ks)
        const minutos=valor('tempo')
        const resumo=titulo!=='Tempo'?n:minutos&&/^\d+([.,]\d+)?$/.test(minutos)?minutos+(minutos==='1'?' minuto':' minutos'):null
        return atividade&&(editar||n>0)&&grupo(titulo,resumo,ks.map(campo))
    }
    const alterado = useRef(false);
    function aplicar(form) {
        if (!alterado.current) return;
        const { condicao, ...dados } = Object.fromEntries(new FormData(form));
        try {
            const props = propriedades(e.get('moddle'), b, dados);
            if (decisao && condicao !== (b.conditionExpression?.body ?? '')) {
                props.conditionExpression = condicao.trim() ? e.get('moddle').create('bpmn:FormalExpression', {
                    body: condicao, language: b.conditionExpression?.language
                }) : undefined;
                if (props.conditionExpression) props.conditionExpression.$parent = b;
            }
            if (b.$type === 'bpmn:TextAnnotation') {
                props.text = props.name;
                delete props.name;
            }
            e.get('modeling').updateProperties(el, props);
            confirmar(el.id);
            alterado.current = false;
            invalidar('');
        }
        catch (ex) {
            invalidar(ex.message);
        }
    }
    const nome=b.name??b.text??(!el.parent?e.nomeProcesso:'')
    const descricao=b.documentation?.[0]?.text
    const sobre=<><label>Nome<input autoFocus={foco} name="nome" defaultValue={nome}/></label>
 <label>Descrição<textarea name="descricao" defaultValue={descricao}/></label>
 {decisao && <>
    <label>Condição<textarea key={b.conditionExpression?.body} name="condicao" defaultValue={b.conditionExpression?.body ?? ''}/></label>
    <label><input type="checkbox" checked={b.sourceRef.default === b} onChange={ev => {
        ev.stopPropagation();
        e.get('modeling').updateProperties(el.source, { default: ev.target.checked ? b : undefined });
    }}/> Saída padrão</label>
 </>}

    </>
    const leitura=<>{nome&&<p><strong>Nome</strong><br/>{nome}</p>}{descricao&&<p><strong>Descrição</strong><br/>{descricao}</p>}
      {decisao&&b.conditionExpression?.body&&<p><strong>Condição</strong><br/>{b.conditionExpression.body}</p>}
      {decisao&&b.sourceRef.default===b&&<p>Saída padrão</p>}</>
    return <form onChange={ev=>{alterado.current=true;atualizar({...valores,[ev.target.name]:ev.target.value})
            if(ev.target.name==='processoLigado')aplicar(ev.currentTarget)}}
        onSubmit={ev=>{ev.preventDefault();aplicar(ev.currentTarget)}} onBlur={ev=>{
            if(!editar||!ev.target.name)return
            const destino=ev.relatedTarget?.closest('.djs-context-pad [data-action]')
            aplicar(ev.currentTarget)
            // O motor recria os atalhos ao atualizar o nome. Preserve o foco do teclado.
            if(destino&&!destino.isConnected){
                const seletor='.djs-context-pad.open [data-action="'+CSS.escape(destino.dataset.action)+'"]'
                queueMicrotask(()=>e.get('canvas').getContainer().querySelector(seletor)?.focus())
            }
        }}>
        {grupo(el.parent?'Sobre a etapa':'Sobre o processo',null,<>{editar?sobre:leitura}{atividade&&['responsavel','sistema'].map(campo)}
            {acervo&&b.$type==='bpmn:SubProcess'&&<Ligacao base={acervo} valor={valor('processoLigado')} {...{editar,id,salvar}}/>}
            {b.$instanceOf('bpmn:Gateway')&&el.outgoing.map(o=><p key={o.id}><strong>{o.target.businessObject.name||nomeTipo(o.target)}</strong> · {o.businessObject.conditionExpression?.body||o.businessObject.name||(b.default===o.businessObject?'Saída padrão':'Sem condição')}</p>)}</>)}
        {extras('Entradas e saídas',['entradas','saidas'])}
        {extras('Tempo',['tempo','espera'])}
    </form>;
}
export default function Editor(props){
    const [base,publicar]=useState({})
    const [estagio,mudar]=useState(etapas.slice(1).find(x=>location.pathname.endsWith(x.caminho))||hoje)
    const [resultado,avisar]=useState('')
    const [original,guardar]=useState(props.processo)
    const vista=useRef(), alvoSim=useRef()
    const [versaoSim,remontar]=useState(0)
    const plano=estagio===futuro&&base.futuro
    const acervo=useAcervo(props.rpc,original.workspace_id)
    const pub=usePublicacao(acervo,original,props.rpc,props.usuario,props.leitor)
    const [preparo,trocarVista]=useState()
    const verPreparo=preparo??!(props.leitor||pub.item?.pendente&&new URLSearchParams(location.search).get('vista')==='passos')
    const vigente=estagio===hoje&&!verPreparo&&pub.publicada
    const p=plano||vigente||original
    if(estagio===hoje&&(pub.item?pub.item.publicada:original.versao_publicada)&&!verPreparo&&!pub.publicada)
        return <main>{pub.erro||acervo.aviso||<Carregando/>}</main>
    const enviar=props.enviar&& (async c=>{
        const revision=plano?await props.rpc('save_process',{i:p.id,x:c.xml,r:c.rev}):await props.enviar(c)
        const salvo={...p,bpmn_xml:c.xml,revision}
        if(plano)publicar(b=>({...b,futuro:salvo}))
        else guardar(salvo)
        return revision
    })
    return <Desenho resultado={resultado} avisar={avisar} pub={pub} trocarVista={trocarVista} key={p.id+versaoSim+(vigente?'publicada':'')} alvoSim={alvoSim} atualizarSim={salvo=>{
        if(salvo.id===original.id){guardar(salvo);remontar(v=>v+1)}
        else publicar(b=>({...b,futuro:salvo}))
    }} {...props} leitor={!!vigente||props.leitor} processo={p} enviar={vigente?undefined:enviar} base={base} publicar={publicar} original={original} mudar={mudar} vista={vista}/>
}
function Desenho({ pub,trocarVista,resultado,avisar,espaco,alvoSim,atualizarSim,analisar, rpc, processo: p, usuario, leitor = false, enviar, copiar, reentrar, renomear, consultar, preview = false,base,publicar,original,mudar,vista }) {
    const [nomeCortado,mostrarNome]=useState(false)
    const [historico,verHistorico]=useState()
    const acervo=pub.acervo
    const origemId=new URLSearchParams(location.search).get('origem')
    async function abrirVersoes(ev,adocao=false){
        const origem=ev.currentTarget
        if(!await salvar())return erro('Aguarde o salvamento e tente novamente.')
        verHistorico({origem,adocao})
    }
    const planoAtivo=p.id!==original.id
    const [grupos,abrirGrupo]=useState({'Sobre a etapa':true})
    function grupo(titulo,n,conteudo){
        return <details className="grupo" open={(grupos[titulo]??titulo==='Sobre o processo')}><summary onClick={ev=>{
            ev.preventDefault()
            abrirGrupo(g=>({...g,[titulo]:!(g[titulo]??titulo==='Sobre o processo')}))
        }}>{titulo}{n!==null&&<span> · {n}</span>}</summary>{conteudo}</details>
    }
    const adicionarAtual=useRef()
    adicionarAtual.current=adicionar
    const pendente=useRef()
    const ref = useRef(), fila = useRef(), ultimo = useRef(p.bpmn_xml);
    const preparando = useRef(false);
    const [e, setE] = useState(), [sel, selecionar] = useState([]), [aba, abrir] = useState(planoAtivo?'Mudanças':resultado||p.origem==='conversa'?'Conferir':''), [alerta, erro] = useState(''), [estado, status] = useState(enviar ? '' : 'Somente local');
    const [ajuda, mostrar] = useState(false), [foco, ativar] = useState(false), [problemas, listar] = useState([]);
    const [pequena, resize] = useState(innerWidth < 1024);
    const editar = !leitor && !pequena;
    const serializacao=useRef()
    async function salvar(){
        await serializacao.current
        const f=fila.current
        if(!f)return !enviar||!preparando.current
        while(f.atual){
            const copia=f.atual
            await f.gravar()
            await serializacao.current
            if(f.atual===copia||f.bloqueio||f.falhas)return false
        }
        return !preparando.current&&!f.bloqueio
    }
    const {atual,trocar}=useEtapa(preview,salvar,erro,destino=>{
        if(e&&((planoAtivo&&destino===hoje)||(atual===hoje&&destino===futuro&&base.futuro))){
            const v=e.get('canvas').viewbox()
            vista.current=v.scale!==1||sel.length?{x:v.x,y:v.y,scale:v.scale,id:sel[0]?.id}:null
        }
        mudar(destino)
    })
    const lerModo=()=>{
        const valor=new URLSearchParams(location.search).get('vista')
        return ['desenho','passos'].includes(valor)?valor:innerWidth<1024?'passos':'desenho'
    }
    const [modoLeitura,exibir]=useState(resultado?'desenho':lerModo)
    const escolhido=useRef()
    const alternar=rpc&&!preview&&(atual===hoje||planoAtivo)
    const emPassos=alternar&&modoLeitura==='passos'
    const Tela=emPassos?Passos:planoAtivo?null:atual.Tela
    async function visualizar(modo){
        if(modo==='passos'){
            if(!await salvar())return erro('Não foi possível salvar. Tente novamente.')
            escolhido.current=sel[0]?.id
        }
        const url=new URL(location.href)
        url.searchParams.set('vista',modo)
        history.pushState(null,'',url)
        exibir(modo)
    }
    useEffect(()=>{
        const voltar=()=>exibir(lerModo())
        addEventListener('popstate',voltar)
        return ()=>removeEventListener('popstate',voltar)
    },[])
    useEffect(()=>{
        if(!e||Tela)return
        const observador=new ResizeObserver(pendente.current)
        observador.observe(ref.current)
        pendente.current()
        return ()=>observador.disconnect()
    },[e,Tela])
    useEffect(()=>{
        if(e&&!Tela&&escolhido.current&&!alvoSim.current){
            const id=escolhido.current
            requestAnimationFrame(()=>ir(e.get('elementRegistry').get(id)))
        }
    },[e,Tela])
    useEffect(()=>{
        if(Tela)mostrar(false)
        document.querySelector(innerWidth<1024?'.trilha select':'.trilha [aria-current]')?.focus({preventScroll:true})
    },[atual])
    const chave = usuario + ':' + p.id;
    useEffect(() => {
        const tela = () => resize(innerWidth < 1024);
        const atalhos = ev => { if (!ref.current?.closest('[inert]') && ev.key === '?' && !ev.target.closest('input,textarea,select,[contenteditable]'))
            mostrar(true); };
        const sair = ev => { if (fila.current?.atual || (!enviar && !preview && ultimo.current !== p.bpmn_xml)) {
            ev.preventDefault();
            ev.returnValue = true;
        } };
        addEventListener('resize', tela);
        addEventListener('keydown', atalhos);
        addEventListener('beforeunload', sair);
        try {
            if (!Tela && !preview && !localStorage.getItem('ali-processos-guia:' + usuario))
                mostrar(true);
        }
        catch { /* armazenamento opcional */ }
        return () => { removeEventListener('resize', tela); removeEventListener('keydown', atalhos); removeEventListener('beforeunload', sair); };
    }, []);
    useEffect(() => {
        let editor, cancelado = false;
        async function iniciar() {
            const Motor = editar ? (await import('bpmn-js/lib/Modeler')).default : Viewer;
            if (cancelado)
                return;
            const css = getComputedStyle(document.documentElement);
            const cor = k => css.getPropertyValue('--' + k).trim();
            const textos = { 'Create intermediate/boundary event':'Criar evento intermediário ou de borda','Delete':'Excluir elemento','Append intermediate/boundary event':'Evento intermediário ou de borda','Change element':'Alterar tipo','Add text annotation':'Adicionar anotação','Connect to other element':'Conectar a outro elemento', 'Open minimap': 'Abrir minimapa', 'Close minimap': 'Fechar minimapa', 'Activate hand tool': 'Mover diagrama', 'Activate lasso tool': 'Selecionar vários', 'Activate create/remove space tool': 'Ajustar espaço', 'Activate global connect tool': 'Conectar', 'Create task': 'Criar tarefa', 'Create start event': 'Criar início', 'Create end event': 'Criar fim', 'Create gateway': 'Criar decisão', 'Create expanded sub-process': 'Criar subprocesso expandido', 'Create data object reference': 'Criar objeto de dados', 'Create data store reference': 'Criar depósito de dados', 'Create pool/participant': 'Criar pool', 'Create group': 'Criar grupo' };
            const translate = (s, vars = {}) => (textos[s] || s).replace(/\{([^}]+)\}/g, (m, k) => vars[k] ?? m);
            editor = new Motor({ container: ref.current, additionalModules: [minimap, { translate: ["value", translate] }], moddleExtensions: { gp }, bpmnRenderer: { defaultStrokeColor: cor('traco'), defaultFillColor: cor('papel') }, textRenderer: { defaultStyle: { fontFamily: css.getPropertyValue('--fonte') } } });
            let rev = p.revision;
            let restaurar = false;
            if (editar && enviar && !fila.current) {
                const local = await recuperar(chave).catch(() => null);
                if (local) {
                    if(cancelado)return
                    const descartar=await dialogo('Recuperar alterações locais?', 'Cópia de '+new Date(local.data).toLocaleString('pt-BR')+'. Recuperar retoma a edição. Descartar abre a versão do servidor e apaga a cópia.', 'Descartar',undefined,150,'Recuperar')
                    restaurar=!descartar;
                    if (restaurar) {
                        ultimo.current = local.xml;
                        rev = local.rev;
                    }
                    else
                        await confirmar(chave, local);
                }
            }
            if (cancelado)
                return;
            const result = await editor.importXML(ultimo.current);
            if(cancelado)return;
            if (result.warnings.length)
                erro('Alguns itens não foram desenhados. Confira o diagrama.');
            if (editor.get('elementRegistry').getAll().length > 500)
                erro('Mais de 500 elementos. Pode haver lentidão.');

            const v=vista.current
            vista.current=null
            let primeira=true
            // A leitura pode montar o canvas oculto. Use a área real na primeira exibição.
            pendente.current=()=>{
                if (cancelado) return;
                editor.get('canvas').resized();
                if(!primeira||ref.current.closest('[inert]'))return
                if(v){
                    const tela=editor.get('canvas'),{width,height}=tela.getSize()
                    tela.viewbox({x:v.x,y:v.y,width:width/v.scale,height:height/v.scale})
                }else ajustarTela(editor, editar)
                primeira=false
            }
            editor.nomeProcesso = p.nome;
            setE(editor);
            listar(validar(editor.getDefinitions()));
            editor.on('selection.changed', ev => { selecionar(ev.newSelection); ativar(false); });
            if(v?.id){
                const alvo=editor.get('elementRegistry').get(v.id)
                if(alvo)editor.get('selection').select(alvo)
            }
            if (editar) {
                if (enviar && !fila.current) {
                    const f = fila.current = new Fila(chave, rev, enviar, status);
                    status('Tudo salvo');
                    addEventListener('pagehide', f.suspender);
                    addEventListener('pageshow', f.retomar);
                    addEventListener('online', f.gravar);
                    addEventListener('offline', f.offline);
                    if (restaurar)
                        f.editar(ultimo.current);
                }
                const proximos={'append.append-task':['Tarefa','Task'],'append.gateway':['Decisão','ExclusiveGateway'],'append.end-event':['Fim','EndEvent']}
                // Mantenha a âncora no mesmo sistema de coordenadas do desenho.
                let opcoes
                function posicionar(){
                    if(!opcoes?.html.isConnected)return
                    const {target,html}=opcoes
                    if(Array.isArray(target)||target.waypoints)return
                    const tela=editor.get('canvas')
                    const caixa=tela.getAbsoluteBBox(target)
                    html.classList.add('opcoes-etapa')
                    html.style.setProperty('--opcoes-x',(caixa.x+caixa.width+8*tela.zoom())+'px')
                    html.style.setProperty('--opcoes-y',caixa.y+'px')
                }
                editor.on(['canvas.viewbox.changed','canvas.resized','element.changed'],posicionar)
                editor.on('contextPad.close',()=>{opcoes=null})
                editor.on('contextPad.open',({current})=>{
                    opcoes=current
                    posicionar()
                    for(const [id,[titulo,tipo]] of Object.entries(proximos)){
                        const item=current.html.querySelector('[data-action="'+id+'"]')
                        if(!item)continue
                        item.title=titulo
                        item.setAttribute('aria-label',titulo)
                        item.setAttribute('role','button')
                        item.tabIndex=0
                        // O blur redesenha o menu. Aplique a edição no clique para preservar o alvo.
                        item.onmousedown=ev=>ev.preventDefault()
                        current.entries[id].action.click=()=>{
                            if(document.activeElement?.closest('.editor aside'))document.activeElement.blur()
                            adicionarAtual.current(tipo)
                        }
                        item.onkeydown=ev=>{
                            if(['Enter',' '].includes(ev.key)){ev.preventDefault();ev.stopPropagation();adicionarAtual.current(tipo)}
                        }
                    }
                })
                const avisoExclusao='Elemento excluído. Use Desfazer na barra superior para recuperá-lo.'
                editor.on('commandStack.elements.delete.postExecuted',({context})=>{
                    if(context.elements?.some(el=>el.businessObject?.$instanceOf('bpmn:FlowNode')))erro(avisoExclusao)
                })
                editor.on('commandStack.elements.delete.reverted',()=>erro(msg=>msg===avisoExclusao?'':msg))
                let alteracao = 0;
                editor.on('commandStack.changed', () => { serializacao.current=preparar() })
                async function preparar(){
                    const numero = ++alteracao;
                    // Antes de saveXML a fila ainda pode refletir a revisão anterior.
                    preparando.current = true;
                    status(fila.current?.bloqueio || 'Alterações pendentes');
                    listar(validar(editor.getDefinitions()));
                    try {
                        const { xml } = await editor.saveXML({ format: true });
                        if(numero!==alteracao || cancelado)return;
                        ultimo.current = xml;
                        if (fila.current) {
                            preparando.current = false;
                            await fila.current.editar(xml);
                        } else
                            status('Pendente • somente local');
                    }
                    catch {
                        erro('Falha ao preparar alterações. Mantenha a página aberta e tente editar novamente.');
                    }
                }
            }
        }
        iniciar().catch(() => erro('Não foi possível abrir o diagrama. Confira o arquivo e tente novamente.'));
        return () => { cancelado = true; editor?.destroy(); setE(null); selecionar([]); };
    }, [editar]);
    useEffect(() => () => { const f = fila.current; if (f) {
        f.fechar();
        removeEventListener('pagehide', f.suspender);
        removeEventListener('pageshow', f.retomar);
        removeEventListener('online', f.gravar);
        removeEventListener('offline', f.offline);
    } }, []);
    const get = k => e.get(k), canvas = e && get('canvas');
    const elementos = e ? get('elementRegistry').getAll().filter(x => x.parent && !x.labelTarget) : [];
    const revisao=useConferencia(original,rpc,planoAtivo?null:e,elementos,erro)
    const plano=useFuturo({base,hoje:original,futuro:planoAtivo?p:null,revisao,analisar,rpc,salvar,e,xml:ultimo.current,rev:()=>fila.current?.rev??p.revision,erro,publicar})
    const abertas=id=>respostas(revisao.dados,id).correcoes.filter(n=>!n.resolvida).length
    const doFuturo=plano.pendentes+abertas(base.futuro?.id)
    const total=problemas.length+(planoAtivo?doFuturo:revisao.total+abertas(original.id))
    const proposta=!planoAtivo&&!leitor&&revisao.dados.proposta
    useEffect(()=>{if(proposta){avisar('');abrir('Mudanças');if(!new URLSearchParams(location.search).has('vista'))exibir('desenho')}},[proposta?.conversa])
    async function trazer(){
        if(!await salvar())return erro('Aguarde o salvamento e tente novamente.')
        location.assign('/conversa?processo='+p.id)
    }
    const painel=<Mudancas proposta={proposta} contexto={{rpc,p,salvar,revisao,concluir:(salvo,msg)=>{avisar(msg);abrir('Conferir');if(salvo)atualizarSim(salvo)},e,xml:()=>ultimo.current,rev:()=>fila.current?.rev??p.revision}} plano={plano} editar={!leitor} desenhar={editar} seguir={()=>trocar(etapas[etapas.indexOf(atual)+1])} proxima={etapas[etapas.indexOf(atual)+1]?.nome} conferir={aba==='Conferir'} localizar={id=>ir(get('elementRegistry').get(id))}/>
    const confirmarEdicao=useRef()
    confirmarEdicao.current=planoAtivo?plano.editarEtapa:revisao.confirmar
    useEffect(()=>{
        if(!e||!editar||!revisao.ativo)return
        const aoEditar=ev=>confirmarEdicao.current(ev.context.element?.id)
        e.on('commandStack.element.updateLabel.executed',aoEditar)
        return ()=>e.off('commandStack.element.updateLabel.executed',aoEditar)
    },[e,editar,revisao.ativo])
    const nodes = [], vistos = new Set();
    function visitar(n) {
        if (!n || vistos.has(n) || !elementos.includes(n))
            return;
        vistos.add(n);
        nodes.push(n);
        for (const f of n.outgoing || []) {
            visitar(f);
            visitar(f.target);
        }
    }
    elementos.filter(n => n.type === 'bpmn:StartEvent').forEach(visitar);
    elementos.forEach(visitar);
    const alvo = sel[0] || canvas?.getRootElement();
    function ir(x) {
        if (!x)
            return;
        if (!x.parent) {
            ajustarTela(e, editar);
            return;
        }
        const view = canvas.viewbox();
        const centro = x.waypoints?.[Math.floor(x.waypoints.length / 2)] || { x: x.x + x.width / 2, y: x.y + x.height / 2 };
        canvas.scroll({ dx: (view.x + view.width / 2 - centro.x) * view.scale, dy: (view.y + view.height / 2 - centro.y) * view.scale });
        get('selection').select(x);
    }
    function adicionar(tipo) {
        try {
            const model = get('modeling'), s = get('elementFactory').createShape({ type: 'bpmn:' + tipo });
            const a = sel[0] ?? nodes.find(n => n.type === 'bpmn:StartEvent');
            const pos = { x: (a?.x ?? 50) + (a?.width ?? 0) + 130, y: (a?.y ?? 150) + (a?.height ?? 0) / 2 };
            const conectar = a && ['Task', 'EndEvent', 'ExclusiveGateway', 'SubProcess'].includes(tipo)
                && a.businessObject.$instanceOf('bpmn:FlowNode');
            // Aproveita o posicionamento do motor sem iniciar a segunda edição do nome no canvas.
            const novo = conectar
                ? model.appendShape(a, s, get('eventBus').fire('autoPlace', {source:a, shape:s}) || pos, a.parent)
                : model.createShape(s, pos, canvas.getRootElement());
            abrirGrupo(g=>({...g,'Sobre a etapa':true}))
            ir(novo);
            ativar(true);
            abrir('Propriedades');
        }
        catch {
            erro('Escolha uma atividade compatível e tente novamente.');
        }
    }
    const baixar = async (formato,versao) => {
        let consulta
        try {
            if(versao&&versao.bpmn_xml!==p.bpmn_xml){
                consulta=new Viewer({moddleExtensions:{gp}})
                await consulta.importXML(versao.bpmn_xml)
            }
            await exportar(consulta||e, p.nome, formato,versao?.rotulo);
            if (fila.current?.atual || !enviar && !leitor)
                erro('Exportado com alterações ainda não salvas no servidor.');
        }
        catch {
            erro('Falha ao exportar. Tente novamente.');
        }finally{consulta?.destroy()}
    };
    const [resolvendo, resolver] = useState(false);
    const discovery = useDiscovery(consultar,
        () => preparando.current || fila.current?.atual || fila.current?.bloqueio || resolvendo,
        () => fila.current?.rev ?? p.revision);
    async function resolverConflito(duplicar,origem) {
        const f = fila.current, pendente = f?.atual;
        if (!pendente || resolvendo) return;
        if (!duplicar && !await dialogo('Recarregar processo?', 'As edições locais serão substituídas pela versão salva.', 'Recarregar',undefined,150,'Cancelar',origem)) return;
        resolver(true);
        erro('');
        let abrirCopia;
        try {
            if (duplicar) abrirCopia = await copiar(pendente.xml);
            if (!await f.resolver(pendente)) {
                erro('A edição mudou durante a operação. A alteração mais recente continua pendente.');
                return;
            }
            if (duplicar) abrirCopia();
            else location.reload();
        } catch {
            erro(abrirCopia ? 'Cópia criada. Não foi possível limpar a pendência local. Confira a lista antes de tentar novamente.'
                : 'Operação não concluída. Sua edição continua aqui. Tente salvar a cópia novamente.');
        } finally {
            resolver(false);
        }
    }
    function fecharGuia() {
        mostrar(false);
        try { localStorage.setItem('ali-processos-guia:' + usuario, '1'); }
        catch { /* armazenamento opcional */ }
    }
    const modo = editar ? 'Edição' : 'Consulta';
    const situacao = resolvendo ? 'Aguarde…' : leitor ? 'Consulta' : estado || modo;
    const avisoLongo = situacao.length>29 || estado.startsWith('conflito');
    const salvo = estado.startsWith('Salvo às') || estado==='Tudo salvo';
    const IconeEstado = leitor ? Eye : salvo ? CloudCheck : avisoLongo ? TriangleAlert : Clock3;
    const situacaoVisivel = e && <span className={'situacao'+(salvo?' salva':'')} role="status"><IconeEstado size={16}/>{situacao}</span>;
    const primeiro = editar && !aba && !sel.length && nodes.length===1 && nodes[0].type==='bpmn:StartEvent' && nodes[0];
    const a=revisao.dados.analise
    const novas=revisao.dados.sugestoes?.filter(s=>s.situacao==='nova').length
    const estadoAnalise=revisao.dados.ultima==='andamento'?'Em análise':!a?'':a.revision!==(planoAtivo?original.revision:fila.current?.rev??p.revision)||a.assinatura!==revisao.dados.assinatura?'Desatualizada':novas?novas+' a decidir':'Em dia'
    useEffect(()=>{
        if(!e||Tela||!alvoSim.current)return
        const id=alvoSim.current
        alvoSim.current=null
        requestAnimationFrame(()=>ir(get('elementRegistry').get(id)))
    },[e,Tela])
    const dados={propostas:!leitor&&revisao.dados.proposta?.propostas.length,temFuturo:!!base.futuro,temSimulacao:!!base.simulacao,vencida:desatualizada(base.simulacao,original,base.futuro),montando:plano.ocupado,conferirFuturo:doFuturo,situacao:estadoAnalise,pendentes:planoAtivo?revisao.total+abertas(original.id):total,conteudo:elementos.some(x=>x.businessObject.$instanceOf('bpmn:Activity'))}
    return <section className="editor" aria-label={modo}>
 {historico&&<Versoes {...historico} {...{rpc,leitor,plano}} p={original} f={planoAtivo?p:null} fechar={()=>verHistorico(null)} conferir={()=>{verHistorico(null);abrir('Mudanças')}}/>}
 <header className="top">
 {acervo.mapa?.[origemId]&&<a href={'/processo/'+origemId} title={acervo.mapa[origemId].nome}>Voltar à origem</a>}
 <div className="identidade-processo">
 {Tela?<span className="nome-diagrama" title={p.nome}><strong>{pequena?'':planoAtivo?'Futuro · ':base.futuro&&atual===hoje?'Hoje · ':''}{original.nome}</strong></span>:<button className="nome-diagrama" title={p.nome} aria-expanded={aba==='Processo'} onClick={ev=>{
    const texto=ev.currentTarget.querySelector('strong')
    mostrarNome(texto.scrollWidth>texto.clientWidth||texto.scrollHeight>texto.clientHeight)
    abrir(aba==='Processo'?'':'Processo')
 }}><strong>{pequena?'':planoAtivo?'Futuro · ':base.futuro&&atual===hoje?'Hoje · ':''}{original.nome}</strong><ChevronDown size={15}/></button>}
 {!avisoLongo && situacaoVisivel}
 </div>
 {e&&!preview&&<Trilha atual={atual} trocar={trocar} dados={dados}/>}
 {e && !Tela && atual.ferramentas &&
 <div className="ferramentas">
 {editar && <div className="historico"><button aria-label="Desfazer" title="Desfazer" onClick={() => get('commandStack').undo()}><Undo2 size={17}/></button><button aria-label="Refazer" title="Refazer" onClick={() => get('commandStack').redo()}><Redo2 size={17}/></button></div>}
 {Object.entries(planoAtivo||proposta?{...paineis,...painelFuturo}:paineis).map(([a,Icone]) => <button key={a} title={a} aria-label={a==='Conferir'?a+' '+total:a} aria-expanded={aba === a} onClick={() => abrir(aba === a ? '' : a)}><Icone size={16}/><span>{a}</span>{a === 'Conferir' && <> <b>{total}</b></>}</button>)}
 <button title="Ajuda" aria-label="Ajuda" onClick={ev => mostrar(ev.currentTarget)}><HelpCircle size={18}/></button>
 </div>}
 </header>
 <div className="linha-leitura">
 {rpc&&atual===hoje&&pub.item&&<div className="vigencia">
    <span>{p.rotulo||!pub.publicada?pub.vale:'Em preparo'}</span>
    {pub.publicada&&<button className="link" onClick={async()=>{
        if(!await salvar())return erro('Salve as alterações antes de trocar a versão.')
        trocarVista(!!p.rotulo)
    }}>{p.rotulo?'Ver em preparo':'Ver a que vale'}</button>}
 </div>}
 {alternar&&<div className="alternar-leitura" role="group" aria-label="Forma de leitura">
 {['desenho','passos'].map((m,i)=><button key={m} aria-pressed={modoLeitura===m} onClick={()=>modoLeitura!==m&&visualizar(m)}>{i?'Passo a passo':'Desenho'}</button>)}
 </div>}
 {atual===futuro&&!planoAtivo&&plano.aviso&&<div role="status" className="nota">{plano.aviso}</div>}
 </div>
 {avisoLongo && situacaoVisivel}
 {!Tela && pequena && !leitor && !proposta && <p>Consulta. Use uma tela de pelo menos 1024 px para editar.</p>}
 {alerta && <div role="alert">{alerta}<button onClick={() => erro('')}>Dispensar</button></div>}
 {!e && !alerta && <Carregando/>}
 {reentrar && estado.startsWith('Sessão vencida.') && <Button disabled={resolvendo} onClick={async () => {
     const f = fila.current;
     resolver(true);
     try {
         await f.escrita;
         if (!f.protegida) return erro('Sem proteção local. Mantenha a página aberta para preservar a edição.');
         await reentrar();
     } catch {
         erro('Não foi possível voltar à entrada. Confira a conexão e tente novamente.');
     } finally {
         resolver(false);
     }
 }}>Entrar novamente</Button>}
 {estado.startsWith('conflito') && <div>
 {!planoAtivo&&<Button disabled={resolvendo} onClick={() => resolverConflito(true)}>Salvar como cópia</Button>}
 <Button v="outline" disabled={resolvendo} onClick={ev => resolverConflito(false,ev.currentTarget)}>Recarregar</Button>
 </div>}
  {estado.startsWith('Não foi salvo.') && <button onClick={() => fila.current.gravar()}>Tentar novamente</button>}
 {e&&Tela&&<Tela {...dados} pub={pub} erros={problemas.some(x=>!x.aviso)||!dados.conteudo} espaco={espaco} editar={editar} alvo={escolhido.current} selecionar={id=>{escolhido.current=id}} processo={emPassos?p:rpc?original:{...original,bpmn_xml:ultimo.current}} rpc={rpc} atualizarSim={atualizarSim}
 ver={(lado,id)=>{alvoSim.current=id;trocar(lado==='Futuro'?futuro:hoje)}} plano={plano} irSugestoes={()=>trocar(sugestoes)} revisao={revisao} leitor={leitor} analisar={analisar} seguir={()=>trocar(etapas[etapas.indexOf(atual)+1])} proxima={etapas[etapas.indexOf(atual)+1]?.nome} discovery={discovery} baixar={baixar} voltar={conferir=>{
    if(conferir){
        abrir('Conferir')
        const url=new URL(location.href)
        url.searchParams.set('vista','desenho')
        history.replaceState(null,'',url)
        exibir('desenho')
    }
    trocar(hoje)
 }}/>}
 <div className={planoAtivo?'area futuro':'area'} inert={resolvendo||!!Tela||planoAtivo&&plano.ocupado} style={Tela?{position:'absolute',visibility:'hidden',inset:0}:undefined}><div className="prancheta">
 <svg className="pontos" aria-hidden="true" width="100%" height="100%"><defs><pattern id="grade-bpmn" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1" fill="currentColor"/></pattern></defs><rect width="100%" height="100%" fill="url(#grade-bpmn)"/></svg>
 <div className="canvas" ref={ref}/>
 {e && <ControlesCanvas mapa={get("minimap")} canvas={canvas} eventos={get('eventBus')} inicio={!ajuda && primeiro}
    criar={()=>adicionar('Task')} ajustar={()=>ajustarTela(e, editar)}/>}
 </div>
 {aba && (e||(planoAtivo||proposta)&&aba==='Mudanças') && <aside><header><h2>{aba}</h2><button aria-label="Recolher painel" title="Recolher painel" onClick={()=>abrir('')}><X size={17}/></button></header>
 {aba==='Mudanças'&&painel}
 {aba==='Processo'&&planoAtivo&&<><button onClick={()=>baixar('bpmn')}>Exportar BPMN</button><button onClick={()=>baixar('svg')}>Exportar SVG</button></>}
 {aba === 'Processo' && <>{nomeCortado&&<p>{original.nome}</p>}{rpc&&<button onClick={ev=>abrirVersoes(ev)}>Versões</button>}
 {planoAtivo&&!leitor&&<button onClick={ev=>abrirVersoes(ev,true)}>Adotar como o processo de hoje</button>}{planoAtivo&&!leitor&&<button onClick={plano.descartar}>Descartar o futuro</button>}{!planoAtivo&&editar && renomear && <button onClick={async ev=>{
 if(fila.current?.atual)return erro('Aguarde o salvamento antes de renomear.')
 try{await renomear(fila.current?.rev??p.revision,ev.currentTarget)}
 catch{erro('Falha ao renomear. Confira se outra pessoa alterou o processo.')}
 }}>Renomear</button>}</>}
 {aba === 'Estrutura' && <>
 <div role="tree" aria-label="Elementos" onKeyDown={ev => { if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                (ev.key === 'ArrowDown' ? ev.target.nextElementSibling : ev.target.previousElementSibling)?.focus();
            } }}>
 {nodes.map(n => <button role="treeitem" key={n.id} aria-selected={sel.includes(n)} onClick={() => ir(n)}><span>{nomeTipo(n)}{n.businessObject.name && ' · '+n.businessObject.name}</span><small><ArrowRight size={13}/>{n.outgoing?.map(o => o.target?.businessObject.name || nomeTipo(o.target)).join(', ') || (n.target && (n.target.businessObject.name || nomeTipo(n.target))) || 'Sem saída'}</small></button>)}</div>
 {editar && <><label>Adicionar<select aria-label="Adicionar" value="" onChange={ev => adicionar(ev.target.value)}><option value="">Escolha o tipo</option>{Object.entries(tipos).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
 {sel.length === 1 && <>
 <label>Conectar a<select value="" onChange={ev => {
                            const t = nodes.find(n => n.id === ev.target.value);
                            if (get('rules').allowed('connection.create', { source: alvo, target: t }))
                                get('modeling').connect(alvo, t);
                            else
                                erro('Conexão não permitida. Escolha outro destino.');
                        }}><option value="">Escolha o destino</option>{nodes.filter(n => n !== alvo && !n.waypoints).map(n => <option key={n.id} value={n.id}>{n.businessObject.name || n.id}</option>)}</select></label>
 {!alvo.waypoints && [['Esquerda', -20, 0], ['Direita', 20, 0], ['Subir', 0, -20], ['Descer', 0, 20]].map(([s, x, y]) => <button key={s} onClick={() => get('modeling').moveShape(alvo, { x, y })}>{s}</button>)}
 <button onClick={() => {
                        get('modeling').removeElements(sel); }}>Excluir</button></>}
 {sel.length >= 2 && <button onClick={() => get('alignElements').trigger(sel, 'middle')}>Alinhar pelo meio</button>}
 {sel.length >= 3 && <button onClick={() => get('distributeElements').trigger(sel, 'horizontal')}>Distribuir</button>}</>}
 </>}
 {aba === 'Propriedades' && (sel.length > 1 ? <p>{sel.length} elementos. Selecione apenas um.</p> : <>
 {!planoAtivo&&<Origens revisao={revisao} alvo={alvo} editar={editar}/>}
 <p className="tipo-alvo">{sel.length?nomeTipo(alvo):'Processo'}</p>
  <Painel rpc={rpc} w={original.workspace_id} acervo={rpc&&acervo} id={original.id} salvar={salvar} grupo={grupo} confirmar={confirmarEdicao.current} key={alvo.id} e={e} el={alvo} editar={editar} foco={foco}/>
 {!sel.length&&rpc&&grupo('Organização',null,<Organizacao base={acervo} p={original} leitor={leitor}/>)}
 {!sel.length&&rpc&&<Metas {...{grupo,revisao,rpc,editar}} p={original}/>}
 {alvo.businessObject.$instanceOf('bpmn:Activity')&&<Riscos key={'risco'+alvo.id} {...{e,grupo,editar}} confirmar={confirmarEdicao.current} el={alvo} normas={revisao.dados.normas}/>}
 {!planoAtivo&&<Origens grupo={grupo} revisao={revisao} alvo={alvo} editar={editar}/>}</>)}
 {aba === 'Conferir' && <>
 {planoAtivo&&painel}
 {!planoAtivo&&resultado&&<p role="status">{resultado}</p>}
 {revisao.ativo&&<Conferir trazer={!leitor&&!planoAtivo?trazer:null} processo={p} futuro={planoAtivo} revisao={revisao} editar={editar} selecionar={n=>{ir(n);abrir('Propriedades')}}/>}
 {!!problemas.length && <><h3>Erros e avisos · {problemas.length}</h3>{problemas.map(({ id, msg, aviso }, i) => <button key={i} className={aviso ? 'aviso' : 'erro'} onClick={() => ir(get('elementRegistry').get(id))}>{aviso ? 'Aviso' : 'Erro'} · {msg.includes('risco alto sem controle')?get('elementRegistry').get(id)?.businessObject.name||'Etapa sem nome':id} · {msg}</button>)}</>}
 {!total&&!proposta&&<p>{'Conferência concluída. Próximo passo: '+etapas[etapas.indexOf(atual)+1].nome+'.'}</p>}
 </>}
 </aside>}</div>
 {ajuda && <Modal origem={ajuda} titulo="Como usar o diagrama" fechar={fecharGuia}><div className="guia">
    {editar && <p><Circle size={19}/><span><strong>Conecte as etapas</strong>Junto ao elemento, escolha Tarefa, Decisão ou Fim para continuar a partir da etapa selecionada.</span></p>}
    <p><Mapa size={19}/><span><strong>Arquivos do processo</strong>Em Entrega, exporte o desenho em BPMN ou SVG e gere o Discovery com as perguntas em aberto.</span></p>
    <p><ListTree size={19}/><span><strong>Encontre uma etapa</strong>Abra Estrutura para percorrer os elementos com as setas do teclado.</span></p>
    <p><SlidersHorizontal size={19}/><span><strong>{editar?'Edite':'Consulte'} os detalhes</strong>Selecione um elemento e abra Propriedades para ver o nome, a descrição e outros campos.</span></p>
    <p><HelpCircle size={19}/><span><strong>Atalhos</strong>Pressione ? para ver esta ajuda. {editar && ((/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl') + ' com Z desfaz, C copia e V cola no desenho.')}</span></p>
    </div>
    {primeiro && <Button onClick={() => { fecharGuia(); adicionar('Task'); }}><Plus size={16}/>Criar primeira tarefa</Button>}
 </Modal>}
 </section>;
}
