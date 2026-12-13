import {useState} from 'react';
import {previewJourney} from './pointJourney.js';

const clock=n=>Math.floor(n/60)+'h'+String(n%60).padStart(2,'0');
const short=date=>date.split('-').reverse().join('/');
const field='mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-base font-normal';
export default function PointJourney({person,today,schedules,closures,holidays,ready,busy,publish}) {
  const [form,setForm]=useState(()=>({
    start:today,end:new Date(Date.parse(today)+27*86400000).toISOString().slice(0,10),
    days:[1,2,3,4,5],entry:'08:00',exit:'17:00',pause:'12:00',resume:'13:00',status:'Presencial'
  }));
  const patch=change=>setForm(old=>({...old,...change}));
  const result=previewJourney(form,today,schedules,holidays,closures);
  const last=schedules.filter(r=>r.shiftStart&&r.shiftEnd).sort((a,b)=>String(b.startDate||b.date).localeCompare(String(a.startDate||a.date)))[0];
  return <form className="rounded-2xl border border-slate-200 bg-white p-4" onSubmit={e=>{
    e.preventDefault();
    if(!ready||busy||!result.periods?.length)return;
    if(window.confirm('Publicar '+result.periods.length+' dia(s) para '+person.name+' de '+short(form.start)+' a '+short(form.end)+'? A escala e o espelho do ponto serão atualizados.'))
      publish(e,person.id,form,result.periods);
  }}>
    <h2 className="text-lg font-bold">Cadastrar jornada · {person.name}</h2>
    <p className="mt-1 text-sm text-slate-600">Preencha os dias livres da escala. Dias desmarcados ficam como estão. Para outros horários, publique um período por vez.</p>
    <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4">
      {last && <button type="button" className="text-left text-sm font-bold text-blue-700 underline" onClick={()=>patch({entry:last.shiftStart,exit:last.baseShiftEnd||last.shiftEnd,pause:last.breakStart||'',resume:last.breakEnd||''})}>Usar horários da escala de {short(last.startDate||last.date)}</button>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[['start','De'],['end','Até']].map(([key,label])=><label key={key} className="min-w-0 text-sm font-semibold">{label}<input className={field} type="date" min={today} required value={form[key]} onChange={e=>patch({[key]:e.target.value})}/></label>)}
        <label className="col-span-2 text-sm font-semibold sm:col-span-1">Modalidade<select className={field} value={form.status} onChange={e=>patch({status:e.target.value})}><option>Presencial</option><option>Home Office</option></select></label>
      </div>
      <div role="group" aria-label="Dias de trabalho" className="flex flex-wrap gap-1">
        {['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map((label,i)=>{
          const id=(i+1)%7,active=form.days.includes(id);
          return <button type="button" key={label} aria-pressed={active} onClick={()=>patch({days:active?form.days.filter(d=>d!==id):[...form.days,id]})}
            className={'min-h-11 min-w-10 grow rounded-xl border px-2 text-sm font-bold '+(active?'bg-blue-700 text-white':'border-slate-300 text-slate-600')}>{label}</button>;
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['entry','Entrada'],['pause','Início da pausa'],['resume','Fim da pausa'],['exit','Saída']].map(([key,label])=><label key={key} className="min-w-0 text-sm font-semibold">{label}<input className={field} type="time" required={key==='entry'||key==='exit'} value={form[key]} onChange={e=>patch({[key]:e.target.value})}/></label>)}
      </div>
      {result.error?<p role="alert">{result.error}</p>:!ready?<p role="status">Aguardando os dados da escala e dos fechamentos.</p>:<div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
        <strong>{clock(result.daily)} por dia · {clock(result.weekly)} por semana {result.overnight?'· Saída no dia seguinte':''}</strong>
        <details className="mt-2"><summary className="cursor-pointer font-semibold">{result.periods.length} dias a publicar · {result.skipped.length} preservados</summary>
          <div className="mt-2 max-h-40 overflow-auto"><p>{result.periods.map(item=>short(item.startDate)).join(', ')}</p>
          {result.skipped.map(item=><p key={item.date}>{short(item.date)} · {item.reason}</p>)}</div>
        </details>
      </div>}
      <button disabled={!ready||!result.periods?.length} className="min-h-11 rounded-xl bg-blue-700 px-4 font-bold text-white disabled:opacity-50">{busy?'Publicando…':'Publicar jornada na escala'}</button>
    </fieldset>
  </form>;
}
