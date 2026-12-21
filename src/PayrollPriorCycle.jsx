import { useState } from 'react';
import { latestPriorPayroll, priorPayrollEntries, selectedPriorPayrollEntries } from './payrollPriorCycle.js';
import { formatPayrollReference } from './payrollReferences.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PayrollPriorCycle({ records, person, month, fields, values, referenceDrafts, busy, onApply }) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState({ scope: '', keys: [] });
  const prior = latestPriorPayroll(records, person, month);
  const scope = prior ? prior.period + ':' + prior.record.revision : '';
  const selected = selection.scope === scope ? selection.keys : [];
  const setSelected = keys => setSelection({ scope, keys });
  const entries = priorPayrollEntries(prior?.record, fields, values, referenceDrafts);
  const validSelection = entries.filter(entry => selected.includes(entry.key)).map(entry => entry.key);
  const period = prior?.period.split('-').reverse().join('/');
  return <section className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="text-sm font-bold">Copiar última apuração</h4>
        <p className="text-xs">{prior ? 'Última apuração salva: ' + period : 'Nenhuma apuração anterior disponível para este colaborador.'}</p></div>
      <button type="button" disabled={busy || !prior} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50"
        aria-expanded={open} onClick={() => { setOpen(!open); setSelected([]); }}>
        {open ? 'Fechar seleção' : 'Selecionar rubricas para copiar'}
      </button>
    </div>
    {open && prior && <div className="space-y-2">
      <p className="text-sm">Selecione somente os lançamentos que continuam válidos. Faltas, horas extras, tributos e outros valores variáveis precisam de nova conferência. Pagamentos efetivos não são copiados.</p>
      {!entries.length ? <p className="text-sm">Não há valores ou referências anteriores para preencher nos campos vazios.</p> :
        <div className="grid max-h-64 gap-2 overflow-auto sm:grid-cols-2">
          {entries.map(({ key, label, value, reference }) => <label key={key} className="flex items-start gap-2 rounded-lg border p-2 text-sm">
            <input type="checkbox" className="mt-1" checked={selected.includes(key)} disabled={busy}
              onChange={e => setSelected(e.target.checked ? [...selected, key] : selected.filter(item => item !== key))}/>
            <span><strong>{label}</strong>
              {value !== undefined && <span className="block">{money.format(Number(value))}</span>}
              {reference && <span className="block">Referência: {formatPayrollReference(reference.unit + ':' + reference.value)}</span>}
            </span>
          </label>)}
        </div>}
      <button type="button" className="rounded-lg bg-blue-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        disabled={busy || !validSelection.length} onClick={() => {
          onApply(selectedPriorPayrollEntries(entries, validSelection));
          setSelected([]);
          setOpen(false);
        }}>Copiar selecionadas ({validSelection.length}) para campos vazios</button>
    </div>}
  </section>;
}
