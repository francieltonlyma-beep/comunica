import {settlement} from './dayReview.js'
import {useEffect} from 'react'
import {onSnapshot} from 'firebase/firestore'
import {useState} from 'react'
import {doc,setDoc,serverTimestamp} from 'firebase/firestore'
import {root,dateBR,download,ranges} from './peopleKit.js'
import {useRows,useTask,create} from './peopleData.js'
import './peopleKit.css'

function Item({ctx,row,receipt}){
  const [answer,choose]=useState('')
  const [print,setPrint]=useState(false)
  const task=useTask()
  const course=row.kind==='Curso'
  const action=course?'Concluir curso':row.kind==='Benefício'?'Solicitar benefício':'Confirmar leitura'
  return <article>
    <small>{row.kind} · {row.due?'Até '+dateBR(row.due):'Sem vencimento'}</small>
    <h3>{row.title}</h3><p className="whitespace-pre-wrap">{row.body}</p>
    {row.file&&<button type="button" onClick={()=>download(row.file,'documento.pdf')}>Baixar PDF</button>}
    {course&&!receipt&&<label>{row.question}<input value={answer} onChange={e=>choose(e.target.value)} placeholder="Resposta curta"/></label>}
    {receipt?<p role="status">{course?'Curso concluído':row.kind==='Benefício'?receipt.status:'Leitura confirmada'}</p>:
      <button className="cta" type="button" disabled={task.busy} onClick={()=>task.run(async()=>{
        if(course&&answer.trim().toLowerCase()!==row.answer.trim().toLowerCase())throw Error('Revise a aula e tente novamente.')
        await setDoc(doc(ctx.db,...root(ctx.company),'peopleReceipts',row.id+'_'+ctx.uid),{author:ctx.uid,item:row.id,status:'Recebido',at:serverTimestamp()})
      })}>{action}</button>}
    {task.error&&<p role="alert">{task.error}</p>}
    {course&&receipt&&<><button onClick={()=>setPrint(!print)}>Comprovante de conclusão</button>{print&&<><div className="pk-proof p-6">
      <h3>{ctx.companyName} · Formação interna</h3><p>{ctx.name} concluiu {row.title} em {receipt.at?.toDate().toLocaleDateString('pt-BR')}.</p><small>Registro {receipt.id}</small>
    </div><button onClick={()=>window.print()}>Imprimir comprovante</button></>}</>}
  </article>
}

function MyBalance({ctx:{db,company,uid,today}}){
  const [period,choose]=useState(()=>new Date(Date.parse(today.slice(0,7)+'-01T12:00:00Z')-86400000).toISOString().slice(0,7))
  const [state,set]=useState(null)
  useEffect(()=>{
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return
    return onSnapshot(doc(db,...root(company),'timePilotUsers',uid,'closures',period),{includeMetadataChanges:true},snapshot=>{
      if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return
      set({period,text:settlement(snapshot.data())||'Sem fechamento confirmado para este mês.'})
    },()=>set({period,text:'Não foi possível consultar seu fechamento.'}))
  },[db,company,uid,period])
  return <article><label>Meu ponto · competência<input type="month" value={period} max={today.slice(0,7)} onChange={e=>choose(e.target.value)}/></label>
    <p role="status">{!period?'Escolha o mês':state?.period===period?state.text:'Aguardando o servidor…'}</p>
    <small>Movimento do mês, sem incluir saldos anteriores.</small></article>
}

function PortalBody({ctx}){
  const published=useRows(ctx,'peopleLibrary','audience','all')
  const privateRows=useRows(ctx,'peopleLibrary','audience',ctx.uid)
  const requests=useRows(ctx,'peopleRequests','author',ctx.uid)
  const receipts=useRows(ctx,'peopleReceipts','author',ctx.uid)
  const [page,select]=useState('Solicitações')
  const [kind,setKind]=useState('Férias')
  const task=useTask()
  const items=[...(published.rows||[]),...(privateRows.rows||[])].filter(r=>r.active&&(!r.due||r.due>=ctx.today)&&r.kind===page)
  const issue=published.error||privateRows.error||receipts.error||requests.error
  return <div className="stack">
    <div className="line">{ctx.links.map(([label,go])=><button key={label} onClick={go}>{label} ↗</button>)}</div>
    <nav className="line">{['Solicitações','Documento','Curso','Benefício'].map(n=><button key={n} aria-pressed={page===n} onClick={()=>select(n)}>{({Documento:'Meus documentos',Curso:'Universidade',Benefício:'Benefícios'})[n]||n}</button>)}</nav>
    {ctx.point && <MyBalance ctx={ctx}/>}
    {issue&&<p role="alert">{issue}</p>}
    {page==='Solicitações'?<>
      <form onSubmit={e=>{
        e.preventDefault()
        const form=e.currentTarget,data=new FormData(form)
        task.run(async()=>{
          const start=data.get('start')||'',end=data.get('end')||''
          if(kind==='Férias'&&!ranges(start,end))throw Error('Confira o início e o fim das férias.')
          await create(ctx,'peopleRequests',{kind,start,end,body:data.get('body').trim(),status:'Pendente',reply:''})
          form.reset();setKind('Férias')
          return 'Solicitação enviada ao RH.'
        })
      }}>
        <label>Pedido ao RH<select value={kind} onChange={e=>setKind(e.target.value)}>{['Férias','Atualização cadastral','Declaração','Dúvida sobre folha','Outro'].map(k=><option key={k}>{k}</option>)}</select></label>
        {kind==='Férias'&&<div className="tiles"><label>Primeiro dia<input type="date" name="start" required/></label><label>Último dia de férias<input type="date" name="end" required/></label></div>}
        <label>Observação · sem dados bancários ou médicos<textarea name="body" required={kind!=='Férias'} maxLength={800}/></label>
        <button className="cta" disabled={task.busy}>Enviar ao RH</button>
        {task.error&&<p role="alert">{task.error}</p>}{task.message&&<p role="status">{task.message}</p>}
      </form>
      {requests.rows?.map(r=><article key={r.id}><b>{r.kind} · {r.status}</b><p>{r.start&&dateBR(r.start)+' a '+dateBR(r.end)} {r.body}</p>{r.reply&&<p>RH · {r.reply}</p>}</article>)}
    </>:<>{published.rows&&privateRows.rows&&receipts.rows&&!items.length&&<p>Nenhum item vigente nesta área.</p>}
      {receipts.rows&&items.map(row=><Item key={row.id} ctx={ctx} row={row} receipt={receipts.rows.find(r=>r.item===row.id)}/>)}</>}
  </div>
}
export default function PeoplePortal(ctx){
  const [open,setOpen]=useState(false)
  return <details className="pk" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Portal do colaborador · Pedidos, documentos, cursos e benefícios</summary>{open&&<PortalBody ctx={ctx}/>}</details>
}