import {dialogo} from './ui.jsx'
import { openDB } from 'idb';
type Copia = {
    xml: string;
    rev: number;
    data: number;
    id: string;
};
const banco = () => openDB('ali-processos', 1, { upgrade(db) { db.createObjectStore('pendencias'); } });
export async function recuperar(chave: string) { return (await banco()).get('pendencias', chave); }
export async function limpar(prefixo: string) {
    const db = await banco();
    const t = db.transaction('pendencias', 'readwrite');
    for (const k of await t.store.getAllKeys())
        if (String(k).startsWith(prefixo))
            await t.store.delete(k);
    await t.done;
}
// A confirmação de uma aba nunca deve apagar uma edição mais recente de outra.
export async function confirmar(chave: string, c: Copia) {
    const db = await banco();
    const t = db.transaction('pendencias', 'readwrite');
    if ((await t.store.get(chave))?.id === c.id)
        await t.store.delete(chave);
    await t.done;
}
export class Fila {
    atual?: Copia;
    ocupada = false;
    inicio?: number;
    falhas = 0;
    timer?: number;
    parada = false;
    bloqueio = '';
    protegida = false;
    escrita = Promise.resolve();
    constructor(public chave: string, public rev: number, public enviar: (c: Copia) => Promise<number>, public avisar: (s: string) => void) { }
    async editar(xml: string) {
        const c = this.atual = { xml, rev: this.rev, data: Date.now(), id: crypto.randomUUID() };
        this.inicio ??= c.data;
        this.protegida = false;
        this.avisar(this.bloqueio || 'Alterações pendentes');
        this.escrita = this.escrita.then(async () => {
            if (this.parada)
                return;
            try {
                await (await banco()).put('pendencias', c, this.chave);
                if (this.atual === c)
                    this.protegida = true;
            }
            catch {
                if (!this.parada)
                    this.avisar('Sem proteção local. Mantenha a página aberta até salvar.');
            }
        });
        await this.escrita;
        if (this.atual !== c || this.parada || this.bloqueio)
            return;
        if (!navigator.onLine) {
            this.offline();
            return;
        }
        this.agendar(Math.min(2000, this.inicio + 15000 - Date.now()));
    }
    offline = () => { if (this.atual && !this.bloqueio)
        this.avisar(this.protegida ? 'Sem conexão. Suas alterações estão guardadas neste dispositivo' : 'Sem conexão e sem proteção local. Reconecte-se antes de fechar a página.'); };
    agendar(ms: number) { clearTimeout(this.timer); this.timer = window.setTimeout(this.gravar, ms); }
    private envio?: Promise<void>;
    gravar = () => this.envio ??= this.enviarAtual().finally(() => { this.envio = undefined; });
    private async enviarAtual() {
        await this.escrita;
        const c = this.atual;
        if (!c || this.ocupada || this.parada || this.bloqueio)
            return;
        if (!navigator.onLine)
            return this.offline();
        this.ocupada = true;
        this.inicio = undefined;
        this.avisar('Salvando…');
        try {
            this.rev = await this.enviar({ ...c, rev: this.rev });
            this.falhas = 0;
            if (this.parada)
                return;
            if (c === this.atual) {
                this.atual = undefined;
                this.avisar('Salvo às ' + new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}));
                try {
                    await confirmar(this.chave, c);
                }
                catch {
                    if (this.protegida)
                        this.avisar('Servidor confirmou. Não foi possível limpar a cópia local.');
                }
            }
            else {
                this.atual!.rev = this.rev;
                this.agendar(0);
            }
        }
        catch (e) {
            const msg = String(e);
            if (e instanceof Error && e.message.startsWith('Sessão vencida.'))
                this.avisar(this.bloqueio = e.message);
            else if (/conflito|acesso|encontrado/.test(msg))
                this.avisar(this.bloqueio = msg.replace(/^Error: /, '') + '. Mantenha a página aberta para preservar a edição.');
            else if (!navigator.onLine)
                this.offline();
            else if (++this.falhas < 3) {
                this.avisar('Falha temporária. Tentando novamente…');
                this.agendar(2000);
            }
            else
                this.avisar('Não foi salvo. Tente novamente após verificar a conexão.');
        }
        finally {
            this.ocupada = false;
        }
    };
    async resolver(c: Copia) {
        await this.escrita;
        if (this.atual !== c) return false;
        await confirmar(this.chave, c);
        if (this.atual !== c) return false;
        this.atual = undefined;
        this.fechar();
        return true;
    }
    suspender = () => { this.fechar(); };
    retomar = () => { if(this.parada) { this.parada=false; void this.gravar(); } };
    fechar() { this.parada = true; clearTimeout(this.timer); }
}
export async function sairComAviso(uid: string, encerrar: () => Promise<void> | void, origem?: HTMLElement) {
    if (!await dialogo('Sair da conta?', 'Sair apagará as edições locais não enviadas.', 'Sair',undefined,150,'Cancelar',origem))
        return;
    try {
        await limpar(uid + ':');
    }
    catch {
        await dialogo('Cópias locais preservadas','Não foi possível limpar as cópias locais. Limpe os dados deste site neste dispositivo.');
    }
    await encerrar();
}
