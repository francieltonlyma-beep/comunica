import PurchaseSelect from './PurchaseSelect.jsx';
import { useState } from 'react';
import { teamMonthRows, teamDaySummary } from './scheduleTeamMonth.js';
import { employeeMonthSummary } from './scheduleEmployeeManagement.js';
import { filterEmployeeDays } from './employeeManagementFilter.js';
import './ScheduleEmployeeManagement.css';

const duration = hours => `${Math.floor(Math.round(hours * 60) / 60)}h${String(Math.round(hours * 60) % 60).padStart(2, '0')}`;

export default function ScheduleEmployeeManagement({ days, employees, filters, getDepartments, calendarStatus, onSelectDay }) {
  const [selected, setSelected] = useState([]);
  const [localStatus, setStatus] = useState('all');
  const status = calendarStatus === 'missed-work' ? 'missed-work' : localStatus;
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [sort, setSort] = useState('date');
  const rows = teamMonthRows(days, employees, { filters, getDepartments, showAbsences: true });
  const compared = rows.filter(item => selected.includes(item.key));
  const visiblePeople = compared.length ? compared : rows.slice(0, 1);
  const month = days[0]?.date.slice(0, 7) || '';
  const from = start.startsWith(month) ? start : '';
  const to = end.startsWith(month) ? end : '';
  const clear = () => { setStatus('all'); setStart(''); setEnd(''); setSort('date'); };

  return <section className="sem" aria-label="Gestão do colaborador">
    <div className="sem-heading"><div><span className="sem-eyebrow">ESCALA PUBLICADA · {month}</span><h3>Gestão do colaborador</h3><p>Consulte a jornada prevista, folgas e ausências de cada pessoa. Os totais acompanham os filtros abaixo; não representam apuração de ponto.</p></div><span className="sem-count">{rows.length} pessoa(s) · {visiblePeople.length} em comparação</span></div>
    <div className="sem-filters" aria-label="Filtros da gestão do colaborador">
      <label>Adicionar à comparação<PurchaseSelect label="Adicionar à comparação" searchPlaceholder="Buscar por nome ou cargo"
        value="" onChange={key => setSelected([...new Set([...visiblePeople.map(person => person.key), key])])}
        disabled={!rows.some(person => !visiblePeople.includes(person))} placeholder="Buscar colaborador" clearable={false}
        options={rows.filter(person => !visiblePeople.includes(person)).map(person => [person.key, person.role ? `${person.name} · ${person.role}` : person.name])} /></label>
      <label>Situação<select value={status} onChange={event => setStatus(event.target.value)}><option value="all">Todas</option><option value="work">Trabalho</option><option value="off">Folga</option><option value="vacation">Férias</option><option value="absence">Ausência</option><option value="missed-work">Falta</option><option value="holiday">Feriado sem trabalho</option><option value="empty">Sem registro</option><option value="review">Precisa de revisão</option></select></label>
      <label>De<input type="date" value={from} min={days[0]?.date} max={days.at(-1)?.date} onChange={event => setStart(event.target.value)} /></label>
      <label>Até<input type="date" value={to} min={days[0]?.date} max={days.at(-1)?.date} onChange={event => setEnd(event.target.value)} /></label>
      <label>Ordenação<select value={sort} onChange={event => setSort(event.target.value)}><option value="date">Mais antigo primeiro</option><option value="recent">Mais recente primeiro</option></select></label>
      <button type="button" className="sem-clear" onClick={clear}>Limpar filtros</button>
    </div>
    {visiblePeople.length > 0 && <div className="sem-people" aria-label="Colaboradores comparados">{visiblePeople.map(row => <button key={row.key} type="button" className="sem-clear" disabled={visiblePeople.length === 1} onClick={() => setSelected(visiblePeople.filter(person => person.key !== row.key).map(person => person.key))}>{row.name}{visiblePeople.length > 1 ? " ×" : ""}</button>)}</div>}
    {!visiblePeople.length ? <p role="status" className="sem-empty">Nenhum colaborador nos filtros selecionados. Ajuste a busca ou o setor no calendário.</p> : <div className="sem-comparison">{visiblePeople.map(row => {
      const visibleDays = filterEmployeeDays(employeeMonthSummary(row.cells).days, { status, start: from, end: to, sort });
      const summary = employeeMonthSummary(visibleDays);
      const reviewCount = summary.days.filter(day => day.review).length;
      const totals = [['Horas previstas', duration(summary.hours)], ['Extras previstas (incluídas)', duration(summary.extra)], ['Dias de trabalho', summary.work], ['Folgas', summary.off], ['Férias', summary.vacation], ['Dias com ausência', summary.absence], ['Faltas', summary.missed], ['Feriados sem trabalho', summary.holiday], ['Sem registro', summary.empty], ['Revisar', reviewCount]];
      const totalFilters = ['', '', 'work', 'off', 'vacation', 'absence', 'missed-work', 'holiday', 'empty', 'review'];
      return <section key={row.key} className="sem-person"><h4>{row.name}</h4>
      <div className="sem-totals" aria-label="Resumo dos dias filtrados">{totals.map(([label, value], index) => totalFilters[index] ? <button type="button" key={label} aria-pressed={status === totalFilters[index]} onClick={() => setStatus(status === totalFilters[index] ? 'all' : totalFilters[index])}><strong>{value}</strong><span>{label}</span></button> : <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
      <p className="sem-note">Ausências são exibidas, sem desconto automático das horas previstas. Jornadas sobrepostas ou com horários incompletos ficam fora da soma e aparecem em “Revisar”.</p>
      {!summary.days.length ? <p role="status" className="sem-empty">Nenhum dia corresponde aos filtros. Ajuste a situação ou o intervalo de datas.</p> : <div className="sem-scroll"><table><caption>{row.name} · {summary.days.length} dia(s) exibido(s)</caption><thead><tr><th>Dia</th><th>Situação e horários</th><th>Intervalo</th><th>Horas previstas</th><th>Extras incluídas</th><th>Detalhes</th></tr></thead><tbody>{summary.days.map(day => <tr key={day.date} className={day.review ? 'sem-review' : ''}><th scope="row">{new Date(`${day.date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</th><td>{teamDaySummary(day).description}{day.review && <strong className="sem-review-label"> · Revisar</strong>}</td><td>{day.schedules.map((item, index) => <div key={item.id || index}>{item.breakStart && item.breakEnd ? `${item.breakStart}–${item.breakEnd}` : Number(item.breakMinutes) > 0 ? `${item.breakMinutes} min` : '—'}</div>)}</td><td>{day.review ? 'Revisar registros' : duration(day.hours)}</td><td>{day.review ? '—' : duration(day.extra)}</td><td><button type="button" className="sc-button" onClick={() => onSelectDay(day.date, row.userId)}>Ver dia</button></td></tr>)}</tbody></table></div>}
    </section>;
    })}</div>}
  </section>;
}
