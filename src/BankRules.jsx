import { useState } from 'react';
import { bankRuleAt, bankStatement, defaultBankRule } from './bankStatement.js';
import { pointHours as hours } from './pointOperationalReport.js';

const field = 'mt-1 block w-full min-h-11 rounded-lg border border-slate-300 bg-white p-2';
const date = value => value.split('-').reverse().join('/');
const orders = { oldest:'Mais antigos primeiro', newest:'Mais recentes primeiro', manual:'Manter créditos e débitos separados' };

export function BankRules({ rules, people, target, uid, month, config, busy, save, manage }) {
  const [groupId,setGroup] = useState('');
  const [draft,setDraft] = useState(() => bankRuleAt(config,month) || defaultBankRule);
  const [review,setReview] = useState(false);
  const [feedback,setFeedback] = useState('');
  const group = rules?.ruleGroups?.find(item=>item.id===groupId);
  const shift = rules?.shifts?.find(item=>item.id===group?.shiftId);
  const clock = key => (shift ? shift[key] : group?.policy?.[key] || (rules?.companyDefaultEnabled ? rules[key] : '')) || '—';
  const selected = people.filter(item=>item.id!==uid && (groupId ? group?.userIds.includes(item.id) : item.id===target));
  const change = key => event => {
    setDraft({...draft,[key]:event.target.value});
    setReview(false);
    setFeedback('');
  };
  async function submit(event) {
    event.preventDefault();
    if (!selected.length || !draft.name.trim() || busy) return;
    if (!review) { setReview(true); return; }
    const policy = {...draft,name:draft.name.trim(),months:Number(draft.months),limit:Number(draft.limit),group:group?.name || ''};
    setReview(false);
    setFeedback('Aplicando regra…');
    setFeedback(await save(selected,policy,group));
  }
  return <form onSubmit={submit} className="grid gap-4 rounded-2xl border border-blue-200 bg-white p-4 text-sm shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold">Criar ou alterar regra de banco de horas</h2>
      {manage && <button type="button" className="font-bold text-blue-700 underline" onClick={manage}>Editar turmas, integrantes e horários em Escalas</button>}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Aplicar a<select className={field} value={groupId} onChange={event=>{setGroup(event.target.value);setReview(false);setFeedback('');}}>
        <option value="">Colaborador selecionado</option>
        {rules?.ruleGroups?.map(item=><option key={item.id} value={item.id}>Turma · {item.name}</option>)}
      </select></label>
      <label>Nome da regra<input className={field} required maxLength={80} placeholder="Ex. Compensação semestral" value={draft.name} onChange={change('name')} /></label>
    </div>
    <div className="rounded-xl bg-blue-50 p-3">
      {group && <><strong>{group.name} · {shift?.name || 'Jornada base'} · {clock('shiftStart')} às {clock('shiftEnd')}</strong>
        <p>Intervalo de {clock('breakStart')} a {clock('breakEnd')} · {(group.weekdays || rules.allowedWeekdays || []).map(day=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][day]).join(', ')}</p>
        <p>Valem as jornadas publicadas na escala. A aplicação considera a turma inteira, inclusive fora do filtro de setor. Reaplique após mudanças de integrantes.</p>
        {group.userIds.length > selected.length && <p>{group.userIds.length-selected.length} fora da aplicação por indisponibilidade ou por ser o próprio usuário.</p>}</>}
      <strong>{selected.length} selecionado(s)</strong>
      <p className="max-h-32 overflow-auto">{selected.map(item=>item.name).join(' · ') || 'Selecione uma pessoa acima ou uma turma com integrantes.'}</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Validade do crédito em meses<input type="number" className={field} min="0" max="120" required value={draft.months} onChange={change('months')} /></label>
      <label>Limite de crédito acumulado em horas<input type="number" className={field} min="0" max="9999" required value={draft.limit} onChange={change('limit')} /></label>
      <label>Abatimento entre competências<select className={field} value={draft.order} onChange={change('order')}>
        {Object.entries(orders).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Débito restante<select className={field} value={draft.negative} onChange={change('negative')}>
        <option value="carry">Transportar para o mês seguinte</option><option value="review">Separar para análise do RH</option>
      </select></label>
    </div>
    <p>Zero desativa o respectivo prazo ou limite. O crédito vale até o fim do mês de vencimento. Excedentes e vencidos ficam para conferência, sem lançamento automático em folha.</p>
    <p>Início em {date(month)}. A regra define o tratamento como Banco de horas e substitui a configuração dessa competência aberta. Alterações futuras já programadas continuam válidas.</p>
    {review && <strong role="status">Confira os nomes acima. A confirmação aplica “{draft.name}” a {selected.length} pessoa(s) a partir de {date(month)}.</strong>}
    <button disabled={!selected.length || busy || !draft.name.trim()} className="justify-self-start rounded-xl bg-blue-700 px-4 py-3 font-bold text-white disabled:opacity-50">{review?'Confirmar aplicação':'Revisar regra'}</button>
    {feedback && <p role="status">{feedback}</p>}
  </form>;
}

export function BankSummary({closures,config,month}) {
  const rule = bankRuleAt(config,month);
  if (!rule) return null;
  const ledger = bankStatement(closures,config,month);
  const [year,number]=month.split('-').map(Number);
  const nextMonth=new Date(Date.UTC(year,number,1)).toISOString().slice(0,7);
  const expiring=ledger.open.filter(lot=>lot.amount>0&&lot.due&&lot.due<=nextMonth).reduce((sum,lot)=>sum+lot.amount,0);
  return <div className="my-3 rounded-xl border border-slate-200 p-3 text-sm">
    <h3 className="font-bold">{rule.name} {rule.group && ' · '+rule.group}</h3>
    <p>{orders[rule.order]} · {rule.months ? rule.months+' meses' : 'Sem vencimento'} · {rule.limit ? rule.limit+' h de limite' : 'Sem limite'} · {rule.negative==='review'?'Débito para análise':'Transporta débito'}</p>
    <p className="mt-2">Posição dos meses fechados até {date(month)}</p>
    <div className="my-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {Object.entries({credit:'Crédito disponível',debt:'Débito aberto',offset:'Compensado',expired:'Vencido',excess:'Excedente',pendingDebit:'Débito em análise'}).map(([key,label])=>
        <div key={key} className="rounded-lg bg-slate-50 p-2">{label}<strong className="block">{hours(ledger[key])}</strong></div>)}
    </div>
    {expiring>0&&<p className="my-2 rounded-lg bg-amber-50 p-2 font-semibold text-amber-900">{hours(expiring)} de crédito com vencimento neste mês ou no próximo.</p>}
    {ledger.open.map(lot=><p key={lot.month}>{date(lot.month)} · {hours(lot.amount)} {lot.due && ' · vence no fim de '+date(lot.due)}</p>)}
    <details><summary className="cursor-pointer font-semibold">Histórico de regras</summary>
      {Object.entries(config.policies).sort(([a],[b])=>b.localeCompare(a)).map(([from,item])=><p key={from}>{date(from)} · {item.name} · {item.group || 'Individual'} · {orders[item.order]}</p>)}
    </details>
  </div>;
}
