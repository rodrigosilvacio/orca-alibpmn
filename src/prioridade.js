export const prioridades=['Alta','Média','Baixa']
export function sugerir({tipo,esforco,gargalo,risco,prioridade}){
    if(prioridade)return [prioridade,'Prioridade definida pela equipe']
    const indice=['Baixo','Médio','Alto'].indexOf(esforco)
    if(indice<0)return ['Média','Sem informação para priorizar']
    const impacto=gargalo||tipo==='Gargalo'?'Resolve um gargalo':risco?'Reduz um risco alto':
        tipo==='Desperdício'?'Reduz desperdício':tipo==='Redundância'?'Evita trabalho repetido':'Impacto baixo ou desconhecido,'
    const faixa=gargalo||risco||tipo==='Gargalo'?0:['Redundância','Desperdício'].includes(tipo)?1:2
    const nivel=[[0,0,1],[0,1,2],[1,1,2]][faixa][indice]
    return [prioridades[nivel],impacto+[' com pouco esforço',' com esforço médio',' com esforço alto'][indice]]
}
