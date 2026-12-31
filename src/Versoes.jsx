import {useEffect,useState,useRef} from 'react'
import {ajustarTela} from './ajustarTela'
import Viewer from 'bpmn-js/lib/NavigatedViewer'
import {Carregando,Button,Modal} from './ui'
import {gp} from './bpmn'
import {Mudancas} from './Futuro'
import {lerDiscovery} from './lerDiscovery'
import {comparar,etapasDoModelo,quantidade} from './mudancas'

const data=valor=>new Date(valor).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
export const modelo=async xml=>etapasDoModelo(await lerDiscovery(xml))
const adotar='Adotar como o processo de hoje'

function Comparacao({p,rpc,numero,restaurar,busy}){
 const ref=useRef(),[dados,mostrar]=useState(),[erro,falhou]=useState(false)
 useEffect(()=>{
    let ativo=true
    const desenho=new Viewer({container:ref.current,moddleExtensions:{gp}})
    async function abrir(){
        const [v,anterior]=await rpc('versoes',{p:p.id,k:numero})
        if(!ativo)return
        const [antes,agora,origem]=await Promise.all([modelo(v.xml),modelo(p.bpmn_xml),anterior&&modelo(anterior.xml),desenho.importXML(v.xml)])
        if(!ativo)return
        ajustarTela(desenho,false)
        mostrar({simulacao:v.simulacao,lista:comparar(antes,agora),anterior:origem&&comparar(origem,antes),igual:v.xml===p.bpmn_xml})
    }
    abrir().catch(()=>{if(ativo)falhou(true)})
    return ()=>{ativo=false;desenho.destroy()}
 },[numero,p.bpmn_xml])
 return <section>
    <div className="consulta-versao" ref={ref}/>
    {erro?<p role="alert">Não foi possível comparar. Feche e abra as versões novamente.</p>:!dados?<Carregando/>:<>
        {dados.simulacao&&<details><summary>Simulação · Hoje na revisão {dados.simulacao.hoje}{dados.simulacao.futuro&&' · Futuro na revisão '+dados.simulacao.futuro}</summary>
            <p>{data(dados.simulacao.data)}</p>
            {dados.simulacao.resultado.linhas?.map(linha=><p key={linha}>{linha}</p>)}
        </details>}
        {!!dados.anterior?.length&&<details><summary>Desde a versão anterior · {quantidade(dados.anterior.length)}</summary>{dados.anterior.map(x=><p key={x.id}>{x.nome} · {x.descricao}</p>)}</details>}
        <h3>Mudanças até hoje</h3>
        <Mudancas historico plano={{lista:dados.lista,aceitas:[]}}/>
        {restaurar&&!dados.igual&&<Button disabled={busy} v="outline" onClick={restaurar}>Restaurar versão</Button>}
    </>}
 </section>
}
export function Versoes({rpc,p,f,plano,leitor,origem,fechar,conferir,adocao}){
 const [lista,listar]=useState(),[numero,escolher]=useState(),[msg,avisar]=useState(''),[busy,esperar]=useState(false)
 const [acao,mudar]=useState(adocao?'adotar':''),[nome,definir]=useState('')
 const versao=lista?.find(x=>x.numero===numero)
 async function carregar(){
    const itens=await rpc('versoes',{p:p.id})
    listar(itens)
    escolher(itens[0]?.numero)
 }
 useEffect(()=>{if(!adocao)carregar().catch(()=>avisar('Não foi possível carregar as versões. Feche e tente novamente.'))},[])
 async function executar(){
    esperar(true);avisar('')
    try{
        const args=adocao?{f:f.id,v:f.revision}:acao==='restaurar'?{k:numero}:{n:nome.trim()}
        const n=await rpc('versionar',{p:p.id,r:p.revision,...args})
        if(acao!=='guardar'){location.assign('/processo/'+p.id+location.search);return}
        mudar('');definir('')
        avisar(n?'Versão guardada.':'Nada mudou desde a última versão.')
        if(n)await carregar()
    }catch{avisar('Não foi possível concluir. Recarregue para conferir a revisão e tente novamente.')}
    finally{esperar(false)}
 }
 const titulo=adocao?adotar:acao==='restaurar'?'Restaurar versão':acao==='guardar'?'Guardar versão':'Versões'
 return <Modal titulo={titulo} origem={origem} fechar={()=>{if(!busy)fechar()}} mostrarFechar={!acao||acao==='guardar'}>
    {msg&&<p role="status">{msg}</p>}
    {acao?<div className="confirmar-versao">
        {adocao?plano.pendentes?<p>Há {quantidade(plano.pendentes)} para conferir antes de adotar.</p>:<>
        <p>{quantidade(plano.lista.length)}. Hoje será guardado como “Antes da mudança”. O futuro ficará vazio.</p>
        <Mudancas historico plano={plano}/></>:acao==='restaurar'?<p>Voltar a “{versao.nome}”? Antes, guardaremos o desenho de hoje. O futuro será preservado.</p>:
        <label>Nome da versão<input autoFocus maxLength={150} value={nome} onChange={e=>definir(e.target.value)}/></label>}
        <footer><Button disabled={busy} v="outline" onClick={()=>adocao?fechar():mudar('')}>Cancelar</Button>
        {adocao&&plano.pendentes>0?<Button onClick={conferir}>Conferir mudanças</Button>:<Button disabled={busy||acao==='guardar'&&!nome.trim()} onClick={executar}>{titulo}</Button>}</footer>
    </div>:!lista?(!msg&&<Carregando/>):<>
        {!lista.length&&<p>Ainda não há versões. Elas são guardadas a pedido e antes de restaurar ou adotar o futuro.</p>}
        {versao&&<div className="versoes"><div role="group" aria-label="Histórico">
            {lista.map(v=><button key={v.numero} aria-pressed={v.numero===numero} onClick={()=>escolher(v.numero)}>
                <strong>{v.numero} · {v.nome}</strong><span>{v.autor||'Pessoa removida'} · {data(v.data)}</span>
            </button>)}
        </div><Comparacao key={numero} {...{p,rpc,numero,busy}} restaurar={!leitor&&(()=>mudar('restaurar'))}/></div>}
        {!leitor&&!f&&<footer><Button disabled={busy} onClick={()=>{avisar('');mudar('guardar')}}>Guardar versão</Button></footer>}
    </>}
 </Modal>
}
