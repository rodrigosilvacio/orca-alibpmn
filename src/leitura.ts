import { diferencas, resumir } from './relatorio.ts';
import { motor } from './bpmn.ts';
import { posicionar } from './layout.ts';
export const limite = 5 * 1024 * 1024;
export function tamanho(n: number) {
    if (!n)
        throw Error('Não há processo no arquivo. Escolha outro.');
    if (n > limite)
        throw Error(n + ' bytes excedem 5 MB. Reduza o arquivo.');
}
export async function ler(xml: string) {
    tamanho(new TextEncoder().encode(xml).length);
    if (/<!\s*(DOCTYPE|ENTITY)/i.test(xml))
        throw Error('Por segurança, remova declarações de entidades e DOCTYPE.');
    if (/(?:url\s*\(|javascript:)/i.test(xml))
        throw Error('Remova referências ativas por segurança.');
    const m = motor();
    let parsed;
    try {
        parsed = await m.fromXML(xml, { lax: true });
    }
    catch (e) {
        const linha = String(e).match(/line:\s*(\d+)/);
        if (/unparsable content|unexpected|unclosed|mismatch/i.test(String(e)))
            throw Error('XML danificado' + (linha ? ' na linha ' + linha[1] : '') + '. Exporte novamente.');
        throw Error('Formato não aceito. Exporte em BPMN 2.0 na origem.');
    }
    const { rootElement: def, elementsById, warnings } = parsed;
    const processos = def.rootElements?.filter(n => n.$type === 'bpmn:Process');
    if (!processos?.length)
        throw Error('Não há processo no arquivo. Escolha outro BPMN 2.0.');
    const gerados = await posicionar(m, def);
    const saida = (await m.toXML(def, { format: true })).xml;
    const avisos = warnings.map(w => '1 × Conteúdo XML · Sem nome — formato não reconhecido pelo editor.' + (w.message.match(/line: *([0-9]+)/)?.[1] ? ' Linha '+w.message.match(/line: *([0-9]+)/)[1]+'.' : ''));
    avisos.push(...diferencas(xml, saida, elementsById));
    const itens = resumir(elementsById,gerados);
    return { itens, xml: saida, nome: processos[0].name, gerados, avisos, total: itens.reduce((n,i)=>n+i.quantidade,0) };
}
