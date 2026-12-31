import {compararPrazo} from './resultados'
import {useEffect,useRef,useState} from 'react'
import {Carregando,Card,Button} from './ui'
import {medidas,resumo,desatualizada} from './resumoSimulacao'
import {preencher} from './modeloSimulacao'

export default function Simulacao(props){
    const {rpc,revisao}=props
    if(rpc&&!revisao.pronto)return <main className="entrega"><h1>Quanto melhora?</h1>
        {revisao.pronto===null?<p role="alert">Não foi possível carregar as premissas. <Button v="outline" onClick={revisao.carregar}>Tentar novamente</Button></p>:<Carregando/>}</main>
    return <Estimativa {...props}/>
}
function Estimativa({processo:h,revisao,rpc,leitor,seguir,proxima,ver,atualizarSim}){
    const {simulacao:s,futuro:f,analise}=revisao.dados
    const editor=!!rpc&&!leitor
    const custos=useRef(new Map())
    const frequencia=analise?.respostas?.[0]
    const volume=s?.resultado?.volume??([100,63,4,1][frequencia]||100)
    const [base,salvar]=useState(s),[campos,alterar]=useState(s?.premissas||{})
    const [cenario,testar]=useState(null),[tempos,preencherTempo]=useState({})
    const [dados,mostrar]=useState({}),[valido,manter]=useState(null)
    const [aviso,avisar]=useState(''),[gravando,ocupar]=useState(false)
    const [calculando,aguardar]=useState(true)
    const calculado=useRef(null)
    const valores=cenario?.campos||campos
    const d={volume,horas:8},invalidos=Object.create(null)
    for(const [k,v] of Object.entries(valores)){
        if((k.startsWith('custo:')||k.startsWith('chance:'))&&v==='')continue
        const numero=/^\d+([.,]\d+)?$/.test(v)?Number(String(v).replace(',','.')):NaN
        const zero=k.startsWith('custo:')||k.startsWith('chance:')
        const inteiro=k==='volume'||k.startsWith('Hoje:')||k.startsWith('Futuro:')
        if(v===''||!Number.isFinite(numero)||numero<0||(!zero&&!numero)||inteiro&&!Number.isSafeInteger(numero)||k==='horas'&&numero>24||k.startsWith('chance:')&&numero>100)
            invalidos[k]=inteiro?'Use um número inteiro maior que zero.':k==='horas'?'Informe até 24 horas, acima de zero.':zero&&k.startsWith('chance:')?'Informe de 0 a 100.':'Use um valor positivo ou zero.'
        else d[k]=numero
    }
    const {modelos=[],erros={},erro}=dados
    const faltas=modelos.flatMap(m=>m.faltas.map(n=>({...n,lado:m.lado})))
    // Uma atividade preservada nos dois desenhos usa um único campo de preenchimento.
    const chaveTempo=n=>n.id+'·'+n.nome
    const unicas=[...new Map(faltas.map(n=>[chaveTempo(n),n])).values()]
    const vazio=modelos.length&&modelos.every(m=>m.nos.every(n=>n.min==null))
    const invalido=Object.keys(invalidos).length||Object.keys(erros).length||erro||calculando
    const sujo=JSON.stringify(campos)!==JSON.stringify(base?.premissas||{})
    const revisoes=JSON.stringify([h.revision,f?.id,f?.revision])
    const entrada=JSON.stringify({d,xmls:{Hoje:h.bpmn_xml,Futuro:f?.bpmn_xml}})
    useEffect(()=>{
        if(Object.keys(invalidos).length){aguardar(false);return}
        aguardar(true)
        const worker=new Worker(new URL('./simular.worker.js',import.meta.url),{type:'module'})
        const timer=setTimeout(()=>worker.postMessage(JSON.parse(entrada)),100)
        worker.onerror=()=>{aguardar(false);mostrar({erro:'Falha ao calcular. Recarregue a página.'})}
        worker.onmessage=({data})=>{
            mostrar(data)
            aguardar(false)
            if(data.resultados?.length){
                manter({...data,d})
                if(calculado.current!==revisoes&&editor&&!cenario&&!sujo&&(!base||desatualizada(base,h,f))&&data.modelos.some(m=>m.nos.some(n=>n.min!=null)))
                    void gravar(data,d)
            }
            calculado.current=revisoes
        }
        return ()=>{clearTimeout(timer);worker.terminate()}
    },[entrada,revisoes,JSON.stringify(invalidos)])
    const funcoes=[...new Set(modelos.flatMap(m=>m.nos.map(n=>n.funcao).filter(Boolean)))]
    const decisoes=[...new Map(modelos.flatMap(m=>m.nos.filter(n=>n.saidas.length>1&&n.tipo!=='paralelo').map(n=>[n.saidas.map(s=>s.id).join('|'),n]))).values()]
    const removida=Object.keys(valores).some(k=>k.startsWith('chance:')&&!decisoes.some(n=>n.saidas.some(s=>'chance:'+s.id===k)))
    async function gravar(data,usados,versao=base?.versao||0){
        ocupar(true)
        try{
            const linhas=[],pendentes=[]
            const anotar=(k,n,padrao)=>linhas.push(n+' — '+(usados[k]??padrao)+(valores[k]==null||valores[k]===''?' (assumido)':' (informado)'))
            anotar('volume','Casos por mês',volume)
            anotar('horas','Horas úteis por dia',8)
            for(const m of data.modelos){
                if(m.nos.some(n=>n.atividade&&!n.funcao))pendentes.push('Quem responde pelas etapas sem função em '+m.lado+'?')
                for(const nome of new Set(m.nos.map(n=>n.funcao).filter(Boolean))){
                    anotar(m.lado+':'+nome,m.lado+' · pessoas em '+nome,1)
                    if(usados['custo:'+nome]==null)pendentes.push('Qual é o custo por hora de '+nome+'?')
                    else anotar('custo:'+nome,nome+' · reais por hora')
                }
                for(const n of m.nos)if(n.saidas.length>1&&n.tipo!=='paralelo')for(const x of n.saidas)
                    anotar('chance:'+x.id,n.nome+' · '+x.nome+' (%)',Number(x.chance.toFixed(2)))
                for(const n of m.faltas)pendentes.push('Quanto tempo leva '+n.nome+' em '+m.lado+'?')
            }
            const r={volume:usados.volume,linhas:[...new Set(linhas)],pendentes:[...new Set(pendentes)],resultados:data.resultados,horas:usados.horas}
            const salvo=await rpc('simular',{p:h.id,h:h.revision,i:f?.id??null,f:f?.revision??null,v:versao,d:valores,r})
            salvar(salvo);alterar(valores);testar(null);avisar('')
            await revisao.carregar()
        }catch(e){avisar(e.message.includes('conflito')?'Outra pessoa alterou as premissas.':e.message.includes('desenho')?'O desenho mudou. Recarregue antes de salvar.':'Não foi possível salvar. Confira a conexão e tente novamente.')}
        finally{ocupar(false)}
    }
    async function registrar(){
        ocupar(true)
        try{
            for(const [lado,p] of Object.entries({Futuro:f,Hoje:h})){
                const itens=faltas.filter(n=>n.lado===lado&&tempos[chaveTempo(n)])
                if(!itens.length)continue
                const xml=await preencher(p.bpmn_xml,Object.fromEntries(itens.map(n=>[n.id,tempos[chaveTempo(n)].replace(',','.')])))
                const revision=await rpc('save_process',{i:p.id,r:p.revision,x:xml})
                atualizarSim({...p,bpmn_xml:xml,revision})
                if(lado==='Futuro'&&!faltas.some(n=>n.lado==='Hoje'&&tempos[chaveTempo(n)]))await revisao.carregar()
            }
            avisar('')
        }catch(e){avisar(e.message.includes('conflito')?'O desenho mudou. Recarregue antes de salvar.':'Não foi possível salvar os tempos. Confira a conexão e tente novamente.')}
        finally{ocupar(false)}
    }
    function campo(k,n,padrao){
        const assumido=valores[k]==null||valores[k]===''
        return <label key={k}>{n}
            <input inputMode="decimal" ref={el=>{if(k.startsWith('custo:'))custos.current.set(k,el)}} aria-label={n} disabled={gravando||!!vazio||(!editor&&!cenario)||!!cenario&&(k==='horas'||/^(custo|chance):/.test(k))}
                value={valores[k]??padrao} aria-invalid={!!invalidos[k]} aria-describedby={'valor-'+encodeURIComponent(k)} onChange={ev=>{
                    const novos={...valores,[k]:ev.target.value}
                    if(cenario)testar({...cenario,campos:novos,fator:k==='volume'?null:cenario.fator})
                    else alterar(novos)
                }}/>
            <small id={'valor-'+encodeURIComponent(k)}>{invalidos[k]||(cenario&&k==='volume'?'No cenário · Gravado: '+(campos.volume??volume):assumido?(padrao===''?'Não informado':'Assumido'+(k==='volume'&&frequencia?' de Sugestões':'')):'Informado')}</small>
        </label>
    }
    const r=valido?.resultados
    const faltando=faltas.length>0
    const faltaCusto=r?.some(x=>x.custo==null)
    const problema=aviso.startsWith('Outra')
    const usar=()=>gravar(dados,d)
    const acao=editor&&!vazio&&!erro&&(sujo||cenario||!base||aviso&&!aviso.includes('desenho'))
    const tempoInvalido=t=>t&&!/^\d+([.,]\d+)?$/.test(t)
    const temTempo=Object.values(tempos).some(Boolean)
    return <main className="entrega simulacao">
        <h1>Quanto melhora?</h1>
        {base&&desatualizada(base,h,f)&&<p>Simulação anterior · Hoje na revisão {base.hoje}{base.futuro&&" · Futuro na revisão "+base.futuro}</p>}
        <p role="status">{erro||(!modelos.length?'Preparando estimativa…':vazio?'Informe o tempo das etapas para estimar. Comece pelas que mais se repetem.':r&&resumo(r,valido.d.horas))}</p>
        {aviso&&<div className="nota" role="alert">{aviso}
            {(problema||aviso.includes('Recarregue'))&&<Button v="outline" onClick={()=>location.reload()}>Recarregar</Button>}
            {problema&&<Button v="outline" disabled={!!invalido||gravando} onClick={async()=>{
                try{const nova=await rpc('conferencia',{p:h.id,w:h.workspace_id});await gravar(dados,d,nova.simulacao.versao)}
                catch{avisar('Confira a conexão e tente novamente.')}
            }}>Manter minhas premissas</Button>}</div>}
        {r&&revisao.dados.metas?.some(m=>m.prazo)&&<p>{compararPrazo(revisao.dados.metas.find(m=>m.prazo),r,valido.d.horas)}</p>}
        {erro&&<Button onClick={()=>ver(dados.lado||'Hoje')}>Ir para {dados.lado||'Hoje'}</Button>}
        {!!modelos.length&&<div className="grade-sim"><div>
            {!erro&&!vazio&&r&&<>
                <Card titulo={cenario?'E se: volume '+(cenario.fator?String(cenario.fator).replace('.',',')+'x':d.volume+' casos'):'Estimativa mensal'}
                    descricao={faltando?'Parcial: '+(unicas.length===1?'falta 1 tempo':'faltam '+unicas.length+' tempos'):calculando?'Atualizando…':invalido?'Último resultado válido':!f?'Crie o futuro para comparar.':null}>
                    {medidas(r,valido.d.horas).map(l=><div className="medida" key={l.nome}>
                        <details><summary>{l.nome}</summary><p>{l.como}</p></details>
                        <div><small>Hoje</small><strong>{l.hoje}</strong></div>
                        {l.futuro&&<><div><small>Futuro</small><strong>{l.futuro}</strong></div><span>{l.delta}</span></>}
                    </div>)}
                    <details><summary>Como calculamos</summary><p>Os casos chegam em horários variados ao longo de 21 dias úteis. Cada função atende em ordem de chegada. Usamos tempos fixos, o que pode reduzir a fila estimada.</p></details>
                    <p>Estimativa com as premissas indicadas. Não é medição.</p>
                    {r.some(x=>x.limitado)&&<p>Usamos menos casos para manter a resposta rápida.</p>}
                </Card>
                {funcoes.length>0&&<Card titulo="Ocupação por função"><div className="lados">
                    {r.map((x,i)=><div key={i}><h3>{i?'Futuro':'Hoje'}</h3>{x.funcoes.map(g=><div key={g.nome}>
                        <div className="taxa" tabIndex={0}>{g.nome}<strong>{Math.round(g.ocupacao)}%</strong></div>
                        <div aria-hidden="true" className="barra-carga"><div className={g.ocupacao>=85?'atencao':''} style={{width:Math.min(100,g.ocupacao)+'%'}}/></div>
                        {g.gargalo&&<><p>Gargalo em {g.etapa}. {g.ocupacao>=100&&g.nome+' recebe mais trabalho do que consegue fazer. A fila cresce sem parar. Seriam necessárias '+g.necessarias+' pessoas.'}</p>
                        <button className="link" aria-label={'Ver no desenho de '+(i?'Futuro':'Hoje')+' · '+g.etapa} onClick={()=>ver(i?'Futuro':'Hoje',g.id)}>Ver no desenho</button></>}
                    </div>)}</div>)}
                </div></Card>}
            </>}
            {faltando&&<Card titulo="Tempos que faltam" descricao="Em minutos, nas mesmas propriedades do desenho.">
                {unicas.map(n=><label key={chaveTempo(n)}>{faltas.filter(x=>chaveTempo(x)===chaveTempo(n)).map(x=>x.lado).join(' e ')} · {n.nome}
                    {editor&&!cenario&&<input inputMode="decimal" value={tempos[chaveTempo(n)]||''} onChange={ev=>preencherTempo({...tempos,[chaveTempo(n)]:ev.target.value})}/>}{tempoInvalido(tempos[chaveTempo(n)])&&<small role="alert">Informe os minutos, por exemplo 30.</small>}</label>)}
                {editor&&!cenario&&<Button v={sujo||erro?'outline':'default'} disabled={!temTempo||gravando||sujo||Object.values(tempos).some(tempoInvalido)} onClick={registrar}>Salvar tempos</Button>}
            </Card>}
            {[...new Set(modelos.flatMap(m=>m.avisos))].map(a=><p key={a}>{a}</p>)}
            {!f&&!erro&&<Button v="outline" onClick={()=>ver('Futuro')}>Ir para Futuro</Button>}
        </div>
        <div>
            {!erro&&!vazio&&<Card titulo="E se?" descricao="Teste outro volume ou mude as pessoas sem gravar."><div className="bar">
                {[1,1.5,2].map(fator=><Button key={fator} v="outline" disabled={gravando||sujo||!!aviso} aria-pressed={cenario?cenario.fator===fator:fator===1}
                    onClick={()=>testar({fator,campos:{...(cenario?.campos??campos),volume:Math.round((campos.volume??volume)*fator)}})}>{String(fator).replace('.',',')}x</Button>)}
            </div></Card>}
            <Card titulo="Premissas" descricao={gravando?'Salvando…':cenario?'Cenário temporário':sujo?'Alterações ainda não salvas':base?'Salva em '+new Date(base.data).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):editor?'Ajuste os valores para o seu processo.':'Consulta sem gravação.'}>
                <div className="lados">{campo('volume','Casos por mês',volume)}{campo('horas','Horas úteis por dia',8)}</div>
                {funcoes.map(nome=><fieldset key={nome}><legend>{nome}</legend><div className="lados">
                    {campo('custo:'+nome,'Custo por hora (R$)','')}
                    {modelos.filter(m=>m.nos.some(n=>n.funcao===nome)).map(m=>campo(m.lado+':'+nome,'Pessoas · '+m.lado,1))}
                </div></fieldset>)}
                {decisoes.map(n=><fieldset key={n.id}><legend>{n.nome}</legend>
                    {n.saidas.map(x=>campo('chance:'+x.id,x.nome+' (%)',Number((100/n.saidas.length).toFixed(2))))}
                    {erros[n.id]&&<p role="alert">{erros[n.id]}</p>}</fieldset>)}
                {removida&&<p>Uma ligação foi removida. Ignoramos a chance anterior.</p>}
                <div className="bar">
                {acao&&!problema&&<Button v={faltando&&!sujo&&!cenario?'outline':'default'} disabled={!!invalido||gravando||!!vazio} onClick={usar}>{cenario?'Adotar cenário':'Salvar premissas'}</Button>}
                {cenario&&<Button v="outline" disabled={gravando} onClick={()=>testar(null)}>Descartar</Button>}
                </div>
            </Card>
            {editor&&faltaCusto&&!faltando&&!acao&&funcoes.some(nome=>d['custo:'+nome]==null)&&<Button onClick={()=>custos.current.get('custo:'+funcoes.find(nome=>d['custo:'+nome]==null))?.focus()}>Preencher custo</Button>}
            <Button v={acao||cenario||faltando||editor&&faltaCusto||erro||invalido?'outline':'default'} onClick={seguir}>Ir para {proxima}</Button>
        </div></div>}
    </main>
}
