import { useState } from 'react';
import { planPayrollImport } from './payrollBatch.js';
import { savePayrollRevision } from './payrollPersistence.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const display = cents => cents == null ? 'Em branco' : money.format(cents / 100);
const control = 'rounded-lg border border-slate-400 bg-transparent p-2 dark:bg-slate-900';

export default function PayrollBatchImport({ db, company, uid, month, employees, records, entries, header, busy, onSaving, onLink }) {
  const [excluded, setExcluded] = useState({});
  const [saved, setSaved] = useState({});
  const [failed, setFailed] = useState({});
  const [status, setStatus] = useState('');
  const planned = entries.map(entry => planPayrollImport(entry, records[`${entry.employee?.id}_${month}`]));
  const isReady = entry => !entry.blocked && entry.changes.length > 0 && !saved[entry.employee.id];
  const selected = planned.filter(entry => isReady(entry) && !excluded[entry.index]);
  const updates = selected.filter(entry => entry.revision > 0).length;
  const pending = planned.filter(entry => entry.blocked).length;

  async function saveBatch() {
    if (busy || !selected.length) return;
    const period = month.split('-').reverse().join('/');
    if (!window.confirm(`Gravar ${selected.length} apurações de ${period}, incluindo ${updates} atualizações? Apenas as rubricas vinculadas e preenchidas serão gravadas.`)) return;
    onSaving(true);
    const completed = {};
    const failures = {};
    let count = 0;
    try {
      for (let start = 0; start < selected.length; start += 5) {
        setStatus(`Gravando apurações · ${start} de ${selected.length} processadas…`);
        const group = selected.slice(start, start + 5);
        const result = await Promise.allSettled(group.map(async entry => savePayrollRevision({
          db, company, uid, month, person: entry.employee.id, baseRevision: entry.revision, values: entry.values,
          changeReason: 'Importação de rubricas por planilha',
        })));
        result.forEach((item, index) => {
          const { index: row, employee } = group[index];
          if (item.status === 'fulfilled') {
            completed[employee.id] = true;
            count += 1;
          } else {
            failures[row] = item.reason?.message === 'payroll-revision-conflict'
              ? 'Apuração alterada por outra pessoa. Revise os valores antes de tentar de novo.'
              : 'Falha ao gravar. Confira a conexão e a permissão de RH.';
          }
        });
      }
      setSaved(current => ({ ...current, ...completed }));
      setFailed(failures);
      setStatus(`${count} de ${selected.length} apurações gravadas. ${selected.length - count} falharam.`);
    } finally {
      onSaving(false);
    }
  }

  if (!planned.length) return <p>Vincule a coluna de nome ou matrícula para encontrar os colaboradores.</p>;

  return <section className="space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h5 className="text-base font-semibold">Prévia da importação</h5>
        <p>{selected.length} para gravar · {updates} para atualizar · {pending} com pendências</p>
      </div>
      <button type="button" onClick={saveBatch} disabled={busy || !selected.length}
        className="rounded-lg bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {busy ? 'Processando…' : 'Gravar apurações selecionadas'}
      </button>
    </div>
    <p role="status" aria-live="polite">{status}</p>
    <div className="max-h-[32rem] overflow-auto rounded-lg border border-slate-300 dark:border-slate-700">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
          <tr>{['Gravar', 'Colaborador na planilha', 'Apuração', 'Rubricas'].map(label =>
            <th scope="col" key={label} className="p-2">{label}</th>)}</tr>
        </thead>
        <tbody>{planned.map(entry => {
          const name = entry.name || entry.code || `Linha ${header + entry.index + 2}`;
          const applied = saved[entry.employee?.id];
          const rowStatus = applied ? 'Gravada' : entry.blocked || (entry.changes.length
            ? entry.revision ? 'Atualizar apuração' : 'Criar apuração'
            : 'Sem alterações');
          const totalsWarnings = entry.issues.filter(issue => issue.includes('difere da soma'));
          return <tr key={entry.index} className="border-t border-slate-200 align-top dark:border-slate-700">
            <td className="p-2">
              {isReady(entry) && <input type="checkbox" aria-label={`Gravar rubricas de ${name}`}
                checked={!excluded[entry.index]} disabled={busy} onChange={event => {
                  const skip = !event.target.checked;
                  setExcluded(current => ({ ...current, [entry.index]: skip }));
                }} />}
            </td>
            <th scope="row" className="p-2 font-medium">
              {name}
              {!applied && (entry.blocked || entry.employee?.name !== entry.name) && <label className="mt-1 block font-normal">
                Vínculo no Comunica
                <select className={`${control} block max-w-48`} value={entry.employee?.id ?? ''} disabled={busy}
                  onChange={event => onLink(entry.index, event.target.value)}>
                  <option value="">Selecione o colaborador</option>
                  {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                </select>
              </label>}
            </th>
            <td className="p-2">{rowStatus}{failed[entry.index] && <p className="text-red-700 dark:text-red-300">{failed[entry.index]}</p>}</td>
            <td className="p-2">
              {entry.changes.length > 0 && <details>
                <summary className="cursor-pointer">{entry.changes.length} para gravar</summary>
                <ul className="mt-2 space-y-1">{entry.changes.map(change => <li key={change.key}>
                  {change.label} · {display(change.before)} → {display(change.after)}
                </li>)}</ul>
              </details>}
              {totalsWarnings.length > 0 && <details className="mt-2 text-amber-800 dark:text-amber-200">
                <summary className="cursor-pointer">Totais divergentes no arquivo</summary>
                <ul className="mt-1 space-y-1">{totalsWarnings.map(issue => <li key={issue}>{issue}</li>)}</ul>
              </details>}
              {entry.invalidRubric && <ul className="mt-1">{entry.issues.filter(issue => issue.startsWith('Valor inválido')).map(issue =>
                <li key={issue}>{issue}</li>)}</ul>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
