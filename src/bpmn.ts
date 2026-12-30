import { BpmnModdle } from 'bpmn-moddle';
export const campos = ['responsavel', 'sistema', 'entradas', 'saidas', 'tempo', 'riscos', 'nivel', 'controles'];
export const gp = { name: 'Gestao', prefix: 'gp', uri: 'urn:gestao-processos:bpmn:1.0', types: [{
            name: 'Dados', superClass: ['Element'], properties: campos.map(name => ({ name, type: 'String', isAttr: true }))
        }] };
export const motor = () => new BpmnModdle({ gp });
export const tempo = (s: string) => s === '' || /^(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(s);
export function propriedades(m, b, form) {
    const { descricao, nome, ...dados } = form;
    if (!tempo(dados.tempo ?? ''))
        throw Error('Informe os minutos, por exemplo 30.');
    if (dados.tempo)
        dados.tempo = 'PT' + dados.tempo.replace(',', '.') + 'M';
    const values = (b.extensionElements?.values ?? []).filter(x => x.$type !== 'gp:Dados');
    if (Object.keys(dados).length)
        values.push(m.create('gp:Dados', dados));
    return { name: nome, documentation: [m.create('bpmn:Documentation', { text: descricao }), ...(b.documentation ?? []).slice(1)],
        extensionElements: values.length ? m.create('bpmn:ExtensionElements', { values }) : undefined };
}
export const inicio = '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:c="http://www.omg.org/spec/DD/20100524/DC" targetNamespace="urn:processos"><process id="Processo"><startEvent id="Inicio"/></process><d:BPMNDiagram id="Mapa"><d:BPMNPlane id="Plano" bpmnElement="Processo"><d:BPMNShape id="Forma" bpmnElement="Inicio"><c:Bounds x="230" y="180" width="36" height="36"/></d:BPMNShape></d:BPMNPlane></d:BPMNDiagram></definitions>';
export function validar(def) {
    const erros: any[] = [];
    function regra(b, msg, aviso = false) { erros.push({ id: b.id, msg, aviso }); }
    for (const p of def.rootElements.filter(x => x.$type === 'bpmn:Process')) {
        const nodes = p.flowElements ?? [];
        for (const [tipo, nome] of [['StartEvent', 'início'], ['EndEvent', 'fim']])
            if (!nodes.some(n => n.$type === 'bpmn:' + tipo))
                regra(p, 'Adicione um evento de ' + nome);
        const links = nodes.filter(n => n.$type === 'bpmn:SequenceFlow');
        for (const n of nodes) {
            if (!n.$instanceOf('bpmn:FlowNode'))
                continue;
            const saidas = links.filter(l => l.sourceRef === n);
            if (!saidas.length && !links.some(l => l.targetRef === n))
                regra(n, 'Conecte o elemento ao fluxo');
            if (n.$instanceOf('bpmn:Activity') && !n.name?.trim())
                regra(n, 'Dê um nome à atividade', true);
            if (/(Exclusive|Inclusive|Complex)Gateway/.test(n.$type) && saidas.length > 1)
                for (const l of saidas)
                    if (n.default !== l && !l.conditionExpression?.body)
                        regra(l, 'Informe a condição da saída', true);
        }
    }
    return erros;
}
