import { useState } from 'react';
import { payrollSuggestion } from './payrollSuggestion.js';

const input = 'w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white';
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export default function PayrollSuggestion({ reference, base, current, apply, valid }) {
  const [mode, setMode] = useState('');
  const [rate, setRate] = useState('');
  const [extra, setExtra] = useState('0');
  const { unit } = reference;
  const amount = payrollSuggestion({ ...reference, mode, base, rate, extra });
  const same = current !== '' && current != null && Number(current) === Number(amount);
  return <details className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
    <summary className="cursor-pointer font-semibold">Calcular sugestão (opcional)</summary>
    <div className="mt-2 grid gap-2">
      <p>Você pode salvar só a referência e voltar após receber a folha. A simulação não é salva. Só o valor aplicado entra na apuração.</p>
      <label>Fórmula<select className={input} value={mode} onChange={e => { setMode(e.target.value); setRate(''); setExtra('0'); }}>
        <option value="">Apenas informativa</option>
        <option value="unit">{unit === 'days' ? 'Dias × diária' : 'Quantidade × valor unitário'}</option>
        {unit === 'percent' && <option value="percent">Percentual do salário-base</option>}
        {['minutes','hours'].includes(unit) && <option value="hours">Horas × valor da hora com adicional</option>}
      </select></label>
      {mode === 'percent' ? <p>{base && Number.isFinite(Number(base)) ? 'Salário-base da apuração ' + currency.format(base) : 'Preencha o salário-base da apuração.'}</p>
        : mode && <label>{mode === 'hours' ? 'Valor da hora (R$)' : unit === 'days' ? 'Diária (R$)' : 'Valor unitário (R$)'}
          <input className={input} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></label>}
      {mode === 'hours' && <label>Adicional (%)<input className={input} inputMode="decimal" value={extra} onChange={e => setExtra(e.target.value)} /></label>}
      {mode && (amount !== null && valid(amount) ? <button type="button" className="rounded-lg border p-2 font-semibold" disabled={same}
        onClick={() => { if (!current || window.confirm('Substituir o valor lançado por ' + currency.format(amount) + '?')) apply(amount); }}>
        {same ? 'Valor já lançado' : 'Aplicar sugestão'} · {currency.format(amount)}
      </button> : <p>Confira a referência e os valores da fórmula.</p>)}
    </div>
  </details>;
}
