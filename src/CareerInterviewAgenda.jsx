import HrRoutines from './HrRoutines.jsx';
import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import CareerInterviewDetails from './CareerInterviewDetails.jsx';
import { careerInterviewsByDate } from './careerInterview.js';
import { scheduleCalendarDates, shiftCalendarDate } from './scheduleCalendarModel.js';

const dateLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function CareerInterviewAgenda({ agenda, date, today, onSelectDate }) {
  const [view, setView] = useState('week');
  const [recruiter, setRecruiter] = useState('');
  const interviews = careerInterviewsByDate(agenda.applications);
  const recruiters = [...new Set([...interviews.values()].flat().map(item => item.interviewScheduledBy).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const dates = view === 'week' ? scheduleCalendarDates(date, 'week') : [date];
  const days = dates.map(day => ({
    date: day,
    interviews: (interviews.get(day) || []).filter(item => !recruiter || !recruiters.includes(recruiter) || item.interviewScheduledBy === recruiter),
  }));
  const period = view === 'week' ? 7 : 1;

  return <section className="space-y-4 p-4" aria-label="Agenda do RH">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 font-extrabold"><CalendarDays size={19} /> Agenda do RH</h3>
        <p className="sc-muted">Rotinas e pré-entrevistas · horário de Brasília</p>
      </div>
      <div className="sc-segment" aria-label="Período da agenda">
        <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}>Dia</button>
        <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>Semana</button>
      </div>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <div className="sc-arrows">
        <button type="button" aria-label="Período anterior" onClick={() => onSelectDate(shiftCalendarDate(date, -period))}><ChevronLeft size={19} /></button>
        <button type="button" aria-label="Próximo período" onClick={() => onSelectDate(shiftCalendarDate(date, period))}><ChevronRight size={19} /></button>
      </div>
      <button type="button" className="sc-button" onClick={() => onSelectDate(today)}>Hoje</button>
      <label className="grid gap-1 text-xs font-semibold">Data de referência
        <input type="date" className="sc-button" value={date} onChange={event => { if (event.target.value) onSelectDate(event.target.value); }} />
      </label>
      {recruiters.length > 0 && <label className="grid gap-1 text-xs font-semibold">Agendado por
        <select className="sc-button" value={recruiters.includes(recruiter) ? recruiter : ''} onChange={event => setRecruiter(event.target.value)}>
          <option value="">Todos</option>
          {recruiters.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>}
    </div>
    {agenda.routines && <HrRoutines key={agenda.scope} source={agenda.routines} editable={Boolean(agenda.onEdit)}
      date={date} start={dates[0]} end={dates[dates.length - 1]} onSelectDate={onSelectDate} />}
    {agenda.state === 'loading' && <p role="status" className="sc-muted">Carregando pré-entrevistas…</p>}
    {agenda.state === 'error' && <p role="alert" className="sc-muted">Não foi possível carregar as pré-entrevistas. Confira sua conexão e atualize a página.</p>}
    {agenda.state === 'ready' && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {days.map(day => <section key={day.date} className="space-y-2 rounded-xl border border-slate-300/60 p-3">
        <h4 className="text-sm font-bold capitalize">{dateLabel.format(new Date(day.date + 'T12:00:00'))}</h4>
        {day.interviews.length ? day.interviews.map(item => <article key={item.id} className="sc-record sc-event">
          <div className="sc-record-title">
            <strong>{item.name}</strong>
            {agenda.onEdit && <button type="button" className="sc-icon-button" onClick={() => agenda.onEdit(item)} aria-label={`Editar pré-entrevista de ${item.name}`}><Pencil size={16} /></button>}
          </div>
          <p>{item.vacancyTitle}{item.interviewScheduledBy && ` · ${item.interviewScheduledBy}`}</p>
          <CareerInterviewDetails interview={item.interview} />
        </article>) : <p className="sc-muted">Nenhuma pré-entrevista.</p>}
      </section>)}
    </div>}
  </section>;
}
