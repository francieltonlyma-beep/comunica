import CoverageMap from './CoverageMap.jsx';
import PurchaseSelect from './PurchaseSelect.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, Pencil, CalendarDays, ChevronLeft, ChevronRight, Maximize2, Minimize2, Plus, Search, SlidersHorizontal, X, Trash2, LoaderCircle, Clock, Users, CalendarCheck, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { calendarRecordsForDay, scheduleCalendarDates, scheduleTone, shiftCalendarPeriod } from './scheduleCalendarModel.js';
import { coverageForDay } from './scheduleCoverage.js';
import { CoverageRequirementEditor, DayCoverage } from './ScheduleCoveragePanel.jsx';
import { canEditPublishedSchedule } from './publishedScheduleEdit.js';
import ScheduleTeamMonth from './ScheduleTeamMonth.jsx';
import ScheduleEmployeeManagement from './ScheduleEmployeeManagement.jsx';
import ScheduleSwapRequestsPanel from './ScheduleSwapRequestsPanel.jsx';
import './ScheduleCalendar.css';
import ScheduleExplanation from './ScheduleExplanation.jsx';
import CareerInterviewAgenda from './CareerInterviewAgenda.jsx';
import { isMissedWork, isRecordedUnavailability } from './employeeAttendance.js';
import { isFullDayAbsence } from './scheduleAbsences.js';

const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const shortDate = date => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const longDate = date => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const toneNames = { work: 'Presencial', remote: 'Home office', off: 'Folga', vacation: 'Férias', absence: 'Afastamento' };

export default function ScheduleCalendar({
  companyName, today, selectedDate, onSelectDate, schedules, absences, events, employees, departments, getDepartments,
  currentUser, canManage, canManageSwapRequests = canManage, canWrite, deletingScheduleId, onDeleteSchedule, onEditSchedule, onSwapSchedule, onRequestSwap, swapRequests = [], swapRequestBusy = false, onSwapRequestAction, onReviewSwapRequest, onDeleteAbsence, canDeleteRecordedUnavailability, onDeleteEvent,
  careerAgenda, activityAgenda, onPlan, onAbsence, onEvent, onPresence, presence = [], modalOpen, formatDuration, onReviewRule,
  dailyPresence = [], presenceReady, schedulesLoading = false, onReviewAttendance, attendanceReport, coverageHistory = null, coverageRequirements = [], coverageReady = true, coverageError = '', canConfigureCoverage = false, onSaveCoverage,
}) {
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [agendaDate, setAgendaDate] = useState(selectedDate || today);
  const showAgenda = Boolean(careerAgenda && agendaOpen);
  const [anchor, setAnchor] = useState(selectedDate || today);
  const [view, setView] = useState('team');
  const [fullscreen, setFullscreen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailEmployee, setDetailEmployee] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [department, setDepartment] = useState('all');
  const [employee, setEmployee] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [showEvents, setShowEvents] = useState(false);
  const [showAbsences, setShowAbsences] = useState(true);
  const [dayTab, setDayTab] = useState('schedules');
  const [showCoverage, setShowCoverage] = useState(true);
  const [useDailyPresence, setUseDailyPresence] = useState(false);
  const [needsOpen, setNeedsOpen] = useState(false);
  const [swapRequestsOpen, setSwapRequestsOpen] = useState(false);
  const shellRef = useRef(null);
  const expandRef = useRef(null);
  const previousFocus = useRef(null);
  const modalOpenRef = useRef(modalOpen);
  useEffect(() => { modalOpenRef.current = modalOpen; }, [modalOpen]);

  useEffect(() => {
    if (!fullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    expandRef.current?.focus();
    const onKey = event => {
      if (modalOpenRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        setFullscreen(false);
      }
      if (event.key === 'Tab') {
        const focusable = [...(shellRef.current?.querySelectorAll('button:not(:disabled), input, select, summary, [tabindex="0"]') || [])]
          .filter(element => element.getClientRects().length);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!shellRef.current?.contains(document.activeElement)) { event.preventDefault(); first?.focus(); }
        else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      requestAnimationFrame(() => {
        if (previousFocus.current?.isConnected) previousFocus.current.focus();
        else document.querySelector('.sc-calendar button[aria-label="Abrir calendário em tela cheia"]')?.focus();
      });
    };
  }, [fullscreen]);

  // Selection and panel toggles must not rebuild coverage for the entire month.
  const data = useMemo(() => ({ schedules, absences, events, employees, getDepartments }),
    [schedules, absences, events, employees, getDepartments]);
  const filters = useMemo(() => ({ department, employee, status, search }), [department, employee, status, search]);
  const dates = useMemo(() => scheduleCalendarDates(anchor, view), [anchor, view]);
  const days = useMemo(() => dates.map(date => ({ ...calendarRecordsForDay(date, data, filters), coverage: coverageForDay(date, coverageRequirements, data, department) })),
    [dates, data, filters, coverageRequirements, department]);
  const activeCoverage = useMemo(() => days.find(day => day.date === selectedDate)?.coverage
    ?? coverageForDay(selectedDate, coverageRequirements, data, department),
  [days, selectedDate, coverageRequirements, data, department]);
  const dailyCoverage = useMemo(() => useDailyPresence && presenceReady && selectedDate
    ? coverageForDay(selectedDate, coverageRequirements, { ...data, dailyPresence }, department)
    : activeCoverage, [useDailyPresence, presenceReady, selectedDate, coverageRequirements, data, dailyPresence, department, activeCoverage]);
  const activeDay = calendarRecordsForDay(selectedDate, data, { ...filters, employee: detailEmployee || employee });
  const month = anchor.slice(0, 7);
  const eligibleEmployees = employees.filter(user => department === 'all' || getDepartments(user).includes(department))
    .slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const statuses = [...new Set(['Presencial', 'Home Office', 'Folga', 'Férias', ...schedules.map(item => item.status).filter(Boolean)])];
  const hasFilters = department !== 'all' || employee !== 'all' || status !== 'all' || search.trim();
  const pendingSwapRequests = swapRequests.filter(item => ['pending_peer', 'pending_manager'].includes(item.status)).length;
  const title = view !== 'week'
    ? new Date(`${anchor}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    : `${shortDate(dates[0])} – ${shortDate(dates[6])} · ${anchor.slice(0, 4)}`;
  const selectedCounts = activeDay.schedules.reduce((counts, item) => {
    const tone = scheduleTone(item.status);
    counts[tone] = (counts[tone] || 0) + 1;
    return counts;
  }, {});
  const activityDates = [...new Set(dates.concat(selectedDate).map(date => date.slice(0, 7)))];
  const activitiesByDate = (activityAgenda ? activityDates.flatMap(activityAgenda.forMonth) : [])
    .filter(row => (department === 'all' || row.departmentIds.includes(department))
      && (employee === 'all' || row.activity.assigneeIds.includes(employee)))
    .reduce((grouped, row) => {
      const date = row.activity.dueDate;
      (grouped[date] ||= []).push(row);
      return grouped;
    }, {});
  const dayActivities = (activitiesByDate[selectedDate] || [])
    .filter(row => !detailEmployee || row.activity.assigneeIds.includes(detailEmployee));
  const chooseDate = (date, person = '', { keyboard = false } = {}) => {
    setDetailEmployee(person);
    onSelectDate(date);
    setDetailsOpen(true);
    if (date.slice(0, 7) !== month) setAnchor(date);
    if (!keyboard && window.innerWidth <= 1100) requestAnimationFrame(() => shellRef.current?.querySelector('.sc-day-panel')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  };
  const navigate = direction => {
    const next = shiftCalendarPeriod(anchor, direction, view);
    setDetailEmployee('');
    setAnchor(next);
    onSelectDate(next);
  };
  const clearFilters = () => { setDetailEmployee(''); setDepartment('all'); setEmployee('all'); setStatus('all'); setSearch(''); };
  const openEvent = holiday => {
    setShowEvents(true);
    setDayTab('events');
    onEvent(holiday);
  };
  const showDayCategory = category => {
    setDayTab(category);
    if (category === 'events') setShowEvents(true);
    if (category === 'absences') setShowAbsences(true);
  };

  const calendar = (
    <section ref={shellRef} data-tour="scale" className={`sc-calendar ${fullscreen ? 'sc-fullscreen' : ''} ${view === 'team' ? 'sc-team-mode' : ''}`}
      role={fullscreen ? 'dialog' : undefined} aria-modal={fullscreen && !modalOpen ? true : undefined} aria-label="Calendário de escalas">
      <header className="sc-header">
        <div className="sc-heading">
          <span className="sc-heading-icon"><CalendarDays size={24} /></span>
          <div><span className="sc-eyebrow">PLANEJAMENTO DA EQUIPE</span><h2>Calendário de escalas</h2><p>Selecione um dia para consultar e organizar a equipe.</p></div>
        </div>
        <div className="sc-header-actions">
          {!showAgenda && <>{canWrite && <button type="button" className="sc-button" onClick={() => onPresence(selectedDate)}><Plus size={16} /> Registrar status</button>}
          {canManage && canWrite && <button type="button" className="sc-primary" onClick={() => onPlan('month')}><Plus size={16} /> Gerar escala do mês</button>}
          <button type="button" className="sc-button" aria-expanded={swapRequestsOpen} onClick={() => setSwapRequestsOpen(value => !value)}><ArrowLeftRight size={16}/> Trocas{pendingSwapRequests > 0 ? ` (${pendingSwapRequests})` : ''}</button>
          <button type="button" className="sc-button" aria-expanded={needsOpen} onClick={() => setNeedsOpen(value => !value)}><Users size={16} /> Necessidade</button></>}
          <button type="button" ref={expandRef} className="sc-button" onClick={() => {
            previousFocus.current = expandRef.current;
            setFullscreen(value => !value);
          }} aria-label={fullscreen ? 'Sair da tela cheia' : 'Abrir calendário em tela cheia'}>
            {fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}<span>{fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}</span>
          </button>
        </div>
      </header>

      {!showAgenda && attendanceReport && <details className="sc-attendance-report">
        <summary className="cursor-pointer font-semibold">Relatório de ocorrências de jornada</summary>
        {attendanceReport}
      </details>}

      {careerAgenda && <div className="sc-toolbar">
        <div className="sc-segment" aria-label="Área de calendários e escalas">
          <button type="button" aria-pressed={!showAgenda} onClick={() => setAgendaOpen(false)}>Escalas e eventos</button>
          <button type="button" aria-pressed={showAgenda} onClick={() => setAgendaOpen(true)}>Agenda do RH</button>
        </div>
      </div>}
      {schedulesLoading && !showAgenda && <p role="status" className="sc-notice">Atualizando escalas do período…</p>}
      {showAgenda ? <CareerInterviewAgenda agenda={careerAgenda} date={agendaDate} today={today} onSelectDate={setAgendaDate} /> : <>
      {needsOpen && <CoverageRequirementEditor requirements={coverageRequirements} departments={departments} canConfigure={canConfigureCoverage && canWrite} onSave={onSaveCoverage} defaultDepartment={department} ready={coverageReady} error={coverageError} />}
      {coverageHistory}
      {canManage && showCoverage && coverageReady && !schedulesLoading && <CoverageMap days={days.filter(day=>view!=='month'||day.date.startsWith(month))} departments={departments} onChoose={chooseDate} />}
      {swapRequestsOpen && <ScheduleSwapRequestsPanel requests={swapRequests} currentUser={currentUser} canManage={canManageSwapRequests} busy={swapRequestBusy} onClose={() => setSwapRequestsOpen(false)} onAction={onSwapRequestAction} onReview={onReviewSwapRequest}/>}

      <div className="sc-toolbar">
        <div className="sc-period">
          <div className="sc-arrows"><button type="button" onClick={() => navigate(-1)} aria-label={view !== 'week' ? 'Mês anterior' : 'Semana anterior'}><ChevronLeft size={19} /></button>
            <button type="button" onClick={() => navigate(1)} aria-label={view !== 'week' ? 'Próximo mês' : 'Próxima semana'}><ChevronRight size={19} /></button></div>
          <h3 aria-live="polite">{title}</h3>
          <button type="button" className="sc-button sc-today" onClick={() => { setDetailEmployee(''); setAnchor(today); onSelectDate(today); }}>Hoje</button>
        </div>
        <div className="sc-view-tools">
          <div className="sc-segment" aria-label="Visualização do calendário">
            <button type="button" aria-pressed={view === 'month'} onClick={() => { setDetailEmployee(''); setView('month'); setAnchor(selectedDate); }}>Mês</button>
            <button type="button" aria-pressed={view === 'team'} onClick={() => { setDetailEmployee(''); setView('team'); setAnchor(selectedDate); setDetailsOpen(false); }}>Equipe mensal</button>
            <button type="button" aria-pressed={view === 'employee'} onClick={() => { setView('employee'); setDetailsOpen(false); }}>Gestão do colaborador</button>
            <button type="button" aria-pressed={view === 'week'} onClick={() => { setDetailEmployee(''); setView('week'); setAnchor(selectedDate); }}>Semana</button>
          </div>
          <button type="button" className={`sc-button ${hasFilters ? 'sc-filter-active' : ''}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(value => !value)}><SlidersHorizontal size={16} /> Filtros{hasFilters ? ' •' : ''}</button>
          <button type="button" className="sc-button sc-detail-toggle" aria-expanded={detailsOpen} aria-label={detailsOpen ? 'Ocultar detalhes do dia' : 'Mostrar detalhes do dia'} onClick={() => setDetailsOpen(value => !value)}>{detailsOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}</button>
        </div>
      </div>

      {filtersOpen && <div className="sc-filters">
        <label>Setor<select value={department} onChange={event => { setDetailEmployee(''); setDepartment(event.target.value); setEmployee('all'); }}>
          <option value="all">Todos os setores</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Colaborador<PurchaseSelect searchPlaceholder="Buscar por nome" label="Colaborador" value={employee} onChange={selectedId => { setDetailEmployee(''); setEmployee(selectedId); }} pinnedOptions={[["all", "Todos os colaboradores"]]} options={eligibleEmployees.map(user => [user.id, user.name])} /></label>
        <label>Situação da escala<select value={status} onChange={event => { setDetailEmployee(''); setStatus(event.target.value); if (event.target.value === 'missed-work') setShowAbsences(true); }}>
          <option value="all">Todas as situações</option><option value="missed-work">Falta registrada</option>{statuses.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Buscar pessoa<div className="sc-search"><Search size={15} /><input value={search} type="search" placeholder="Nome ou cargo" onChange={event => { setDetailEmployee(''); setSearch(event.target.value); }} /></div></label>
        {hasFilters && <button type="button" className="sc-link" onClick={clearFilters}>Limpar filtros</button>}
      </div>}

      <div className="sc-layer-bar">
        <div className="sc-legend">{Object.entries(toneNames).slice(0, 4).map(([tone, name]) => <span key={tone}><i className={`sc-dot sc-${tone}`} />{name}</span>)}</div>
        <div className="sc-layers"><label><input type="checkbox" checked={showCoverage} onChange={event => setShowCoverage(event.target.checked)} />Cobertura</label><span>Exibir também:</span>
          <label><input type="checkbox" checked={showAbsences} onChange={event => setShowAbsences(event.target.checked)} />Ausências</label>
          <label><input type="checkbox" checked={showEvents} onChange={event => setShowEvents(event.target.checked)} />Eventos e feriados</label>
        </div>
      </div>
      {showCoverage && <div className="sc-coverage-overview">
        <span className="sc-eyebrow">COBERTURA DA ESCALA PLANEJADA</span>
        {coverageError ? <span className="sc-coverage-warning" role="alert">{coverageError}</span> : !coverageReady ? <span role="status">Carregando necessidades...</span> : !coverageRequirements.length ? <span>Defina o mínimo de pessoas para destacar os horários com falta de equipe.</span> : <><span className="sc-sufficient-text">● Suficiente</span><span className="sc-shortage-text">● Falta de equipe</span><span className="sc-coverage-warning">● Dados a revisar</span><span>Usa toda a equipe do setor, mesmo com filtros por pessoa.</span></>}
        {coverageReady && coverageRequirements.length > 0 && <button type="button" className="sc-link" onClick={() => { setDetailsOpen(true); setDayTab('coverage'); }}>Ver cobertura do dia</button>}
      </div>}
      {hasFilters && <div className="sc-filter-note">Visualização filtrada{department !== 'all' ? ` · ${departments.find(item => item.id === department)?.name || department}` : ''}{employee !== 'all' ? ` · ${employees.find(item => String(item.id) === String(employee))?.name || ''}` : ''}{status !== 'all' ? ` · ${status === 'missed-work' ? 'Falta registrada' : status}` : ''}{search.trim() ? ` · “${search.trim()}”` : ''}<button type="button" onClick={clearFilters}>Limpar</button></div>}

      <div className={`sc-workspace ${detailsOpen ? 'sc-with-details' : ''}`}>
        <div className="sc-grid-area">
          {view === 'employee' ? <ScheduleEmployeeManagement days={dates.filter(date => date.startsWith(month)).map(date => calendarRecordsForDay(date, data, { ...filters, status: 'all' }))} employees={employees} filters={{ ...filters, status: 'all' }} getDepartments={getDepartments} calendarStatus={status} onSelectDay={(date, person) => { setDayTab('schedules'); chooseDate(date, person); }} /> : view === 'team' ? <ScheduleTeamMonth companyName={companyName} days={days.filter(day => day.date.startsWith(month))} employees={employees} departments={departments} filters={filters} getDepartments={getDepartments} today={today} selectedDate={selectedDate} selectedPerson={detailEmployee} onSelectCell={(date, person, category, options) => { setDayTab(category); chooseDate(date, person, options); }} onSelectCoverage={date => { chooseDate(date); setDayTab('coverage'); }} showAbsences={showAbsences} showEvents={showEvents} showCoverage={showCoverage} coverageReady={coverageReady} coverageError={coverageError} /> : <>
          <div className="sc-grid-scroll" tabIndex={0} aria-label="Grade do calendário; role horizontalmente em telas pequenas">
            <div className={`sc-grid sc-${view}-view`}>
              {weekdays.map(day => <div key={day} className="sc-weekday">{day}</div>)}
              {days.map(day => {
                const selected = selectedDate === day.date;
                const outside = view === 'month' && day.date.slice(0, 7) !== month;
                const groups = Object.entries(day.schedules.reduce((result, item) => { const tone = scheduleTone(item.status); result[tone] = (result[tone] || 0) + 1; return result; }, {})).sort(([a], [b]) => Object.keys(toneNames).indexOf(a) - Object.keys(toneNames).indexOf(b));
                const shown = view === 'week' ? 7 : 2;
                const activityCount = activitiesByDate[day.date]?.length || 0;
                const noData = !activityCount && !day.schedules.length && !(showAbsences && day.absences.length) && !(showEvents && day.events.length);
                return <button type="button" key={day.date} onClick={() => chooseDate(day.date)}
                  aria-pressed={selected} aria-current={day.date === today ? 'date' : undefined}
                  aria-label={`${longDate(day.date)}: ${day.schedules.length} registros de escala${showAbsences ? `, ${day.absences.length} ausências` : ''}${showEvents ? `, ${day.events.length} eventos` : ''}${activityCount ? `, ${activityCount} atividade(s)` : ''}`}
                  className={`sc-day ${outside ? 'sc-outside' : ''} ${selected ? 'sc-selected' : ''} ${day.date === today ? 'sc-is-today' : ''}`}>
                  <span className="sc-day-top"><span className="sc-day-number">{Number(day.date.slice(-2))}</span>{day.date === today && <span className="sc-today-label">Hoje</span>}</span>
                  {showCoverage && coverageReady && day.coverage.status !== 'none' && <span className={`sc-coverage-badge sc-coverage-${day.coverage.status}`} title={day.coverage.status === 'shortage' ? `Faltam até ${day.coverage.missingMax} pessoas em uma faixa do dia` : day.coverage.status === 'unknown' ? 'Horários incompletos: revise a cobertura' : day.coverage.status === 'closed' ? 'Setor fechado' : 'Mínimo atendido em todas as faixas configuradas'}><span className="sc-coverage-wide">{day.coverage.status === 'shortage' ? `Faltam até ${day.coverage.missingMax}` : day.coverage.status === 'unknown' ? 'Revisar horários' : day.coverage.status === 'closed' ? 'Fechado' : 'Suficiente'}</span><span className="sc-coverage-compact">{day.coverage.status === 'shortage' ? `−${day.coverage.missingMax}` : day.coverage.status === 'unknown' ? '?' : day.coverage.status === 'closed' ? 'Fech.' : '✓'}</span></span>}
                  <span className="sc-day-groups">{groups.map(([tone, count]) => <span key={tone} className={`sc-count sc-${tone}`} title={`${count} · ${toneNames[tone]}`}><i />{count}<span>{toneNames[tone]}</span></span>)}</span>
                  {activityCount > 0 && <span className="sc-count sc-event">{activityCount} atividade(s)</span>}
                  <span className="sc-mobile-markers">{showAbsences && day.absences.length > 0 && <span className="sc-count sc-absence"><Clock size={9} />{day.absences.length}</span>}{showEvents && day.events.length > 0 && <span className="sc-count sc-event"><CalendarCheck size={9} />{day.events.length}</span>}</span>
                  <span className="sc-day-entries">
                    {day.schedules.slice(0, shown).map(item => <span className={`sc-entry sc-${scheduleTone(item.status)}`} key={item.id}><i /> <span>{item.userName}</span>{view === 'week' && <small>{item.shiftStart || item.status}</small>}</span>)}
                    {day.schedules.length > shown && <span className="sc-more">+{day.schedules.length - shown} na escala</span>}
                    {showAbsences && day.absences.length > 0 && <span className="sc-entry sc-absence"><Clock size={11} />{day.absences.length} ausência{day.absences.length > 1 ? 's' : ''}</span>}
                    {showEvents && day.events.slice(0, 1).map(item => <span key={item.id} className="sc-entry sc-event"><CalendarCheck size={11} /><span>{item.title}</span></span>)}
                    {showEvents && day.events.length > 1 && <span className="sc-more">+{day.events.length - 1} evento(s)</span>}
                    {noData && !outside && <span className="sc-day-empty">{hasFilters ? 'Sem resultados' : 'Sem registros'}</span>}
                  </span>
                </button>;
              })}
            </div>
          </div>
          </>}
          <footer className="sc-grid-footer"><span><span className="sc-dot sc-today-dot" /> Hoje</span><span>Clique em um dia para ver os detalhes e planejar.</span></footer>
        </div>

        {detailsOpen && <aside className="sc-day-panel" aria-label="Detalhes do dia selecionado">
          <div className="sc-panel-heading"><div><span className="sc-eyebrow">DIA SELECIONADO</span><h3>{longDate(selectedDate)}</h3></div><button type="button" className="sc-icon-button" onClick={() => setDetailsOpen(false)} aria-label="Fechar detalhes do dia"><X size={18} /></button></div>
          {detailEmployee && <div className="sc-filter-note">Colaborador selecionado<button type="button" onClick={() => setDetailEmployee('')}>Ver toda a equipe neste dia</button></div>}
          <div className="sc-day-summary">{Object.entries(selectedCounts).map(([tone, count]) => <span className={`sc-count sc-${tone}`} key={tone}>{count} {toneNames[tone]}</span>)}{!activeDay.schedules.length && <span className="sc-muted">Nenhuma escala{hasFilters ? ' neste filtro' : ' planejada'}.</span>}</div>
          {canWrite && <div className="sc-day-actions">
            {canManage && <button type="button" className="sc-primary" onClick={() => onPlan('day')}><Plus size={15} /> Planejar este dia</button>}
            <button type="button" className="sc-button" onClick={onAbsence}>Agendar ausência</button>
            {selectedDate === today && <button type="button" className="sc-button" onClick={() => onPresence(selectedDate)}>Atualizar presença</button>}
            {currentUser.isAdmin && <><button type="button" className="sc-button" onClick={() => openEvent(false)}>Criar evento</button><button type="button" className="sc-button" onClick={() => openEvent(true)}>Marcar feriado</button></>}
          </div>}
          <div className="sc-day-tabs">
            {[['schedules', 'Escala', activeDay.schedules.length], ['coverage', 'Cobertura', activeCoverage.rules.length], ['absences', 'Ausências', activeDay.absences.length], ['events', 'Eventos', activeDay.events.length], ...(activityAgenda ? [['activities', 'Atividades', dayActivities.length]] : [])].map(([key, label, count]) =>
              <button type="button" key={key} aria-pressed={dayTab === key} onClick={() => showDayCategory(key)}>{label}<span>{count}</span></button>)}
          </div>
          <div className="sc-records">
            {dayTab === 'coverage' && <>
              {canManage && <div className="sc-layers"><label><input type="checkbox" checked={useDailyPresence && presenceReady} disabled={!presenceReady} onChange={event => setUseDailyPresence(event.target.checked)} />Incluir status diário registrado</label></div>}
              {canManage && useDailyPresence && presenceReady && <p className="sc-muted">Ajusta apenas as jornadas publicadas com status registrado no mesmo setor. Não incorpora batidas nem altera a escala. A grade mensal mostra a cobertura planejada.</p>}
              <DayCoverage coverage={canManage ? dailyCoverage : activeCoverage} departments={departments} ready={coverageReady} error={coverageError} />
            </>}
            {(dayTab === 'coverage' || dayTab === 'absences') && onReviewAttendance && selectedDate <= today && <button type="button" className="sc-button" onClick={() => onReviewAttendance(selectedDate, detailEmployee || (employee === 'all' ? '' : employee), department === 'all' ? '' : department)}>Conferir em Gestão de Equipe</button>}
            {dayTab === 'schedules' && (activeDay.schedules.length ? activeDay.schedules.map(item => <article key={item.id} className={`sc-record sc-${scheduleTone(item.status)}`}>
              <div className="sc-record-title"><strong>{item.userName}</strong>{!canManage && onRequestSwap && String(item.userId) === String(currentUser.id) && canEditPublishedSchedule(item) && <button type="button" className="sc-icon-button" onClick={() => onRequestSwap(item, selectedDate)} aria-label="Solicitar troca deste dia" title="Solicitar troca deste dia"><ArrowLeftRight size={15}/></button>}{canManage && canWrite && onSwapSchedule && canEditPublishedSchedule(item) && <button type="button" className="sc-icon-button" disabled={Boolean(deletingScheduleId)} onClick={() => onSwapSchedule(item, selectedDate)} aria-label={`Trocar escala de ${item.userName} com outro colaborador`} title="Trocar folga ou turno com outro colaborador"><ArrowLeftRight size={15}/></button>}{canManage && canWrite && onEditSchedule && canEditPublishedSchedule(item) && <button type="button" className="sc-icon-button" disabled={Boolean(deletingScheduleId)} onClick={() => onEditSchedule(item, selectedDate)} aria-label={`Editar escala de ${item.userName} neste dia`} title="Alterar somente este dia"><Pencil size={15}/></button>}{canManage && canWrite && <button type="button" disabled={Boolean(deletingScheduleId)} className="sc-icon-button" onClick={() => onDeleteSchedule(item)} aria-label={`Excluir escala de ${item.userName}`} title="Excluir esta escala e todo o período vinculado">{deletingScheduleId === item.id ? <LoaderCircle size={15} className="sc-spin" /> : <Trash2 size={15} />}</button>}</div>
              <span className="sc-record-status">{item.status}</span>
              <p>{item.shiftStart && item.shiftEnd ? `${item.shiftStart} – ${item.shiftEnd}` : item.shift || 'Integral'}{Number(item.plannedHours) > 0 ? ` · ${formatDuration(item.plannedHours)}h` : ''}</p>
              {Number(item.extraHours) > 0 && <p>Extra: {formatDuration(item.extraHours)}h</p>}
              {(item.breakStart && item.breakEnd) ? <p>Intervalo: {item.breakStart} – {item.breakEnd}</p> : Number(item.breakMinutes) > 0 && <p>Intervalo: {formatDuration(Number(item.breakMinutes) / 60)}h</p>}
              {item.startDate !== item.endDate && <p>Período: {shortDate(item.startDate)} – {shortDate(item.endDate)}</p>}
              {item.ruleReason && <p>{item.ruleGroupName ? `${item.ruleGroupName} · ` : ''}{item.ruleReason}</p>}
              <ScheduleExplanation onReviewRules={canManage && canWrite && canConfigureCoverage && onReviewRule ? () => onReviewRule(item, '') : undefined} row={item} disabled={Boolean(deletingScheduleId)} onEditDay={canManage && canWrite && onEditSchedule && canEditPublishedSchedule(item) ? () => onEditSchedule(item, selectedDate) : undefined} onReviewRule={canManage && canWrite && canConfigureCoverage && onReviewRule ? ruleId => onReviewRule(item, ruleId) : undefined} onCoverage={() => setDayTab('coverage')} />
              {item.notes && <p>{item.notes}</p>}
              {item.adjustmentReason && <p>Motivo do ajuste: {item.adjustmentReason}</p>}
              {item.manuallyAdjusted && item.updatedBy && <p>Alterado por {item.updatedBy}{Number(item.updatedAt) > 0 ? ` · ${new Date(item.updatedAt).toLocaleString('pt-BR')}` : ''}</p>}
            </article>) : <div className="sc-empty"><Users size={27} /><strong>{hasFilters ? 'Nenhum resultado' : 'Dia sem escala planejada'}</strong><p>{hasFilters ? 'Ajuste os filtros para ver outros registros.' : 'Use “Planejar este dia” para organizar a equipe.'}</p></div>)}
            {dayTab === 'absences' && (activeDay.absences.length ? activeDay.absences.map(item => <article className="sc-record sc-absence" key={item.id}>
              <div className="sc-record-title"><strong>{item.userName}</strong>{canWrite && (isRecordedUnavailability(item) ? canDeleteRecordedUnavailability : currentUser.isAdmin || (!isMissedWork(item) && String(item.userId) === String(currentUser.id))) && <button type="button" className="sc-icon-button" onClick={() => onDeleteAbsence(item.id, item.userId)} aria-label={`Remover ausência de ${item.userName}`}><Trash2 size={15} /></button>}</div>
              <p>{isFullDayAbsence(item, selectedDate) ? 'Dia inteiro' : `${item.startTime} – ${item.endTime}`}</p><p>{item.reason}</p>
            </article>) : <p className="sc-muted">Nenhuma ausência neste dia{hasFilters ? ' para os filtros selecionados' : ''}.</p>)}
            {dayTab === 'activities' && activityAgenda && (dayActivities.length ? dayActivities.map(row => (
              <article className="sc-record sc-event" key={row.key}>
                <div className="sc-record-title"><strong>{row.subject}</strong></div>
                <p>{row.projectedFrom ? 'Ocorrência prevista' : row.status === 'resolved' ? 'Concluída' : 'Prazo da atividade'}</p>
                <p>{row.assignees.map(person => person.name).join(', ') || 'Sem responsável'}</p>
                <button type="button" className="sc-link" onClick={() => activityAgenda.onOpen(row)}>Abrir atividade</button>
              </article>
            )) : <p className="sc-muted">Nenhuma atividade neste dia.</p>)}
            {dayTab === 'events' && (activeDay.events.length ? activeDay.events.map(item => <article className="sc-record sc-event" key={item.id}>
              <div className="sc-record-title"><strong>{item.title}</strong>{canWrite && currentUser.isAdmin && <button type="button" className="sc-icon-button" onClick={() => onDeleteEvent(item.id)} aria-label={`Cancelar evento ${item.title}`}><Trash2 size={15} /></button>}</div>
              <p>{item.location}</p><p>{item.description}</p>
            </article>) : <p className="sc-muted">Nenhum evento neste dia.</p>)}
          </div>
          {selectedDate === today && <details className="sc-presence"><summary>Presença de hoje <span>{presence.length}</span></summary>
            {presence.filter(user => (department === 'all' || getDepartments(user).includes(department)) && (employee === 'all' || String(user.id) === String(employee)) && (!search.trim() || user.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')))).map(user => <div key={user.id}><span>{user.name}</span><strong>{user.currentStatus}</strong></div>)}
          </details>}
        </aside>}
      </div>
      </>}
    </section>
  );
  return fullscreen ? createPortal(calendar, document.body) : calendar;
}

