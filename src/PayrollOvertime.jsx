import { useState } from 'react';
import { overtimeDraft, overtimeRates } from './overtimeDraft.js';

const field = 'mt-1 block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white';
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PayrollOvertime({ closure, existing, onApply }) {
  const [input, setInput] = useState({});
  const draft = overtimeDraft(closure, input, existing);
  if (!draft) return null;
  const control = (key, label, mode = 'numeric') => <label key={key}>{label}
    <input className={field} inputMode={mode} value={input[key] ?? ''}
      onChange={event => setInput({ ...input, [key]: event.target.value })} /></label>;
  return <details className="rounded-xl border border-blue-200 p-3 text-sm">
    <summary className="cursor-pointer font-bold">Distribuir {closure.totals.balance} min de horas extras na folha</summary>
    <p className="my-2">Confira a revisão {closure.revision} no ponto e distribua os minutos. Deixe o valor da hora em branco para usar apenas referências.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {overtimeRates.map(([key, label]) => control(key, label + ' (min)'))}
      {control('rate', 'Valor da hora normal (R$)', 'decimal')}
      {Number(input.overtimeOther) > 0 && input.rate?.trim() && control('extra', 'Outro adicional (%)', 'decimal')}
    </div>
    <div className="my-2" role="status">{draft.error || overtimeRates.map(([key,label]) =>
      draft.referenceDrafts[key] && <p key={key}>{label} · {draft.referenceDrafts[key].value} min · {draft.values[key] ? currency.format(draft.values[key]) : 'Só referência'}</p>)}</div>
    <button type="button" disabled={Boolean(draft.error)} className="rounded-lg bg-blue-700 px-3 py-2 font-bold text-white disabled:opacity-50"
      onClick={() => onApply(draft)}>Aplicar ao rascunho</button>
  </details>;
}
