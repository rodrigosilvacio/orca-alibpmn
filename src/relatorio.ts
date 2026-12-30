// O parser BPMN já leu o XML. Este inventário compara também atributos e
// elementos desconhecidos que não entraram no modelo do editor.
function inventario(xml: string) {
    const itens = new Map<string, number>();
    const incluir = (k: string) => itens.set(k, (itens.get(k) || 0) + 1);
    const stack: string[] = [];
    const tags = xml.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?[\w.:-]+(?:[^<>"']|"[^"]*"|'[^']*')*>/g);
    for (const [tag] of tags) {
        if (tag.startsWith('<!'))
            continue;
        if (tag.startsWith('</')) {
            stack.pop();
            continue;
        }
        const nome = tag.match(/^<([\w.:-]+)/)![1].split(':').pop();
        const attrs = Array.from(tag.matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g), a => [a[1], a[2] ?? a[3]]);
        const id = attrs.find(a => a[0] === 'id')?.[1] || stack.at(-1) || 'documento';
        const chave = id + ' · ' + nome;
        incluir(chave);
        for (const [attr, v] of attrs) {
            if (attr === 'id' || attr.startsWith('xmlns'))
                continue;
            incluir(chave + ' · ' + attr.split(':').pop() + '=' + v);
        }
        if (!tag.endsWith('/>'))
            stack.push(id);
    }
    return itens;
}
export function diferencas(antes: string, depois: string, elementos = {}) {
    const finais = inventario(depois), avisos: string[] = [];
    for (const [k, n] of inventario(antes)) {
        const perda = n - (finais.get(k) ?? 0);
        if (perda > 0) {
            const [id,tag,atributo] = k.split(' · ');
            const {nome,tipo}=descrever(elementos[id]);
            const campo=atributo ? 'atributo '+atributo.split('=')[0] : 'campo '+tag;
            avisos.push(perda+' × '+tipo+' · '+nome+' — '+campo+' convertido ou não regravado pelo editor.');
        }
    }
    return avisos;
}

const tipos: Record<string,string> = {
    Process:'Processo', Collaboration:'Colaboração', Participant:'Pool', Lane:'Raia',
    Task:'Tarefa', UserTask:'Tarefa de usuário', ServiceTask:'Tarefa de serviço',
    ManualTask:'Tarefa manual', ScriptTask:'Tarefa de script', SendTask:'Tarefa de envio',
    ReceiveTask:'Tarefa de recebimento', BusinessRuleTask:'Tarefa de regra de negócio',
    StartEvent:'Evento de início', EndEvent:'Evento de fim', BoundaryEvent:'Evento de borda',
    IntermediateCatchEvent:'Evento intermediário de captura', IntermediateThrowEvent:'Evento intermediário de lançamento',
    SubProcess:'Subprocesso', CallActivity:'Chamada de atividade', SequenceFlow:'Fluxo de sequência',
    MessageFlow:'Fluxo de mensagem', TextAnnotation:'Anotação', Association:'Associação',
    Group:'Grupo', DataObject:'Objeto de dados', DataObjectReference:'Referência a objeto de dados',
    DataStoreReference:'Depósito de dados', ExclusiveGateway:'Decisão exclusiva',
    ParallelGateway:'Gateway paralelo', InclusiveGateway:'Gateway inclusivo', EventBasedGateway:'Gateway de eventos'
};
function descrever(el) {
    const tipo=tipos[el?.$type?.split(':')[1]] || 'Elemento BPMN';
    return {tipo,nome:el?.name?.trim() || el?.text?.trim() || 'Sem nome'};
}
export function resumir(elementos, gerados:string[]) {
    const automaticos=new Set(gerados);
    const grupos=new Map<string,{tipo:string,nome:string,quantidade:number,motivo:string}>();
    for(const el of Object.values<any>(elementos)){
        if(!el.$type.startsWith('bpmn:') || el.$type==='bpmn:LaneSet') continue;
        const {tipo,nome}=descrever(el);
        const motivo=automaticos.has(el.id)?'Posição gerada porque faltava no arquivo.':'Importado conforme o arquivo.';
        const chave=JSON.stringify([tipo,nome,motivo]);
        const linha=grupos.get(chave) || {tipo,nome,motivo,quantidade:0};
        linha.quantidade++;
        grupos.set(chave,linha);
    }
    return [...grupos.values()];
}
