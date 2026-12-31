import {createRoot} from 'react-dom/client'
import { filtros } from './filtros';
import { Component, useEffect, useRef, useState } from 'react';
import { LayoutDashboard, ListChecks, PanelLeft, Workflow, Users, CircleUserRound, LogOut, ChevronDown, Ellipsis, Download, X } from 'lucide-react';
import { Dialog, DropdownMenu as Menu } from 'radix-ui';
export const produto = document.title;
export function Marca() {
    return <svg aria-hidden="true" className="marca" viewBox="0 0 40 40" fill="none" strokeWidth="3.5" stroke="currentColor">
        <path d="M7 10h10a6 6 0 0 1 6 6v8a6 6 0 0 0 6 6h4M7 30h2a6 6 0 0 0 6-6v-8a6 6 0 0 1 6-6h12"/>
        <circle cx="7" cy="10" r="5" fill="currentColor"/><rect x="28" y="25" width="10" height="10" rx="3" fill="currentColor"/>
        <path className="ramo" d="M7 30h2a6 6 0 0 0 6-6v-8a6 6 0 0 1 6-6h12"/><circle className="ramo" cx="7" cy="30" r="5"/><circle className="ramo" cx="33" cy="10" r="5"/>
    </svg>;
}

export function DesenhoFluxo() {
    return <svg className="desenho-fluxo" aria-hidden="true" viewBox="0 0 544 234" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M-4 120h85m80 0h61m72 0h22q16 0 16-16V60q0-16 16-16h27m0 152h-27q-16 0-16-16v-44q0-16-16-16M455 44h22q16 0 16 16v44q0 16 16 16h39M455 196h22q16 0 16-16v-44q0-16 16-16"/>
        <path d="m71 115 8 5-8 5m139-10 8 5-8 5m153-86 8 5-8 5m0 142 8 5-8 5"/>
        <circle cx="25" cy="120" r="16" className="solido"/>
        <g className="tarefa"><rect x="81" y="92" width="80" height="56" rx="11"/><rect x="375" y="16" width="80" height="56" rx="11"/><rect x="375" y="168" width="80" height="56" rx="11"/></g>
        <g strokeWidth="4"><path d="M102 115h38m-38 11h24M396 39h38m-38 11h24M396 191h38m-38 11h24"/></g>
        <path className="decisao" d="m258 84 36 36-36 36-36-36z"/><path d="m250 112 16 16m0-16-16 16"/>
        <circle cx="524" cy="120" r="16" strokeWidth="5" className="fim"/>
    </svg>;
}
export function Button({ v = 'default', size = 'default', ...props }) {
    return <button type="button" className={'btn ' + v + ' ' + size + '-size'} {...props}/>;
}
export function Carregando(){
    const [visivel,mostrar]=useState(false)
    useEffect(()=>{
        const espera=setTimeout(()=>mostrar(true),300)
        return ()=>clearTimeout(espera)
    },[])
    return visivel?<div role="status" aria-label="Carregando" className="espera"/>:null
}
export function Badge({ v = 'default', children }) { return <span className={'badge ' + v}>{children}</span>; }
export function Card({ titulo, descricao, children, rodape }) { return <section className="card"><header><h2>{titulo}</h2>{descricao && <p>{descricao}</p>}</header>{children && <div>{children}</div>}{rodape && <footer>{rodape}</footer>}</section>; }
export function Modal({ titulo, children, fechar, origem, mostrarFechar=true }) { return <Dialog.Root open onOpenChange={fechar}><Dialog.Portal><Dialog.Overlay className="sombra"/><Dialog.Content onCloseAutoFocus={evento=>{
    if (origem?.isConnected) {
        evento.preventDefault();
        origem.focus();
    }
}} aria-describedby={undefined} className="modal" onOpenAutoFocus={ev=>{
    const alvo=ev.currentTarget.querySelector(mostrarFechar?'input:not([disabled]),textarea,select':'button.outline')
    if(alvo){ev.preventDefault();alvo.focus({preventScroll:true})}
}}><header><Dialog.Title>{titulo}</Dialog.Title>{mostrarFechar&&<Dialog.Close aria-label="Fechar"><X size={18}/></Dialog.Close>}</header>{children}</Dialog.Content></Dialog.Portal></Dialog.Root>; }
export function Opcoes({ titulo, itens }) {
    const origem = useRef(null);
    const exportar = titulo === 'Exportar';
    return <Menu.Root modal={false}><Menu.Trigger ref={origem} aria-label={titulo} className={exportar?'exportar outline':''}>
        {titulo==='Ações'?<Ellipsis size={20} aria-hidden="true"/>:exportar?<><Download size={16}/><span>{titulo}</span><ChevronDown size={14}/></>:titulo}
    </Menu.Trigger><Menu.Portal><Menu.Content sideOffset={5} align="end" className="menu">{Object.entries(itens).map(([s, f]) => <Menu.Item key={s} onSelect={()=>f(origem.current)}>{s}</Menu.Item>)}</Menu.Content></Menu.Portal></Menu.Root>; }
export function Sidebar({ editor, admin, sair, encerrar }) {
    useEffect(()=>{
        const janela=window.visualViewport
        const teclado=()=>document.documentElement.classList.toggle('digitando',janela.height<innerHeight-120&&!!document.activeElement?.matches('input,textarea,[contenteditable]'))
        janela?.addEventListener('resize',teclado)
        return ()=>{janela?.removeEventListener('resize',teclado);document.documentElement.classList.remove('digitando')}
    },[])
    const conta = useRef(null)
    const [aberto, set] = useState(!editor && innerWidth >= 1024);
    useEffect(() => {
        const compacto = matchMedia('(max-width:1023px)');
        const adaptar = () => set(!compacto.matches && !editor);
        compacto.addEventListener('change', adaptar);
        return () => compacto.removeEventListener('change', adaptar);
    }, [editor]);
    const item = (texto, Icon, fn, ativo = false) => <button aria-label={texto} aria-current={ativo ? 'page' : undefined} onClick={fn}><Icon size={16}/><span>{texto}</span></button>;
    return <nav aria-label="Principal" className={aberto ? 'aberto' : ''}>
 <div className="identidade"><Marca/><span>{produto}</span></div>
 {item('Processos', Workflow, () => location.assign(editor && filtros().size ? '/?' + filtros() : '/'), !['/pessoas','/melhorias','/visao-geral'].includes(location.pathname))}
 {item('Melhorias', ListChecks, () => location.assign('/melhorias'), location.pathname === '/melhorias')}
 {sair && item('Visão geral', LayoutDashboard, () => location.assign('/visao-geral'), location.pathname === '/visao-geral')}
 {admin && item('Participantes', Users, () => location.assign('/pessoas'), location.pathname === '/pessoas')}
 <div className="saida">
 {item(aberto ? 'Recolher' : 'Expandir', PanelLeft, () => set(!aberto))}
 {sair && <Menu.Root modal={false}>
    <Menu.Trigger ref={conta} aria-label="Conta"><CircleUserRound size={16}/><span>Conta</span></Menu.Trigger>
    <Menu.Portal><Menu.Content className="menu" side="top" align="start" collisionPadding={8}>
        <Menu.Item onSelect={()=>sair(conta.current)}><LogOut size={16}/>Sair</Menu.Item>
        {encerrar && <Menu.Item onSelect={()=>encerrar(conta.current)}>Encerrar meu acesso</Menu.Item>}
    </Menu.Content></Menu.Portal>
 </Menu.Root>}</div></nav>;
}
export class Limite extends Component {
    state = { erro: false };
    static getDerivedStateFromError() { return { erro: true }; }
    render() { return this.state.erro ? <main role="alert">Não foi possível abrir a página. <a href="/">Voltar aos processos</a></main> : this.props.children; }
}

// Também atende chamadas assíncronas da fila de salvamento e da conta.
export function dialogo(titulo, mensagem, acao, inicial, limite=150, alternativa='Cancelar', origem=document.activeElement) {
    return new Promise(resolve=>{
        const host=document.createElement('div')
        document.body.append(host)
        const root=createRoot(host)
        function terminar(valor){
            root.unmount()
            host.remove()
            resolve(valor)
        }
        root.render(<Modal mostrarFechar={inicial!==undefined||!acao} titulo={titulo} origem={origem} fechar={()=>terminar(null)}>
            <p>{mensagem}</p>
            <form onSubmit={ev=>{
                ev.preventDefault()
                const campo=ev.currentTarget.elements.texto
                if(campo&&(!campo.value.trim()||campo.value.length>limite)){
                    campo.setAttribute('aria-invalid','true')
                    ev.currentTarget.querySelector('[role=alert]').textContent='Informe de 1 a '+limite+' caracteres.'
                    campo.focus()
                    return
                }
                terminar(campo?campo.value.trim():true)
            }}>
                {inicial!==undefined&&<label>Texto (até {limite} caracteres)<textarea name="texto" defaultValue={inicial}/></label>}
                <p role="alert"/>
                <footer>{acao&&<Button v="outline" onClick={()=>terminar(false)}>{alternativa}</Button>}
                <Button type="submit" v={acao&&inicial===undefined?'destructive':'default'}>{acao||'Entendi'}</Button></footer>
            </form>
        </Modal>)
    })
}
