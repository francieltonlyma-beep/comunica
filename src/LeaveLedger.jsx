import {useState} from 'react'
import {doc,collection,writeBatch,serverTimestamp} from 'firebase/firestore'
import {useRows,useTask,create} from './peopleData.js'
import {dayAfter,dateBR,ranges,root} from './peopleKit.js'
import {vacation,leavePlan} from './hrPlanning.js'

export default function LeaveLedger({ctx}){
  const [ids,choose]=useState([])
  const [query,search]=useState('')
  const cycles=useRows(ctx,'peoplePeriods'),task=useTask()
  const people=ctx.employees.filter(p=>!p.terminationDate||p.terminationDate>ctx.today)
  const list=people.filter(p=>p.name.toLowerCase().includes(query.toLowerCase()))
  const grants=(cycles.rows||[]).filter(c=>ids.includes(c.person))
  const plan=(p,start,end)=>({kind:'leave',planned:start,nextDate:dayAfter(end,1),employeeId:p})
  return <div className="stack">
    <label>Buscar colaborador<input value={query} onChange={e=>search(e.target.value)}/></label>
    <div className="line"><button onClick={()=>choose(list.map(p=>p.id))}>Selecionar filtrados</button><button onClick={()=>choose([])}>Limpar</button><b>{ids.length} selecionados</b></div>
    <div className="max-h-40 overflow-auto">{list.map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} onChange={e=>choose(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/> {p.name}</label>)}</div>
    {ids.length===1&&<details><summary>Definir período e saldo de férias</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        const form=e.currentTarget,d=Object.fromEntries(new FormData(form))
        task.run(async()=>{
          if(d.from>d.to||d.to>=d.start||d.start>d.end)throw Error('Confira a ordem dos períodos aquisitivo e concessivo.')
          if(grants.some(g=>g.start<=d.end&&g.end>=d.start))throw Error('Já existe período de concessão nessa faixa.')
          await create(ctx,'peoplePeriods',{...d,person:ids[0],days:Number(d.days)})
          form.reset()
        })
      }}>
        <div className="tiles">{[['from','Início aquisitivo'],['to','Fim aquisitivo'],['start','Início concessivo'],['end','Fim concessivo']].map(([k,v])=><label key={k}>{v}<input name={k} required type="date"/></label>)}</div>
        <label>Dias concedidos pelo RH<input name="days" required type="number" min="1" max="365"/></label>
        <button disabled={task.busy||!cycles.rows}>Registrar período</button>
      </form>
    </details>}
    <p>O saldo previsto desconta os dias aprovados nos acompanhamentos do RH dentro do período concessivo. Confira afastamentos lançados apenas na escala separadamente.</p>
    {grants.map(g=>{
      const used=ctx.rows.filter(r=>r.employeeId===g.person&&vacation(r)&&r.status!=='Cancelado'&&r.checks.includes('Férias aprovadas pelo RH')&&r.nextDate&&(r.effective||r.planned)).reduce((sum,r)=>{
        const s=r.effective||r.planned,last=dayAfter(r.nextDate,-1)
        return sum+ranges(s<g.start?g.start:s,last>g.end?g.end:last)
      },0)
      return <article key={g.id}><b>{people.find(p=>p.id===g.person)?.name} · Saldo previsto {g.days-used} dias</b><p>Aquisição {dateBR(g.from)} a {dateBR(g.to)} · Concessão {dateBR(g.start)} a {dateBR(g.end)}</p>{g.days>used&&g.end<=dayAfter(ctx.today,30)&&<strong>{g.end<ctx.today?'Prazo encerrado':'Vence em até 30 dias'}</strong>}</article>
    })}
    <form onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget,{start,end}=Object.fromEntries(new FormData(form))
      task.run(async()=>{
        if(!ids.length||ids.length>6||!ranges(start,end))throw Error('Selecione de 1 a 6 pessoas e um período válido.')
        const batch=writeBatch(ctx.db)
        for(const id of ids){
          const row=plan(id,start,end)
          const employee=people.find(p=>p.id===id)
          if(!employee||leavePlan(row,ctx.rows).duplicate)throw Error('Vínculo indisponível ou afastamento sobreposto para '+(employee?.name||'pessoa selecionada'))
          const ref=doc(collection(ctx.db,...root(ctx.company),'hrCases')),history=doc(collection(ref,'history'))
          const entry={...row,employeeName:employee.name,owner:ctx.uid,title:'Férias · Planejamento coletivo',due:ctx.today,effective:'',status:'Previsto',checks:[],instruction:'',note:'Revisar saldo e cobertura antes de aprovar.',updatedBy:ctx.uid,updatedAt:serverTimestamp(),revision:history.id,previous:'',hasFile:false}
          batch.set(ref,entry);batch.set(history,entry)
        }
        await batch.commit()
        return 'Planejamento criado para revisão individual, sem publicação automática.'
      })
    }}>
      <h3>Planejamento coletivo · até 6 pessoas por lote</h3>
      <div className="tiles"><label>Primeiro dia<input required type="date" name="start"/></label><label>Último dia<input required type="date" name="end"/></label></div>
      <button className="cta" disabled={!ids.length||task.busy}>Criar acompanhamentos</button>
    </form>
    {(task.error||cycles.error)&&<p role="alert">{task.error||cycles.error}</p>}{task.message&&<p role="status">{task.message}</p>}
  </div>
}