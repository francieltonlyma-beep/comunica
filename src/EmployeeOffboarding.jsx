import { useId, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { buildEmployeeDossier, downloadEmployeeDossierExcel, openEmployeeDossierPdf } from './employeeDossier.js';
import { displayDay, hrDay } from './personnelModel.js';
import { useEmployeeHistory } from './useEmployeeHistory.js';

const secondary = 'min-h-10 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-600 dark:text-white';
const danger = 'min-h-10 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function EmployeeHistoryPanel({ db, company, uid, onSelect }) {
  const { rows, error, ready } = useEmployeeHistory({ db, company, uid });
  const [showArchive, setShowArchive] = useState(false);
  const [search, setSearch] = useState('');
  const format = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const filtered = rows.filter(item => (item.archived === true) === showArchive &&
    format(`${item.name} ${item.role}`).includes(format(search.trim())))
    .sort((a, b) => String(b.terminationDate).localeCompare(String(a.terminationDate)) || a.name.localeCompare(b.name, 'pt-BR'));
  return <details className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
    <summary className="cursor-pointer font-bold">Histórico de desligamentos · {rows.length}</summary>
    <p className="mt-2 text-sm">Acesso, cargo e gestão da equipe ficam desativados. As fichas e os lançamentos históricos continuam disponíveis ao RH autorizado.</p>
    <div className="my-3 flex flex-wrap items-center gap-2">
      <input type="search" placeholder="Buscar por nome ou cargo" aria-label="Buscar desligados" value={search} onChange={event => setSearch(event.target.value)}
        className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
      <button type="button" onClick={() => setShowArchive(false)} aria-pressed={!showArchive} className={secondary}>Desligados</button>
      <button type="button" onClick={() => setShowArchive(true)} aria-pressed={showArchive} className={secondary}>Arquivo do RH</button>
    </div>
    {error ? <p role="status" className="text-sm">Não foi possível carregar o histórico.</p> : !ready ? <p role="status" className="text-sm">Carregando histórico…</p> :
      filtered.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">{filtered.map(item =>
        <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div><strong>{item.name}</strong><p className="text-sm">{item.role || 'Cargo não informado'} · {displayDay(item.terminationDate)}</p></div>
          <button type="button" onClick={() => onSelect(item)} className={secondary}>Abrir ficha de {item.name}</button>
        </li>)}</ul> : <p className="text-sm">Nenhuma ficha nesta lista.</p>}
  </details>;
}

export default function EmployeeOffboarding({ functionsClient, appId, companyId, uid, target, busy, onClose, onOffboard, onArchived }) {
  const heading = useId();
  const [effective, setEffective] = useState(target.terminationDate || hrDay());
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState('');
  const [dossier, setDossier] = useState(null);
  const [format, setFormat] = useState('');
  const [downloaded, setDownloaded] = useState(false);
  const disabled = busy || working;
  const callable = payload => httpsCallable(functionsClient, 'removeEmployee')({ appId, companyId, userId: target.id, ...payload });

  async function loadDossier() {
    setWorking(true);
    setStatus('');
    try {
      const response = await callable({ mode: 'dossier' });
      if (response.data?.employee?.id !== target.id) throw new Error('Unexpected employee');
      setDossier(buildEmployeeDossier(response.data));
      setStatus('Ficha pronta para baixar. Guarde o arquivo em local restrito ao RH.');
    } catch {
      setStatus('Não foi possível preparar a ficha. Confira suas permissões e tente de novo.');
    } finally { setWorking(false); }
  }

  async function download(nextFormat) {
    setStatus('');
    setWorking(true);
    setDownloaded(false);
    try {
      if (nextFormat === 'xlsx') await downloadEmployeeDossierExcel(dossier);
      else if (!openEmployeeDossierPdf(dossier)) throw new Error('Unable to open preview');
      setFormat(nextFormat);
      setStatus(nextFormat === 'pdf' ? 'Na janela de impressão, selecione “Salvar como PDF”.' : 'A ficha Excel foi gerada.');
    } catch {
      setStatus('Não foi possível gerar o arquivo. Se for PDF, permita a abertura da janela e tente novamente.');
    } finally { setWorking(false); }
  }

  async function archive() {
    if (!downloaded || disabled || !format || !window.confirm('Remover esta ficha da lista de desligados e mantê-la no Arquivo do RH? O histórico permanece.')) return;
    setWorking(true);
    setStatus('');
    try {
      const response = await callable({ mode: 'archive', exportedFormat: format });
      if (response.data?.archived !== true) throw new Error('Archive not confirmed');
      onArchived();
    } catch {
      setStatus('Não foi possível enviar para o Arquivo do RH. Nenhuma exclusão definitiva foi feita.');
    } finally { setWorking(false); }
  }

  return <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 p-4">
    <section role="dialog" aria-modal="true" aria-labelledby={heading} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
      <header className="flex items-start justify-between gap-3">
        <div><h2 id={heading} className="text-lg font-bold">{target.former ? 'Ficha de desligamento' : 'Desligamento e exportação'}</h2><p className="text-sm">{target.name}</p></div>
        <button type="button" onClick={onClose} disabled={disabled} className={secondary}>Fechar</button>
      </header>
      <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <p className="text-sm"><strong>Ficha confidencial</strong> · Dados do cadastro, indicadores disponíveis e histórico de RH.</p>
        {!dossier ? <button type="button" className={secondary} disabled={disabled || !functionsClient} onClick={loadDossier}>Preparar ficha</button> :
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={disabled} onClick={() => download('xlsx')}>Baixar Excel</button>
            <button type="button" className={secondary} disabled={disabled} onClick={() => download('pdf')}>Salvar em PDF</button>
          </div>}
      </div>
      {target.former ? <>
        <p className="text-sm">Desligamento em {displayDay(target.terminationDate)}. Os vínculos já estão desativados e o acesso foi revogado.</p>
        {!target.archived && <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={disabled || !format} checked={downloaded}
            onChange={event => setDownloaded(event.target.checked)} /> Confirmei que salvei uma cópia em Excel ou PDF.</label>
          <button type="button" className={danger} disabled={disabled || !downloaded || !format} onClick={archive}>Remover da lista e arquivar ficha</button>
        </div>}
      </> : <>
        <label className="block text-sm font-semibold">Data do desligamento
          <input type="date" value={effective} onChange={event => setEffective(event.target.value)} min={target.hireDate || undefined} max={hrDay()}
            className="ml-2 rounded-lg border border-slate-300 p-2 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" disabled={disabled} />
        </label>
        <p className="text-sm">Encerra o acesso, remove a conta da equipe ativa e desvincula as funções de gestão. O histórico fica no RH com a identificação original. Cadastre a pessoa que vai assumir com um novo usuário.</p>
        <button type="button" className={danger} disabled={disabled || target.id === uid || !effective || effective > hrDay() || (target.hireDate && effective < target.hireDate)}
          onClick={() => { if (window.confirm(`Confirmar o desligamento de ${target.name} em ${displayDay(effective)}?`)) onOffboard(effective); }}>
          {busy ? 'Desligando…' : 'Desligar e revogar acesso'}
        </button>
      </>}
      {status && <p role="status" className="text-sm">{status}</p>}
    </section>
  </div>;
}
