import { useState } from 'react';

const dateLabel = date => date.split('-').reverse().join('/');

export default function ScheduleBulkAttendance({ employees, singleEmployee, today, initialDate, initialEndDate = initialDate, canMissedWork, canVacation, busy, onSave }) {
  const [kind, setKind] = useState(canMissedWork ? 'Falta' : 'Férias');
  const [start, setStart] = useState(initialDate);
  const [end, setEnd] = useState(initialEndDate);
  const [applyAll, setApplyAll] = useState(!singleEmployee);
  const [confirmation, setConfirmation] = useState(null);
  const targets = applyAll || !singleEmployee ? employees : [singleEmployee];
  const ids = targets.map(person => String(person.id));
  const available = kind === 'Falta' ? canMissedWork : canVacation;
  const valid = available && targets.length > 0 && start && end && start <= end && (kind !== 'Falta' || end <= today);
  const confirm = confirmation && confirmation.kind === kind && confirmation.startDate === start &&
    confirmation.endDate === end && confirmation.userIds.join('|') === ids.join('|');
  return <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm" aria-label="Registrar faltas e férias em lote">
    <h4 className="font-bold text-slate-900">Registrar faltas e férias</h4>
    <p className="text-xs text-slate-700">Publicação no calendário sem substituir a escala prevista.</p>
    {singleEmployee && <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={applyAll} disabled={busy} onChange={event => { setApplyAll(event.target.checked); setConfirmation(null); }} />Aplicar a todos os selecionados ({employees.length}) em vez de somente {singleEmployee.name}</label>}
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="text-xs font-semibold">Ocorrência<select value={kind} disabled={busy} onChange={event => { setKind(event.target.value); setConfirmation(null); }} className="mt-1 block w-full rounded border bg-white p-2">
        {canMissedWork && <option value="Falta">Falta</option>}
        {canVacation && <option value="Férias">Férias</option>}
      </select></label>
      <label className="text-xs font-semibold">Primeiro dia<input type="date" value={start} max={kind === 'Falta' ? today : undefined} disabled={busy} onChange={event => { setStart(event.target.value); if (end < event.target.value) setEnd(event.target.value); setConfirmation(null); }} className="mt-1 block w-full rounded border bg-white p-2" /></label>
      <label className="text-xs font-semibold">Último dia<input type="date" value={end} min={start} max={kind === 'Falta' ? today : undefined} disabled={busy} onChange={event => { setEnd(event.target.value); setConfirmation(null); }} className="mt-1 block w-full rounded border bg-white p-2" /></label>
    </div>
    <p className="text-xs text-slate-700">{kind === 'Férias' ? 'Informe o período completo de férias (inclusive o último dia e os fins de semana).' : 'Cada dia do período será uma falta. Confira se foram dias de trabalho.'}</p>
    {confirm ? <div className="rounded-lg border border-amber-300 bg-white p-3">
      <p className="font-semibold">{kind === 'Férias' ? 'Publicar todo o período de férias' : 'Publicar faltas'} de {dateLabel(start)} a {dateLabel(end)} para {targets.length} colaborador(es) no calendário?</p>
      <p className="mt-1 text-xs">Colaboradores: {targets.map(person => person.name).join(', ')}.</p>
      <p className="mt-1 text-xs">Registros idênticos não serão duplicados. A publicação é apenas no calendário, sem aviso aos canais.</p>
      <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={() => setConfirmation(null)} className="rounded border px-3 py-2">Voltar</button>
        <button type="button" disabled={busy || !valid} onClick={async () => { if (await onSave(confirmation)) setConfirmation(null); }} className="rounded bg-amber-800 px-3 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Publicando…' : 'Confirmar e publicar'}</button></div>
    </div> : <button type="button" disabled={busy || !valid} onClick={() => setConfirmation({ kind, startDate: start, endDate: end, userIds: ids })} className="rounded bg-amber-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Revisar lançamento ({targets.length})</button>}
  </section>;
}
