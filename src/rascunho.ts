import {motor,propriedades,validar} from './bpmn.ts'
import {posicionar} from './layout.ts'

export async function converter({nome,resultado:{etapas,ligacoes}}){
    const m=motor(), criar=(tipo,attrs)=>m.create('bpmn:'+tipo,attrs)
    const inicio=criar('StartEvent',{id:'Inicio'}),fim=criar('EndEvent',{id:'Fim'})
    const nos=new Map<string,any>([['Inicio',inicio],['Fim',fim]])
    const raias=new Map<string,any>()
    for(const etapa of etapas){
        const {id,decisao,props}=etapa
        const no=criar(etapa.classe||(decisao?'ExclusiveGateway':'Task'),{id})
        Object.assign(no,propriedades(m,no,{nome:etapa.nome,descricao:'',...props}))
        nos.set(id,no)
        if(etapa.raia==='')continue
        const name=etapa.raia||props.responsavel||'A definir'
        if(!raias.has(name))raias.set(name,criar('Lane',{name,id:'Raia_'+(raias.size+1),flowNodeRef:[]}))
        raias.get(name).flowNodeRef.push(no)
    }
    const lanes=[...raias.values()]
    lanes[0]?.flowNodeRef.unshift(inicio)
    lanes[lanes.length-1]?.flowNodeRef.push(fim)
    const fluxo=[...nos.values()]
    const conectar=(de,para,condicao='',nome=condicao,padrao=false)=>{
        const sourceRef=nos.get(de),targetRef=nos.get(para)
        const f=criar('SequenceFlow',{id:'Fluxo_'+fluxo.length,sourceRef,targetRef})
        if(nome)f.name=nome
        if(padrao)sourceRef.default=f
        if(condicao){
            f.conditionExpression=criar('FormalExpression',{body:condicao})
        }
        sourceRef.get('outgoing').push(f)
        targetRef.get('incoming').push(f)
        fluxo.push(f)
    }
    conectar('Inicio',etapas[0].id)
    for(const l of ligacoes)conectar(l.de,l.para,l.condicao,l.nome,l.padrao)
    for(const e of etapas)if(!nos.get(e.id).get('outgoing').length)conectar(e.id,'Fim')
    const processo=criar('Process',{id:'Processo',name:nome,flowElements:fluxo,laneSets:lanes.length?[criar('LaneSet',{id:'Raias',lanes})]:[]})
    const pool=criar('Participant',{id:'Equipe',name:nome,processRef:processo})
    const def=criar('Definitions',{targetNamespace:'urn:processos',rootElements:!lanes.length?[processo]:[processo,criar('Collaboration',{id:'Colaboracao',participants:[pool]})]})
    if(validar(def).some(e=>!e.aviso))throw Error('Revise as ligações do rascunho.')
    await posicionar(m,def)
    return (await m.toXML(def,{format:true})).xml
}
