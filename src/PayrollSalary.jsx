import { salarySuggestion } from './payrollSuggestion.js';
import { payrollReferenceUnits } from './payrollReferences.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const field = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-sm tabular-nums text-slate-900 dark:bg-slate-900 dark:text-white';
export default function PayrollSalary({ label, contract, registered, changed, divisor, simulate, reference,
  updateReference, amount, updateAmount, invalid, children }) {
  const daily = reference.unit === 'days';
  const full = daily && !reference.value.trim();
  const suggestion = daily ? salarySuggestion(contract, full ? '1' : reference.value, full ? '1' : divisor) : null;
  const same = amount !== '' && suggestion !== null && Number(amount) === Number(suggestion);
  function apply() {
    if (amount && !window.confirm('Substituir o provento do mês por ' + money.format(suggestion) + '?')) return;
    updateAmount(suggestion);
  }
  return <section className="col-span-full space-y-3 rounded-xl border border-sky-300 bg-sky-50/60 p-3 text-sm dark:border-sky-800 dark:bg-sky-950/30">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-bold">{label}</h4>
      <span className="text-xs">Somente o provento do mês entra no saldo.</span>
    </div>
    <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div>
        {registered ? <><p>Salário contratual</p><p className="mt-1 text-xl font-bold tabular-nums">{money.format(contract)}</p>
          <p className="text-xs">Vigente desde {registered.effective.split('-').reverse().join('/')}</p></> :
          <label>Salário para simulação (R$)<input className={field} inputMode="decimal" placeholder="0,00"
            value={contract} onChange={e => simulate({ contract: e.target.value })} />
            <span className="text-xs">{changed ? 'Reajuste no mês. Confira os períodos.' : 'Sem salário vigente.'} Simulação temporária.</span></label>}
      </div>
      <label>Referência
        <div className="flex gap-1">
          <input aria-label="Quantidade de referência do salário" inputMode="decimal" className={field} value={reference.value}
            placeholder={daily ? 'Ex.: 15' : 'Quantidade'} onChange={e => updateReference({ value: e.target.value })} />
          <select aria-label="Unidade da referência salarial" className={field} value={reference.unit} onChange={e => updateReference({ unit: e.target.value })}>
            {Object.entries(payrollReferenceUnits).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </div>
      </label>
      {daily ? <label>Divisor em dias<input className={field} inputMode="decimal" value={divisor}
        onChange={e => simulate({ divisor: e.target.value })} /><span className="text-xs">Ajustável para esta simulação</span></label> :
        <p>Para calcular o proporcional, escolha dias. Nas demais unidades, informe o provento manualmente.</p>}
      <label className="font-bold text-emerald-800 dark:text-emerald-300" htmlFor="rubric-base">Provento do mês (R$)
        <input id="rubric-base" className={field} placeholder="0,00" inputMode="decimal" autoComplete="off"
          aria-invalid={invalid} value={amount} onChange={e => updateAmount(e.target.value)} />
      </label>
    </div>
    {suggestion !== null ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 dark:bg-slate-900">
      <p>{full ? 'Mês integral' : money.format(Number(String(contract).replace(',', '.'))) + ' ÷ ' + divisor + ' × ' + reference.value + ' dias'} · <strong>{money.format(suggestion)}</strong></p>
      <button type="button" className="rounded-lg bg-blue-800 px-3 py-2 font-semibold text-white disabled:opacity-60" disabled={same} onClick={apply}>
        {same ? 'Valor já lançado' : full ? 'Aplicar salário integral' : 'Aplicar proporcional'}
      </button>
    </div> : daily && <p>Confira o salário e os dias. Para simular, informe um divisor maior que zero e até 31, igual ou superior aos dias lançados.</p>}
    {amount && !same && suggestion !== null && <p className="text-xs">O provento digitado difere da sugestão. Ele será mantido até você aplicar outro valor.</p>}
    {children}
  </section>;
}
