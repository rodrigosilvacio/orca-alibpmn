import {useState} from 'react'
import {Carregando,Button,Modal} from './ui'
import {CircleCheck,TriangleAlert} from 'lucide-react'
import {numero,medida,dataBr,previa,situacao} from './resultados'

const exemplos=[
 {nome:'Prazo acordado',unidade:'dias úteis',meta:'3',prazo:true},
 {nome:'Erros por mês',unidade:'erros',meta:'2'},
 {nome:'Custo por caso',unidade:'reais',meta:'50'},
 {nome:'',unidade:'',meta:''}
]
function Estado({m}){
 const ultimo=m.resultados.at(-1)
 if(!ultimo)return <p>{situacao(m)}</p>
 const fora=m.subir?ultimo.valor<m.meta:ultimo.valor>m.meta
 const Icone=fora?TriangleAlert:CircleCheck
 return <p className={'situacao-meta '+(fora?'fora':'dentro')}><Icone size={17} aria-hidden="true"/>{situacao(m)}</p>
}
function Evolucao({m}){
 const valores=m.resultados.map(r=>r.valor)
 if(valores.length<3)return null
 const min=Math.min(...valores,m.meta),max=Math.max(...valores,m.meta)
 const y=v=>max===min?25:46-42*(v-min)/(max-min)
 return <svg viewBox="0 0 240 50" role="img" aria-label="Evolução dos resultados. A linha tracejada indica a meta.">
    <path d={'M2 '+y(m.meta)+' H238'} stroke="currentColor" strokeDasharray="4 3"/>
    <polyline fill="none" stroke="var(--azul)" strokeWidth="2" points={valores.map((v,i)=>(2+236*i/(valores.length-1))+','+y(v)).join(' ')}/>
 </svg>
}
export function Metas({grupo,revisao,rpc,p,editar}){
 const metas=revisao.dados.metas||[]
 const [modal,abrir]=useState(null),[f,mudar]=useState({}),[texto,escrever]=useState('')
 const [erro,falha]=useState(''),[aviso,informar]=useState(''),[busy,aguardar]=useState(false)
 const m=modal?.m
 const linhas=texto.trim()?previa(texto,m?.resultados||[]):[]
 const repetida=linhas.some(l=>l.repetida)
 function iniciar(titulo,m){
    return ev=>{
        mudar(exemplos[metas.some(x=>x.prazo)?1:0])
        escrever('');falha('');informar('')
        abrir({titulo,m,origem:ev.currentTarget})
    }
 }
 async function salvar(d){
    aguardar(true)
    try{
        await rpc('registrar_meta',{w:p.workspace_id,p:p.id,d})
        abrir(null)
        informar(d.excluir?'Meta excluída.':m?'Resultados salvos.':'Meta salva.')
        await revisao.carregar()
    }catch{falha('Não foi possível salvar. Confira os valores, as datas e seu acesso. Reabra o processo se outra pessoa já alterou os dados.')}
    finally{aguardar(false)}
 }
 const invalido=numero(f.meta)===null||(f.prazo&&numero(f.meta)<=0)
 return grupo('Metas',metas.length,<div className="registros">
    {!revisao.pronto?revisao.pronto===null?<p role="alert">Falha ao consultar metas. <Button v="outline" onClick={revisao.carregar}>Tentar novamente</Button></p>:<Carregando/>:<>
    {!metas.length&&<p>Nenhuma meta definida.</p>}
    {metas.map(x=><article key={x.id}>
        <strong>{x.nome}</strong>
        <p>{x.subir?'Pelo menos':'Até'} {medida(x.meta,x.unidade)}{x.prazo&&x.nome!=='Prazo acordado'?' · Prazo acordado':''}</p>
        <Estado m={x}/>
        <Evolucao m={x}/>
        {(editar||x.resultados.length>0)&&<details><summary>Resultados · {x.resultados.length}</summary>
            {[...x.resultados].reverse().map(r=><p key={r.data}>{dataBr(r.data)} · {medida(r.valor,x.unidade)}</p>)}
            {editar&&<><Button v="outline" onClick={iniciar('Registrar resultados',x)}>Registrar resultados</Button>
            <Button v="ghost" onClick={iniciar('Excluir meta',x)}>Excluir meta</Button></>}
        </details>}
    </article>)}
    {editar&&(metas.length<5?<Button v="outline" onClick={iniciar('Adicionar meta')}>Adicionar meta</Button>:<p>Limite de cinco metas. Exclua uma para substituí-la.</p>)}
    </>}
    <div role="status">{aviso}</div>
    {modal&&<Modal titulo={modal.titulo} origem={modal.origem} fechar={()=>!busy&&abrir(null)} mostrarFechar={modal.titulo!=='Excluir meta'}>
        <div className="registros">
        {!m?<><label>Começar com<select defaultValue={exemplos.indexOf(f)} onChange={e=>mudar(exemplos[e.target.value])}>{exemplos.map((x,i)=><option key={i} value={i} disabled={x.prazo&&metas.some(y=>y.prazo)}>{x.nome||'Personalizada'}</option>)}</select></label>
        <label>Nome<input maxLength={150} value={f.nome} onChange={e=>mudar({...f,nome:e.target.value})}/></label>
        <label>Unidade<input disabled={!!f.prazo} maxLength={40} value={f.unidade} onChange={e=>mudar({...f,unidade:e.target.value})}/></label>
        <label>Valor da meta<input inputMode="decimal" aria-invalid={invalido} value={f.meta} onChange={e=>mudar({...f,meta:e.target.value})}/></label>
        {invalido&&<span role="alert">Informe um número{f.prazo?' maior que zero':''}, como 2,5.</span>}
        {!f.prazo&&<label>Melhor quando<select value={f.subir?'1':'0'} onChange={e=>mudar({...f,subir:e.target.value==='1'})}><option value="0">Desce</option><option value="1">Sobe</option></select></label>}
        <Button disabled={busy||invalido||!f.nome.trim()||!f.unidade.trim()} onClick={()=>salvar({...f,prazo:!!f.prazo,subir:!!f.subir,meta:numero(f.meta)})}>Salvar meta</Button></>:
        modal.titulo==='Excluir meta'?<>
        <p>Excluir {m.nome} e {m.resultados.length} {m.resultados.length===1?'resultado':'resultados'}? Esta ação não pode ser desfeita.</p>
        <footer><Button v="outline" disabled={busy} onClick={()=>abrir(null)}>Cancelar</Button><Button disabled={busy} v="destructive" onClick={()=>salvar({id:m.id,excluir:true,total:m.resultados.length})}>Excluir</Button></footer></>:<>
        <p>{m.nome} · {m.unidade}</p>
        <label>Data e valor<textarea placeholder="15/01/2026 2,5" value={texto} onChange={e=>escrever(e.target.value)}/></label>
        <p>Digite um resultado ou cole duas colunas da planilha, até 500 linhas.</p>
        <div role="status" className="previa-metas">{linhas.slice(0,500).map((l,i)=><p key={i}>{l.linha} · {l.erro||(l.repetida?'Substituir resultado existente':'Válido')}</p>)}</div>
        <Button disabled={busy||!linhas.length||linhas.length>500||linhas.some(l=>l.erro)} onClick={()=>salvar({id:m.id,substituir:repetida,resultados:linhas.map(({data,valor})=>({data,valor}))})}>{repetida?'Substituir e salvar':'Salvar resultados'}</Button></>}
        {erro&&<p role="alert">{erro}</p>}

        </div>
    </Modal>}
 </div>)
}
