import { useState } from 'react';
import { paymentColumnKeys, payrollBatchFieldLabel, payrollBatchFields, planPayrollImport } from './payrollBatch.js';
import { payrollReviewFields, sortPayrollFields } from './payrollFieldFilters.js';
import { formatPayrollReference } from './payrollReferences.js';
import { payrollDisplayLabel } from './payrollModel.js';
import { savePayrollRevision } from './payrollPersistence.js';
import PayrollPaymentBreakdown from './PayrollPaymentBreakdown.jsx';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const display = cents => cents == null ? 'Em branco' : money.format(cents / 100);
const control = 'rounded-lg border border-slate-400 bg-transparent p-2 dark:bg-slate-900';

export default function PayrollBatchImport({ db, company, uid, month, employees, records, entries, header, busy, onSaving, onLink, customFields, historicalCustomFields, names }) {
  const [excluded, setExcluded] = useState({});
  const [drafts, setDrafts] = useState({});
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState({});
  const [failed, setFailed] = useState({});
  const [status, setStatus] = useState('');
  const fields = sortPayrollFields(payrollBatchFields(customFields), Object.fromEntries(names ?? []));
  const historicalFields = payrollBatchFields(historicalCustomFields ?? customFields);
  const activeKeys = new Set(fields.map(([key]) => key));
  const planned = entries.map(entry => planPayrollImport(entry, records[`${entry.employee?.id}_${month}`], drafts[entry.index], customFields, historicalCustomFields));
  const waitingForRevision = entry => (saved[entry.employee?.id] ?? 0) > entry.revision;
  const isReady = entry => !entry.blocked && (entry.changes.length > 0 || entry.metadataChanged) && !waitingForRevision(entry);
  const selected = planned.filter(entry => isReady(entry) && !excluded[entry.index]);
  const updates = selected.filter(entry => entry.revision > 0 && !entry.removed).length;
  const recreations = selected.filter(entry => entry.removed).length;
  const pending = planned.filter(entry => entry.blocked).length;
  const withWarnings = selected.filter(entry => entry.warnings.length).length;
  const period = month.split('-').reverse().join('/');

  function editRubric(index, key, value) {
    setDrafts(current => ({ ...current, [index]: { ...current[index], [key]: value } }));
  }

  async function saveBatch() {
    if (busy || !selected.length) return;
    setConfirming(false);
    onSaving(true);
    const completed = {};
    const failures = {};
    let count = 0;
    try {
      for (let start = 0; start < selected.length; start += 5) {
        setStatus(`Gravando apurações · ${start} de ${selected.length} processadas…`);
        const group = selected.slice(start, start + 5);
        const result = await Promise.allSettled(group.map(async entry => savePayrollRevision({
          db, company, uid, month, person: entry.employee.id, baseRevision: entry.revision, values: entry.values, references: entry.references, note: entry.note, recreate: entry.removed,
          changeReason: entry.warnings.length
            ? `Importação de rubricas por planilha com pendências: ${entry.warnings.join(' · ')}`.slice(0, 1500)
            : 'Importação de rubricas por planilha',
        })));
        result.forEach((item, index) => {
          const { index: row, employee } = group[index];
          if (item.status === 'fulfilled') {
            completed[employee.id] = group[index].revision + 1;
            count += 1;
          } else {
            failures[row] = ['payroll-revision-conflict', 'payroll-state-conflict'].includes(item.reason?.message)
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
        <p>{selected.length} para gravar · {updates} para atualizar{recreations > 0 && <> · {recreations} novas após exclusão</>} · {withWarnings} com divergências · {pending} bloqueadas</p>
      </div>
      <button type="button" onClick={() => setConfirming(true)} disabled={busy || !selected.length}
        className="rounded-lg bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {busy ? 'Processando…' : 'Gravar apurações selecionadas'}
      </button>
    </div>
    {confirming && <section className="space-y-2 rounded-lg border border-blue-300 p-3">
      <p>Gravar {selected.length} apurações da competência {period}?</p>
      {recreations > 0 && <p>{recreations} apurações serão recriadas apenas com os dados desta importação. As excluídas ficam no histórico.</p>}
      {withWarnings > 0 && <p>{withWarnings} com divergências. As rubricas válidas serão gravadas e as pendências ficarão no histórico.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={saveBatch} disabled={busy || !selected.length}
          className="rounded-lg bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">
          {withWarnings ? 'Confirmar gravação com divergências' : 'Confirmar gravação'}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={control}>Voltar à revisão</button>
      </div>
    </section>}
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
          const rowStatus = waitingForRevision(entry) ? 'Gravada' : entry.blocked || (entry.metadataChanged || entry.changes.length
            ? entry.removed ? 'Criar nova apuração' : entry.revision ? 'Atualizar apuração' : 'Criar apuração'
            : applied ? 'Gravada' : 'Sem alterações');
          const draft = drafts[entry.index] ?? {};
          const editable = sortPayrollFields(payrollReviewFields(historicalFields, entry, draft), Object.fromEntries(names ?? []));
          const totals = entry.totalsDifferences;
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
              {entry.annotations?.map((line, i) => <small className="block max-w-64 break-words" key={i}>{line}</small>)}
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
              <details>
                <summary className="cursor-pointer font-semibold text-blue-700 dark:text-blue-300">Conferir e corrigir rubricas · {editable.length}</summary>
                {entry.unmappedValues?.length > 0 && <section className="mt-2 rounded-lg border border-amber-400 p-2 text-xs"><p className="font-semibold">Valores do Excel sem vínculo (não serão gravados)</p><ul>{entry.unmappedValues.map(item => <li key={item.index}>{item.label}: {item.value}</li>)}</ul><p>Volte a Revisar mapeamento para identificar estas colunas ou marcá-las como Ignorar.</p></section>}
                {totals.length > 0 && <ul className="mt-2 space-y-1 text-amber-800 dark:text-amber-200">
                  {totals.map(total => <li key={total.key}>
                    {total.label} · Arquivo {display(total.received)} · Apuração {display(total.projected)} · Diferença {display(total.difference)}
                  </li>)}
                </ul>}
                {entry.net < 0 && <p className="mt-2 text-amber-800 dark:text-amber-200">Descontos excedem os proventos.</p>}
                <div className="mt-2 grid gap-2 sm:grid-cols-2">{editable.map(([key, label, group]) => {
                  const previous = entry.removed ? undefined : records[`${entry.employee?.id}_${month}`]?.values?.[key];
                  const original = entry.valuesFromFile[key];
                  const unresolved = entry.pendingFields.has(key);
                  const readonly = !activeKeys.has(key);
                  const reference = entry.references?.[key];
                  return <label key={key} className="block min-w-0 space-y-1">
                    <span className="block font-medium">{names?.get(key) || payrollDisplayLabel(key, payrollBatchFieldLabel(key, label), group)}</span>
                    <span className="block text-xs">Salvo {previous ?? 'em branco'} · Arquivo {original ?? (unresolved ? entry.invalidSourceValues?.[key] ?? 'inválido' : 'em branco')}</span>
                    <input className={`${control} block w-full`} inputMode="decimal" aria-label={`${label} para ${name}`}
                      value={draft[key] ?? (unresolved ? '' : original ?? entry.values[key] ?? '')} disabled={readonly || busy || waitingForRevision(entry)} aria-invalid={unresolved}
                      onChange={event => {
                        const value = event.target.value;
                        editRubric(entry.index, key, value);
                      }} />
                    {reference && <span className="block text-xs">Referência: {formatPayrollReference(reference)}{entry.referencesFromFile?.[key] ? ' · Excel' : ' · Salva'}</span>}
                    {readonly && <span className="block text-xs">Rubrica arquivada · somente leitura</span>}
                    {unresolved && <span className="block text-xs text-amber-800 dark:text-amber-200">Pendente. Informe um valor válido para incluir esta rubrica.</span>}
                  </label>;
                })}</div>
                {editable.some(([key]) => paymentColumnKeys.has(key)) && <PayrollPaymentBreakdown values={entry.values} />}
                <label className="mt-2 block">Incluir outra rubrica
                  <select value="" className={`${control} block max-w-full`} disabled={busy || waitingForRevision(entry)}
                    onChange={event => {
                      const key = event.target.value;
                      if (key) editRubric(entry.index, key, entry.values[key] ?? '');
                    }}>
                    <option value="">Selecione a rubrica</option>
                    {fields.filter(([key]) => !editable.some(([field]) => key === field))
                      .map(([key, label, group]) => <option key={key} value={key}>{names?.get(key) || payrollDisplayLabel(key, payrollBatchFieldLabel(key, label), group)}</option>)}
                  </select>
                </label>
              </details>
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

