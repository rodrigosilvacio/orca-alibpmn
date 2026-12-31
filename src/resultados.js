export const numero=v=>/^[+-]?\d+(?:[.,]\d+)?$/.test(String(v).trim())&&Math.abs(Number(String(v).replace(',','.')))<1e15?Number(String(v).replace(',','.')):null
export const formatar=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:12})
export const medida=(v,unidade)=>formatar(v)+(unidade==='%'?'':' ')+unidade
export const dataBr=d=>d.split('-').reverse().join('/')
export function situacao(m){
 const ultimo=m.resultados.at(-1)
 if(!ultimo)return 'Ainda sem medição'
 const delta=(ultimo.valor-m.meta)*(m.subir?-1:1)
 if(delta>0)return 'Fora da meta: '+medida(delta,m.unidade)+(m.subir?' a menos':' a mais')
 return 'Dentro da meta: '+medida(ultimo.valor,m.unidade)+' em '+dataBr(ultimo.data)
}
export function previa(texto,anteriores,hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})){
 const usadas=new Set()
 return texto.trim().split(/\r?\n/).map(linha=>{
    const [dia,v,extra]=linha.trim().split(/[;\t ]+/)
    const data=dia.includes('/')?dia.split('/').reverse().map(x=>x.padStart(2,'0')).join('-'):dia
    const valor=numero(v)
    const erro=!/^\d{4}-\d\d-\d\d$/.test(data)||!Number.isFinite(Date.parse(data))||new Date(data).toISOString().slice(0,10)!==data?'Data inválida':
        data>hoje?'Data futura':usadas.has(data)?'Data repetida na lista':valor===null||extra!==undefined?'Valor inválido':''
    usadas.add(data)
    return {linha,data,valor,erro,repetida:anteriores.some(r=>r.data===data)}
 })
}
export function compararPrazo(m,resultados,horas){
 if(!m)return ''
 const ultimo=m.resultados.at(-1)
 const dias=resultados.map(r=>r.tempo==null?null:r.tempo/(horas*60))
 const comparacoes=dias.map((v,i)=>(i?'Futuro':'Hoje')+': '+(v===null?'fila crescente':'estimativa '+(v<=m.meta?'dentro':'fora')+' do prazo'))
 return ['Prazo de '+formatar(m.meta)+' dias úteis',...comparacoes,ultimo&&'Última medição: '+formatar(ultimo.valor)+' dias úteis em '+dataBr(ultimo.data),
    ultimo&&dias[0]!=null&&Math.abs(dias[0]-ultimo.valor)>Math.abs(ultimo.valor)*.25&&'Hoje difere mais de 25% da medição. As premissas podem estar incompletas'].filter(Boolean).join('. ')+'.'
}
export const resumoMeta=m=>m.nome+' · '+(m.subir?'pelo menos ':'até ')+medida(m.meta,m.unidade)+' · '+situacao(m)
