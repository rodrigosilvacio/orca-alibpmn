import {modelo,validarSaidas} from './modeloSimulacao'
import {simular} from './calculo'

self.onmessage=async ({data:{xmls,d}})=>{
    const ate=performance.now()+1900
    const modelos=[],resultados=[],erros={}
    let atual
    try{
        for(const [lado,xml] of Object.entries(xmls)){
            atual=lado
            const m=await modelo(xml,d.horas)
            modelos.push({...m,lado})
            for(const n of m.nos.filter(n=>n.saidas.length>1&&n.tipo!=='paralelo')){
                let soma=0
                for(const s of n.saidas){
                    s.chance=d['chance:'+s.id]??100/n.saidas.length
                    soma+=s.chance
                }
                if(Math.abs(soma-100)>.00001)erros[n.id]='Ajuste para 100%. '+(soma>100?'Excedeu em ':'Faltam ')+Number(Math.abs(soma-100).toFixed(4))+' pontos percentuais.'
            }
        }
        if(!Object.keys(erros).length)for(const m of modelos){
            atual=m.lado
            validarSaidas(m.nos)
            resultados.push(simular(m.nos,d,m.lado,200000/modelos.length,ate))
        }
        self.postMessage({modelos,resultados,erros})
    }catch(e){self.postMessage({modelos,lado:atual,erro:e.message})}
}
