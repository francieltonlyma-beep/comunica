import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import PurchaseSelect from './PurchaseSelect.jsx';
import { emptyPayroll, payrollFields, payrollRevisionChanges, payrollTotals, payrollValuesForSave, validPayroll } from './payrollModel.js';
import { payrollWorkbook } from './payrollExcel.js';
import PayrollBatchReview from './PayrollBatchReview.jsx';
import PayrollSpreadsheetImport from './PayrollSpreadsheetImport.jsx';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const groups = [['earning', 'Proventos'], ['deduction', 'Descontos'], ['employer', 'Encargos'], ['reference', 'Bases de cálculo']];
const primary = { earning: ['base', 'functionBonus', 'commission', 'award'], deduction: ['absence', 'transport', 'advance', 'inss', 'irrf'], employer: ['fgts', 'employerInss'], reference: ['inssBase', 'fgtsBase', 'irrfBase'] };
const fieldClass = 'block w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white';
const validField = (key, value) => validPayroll({ ...emptyPayroll, [key]: value });
const normalizeAmount = input => {
  const value = input.trim().replace(/\s/g, '');
  return value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;
};

export default function PayrollWorkspace({ db, company, uid, employees, today }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState('');
  const [records, setRecords] = useState({});
  const [recordsCompany, setRecordsCompany] = useState('');
  const [exporting, setExporting] = useState(false);
  const [salaryChanges, setSalaryChanges] = useState([]);
  const [values, setValues] = useState({ ...emptyPayroll });
  const [note, setNote] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [baseRevision, setBaseRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [dirty, setDirty] = useState(false);
  const selected = records[`${person}_${month}`];
  const selectionRef = useRef({ person, month, dirty });
  useEffect(() => { selectionRef.current = { person, month, dirty }; }, [person, month, dirty]);

  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles'),
    snapshot => {
      const nextRecords = Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()]));
      setRecords(nextRecords);
      setRecordsCompany(company);
      const current = selectionRef.current;
      if (current.person && !current.dirty) {
        const saved = nextRecords[`${current.person}_${current.month}`];
        setValues({ ...emptyPayroll, ...saved?.values });
        setNote(saved?.note || '');
        setBaseRevision(saved?.revision || 0);
        setChangeReason('');
      }
    },
    () => { setRecordsCompany(''); setStatus('Não foi possível consultar as apurações. Verifique a permissão de RH confidencial.'); }), [db, company]);
  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'salaryChanges'),
    snapshot => setSalaryChanges(snapshot.docs.map(item => item.data())),
    () => setStatus('Não foi possível consultar os salários vigentes.')), [db, company]);

  function choose(nextPerson, nextMonth) {
    if (dirty && !window.confirm('Há alterações não salvas. Descartar e trocar de colaborador ou competência?')) return;
    const saved = records[`${nextPerson}_${nextMonth}`];
    setPerson(nextPerson);
    setMonth(nextMonth);
    setValues({ ...emptyPayroll, ...saved?.values });
    setNote(saved?.note || '');
    setBaseRevision(saved?.revision || 0);
    setChangeReason('');
    setHistory([]);
    setStatus('');
    setDirty(false);
    setStep(0);
    setShowAll(false);
  }

  useEffect(() => {
    if (!selected) return undefined;
    return onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company,
      'payrollCycles', `${person}_${month}`, 'history'), snapshot =>
      setHistory(snapshot.docs.map(item => item.data()).sort((a, b) => b.revision - a.revision)),
    () => setStatus('Não foi possível consultar o histórico da apuração.'));
  }, [db, company, month, person, selected]);

  const totals = payrollTotals(values);
  const changedRubrics = selected ? payrollRevisionChanges(selected.values, values) : [];
  const historyByRevision = new Map(history.map(item => [item.revision, item]));
  const group = groups[step][0];
  const fields = payrollFields.filter(([, , kind]) => kind === group);
  const visibleFields = showAll ? fields : fields.filter(([key]) => primary[group].includes(key) || values[key] !== '');
  const hiddenCount = fields.length - visibleFields.length;
  const invalidFields = payrollFields.filter(([key]) => !validField(key, values[key])).map(([, label]) => label);
  const salary = salaryChanges.filter(item => item.person === person && item.effective < `${month}-32`)
    .sort((a, b) => b.effective.localeCompare(a.effective))[0];
  const recordsReady = recordsCompany === company;
  const savedCount = recordsReady ? employees.filter(employee => records[`${employee.id}_${month}`]).length : 0;
  async function exportExcel() {
    if (!recordsReady || !savedCount || exporting) return;
    setExporting(true);
    try {
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      const blob = await writeExcelFile(payrollWorkbook(month, employees, records)).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `apuracao-folha-${month}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus(`Excel gerado com ${savedCount} apurações salvas de ${month.split('-').reverse().join('/')}.`);
    } catch { setStatus('Não foi possível gerar o Excel. Tente novamente.'); }
    finally { setExporting(false); }
  }
  async function save(event) {
    event.preventDefault();
    if (!person || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !validPayroll(values) || totals.net < 0 || busy) {
      setStatus(invalidFields.length ? `Corrija os valores de: ${invalidFields.join(', ')}.` : 'Confira o período e os valores. O líquido não pode ser negativo.'); return;
    }
    if (!window.confirm(`Salvar apuração de ${employees.find(p => p.id === person)?.name} para ${month.split('-').reverse().join('/')}?`)) return;
    setBusy(true);
    try {
      const ref = doc(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles', `${person}_${month}`);
      await runTransaction(db, async transaction => {
        const previous = await transaction.get(ref);
        const saved = previous.data();
        if ((saved?.revision || 0) !== baseRevision) throw new Error('payroll-revision-conflict');
        const revision = baseRevision + 1;
        const nextValues = payrollValuesForSave(saved?.values, values);
        const changed = saved && payrollRevisionChanges(saved.values, nextValues).length > 0;
        const data = { person, month, values: nextValues, note: note.trim(), revision, updatedBy: uid, updatedAt: serverTimestamp(),
          ...(changed && changeReason.trim() ? { changeReason: changeReason.trim() } : {}) };
        transaction.set(ref, data);
        transaction.set(doc(ref, 'history', String(revision)), data);
      });
      setBaseRevision(baseRevision + 1);
      setChangeReason('');
      setDirty(false);
      setStatus('Apuração salva com histórico.');
    } catch (error) {
      setStatus(error.message === 'payroll-revision-conflict'
        ? 'Outra pessoa atualizou a apuração. Use “Carregar revisão salva” e confira seus ajustes antes de salvar novamente.'
        : 'Falha ao salvar. Confira a conexão e a permissão de RH confidencial.');
    }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:p-5">
    <h3 className="text-lg font-bold">Apuração mensal da folha</h3>
    <p className="text-sm text-slate-600 dark:text-slate-300">Escolha a competência e o colaborador. Preencha apenas os valores aplicáveis; os totais são atualizados na hora.</p>
    <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={exportExcel} disabled={!recordsReady || !savedCount || exporting}
      className="rounded-xl border border-blue-400 px-4 py-2 font-semibold text-blue-800 disabled:opacity-50 dark:text-blue-300">{exporting ? 'Gerando Excel…' : 'Exportar Excel'}</button>
      <span className="text-sm text-slate-600 dark:text-slate-300">{savedCount} apurações salvas nesta competência · resumo e rubricas</span></div>
    {recordsReady && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && <PayrollBatchReview key={company + month} {...{ db, company, uid, month, employees, records }} />}
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Competência<input required type="month" value={month} onChange={e => choose(person, e.target.value)} className={fieldClass} /></label>
        <div>Colaborador<PurchaseSelect label="Colaborador da folha" searchPlaceholder="Buscar por nome" value={person} onChange={id => choose(id, month)} required placeholder="Selecione" options={employees.map(p => [p.id, p.name])} /></div>
      </div>
      <div className="hidden lg:block">
        <h4 className="mb-2 font-semibold">Equipe nesta competência</h4>
        <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-100 dark:bg-slate-800"><tr>
            <th scope="col" className="p-3">Colaborador</th><th scope="col" className="p-3">Bruto</th><th scope="col" className="p-3">Descontos</th><th scope="col" className="p-3">Líquido</th><th scope="col" className="p-3">Situação</th>
          </tr></thead><tbody>{employees.map(employee => {
            const record = records[`${employee.id}_${month}`];
            const sum = record && payrollTotals(record.values);
            return <tr key={employee.id} className={`border-t border-slate-200 dark:border-slate-700 ${person === employee.id ? 'bg-blue-50 dark:bg-slate-800' : ''}`}>
              <th scope="row" className="p-3 font-medium"><button type="button" className="text-left text-blue-700 underline dark:text-blue-300" onClick={() => choose(employee.id, month)}>{employee.name}</button></th>
              <td className="p-3 tabular-nums">{sum ? money.format(sum.gross) : '—'}</td><td className="p-3 tabular-nums">{sum ? money.format(sum.deductions) : '—'}</td><td className="p-3 tabular-nums">{sum ? money.format(sum.net) : '—'}</td>
              <td className="p-3">{record ? `Salvo · rev. ${record.revision}` : 'Pendente'}</td>
            </tr>;
          })}</tbody></table>
        </div>
      </div>
      {person && <>
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{selected ? `Apuração salva · revisão ${selected.revision}` : 'Novo lançamento'}</span>
          {dirty && <span className="text-amber-700 dark:text-amber-300">Alterações não salvas</span>}
          {salary && <button type="button" className="rounded-xl border border-blue-300 px-3 py-2 font-semibold text-blue-800 dark:text-blue-300"
            onClick={() => { setValues(current => ({ ...current, base: Number(salary.amount).toFixed(2) })); setDirty(true); setStep(0); }}>
            Preencher salário vigente · {money.format(salary.amount)}
          </button>}</div>
        <PayrollSpreadsheetImport key={`${person}_${month}`} company={company} savedValues={recordsReady ? selected?.values : undefined} month={month} personName={employees.find(employee => employee.id === person)?.name || 'colaborador'}
          onApply={imported => { setValues(current => ({ ...current, ...imported })); setDirty(true); setStatus('Valores importados para conferência. Salve a apuração após revisar.'); }} />
        <nav aria-label="Etapas da apuração" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 sm:grid-cols-4 p-1 dark:bg-slate-800">
          {groups.map(([, title], index) => <button key={title} type="button" aria-current={step === index ? 'step' : undefined} onClick={() => { setStep(index); setShowAll(false); }}
            className={`rounded-lg px-1 py-2 text-xs font-semibold sm:text-sm ${step === index ? 'bg-blue-800 text-white' : 'text-slate-700 dark:text-slate-200'}`}>{index + 1}. {title}</button>)}
        </nav>
        <fieldset className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><legend className="px-2 font-semibold">{groups[step][1]}</legend>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Valores em reais. Deixe em branco o que não se aplica.</p>
          <div className="space-y-3 lg:hidden">{visibleFields.map(([key, label]) => <label key={key} className="block text-sm font-medium">{label}<input type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" value={values[key] ?? ''} aria-invalid={!validField(key, values[key])}
            onChange={e => { setValues(current => ({ ...current, [key]: normalizeAmount(e.target.value) })); setDirty(true); setStatus(''); }} className={fieldClass} /></label>)}</div>
          <div className="hidden overflow-x-auto lg:block"><table className="w-full text-left text-sm"><thead><tr className="border-b dark:border-slate-700"><th scope="col" className="p-2">Descrição</th><th scope="col" className="w-56 p-2">Valor (R$)</th></tr></thead><tbody>
            {visibleFields.map(([key, label]) => <tr key={key} className="border-b border-slate-100 dark:border-slate-800"><th scope="row" className="p-2 font-medium"><label htmlFor={`payroll-${key}`}>{label}</label></th><td className="p-2"><input id={`payroll-${key}`} type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" value={values[key] ?? ''} aria-invalid={!validField(key, values[key])}
              onChange={e => { setValues(current => ({ ...current, [key]: normalizeAmount(e.target.value) })); setDirty(true); setStatus(''); }} className={fieldClass} /></td></tr>)}</tbody></table></div>
          {hiddenCount > 0 && <button type="button" onClick={() => setShowAll(true)} className="mt-3 rounded-lg border px-3 py-2 text-sm font-semibold">Mostrar mais {hiddenCount} campos</button>}
          {showAll && <button type="button" onClick={() => setShowAll(false)} className="mt-3 rounded-lg border px-3 py-2 text-sm font-semibold">Mostrar apenas campos principais</button>}
        </fieldset>
        {group !== 'reference' && <div className="flex justify-between gap-2 rounded-xl bg-blue-50 p-3 text-sm dark:bg-slate-800"><span>{step === 0 ? 'Bruto' : step === 1 ? 'Líquido estimado' : 'Custo total estimado'}</span><strong className="tabular-nums">{money.format(step === 0 ? totals.gross : step === 1 ? totals.net : totals.totalCost)}</strong></div>}
        {step < groups.length - 1 && <button type="button" onClick={() => { setStep(step + 1); setShowAll(false); }} className="rounded-xl border border-blue-400 px-4 py-2 font-semibold text-blue-800 dark:text-blue-300">Próximo: {groups[step + 1][1]}</button>}
        {group === 'employer' && <p className="text-xs text-slate-600 dark:text-slate-300">Informe os tributos conforme a folha oficial. Esta apuração não substitui o processamento contábil.</p>}
        <label className="block">Observações<textarea maxLength={1500} value={note} onChange={e => { setNote(e.target.value); setDirty(true); }} placeholder="Informações adicionais, se aplicável" className={`${fieldClass} min-h-20`} /></label>
        {selected && selected.revision !== baseRevision && <button type="button" onClick={() => choose(person, month)} className="rounded-lg border px-3 py-2 text-sm font-semibold">Carregar revisão salva</button>}
        {changedRubrics.length > 0 && <label className="block font-medium">Justificativa das alterações (opcional)
          <span className="block text-sm font-normal">{changedRubrics.map(item => item.label).join(', ')}</span>
          <textarea maxLength={1500} value={changeReason} onChange={event => setChangeReason(event.target.value)}
            placeholder="Explique o motivo das alterações nas rubricas listadas." className={`${fieldClass} min-h-20`} />
        </label>}
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-blue-50 p-4 dark:bg-slate-800 sm:grid-cols-3">{[
          ['Bruto', totals.gross], ['Descontos', totals.deductions], ['Líquido estimado', totals.net],
          ['Tributos informados', totals.taxes], ['Encargos e provisões', totals.employer], ['Custo total estimado', totals.totalCost],
        ].map(([label, amount]) => <div key={label}><dt className="text-xs">{label}</dt><dd className="font-bold tabular-nums">{money.format(amount)}</dd></div>)}</dl>
        {invalidFields.length > 0 && <p className="text-sm text-red-700 dark:text-red-300">Corrija os valores de: {invalidFields.join(', ')}.</p>}
        {totals.net < 0 && <p className="text-sm text-red-700 dark:text-red-300">Os descontos excedem o bruto.</p>}
        <button disabled={busy || !validPayroll(values) || totals.net < 0} className="w-full rounded-xl bg-blue-800 px-4 py-3 font-semibold text-white disabled:opacity-50 sm:w-auto">{busy ? 'Salvando…' : 'Salvar apuração'}</button>
        {selected && <details><summary className="cursor-pointer font-semibold">Histórico · {history.length} revisões</summary>
          <ol className="mt-2 space-y-2">{history.map(item => {
            const previous = historyByRevision.get(item.revision - 1);
            const changes = previous ? payrollRevisionChanges(previous.values, item.values) : [];
            const displayCents = amount => amount == null ? 'Sem valor' : money.format(amount / 100);
            return <li key={item.revision} className="rounded-lg border p-2">
              <p>Revisão {item.revision} · {item.updatedAt?.toDate().toLocaleString('pt-BR') || 'Aguardando registro'} · {employees.find(employee => employee.id === item.updatedBy)?.name || item.updatedBy}</p>
              {changes.length > 0 && <ul className="list-disc pl-5">{changes.map(({ key, label, before, after }) =>
                <li key={key}>{label} · {displayCents(before)} → {displayCents(after)}</li>)}</ul>}
              {item.changeReason && <p><strong>Justificativa</strong> · {item.changeReason}</p>}
              {item.note && <p>{item.note}</p>}
            </li>;
          })}</ol>
        </details>}
      </>}
    </form><p role="status" aria-live="polite" className="text-sm">{status}</p>
  </section>;
}
