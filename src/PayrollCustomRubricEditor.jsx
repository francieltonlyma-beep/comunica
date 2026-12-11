import { useId, useState } from 'react';
import { payrollCustomRubricGroups } from './usePayrollCustomRubrics.js';

const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600';
const input = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';
const messages = {
  'custom-rubric-label': 'Informe um nome de até 80 caracteres.',
  'custom-rubric-group': 'Selecione o tipo da rubrica.',
  'custom-rubric-duplicate': 'Já existe uma rubrica com esse nome.',
  'custom-rubric-limit': 'A empresa atingiu o limite de 50 rubricas personalizadas.',
  'custom-rubric-unsaved-payroll': 'Salve ou descarte a alteração desta rubrica antes de arquivá-la.',
  'custom-rubric-offline': 'Aguarde a confirmação do catálogo ou confira a conexão.',
};

export default function PayrollCustomRubricEditor({ create, setArchived, fields, archivedKeys, ready, error }) {
  const editorId = useId();
  const [expanded, setExpanded] = useState(false);
  const [label, setLabel] = useState('');
  const [group, setGroup] = useState('earning');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [archivingKey, setArchivingKey] = useState('');
  const writing = busy || Boolean(archivingKey);

  async function save() {
    if (!ready || writing || !label.trim()) return;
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

  async function changeArchive(key, name, archived) {
    if (!ready || writing) return;
    if (archived && !window.confirm(`Arquivar “${name}” para toda a empresa? Os lançamentos já salvos continuarão no histórico e nas exportações.`)) return;
    setArchivingKey(key);
    setStatus(null);
    try {
      await setArchived(key, archived);
      setStatus({ text: archived ? 'Rubrica arquivada. Ela não estará disponível para novos lançamentos.' : 'Rubrica reativada.', error: false });
    } catch (failure) {
      setStatus({ text: messages[failure.message] || 'Não foi possível atualizar a rubrica. Confira suas permissões e tente novamente.', error: true });
    } finally {
      setArchivingKey('');
    }
  }

  return <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <button type="button" className={button} aria-expanded={expanded} aria-controls={editorId} disabled={writing}
      onClick={() => setExpanded(previous => !previous)}>{expanded ? 'Fechar rubricas personalizadas' : 'Gerenciar rubricas personalizadas'}</button>
    <div id={editorId} hidden={!expanded} className="space-y-2">
      <p className="text-xs text-slate-600 dark:text-slate-300">
        A rubrica fica disponível para toda a empresa. O tipo não pode mudar depois, para preservar o histórico e os cálculos.
      </p>
      {error && <p role="status" className="text-xs text-red-700 dark:text-red-300">Não foi possível consultar o catálogo de rubricas.</p>}
      {!ready && !error && <p role="status" className="text-xs text-slate-600 dark:text-slate-300">Aguardando a confirmação do catálogo…</p>}
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="grid gap-1 text-sm font-semibold">Nome da rubrica
          <input type="text" className={input} value={label} maxLength={80} placeholder="Ex.: Bônus de certificação" disabled={!ready || writing}
            onChange={event => { setLabel(event.target.value); setStatus(null); }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void save(); } }} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Tipo da rubrica
          <select className={input} value={group} disabled={!ready || writing}
            onChange={event => { setGroup(event.target.value); setStatus(null); }}>
            {Object.entries(payrollCustomRubricGroups).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={!ready || writing || !label.trim()} onClick={save}>
          {busy ? 'Criando…' : 'Criar rubrica'}
        </button>
      </div>
      {fields.length > 0 && <ul aria-label="Rubricas personalizadas da empresa" className="max-h-72 divide-y divide-slate-200 overflow-auto rounded-lg border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
        {fields.map(([key, name, type]) => {
          const archived = archivedKeys.has(key);
          return <li key={key} className="flex flex-wrap items-center justify-between gap-2 p-2">
            <span className="min-w-0 break-words text-sm"><strong>{name}</strong>
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                {payrollCustomRubricGroups[type]}{archived ? ' · Arquivada' : ''}
              </span>
            </span>
            <button type="button" className={button} disabled={!ready || writing}
              aria-label={`${archived ? 'Reativar' : 'Arquivar'} rubrica ${name}`}
              onClick={() => changeArchive(key, name, !archived)}>
              {archivingKey === key ? 'Salvando…' : archived ? 'Reativar' : 'Arquivar'}
            </button>
          </li>;
        })}
      </ul>}
      {status && <p role="status" className={status.error ? 'text-xs text-red-700 dark:text-red-300' : 'text-xs text-green-800 dark:text-green-300'}>{status.text}</p>}
    </div>
  </div>;
}
