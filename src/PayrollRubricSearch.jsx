import { useState } from 'react';
import { normalizePayrollFieldLabel, payrollFieldGroups } from './payrollFieldFilters.js';

const input = 'min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600';

export default function PayrollRubricSearch({ query, onQuery, completion, onCompletion, group, onGroup, active, count, renaming, renameError, onRenaming }) {
  return <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end">
      <label className="grid gap-1 text-sm font-semibold">Buscar rubrica
        <input type="search" className={input} value={query} onChange={event => onQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
          placeholder="Ex.: salário, feriado, débito" />
      </label>
      <label className="grid gap-1 text-sm font-semibold">Preenchimento
        <select className={input} value={completion} onChange={event => onCompletion(event.target.value)}>
          <option value="all">Todos os campos</option>
          <option value="empty">Sem lançamento</option>
          <option value="filled">Preenchidos</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Grupo de rubricas
        <select className={input} value={group} onChange={event => onGroup(event.target.value)}>
          <option value="all">Todos os grupos</option>
          {payrollFieldGroups.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <button type="button" className={button} disabled={!active} onClick={() => { onQuery(''); onCompletion('all'); onGroup('all'); }}>
        Limpar filtros
      </button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="text-xs text-slate-600 dark:text-slate-300">
        {active ? `${count} ${count === 1 ? 'campo encontrado' : 'campos encontrados'}.`
          : 'Busque em todos os grupos, incluindo campos opcionais.'}
      </p>
      <button type="button" className={button} aria-pressed={renaming} onClick={onRenaming}>
        {renaming ? 'Concluir edição de nomes' : 'Editar nomes das rubricas'}
      </button>
    </div>
    {renaming && renameError && <p role="status" className="text-xs text-red-700 dark:text-red-300">Não foi possível consultar os nomes de exibição.</p>}
    {renaming && <p className="text-xs text-slate-600 dark:text-slate-300">Os nomes de exibição valem para a empresa. Cálculos, natureza C/D e nomes contábeis não mudam.</p>}
  </div>;
}

export function PayrollRubricLabelEditor({ field, original, alias, save, ready }) {
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(raw) {
    setBusy(true);
    setStatus('');
    try {
      await save(field, raw);
      setDraft(null);
      setStatus(raw.trim() ? 'Nome salvo.' : 'Nome padrão restaurado.');
    } catch {
      setStatus('Não foi possível salvar. Confira suas permissões e tente novamente.');
    } finally { setBusy(false); }
  }
  const value = draft ?? alias ?? '';
  const changed = normalizePayrollFieldLabel(value) !== (alias || '');
  return <div className="space-y-2 border-t border-slate-200 pt-2 text-xs dark:border-slate-700">
    <label className="grid gap-1">Nome de exibição de {original}
      <input className={input} type="text" value={value} maxLength={80} placeholder={original} disabled={!ready || busy}
        onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
        onChange={event => { setDraft(event.target.value); setStatus(''); }} />
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={!ready || busy || !changed} onClick={() => submit(value)}>Salvar nome</button>
      {alias && <button type="button" className={button} disabled={!ready || busy} onClick={() => submit('')}>Restaurar padrão</button>}
    </div>
    {status && <p role="status">{status}</p>}
  </div>;
}
