import { Fragment, useId, useState } from 'react';
import { pointIssues, pointDay, pointLabels, isEffectivePointMark } from './timePilotReview.js';
import { pointHours } from './pointOperationalReport.js';
import { shiftCalendarDate } from './scheduleCalendarModel.js';

const shortDay = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo',
});
const hour = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo', hourCycle: 'h23',
});
const headings = ['Dia', 'Jornada prevista', 'Batidas originais', 'Ajustes considerados', 'Previstas', 'Trabalhadas', 'Justificadas', 'Saldo', 'Situação'];
const timeCell = 'border-b border-slate-200 px-2 py-2 text-right tabular-nums whitespace-nowrap';
const cell = 'border-b border-slate-200 px-3 py-2 align-top';

function Marks({ marks, date }) {
  if (!marks.length) return '—';
  return <ul className="grid gap-1 whitespace-nowrap tabular-nums">
    {[...marks].sort((a, b) => a.at - b.at).map(mark => <li key={mark.id || mark.type} className={mark.superseded ? 'text-slate-500 line-through' : ''}>
      <span className="sr-only">{mark.superseded ? 'Original substituída. ' : ''}</span>
      {pointLabels[mark.punchType || mark.inferredType || mark.type] || 'Batida'} {hour.format(mark.at)}
      {pointDay.format(mark.at) !== date && ' (+1 dia)'}
    </li>)}
  </ul>;
}

export default function PointMonthlyReview({ days, month, today, complete, showEmpty, renderDetails }) {
  const id = useId();
  const [expanded, setExpanded] = useState('');
  const byDate = new Map(days.map(item => [item.date, item]));
  const dates = [];
  if (showEmpty && complete && month && month <= today.slice(0, 7)) {
    for (let date = month + '-01'; date.startsWith(month + '-'); date = shiftCalendarDate(date, 1)) dates.push(date);
  } else {
    dates.push(...byDate.keys());
    dates.sort();
  }

  if (!dates.length) return <p role="status" className="text-sm text-slate-600">Nenhum dia neste filtro.</p>;
  return <div className="overflow-x-auto rounded-xl border border-slate-200" tabIndex={0} aria-label="Tabela de apuração mensal">
    <table className="w-full min-w-[960px] text-left text-xs">
      <caption className="sr-only">Apuração mensal por dia. Abra um dia para ver as ocorrências e ações disponíveis.</caption>
      <thead className="bg-slate-100">
        <tr>{headings.map((heading, index) => <th key={heading} scope="col" className={index >= 4 && index <= 7 ? timeCell : cell}>{heading}</th>)}</tr>
      </thead>
      <tbody>{dates.map(date => {
        const entry = byDate.get(date);
        const label = shortDay.format(new Date(date + 'T12:00:00-03:00'));
        if (!entry) return <tr key={date}>
          <th scope="row" className={cell}>{label}</th>
          <td colSpan={8} className={cell + ' text-slate-600'}>{date > today ? 'Data futura sem jornada publicada' : 'Sem jornada publicada ou registros'}</td>
        </tr>;
        const open = expanded === date;
        const detailId = id + '-' + date;
        const statuses = [
          ...entry.issues.map(issue => pointIssues[issue]),
          ...(entry.pending ? [`${entry.pending} ajuste(s) pendente(s)`] : []),
          ...(entry.hasAbsence ? ['Ocorrência registrada'] : []),
          ...(entry.review.flags.some(flag => flag !== 'night') ? ['Revisar jornada'] : []),
        ];
        if (!statuses.length) statuses.push(entry.past && complete ? 'Sem pendências' : 'Aguardando apuração');
        return <Fragment key={date}>
          <tr className={open ? 'bg-blue-50' : 'hover:bg-slate-50'}>
            <th scope="row" className={cell}>
              <button type="button" className="min-h-9 rounded-md text-left font-bold text-blue-800 underline focus-visible:ring-2 focus-visible:ring-blue-500"
                aria-expanded={open} aria-controls={open ? detailId : undefined} onClick={() => setExpanded(open ? '' : date)}>
                <span className="sr-only">{open ? 'Fechar' : 'Abrir'} detalhes de </span>{label}
              </button>
            </th>
            <td className={cell}>
              {entry.holiday && <strong className="mb-1 block">Feriado</strong>}
              {entry.planned.length ? <Marks marks={entry.planned} date={date} /> : entry.holiday && (!entry.shifts.length || entry.shifts[0].status === 'Feriado') ? 'Sem carga prevista' : entry.shifts[0]?.status || '—'}
            </td>
            <td className={cell}><Marks marks={entry.records.filter(mark => mark.kind === 'punch')} date={date} /></td>
            <td className={cell}><Marks marks={entry.records.filter(mark => mark.kind === 'adjustment' && isEffectivePointMark(mark))} date={date} /></td>
            <td className={timeCell}>{complete ? pointHours(entry.plannedMinutes) : '—'}</td>
            <td className={timeCell}>{complete && entry.past ? pointHours(entry.worked) : '—'}</td>
            <td className={timeCell}>{complete && entry.past ? pointHours(entry.justified) : '—'}</td>
            <td className={timeCell}>{entry.differenceReady ? pointHours(entry.balance, true) : '—'}</td>
            <td className={cell}>{statuses.map(status => <span className="block" key={status}>{status}</span>)}</td>
          </tr>
          {open && <tr id={detailId}><td colSpan={9} className="border-b border-slate-200 p-3">{renderDetails(entry)}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}
