import {lerRiscos} from './bpmn'
import {lerDiscovery,textoPlano,tipo} from './lerDiscovery'

export async function passos(xml){
    const m=await lerDiscovery(xml)
    const itens=new Map([...m.atividades,...m.portas.filter(x=>m.decisoes.some(d=>d.elemento===x.elemento))].map(x=>[x.elemento,x]))
    const rede=new Map(),links=new Map(),entradas=new Map()
    for(const f of m.fluxos){
        entradas.set(f.targetRef,(entradas.get(f.targetRef)||0)+1)
        if(!rede.has(f.sourceRef))rede.set(f.sourceRef,[])
        rede.get(f.sourceRef).push(f)
        for(const n of [f.sourceRef,f.targetRef]){
            if(!links.has(n))links.set(n,[])
            links.get(n).push([f.sourceRef.id,f.targetRef.id,textoPlano(f.name),textoPlano(f.conditionExpression?.body),f===f.sourceRef.default])
        }
    }
    function distancia(f){
        const fila=[f.targetRef],vistos=new Set()
        for(const n of fila){
            if(vistos.has(n))continue
            vistos.add(n)
            const prox=rede.get(n)||[]
            if(!prox.length||entradas.get(n)>1)return vistos.size
            fila.push(...prox.map(x=>x.targetRef))
        }
        return Infinity
    }
    const ordem=[],visitados=new Set(),desvios=new Set()
    function visitar(n,recuo=false){
        if(visitados.has(n))return
        visitados.add(n)
        if(itens.has(n))ordem.push(n)
        if(recuo)desvios.add(n)
        for(const filho of n.flowElements||[])if(tipo(filho,'StartEvent'))visitar(filho,true)
        const rotas=rede.get(n)||[]
        rotas.sort((a,b)=>Number(b===n.default)-Number(a===n.default)||distancia(a)-distancia(b))
        rotas.forEach((f,i)=>visitar(f.targetRef,recuo||i>0))
    }
    for(const p of m.processos)for(const n of p.flowElements||[])if(tipo(n,'StartEvent'))visitar(n)
    for(const n of itens.keys())visitar(n)
    ordem.sort((a,b)=>Number(itens.get(a).fora)-Number(itens.get(b).fora))
    function destinos(n,vistos=new Set()){
        if(itens.has(n))return [ordem.indexOf(n)+1]
        if(vistos.has(n))return []
        vistos.add(n)
        return (rede.get(n)||[]).flatMap(f=>destinos(f.targetRef,vistos))
    }
    return ordem.map((n,i)=>{
        const a=itens.get(n),d=a.dados||{},numero=i+1
        const titulo=textoPlano(n.name)||(tipo(n,'Gateway')?'Qual caminho seguir?':'Atividade sem nome')
        const responsavel=textoPlano(d.responsavel)||textoPlano(a.raias.at(-1)?.name)||textoPlano(a.pool?.name)
        const linhas=[]
        function incluir(rotulo,valor){if(valor)linhas.push(rotulo+': '+valor)}
        incluir('Quem faz',responsavel)
        for(const [campo,nome] of [['sistemas','Sistema'],['entradas','Entrada'],['saidas','Saída']]){
            const valores=a[campo]?.map(x=>x.valor)||[]
            incluir(nome+(valores.length>1?'s':''),valores.join(', '))
        }
        for(const [campo,nome] of [['tempo','Tempo'],['espera','Espera']]){
            const t=textoPlano(d[campo]).replace(/^PT([\d.]+)M$/,(_,v)=>v.replace('.',',')+(+v===1?' minuto':' minutos'))
            incluir(nome,t)
        }
        for(const r of lerRiscos(d)){
            incluir('Risco',[r.descricao,r.nivel,r.controle&&'Controle: '+r.controle,r.norma&&'Norma: '+r.norma].filter(Boolean).map(x=>textoPlano(x)).join(' · '))
        }
        if(lerRiscos(d).some(r=>r.norma))linhas.push('Norma citada pela equipe. A citação não é um parecer.')
        const rotas=rede.get(n)||[]
        if(tipo(n,'ParallelGateway'))linhas.push('Siga estes caminhos ao mesmo tempo.')
        for(const f of rotas){
            if(tipo(n,'SubProcess')&&n.flowElements?.some(filho=>tipo(filho,'StartEvent')))continue
            const alvos=destinos(f.targetRef)
            if(rotas.length===1&&alvos.length===1&&alvos[0]===numero+1)continue
            const nome=textoPlano(f.name)||textoPlano(f.conditionExpression?.body)
            const se=nome?'Se '+nome+', ':f===n.default?'Caso contrário, ':''
            const acao=alvos.map(x=>(x<=numero?'volte ao passo ':'vá para o passo ')+x).join(' e ')||'encerre o processo'
            if(alvos.length||rotas.length>1)linhas.push(se+acao+'.')
        }
        const marca={titulo,responsavel,tipo:n.$type,dados:Object.fromEntries(Object.entries(d).filter(([k])=>!k.startsWith('$'))),ligacoes:links.get(n)||[],entradas:a.entradas?.map(x=>x.valor),saidas:a.saidas?.map(x=>x.valor)}
        return {id:n.id,titulo,numero,linhas,fora:a.fora,recuo:desvios.has(n),marca}
    })
}
