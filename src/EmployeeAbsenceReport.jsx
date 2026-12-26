import { useState } from 'react';
import { filterAttendanceRecords, isMissedWork, isRecordedUnavailability, MEDICAL_ATTENDANCE_LABELS } from './employeeAttendance.js';

import { isVacationRecord } from './scheduleBulkAttendance.js';

const formatDay = value => String(value || '').split('-').reverse().join('/');
const occurrenceLabels = { 'missed-work': 'Falta', ...MEDICAL_ATTENDANCE_LABELS, vacation: 'Férias', absence: 'Ausência', unavailable: 'Indisponibilidade' };

export default function EmployeeAbsenceReport({ records, departments, today, status, onRetry, medicalKinds, medicalLoading, medicalError, onRegister, initialFilters, includeOperational = false, dailyPresence = [], presenceReady, employees = [] }) {
  const [start, setStart] = useState(initialFilters?.date || `${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(initialFilters?.date || today);
  const [department, setDepartment] = useState(initialFilters?.department || '');
  const [employeeId, setEmployeeId] = useState(initialFilters?.employeeId || '');
  const employeeNames = new Map(employees.map(person => [String(person.id), person.name]));
  const focusedEmployee = employeeNames.get(String(employeeId));
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const validPeriod = !start || !end || start <= end;
  const recordsForReport = records.filter(row => !employeeId || String(row.userId) === String(employeeId)).map(record => {
    const privateKind = isRecordedUnavailability(record) ? medicalKinds?.get(record.id) : '';
    const reportKind = privateKind || (includeOperational && !isMissedWork(record)
      ? isRecordedUnavailability(record) ? 'unavailable' : isVacationRecord(record) ? 'vacation' : 'absence'
      : '');
    return {
      ...record,
      startDate: record.startDate || record.date || '',
      endDate: record.endDate || record.date || record.startDate || '',
      userName: record.userName || employeeNames.get(String(record.userId)) || 'Colaborador',
      medicalKind: reportKind,
    };
  });
  const rows = validPeriod && !kind.startsWith('presence:') ? filterAttendanceRecords(recordsForReport, { start, end, department, search, kind }) : [];
  const showPresence = validPeriod && presenceReady && (!kind || kind.startsWith('presence:'));
  const statusRows = showPresence ? dailyPresence
    .filter(row => (!kind || kind === 'presence:' + row.status) && (!start || row.date >= start) && (!end || row.date <= end)
      && (!department || row.dept === department) && (!employeeId || row.userId === String(employeeId))
      && employeeNames.has(row.userId)
      && employeeNames.get(row.userId).toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')))
    .sort((a, b) => b.date.localeCompare(a.date) || employeeNames.get(a.userId).localeCompare(employeeNames.get(b.userId), 'pt-BR')) : [];
  const names = new Map(departments.map(item => [item.id, item.name]));
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold">{includeOperational ? 'Ocorrências de jornada' : medicalKinds ? 'Faltas e documentos médicos' : 'Faltas registradas'}</h3>
        {onRegister && <button type="button" onClick={onRegister} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Registrar documento médico</button>}
      </div>
      {employeeId && <p className="text-sm">Colaborador selecionado: <strong>{focusedEmployee || 'Cadastro indisponível'}</strong> <button type="button" className="underline" onClick={() => setEmployeeId('')}>Remover filtro</button></p>}
      <div className={`grid grid-cols-2 gap-3 ${medicalKinds || includeOperational ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        <label className="space-y-1 text-xs font-semibold">De<input className={fieldClass} type="date" value={start} max={today} onChange={event => setStart(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Até<input className={fieldClass} type="date" value={end} max={today} onChange={event => setEnd(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Setor<select className={fieldClass} value={department} onChange={event => setDepartment(event.target.value)}><option value="">Todos os setores</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold">Colaborador<input className={fieldClass} type="search" placeholder="Buscar por nome" value={search} onChange={event => setSearch(event.target.value)} /></label>
        {(medicalKinds || includeOperational) && <label className="space-y-1 text-xs font-semibold">Tipo
          <select className={fieldClass} value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">Todos os tipos</option>
            <option value="missed-work">Falta</option>
            {medicalKinds && Object.entries(MEDICAL_ATTENDANCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            {includeOperational && <>
              <option value="vacation">Férias</option><option value="absence">Ausência</option><option value="unavailable">Indisponibilidade sem classificação</option>
              {['Presencial', 'Home Office', 'Folga'].map(label => <option key={label} value={'presence:' + label}>{label} · status diário</option>)}
            </>}
          </select>
        </label>}
      </div>
      {medicalKinds && medicalLoading && <p role="status" className="text-sm">Consultando documentos médicos…</p>}
      {medicalKinds && medicalError && <div className="space-y-2"><p role="alert" className="text-sm">Não foi possível consultar os documentos médicos.</p><button type="button" onClick={onRetry} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>}
      {!validPeriod ? <p role="status" className="text-sm">A data final deve ser igual ou posterior à inicial.</p>
        : status === 'error' ? <div className="space-y-2"><p role="alert" className="text-sm">Não foi possível consultar as faltas.</p><button type="button" onClick={onRetry} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>
          : status !== 'ready' ? <p role="status" className="text-sm">Consultando as faltas da empresa…</p>
          : kind.startsWith('presence:') ? null : rows.length === 0 ? (!medicalKinds || (!medicalLoading && !medicalError)) && <p role="status" className="text-sm">Nenhum registro encontrado no período selecionado.</p> : (
            <>
              <p role="status" className="text-sm font-semibold">{rows.length === 1 ? '1 registro' : `${rows.length} registros`}</p>
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {rows.map(row => <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-3 text-sm">
                  <div><strong>{row.userName}</strong><p className="text-xs text-slate-600">{names.get(row.dept) || row.dept || 'Sem setor'} · Registrado por {row.createdByName || 'usuário da empresa'}</p></div>
                  <div className="text-right">
                    <strong className="block">{occurrenceLabels[isMissedWork(row) ? 'missed-work' : row.medicalKind]}</strong>
                    <time dateTime={row.startDate} className="tabular-nums">{formatDay(row.startDate)}</time>
                    {row.endDate !== row.startDate && <> a <time dateTime={row.endDate} className="tabular-nums">{formatDay(row.endDate)}</time></>}
                    {row.startTime && <p className="text-xs tabular-nums">{row.startTime} às {row.endTime}</p>}
                  </div>
                </li>)}
              </ul>
            </>
          )}
      {showPresence && <details open={kind.startsWith('presence:') || undefined} className="rounded-lg border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Status diário registrado ({statusRows.length})</summary>
        <p className="mt-2 text-xs text-slate-600">Mesmos registros da Gestão de Equipe, sem novo lançamento. Não são batidas do ponto.</p>
        {statusRows.length === 0 ? <p className="mt-2 text-sm">Nenhum status diário no período e nos filtros selecionados.</p> : <ul className="mt-2 max-h-80 divide-y overflow-y-auto">
          {statusRows.map(row => <li key={`${row.userId}|${row.date}`} className="py-2 text-sm">
            <strong>{employeeNames.get(row.userId)}</strong> · {names.get(row.dept) || 'Sem setor'} · {formatDay(row.date)} · {row.status}
          </li>)}
        </ul>}
      </details>}
    </section>
  );
}
