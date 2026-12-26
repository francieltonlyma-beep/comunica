import { useMemo, useRef, useState } from 'react';
import { attendanceMarkForDay } from './scheduleBulkAttendance.js';
import ScheduleBulkAttendance from './ScheduleBulkAttendance.jsx';

const marks = { Presencial: 'P', 'Home Office': 'HO', Folga: 'F', Feriado: 'FE' };
const dateLabel = date => String(date || '').split('-').reverse().join('/');
const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });

export default function ScheduleManualMonth({ initialMonth, employees, history, absences = [], today, canMissedWork, canVacation, busy, onSave, onSaveAttendance }) {
  const editor = useRef(null);
  const [month, setMonth] = useState(initialMonth);
  const [changes, setChanges] = useState({});
  const [selected, setSelected] = useState(null);
  const selectedEmployees = new Set(employees.map(person => String(person.id)));
  const pending = Object.values(changes).filter(mark => selectedEmployees.has(String(mark.userId)));
  const dates = useMemo(() => {
    const [year, number] = month.split('-').map(Number);
    const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
    return Array.from({ length }, (_, index) => month + '-' + String(index + 1).padStart(2, '0'));
  }, [month]);
  const byEmployee = useMemo(() => {
    const result = new Map();
    for (const row of history) {
      const id = String(row.userId);
      if (!result.has(id)) result.set(id, []);
      result.get(id).push(row);
    }
    return result;
  }, [history]);
  const choose = status => {
    const key = selected.userId + '|' + selected.date;
    setChanges(previous => {
      const next = { ...previous };
      if (status) next[key] = { userId: selected.userId, date: selected.date, status };
      else delete next[key];
      return next;
    });
  };
  const activePerson = selected && employees.find(person => String(person.id) === String(selected.userId));
  const activeAttendance = activePerson && attendanceMarkForDay(absences, activePerson, selected.date);
  const absencesByEmployee = useMemo(() => {
    const result = new Map();
    for (const record of absences) {
      const id = String(record.userId || '');
      if (!result.has(id)) result.set(id, []);
      result.get(id).push(record);
    }
    return result;
  }, [absences]);

  return <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-3 text-sm text-slate-900" aria-label="Marcação por dia">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-bold">Marcação por dia</h4>
      <label className="flex items-center gap-2">Mês<input type="month" value={month} disabled={busy} onChange={event => {
        if (event.target.value) { setMonth(event.target.value); setSelected(null); }
      }} className="rounded border p-2" /></label>
    </div>
    {!employees.length ? <p>Selecione os colaboradores acima para montar a escala.</p> : <>
      <p className="text-xs">Clique em um dia na linha do colaborador e escolha a marcação. Presencial e Home Office usam os horários do dia conforme a escala e as regras existentes.</p>
      <div className="max-h-[55vh] overflow-auto rounded border" tabIndex={0} aria-label="Grade mensal">
        <table className="w-max border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-20 bg-slate-100"><tr>
            <th scope="col" className="sticky left-0 z-10 bg-slate-100 p-2 text-left">Colaborador</th>
            {dates.map(date => <th scope="col" key={date} className="min-w-12 border-l p-1"><span className="block">{date.slice(-2)}</span>{weekday.format(new Date(date + 'T12:00:00Z'))}</th>)}
          </tr></thead>
          <tbody>{employees.map(person => <tr key={person.id}>
            <th scope="row" className="sticky left-0 z-10 max-w-36 border-b bg-white p-2 text-left">{person.name}</th>
            {dates.map(date => {
              const key = person.id + '|' + date;
              const edited = changes[key];
              const existing = (byEmployee.get(String(person.id)) || []).find(row => (row.startDate || row.date) <= date && date <= (row.endDate || row.date || row.startDate));
              const attendance = attendanceMarkForDay([...(absencesByEmployee.get(String(person.id)) || []), ...(absencesByEmployee.get('') || [])], person, date);
              const status = attendance?.status || edited?.status || existing?.status;
              const active = selected?.userId === person.id && selected?.date === date;
              return <td key={date} className="border-b border-l p-0.5"><button type="button" disabled={busy} aria-pressed={active}
                aria-label={person.name + ', ' + dateLabel(date) + ', ' + (status || 'sem escala') + (edited ? ', alteração pendente' : '')}
                onClick={() => { setSelected({ userId: person.id, date }); requestAnimationFrame(() => editor.current?.focus()); }}
                className={'min-h-10 w-full rounded font-semibold ' + (active ? 'bg-violet-800 text-white' : attendance?.status === 'Falta' ? 'bg-red-100 text-red-800' : attendance?.status === 'Férias' ? 'bg-amber-100 text-amber-900' : edited ? 'bg-violet-200 text-violet-950' : 'hover:bg-slate-100')}>
                {attendance ? (attendance.status === 'Falta' ? 'FA' : 'V') : marks[status] || status?.slice(0, 3) || '—'}
              </button></td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs">P Presencial · HO Home Office · F Folga · FE Feriado · FA Falta · V Férias</p>
      {activePerson && <div ref={editor} tabIndex={-1} role="group" aria-label="Tipo de escala" className="flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 p-3">
        <strong className="basis-full">{activePerson.name} · {dateLabel(selected.date)}</strong>
        {activeAttendance ? <p className="text-xs text-slate-700">Ocorrência publicada de {dateLabel(activeAttendance.record.startDate)} a {dateLabel(activeAttendance.record.endDate)}. Confira ou remova no calendário; a escala prevista permanece preservada.</p> : Object.keys(marks).map(status => <button key={status} type="button" disabled={busy} onClick={() => choose(status)} className="rounded border bg-white px-3 py-2">{status}</button>)}
        <button type="button" disabled={busy || !changes[selected.userId + '|' + selected.date]} onClick={() => choose('')} className="rounded border px-3 py-2">Desfazer alteração</button>
      </div>}
    </>}
    {(canMissedWork || canVacation) && <ScheduleBulkAttendance key={activePerson ? String(activePerson.id) + '|' + selected.date : month}
      employees={employees} singleEmployee={activePerson || undefined} today={today} initialDate={activePerson ? selected.date : month === today.slice(0, 7) ? today : month + '-01'}
      canMissedWork={canMissedWork} canVacation={canVacation} busy={busy} onSave={onSaveAttendance} />}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span role="status">{pending.length} alteração(ões) para salvar</span>
      <button type="button" disabled={busy || !pending.length} onClick={event => onSave(event, pending)}
        className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Salvando…' : 'Salvar marcações'}</button>
    </div>
  </section>;
}
