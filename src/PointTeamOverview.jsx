import {useEffect,useState} from 'react';
import {collection,doc,getDocFromServer,getDocsFromServer,query,where} from 'firebase/firestore';
import {pointDay,pointLabels} from './timePilotReview.js';
import {shiftCalendarDate} from './scheduleCalendarModel.js';
import {presenceLabels,teamPresence} from './pointTeamOverview.js';
import {brandedCsvRows} from './reportBrand.js';
const clock = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
const states={sent:'Aceito pelo serviço de push',retry:'Falha de envio (tentativa)',registered:'Batida já registrada',disabled:'Lembretes desativados',no_device:'Sem dispositivo inscrito',sending:'Em processamento'};
const btn='rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50';
const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';

export default function PointTeamOverview({db,appId,company,roster,absences,absencesReady,holidays,holidaysReady,tolerance,onEmployee,onAttendance}) {
  const ids=JSON.stringify(roster.map(item=>item.id).sort());
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState(null);
  const [filter,setFilter]=useState('all');
  const scope=JSON.stringify([company,ids]);
  const current=result?.scope===scope?result:null;
  useEffect(()=>{
    let active=true;
    let running=false;
    const users=JSON.parse(ids);
    async function refresh(){
      if(running||!active||!users.length||!absencesReady||!holidaysReady)return;
      running=true;
      const now=Date.now(),today=pointDay.format(now),previous=shiftCalendarDate(today,-1);
      const base=['artifacts',appId,'public','data','companies',company];
      const from=new Date(previous+'T00:00:00-03:00'),to=new Date(shiftCalendarDate(today,1)+'T00:00:00-03:00');
      const output=[];
      for(let i=0;i<users.length&&active;i+=10){
        const batch=await Promise.allSettled(users.slice(i,i+10).map(async id=>{
          const [marks,shifts,diagnostics]=await Promise.all([
            getDocsFromServer(query(collection(db,...base,'timePilotUsers',id,'records'),where('occurredAt','>=',from),where('occurredAt','<',to))),
            getDocsFromServer(query(collection(db,...base,'schedules'),where('userId','==',id))),
            getDocFromServer(doc(db,...base,'timePilotUsers',id,'records','_reminderDiagnostics')).catch(()=>null),
          ]);
          const entries=snap=>snap.docs.map(row=>({...row.data(),id:row.id}));
          return {id,rows:entries(marks),schedules:entries(shifts),diagnostics:diagnostics?Object.values(diagnostics.data()||{}):null};
        }));
        batch.forEach((entry,j)=>output.push(entry.status==='fulfilled'?entry.value:{id:users[i+j],error:true}));
      }
      if(active)setResult({scope,now,rows:output});
      running=false;
    }
    void refresh();
    const timer=window.setInterval(refresh,60000);
    return()=>{active=false;window.clearInterval(timer);};
  },[db,appId,company,ids,scope,revision,absencesReady,holidaysReady]);
  const data=(current?.rows||[]).map(row=>({...row,...(row.error?{status:'unknown'}:teamPresence({employee:row.id,rows:row.rows,schedules:row.schedules,absences,holidays,now:current.now,tolerance})),name:roster.find(person=>person.id===row.id)?.name||'Colaborador'}));
  const shown=data.filter(row=>filter==='all'||row.status===filter);
  function exportReport(){
    const rows=[['Colaborador','Status','Entrada prevista','Última batida','Atraso'],...shown.map(row=>[row.name,presenceLabels[row.status],row.plannedAt?clock.format(row.plannedAt):'',row.lastAt?clock.format(row.lastAt):'',row.late?'Sim':''])];
    const url=URL.createObjectURL(new Blob(['\uFEFF',brandedCsvRows(rows).map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='comunica-presenca-'+pointDay.format(current.now)+'.csv';link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Presença da equipe">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">Presença da equipe</h2><p className="text-xs text-slate-600">{current?`Consultado às ${clock.format(current.now)} · atualização a cada minuto`:'Aguardando consulta ao servidor'}</p></div><div className="flex gap-2"><button className={btn} onClick={()=>setRevision(n=>n+1)}>Atualizar</button><button className={btn} disabled={!shown.length} onClick={exportReport}>CSV</button></div></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{['working','late','break','missing','ended','waiting','away','unscheduled','unknown'].map(key=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(filter===key?'all':key)} className={`${btn} text-left ${filter===key?'bg-blue-100 border-blue-600':''}`}><span className="block text-xs">{presenceLabels[key]}</span><strong className="text-lg">{current?data.filter(row=>row.status===key).length:'—'}</strong></button>)}</div>
    <div className="max-h-72 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Colaborador</th><th>Status</th><th>Última batida</th><th>Ações</th></tr></thead><tbody>{shown.map(row=><tr className="border-t" key={row.id}><td className="py-2">{row.name}</td><td>{presenceLabels[row.status]}</td><td>{row.lastAt?clock.format(row.lastAt):'—'}</td><td><button className="text-blue-700 underline" onClick={()=>onEmployee(row.id)}>Espelho</button>{onAttendance&&row.date&&<button className="ml-2 text-blue-700 underline" onClick={()=>onAttendance(row.date,row.id)}>Ocorrência</button>}</td></tr>)}</tbody></table></div>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Diagnóstico dos lembretes de ponto</summary><p className="my-2 text-xs text-slate-600">Aceito pelo push não significa que o aparelho exibiu a notificação. Confira a permissão de notificações no dispositivo.</p><div className="max-h-64 overflow-auto">{shown.map(row=><div className="border-t py-2 text-sm" key={row.id}><strong>{row.name}</strong>{row.diagnostics?.length?[...row.diagnostics].sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,8).map(item=><p key={`${item.date}:${item.type}:${item.scheduledAt}:${item.phase}`}>{pointLabels[item.type]} · {clock.format(new Date(item.scheduledAt))} · {item.phase==='followup'?'Reenvio · ':''}{states[item.status]||item.status} {item.accepted?`(${item.accepted} aceito(s))`:''} {item.failed?` · ${item.failed} falha(s)`:''}</p>):<p>{row.diagnostics===null?'Consulta indisponível':'Sem histórico recente'}</p>}</div>)}</div></details>
  </section>;
}
