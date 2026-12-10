import { useState } from 'react';
import { parsePayrollAmount } from './payrollImport.js';
import { estimateComplementTaxDifference, estimateMonthlyPayrollTaxes, hasMonthlyPayrollTaxTable, taxEstimateRubrics } from './payrollTaxes.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const control = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-800';
const labels = {
  inssBase: 'Base do INSS', fgtsBase: 'Base do FGTS', taxable: 'Rendimento tributável para IRRF',
  irrfBase: 'Base líquida do IRRF (opcional)', inssDeduction: 'INSS efetivo para a dedução do IRRF (opcional)',
  otherDeductions: 'Outras deduções legais do IRRF', dependents: 'Dependentes para IRRF',
  employerRate: 'Alíquota patronal (%)', otherEmployerRate: 'RAT ajustado e terceiros (%)',
  inss: 'INSS retido', irrf: 'IRRF retido', fgts: 'FGTS',
  employerInss: 'INSS patronal', otherEmployer: 'RAT ajustado e terceiros',
};
const mainFields = ['inssBase', 'fgtsBase', 'taxable'];
const detailFields = ['irrfBase', 'inssDeduction', 'dependents', 'otherDeductions', 'employerRate', 'otherEmployerRate'];
const resultKeys = ['inss', 'irrf', 'fgts', 'employerInss', 'otherEmployer'];
const optional = new Set(['irrfBase', 'inssDeduction', 'employerRate', 'otherEmployerRate']);
const percentage = new Set(['employerRate', 'otherEmployerRate']);
const plainNumeric = new Set(['dependents', 'fgtsRate', ...percentage]);

function validParameter(key, value) {
  if (value === '') return optional.has(key);
  if (key === 'dependents') return /^\d{1,2}$/.test(value);
  if (percentage.has(key)) return /^\d{1,3}([.,]\d{1,4})?$/.test(value) && Number(value.replace(',', '.')) <= 100;
  return parsePayrollAmount(value) !== '';
}

export default function PayrollTaxEstimate({ month, values, gross, manualBases = false, onApply }) {
  const [draft, setDraft] = useState({});
  const [replace, setReplace] = useState(false);
  const [compareComplement, setCompareComplement] = useState(false);
  const input = { inssBase: values.inssBase || '', fgtsBase: values.fgtsBase || '', irrfBase: values.irrfBase || '',
    taxable: '', inssDeduction: '', dependents: '0', otherDeductions: '0', fgtsRate: '8', employerRate: '', otherEmployerRate: '', ...draft };
  const normalized = Object.fromEntries(Object.entries(input).map(([key, value]) => [
    key, plainNumeric.has(key) ? value.replace(',', '.') : parsePayrollAmount(value),
  ]));
  const valid = [...mainFields, ...detailFields].every(key => validParameter(key, input[key]));
  const invalidIrrfBase = normalized.irrfBase && Number(normalized.irrfBase) > Number(normalized.taxable);
  const estimate = valid && !invalidIrrfBase ? estimateMonthlyPayrollTaxes(normalized) : null;
  const outside = Number(values.outsidePay || 0);
  const difference = estimate && compareComplement && outside > 0 ? estimateComplementTaxDifference(normalized, outside) : null;
  const proposed = estimate ? taxEstimateRubrics(estimate) : {};
  const applicable = Object.fromEntries(Object.entries(proposed).filter(([key, value]) =>
    values[key] !== value && (replace || values[key] == null || values[key] === '')));
  const inputField = key => <label key={key} className="block">{labels[key]}
    <input value={input[key]} inputMode={key === 'dependents' ? 'numeric' : 'decimal'}
      aria-invalid={input[key] !== '' && !validParameter(key, input[key])}
      onChange={event => {
        const raw = event.target.value;
        setDraft(current => ({ ...current, [key]: raw }));
      }} className={control} />
  </label>;

  return <details className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
    <summary className="cursor-pointer text-base font-semibold">Estimar INSS, FGTS e IRRF</summary>
    {!hasMonthlyPayrollTaxTable(month) ? <p className="mt-3">Estimativa mensal disponível para as competências de 2026. Para esta competência, informe as rubricas da contabilidade.</p>
      : <div className="mt-3 space-y-3">
        <p>Use as bases do contracheque ou informe os rendimentos com incidência. Revise vínculos simultâneos, férias e 13º com a contabilidade.</p>
        {manualBases && <p>Com proventos personalizados, informe separadamente as bases confirmadas pela contabilidade. O Comunica não presume a incidência dessas rubricas.</p>}
        {!manualBases && Number.isFinite(gross) && gross > 0 && <button type="button" className="rounded-lg border px-3 py-2 font-semibold"
          onClick={() => {
            const base = gross.toFixed(2);
            setDraft(current => ({ ...current, inssBase: base, fgtsBase: base, taxable: base, irrfBase: '' }));
          }}>Usar proventos da apuração nas três bases · {money.format(gross)}</button>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {mainFields.map(inputField)}
          <label>Alíquota do FGTS
            <select value={input.fgtsRate} className={control}
              onChange={event => { const rate = event.target.value; setDraft(current => ({ ...current, fgtsRate: rate })); }}>
              <option value="8">8% · Regra geral</option>
              <option value="2">2% · Aprendiz</option>
              <option value="0">0% · Sem incidência confirmada</option>
            </select>
          </label>
        </div>
        <details className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <summary className="cursor-pointer font-semibold">Deduções do IRRF e alíquotas da empresa</summary>
          <p className="mt-2">Para encargos patronais, informe as alíquotas aplicáveis à empresa. Preencha o INSS efetivo quando quiser reproduzir a dedução do contracheque.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{detailFields.map(inputField)}</div>
        </details>
        {invalidIrrfBase && <p className="text-red-700 dark:text-red-300">A base líquida do IRRF deve ser menor ou igual ao rendimento tributável informado.</p>}
        {estimate && <>
          <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-800 sm:grid-cols-3">
            {resultKeys.map(key => <div key={key}><dt>{labels[key]}</dt>
              <dd className="font-semibold tabular-nums">{estimate[key] == null ? 'Alíquota pendente' : money.format(estimate[key] / 100)}</dd>
            </div>)}
          </dl>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={replace} onChange={event => setReplace(event.target.checked)} />
            Atualizar também rubricas já preenchidas
          </label>
          <button type="button" disabled={!Object.keys(applicable).length}
            className="rounded-lg bg-blue-800 px-3 py-2 font-semibold text-white disabled:opacity-50"
            onClick={() => onApply(applicable)}>
            {Object.keys(applicable).length ? 'Preencher rubricas com a estimativa' : 'Apuração já preenchida'}
          </button>
          {outside > 0 && <div className="space-y-2 rounded-lg border border-amber-300 p-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={compareComplement} onChange={event => setCompareComplement(event.target.checked)} />
              Simular incidência integral sobre o complemento de {money.format(outside)}
            </label>
            {difference && <>
              <p>Impacto estimado se o complemento integrar as bases tributáveis.</p>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{resultKeys.map(key => <div key={key}>
                <dt>{labels[key]} adicional</dt>
                <dd className="font-semibold tabular-nums">{difference[key] == null ? 'Alíquota pendente' : money.format(difference[key] / 100)}</dd>
              </div>)}</dl>
            </>}
          </div>}
        </>}
      </div>}
  </details>;
}
