import { useEffect } from 'react';
import { emptyPayrollPresetEntries, payrollCompetenceEnd, preparePayrollParameterDraft } from './payrollEmployeeParameters.js';
import { usePayrollPresets } from './usePayrollPresets.js';

export default function PayrollPresetShortcut({ db, company, person, month, values, referenceDrafts, busy, onApply, onManage, onAutoApply, autoEligible }) {
  const { saved } = usePayrollPresets({ db, company, person });
  const prepared = preparePayrollParameterDraft(saved?.value ?? [], payrollCompetenceEnd(month), null);
  useEffect(() => {
    if (autoEligible && !busy && saved?.value) {
      onAutoApply(preparePayrollParameterDraft(saved.value, payrollCompetenceEnd(month), null));
    }
  }, [autoEligible, busy, saved, month, onAutoApply]);
  const entries = emptyPayrollPresetEntries(prepared, values, referenceDrafts);
  const available = Object.keys(entries.values).length + Object.keys(entries.referenceDrafts).length;
  const total = Object.keys(prepared.values).length + Object.keys(prepared.referenceDrafts).length;
  return <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" aria-label="Preenchimento padrão">
    <div>
      <h4 className="text-sm font-bold">Preenchimento padrão</h4>
      <p className="text-xs">Padrões vigentes são sugeridos automaticamente em novas apurações; valores já lançados são preservados.</p>
      <p className="text-xs" aria-live="polite">{saved?.error ? 'Não foi possível consultar os padrões.' : !saved
        ? 'Consultando os padrões do funcionário…' : available
          ? `${available} campo(s) vazio(s) podem receber os padrões vigentes.`
          : total ? 'Os campos com padrão vigente já estão preenchidos.' : 'Nenhum padrão aplicável no início desta competência.'}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg bg-blue-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        disabled={busy || !saved?.value || !available} onClick={() => onApply(prepared)}>Aplicar padrões aos campos vazios</button>
      <button type="button" className="rounded-lg border px-3 py-2 text-sm font-semibold"
        disabled={busy} onClick={onManage}>Configurar padrões do funcionário</button>
    </div>
  </section>;
}

