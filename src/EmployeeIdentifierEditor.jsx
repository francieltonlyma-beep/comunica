import {useEffect, useState} from 'react';
import {doc, onSnapshot} from 'firebase/firestore';
import {getFunctions, httpsCallable} from 'firebase/functions';

const path = company => ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'employeeIdentifiers'];
export default function EmployeeIdentifierEditor({db, company, employee, readOnly = false}) {
  const [state, setState] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const scope = company + ':' + employee;
  useEffect(() => onSnapshot(doc(db, ...path(company), employee), {includeMetadataChanges: true}, snap => {
    if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) setState({scope, value: snap.data() || {}});
  }, () => setState({scope, error: true})), [db, company, employee, scope]);
  const current = state?.scope === scope ? state : null;
  const value = draft ?? current?.value?.externalCode ?? '';
  const code = current?.value?.internalCode;
  async function save() {
    if (busy || !current?.value) return;
    setBusy(true); setMessage('');
    try {
      const result = await httpsCallable(getFunctions(db.app, 'us-central1'), 'saveEmployeeIdentifiers')({
        employeeId: employee, externalCode: value.trim(),
      });
      setState({scope, value: result.data});
      setDraft(null);
      setMessage('Códigos salvos no cadastro do colaborador.');
    } catch (error) {
      setMessage(error?.code === 'functions/already-exists' ? 'O código externo já está associado a outro colaborador.' : 'Não foi possível salvar os códigos. Confira os dados e a permissão.');
    } finally {setBusy(false);}
  }
  return <section className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700" aria-label="Identificação do colaborador">
    <div className="font-bold">Identificação do colaborador</div>
    {current?.error ? <p role="alert">Não foi possível consultar os códigos.</p> : !current ? <p>Consultando códigos…</p> : <>
      <div className="grid gap-2 sm:grid-cols-2">
        {!readOnly && <label className="block">Código externo (contabilidade)
          <input type="text" maxLength={40} autoComplete="off" value={value} disabled={busy}
            onChange={event => setDraft(event.target.value)} onKeyDown={event => {if (event.key === 'Enter') event.preventDefault();}} placeholder="Ex.: 000123"
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-transparent p-2" />
        </label>}
        <div><p>Código interno (login)</p><p className="mt-1 font-bold break-all">{code || 'Ainda não gerado'}</p></div>
      </div>
      {!readOnly && <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !/^[A-Za-z0-9._/-]{0,40}$/.test(value.trim())}
          onClick={save} className="rounded-lg bg-blue-800 px-3 py-2 font-semibold text-white disabled:opacity-50">
          {busy ? 'Salvando…' : code ? 'Salvar código externo' : 'Salvar e gerar código interno'}
        </button>
        <p className="text-xs">O código externo permanece para as próximas folhas. O interno é exclusivo e não substitui o PIN.</p>
      </div>}
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
