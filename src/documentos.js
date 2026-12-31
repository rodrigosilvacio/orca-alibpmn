import {limpar,trechos} from './trechos'

const senha='Este arquivo pede senha. Salve uma cópia sem senha e tente de novo.'
const formato='Formato não aceito. Salve como .docx ou cole o texto.'
const tamanho='O Word descompactado ultrapassa 50 MB. Divida o documento.'
const danificado='Não foi possível ler o arquivo. Seu texto anterior foi mantido.'
const conferir=ok=>{if(!ok)throw Error(danificado)}

// O diretório central também descreve entradas com tamanho ausente no cabeçalho local.
function diretorio(bytes){
    const v=new DataView(bytes.buffer)
    const curto=i=>v.getUint16(i,true), longo=i=>v.getUint32(i,true)
    let fim=v.byteLength-22
    while(fim>=0&&longo(fim)!==0x06054b50)fim--
    conferir(fim>=0&&fim+22+curto(fim+20)===v.byteLength)
    const arquivos=new Map()
    let total=0,pos=longo(fim+16)
    for(let i=0;i<curto(fim+10);i++){
        conferir(longo(pos)===0x02014b50)
        if(curto(pos+8)&1)throw Error(senha)
        const nome=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+curto(pos+28)))
        const inicio=longo(pos+42), tamanhoReal=longo(pos+24)
        total+=tamanhoReal
        if(total>50*1024*1024)throw Error(tamanho)
        conferir(!arquivos.has(nome)&&longo(inicio)===0x04034b50)
        const de=inicio+30+curto(inicio+26)+curto(inicio+28),ate=de+longo(pos+20)
        conferir(ate<=longo(fim+16))
        arquivos.set(nome,{de,ate,tamanhoReal,metodo:curto(pos+10),crc:longo(pos+16)})
        pos+=46+curto(pos+28)+curto(pos+30)+curto(pos+32)
    }
    return arquivos
}

async function word(bytes){
    const arquivos=diretorio(bytes)
    async function xml(nome){
        const {de,ate,tamanhoReal,metodo,crc}=arquivos.get(nome)
        conferir(metodo===0||metodo===8)
        let fluxo=new Blob([bytes.subarray(de,ate)]).stream()
        if(metodo===8)fluxo=fluxo.pipeThrough(new DecompressionStream('deflate-raw'))
        const leitor=fluxo.getReader(),dados=new Uint8Array(tamanhoReal)
        let pos=0,soma=-1
        for(;;){
            const {done,value}=await leitor.read()
            if(done)break
            if(pos+value.length>tamanhoReal){await leitor.cancel();throw Error(tamanho)}
            dados.set(value,pos);pos+=value.length
            for(const b of value){
                soma^=b
                for(let i=0;i<8;i++)soma=(soma>>>1)^((soma&1)?0xedb88320:0)
            }
        }
        conferir(pos===tamanhoReal&&((~soma)>>>0)===crc)
        const fonte=new TextDecoder('utf-8',{fatal:true}).decode(dados)
        conferir(!/<!DOCTYPE|<!ENTITY/i.test(fonte))
        const doc=new DOMParser().parseFromString(fonte,'application/xml')
        conferir(!doc.querySelector('parsererror'))
        return doc
    }
    if(!arquivos.has('[Content_Types].xml')||!arquivos.has('word/document.xml')||arquivos.has('word/vbaProject.bin'))throw Error(formato)
    const tipos=await xml('[Content_Types].xml')
    if(!Array.from(tipos.getElementsByTagNameNS('*','Override')).some(n=>n.getAttribute('PartName')==='/word/document.xml'&&
        n.getAttribute('ContentType')==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'))throw Error(formato)
    const doc=await xml('word/document.xml')
    const ns=doc.documentElement.namespaceURI
    conferir(doc.documentElement.localName==='document'&&/\/wordprocessingml\/.*main$/.test(ns))
    const todos=(el,t)=>Array.from(el.getElementsByTagNameNS(ns,t))
    const valor=(el,t)=>todos(el,t)[0]?.getAttributeNS(ns,'val')
    const titulo=/^(heading|t[ií]tulo|title)\s*\d*$/i
    const estilos=new Set()
    if(arquivos.has('word/styles.xml')){
        for(const e of todos(await xml('word/styles.xml'),'style'))
            if(titulo.test(valor(e,'name'))||Number(valor(e,'outlineLvl'))<9)estilos.add(e.getAttributeNS(ns,'styleId'))
    }
    for(const tag of ['del','moveFrom','Fallback','comment','txbxContent'])
        for(const el of Array.from(doc.getElementsByTagNameNS('*',tag)))el.remove()
    const imagens=['blip','imagedata'].reduce((s,t)=>s+doc.getElementsByTagNameNS('*',t).length,0)
    const linhas=[]
    for(const p of todos(doc,'p')){
        const texto=Array.from(p.getElementsByTagNameNS(ns,'*')).map(n=>n.localName==='t'?n.textContent:['tab','br','cr'].includes(n.localName)?' ':'').join('').trim()
        const estilo=valor(p,'pStyle')
        const celula=p.closest('tc')
        if(celula){celula.frases??=[];celula.frases.push(texto);continue}
        if(texto) p.frase=titulo.test(estilo)||estilos.has(estilo)||Number(valor(p,'outlineLvl'))<9?'[Seção '+texto+']':texto
    }
    for(const el of doc.querySelectorAll('p,tr')){
        if(el.frase)linhas.push(el.frase)
        if(el.localName==='tr')linhas.push(todos(el,'tc').map(c=>c.frases?.join(' ')||'').join(' | '))
    }
    return {texto:linhas.join('\n'),imagens}
}

export async function lerArquivo(f){
    if(f.size>10*1024*1024)throw Error('Use um arquivo de até 10 MB.')
    const ext=f.name.match(/\.([^.]+)$/)?.[1].toLowerCase()
    if(!['pdf','docx','txt','md','srt','vtt'].includes(ext))throw Error(formato)
    try{
        const bytes=new Uint8Array(await f.arrayBuffer())
        const assinatura=String.fromCharCode(...bytes.subarray(0,8))
        if(assinatura.startsWith('\xd0\xcf\x11\xe0')&&new TextDecoder('utf-16le').decode(bytes).includes('EncryptedPackage'))throw Error(senha)
        const pdf=assinatura.startsWith('%PDF-'),zip=assinatura.startsWith('PK\x03\x04')
        if(pdf!==(ext==='pdf')||zip!==(ext==='docx'))throw Error('O conteúdo não corresponde à extensão. Confira o formato do arquivo.')
        const resultado=pdf?await (await import('./pdf')).lerPdf(bytes,senha):zip?await word(bytes):
            {texto:limpar(new TextDecoder('utf-8',{fatal:true}).decode(bytes),f.name),imagens:0}
        resultado.texto=limpar(resultado.texto)
        trechos(resultado.texto)
        return resultado
    }catch(e){
        if(e.constructor===Error)throw e
        throw Error(danificado)
    }
}
