import {useState} from 'react';
import {collection,doc,getDocFromServer,getDocsFromServer,query,where,runTransaction,serverTimestamp} from 'firebase/firestore';
import {pointDay} from './timePilotReview.js';
import {teamClosingPreview} from './pointTeamClosing.js';
import {brandedCsvRows} from './reportBrand.js';
import {pointHours} from './pointOperationalReport.js';
const btn='rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50';
const labels={ready:'Pronto para fechar',closed:'Fechado e conferido',changed:'Revisar fechamento',blocked:'Com pendências',current:'Mês em andamento',empty:'Sem dados',error:'Consulta indisponível'};
const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
export default function PointTeamClosing({db,appId,company,uid,roster,month,absences,holidays,ready,onEmployee}){
  const [rows,setRows]=useState([]),[selected,setSelected]=useState([]),[busy,setBusy]=useState(false),[reason,setReason]=useState(''),[message,setMessage]=useState('');
  const base=['artifacts',appId,'public','data','companies',company];
  async function fetchPerson(person){
    const [year,number]=month.split('-').map(Number);
    const from=new Date(new Date(month+'-01T00:00:00-03:00').getTime()-86400000);
    const end=new Date(Date.UTC(year,number,1,3)+86400000);
    const ref=doc(db,...base,'timePilotUsers',person.id,'closures',month);
    const setting=doc(db,...base,'timePilotUsers',person.id,'balanceSettings','treatment');
    const [marks,shifts,closure,config]=await Promise.all([
      getDocsFromServer(query(collection(db,...base,'timePilotUsers',person.id,'records'),where('occurredAt','>=',from),where('occurredAt','<',end))),
      getDocsFromServer(query(collection(db,...base,'schedules'),where('userId','==',person.id))),getDocFromServer(ref),getDocFromServer(setting),
    ]);
    const entries=snap=>snap.docs.map(row=>({...row.data(),id:row.id}));
    const now=Date.now();
    const preview=await teamClosingPreview({employee:person.id,month,today:pointDay.format(now),now,rows:entries(marks),schedules:entries(shifts),absences,holidays,closure:closure.data(),config:config.data()});
    return {...preview,person,ref,setting};
  }
  async function refresh(){
    if(busy||!ready)return;setBusy(true);setRows([]);setSelected([]);setMessage('');
    const output=[];
    for(let i=0;i<roster.length;i+=10){
      const batch=roster.slice(i,i+10);
      const values=await Promise.allSettled(batch.map(fetchPerson));
      values.forEach((value,j)=>output.push(value.status==='fulfilled'?value.value:{person:batch[j],status:'error'}));
    }
    setRows(output);setBusy(false);
  }
  async function closeBatch(event){
    event.preventDefault();
    const candidates=rows.filter(row=>row.status==='ready'&&selected.includes(row.person.id));
    if(!ready||busy||!candidates.length||reason.trim().length<4||!window.confirm(`Fechar ${candidates.length} espelho(s) de ${month}? Confira os valores antes de confirmar.`))return;
    setBusy(true);const done=[],failed=[];
    for(const row of candidates){
      try{
        const fresh=await fetchPerson(row.person);
        if(fresh.status!=='ready'||fresh.fingerprint!==row.fingerprint||fresh.revision!==row.revision||fresh.settingRevision!==row.settingRevision)throw new Error('changed');
        await runTransaction(db,async tx=>{
          const [closure,setting]=await Promise.all([tx.get(fresh.ref),tx.get(fresh.setting)]);
          if((closure.data()?.revision||0)!==fresh.revision||closure.data()?.status==='closed'||(setting.data()?.revision||0)!==fresh.settingRevision)throw new Error('changed');
          const record={status:'closed',revision:fresh.revision+1,updatedAt:serverTimestamp(),updatedBy:uid,reason:reason.trim(),totals:fresh.totals,fingerprint:fresh.fingerprint,...(fresh.treatment?{treatment:fresh.treatment}:{})};
          tx.set(fresh.ref,record);tx.set(doc(fresh.ref,'history',String(record.revision)),record);
        });
        done.push(row.person.id);
      }catch{failed.push(row.person.name);}
    }
    setRows(previous=>previous.map(row=>done.includes(row.person.id)?{...row,status:'closed',revision:row.revision+1}:row));setSelected([]);setBusy(false);
    setMessage(`${done.length} de ${candidates.length} fechados. ${failed.length?'Confira antes de repetir: '+failed.join(', '):''} Atualize a consulta antes da exportação.`);
  }
  async function exportReport(){
    if(busy||!ready)return;setBusy(true);
    const eligible=rows.filter(row=>row.status==='closed');const verified=[];
    for(const row of eligible){try{const fresh=await fetchPerson(row.person);if(fresh.status==='closed')verified.push(fresh);}catch{/* Do not export unverified records */}}
    setBusy(false);setMessage(`${verified.length} espelho(s) fechados e conferidos para exportação. ${eligible.length-verified.length} excluído(s) por alteração ou falha de consulta.`);
    if(!verified.length)return;
    const csv=[['Competência','ID do colaborador','Colaborador','Revisão','Minutos previstos','Minutos trabalhados','Minutos justificados','Saldo em minutos','Tratamento','Banco de horas (minutos)','Horas extras para conferência (minutos)','Déficit (minutos)','Minutos de falta registrada','Dias com atraso'],...verified.map(row=>[month,row.person.id,row.person.name,row.revision,row.totals.planned,row.totals.worked,row.totals.justified,row.totals.balance,row.treatment,row.treatment==='bank'?row.totals.balance:'',row.treatment==='overtime'?Math.max(0,row.totals.balance):'',row.treatment==='overtime'?Math.max(0,-row.totals.balance):'',row.missed,row.late])];
    const url=URL.createObjectURL(new Blob(['\uFEFF',brandedCsvRows(csv).map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`comunica-ponto-folha-${month}.csv`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <details className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer font-bold">Fechamento coletivo e resumo para folha · {month}</summary>
    <p className="text-xs text-slate-600">Somente colaboradores do filtro atual; marcações originais e histórico preservados. O resumo não calcula valores salariais nem lança rubricas automaticamente.</p>
    <div className="flex flex-wrap gap-2"><button className={btn} disabled={!ready||busy||!roster.length} onClick={refresh}>{busy?'Processando…':'Conferir equipe'}</button><button className={btn} disabled={busy||!rows.some(row=>row.status==='ready')} onClick={()=>setSelected(rows.filter(row=>row.status==='ready').map(row=>row.person.id))}>Selecionar aptos</button><button className={btn} disabled={busy||!ready||!rows.some(row=>row.status==='closed')} onClick={exportReport}>Exportar fechados para folha</button></div>
    <div className="max-h-72 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th></th><th>Colaborador</th><th>Status</th><th>Saldo</th></tr></thead><tbody>{rows.map(row=><tr className="border-t" key={row.person.id}><td><input aria-label={'Selecionar '+row.person.name} type="checkbox" disabled={busy||row.status!=='ready'} checked={selected.includes(row.person.id)} onChange={event=>setSelected(previous=>event.target.checked?[...previous,row.person.id]:previous.filter(id=>id!==row.person.id))}/></td><td><button className="text-blue-700 underline" onClick={()=>onEmployee(row.person.id)}>{row.person.name}</button></td><td>{labels[row.status]} {row.pending>0?` · ${row.pending} pendência(s)`:''} {row.blockers>0?` · ${row.blockers} dia(s)`:''}</td><td>{row.totals?pointHours(row.totals.balance,true):'—'}</td></tr>)}</tbody></table></div>
    <form className="flex flex-wrap gap-2" onSubmit={closeBatch}><input className="min-w-48 flex-1 rounded-lg border p-2 text-sm" aria-label="Motivo do fechamento" placeholder="Motivo do fechamento coletivo" required minLength={4} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)}/><button className={btn} disabled={busy||!ready||!selected.length||reason.trim().length<4}>Fechar {selected.length} selecionado(s)</button></form>
    {message&&<p role="status" className="text-sm">{message}</p>}
  </details>;
}
