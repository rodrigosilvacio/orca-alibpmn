export function diferenca(a,b){
    if(a==null||b==null)return 'Sem comparação'
    if(a===b||Math.abs(b-a)<.05*a)return 'Praticamente igual'
    return (a?Math.round(Math.abs(b-a)*100/a)+'% ':'')+(a>b?'menos':'mais')
}

// Agenda decrescente. Empates preservam a ordem de chegada.
function agendar(fila,evento){
    let i=0,j=fila.length
    while(i<j){
        const m=(i+j)>>1
        if(fila[m].t>evento.t)i=m+1
        else j=m
    }
    fila.splice(i,0,evento)
}
function caminhos(no,sortear){
    const lista=no.saidas
    if(lista.length<2||no.tipo==='paralelo')return lista
    if(no.tipo==='inclusiva'){
        const ativos=lista.filter(s=>sortear()*100<s.chance)
        if(ativos.length)return ativos
    }
    let n=sortear()*100
    return [lista.find(s=>(n-=s.chance)<0)||lista.at(-1)]
}
export function simular(nos,d,lado,limite=200000,ate=performance.now()+1900){
    const mapa=new Map(nos.map(n=>[n.id,n]))
    const mes=21*d.horas*60
    const grupos=new Map()
    for(const n of nos)if(n.funcao&&!grupos.has(n.funcao)){
        const nome=n.funcao
        grupos.set(nome,{nome,pessoas:d[lado+':'+nome]||1,custo:d['custo:'+nome],carga:0,fila:0,etapas:new Map()})
    }
    let total=0,esforco=0,casos=0,eventos=0,limitado=false
    for(let rodada=1;rodada<=4;rodada++){
        let seed=rodada*73991
        const sorteio=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)+.5)/4294967296
        const agenda=[]
        for(const g of grupos.values())g.ocupados=[]
        let chegada=0
        function entrar(k){
            chegada-=Math.log(sorteio())*mes/d.volume
            agendar(agenda,{t:chegada,no:nos[0],caso:{k,inicio:chegada,ativos:1,esforco:0,servicos:[]},entrada:true})
        }
        entrar(0)
        while(agenda.length){
            if(++eventos>rodada*limite/4||performance.now()>ate){limitado=true;break}
            const {t,no,caso,entrada,juncao}=agenda.pop()
            if(entrada&&caso.k<4099)entrar(caso.k+1)
            let grupo=juncao
            if(no.junta&&grupo){
                if(--grupo.faltam){caso.ativos--;continue}
                grupo=grupo.pai
            }
            const min=no.min||0,g=grupos.get(no.funcao)
            let inicio=t
            if(g){
                while(g.ocupados.at(-1)?.t<=t)g.ocupados.pop()
                if(g.ocupados.length>=g.pessoas)inicio=g.ocupados.pop().t
                agendar(g.ocupados,{t:inicio+min})
                if(caso.k>=100){
                    caso.servicos.push({g,no,min,fila:inicio-t})
                }
            }
            caso.esforco+=min
            const fim=inicio+min+(no.espera||0)
            const saidas=caminhos(no,sorteio)
            caso.ativos+=saidas.length-1
            if(saidas.length>1)grupo={faltam:saidas.length,pai:grupo}
            for(const s of saidas)agendar(agenda,{no:mapa.get(s.para),t:fim,caso,juncao:grupo})
            if(!caso.ativos&&caso.k>=100){
                // A interrupção no limite não deve cobrar trabalho de casos incompletos.
                for(const {g,no,min,fila} of caso.servicos){
                    g.carga+=min
                    g.fila+=fila
                    g.etapas.set(no,(g.etapas.get(no)||0)+min+fila)
                }
                total+=fim-caso.inicio
                esforco+=caso.esforco
                casos++
            }
        }
    }
    if(!casos)throw Error('Confira as repetições e as saídas do processo.')
    let custo=0
    const funcoes=Array.from(grupos.values(),g=>{
        const carga=g.carga*d.volume/casos/mes
        const ocupacao=carga*100/g.pessoas
        const etapa=[...g.etapas].sort((a,b)=>b[1]-a[1])[0]?.[0]
        custo+=carga*mes*g.custo/60
        return {nome:g.nome,ocupacao,necessarias:Math.floor(carga)+1,gargalo:ocupacao>=85||g.fila>total/2,id:etapa?.id,etapa:etapa?.nome}
    }).sort((a,b)=>b.ocupacao-a.ocupacao)
    const maxima=funcoes[0]?.ocupacao||0
    return {tempo:maxima>=100?null:total/casos,esforco:esforco/casos,funcoes,maxima,limitado,
        custo:Number.isFinite(custo)&&!nos.some(n=>n.min&&!n.funcao)?custo:null}
}
