import { useState } from 'react';
import { accountingPayrollCatalog } from './payrollExcel.js';
import { payrollLabelKey } from './payrollImport.js';
import { payrollDisplayLabel } from './payrollModel.js';
import { payrollFieldUiGroup } from './payrollFieldFilters.js';

const groups = [
  ['earning', 'Proventos'], ['deduction', 'Descontos'],
  ['employer', 'Encargos e bases'],
];
const control = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600';
const field = 'w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white';

export default function PayrollAccountingExport({ disabled, onExport, customFields }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // null tracks the complete catalog, including asynchronously loaded rubrics.
  const [selection, setSelection] = useState(null);
  const catalog = accountingPayrollCatalog(customFields);
  const defaultSelection = catalog.map(([key]) => key);
  const selected = selection === null ? defaultSelection : defaultSelection.filter(key => selection.includes(key));
  const term = payrollLabelKey(search);
  const visible = catalog.filter(([key, label, group]) =>
    !term || payrollLabelKey(payrollDisplayLabel(key, label, group)).includes(term));
  const exportable = selected.length > 0 && !disabled;

  function toggle(key) {
    setSelection(current => {
      const keys = current ?? defaultSelection;
      return keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key];
    });
  }

  async function download() {
    if (!exportable) return;
    await onExport(selected);
  }

  return <div className="relative">
    <button type="button" className={control} disabled={disabled && !open} aria-expanded={open}
      onClick={() => setOpen(current => !current)}>Exportar folha para contabilidade</button>
    {open && <section aria-label="Campos do Excel contábil"
      className="mt-2 w-full space-y-3 rounded-xl border border-slate-300 bg-white p-4 text-sm shadow-md dark:border-slate-600 dark:bg-slate-900 sm:w-[min(26rem,90vw)]">
      <div>
        <h4 className="font-semibold">Selecione os campos do Excel contábil</h4>
        <p className="mt-1 text-slate-600 dark:text-slate-300">Identificação e competência sempre incluídas. O arquivo não inclui o rateio nem os complementos internos.</p>
      </div>
      <label className="block font-medium">Buscar rubrica
        <input className={field} type="search" value={search} placeholder="Ex.: domingo ou INSS"
          onChange={event => setSearch(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={control} onClick={() => setSelection(null)}>Selecionar todas</button>
        <button type="button" className={control} onClick={() => setSelection([])}>Limpar seleção</button>
      </div>
      <div className="max-h-60 space-y-3 overflow-auto">
        {groups.map(([kind, heading]) => {
          const items = visible.filter(([, , group]) => payrollFieldUiGroup(group) === kind);
          return items.length > 0 && <fieldset key={kind} className="space-y-1">
            <legend className="text-sm font-semibold">{heading}</legend>
            {items.map(([key, label, group]) => <label key={key} className="flex min-h-8 items-center gap-2">
              <input type="checkbox" checked={selected.includes(key)} onChange={() => toggle(key)} />
              <span>{payrollDisplayLabel(key, label, group)}</span>
            </label>)}
          </fieldset>;
        })}
        {!visible.length && <p>Nenhuma rubrica encontrada.</p>}
      </div>
      <p aria-live="polite" className="text-slate-600 dark:text-slate-300">
        {selected.length} de {defaultSelection.length} rubricas selecionadas.
        {selected.length !== defaultSelection.length && ' A seleção parcial não inclui os totais completos da folha.'}
      </p>
      <button type="button" onClick={download} disabled={!exportable}
        className="rounded-lg bg-blue-800 px-3 py-2 font-semibold text-white disabled:opacity-50">
        Baixar Excel selecionado
      </button>
    </section>}
  </div>;
}
