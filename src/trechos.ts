export function limpar(texto:string, arquivo='texto.txt') {
    if (!/\.(txt|md|srt|vtt)$/i.test(arquivo) || /[\u0000\ufffd]/u.test(texto))
        throw Error('Arquivo não aceito. Salve como .docx ou cole o texto.')
    const legendas=/\.(srt|vtt)$/i.test(arquivo) || /^WEBVTT/.test(texto)
    const linhas=texto.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n')
    let hora=''
    const saida:string[]=[]
    for(let i=0;i<linhas.length;i++){
        let linha=linhas[i].trim()
        if(legendas){
            if(/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(linha)||linhas[i+1]?.includes('-->'))continue
            const tempo=linha.match(/^([\d:]+)[.,]\d+\s*-->/)
            if(tempo){hora=tempo[1];continue}
            linha=linha.replace(/<v\s+([^>]+)>/g,'$1: ').replace(/<[^>]*>/g,'').trim()
            if(linha && hora) linha='['+hora+'] '+linha
        }
        if(linha)saida.push(linha)
    }
    return saida.join('\n')
}
export function trechos(texto:string){
    const tamanho=Array.from(texto).length
    if(tamanho<200||tamanho>120000) throw Error('Use entre 200 e 120.000 caracteres.')
    let origem:string|undefined
    return texto.split('\n').flatMap<{trecho:string,horario?:string,falante?:string}>(linha=>{
        const marca=linha.match(/^\[(Página [1-9]\d*|Seção .+)\]$/u)
        if(marca){origem=marca[1];return []}
        if(origem)return (linha.match(/.{1,600}/gu)??[]).map(trecho=>({trecho,horario:origem,falante:undefined}))
        const [,horario,falante,fala]=linha.match(/^(?:\[([\d:]+)\]\s*)?(?:([^:]{1,60}):\s+)?(.*)$/u)!
        return (fala.match(/.{1,600}/gu)??[]).map(trecho=>({trecho,horario,falante}))
    })
}
