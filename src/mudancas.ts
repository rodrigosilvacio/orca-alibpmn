import {campos,lerRiscos} from './bpmn.ts'
import {textoPlano,tipo} from './lerDiscovery.ts'

const rotulos={nome:'nome',classe:'tipo',descricao:'descrição',responsavel:'responsável',sistema:'sistema',espera:'espera em minutos',tempo:'tempo em minutos',nivel:'nível',raia:'raia',ligacoes:'ligações'}
const classes={Task:'tarefa',UserTask:'tarefa de usuário',ServiceTask:'tarefa de serviço',ExclusiveGateway:'decisão',ManualTask:'tarefa manual',ParallelGateway:'decisão paralela'}
export function etapasDoModelo(m){
 const mapa=new Map<string,any>()
 for(const {elemento:n,raias=[]} of [...m.atividades,...(m.portas||m.decisoes)]){
    const dados=n.extensionElements?.values?.find(v=>v.$type==='gp:Dados')
    const props=Object.fromEntries(campos.map(k=>[k,dados?.[k]||'']))
    const riscos=lerRiscos(dados)
    props.tempo=props.tempo.replace(/^PT(.*)M$/,'$1')
    props.espera=props.espera.replace(/^PT(.*)M$/, '$1')
    props.descricao=n.documentation?.map(d=>d.text).join(' ')||''
    mapa.set(n.id,{lista:dados?.lista?.map(r=>lerRiscos({lista:[r]})[0]),riscos,id:n.id,nome:n.name||'',classe:n.$type.slice(5),props,raia:raias.map(r=>r.name||'Raia sem nome').join(' / '),links:[],decisao:tipo(n,'Gateway')})
 }
 for(const f of m.fluxos){
    const de=f.sourceRef,para=f.targetRef
    if(!de||!para)continue
    const dados={de:de.id,para:para.id,nome:f.name||'',condicao:f.conditionExpression?.body||'',padrao:de.default===f}
    for(const [n,outro] of [[de,para],[para,de]])mapa.get(n.id)?.links.push({...dados,destino:outro.name||(tipo(outro,'StartEvent')?'início':tipo(outro,'EndEvent')?'fim':'etapa sem nome'),evento:tipo(outro,'StartEvent')?'inicio':tipo(outro,'EndEvent')?'fim':''})
 }
 return mapa
}
// Segue cada saída até encontrar a próxima etapa que existe nos dois desenhos.
// Uma etapa inserida ou removida não muda, por si só, as vizinhas.
function caminhos(n,mapa,comuns){
 const fila:any[]=[{no:n,condicao:''}],vistos=new Set(),saida:any[]=[]
 for(const {no,condicao} of fila){
    if(vistos.has(no.id))continue
    vistos.add(no.id)
    for(const l of no.links){
        if(l.de!==no.id)continue
        const regra=[condicao,l.nome,l.condicao!==l.nome&&l.condicao,l.padrao&&'padrão'].filter(Boolean).join(' e ')
        const alvo=mapa.get(l.para)
        if(alvo&&!comuns.has(alvo.id)){
            fila.push({no:alvo,condicao:regra})
            continue
        }
        const nome=alvo?.nome||l.destino||'etapa sem nome'
        saida.push({chave:JSON.stringify([l.evento||l.para,regra]),nome,regra})
    }
 }
 return saida.sort((a,b)=>a.chave.localeCompare(b.chave))
}
function ordem(a,b){
 const saiu=a.find(x=>!b.some(y=>y.chave===x.chave))
 const entrou=b.find(x=>!a.some(y=>y.chave===x.chave))
 if(saiu&&entrou&&saiu.nome===entrou.nome)return 'condição para '+entrou.nome+' passa de '+(saiu.regra||'sem condição')+' para '+(entrou.regra||'sem condição')
 if(saiu&&entrou)return 'agora vem '+entrou.nome+'. Antes vinha '+saiu.nome
 if(entrou)return 'agora também segue para '+entrou.nome
 if(saiu)return 'deixa de seguir para '+saiu.nome
 return 'quantidade de saídas passa de '+a.length+' para '+b.length
}
function local(n,tipo){
 const anterior=n.links.find(l=>l.para===n.id)?.destino
 const proxima=n.links.find(l=>l.de===n.id)?.destino
 return 'etapa '+tipo.toLowerCase()+(anterior&&proxima?', entre '+anterior+' e '+proxima:anterior?', depois de '+anterior:proxima?', antes de '+proxima:'')
}
function valores(n){
 return {nome:n.nome,classe:classes[n.classe]||n.classe,...n.props,...(n.lista?.length?{riscos:n.riscos.map(r=>[r.descricao,r.chance,r.impacto,r.nivel,r.controle,r.norma].filter(Boolean).join(' · ')).join('; ')}:{}),raia:n.raia}
}
export function comparar(hoje:Map<string,any>,futuro:Map<string,any>,registros:any[]=[]){
 const motivos=new Map(registros.map(c=>[c.elemento,c]))
 const lista:any[]=[]
 const comuns=new Set([...hoje.keys()].filter(id=>futuro.has(id)))
 for(const id of new Set([...hoje.keys(),...futuro.keys()])){
    const antes=hoje.get(id),depois=futuro.get(id)
    const tipo=!antes?'Nova':!depois?'Removida':'Alterada'
    const frases:string[]=[]
    for(const r of antes?.riscos||[])if(r.nivel==='Alto'&&r.controle.trim()&&!depois?.riscos?.some(x=>x.descricao===r.descricao&&x.controle.trim()))
        frases.push(r.descricao+': risco alto sem controle')
    if(antes&&depois){
        const a=valores(antes),b=valores(depois)
        for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
            if(a[k]===b[k])continue
            if(k==='nome'&&a[k]&&b[k]){frases.push('antes se chamava '+a[k]);continue}
            const campo=rotulos[k]||k
            frases.push(campo+(a[k]&&b[k]?' passa de '+a[k]+' para '+b[k]:a[k]?' deixa de ser '+a[k]:' passa a ser '+b[k]))
        }
        const x=caminhos(antes,hoje,comuns),y=caminhos(depois,futuro,comuns)
        if(x.length!==y.length||x.some((l,i)=>l.chave!==y[i].chave))frases.push(ordem(x,y))
        if(!frases.length)continue
    }else frases.push(local(depois||antes,tipo))
    const registro=motivos.get(id)
    const nome=textoPlano((depois||antes).nome)||'Etapa sem nome'
    const descricao=frases.join('. ')
    lista.push({id,tipo,antes,depois,nome,descricao,texto:descricao.startsWith('agora vem')?'Depois de '+nome+', '+descricao:nome+': '+descricao,sugestoes:registro?.sugestoes||[],
        pendente:!!registro&&!registro.conferido_em&&(registro.autor==='ia'||registro.tipo==='Ligação')})
 }
 return lista
}
export const quantidade=n=>n+(n===1?' mudança':' mudanças')
