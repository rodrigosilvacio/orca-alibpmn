import { BpmnModdle } from 'bpmn-moddle';
export const campos = ['responsavel', 'sistema', 'entradas', 'saidas', 'tempo', 'espera', 'riscos', 'nivel', 'controles'];
export const gp = { name: 'Gestao', prefix: 'gp', uri: 'urn:gestao-processos:bpmn:1.0', types: [{
            name: 'Dados', superClass: ['Element'], properties: [{name:'processoLigado',type:'String',isAttr:true},...campos.map(name => ({ name, type: 'String', isAttr: true })),{name:'lista',type:'Risco',isMany:true}]
        },{name:'Risco',superClass:['Element'],properties:['descricao','chance','impacto','controle','norma','nivel'].map(name=>({name,type:'String',isAttr:true}))
        }] };
const matriz=[['Baixo','Baixo','Médio'],['Baixo','Médio','Alto'],['Médio','Alto','Alto']]
export function lerRiscos(d:any={}){
    const itens:any[]=[]
    if(d.riscos||d.controles||d.nivel)itens.push({descricao:d.riscos,controle:d.controles,nivel:d.nivel})
    return itens.concat(d.lista||[]).map(({descricao='',controle='',norma='',chance='',impacto='',nivel=''})=>{
        const x=['Baixa','Média','Alta'].indexOf(chance),y=['Baixo','Médio','Alto'].indexOf(impacto)
        return {descricao,controle,norma,chance,impacto,nivel:matriz[x]?.[y]||nivel.charAt(0).toUpperCase()+nivel.slice(1)||'Sem avaliação'}
    })
}
export function substituirRiscos(m,b,itens){
    const values=[...(b.extensionElements?.values||[])]
    const indice=values.findIndex(v=>v.$type==='gp:Dados')
    const dados=m.create('gp:Dados',{...values[indice],riscos:undefined,nivel:undefined,controles:undefined,
        lista:itens.map(r=>m.create('gp:Risco',r))})
    if(indice<0)values.push(dados)
    else values[indice]=dados
    return m.create('bpmn:ExtensionElements',{values})
}
export const motor = () => new BpmnModdle({ gp });
export const tempo = (s: string) => s === '' || /^(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(s);
export function propriedades(m, b, form) {
    const { descricao, nome, ...dados } = form;
    if(dados.lista)dados.lista=dados.lista.map(r=>m.create('gp:Risco',r))
    if (!tempo(dados.tempo ?? ''))
        throw Error('Informe os minutos, por exemplo 30.');
    if (dados.tempo)
        dados.tempo = 'PT' + dados.tempo.replace(',', '.') + 'M';
    if (!tempo(dados.espera ?? ''))
        throw Error('Informe a espera em minutos, por exemplo 30.');
    if (dados.espera)
        dados.espera = 'PT' + dados.espera.replace(',', '.') + 'M';
    const values = (b.extensionElements?.values ?? []).filter(x => x.$type !== 'gp:Dados');
    if (Object.keys(dados).length)
        values.push(m.create('gp:Dados', {...b.extensionElements?.values?.find(x=>x.$type==='gp:Dados'),...dados}));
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
            for(const r of lerRiscos(n.extensionElements?.values?.find(v=>v.$type==='gp:Dados')))
                if(r.nivel==='Alto'&&!r.controle.trim())regra(n,(r.descricao||n.name||n.id)+': risco alto sem controle',true)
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
