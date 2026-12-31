import {lerDiscovery,tipo} from './lerDiscovery'
import {motor} from './bpmn'

function minutos(valor,horas){
    const m=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?)?$/.exec(valor||'')
    if(m&&m[0].length>2)return (+m[1]||0)*horas*60+(+m[2]||0)*60+(+m[3]||0)+(+m[4]||0)/60
}
export async function preencher(xml,tempos){
    const m=motor(),{rootElement,elementsById}=await m.fromXML(xml)
    for(const [id,valor] of Object.entries(tempos)){
        const b=elementsById[id]
        b.extensionElements??=m.create('bpmn:ExtensionElements')
        const lista=b.extensionElements.get('values')
        let dados=lista.find(x=>x.$type==='gp:Dados')
        if(!dados)lista.push(dados=m.create('gp:Dados'))
        dados.tempo='PT'+valor+'M'
    }
    return (await m.toXML(rootElement)).xml
}
export async function modelo(xml,horas){
    const m=await lerDiscovery(xml)
    const dados=new Map(m.atividades.map(a=>[a.elemento,a.dados]))
    function duracao(n){
        const proprio=minutos(dados.get(n)?.tempo,horas)
        if(proprio!=null)return proprio
        const filhos=n.flowElements?.filter(f=>dados.has(f))
        if(filhos?.length)return filhos.reduce((s,f)=>s+(duracao(f)||0),0)
    }
    const elementos=m.processos.flatMap(p=>p.flowElements||[]).filter(n=>tipo(n,'FlowNode'))
    const avisos=[],faltas=[],nos=[]
    const inicio=elementos.find(n=>tipo(n,'StartEvent'))
    if(!inicio)throw Error('Adicione um início e ligue as atividades até o fim.')
    const percorrer=new Set([inicio])
    for(const n of percorrer){
        const nome=n.name||n.id
        const saidas=m.fluxos.filter(f=>f.sourceRef===n).map(f=>{
            percorrer.add(f.targetRef)
            return {id:f.id,para:f.targetRef.id,nome:f.name||f.conditionExpression?.body||f.targetRef.name||f.id}
        })
        const d=dados.get(n)
        const funcao=d?.responsavel?.trim()||''
        const min=duracao(n)
        if(d&&min==null)faltas.push({id:n.id,nome})
        const timer=n.eventDefinitions?.find(t=>tipo(t,'TimerEventDefinition'))
        const espera=minutos(timer?.timeDuration?.body||d?.espera,horas)
        const paralelo=tipo(n,'ParallelGateway'),inclusiva=tipo(n,'InclusiveGateway')
        const fim=tipo(n,'EndEvent')
        if((timer&&espera==null)||(!timer&&!d&&!paralelo&&!inclusiva&&!tipo(n,'ExclusiveGateway')&&!fim&&n!==inicio))
            avisos.push(nome+' ignorado. O tempo desse elemento não entra na estimativa.')
        nos.push({id:n.id,nome,funcao,min,espera,saidas,fim,atividade:!!d,
            tipo:paralelo?'paralelo':inclusiva?'inclusiva':'exclusiva',
            junta:(paralelo||inclusiva)&&m.fluxos.filter(f=>f.targetRef===n).length>1})
    }
    if(!nos.some(n=>n.atividade))throw Error('Ligue pelo menos uma atividade entre o início e o fim.')
    if(elementos.length>nos.length)avisos.push('Elementos fora do caminho inicial foram ignorados e não somam tempo.')
    if(nos.some(n=>n.atividade&&!n.funcao))avisos.push('Sem responsável — sem limite de pessoas. Defina a função em Propriedades para incluir o custo.')
    return {nos,avisos,faltas}
}

export function validarSaidas(nos){
    const chegam=new Set(nos.filter(n=>n.fim).map(n=>n.id))
    let antes
    do{
        antes=chegam.size
        for(const n of nos)if(n.saidas.some(s=>s.chance!==0&&chegam.has(s.para)))chegam.add(n.id)
    }while(antes!==chegam.size)
    const ativos=new Set([nos[0].id])
    for(const id of ativos)for(const s of nos.find(n=>n.id===id).saidas)if(s.chance!==0)ativos.add(s.para)
    const presos=nos.filter(n=>ativos.has(n.id)&&!chegam.has(n.id))
    if(presos.length)throw Error('Sem caminho até o fim. Confira as saídas de '+(presos.find(n=>n.saidas.length>1)||presos.at(-1)).nome+'.')
}
