import { useEffect, useState } from 'react';
import { doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { getPunchPosition } from './timePunchLocation.js';

const input = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2';
function areaDocument(db, appId, company, selected) {
  const path = selected === 'company' ? ['timePunchAreas', 'company'] : ['timePunchDepartments', selected.slice(5)];
  return doc(db, 'artifacts', appId, 'public', 'data', 'companies', company, ...path);
}

const button = 'min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50';

function AreaForm({ area, busy, saveArea, removeArea }) {
  const [name, setName] = useState(area?.name ?? '');
  const [latitude, setLatitude] = useState(area?.latitude ?? '');
  const [longitude, setLongitude] = useState(area?.longitude ?? '');
  const [radius, setRadius] = useState(area?.radius ?? 100);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');

  async function useCurrentLocation() {
    setLocating(true);
    setMessage('');
    try {
      const position = await getPunchPosition();
      setLatitude(position.latitude.toFixed(6));
      setLongitude(position.longitude.toFixed(6));
      setMessage(`Coordenadas preenchidas. Precisão informada pelo aparelho: ${Math.ceil(position.accuracy)} m.`);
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
        <input className={input} type="number" required min="-90" max="90" step="any" value={latitude} onChange={event => setLatitude(event.target.value)} />
      </label>
      <label>Longitude
        <input className={input} type="number" required min="-180" max="180" step="any" value={longitude} onChange={event => setLongitude(event.target.value)} />
      </label>
      <label>Raio permitido (m)
        <input className={input} type="number" required min="20" max="1000" value={radius} onChange={event => setRadius(event.target.value)} />
      </label>
    </div>
    {message && <p className="text-sm" role="status">{message}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy || locating} onClick={useCurrentLocation}>{locating ? 'Buscando localização…' : 'Usar minha localização'}</button>
      <button type="submit" className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={busy || locating || !name.trim()}>Salvar local</button>
      {area && <button type="button" className={button} disabled={busy || locating} onClick={removeArea}>Remover local</button>}
    </div>
  </form>;
}

export default function TimePunchAreas({ db, appId, company, uid, allDepartments, departments, busy, save }) {
  const [scope, setScope] = useState(allDepartments ? 'company' : '');
  const selected = scope || (!allDepartments && departments[0] ? 'dept-' + departments[0].id : '');
  const [read, setRead] = useState(null);
  const active = read?.scope === selected ? read : null;

  useEffect(() => {
    if (!selected) return undefined;
    return onSnapshot(areaDocument(db, appId, company, selected),
      { includeMetadataChanges: true }, snapshot => {
        setRead({ scope: selected, area: snapshot.data(), confirmed: !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites });
      }, () => setRead({ scope: selected, error: true }));
  }, [db, appId, company, selected]);

  function changeArea(next) {
    const ref = areaDocument(db, appId, company, selected);
    void save(() => runTransaction(db, async transaction => {
      const latest = (await transaction.get(ref)).data();
      if (Boolean(latest) !== Boolean(active.area) ||
          (latest && !latest.updatedAt?.isEqual(active.area.updatedAt))) throw new Error('stale');
      if (next) transaction.set(ref, { ...next, updatedBy: uid, updatedAt: serverTimestamp() });
      else transaction.delete(ref);
    }), next ? 'Local autorizado salvo.' : 'Local autorizado removido.');
  }

  return <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    <summary className="cursor-pointer font-bold">Locais autorizados para bater ponto</summary>
    <div className="mt-4 space-y-3">
      <p className="text-sm text-slate-600">O local do setor tem prioridade. O local geral vale para colaboradores sem local no setor.</p>
      <label className="block">Loja ou setor
        <select className={input} value={selected} disabled={busy} onChange={event => setScope(event.target.value)}>
          {allDepartments && <option value="company">Local geral da empresa</option>}
          {departments.map(department => <option key={department.id} value={'dept-' + department.id}>{department.name}</option>)}
        </select>
      </label>
      {active?.error ? <p role="alert">Não foi possível carregar o local autorizado.</p>
        : !active?.confirmed ? <p role="status">Carregando local autorizado…</p>
          : <AreaForm key={selected + '/' + (active.area?.updatedAt?.valueOf() ?? '')} area={active.area} busy={busy}
              saveArea={changeArea} removeArea={() => {
                if (window.confirm('Remover este local autorizado? Quem ficar sem local poderá solicitar a batida manual.')) changeArea(null);
              }} />}
    </div>
  </details>;
}
