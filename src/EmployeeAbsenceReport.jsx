import { useState } from 'react';
import { filterMissedWork } from './employeeAttendance.js';

const formatDay = value => value.split('-').reverse().join('/');

export default function EmployeeAbsenceReport({ records, departments, today, status, onRetry }) {
  const [start, setStart] = useState(`${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(today);
  const [department, setDepartment] = useState('');
  const [search, setSearch] = useState('');
  const validPeriod = !start || !end || start <= end;
  const rows = validPeriod ? filterMissedWork(records, { start, end, department, search }) : [];
  const names = new Map(departments.map(item => [item.id, item.name]));
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
      <h3 className="text-base font-extrabold">Faltas registradas</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="space-y-1 text-xs font-semibold">De<input className={fieldClass} type="date" value={start} max={today} onChange={event => setStart(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Até<input className={fieldClass} type="date" value={end} max={today} onChange={event => setEnd(event.target.value)} /></label>
        <label className="space-y-1 text-xs font-semibold">Setor<select className={fieldClass} value={department} onChange={event => setDepartment(event.target.value)}><option value="">Todos os setores</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold">Colaborador<input className={fieldClass} type="search" placeholder="Buscar por nome" value={search} onChange={event => setSearch(event.target.value)} /></label>
      </div>
      {!validPeriod ? <p role="status" className="text-sm">A data final deve ser igual ou posterior à inicial.</p>
        : status === 'error' ? <div className="space-y-2"><p role="alert" className="text-sm">Não foi possível consultar as faltas.</p><button type="button" onClick={onRetry} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>
          : status !== 'ready' ? <p role="status" className="text-sm">Consultando as faltas da empresa…</p>
          : rows.length === 0 ? <p role="status" className="text-sm">Nenhuma falta encontrada no período selecionado.</p> : (
            <>
              <p role="status" className="text-sm font-semibold">{rows.length === 1 ? '1 falta' : `${rows.length} faltas`}</p>
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {rows.map(row => <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-3 text-sm">
                  <div><strong>{row.userName}</strong><p className="text-xs text-slate-600">{names.get(row.dept) || row.dept || 'Sem setor'} · Registrado por {row.createdByName || 'usuário da empresa'}</p></div>
                  <time dateTime={row.startDate} className="font-semibold tabular-nums">{formatDay(row.startDate)}</time>
                </li>)}
              </ul>
            </>
          )}
    </section>
  );
}
