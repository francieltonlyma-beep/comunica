import { useMemo, useRef, useState } from 'react';
import { attendanceMarkForDay } from './scheduleBulkAttendance.js';
import ScheduleBulkAttendance from './ScheduleBulkAttendance.jsx';
import { applyManualSelection, manualCellKey, manualSelection } from './scheduleManualSelection.js';
import { isMissedWork } from './employeeAttendance.js';

const marks = { Presencial: 'P', 'Home Office': 'HO', Folga: 'F', Feriado: 'FE' };
const dateLabel = date => String(date || '').split('-').reverse().join('/');
const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });

export default function ScheduleManualMonth({ initialMonth, employees, history, absences = [], today, canMissedWork, canVacation, busy, onSave, onSaveAttendance, canUndoMissedWork = false, onUndoMissedWork }) {
  const dragAnchor = useRef(null);
  const [month, setMonth] = useState(initialMonth);
  const [changes, setChanges] = useState({});
  const [range, setRange] = useState(null);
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
  const absencesByEmployee = useMemo(() => {
    const result = new Map();
    for (const record of absences) {
      const id = String(record.userId || '');
      if (!result.has(id)) result.set(id, []);
      result.get(id).push(record);
    }
    return result;
  }, [absences]);

  const employeeScope = employees.map(person => String(person.id)).join('|');
  const selected = manualSelection(employees, dates, range?.scope === employeeScope ? range : null);
  const selectedKeys = new Set(selected.map(manualCellKey));
  const selectedPersonIds = new Set(selected.map(cell => String(cell.userId)));
  const selectedPeople = employees.filter(person => selectedPersonIds.has(String(person.id)));
  const peopleById = new Map(selectedPeople.map(person => [String(person.id), person]));
  const selectedDates = [...new Set(selected.map(cell => cell.date))];
  const attendanceFor = (person, date) => attendanceMarkForDay(
    [...(absencesByEmployee.get(String(person.id)) || []), ...(absencesByEmployee.get('') || [])], person, date);
  const selectedAttendance = selected.map(cell => attendanceFor(
    peopleById.get(String(cell.userId)), cell.date)).filter(Boolean);
  const missedWork = [...new Map(selectedAttendance.filter(mark => mark.status === 'Falta' && isMissedWork(mark.record))
    .map(mark => [mark.record.id, mark.record])).values()];
  const canUndoPending = selected.some(cell => changes[manualCellKey(cell)]);
  const choose = status => setChanges(previous => applyManualSelection(previous, selected, status));
  const startSelection = (cell, extend = false) => {
    const anchor = extend && selected.length ? range.anchor : cell;
    dragAnchor.current = anchor;
    setRange({ anchor, end: cell, scope: employeeScope });
  };
  const clearSelection = () => { dragAnchor.current = null; setRange(null); };
  const attendanceKey = selected.length ? employeeScope + ':' + selectedPeople.map(person => String(person.id)).join(',') + ':' + selectedDates[0] + ':' + selectedDates.at(-1) : month;

  return <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-3 text-sm text-slate-900" aria-label="Marcação por dia">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-bold">Marcação por dia</h4>
      <label className="flex items-center gap-2">Mês<input type="month" value={month} disabled={busy} onChange={event => {
        if (event.target.value) { setMonth(event.target.value); clearSelection(); }
      }} className="rounded border p-2" /></label>
    </div>
    {!employees.length ? <p>Selecione os colaboradores acima para montar a escala.</p> : <>
      <p className="text-xs">Clique ou mantenha o botão esquerdo pressionado e arraste pelos dias e colaboradores. Depois escolha a marcação uma única vez. Shift + clique também seleciona um intervalo. Presencial e Home Office usam os horários do dia conforme a escala e as regras existentes.</p>
      <div className="max-h-[55vh] overflow-auto rounded border" tabIndex={0} aria-label="Grade mensal">
        <table className="w-max select-none border-separate border-spacing-0 text-xs" onMouseUp={() => { dragAnchor.current = null; }} onMouseLeave={() => { dragAnchor.current = null; }}>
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
              const attendance = attendanceFor(person, date);
              const status = attendance?.status || edited?.status || existing?.status;
              const active = selectedKeys.has(key);
              return <td key={date} className="border-b border-l p-0.5"><button type="button" disabled={busy} aria-pressed={active}
                aria-label={person.name + ', ' + dateLabel(date) + ', ' + (status || 'sem escala') + (edited ? ', alteração pendente' : '')}
                onMouseDown={event => {
                  if (event.button === 0) startSelection({ userId: person.id, date }, event.shiftKey);
                }}
                onMouseEnter={event => {
                  if (!busy && event.buttons === 1 && dragAnchor.current) setRange({ anchor: dragAnchor.current, end: { userId: person.id, date }, scope: employeeScope });
                }}
                onClick={event => { if (event.detail === 0) { startSelection({ userId: person.id, date }, event.shiftKey); dragAnchor.current = null; } }}
                className={'min-h-10 w-full rounded font-semibold ' + (active ? 'bg-violet-800 text-white ring-2 ring-inset ring-violet-400' : attendance?.status === 'Falta' ? 'bg-red-100 text-red-800' : attendance?.status === 'Férias' ? 'bg-amber-100 text-amber-900' : edited ? 'bg-violet-200 text-violet-950' : 'hover:bg-slate-100')}>
                {attendance ? (attendance.status === 'Falta' ? 'FA' : 'V') : marks[status] || status?.slice(0, 3) || '—'}
              </button></td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs">P Presencial · HO Home Office · F Folga · FE Feriado · FA Falta · V Férias</p>
      {selected.length > 0 && <div role="group" aria-label="Tipo de escala" className="flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 p-3">
        <strong className="basis-full">{selected.length} célula(s) · {selectedPeople.length} colaborador(es) · {dateLabel(selectedDates[0])}{selectedDates.length > 1 ? ' a ' + dateLabel(selectedDates.at(-1)) : ''}</strong>
        {selectedAttendance.length > 0 && <p className="basis-full text-xs text-slate-700">A seleção contém ocorrências publicadas. Remova as faltas autorizadas antes de alterar a escala; férias permanecem preservadas.</p>}
        {Object.keys(marks).map(status => <button key={status} type="button" disabled={busy || selectedAttendance.length > 0} onClick={() => choose(status)} className="rounded border bg-white px-3 py-2 disabled:opacity-50">{status}</button>)}
        <button type="button" disabled={busy || !canUndoPending} onClick={() => choose('')} className="rounded border bg-white px-3 py-2 disabled:opacity-50">Desfazer alteração de escala</button>
        {missedWork.length > 0 && canUndoMissedWork && <button type="button" disabled={busy} onClick={() => onUndoMissedWork(missedWork)} className="rounded border border-red-300 bg-white px-3 py-2 font-semibold text-red-800 disabled:opacity-50">Desfazer falta publicada ({missedWork.length})</button>}
        {missedWork.length > 0 && !canUndoMissedWork && <p className="text-xs">Somente um administrador pode remover faltas publicadas.</p>}
        <button type="button" disabled={busy} onClick={clearSelection} className="rounded px-3 py-2 text-slate-600">Limpar seleção</button>
      </div>}
    </>}
    {(canMissedWork || canVacation) && <ScheduleBulkAttendance key={attendanceKey}
      employees={selected.length ? selectedPeople : employees} today={today}
      initialDate={selectedDates[0] || (month === today.slice(0, 7) ? today : month + '-01')}
      initialEndDate={selectedDates.at(-1)}
      canMissedWork={canMissedWork} canVacation={canVacation} busy={busy} onSave={onSaveAttendance} />}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span role="status">{pending.length} alteração(ões) para salvar</span>
      <button type="button" disabled={busy || !pending.length} onClick={event => onSave(event, pending)}
        className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Salvando…' : 'Salvar marcações'}</button>
    </div>
  </section>;
}
