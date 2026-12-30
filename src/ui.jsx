import { Component, useRef, useState } from 'react';
import { PanelLeft, Workflow, Users, LogOut } from 'lucide-react';
import { Dialog, DropdownMenu as Menu } from 'radix-ui';
export const produto = document.title;
export function Button({ v = 'default', size = 'default', ...props }) {
    return <button type="button" className={'btn ' + v + ' ' + size + '-size'} {...props}/>;
}
export function Badge({ v = 'default', children }) { return <span className={'badge ' + v}>{children}</span>; }
export function Card({ titulo, descricao, children, rodape }) { return <section className="card"><header><h2>{titulo}</h2><p>{descricao}</p></header><div>{children}</div>{rodape && <footer>{rodape}</footer>}</section>; }
export function Modal({ titulo, children, fechar, origem }) { return <Dialog.Root open onOpenChange={fechar}><Dialog.Portal><Dialog.Overlay className="sombra"/><Dialog.Content onCloseAutoFocus={evento=>{
    if (origem?.isConnected) {
        evento.preventDefault();
        origem.focus();
    }
}} aria-describedby={undefined} className="modal"><Dialog.Title>{titulo}</Dialog.Title>{children}<Dialog.Close>Fechar</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>; }
export function Opcoes({ titulo, itens }) {
    const origem = useRef(null);
    return <Menu.Root modal={false}><Menu.Trigger ref={origem}>{titulo}</Menu.Trigger><Menu.Portal><Menu.Content className="menu">{Object.entries(itens).map(([s, f]) => <Menu.Item key={s} onSelect={()=>f(origem.current)}>{s}</Menu.Item>)}</Menu.Content></Menu.Portal></Menu.Root>; }
export function Sidebar({ editor, admin, sair }) {
    const [aberto, set] = useState(!editor && innerWidth >= 1024);
    const item = (texto, Icon, fn, ativo = false) => <button aria-label={texto} aria-current={ativo ? 'page' : undefined} onClick={fn}><Icon size={16}/><span>{texto}</span></button>;
    return <nav className={aberto ? 'aberto' : ''}>{item(aberto ? 'Recolher' : 'Expandir', PanelLeft, () => set(!aberto))}
 {item('Processos', Workflow, () => location.assign('/'), location.pathname != '/pessoas')}
 {admin && item('Participantes', Users, () => location.assign('/pessoas'), location.pathname === '/pessoas')}
 {sair && item('Sair', LogOut, sair)}</nav>;
}
export class Limite extends Component {
    state = { erro: false };
    static getDerivedStateFromError() { return { erro: true }; }
    render() { return this.state.erro ? <main role="alert">Não foi possível abrir a página. <a href="/">Voltar aos processos</a></main> : this.props.children; }
}
