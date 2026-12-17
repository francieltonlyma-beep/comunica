import LeaveLedger from './LeaveLedger.jsx'
import {useState} from 'react'
import {create,useRows,useTask,change,pdf} from './peopleData.js'
import {ranges,headcount,dateBR,dayAfter} from './peopleKit.js'
import './peopleKit.css'

function Notices({state}){
  return <>{state.error&&<p role="alert">{state.error}</p>}{state.message&&<p role="status">{state.message}</p>}</>
}
function Analytics({ctx}){
  const [period,month]=useState(ctx.today.slice(0,7))
  const [dept,sector]=useState('')
  const people=ctx.employees.filter(r=>!dept||r.depts?.includes(dept)||r.dept===dept)
  const stats=headcount(people,period,ctx.today)
  const previous=dayAfter(period+'-01',-1).slice(0,7)
  const prior=headcount(people,previous,ctx.today)
  const ids=new Set(people.map(p=>p.id))
  const events=ctx.rows.filter(r=>ids.has(r.employeeId)&&r.status!=='Cancelado')
  const pending=events.filter(r=>r.due<ctx.today&&!['Concluído','Retorno confirmado','Efetivado','Realizado'].includes(r.status))
  const labels={'Equipe inicial':stats.initial,'Admissões':stats.hires,'Desligamentos':stats.exits,'Equipe final':stats.final,'Turnover':stats.turnover,'Pendências em atraso agora':pending.length}
  return <><div className="tiles"><label>Competência<input type="month" max={ctx.today.slice(0,7)} value={period} onChange={e=>{if(e.target.value&&e.target.value<=ctx.today.slice(0,7))month(e.target.value)}}/></label>
    <label>Setor<select value={dept} onChange={e=>sector(e.target.value)}><option value="">Todos</option>{ctx.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div>
    <div className="tiles">{Object.entries(labels).map(([label,n])=><div key={label} className="tile">{label}<strong className="block text-2xl">{n}</strong></div>)}</div>
    <table className="w-full text-left text-sm"><caption>Comparativo mensal {period===ctx.today.slice(0,7)?'· mês atual parcial':''}</caption>
      <thead><tr><th>Indicador</th><th>{previous}</th><th>{period}</th></tr></thead>
      <tbody>{[['Admissões','hires'],['Desligamentos','exits'],['Equipe final','final'],['Rotatividade','turnover']].map(([name,key])=>
        <tr key={key}><th scope="row">{name}</th><td>{prior[key]}</td><td>{stats[key]}</td></tr>)}</tbody></table>
    <p>Indicadores pelos vínculos disponíveis até hoje, considerando o setor atual. {stats.missing} {stats.missing===1?'cadastro sem data de admissão ficou':'cadastros sem data de admissão ficaram'} fora do quadro e da rotatividade. Turnover = média de entradas e saídas dividida pelo quadro médio.</p>
    {pending.map(r=><p key={r.id}>{r.employeeName} · {r.title} · {dateBR(r.due)}</p>)}</>
}
function PeopleSelect({ctx,all=false}){
  return <label>Destinatário<select name="person" required defaultValue=""><option value="" disabled>Selecione</option>{all&&<option value="all">Toda a empresa</option>}{ctx.employees.filter(r=>!r.terminationDate||r.terminationDate>ctx.today).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
}
function Library({ctx}){
  const [type,select]=useState('Documento')
  const items=useRows(ctx,'peopleLibrary'),receipts=useRows(ctx,'peopleReceipts'),task=useTask()
  const name=id=>id==='all'?'Toda a empresa':ctx.employees.find(p=>p.id===id)?.name||'Vínculo anterior'
  return <><div className="line">{['Documento','Curso','Benefício'].map(k=><button key={k} aria-pressed={type===k} onClick={()=>select(k)}>{k}</button>)}</div>
    <form key={type} className="stack" onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget,data=new FormData(form)
      task.run(async()=>{
        const file=await pdf(form.elements.attachment.files[0])
        const body=data.get('body').trim(),title=data.get('title').trim(),answer=data.get('answer')?.trim()||'',question=data.get('question')?.trim()||''
        if(!title||!body||(type==='Curso'&&(!question||!answer)))throw Error('Preencha os campos obrigatórios.')
        await create(ctx,'peopleLibrary',{kind:type,audience:data.get('person'),title,body,due:data.get('due'),file,answer,question,active:true})
        form.reset()
        return 'Publicado no portal do colaborador.'
      })
    }}>
      <div className="tiles"><PeopleSelect ctx={ctx} all={type!=='Documento'}/><label>Título<input name="title" required maxLength={140}/></label><label>Vencimento opcional<input type="date" name="due" min={ctx.today}/></label></div>
      <label>{type==='Curso'?'Conteúdo da aula':type==='Benefício'?'Condições e elegibilidade':'Orientações para leitura'}<textarea name="body" required maxLength={5000}/></label>
      <label>Material em PDF · até 700 KB<input name="attachment" type="file" accept="application/pdf"/></label>
      {type==='Curso'&&<><label>Pergunta de revisão<input required name="question" maxLength={300}/></label><label>Resposta curta para autocorreção<input name="answer" maxLength={180} required/></label><p>Exercício de prática, sem valor de prova supervisionada.</p></>}
      <button className="cta" disabled={task.busy}>Publicar no portal</button>
    </form>
    <Notices state={task}/><Notices state={items}/><Notices state={receipts}/>
    {items.rows?.filter(r=>r.kind===type).map(row=><article key={row.id}><h4>{row.title} · {name(row.audience)}</h4>
      <p>{!row.active?'Arquivado':row.due&&row.due<ctx.today?'Vencido':row.due&&row.due<=dayAfter(ctx.today,30)?'Vence em até 30 dias':'Publicado'} · {dateBR(row.due)}</p>
      {row.active&&<button disabled={task.busy} onClick={()=>task.run(()=>change(ctx,'peopleLibrary',row.id,{active:false}))}>Arquivar</button>}
      {receipts.rows?.filter(r=>r.item===row.id).map(r=><div className="line" key={r.id}><span>{name(r.author)} · {type==='Curso'?'Concluído':type==='Documento'?'Leitura confirmada':r.status} · {r.at?.toDate().toLocaleDateString('pt-BR')}</span>
        {type==='Benefício'&&r.status==='Recebido'&&['Aprovado','Recusado'].map(status=><button key={status} disabled={task.busy} onClick={()=>task.run(()=>change(ctx,'peopleReceipts',r.id,{status}))}>{status}</button>)}</div>)}
    </article>)}</>
}
function Talent({ctx}){
  const reviews=useRows(ctx,'peopleTalent'),task=useTask()
  const [cell,filter]=useState('')
  const [role,search]=useState('')
  const levels=['Inicial','Intermediário','Alto']
  const list=(reviews.rows||[]).filter(r=>r.role.toLowerCase().includes(role.toLowerCase()))
  const latest=[...new Map(list.slice().reverse().map(r=>[r.person,r])).values()]
  return <><h3>9Box e sucessão</h3><p>Avaliação do gestor com revisão humana. Potencial cresce para cima e desempenho para a direita. Cada quadrante mostra a última avaliação por pessoa no filtro.</p>
    <label>Buscar cargo de sucessão<input value={role} onChange={e=>search(e.target.value)}/></label>
    <div className="matrix">{[3,2,1].flatMap(y=>[1,2,3].map(x=>{
      const key=x+'-'+y
      return <button key={key} aria-pressed={cell===key} onClick={()=>filter(cell===key?'':key)}>Pot. {levels[y-1]}<b>{latest.filter(r=>r.cell===key).length}</b>Des. {levels[x-1]}</button>
    }))}</div>
    {latest.filter(r=>!cell||r.cell===cell).map(r=><article key={r.id}><b>{ctx.employees.find(p=>p.id===r.person)?.name||'Vínculo anterior'} · {r.role||'Sem cargo alvo'}</b><p>{r.readiness} · Revisão {dateBR(r.due)}</p><p>{r.body}</p></article>)}
    <details><summary>Registrar avaliação e plano de sucessão</summary>
      <form className="stack" onSubmit={e=>{
        e.preventDefault()
        const form=e.currentTarget,d=Object.fromEntries(new FormData(form))
        task.run(async()=>{
          await create(ctx,'peopleTalent',{person:d.person,cell:d.x+'-'+d.y,role:d.role,readiness:d.readiness,body:d.body,due:d.due})
          form.reset();filter('');search('')
          return 'Avaliação registrada para revisão do RH.'
        })
      }}>
        <PeopleSelect ctx={ctx}/><div className="tiles">{['Desempenho','Potencial'].map((label,i)=><label key={label}>{label}<select name={i?'y':'x'} defaultValue="" required><option value="">Selecione</option>{levels.map((v,j)=><option key={v} value={j+1}>{v}</option>)}</select></label>)}</div>
        <label>Cargo de sucessão opcional<input name="role" maxLength={120}/></label><label>Prontidão<select name="readiness">{['Em desenvolvimento','Pronto para revisão','Sem indicação'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Evidências e próxima ação de desenvolvimento<textarea name="body" required maxLength={1800}/></label><label>Próxima revisão<input name="due" type="date" required/></label>
        <button className="cta" disabled={task.busy}>Salvar avaliação</button>
      </form>
    </details><Notices state={task}/><Notices state={reviews}/></>
}
function Requests({ctx}){
  const requests=useRows(ctx,'peopleRequests'),task=useTask()
  return <><Notices state={requests}/><Notices state={task}/>
    {!requests.rows?.length&&<p>{requests.rows?'Nenhum pedido.':'Consultando pedidos…'}</p>}
    {requests.rows?.map(r=><article key={r.id}><b>{ctx.employees.find(p=>p.id===r.author)?.name||'Vínculo anterior'} · {r.kind} · {r.status}</b>
      <p>{r.start&&dateBR(r.start)+' a '+dateBR(r.end)+' · '+ranges(r.start,r.end)+' dias'} {r.body}</p>
      {r.kind==='Férias'&&r.start&&r.end&&ranges(r.start,r.end)>0&&r.status!=='Recusado'&&<button onClick={()=>ctx.plan(r)}>Abrir planejamento de férias</button>}
      {r.status==='Pendente'?<form onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        task.run(()=>change(ctx,'peopleRequests',r.id,{status:data.get('decision'),reply:data.get('reply')}))
      }}><label>Retorno ao colaborador<input required name="reply" maxLength={700}/></label><div className="line"><label>Decisão<select name="decision" required defaultValue=""><option value="">Selecione</option><option>Atendido</option><option>Recusado</option></select></label><button disabled={task.busy}>Registrar resposta</button></div></form>:<p>{r.reply}</p>}
    </article>)}</>
}
export default function PeopleManagement(ctx){
  const [tab,select]=useState(0)
  const [open,expand]=useState(false)
  const Page=[Analytics,Requests,Library,Talent,LeaveLedger][tab]
  return <details className="pk" onToggle={e=>{if(e.target===e.currentTarget)expand(e.currentTarget.open)}}><summary>Indicadores e serviços do colaborador</summary>
    {open&&<><nav className="line">{['People Analytics','Pedidos do portal','Documentos, cursos e benefícios','9Box e sucessão','Férias e saldos'].map((label,i)=><button aria-pressed={tab===i} key={label} onClick={()=>select(i)}>{label}</button>)}</nav><Page ctx={ctx}/></>}
  </details>
}