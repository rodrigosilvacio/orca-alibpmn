import {useEffect,useRef,useState} from 'react'
import {Button,Modal,dialogo} from './ui'
import {limpar,trechos} from './trechos'
import {Paperclip} from 'lucide-react'

function converter(item){
    return new Promise((ok,falhar)=>{
        const worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'})
        worker.onmessage=({data})=>{worker.terminate();if(data.xml)ok(data.xml);else falhar(Error())}
        worker.onerror=()=>{worker.terminate();falhar(Error())}
        worker.postMessage(item)
    })
}
export default function Conversa({db,rpc,w,disponivel}){
    const anexar=useRef(null)
    const [recusa,recusar]=useState('')
    const [exclusao,excluir]=useState(null),[registrada,registrar]=useState(false)
    const [texto,escrever]=useState(''),[ciencia,aceitar]=useState(false)
    const [lista,historico]=useState([]),[itens,mostrar]=useState([]),[atual,selecionar]=useState('')
    const [estado,avisar]=useState('Carregando conversas…'),[busy,ocupar]=useState(false)
    const [escolhas,marcar]=useState({}),[nomes,renomear]=useState({})
    const conversa=lista.find(c=>c.id===atual)
    const falha='Não foi possível concluir. Confira a conexão e tente novamente.'
    async function carregar(id){
        const todas=await rpc('historico_conversas',{w})
        historico(todas)
        if(!id){mostrar([]);return []}
        registrar(await rpc('ciencia_conversa',{c:id}))
        const {data,error}=await db.from('conversation_items').select('*').eq('conversa',id)
        if(error)throw error
        mostrar(data)
        return data
    }
    useEffect(()=>{carregar().then(()=>avisar('')).catch(()=>avisar(falha))},[])
    useEffect(()=>{
        if(!texto||busy)return
        function prevenir(ev){ev.preventDefault();ev.returnValue=''}
        addEventListener('beforeunload',prevenir)
        return ()=>removeEventListener('beforeunload',prevenir)
    },[texto,busy])
    useEffect(()=>{
        if(busy||(!lista.some(c=>c.situacao==='lendo')&&!itens.some(i=>i.situacao==='gerando')))return
        const timer=setTimeout(()=>carregar(atual).catch(()=>avisar(falha)),5000)
        return ()=>clearTimeout(timer)
    },[lista,itens,busy,atual])
    async function executar(fn){
        if(busy)return
        ocupar(true)
        try{await fn()}catch{avisar(falha)}finally{ocupar(false)}
    }
    async function chamar(body){
        const {data,error}=await db.functions.invoke('ali-processos-conversar',{body:{w,ciencia,...body}})
        if(error)throw error
        if(data.indisponivel)recusar(data.erro)
        return data
    }
    async function identificar(c=null){
        if(!c)try{trechos(limpar(texto))}catch(e){return avisar(e.message)}
        avisar('Lendo a conversa para encontrar os processos.')
        const r=await chamar(c?{c}:{texto})
        if(r.conversa){
            escrever('');selecionar(r.conversa);marcar({});aceitar(false)
            await carregar(r.conversa)
        }
        avisar(r.erro||'Leitura concluída. Selecione os processos para gerar os rascunhos.')
    }
    async function gerar(){
        const criados=[]
        for(const item of itens.filter(i=>escolhas[i.id])){
            const nome=nomes[item.id]??item.nome
            avisar('Montando o rascunho de '+nome+'. Você pode sair e voltar depois.')
            let pronto=item
            if(item.situacao!=='converter'){
                const r=await chamar({c:atual,i:item.id,nome})
                const novos=await carregar(atual)
                if(r.erro)return avisar(r.erro)
                pronto=novos.find(i=>i.id===item.id)
            }
            const x=await converter(pronto)
            const id=await rpc('gravar_rascunho',{i:item.id,x})
            criados.push(id)
            marcar(old=>({...old,[item.id]:false}))
            await carregar(atual)
        }
        aceitar(false)
        avisar('Rascunhos salvos. Abra cada processo para conferir.')
        if(criados.length===1&&criados[0])location.assign('/processo/'+criados[0])
    }
    async function abrir(id,origem){
        if(texto&&!await dialogo('Descartar texto?', 'O texto que você ainda não enviou será perdido.', 'Descartar',undefined,150,'Cancelar',origem))return
        escrever('');marcar({});aceitar(false);registrar(false);selecionar(id);avisar(recusa)
        executar(()=>carregar(id))
    }
    const aviso=!registrada&&<label className="ciencia"><input type="checkbox" checked={ciencia} onChange={e=>aceitar(e.target.checked)}/>Este texto será processado pela Anthropic, fora do Brasil. Os participantes sabem desse uso e retirei dados pessoais desnecessários.</label>
    const rotulos={falha:'Falha',lendo:'Lendo conversa',vazia:'Sem processo',encontrados:'Processos encontrados'}
    return <main className="conversa">
        <header className="titulo-lista"><h1>Usar uma conversa</h1></header>
        <ol>{['Conversa','Processos encontrados','Conferir'].map((s,k)=><li key={s} aria-current={k===(atual?1:0)?'step':undefined}>{k+1}. {s}</li>)}</ol>
        <p role="status" aria-live="polite">{estado}</p>
        {disponivel===false&&<p>Serviço indisponível. Tente novamente mais tarde.</p>}
        <fieldset disabled={busy}>
        {!atual?<section>
            <label>Texto da reunião<textarea className="transcricao" value={texto} onChange={ev=>{escrever(ev.target.value);aceitar(false)}} placeholder="Cole aqui a transcrição, a ata ou suas anotações da reunião."/></label>
            <div className="alternativa"><button ref={anexar} className="link" onClick={()=>document.getElementById('arquivo-conversa').click()}><Paperclip size={16}/>Usar arquivo</button>
            <small>TXT, MD, VTT ou SRT</small><input hidden id="arquivo-conversa" aria-label="Arquivo da conversa" type="file" accept=".txt,.md,.vtt,.srt" onChange={async ev=>{
                const f=ev.target.files[0];ev.target.value=''
                if(!f||texto&&!await dialogo('Substituir texto?', 'O arquivo substituirá o texto que você digitou.', 'Substituir',undefined,150,'Cancelar',anexar.current))return
                try{escrever(limpar(await f.text(),f.name));aceitar(false);avisar('Confira o texto antes de enviar.')}catch(e){avisar(e.message)}
            }}/>
            <small>{Array.from(texto).length.toLocaleString('pt-BR')} caracteres · De 200 a 120.000 · Guarda por 180 dias</small></div>
            {aviso}<Button disabled={(!registrada&&!ciencia)||!disponivel||!!recusa} onClick={()=>executar(()=>identificar())}>Encontrar processos</Button>
        </section>:<section>
            <h2>Processos encontrados</h2>
            {conversa?.outros&&<p>Há outros processos. Divida a conversa para encontrar os demais.</p>}
            {conversa?.situacao==='vazia'&&<p>Não encontramos um processo neste texto. Descreva quem faz o quê e em que ordem.</p>}
            {conversa?.situacao==='lendo'&&<p>Lendo a conversa para encontrar os processos.</p>}
            {conversa&&<details><summary>Texto enviado</summary><p>{conversa.texto}</p></details>}
            {itens.map(i=><article key={i.id}>
                {i.processo?<a href={'/processo/'+i.processo}>Conferir {i.nome}</a>:i.situacao==='criado'?<p>Processo excluído</p>:i.situacao==='gerando'?<p>Montando o rascunho de {i.nome}.</p>:<>
                    <div className="escolha"><input aria-label={'Selecionar '+i.nome} type="checkbox" checked={!!escolhas[i.id]} onChange={e=>marcar({...escolhas,[i.id]:e.target.checked})}/>
                    <input aria-label="Nome do processo" maxLength={150} readOnly={i.situacao==='converter'} value={nomes[i.id]??i.nome} onChange={e=>renomear({...nomes,[i.id]:e.target.value})}/></div>
                    {i.situacao==='falha'&&!recusa&&<p>Falha ao gerar. Selecione para tentar novamente.</p>}
                </>}
                <p>{i.resumo}</p><blockquote><strong>Trecho da conversa</strong><br/>{i.trecho}</blockquote>
            </article>)}
            {conversa?.situacao==='falha'&&!recusa&&<><p>Não foi possível concluir. Sua conversa está guardada. Tente novamente.</p>{aviso}<Button disabled={(!registrada&&!ciencia)||!disponivel||!!recusa} onClick={()=>executar(()=>identificar(atual))}>Tentar novamente</Button></>}
            {itens.some(i=>escolhas[i.id])&&<>{aviso}<Button disabled={(!registrada&&!ciencia)||!disponivel||!!recusa||itens.some(i=>escolhas[i.id]&&!(nomes[i.id]??i.nome).trim())} onClick={()=>executar(gerar)}>Gerar rascunhos</Button></>}
            <div className="alternativa"><Button v="link" onClick={ev=>{abrir('',ev.currentTarget);escrever(conversa?.texto||'')}}>Ajustar texto</Button>
            <Button v="link" onClick={ev=>abrir('',ev.currentTarget)}>Nova conversa</Button></div>
        </section>}
        <div className="anteriores"><h2>Conversas anteriores</h2>
        {!lista.length&&<p>Nenhuma conversa guardada.</p>}
        {lista.map(c=><article key={c.id}>
            <button className="link" onClick={ev=>abrir(c.id,ev.currentTarget)}>{new Date(c.criado).toLocaleString('pt-BR')} · {rotulos[c.situacao]}</button>
            <p>{c.texto.slice(0,100)}…</p>
            <Button v="outline" onClick={ev=>excluir({id:c.id,origem:ev.currentTarget})}>Excluir conversa</Button>
        </article>)}
        </div></fieldset>
        {exclusao&&<Modal mostrarFechar={false} titulo="Excluir conversa?" origem={exclusao.origem} fechar={()=>excluir(null)}>
            <p>O texto será apagado definitivamente. Os processos e as anotações serão mantidos.</p>
            <form onSubmit={ev=>{
                ev.preventDefault()
                const trechos=ev.currentTarget.elements.trechos.checked
                const c=exclusao.id
                excluir(null)
                executar(async()=>{
                    await rpc('apagar_conversa',{c,trechos})
                    if(atual===c){selecionar('');registrar(false);aceitar(false)}
                    await carregar(atual===c?'':atual);avisar('Conversa excluída.')
                })
            }}>
                <Button v="outline" onClick={()=>excluir(null)}>Cancelar</Button>
                <label className="ciencia"><input name="trechos" type="checkbox"/>Apagar também os trechos dos processos</label>
                <Button type="submit" v="destructive">Excluir definitivamente</Button>
            </form>
        </Modal>}
    </main>
}
