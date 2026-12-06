import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import PurchaseSelect from './PurchaseSelect.jsx';
import { emptyPayroll, payrollFields, payrollTotals, validPayroll } from './payrollModel.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const groups = [['earning', 'Proventos'], ['deduction', 'Descontos'], ['employer', 'Encargos e provisões da empresa']];

export default function PayrollWorkspace({ db, company, uid, employees, today }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState('');
  const [records, setRecords] = useState({});
  const [salaryChanges, setSalaryChanges] = useState([]);
  const [values, setValues] = useState({ ...emptyPayroll });
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const selected = records[`${person}_${month}`];

  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles'),
    snapshot => setRecords(Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()]))),
    () => setStatus('Não foi possível consultar as apurações. Verifique a permissão de RH confidencial.')), [db, company]);
  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'salaryChanges'),
    snapshot => setSalaryChanges(snapshot.docs.map(item => item.data())),
    () => setStatus('Não foi possível consultar os salários vigentes.')), [db, company]);

  function choose(nextPerson, nextMonth) {
    const saved = records[`${nextPerson}_${nextMonth}`];
    setPerson(nextPerson);
    setMonth(nextMonth);
    setValues({ ...emptyPayroll, ...saved?.values });
    setNote(saved?.note || '');
    setHistory([]);
    setStatus('');
  }

  useEffect(() => {
    if (!selected) return undefined;
    return onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company,
      'payrollCycles', `${person}_${month}`, 'history'), snapshot =>
      setHistory(snapshot.docs.map(item => item.data()).sort((a, b) => b.revision - a.revision)),
    () => setStatus('Não foi possível consultar o histórico da apuração.'));
  }, [db, company, month, person, selected]);

  const totals = payrollTotals(values);
  const salary = salaryChanges.filter(item => item.person === person && item.effective < `${month}-32`)
    .sort((a, b) => b.effective.localeCompare(a.effective))[0];
  async function save(event) {
    event.preventDefault();
    if (!person || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !validPayroll(values) || totals.net < 0 || busy) {
      setStatus('Confira o período e os valores. O líquido não pode ser negativo.'); return;
    }
    if (!window.confirm(`Salvar apuração de ${employees.find(p => p.id === person)?.name} para ${month.split('-').reverse().join('/')}?`)) return;
    setBusy(true);
    try {
      const ref = doc(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles', `${person}_${month}`);
      await runTransaction(db, async transaction => {
        const previous = await transaction.get(ref);
        const revision = (previous.data()?.revision || 0) + 1;
        const data = { person, month, values, note: note.trim(), revision, updatedBy: uid, updatedAt: serverTimestamp() };
        transaction.set(ref, data);
        transaction.set(doc(ref, 'history', String(revision)), data);
      });
      setStatus('Apuração salva com histórico.');
    } catch { setStatus('Falha ao salvar. Confira a conexão e a permissão de RH confidencial.'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
    <h3 className="text-lg font-bold">Apuração mensal da folha</h3>
    <p className="text-slate-600">Registre valores por colaborador e competência. Informe os tributos apurados pela folha oficial; os totais são calculados automaticamente. Esta apuração não substitui o processamento contábil.</p>
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Competência<input required type="month" value={month} onChange={e => choose(person, e.target.value)} className="block w-full rounded-xl border p-2" /></label>
        <label>Colaborador<PurchaseSelect label="Colaborador da folha" searchPlaceholder="Buscar por nome" value={person} onChange={id => choose(id, month)} required placeholder="Selecione" options={employees.map(p => [p.id, p.name])} /></label>
      </div>
      {person && <>
        {salary && <button type="button" className="rounded-xl border border-blue-300 px-3 py-2 font-semibold text-blue-800"
          onClick={() => setValues(current => ({ ...current, base: Number(salary.amount).toFixed(2) }))}>
          Usar salário vigente · {money.format(salary.amount)}
        </button>}
        <p className="text-xs text-slate-600">Registre complementos e dias sem registro conforme a documentação da empresa. Confirme incidências e regularização com o responsável pela folha.</p>
        {groups.map(([group, title]) => <fieldset key={group} className="rounded-xl border p-3"><legend className="px-2 font-semibold">{title}</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{payrollFields.filter(([, , kind]) => kind === group).map(([key, label]) =>
            <label key={key}>{label}<input type="number" min="0" max="10000000" step="0.01" inputMode="decimal" value={values[key] ?? ''}
              onChange={e => setValues(current => ({ ...current, [key]: e.target.value }))} className="block w-full rounded-xl border p-2" /></label>)}</div>
        </fieldset>)}
        <label className="block">Observações<textarea maxLength={1500} value={note} onChange={e => setNote(e.target.value)} className="block min-h-20 w-full rounded-xl border p-2" /></label>
        <dl className="grid gap-3 rounded-xl bg-blue-50 p-4 sm:grid-cols-3">{[
          ['Bruto', totals.gross], ['Descontos', totals.deductions], ['Líquido estimado', totals.net],
          ['Tributos informados', totals.taxes], ['Encargos e provisões', totals.employer], ['Custo total estimado', totals.totalCost],
        ].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className="font-bold tabular-nums">{money.format(amount)}</dd></div>)}</dl>
        <button disabled={busy || !validPayroll(values) || totals.net < 0} className="rounded-xl bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Salvando…' : 'Salvar apuração'}</button>
        {selected && <details><summary className="cursor-pointer font-semibold">Histórico · {history.length} revisões</summary>
          <ol className="mt-2 space-y-2">{history.map(item => <li key={item.revision} className="rounded-lg border p-2">Revisão {item.revision} · {item.updatedAt?.toDate().toLocaleString('pt-BR') || 'Aguardando registro'} · líquido {money.format(payrollTotals(item.values).net)}{item.note && <p>{item.note}</p>}</li>)}</ol>
        </details>}
      </>}
    </form><p role="status">{status}</p>
  </section>;
}
