import PayrollOvertime from './PayrollOvertime.jsx';
import { settlement } from './dayReview.js';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { effectiveSalaryPlan, salaryPosition } from './careerReview.js';
import { sortPayrollFields } from './payrollFieldFilters.js';
import { payrollDisplayLabel } from './payrollModel.js';
import {
  mostRecentPayrollPresets, payrollClosedTime, payrollCompetenceEnd, payrollRecurringRubrics,
  payrollRecurringUnits, payrollSchedulePatterns, preparePayrollParameterDraft, validatePayrollPreset,
} from './payrollEmployeeParameters.js';
import { usePayrollPresets } from './usePayrollPresets.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const displayDate = value => value?.split('-').reverse().join('/') || '—';
const displayMinutes = value => `${value < 0 ? '−' : ''}${Math.floor(Math.abs(value) / 60)}h ${String(Math.abs(value) % 60).padStart(2, '0')}min`;
const panel = 'space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900';
const control = 'block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white';
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600 disabled:opacity-50';
const primary = 'rounded-lg bg-blue-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const rubricNames = Object.fromEntries(sortPayrollFields(payrollRecurringRubrics).map(([key, label, group]) => [key, payrollDisplayLabel(key, label, group)]));
const emptyPreset = effective => ({ field: payrollRecurringRubrics[0][0], unit: 'brl', effective, value: '', enabled: true });
const tenant = company => ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];

export default function PayrollEmployeeParameters(props) {
  return <EmployeeParameters key={JSON.stringify([props.company, props.employee.id, props.month])} {...props} />;
}

function EmployeeParameters({
  db, company, uid, employee, month, today, salary, hasMidMonthRaise, salaryPlan, initialPreset, onApply, overtimeContext, onOvertime, onPoint, onSalaryMatrix, onSalaryAdjustments,
}) {
  const person = employee.id;
  const end = payrollCompetenceEnd(month);
  const [dates, setDates] = useState(null);
  const [time, setTime] = useState(null);
  const { saved, paramsPath } = usePayrollPresets({ db, company, person });
  const [draft, setDraft] = useState(() => initialPreset ?? emptyPreset(today));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const listen = (reference, receive, transform) => onSnapshot(reference, { includeMetadataChanges: true }, snapshot => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) receive({ value: transform(snapshot) });
      else if (receive === setTime) receive(null);
    }, () => receive({ error: true }));
    const data = [...tenant(company)];
    const rows = snapshot => snapshot.docs.map(item => item.data());
    const stopSchedules = listen(query(collection(db, ...data, 'schedules'), where('userId', '==', person)), setDates, rows);
    const stopClosure = listen(doc(db, ...data, 'timePilotUsers', person, 'closures', month), setTime, snapshot => snapshot.data());
    return () => { stopSchedules(); stopClosure(); };
  }, [db, company, person, month]);

  const current = mostRecentPayrollPresets(saved?.value || [], end);
  const future = (saved?.value || []).filter(row => row.effective > end).sort((a, b) => a.effective.localeCompare(b.effective));
  const shiftPatterns = useMemo(() => payrollSchedulePatterns(dates?.value || [], person, month), [dates, person, month]);
  const lockedTotals = payrollClosedTime(time?.value);
  const savedSalary = Number(salary?.amount) > 0 && salary.effective <= end ? salary : null;
  const plan = effectiveSalaryPlan(salaryPlan?.plan, end);
  const salaryChange = hasMidMonthRaise || savedSalary?.effective > `${month}-01`;
  const pendingEffectiveFields = current.filter(row => row.effective > `${month}-01`);
  const prepared = preparePayrollParameterDraft(saved?.value || [], end, null, salaryChange);
  const canApply = saved?.value && (Object.keys(prepared.values).length || Object.keys(prepared.referenceDrafts).length);

  function edit(row) {
    setDraft({ field: row.field, unit: row.unit, effective: row.effective, value: row.value, enabled: row.enabled });
    setMessage('Revise o parâmetro abaixo. Mude a vigência para salvar uma nova versão.');
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !saved?.value) return;
    const prepared = validatePayrollPreset(draft);
    if (!prepared) { setMessage('Confira a vigência, unidade e valor com até duas casas decimais.'); return; }
    setBusy(true);
    try {
      await setDoc(doc(db, ...paramsPath, `${prepared.field}_${prepared.effective}`), {
        ...prepared, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setDraft(emptyPreset(today));
      setMessage('Parâmetro salvo. Nenhuma apuração foi alterada.');
    } catch {
      setMessage('Não foi possível salvar o parâmetro. Confira a conexão e seu acesso à folha.');
    } finally { setBusy(false); }
  }

  return <section className="space-y-4" aria-label="Parâmetros do funcionário">
    <div><h3 className="text-lg font-bold">Parâmetros de {employee.name}</h3>
      <p className="text-sm">Competência {month.split('-').reverse().join('/')}. Salário e jornada vêm das abas de origem; a folha não altera esses registros.</p></div>
    <div className="grid gap-3 md:grid-cols-2">
      <section className={panel}><h4 className="font-bold">Salário contratual e matriz salarial</h4>
        <p className="text-sm">{savedSalary ? <><strong>{money.format(savedSalary.amount)}</strong> · Reajustes individuais, vigente desde {displayDate(savedSalary.effective)}.</> :
          'Sem salário individual vigente registrado nesta competência.'}</p>
        {salaryChange && <p className="text-sm text-amber-800 dark:text-amber-300">Houve reajuste dentro da competência. O salário não será preenchido no rascunho: confira o valor e eventual proporcionalidade.</p>}
        <p className="text-sm">Matriz {salaryPlan?.roleName ? `· ${salaryPlan.roleName}` : ''}: {plan
          ? `${salaryPosition(savedSalary, plan)} · vigência ${displayDate(plan.effective)}. A matriz é somente referência.`
          : 'Sem plano salarial vigente para comparação.'}</p>
        <div className="flex flex-wrap gap-2">
          {onSalaryAdjustments && <button className={button} type="button" onClick={onSalaryAdjustments}>Abrir reajustes individuais</button>}
          {onSalaryMatrix && <button className={button} type="button" onClick={onSalaryMatrix}>Abrir matriz salarial</button>}
        </div>
      </section>
      <section className={panel}><h4 className="font-bold">Jornada da competência</h4>
        <p className="text-sm font-medium">Horários da escala publicada</p>
        {shiftPatterns.length > 0
          ? <ul className="list-disc pl-5 text-sm">{shiftPatterns.map(shift => <li key={shift.label + '/' + shift.pause}>{shift.label}{shift.pause ? ` · intervalo ${shift.pause}` : ''} · {shift.count} dias</li>)}</ul>
          : <p className="text-sm">{dates?.error ? 'Escala indisponível neste acesso.' : dates ? 'Sem horários publicados para o mês.' : 'Aguardando confirmação da escala.'}</p>}
        <p className="text-sm font-medium">Ponto fechado</p>
        {lockedTotals ? <dl className="grid grid-cols-2 gap-2 text-sm">{[
          ['planned', 'Previstas'], ['worked', 'Trabalhadas'], ['justified', 'Justificadas'], ['balance', 'Saldo'],
        ].map(([key, label]) => <div key={key}><dt>{label}</dt><dd className="font-bold">{displayMinutes(lockedTotals[key])}</dd></div>)}</dl>
          : <p className="text-sm">{time?.error ? 'Fechamento indisponível neste acesso.' : time ? 'Ponto não fechado nesta competência. A escala não comprova horas trabalhadas.' : 'Aguardando confirmação do ponto.'}</p>}
        {lockedTotals && <p className="rounded-lg border p-3 text-sm"><strong>{settlement(time.value)}</strong> · Revisão {time.value.revision}<br/>Confira o ponto antes do lançamento. Este resumo não altera as rubricas.</p>}
        {lockedTotals && overtimeContext && onOvertime && <PayrollOvertime
          key={JSON.stringify([time.value.revision, lockedTotals.balance, time.value.treatment])}
          closure={time.value} existing={overtimeContext} onApply={onOvertime} />}
        {onPoint && <button className={button} type="button" onClick={() => onPoint(`${month}-01`)}>Abrir Ponto e Jornada</button>}
      </section>
    </div>
    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-2"><div>
        <h4 className="font-bold">Proventos e descontos recorrentes</h4>
        {initialPreset && <p className="text-sm font-medium text-blue-800 dark:text-blue-300">Rubrica selecionada no lançamento: confirme o valor, a unidade e a vigência abaixo antes de salvar.</p>}
        <p className="text-sm">Vigência considerada no fim da competência. Tempo, quantidade e percentual são referências, não valores de pagamento.</p>
        <p className="text-sm">Confirme o salário integral ou proporcional em Lançar rubricas. Este botão preenche apenas os recorrentes.</p>
      </div>
        <button type="button" disabled={!canApply || busy || !onApply} className={primary}
          onClick={() => onApply(prepared)}>Preencher campos vazios do rascunho</button>
      </div>
      {pendingEffectiveFields.length > 0 && <p className="text-sm text-amber-800 dark:text-amber-300">
        Mudança no meio do mês: {pendingEffectiveFields.map(row => rubricNames[row.field]).join(', ')}. Revise manualmente; estas rubricas não entram no rascunho.
      </p>}
      {saved?.error && <p className="text-sm">Parâmetros indisponíveis neste acesso.</p>}
      {!saved && <p className="text-sm">Aguardando confirmação dos parâmetros.</p>}
      {saved?.value && current.length + future.length === 0 && <p className="text-sm">Nenhum parâmetro recorrente cadastrado.</p>}
      {current.length + future.length > 0 && <ul className="divide-y divide-slate-200 dark:divide-slate-700">
        {[...current, ...future].map(row => <li key={`${row.field}_${row.effective}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span><strong>{rubricNames[row.field]}</strong> · {row.enabled
            ? row.unit === 'brl' ? money.format(Number(row.value)) : `${number.format(Number(row.value))} ${payrollRecurringUnits[row.unit]}`
            : 'Desativado'} · {row.effective > end ? 'Futuro: ' : 'Desde '}{displayDate(row.effective)}</span>
          <button type="button" className={button} onClick={() => edit(row)} disabled={busy}>Editar parâmetro</button>
        </li>)}
      </ul>}
      <form className="grid items-end gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800 sm:grid-cols-2 xl:grid-cols-4" onSubmit={save}>
        <label>Rubrica<select className={control} value={draft.field} onChange={e => setDraft({ ...draft, field: e.target.value })}>
          {Object.entries(rubricNames).map(([field, label]) => <option key={field} value={field}>{label}</option>)}</select></label>
        <label>Unidade<select className={control} value={draft.unit} onChange={e => setDraft({ ...draft, unit: e.target.value })}>
          {Object.entries(payrollRecurringUnits).map(([unit, label]) => <option key={unit} value={unit}>{label}</option>)}</select></label>
        <label>Valor ou referência<input className={control} type="text" inputMode="decimal" required={draft.enabled} maxLength={11}
          value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })}/></label>
        <label>Vigente desde<input className={control} type="date" required value={draft.effective} onChange={e => setDraft({ ...draft, effective: e.target.value })}/></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked,
          value: !e.target.checked && !draft.value ? '0' : draft.value })}/>Aplicável a partir da vigência</label>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" className={primary} disabled={busy || !saved?.value}>{busy ? 'Salvando…' : 'Salvar parâmetro'}</button>
          <button type="button" className={button} disabled={busy} onClick={() => { setDraft(emptyPreset(today)); setMessage(''); }}>Limpar edição</button>
        </div>
      </form>
      <p role="status" className="text-sm">{message}</p>
    </section>
  </section>;
}

