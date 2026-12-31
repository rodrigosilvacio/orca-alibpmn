import Gravacao from './Gravacao'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Carregando,Button,Modal,dialogo} from './ui'
import {limpar,trechos} from './trechos'
import {lerArquivo} from './documentos'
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
    const processo=new URLSearchParams(location.search).get('processo')
    const [base,definir]=useState()
    const voltar='/processo/'+encodeURIComponent(processo)
    const [lendo,ler]=useState(false)
    const selecionarAudio=useRef()
    const [audio,habilitar]=useState(false)
    const [gravando,ocuparAudio]=useState(false)
    const vinculo=useRef(null)
    const anexar=useRef(null)
    const [recusa,recusar]=useState('')
    const [exclusao,excluir]=useState(null),[registrada,registrar]=useState(false)
    const [texto,escrever]=useState(''),[ciencia,aceitar]=useState(false)
    const [lista,historico]=useState([]),[itens,mostrar]=useState([]),[atual,selecionar]=useState('')
    const [estado,avisar]=useState('Carregando textos…'),[busy,ocupar]=useState(false)
    // O próximo quadro pode chegar antes de o React reabilitar o fieldset.
    const devolverFoco=useRef(false)
    useLayoutEffect(()=>{
        if(!lendo&&!busy&&devolverFoco.current){
            devolverFoco.current=false
            anexar.current?.focus()
        }
    })
    const [escolhas,marcar]=useState({}),[nomes,renomear]=useState({})
    const conversa=lista.find(c=>c.id===atual)
    const falha='Não foi possível concluir. Confira a conexão e tente novamente.'
    async function carregar(id){
        const todas=await rpc('historico_conversas',{w})
        historico(todas)
        if(!id){mostrar([]);return []}
        registrar(await rpc('ciencia_conversa',{c:id,versao:'v2'}))
        const {data,error}=await db.from('conversation_items').select('*').eq('conversa',id)
        if(error)throw error
        mostrar(data)
        return data
    }
    useEffect(()=>{
        const inicio=processo?rpc('conferencia',{w,p:processo}).then(definir):carregar()
        inicio.then(()=>avisar('')).catch(()=>avisar(falha))
    },[])
    useEffect(()=>{
        if(!texto||busy&&processo)return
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
        const {data,error}=await db.functions.invoke('ali-processos-conversar',{body:{w,ciencia,aviso:'v2',...body}})
        if(error)throw error
        if(body.texto&&data.conversa&&vinculo.current){
            await db.functions.invoke('ali-processos-audio',{body:{w,acao:'vincular',i:vinculo.current,c:data.conversa}})
            vinculo.current=null
        }
        if(data.indisponivel)recusar(data.erro)
        return data
    }
    async function identificar(c=null){
        if(!c)try{trechos(limpar(texto))}catch(e){return avisar(e.message)}
        if(processo&&!c){
            avisar('Comparando a conversa com o processo. Você pode sair e voltar depois.')
            const r=await chamar({processo,texto})
            if(r.erro)return avisar(r.erro)
            escrever('')
            aceitar(false)
            if(r.outro){
                selecionar(r.conversa)
                await carregar(r.conversa)
                return avisar('A conversa também trata de outro processo. Selecione abaixo para criar um rascunho.')
            }
            if(r.total)return location.assign(voltar+'?vista=desenho')
            return avisar('A conversa não trouxe informações novas sobre este processo. Nada mudou.')
        }
        avisar('Lendo o texto para encontrar os processos.')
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
        vinculo.current=null
        escrever('');marcar({});aceitar(false);registrar(false);selecionar(id);avisar(recusa)
        executar(()=>carregar(id))
    }
    const aviso=!registrada&&<label className="ciencia"><input type="checkbox" checked={ciencia} onChange={e=>aceitar(e.target.checked)}/>Este texto será processado pela Anthropic, fora do Brasil. Posso usar este conteúdo, as pessoas envolvidas sabem disso e retirei dados pessoais desnecessários.</label>
    const rotulos={falha:'Falha',lendo:'Lendo texto',vazia:'Sem processo',encontrados:'Processos encontrados'}
    const perguntas=base?.notas.filter(n=>n.tipo==='pergunta'&&!n.resolvida)??[]
    const titulo=base&&!perguntas.length?'Trazer nova conversa':'Trazer respostas'
    return <main className="conversa">
        <header className="titulo-lista"><div>
            <h1>{processo?titulo:'Usar conversa ou documento'}</h1>
            {processo&&base&&<p>{base.nomeProcesso}</p>}
        </div>
        {processo&&<a href={voltar}>Voltar para Hoje</a>}</header>
        {processo?base?.proposta&&<p>Há mudanças a decidir em Hoje.</p>:<ol>{['Texto','Processos encontrados','Conferir'].map((s,k)=><li key={s} aria-current={k===(atual?1:0)?'step':undefined}>{k+1}. {s}</li>)}</ol>}
        {estado.startsWith('Carregando')?<Carregando/>:<p role="status" aria-live="polite">{estado}</p>}
        {disponivel===false&&<p>Serviço indisponível. Tente novamente mais tarde.</p>}
        <fieldset disabled={busy||lendo||!!processo&&(!base||!!base.proposta)}>
        {!gravando&&processo&&base&&!atual&&<section className="perguntas-respostas"><h2>Perguntas para a área</h2>
            {perguntas.map(n=><p key={n.id}>{n.texto}</p>)}
            {!perguntas.length&&<p>Não há perguntas em aberto. Traga novidades para comparar com o processo.</p>}
        </section>}
        {!atual?<section>
            <Gravacao selecionar={selecionarAudio} anexar={anexar} habilitar={habilitar} key={w} db={db} w={w} texto={texto} ocupar={ocuparAudio} vinculo={vinculo} preencher={t=>{escrever(t);aceitar(false);avisar('')}}/>
            {!gravando&&<><label>Texto para revisão<textarea disabled={gravando} className="transcricao" value={texto} onChange={ev=>{escrever(ev.target.value);aceitar(false);avisar('')}} placeholder="Cole uma transcrição, ata ou procedimento."/></label>
            <div className="alternativa">{!audio&&<button disabled={gravando} ref={anexar} className="link" onClick={()=>document.getElementById('arquivo-conversa').click()}><Paperclip size={16}/>Usar arquivo</button>}
            {!audio&&<small>Word (.docx), PDF com texto, TXT, MD, VTT ou SRT · Até 10 MB</small>}<input hidden id="arquivo-conversa" aria-label={audio?'Arquivo de texto, documento ou áudio':'Arquivo de texto ou documento'} type="file" accept={'.txt,.md,.vtt,.srt,.docx,.pdf'+(audio?',.mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac':'')} onChange={async ev=>{
                const f=ev.target.files[0];ev.target.value=''
                if(f&&audio&&!/[.](txt|md|srt|vtt|pdf|docx)$/i.test(f.name))return selecionarAudio.current(f)
                if(!f||texto&&!await dialogo('Substituir texto?', 'O arquivo substituirá o texto que você digitou.', 'Substituir',undefined,150,'Cancelar',anexar.current))return
                ler(true);avisar('Lendo o arquivo no seu computador.')
                try{
                    const {texto,imagens}=await lerArquivo(f)
                    vinculo.current=null
                    escrever(texto);aceitar(false)
                    const aviso=imagens===1?'1 imagem não foi lida. Se for importante, descreva-a no texto.':
                        imagens?imagens+' imagens não foram lidas. Se forem importantes, descreva-as no texto.':''
                    avisar('Confira o texto antes de enviar. '+aviso)
                }catch(e){avisar(e.message)}
                finally{devolverFoco.current=true;ler(false)}
            }}/>
            <small>{Array.from(texto).length.toLocaleString('pt-BR')} caracteres · De 200 a 120.000 · Texto guardado por até 180 dias</small></div>
            {aviso}<Button v={gravando||!ciencia?'outline':'default'} disabled={gravando||(!registrada&&!ciencia)||!disponivel||!!recusa} onClick={()=>executar(()=>identificar())}>{processo?'Comparar com Hoje':'Encontrar processos'}</Button></>}
        </section>:<section>

            {conversa?.outros&&<p>Há outros processos. Divida o texto para encontrar os demais.</p>}
            {conversa?.processo?<a href={'/processo/'+conversa.processo}>Ver processo em Hoje</a>:conversa?.situacao==='vazia'&&<p>Não encontramos um processo neste texto. Descreva quem faz o quê e em que ordem.</p>}
            {conversa?.situacao==='lendo'&&<p>Lendo o texto para encontrar os processos.</p>}
            {conversa&&<details><summary>Texto enviado</summary><p>{conversa.texto}</p></details>}
            {itens.map(i=><article key={i.id}>
                {i.processo?<a href={'/processo/'+i.processo}>Conferir {i.nome}</a>:i.situacao==='criado'?<p>Processo excluído</p>:i.situacao==='gerando'?<p>Montando o rascunho de {i.nome}.</p>:<>
                    <div className="escolha"><input aria-label={'Selecionar '+i.nome} type="checkbox" checked={!!escolhas[i.id]} onChange={e=>marcar({...escolhas,[i.id]:e.target.checked})}/>
                    <input aria-label="Nome do processo" maxLength={150} readOnly={i.situacao==='converter'} value={nomes[i.id]??i.nome} onChange={e=>renomear({...nomes,[i.id]:e.target.value})}/></div>
                    {i.situacao==='falha'&&!recusa&&<p>Falha ao gerar. Selecione para tentar novamente.</p>}
                </>}
                <p>{i.resumo}</p><blockquote><strong>Trecho do texto</strong><br/>{i.trecho}</blockquote>
            </article>)}
            {conversa?.situacao==='falha'&&!recusa&&<><p>Não foi possível concluir. Seu texto está guardado. Tente novamente.</p>{aviso}<Button disabled={(!registrada&&!ciencia)||!disponivel||!!recusa} onClick={()=>executar(()=>identificar(atual))}>Tentar novamente</Button></>}
            {itens.some(i=>escolhas[i.id])&&<>{aviso}<Button disabled={(!registrada&&!ciencia)||!disponivel||!!recusa||itens.some(i=>escolhas[i.id]&&!(nomes[i.id]??i.nome).trim())} onClick={()=>executar(gerar)}>Gerar rascunhos</Button></>}
            <div className="alternativa"><Button v="link" onClick={ev=>{abrir('',ev.currentTarget);escrever(conversa?.texto||'')}}>Ajustar texto</Button>
            <Button v="link" onClick={ev=>abrir('',ev.currentTarget)}>Novo texto</Button></div>
        </section>}
        {!gravando&&!processo&&<div className="anteriores"><h2>Textos anteriores</h2>
        {!lista.length&&<p>Nenhum texto guardado.</p>}
        {lista.map(c=><article key={c.id}>
            <button disabled={gravando} className="link" onClick={ev=>abrir(c.id,ev.currentTarget)}>{new Date(c.criado).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})} · {c.processo?'Respostas':rotulos[c.situacao]}</button>
            <p>{c.texto.slice(0,100)}…</p>
            <Button v="outline" onClick={ev=>excluir({id:c.id,origem:ev.currentTarget})}>Excluir texto</Button>
        </article>)}
        </div>}</fieldset>
        {exclusao&&<Modal mostrarFechar={false} titulo="Excluir texto?" origem={exclusao.origem} fechar={()=>excluir(null)}>
            <p>O texto será apagado definitivamente. Os processos e as anotações serão mantidos.</p>
            <form onSubmit={ev=>{
                ev.preventDefault()
                const trechos=ev.currentTarget.elements.trechos.checked
                const c=exclusao.id
                excluir(null)
                executar(async()=>{
                    await rpc('apagar_conversa',{c,trechos})
                    if(atual===c){selecionar('');registrar(false);aceitar(false)}
                    await carregar(atual===c?'':atual);avisar('Texto excluído.')
                })
            }}>
                <label className="ciencia"><input name="trechos" type="checkbox"/>Apagar também os trechos dos processos</label>
                <footer><Button v="outline" onClick={()=>excluir(null)}>Cancelar</Button>
                <Button type="submit" v="destructive">Excluir definitivamente</Button></footer>
            </form>
        </Modal>}
    </main>
}
