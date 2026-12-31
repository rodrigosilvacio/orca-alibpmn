import { motor, validar } from './bpmn.ts';

// Os objetos do moddle preservam as referências de origem, inclusive entre processos.
type No = any
type Local = { pool?: No, raias: No[], pais: No[], fora: boolean }
type Uso = { elemento: No, origem: string, valor: string, dado?: No }
type Regra = { elemento: No, tipo: string, texto?: string, de?: No, para?: No }
export const tipo = (n: No, classe: string) => !!n?.$instanceOf?.('bpmn:' + classe)
const lista = (itens: No[] = []) => itens
const distintos = (itens: No[]) => [...new Set(itens)]
// A leitura e a escrita precisam concordar sobre campos compostos só de
// controles invisíveis. A marcação Markdown é tratada apenas na escrita.
export const textoPlano = (s?: string) => (s || '').replace(/[\r\n\t\u0085\u2028\u2029]+/g,' ')
    .replace(/[\p{Cc}\p{Bidi_Control}\u200B\uFEFF]/gu,'').trim()
function agrupar(usos: Uso[]) {
    const grupos = new Map<string,Uso[]>()
    for (const uso of usos) {
        const chave = uso.valor.trim()
        if (!grupos.has(chave)) grupos.set(chave, [])
        grupos.get(chave)!.push(uso)
    }
    return grupos
}

export async function lerDiscovery(xml: string) {
    const { rootElement: def, warnings } = await motor().fromXML(xml)
    if (warnings.length) throw Error('Não foi possível ler o BPMN por inteiro.')
    const raizes = lista(def.rootElements)
    const processos = raizes.filter(n => tipo(n,'Process'))
    const colaboracoes = raizes.filter(n => tipo(n,'Collaboration'))
    const pools = colaboracoes.flatMap(c => lista(c.participants))
    const mensagens = colaboracoes.flatMap(c => lista(c.messageFlows))
    const raias: No[] = [], todos: No[] = [], fluxos: No[] = [], artefatos: No[] = []
    const locais = new Map<No, Local>(), saidas = new Map<No, No[]>()
    const faixas = new Map<No,No[]>()
    function mapearRaias(grupo: No, anteriores: No[]) {
        for (const raia of lista(grupo.lanes)) {
            raias.push(raia)
            const caminho = [...anteriores,raia]
            for (const n of lista(raia.flowNodeRef)) faixas.set(n, caminho)
            if (raia.childLaneSet) mapearRaias(raia.childLaneSet,caminho)
        }
    }
    function mapear(escopo: No, pool: No, pais: No[]) {
        artefatos.push(...lista(escopo.artifacts))
        for (const grupo of lista(escopo.laneSets)) mapearRaias(grupo,[])
        for (const n of lista(escopo.flowElements)) {
            todos.push(n)
            locais.set(n,{pool,pais,raias:distintos([...pais,n].flatMap(x=>faixas.get(x) || [])),fora:true})
            if (tipo(n,'SequenceFlow')) {
                fluxos.push(n)
                if (!saidas.has(n.sourceRef)) saidas.set(n.sourceRef,[])
                saidas.get(n.sourceRef)!.push(n)
            }
            if (tipo(n,'SubProcess')) mapear(n,pool,[...pais,n])
        }
    }
    for (const c of colaboracoes) artefatos.push(...lista(c.artifacts))
    for (const p of processos) mapear(p,pools.find(pool=>pool.processRef===p),[])
    const inicios = (p:No) => lista(p.flowElements).filter(n=>tipo(n,'StartEvent'))
    const pilha = processos.flatMap(inicios).reverse(), ordem: No[] = []
    while (pilha.length) {
        const n = pilha.pop(), local = locais.get(n)
        if (!local?.fora) continue
        local.fora = false
        ordem.push(n)
        for (const f of [...(saidas.get(n) || [])].reverse()) pilha.push(f.targetRef)
        if (tipo(n,'SubProcess')) pilha.push(...inicios(n).reverse())
    }
    ordem.push(...todos.filter(n=>tipo(n,'FlowNode') && locais.get(n)?.fora))
    const usados = new Set<No>()
    function associacoes(n: No, entrada: boolean): Uso[] {
        const links = lista(entrada ? n.dataInputAssociations : n.dataOutputAssociations)
        const refs = links.flatMap(a => entrada ? lista(a.sourceRef) : [a.targetRef])
        return distintos(refs).filter(d=>tipo(d,'DataObjectReference') || tipo(d,'DataObject') || tipo(d,'DataStoreReference')).map(d=>{
            const base = d.dataObjectRef || d.dataStoreRef
            usados.add(d)
            if (base) usados.add(base)
            return {elemento:n,origem:tipo(d,'DataStoreReference')?'Depósito de dados':'Objeto de dados',
                valor:textoPlano(d.name) || textoPlano(base?.name) || d.id,dado:d}
        })
    }
    const atividades = ordem.filter(n=>tipo(n,'Activity')).map(n=>{
        const dados = lista(n.extensionElements?.values).find(x=>x.$type==='gp:Dados') || {}
        function propriedade(campo:string):Uso[] {
            const valor=textoPlano(dados[campo])
            return valor ? [{elemento:n,origem:'Propriedade',valor}] : []
        }
        return {elemento:n, ...locais.get(n)!, dados,
            sistemas:propriedade('sistema'),
            entradas:[...propriedade('entradas'),...associacoes(n,true)],
            saidas:[...propriedade('saidas'),...associacoes(n,false)]}
    })
    const decisoes = ordem.filter(n=>tipo(n,'Gateway') && n.gatewayDirection!=='Converging' &&
        ((saidas.get(n)?.length || 0)>1 || n.gatewayDirection==='Diverging'))
        .map(n=>({elemento:n,paralela:tipo(n,'ParallelGateway'),saidas:saidas.get(n) || []}))
    const regras: Regra[] = []
    for (const n of ordem) {
        if (tipo(n,'BusinessRuleTask')) regras.push({elemento:n,tipo:'Tarefa de regra',texto:n.name})
        for (const ev of [...lista(n.eventDefinitions),...lista(n.eventDefinitionRef)]) {
            if (tipo(ev,'TimerEventDefinition')) regras.push({elemento:n,tipo:'Evento de tempo',
                texto:(ev.timeDuration || ev.timeCycle || ev.timeDate)?.body})
            if (tipo(ev,'ConditionalEventDefinition')) regras.push({elemento:n,tipo:'Evento de condição',texto:ev.condition?.body})
        }
        for (const f of saidas.get(n) || []) {
            const origem = {elemento:f,de:n,para:f.targetRef}
            if (textoPlano(f.conditionExpression?.body)) regras.push({...origem,tipo:'Condição formal',texto:f.conditionExpression.body})
            else if (textoPlano(f.name)) regras.push({...origem,tipo:'Nome da saída',texto:f.name})
            if (n.default===f) regras.push({...origem,tipo:'Saída padrão'})
        }
    }
    const notas = artefatos.filter(n=>tipo(n,'TextAnnotation')).map(n=>({
        elemento:n,ligacoes:artefatos.filter(a=>tipo(a,'Association') && (a.sourceRef===n || a.targetRef===n))
            .map(a=>a.sourceRef===n?a.targetRef:a.sourceRef).filter(Boolean)
    }))
    const outros = [
        ...artefatos.filter(n=>!tipo(n,'TextAnnotation') && !(tipo(n,'Association') &&
            (tipo(n.sourceRef,'TextAnnotation') || tipo(n.targetRef,'TextAnnotation')))),
        ...todos.filter(n=>!tipo(n,'Activity') && !tipo(n,'SequenceFlow') && !usados.has(n) &&
            !((tipo(n,'StartEvent') || tipo(n,'EndEvent')) && !n.eventDefinitions?.length && !n.eventDefinitionRef?.length) &&
            !(tipo(n,'Gateway') && (n.gatewayDirection==='Converging' || fluxos.filter(f=>f.targetRef===n).length>1 && (saidas.get(n)?.length||0)<=1)) &&
            !decisoes.some(d=>d.elemento===n) && !regras.some(r=>r.elemento===n)),
        ...raizes.filter(n=>!tipo(n,'Process') && !tipo(n,'Collaboration') && !usados.has(n))
    ]
    const extensoes = new Map<No,number>()
    function contar(n:No, origem:No) {
        const alvo = n.id ? n : origem
        const valores = lista(n.extensionElements?.values).filter(v=>v.$type!=='gp:Dados')
        const atributos = Object.keys(n.$attrs || {}).filter(k=>
            k.includes(':') && !/^(xmlns|xml|xsi|bpmn|bpmndi|dc|di):/.test(k))
        const quantidade = valores.length + atributos.length
        if (quantidade) extensoes.set(alvo,(extensoes.get(alvo) || 0)+quantidade)
        for (const prop of n.$descriptor.properties) {
            if (prop.isReference || prop.isAttr || prop.name==='extensionElements') continue
            for (const filho of [n[prop.name]].flat()) if (filho?.$descriptor) contar(filho,alvo)
        }
    }
    contar(def,def)
    return {portas:ordem.filter(n=>tipo(n,'Gateway')).map(elemento=>({elemento,...locais.get(elemento)!})),processos,colaboracoes,pools,mensagens,raias,atividades,decisoes,regras,notas,outros,extensoes,fluxos,
        sistemas:agrupar(atividades.flatMap(a=>a.sistemas)),
        entradas:agrupar(atividades.flatMap(a=>a.entradas)),saidas:agrupar(atividades.flatMap(a=>a.saidas)),
        problemas:validar(def).filter(p=>!p.aviso)}
}
export type ModeloDiscovery = Awaited<ReturnType<typeof lerDiscovery>>
