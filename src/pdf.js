import {getDocument,GlobalWorkerOptions,OPS} from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc=worker
export async function lerPdf(data,senha){
    const tarefa=getDocument({data,disableFontFace:true,useSystemFonts:false,useWasm:false,stopAtErrors:true})
    const paginas=[]
    let imagens=0
    try{
        const pdf=await tarefa.promise
        if(pdf.numPages>200)throw Error('Use um PDF de até 200 páginas.')
        for(let n=1;n<=pdf.numPages;n++){
            const pagina=await pdf.getPage(n)
            const {items}=await pagina.getTextContent()
            const linhas=[]
            let linha=''
            for(const item of items){
                linha+=item.str
                if(item.hasEOL){linhas.push(linha.trim());linha=''}
            }
            linhas.push(linha.trim())
            paginas.push(linhas.filter(Boolean))
            const ops=await pagina.getOperatorList()
            ops.fnArray.forEach((op,i)=>{
                if([OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject].includes(op))imagens++
                if(op===OPS.paintImageXObjectRepeat)imagens+=ops.argsArray[i][3].length/2
                if(op===OPS.paintInlineImageXObjectGroup)imagens+=ops.argsArray[i][1].length
            })
            pagina.cleanup()
        }
    }catch(e){
        if(e.name==='PasswordException')throw Error(senha)
        if(e.message==='Use um PDF de até 200 páginas.')throw e
        throw Error('Não foi possível ler o arquivo. Seu texto anterior foi mantido.')
    }finally{await tarefa.destroy()}
    if(!paginas.some(p=>p.length))throw Error('Este PDF só tem imagens. Use o arquivo original ou cole o texto.')
    for(const pos of [0,-1]){
        const contagem=new Map()
        for(const p of paginas)contagem.set(p.at(pos),(contagem.get(p.at(pos))||0)+1)
        for(const p of paginas)if(p.length>1&&contagem.get(p.at(pos))>Math.max(1,paginas.length/2))p.splice(pos,1)
    }
    return {imagens,texto:paginas.flatMap((p,i)=>['[Página '+(i+1)+']',...p]).join('\n')}
}
