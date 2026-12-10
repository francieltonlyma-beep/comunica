import { useId, useState } from 'react';
import { payrollCustomRubricGroups } from './usePayrollCustomRubrics.js';

const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600';
const input = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';
const messages = {
  'custom-rubric-label': 'Informe um nome de até 80 caracteres.',
  'custom-rubric-group': 'Selecione o tipo da rubrica.',
  'custom-rubric-duplicate': 'Já existe uma rubrica com esse nome.',
  'custom-rubric-limit': 'A empresa atingiu o limite de 50 rubricas personalizadas.',
  'custom-rubric-offline': 'Aguarde a confirmação do catálogo ou confira a conexão.',
};

export default function PayrollCustomRubricEditor({ create, ready, error }) {
  const editorId = useId();
  const [expanded, setExpanded] = useState(false);
  const [label, setLabel] = useState('');
  const [group, setGroup] = useState('earning');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  async function save() {
    if (!ready || busy || !label.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      await create({ label, group });
      setLabel('');
      setStatus({ text: 'Rubrica criada. Você já pode procurá-la em Lançar rubricas.', error: false });
    } catch (failure) {
      setStatus({ text: messages[failure.message] || 'Não foi possível criar a rubrica. Confira as permissões e a conexão.', error: true });
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <button type="button" className={button} aria-expanded={expanded} aria-controls={editorId} disabled={busy}
      onClick={() => setExpanded(previous => !previous)}>{expanded ? 'Fechar cadastro de rubrica' : 'Criar rubrica personalizada'}</button>
    <div id={editorId} hidden={!expanded} className="space-y-2">
      <p className="text-xs text-slate-600 dark:text-slate-300">
        A rubrica fica disponível para toda a empresa. O tipo não pode mudar depois, para preservar o histórico e os cálculos.
      </p>
      {error && <p role="status" className="text-xs text-red-700 dark:text-red-300">Não foi possível consultar o catálogo de rubricas.</p>}
      {!ready && !error && <p role="status" className="text-xs text-slate-600 dark:text-slate-300">Aguardando a confirmação do catálogo…</p>}
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="grid gap-1 text-sm font-semibold">Nome da rubrica
          <input type="text" className={input} value={label} maxLength={80} placeholder="Ex.: Bônus de certificação" disabled={!ready || busy}
            onChange={event => { setLabel(event.target.value); setStatus(null); }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void save(); } }} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Tipo da rubrica
          <select className={input} value={group} disabled={!ready || busy}
            onChange={event => { setGroup(event.target.value); setStatus(null); }}>
            {Object.entries(payrollCustomRubricGroups).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={!ready || busy || !label.trim()} onClick={save}>
          {busy ? 'Criando…' : 'Criar rubrica'}
        </button>
      </div>
      {status && <p role="status" className={status.error ? 'text-xs text-red-700 dark:text-red-300' : 'text-xs text-green-800 dark:text-green-300'}>{status.text}</p>}
    </div>
  </div>;
}
