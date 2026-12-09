import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import PurchaseSelect from './PurchaseSelect.jsx';
import { getPunchPosition } from './timePunchLocation.js';

const input = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2';
const button = 'min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50';

function AreaForm({ area, busy, saveArea, cancel }) {
  const [name, setName] = useState(area?.name ?? '');
  const [latitude, setLatitude] = useState(area?.latitude ?? '');
  const [longitude, setLongitude] = useState(area?.longitude ?? '');
  const [radius, setRadius] = useState(area?.radius ?? 100);
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState(null);
  const [message, setMessage] = useState('');

  async function useCurrentLocation() {
    setLocating(true);
    setMessage('');
    try {
      const position = await getPunchPosition();
      setLatitude(position.latitude.toFixed(6));
      setLongitude(position.longitude.toFixed(6));
      setAccuracy(Math.ceil(position.accuracy));
    } catch {
      setMessage('Não foi possível obter sua localização. Confira a permissão ou informe as coordenadas.');
    } finally {
      setLocating(false);
    }
  }

  return <form className="grid gap-3" onSubmit={event => {
    event.preventDefault();
    if (!name.trim()) return;
    saveArea({ name: name.trim(), latitude: Number(latitude), longitude: Number(longitude), radius: Number(radius) });
  }}>
    <label>Nome do local
      <input className={input} required maxLength={100} value={name} onChange={event => setName(event.target.value)} />
    </label>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Latitude
        <input className={input} type="number" required min="-90" max="90" step="any" value={latitude} onChange={event => { setLatitude(event.target.value); setAccuracy(null); }} />
      </label>
      <label>Longitude
        <input className={input} type="number" required min="-180" max="180" step="any" value={longitude} onChange={event => { setLongitude(event.target.value); setAccuracy(null); }} />
      </label>
      <label>Raio permitido (m)
        <input className={input} type="number" required min="20" max="1000" value={radius} onChange={event => setRadius(event.target.value)} />
      </label>
    </div>
    {accuracy != null && <p className={`text-sm ${accuracy >= Number(radius) ? 'text-amber-800 dark:text-amber-200' : ''}`} role="status">
      Margem da localização capturada: {accuracy} m.
      {accuracy >= Number(radius) && ' A margem alcança ou ultrapassa o raio cadastrado. Capture pelo celular no local ou informe coordenadas verificadas.'}
    </p>}
    {message && <p className="text-sm" role="status">{message}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy || locating} onClick={useCurrentLocation}>{locating ? 'Buscando localização…' : 'Usar minha localização'}</button>
      <button type="submit" className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={busy || locating || !name.trim()}>Salvar local</button>
      <button type="button" className={button} disabled={busy} onClick={cancel}>Cancelar</button>
    </div>
  </form>;
}

function AreaList({ db, appId, company, uid, group, target, busy, save }) {
  const [read, setRead] = useState(null);
  const [legacy, setLegacy] = useState(null);
  const [selection, setSelection] = useState('');
  const hasLegacy = group !== 'timePunchEmployees';
  const scope = doc(db, 'artifacts', appId, 'public', 'data', 'companies', company, group, target);
  const confirmed = snapshot => !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;

  useEffect(() => {
    const reference = doc(db, 'artifacts', appId, 'public', 'data', 'companies', company, group, target);
    const unsubscribe = onSnapshot(collection(reference, 'locations'), { includeMetadataChanges: true }, snapshot => {
      setRead({ entries: snapshot.docs.map(item => ({ ...item.data(), ref: item.ref })), confirmed: confirmed(snapshot) });
    }, () => setRead({ error: true }));
    const unsubscribeLegacy = hasLegacy ? onSnapshot(reference, { includeMetadataChanges: true }, snapshot => {
      setLegacy({ entries: snapshot.exists() ? [{ ...snapshot.data(), ref: snapshot.ref }] : [], confirmed: confirmed(snapshot) });
    }, () => setLegacy({ error: true })) : null;
    return () => { unsubscribe(); unsubscribeLegacy?.(); };
  }, [db, appId, company, group, target, hasLegacy]);

  const areas = [...(read?.entries || []), ...(hasLegacy ? legacy?.entries || [] : [])]
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const edited = areas.find(area => area.ref.path === selection);
  const editing = selection === 'new' || edited;

  async function changeArea(current, next) {
    const reference = current?.ref || doc(collection(scope, 'locations'));
    const saved = await save(() => runTransaction(db, async transaction => {
      const latest = (await transaction.get(reference)).data();
      if (Boolean(latest) !== Boolean(current) ||
          (latest && !latest.updatedAt?.isEqual(current.updatedAt))) throw new Error('stale');
      if (next) transaction.set(reference, { ...next, updatedBy: uid, updatedAt: serverTimestamp() });
      else transaction.delete(reference);
    }), next ? 'Local autorizado salvo.' : 'Local autorizado removido.');
    if (saved) setSelection('');
  }

  if (read?.error || legacy?.error) return <p role="alert">Não foi possível carregar os locais autorizados.</p>;
  if (!read?.confirmed || (hasLegacy && !legacy?.confirmed)) return <p role="status">Carregando locais autorizados…</p>;
  return <div className="space-y-3">
    {areas.length ? <ul className="divide-y rounded-xl border border-slate-200">
      {areas.map(area => <li key={area.ref.path} className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div><p className="break-words font-semibold">{area.name}</p><p className="text-sm text-slate-600">Raio de {area.radius} m</p></div>
        <div className="flex gap-2">
          <button type="button" className={button} disabled={busy} aria-label={`Editar ${area.name}`} onClick={() => setSelection(area.ref.path)}>Editar</button>
          <button type="button" className={button} disabled={busy} aria-label={`Remover ${area.name}`} onClick={() => {
            if (window.confirm(`Remover o local autorizado “${area.name}”?`)) void changeArea(area, null);
          }}>Remover</button>
        </div>
      </li>)}
    </ul> : <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Nenhum local cadastrado para esta seleção.</p>}
    {editing ? <div className="rounded-xl border border-slate-200 p-4">
      <h3 className="mb-3 font-semibold">{edited ? 'Editar local autorizado' : 'Novo local autorizado'}</h3>
      <AreaForm key={selection + '/' + (edited?.updatedAt?.valueOf() ?? '')} area={edited} busy={busy}
        saveArea={next => { void changeArea(edited, next); }} cancel={() => setSelection('')} />
    </div> : <button type="button" className={button} disabled={busy} onClick={() => setSelection('new')}>Adicionar local</button>}
  </div>;
}

export default function TimePunchAreas({ db, appId, company, uid, allDepartments, departments, employees, busy, save }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(allDepartments ? 'timePunchAreas' : departments.length ? 'timePunchDepartments' : 'timePunchEmployees');
  const [targetId, setTargetId] = useState('');
  const isCompany = group === 'timePunchAreas';
  const isSector = group === 'timePunchDepartments';
  const options = isSector ? departments : employees;
  const target = isCompany ? 'company' : options.some(item => item.id === targetId) ? targetId : '';

  return <details onToggle={event => setOpen(event.currentTarget.open)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    <summary className="cursor-pointer font-bold">Locais autorizados para bater ponto</summary>
    {open && <div className="mt-4 space-y-3">
      <p className="text-sm text-slate-600">O colaborador pode bater ponto em qualquer local autorizado para ele. Locais individuais têm prioridade sobre os do setor. Os locais gerais valem quando o colaborador e seus setores estiverem sem cadastro.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">Configurar por
          <select className={input} value={group} disabled={busy} onChange={event => { setGroup(event.target.value); setTargetId(''); }}>
            {allDepartments && <option value="timePunchAreas">Empresa</option>}
            {departments.length > 0 && <option value="timePunchDepartments">Loja ou setor</option>}
            <option value="timePunchEmployees">Colaborador</option>
          </select>
        </label>
        {!isCompany && <div className="grid content-start gap-1">
          <span>{isSector ? 'Loja ou setor' : 'Colaborador'}</span>
          <PurchaseSelect label={isSector ? 'Loja ou setor' : 'Colaborador'} value={target} onChange={setTargetId}
            disabled={busy} options={options.map(item => [item.id, item.name])}
            placeholder={isSector ? 'Selecionar loja ou setor' : 'Selecionar colaborador'} />
        </div>}
      </div>
      {target && <AreaList key={group + '/' + target} db={db} appId={appId} company={company} uid={uid}
        group={group} target={target} busy={busy} save={save} />}
    </div>}
  </details>;
}
