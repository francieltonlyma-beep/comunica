import { useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { coverageShortfalls } from './scheduleOptimizer.js';
import { payrollPaymentTotals, payrollTotals } from './payrollModel.js';

const box = 'my-3 rounded-xl border border-slate-300 p-3 text-sm space-y-2';
export function Capacity({company, client, appId}) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(limit) {
    setBusy(true);
    setMessage('');
    try {
      const result = await httpsCallable(client,'companyUserCapacity')({appId, companyId:company.id,
        ...(limit === undefined ? {} : {limit, previous:data.limit})});
      setData(result.data);
      if (limit !== undefined) setMessage('Limite atualizado.');
    } catch {
      setData(null);
      setMessage('Não foi possível confirmar. Consulte novamente.');
    } finally { setBusy(false); }
  }
  return <div className={box}>
    <button type="button" className="font-semibold underline" disabled={busy} onClick={()=>run()}>Consultar limite de usuários</button>
    {data && <div>
      <p>{data.used} cadastros · {data.limit == null ? 'Sem limite' : data.limit+' liberados · '+Math.max(0,data.limit-data.used)+' disponíveis'}</p>
      <p>Inclui administradores. Reduzir o limite preserva os acessos existentes.</p>
      <label>Novo total <input key={String(data.limit)} type="number" min="0" step="1" className="w-24 rounded border p-2" defaultValue={data.limit ?? ''} /></label>
      <button type="button" disabled={busy} className="p-2 font-bold text-blue-700" onClick={event=>{
        const input=event.currentTarget.previousElementSibling.querySelector('input');
        if(!input.value || !input.reportValidity()) return setMessage('Informe um total inteiro a partir de zero.');
        if(window.confirm('Liberar '+input.value+' cadastros no total para '+company.name+'?')) run(input.valueAsNumber);
      }}>Salvar</button>
      {data.limit != null && <button type="button" disabled={busy} onClick={()=>window.confirm('Remover o limite de '+company.name+'?') && run(null)}>Remover limite</button>}
    </div>}
    <p role="status">{busy?'Consultando…':message}</p>
  </div>;
}

export function Simulation({rows, employees, analyze, original, select}) {
  const [id,setId]=useState('');
  const options=employees.filter(person=>rows.some(row=>row.userId===person.id));
  const active=options.some(person=>person.id===id);
  const gaps=active ? coverageShortfalls(analyze(rows.filter(row=>row.userId!==id))) : [];
  return <div className={box}>
    <label>Simular ausência em toda a prévia <select className="rounded border p-2" value={active?id:''} onChange={event=>setId(event.target.value)}>
      <option value="">Escolha uma pessoa</option>{options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select></label>
    {active && <div role="status">Regras com déficit por dia, antes e depois · {coverageShortfalls(original).length} → {gaps.length}
      <p>Considera os mínimos configurados. A prévia permanece intacta.</p>
      {gaps.map((gap,index)=><button key={index} type="button" className="block underline" onClick={()=>select(gap.date)}>{gap.date} · {gap.start} · faltam {gap.missing}</button>)}
    </div>}
  </div>;
}

export function Precheck({people,records,month,choose}) {
  const alerts=people.flatMap(p=>{
    const r=records[p.id+'_'+month];
    if(!r || r.removed) return p.former?[]:[{p,reason:'Sem apuração'}];
    const issues=payrollPaymentTotals(r.values).sections.filter(s=>s.difference!==0).map(s=>s.label+' (diferença '+(s.difference==null?'indefinida':(s.difference/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))+')');
    const sum=payrollTotals(r.values);
    if(sum.net<0) issues.push('Líquido negativo');
    if(!sum.gross) issues.push('Bruto zerado');
    return issues.length?[{p,reason:issues.join(' · ')}]:[];
  });
  return <details className={box}><summary>Pré-fechamento · {alerts.length} de {people.length} para conferir</summary>
    <p>Valores salvos em {month}. Confira os pagamentos distribuídos e os lançamentos antes de fechar.</p>
    {alerts.map(({p,reason})=><button className="block text-left underline" key={p.id} type="button" onClick={()=>choose(p.id,month)}>{p.name} · {reason}</button>)}
  </details>;
}

export function AttendanceCheck({days,extra,format}) {
  const planned=days.filter(d=>d.past && d.plannedMinutes>0);
  const marked=planned.filter(d=>!d.missing && !d.missingMarks?.length && !d.missedMinutes);
  const rate=(n,total)=>total?(100*n/total).toFixed(1)+'%':'—';
  const sum=key=>planned.reduce((n,d)=>n+(d[key]||0),0);
  const alerts=days.filter(d=>d.past && (d.issues.includes('late') || d.missing || d.missingMarks?.length || d.missedMinutes));
  return <section className={box}><strong>Indicadores individuais · {planned.length} dias previstos já encerrados</strong>
    <p>Assiduidade por dia sem falta {rate(planned.filter(d=>!d.missedMinutes).length,planned.length)} · Pontualidade nos dias completos {rate(marked.filter(d=>!d.issues.includes('late')).length,marked.length)} · Absenteísmo por minutos {rate(sum('missedMinutes'),sum('plannedMinutes'))}</p>
    <details><summary>{alerts.length} dias para revisar · Extras a conferir {extra==null?'—':format(extra)}</summary>
    {alerts.map(d=><p key={d.date}>{d.date} · {[d.issues.includes('late') && 'Atraso', (d.missing || !!d.missingMarks?.length) && 'Batida ausente', d.missedMinutes>0 && 'Falta '+format(d.missedMinutes)].filter(Boolean).join(' · ')}</p>)}</details>
  </section>;
}
