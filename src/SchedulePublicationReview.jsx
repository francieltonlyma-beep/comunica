import { coverageDayFocus } from './scheduleDayFocus.js';

const displayDate = date => date?.split('-').reverse().join('/');

export default function SchedulePublicationReview({ accessError, rows, issues, days, departments, onCorrect, onDay }) {
  if (!rows.length) return null;
  if (accessError) return <section aria-label="Conferência da publicação" className="m-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
    <h4 className="font-bold">Publicação bloqueada</h4>
    <p role="status">{accessError}</p>
  </section>;

  const groups = new Map();
  const groupFor = department => {
    if (!groups.has(department)) groups.set(department, []);
    return groups.get(department);
  };
  const rowByKey = new Map(rows.map(row => [row.key, row]));
  for (const row of rows) groupFor(row.dept);
  const seen = new Set();
  for (const issue of issues) {
    const row = rowByKey.get(issue.rowKey || issue.key);
    const signature = JSON.stringify([issue.rowKey, issue.date, issue.field, issue.message]);
    if (seen.has(signature)) continue;
    seen.add(signature);
    groupFor(row?.dept).push({ ...issue, action: () => onCorrect(issue) });
  }
  for (const day of days) for (const rule of day.rules) {
    const add = (message, blocking, segment) => groupFor(rule.department).push({
      date: day.date, message, blocking, action: () => onDay(day.date, coverageDayFocus(day.date, rule, segment)),
    });
    if (rule.unknown) add('Confira o funcionamento ou os horários sem confirmação neste dia.', true);
    for (const slot of rule.segments) {
      if (slot.missing) add(`${slot.start}–${slot.end} · ${slot.available} de ${rule.minimum} pessoas · falta ${slot.missing}`, true, slot);
      if (slot.excess) add(`${slot.start}–${slot.end} · ${slot.excess} acima do máximo sugerido`, false, slot);
    }
  }

  return <section className="m-3 grid gap-2 rounded-xl border border-emerald-200 bg-white p-3 text-sm text-slate-900" aria-label="Conferência da publicação">
    <h4 className="font-bold">Conferir publicação por setor</h4>
    <p className="text-xs">A conferência considera toda a equipe autorizada. A publicação verifica os dados novamente.</p>
    {[...groups].map(([department, entries]) => {
      const blocked = entries.filter(entry => entry.blocking).length;
      const status = blocked ? 'Com bloqueios' : entries.length ? 'Com avisos' : 'Pronto';
      const label = departments.find(item => String(item.id) === String(department))?.name
        || (department === 'all' ? 'Todos os setores' : department ? 'Setor da escala' : 'Ocorrências gerais');
      return <details key={department || 'general'} className="rounded-lg border p-2">
        <summary className="cursor-pointer font-semibold">{label} · {status}{entries.length ? ` (${entries.length})` : ''}</summary>
        {entries.length > 0 && <ul className="mt-2 grid max-h-72 gap-2 overflow-auto">
          {entries.map((entry, index) => <li key={index} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
            <span>{entry.blocking ? 'Bloqueio' : 'Aviso'} · {displayDate(entry.date)} · {entry.message}</span>
            {entry.date && <button type="button" className="rounded border px-2 py-1" onClick={entry.action}>Ir para corrigir</button>}
          </li>)}
        </ul>}
      </details>;
    })}
  </section>;
}
