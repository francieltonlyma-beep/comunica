import {useState} from 'react';
import {addDays,leavePlan,vacation} from './hrPlanning.js';
import {displayDay,personnelKinds} from './personnelModel.js';

const small='rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-900';
const panel='space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-900';

export function PlanningList({rows,today,start,edit,planCalendar}){
  const [filter,setFilter]=useState('all');
  const list=rows.filter(r=>r.status!=='Cancelado' && (vacation(r)||r.kind==='admission') &&
    (filter==='all'||r.kind===filter)).sort((a,b)=>a.due.localeCompare(b.due));
  return <details className={panel}>
    <summary className="cursor-pointer font-bold">Férias e admissão digital · {list.length} registros no filtro</summary>
    <div className="flex flex-wrap gap-2">
      <button className={small} type="button" onClick={()=>start('leave')}>Planejar férias</button>
      <button className={small} type="button" onClick={()=>start('admission')}>Iniciar admissão digital</button>
      <select aria-label="Filtrar férias e admissões" className={small} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">Ambos os processos</option><option value="leave">Férias</option><option value="admission">Admissões</option>
      </select>
    </div>
    <div className="max-h-72 overflow-auto">{list.map(row=>{
      const open=row.status!==personnelKinds[row.kind].steps.at(-1);
      const exp=row.kind==='admission'&&row.nextDate&&row.nextDate<=addDays(today,30);
      return <article key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
        <div><strong>{row.employeeName} · {row.title}</strong><p>{row.status} · Prazo {displayDay(row.due)} · {row.checks.length} itens conferidos</p>
          {open&&row.due<today&&<strong className="text-red-800">Prazo vencido · </strong>}
          {exp&&<span>Fim da experiência {displayDay(row.nextDate)}</span>}
          {vacation(row)&&<p>Início {displayDay(row.effective||row.planned)} · Retorno {displayDay(row.nextDate)} · {row.checks.includes('Férias aprovadas pelo RH')?'Aprovadas pelo RH':'Aguardando aprovação'}</p>}
        </div>{planCalendar&&vacation(row)&&row.checks.includes('Férias aprovadas pelo RH')&&!row.checks.includes('Calendário atualizado')&&leavePlan(row,[]).duration>0&&<button type="button" className={small} onClick={()=>planCalendar(row.employeeId,row.effective||row.planned,addDays(row.nextDate,-1))}>Conferir no calendário</button>}
        <button type="button" className={small} onClick={()=>edit(row)}>Revisar</button>
      </article>
    })}{!list.length&&<p>Nenhum processo encontrado neste filtro.</p>}</div>
  </details>
}

export function PlanningEditor({draft,rows,change,checks}){
  const [edit,setEdit]=useState(null);
  const isLeave=vacation(draft);
  if(!isLeave&&draft.kind!=='admission')return null;
  const start=draft.effective||draft.planned;
  const {duration,overlaps}=leavePlan(draft,rows);
  const key=JSON.stringify([draft.kind,draft.id,start,draft.nextDate]);
  const days=edit?.key===key ? edit.value : String(Number.isInteger(duration) && duration>=0 ? duration+(isLeave?0:1) : 15);
  const count=Number(days);
  const valid=start&&Number.isInteger(count)&&count>0&&count<=365;
  const missing=checks.filter(x=>!draft.checks.includes(x));
  return <section className={panel}>
    <h4 className="font-bold">{isLeave?'Planejamento de férias':'Admissão digital · Conferência do RH'}</h4>
    <p>{isLeave?'A data prevista indica o primeiro dia. O início efetivo tem preferência. O retorno é o primeiro dia fora das férias. Mantenha “Férias” no início do título.':'Confira o cadastro e o PDF anexado. A duração da experiência é informada pelo RH e inclui o primeiro dia.'}</p>
    <div className="flex flex-wrap items-end gap-2">
      <label>{isLeave?'Dias de férias':'Dias de experiência'}<input className="ml-2 w-20 rounded border p-2" type="number" min="1" max="365" value={days} onChange={e=>setEdit({key,value:e.target.value})}/></label>
      <button className={small} type="button" disabled={!valid} onClick={()=>change('nextDate',addDays(start,count-(isLeave?0:1)))}>{isLeave?'Calcular retorno':'Calcular fim da experiência'}</button>
    </div>
    {!start&&<p>Preencha a data prevista ou efetiva acima para calcular.</p>}
    {draft.nextDate&&<p>{isLeave?'Retorno previsto':'Fim da experiência'} · {displayDay(draft.nextDate)} {isLeave&&duration>0?' · '+duration+' dias corridos':''}</p>}
    {isLeave&&<p>Confira a escala antes de aprovar e registre as férias no calendário. Esta etapa não publica ausências.</p>}
    {isLeave&&overlaps.length>0&&<p role="alert">Outros afastamentos no período · {overlaps.map(r=>r.employeeName).join(', ')}</p>}
    <p role="status">{checks.length-missing.length} de {checks.length} itens conferidos. {missing.length?'Pendente · '+missing.join(', '):'Checklist completo.'}</p>
  </section>
}
