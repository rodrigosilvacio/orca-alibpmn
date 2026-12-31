import {diferenca} from './calculo'

export function desatualizada(s,h,f){
    return !!s&&(s.hoje!==h.revision||s.plano!==(f?.id??null)||s.futuro!==(f?.revision??null))
}
function duracao(m,h){
    if(m==null)return 'Fila crescente'
    const minutos=Math.round(m),dias=Math.floor(minutos/(h*60)),resto=Math.round(minutos-dias*h*60)
    return [dias?dias+(dias===1?' dia útil':' dias úteis'):'',resto>=60?Math.floor(resto/60)+(resto>=120?' horas':' hora'):'',
        !dias&&resto<60?minutos+(minutos===1?' minuto':' minutos'):resto%60?resto%60+(resto%60===1?' minuto':' minutos'):''].filter(Boolean).join(' e ')
}
export function medidas([a,b],horas){
    return [
        ['tempo','Tempo do início ao fim','Inclui trabalho, esperas e filas. Nas etapas paralelas vale o caminho mais demorado.',v=>duracao(v,horas)],
        ['esforco','Esforço por caso','Soma os minutos de trabalho, inclusive repetições. Não conta espera.',v=>duracao(v,horas)],
        ['custo','Custo por mês','Multiplica as horas de cada função pelo custo por hora e pelo volume mensal.',v=>v==null?'Informe o custo por hora':v.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0})],
        ['maxima','Ocupação máxima','Compara a carga mensal com as horas disponíveis na função mais ocupada, em 21 dias úteis.',v=>Math.round(v)+'%']
    ].map(([k,nome,como,formatar])=>({nome,como,hoje:formatar(a[k]),futuro:b&&formatar(b[k]),delta:b&&diferenca(a[k],b[k])}))
}
export function resumo(resultados,horas){
    const [a,b]=resultados
    const [t,e]=medidas(resultados,horas)
    if(!b)return a.tempo==null?'Hoje a fila cresce sem parar.':'Hoje cada caso leva cerca de '+t.hoje+'.'
    const tempo=b.tempo==null?'No futuro a fila cresce sem parar':a.tempo==null?'O futuro elimina a sobrecarga e leva '+t.futuro:'O futuro leva '+t.futuro+', contra '+t.hoje+' hoje'
    if(e.delta.startsWith('P'))return tempo+', com esforço praticamente igual.'
    if(b.tempo==null)return tempo+' e o processo exige '+e.delta+' esforço.'
    return tempo+(a.tempo==null?' e exige ':', e exige ')+e.delta+' esforço.'
}
