import { useState } from 'react';
import { filterAttendanceRecords, isRecordedUnavailability, MEDICAL_ATTENDANCE_LABELS } from './employeeAttendance.js';

const formatDay = value => value.split('-').reverse().join('/');

export default function EmployeeAbsenceReport({ records, departments, today, status, onRetry, medicalKinds, medicalLoading, medicalError, onRegister }) {
  const [start, setStart] = useState(`${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(today);
  const [department, setDepartment] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const validPeriod = !start || !end || start <= end;
  const rows = validPeriod ? filterAttendanceRecords(records.map(record => isRecordedUnavailability(record)
    ? { ...record, medicalKind: medicalKinds?.get(record.id) }
    : record), { start, end, department, search, kind: medicalKinds ? kind : '' }) : [];
  const names = new Map(departments.map(item => [item.id, item.name]));
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold">{medicalKinds ? 'Faltas e documentos médicos' : 'Faltas registradas'}</h3>
        {onRegister && <button type="button" onClick={onRegister} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Registrar documento médico</button>}
      </div>
      <div className={`grid grid-cols-2 gap-3 ${medicalKinds ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        <label className="space-y-1 text-xs font-semibold">De<input className={fieldClass} type="date" value={start} max={today} onChange={event => setStart(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Até<input className={fieldClass} type="date" value={end} max={today} onChange={event => setEnd(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Setor<select className={fieldClass} value={department} onChange={event => setDepartment(event.target.value)}><option value="">Todos os setores</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold">Colaborador<input className={fieldClass} type="search" placeholder="Buscar por nome" value={search} onChange={event => setSearch(event.target.value)} /></label>
        {medicalKinds && <label className="space-y-1 text-xs font-semibold">Tipo
          <select className={fieldClass} value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">Todos os tipos</option>
            <option value="missed-work">Falta</option>
            {Object.entries(MEDICAL_ATTENDANCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
      </div>
      {medicalKinds && medicalLoading && <p role="status" className="text-sm">Consultando documentos médicos…</p>}
      {medicalKinds && medicalError && <div className="space-y-2"><p role="alert" className="text-sm">Não foi possível consultar os documentos médicos.</p><button type="button" onClick={onRetry} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>}
      {!validPeriod ? <p role="status" className="text-sm">A data final deve ser igual ou posterior à inicial.</p>
        : status === 'error' ? <div className="space-y-2"><p role="alert" className="text-sm">Não foi possível consultar as faltas.</p><button type="button" onClick={onRetry} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>
          : status !== 'ready' ? <p role="status" className="text-sm">Consultando as faltas da empresa…</p>
          : rows.length === 0 ? (!medicalKinds || (!medicalLoading && !medicalError)) && <p role="status" className="text-sm">Nenhum registro encontrado no período selecionado.</p> : (
            <>
              <p role="status" className="text-sm font-semibold">{rows.length === 1 ? '1 registro' : `${rows.length} registros`}</p>
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {rows.map(row => <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-3 text-sm">
                  <div><strong>{row.userName}</strong><p className="text-xs text-slate-600">{names.get(row.dept) || row.dept || 'Sem setor'} · Registrado por {row.createdByName || 'usuário da empresa'}</p></div>
                  <div className="text-right">
                    <strong className="block">{MEDICAL_ATTENDANCE_LABELS[row.medicalKind] || 'Falta'}</strong>
                    <time dateTime={row.startDate} className="tabular-nums">{formatDay(row.startDate)}</time>
                    {row.endDate !== row.startDate && <> a <time dateTime={row.endDate} className="tabular-nums">{formatDay(row.endDate)}</time></>}
                    {row.startTime && <p className="text-xs tabular-nums">{row.startTime} às {row.endTime}</p>}
                  </div>
                </li>)}
              </ul>
            </>
          )}
    </section>
  );
}
