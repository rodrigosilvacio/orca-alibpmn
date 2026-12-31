import {motor,propriedades,validar} from './bpmn'
import {lerDiscovery} from './lerDiscovery'
import {posicionar} from './layout'
import {etapasDoModelo} from './mudancas'

export async function conflitos(xml,itens){
 const mapa=etapasDoModelo(await lerDiscovery(xml))
 return itens.map(c=>{
    const n=mapa.get(c.id)
    if(!n)return true
    if(!c.base)return (c.campo==='nome'?n.nome:n.props[c.campo])!==c.antes
    const normalizar=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)
    return c.base.some(b=>normalizar(mapa.get(b.id))!==normalizar(b))
 })
}
export async function aplicar(xml,itens){
 if(!itens.length||(await conflitos(xml,itens)).some(Boolean))throw Error()
 const m=motor(),{rootElement:def}=await m.fromXML(xml)
 const removidos=new Set()
 const criar=(t,a)=>m.create('bpmn:'+t,a)
 for(const c of itens){
    const p=def.rootElements.find(p=>p.flowElements?.some(n=>n.id===c.id))
    const obter=id=>p.flowElements.find(n=>n.id===id)
    const n=obter(c.id)
    if(!c.base){
        if(c.campo==='nome')n.name=c.depois
        else if(c.campo==='descricao')n.documentation=[criar('Documentation',{text:c.depois})]
        else {
            const atual=n.extensionElements?.values?.find(x=>x.$type==='gp:Dados')
            if(atual)atual.set(c.campo,c.campo==='tempo'?'PT'+c.depois.replace(',','.')+'M':c.depois)
            else n.extensionElements=propriedades(m,n,{[c.campo]:c.depois}).extensionElements
        }
        continue
    }
    const lanes=p.laneSets?.flatMap(s=>s.lanes)||[]
    const lane=lanes.find(l=>l.flowNodeRef?.includes(n))
    for(const a of c.novas){
        const novo=criar(a.decisao?'ExclusiveGateway':'Task',{id:a.id})
        Object.assign(novo,propriedades(m,novo,{nome:a.nome,descricao:'',...a.props}))
        p.flowElements.push(novo)
        lane?.get('flowNodeRef').push(novo)
    }
    for(const l of c.fora){
        const f=p.flowElements.find(x=>x.sourceRef?.id===l.de&&x.targetRef?.id===l.para&&(x.conditionExpression?.body||x.name||'')===(l.condicao||l.nome||''))
        if(!f)throw Error()
        if(f.sourceRef.default===f)delete f.sourceRef.default
        f.sourceRef.outgoing=f.sourceRef.get('outgoing').filter(x=>x!==f)
        f.targetRef.incoming=f.targetRef.get('incoming').filter(x=>x!==f)
        removidos.add(f)
    }
    for(const id of c.remover)removidos.add(obter(id))
    for(const l of lanes)l.flowNodeRef=l.get('flowNodeRef').filter(x=>!removidos.has(x))
    p.flowElements=p.flowElements.filter(x=>!removidos.has(x))
    for(const l of c.dentro){
        const sourceRef=obter(l.de),targetRef=obter(l.para)
        const f=criar('SequenceFlow',{id:'Fluxo_'+crypto.randomUUID().replaceAll('-',''),sourceRef,targetRef})
        if(l.condicao){f.name=l.condicao;f.conditionExpression=criar('FormalExpression',{body:l.condicao})}
        sourceRef.get('outgoing').push(f)
        targetRef.get('incoming').push(f)
        p.flowElements.push(f)
    }
 }
 for(const {plane} of def.diagrams||[])plane.planeElement=plane.planeElement.filter(x=>!removidos.has(x.bpmnElement))
 for(const p of def.rootElements.filter(p=>p.$type==='bpmn:Process')){
    const nos=p.flowElements||[]
    const fluxos=nos.filter(n=>n.$type==='bpmn:SequenceFlow')
    for(const [tipo,de,para] of [['StartEvent','sourceRef','targetRef'],['EndEvent','targetRef','sourceRef']]){
        const vistos=new Set(nos.filter(n=>n.$type==='bpmn:'+tipo))
        for(const n of vistos)for(const l of fluxos)if(l[de]===n)vistos.add(l[para])
        if(nos.some(n=>n.$instanceOf('bpmn:FlowNode')&&!vistos.has(n)&&!n.attachedToRef))throw Error()
    }
 }
 if(validar(def).some(e=>!e.aviso))throw Error()
 if(itens.some(i=>i.base))await posicionar(m,def)
 const result=(await m.toXML(def,{format:true})).xml
 await lerDiscovery(result)
 return result
}
