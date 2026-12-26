import { reportSignature } from './reportBrand.js';
import { pointIssues, pointLabels, pointVerificationLabel } from './timePilotReview.js';
import { pointReviewLabels } from './pointOperationalReview.js';

const stamp = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const clock = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const civil = date => date.split('-').reverse().join('/');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const pointHours = (minutes, signed = false) => {
  if (!Number.isFinite(minutes)) return '—';
  const total = Math.abs(Math.trunc(minutes));
  return (minutes < 0 ? '−' : signed && total ? '+' : '') + Math.floor(total / 60) + 'h ' + String(total % 60).padStart(2, '0') + 'min';
};

export function pointOperationalReport({ companyName, employeeName, month, status, days, totals, analysis }) {
  const summary = [
    ['Previstas', totals.planned], ['Trabalhadas', totals.worked], ['Justificadas', totals.justified],
    ['Saldo operacional', totals.balance], ['Tempo observado 22h–5h', analysis.night],
  ];
  const rows = [...days].reverse().map(day => {
    const schedule = day.planned.map(mark => (pointLabels[mark.type] || '') + ' ' + clock.format(mark.at));
    const marks = [...day.records].reverse().map(row => {
      const kind = row.kind === 'punch' ? (row.superseded ? 'Original preservado · ajustado' : 'Original') : row.replacesId && row.superseded ? 'Alteração anterior' : ({ approved: 'Ajuste aprovado', pending: 'Ajuste pendente', rejected: 'Ajuste recusado' }[row.status] || 'Ajuste');
      return stamp.format(row.at) + ' · ' + (pointLabels[row.punchType || row.inferredType] || 'Sem tipo') + ' · ' + kind + (pointVerificationLabel(row) ? ' · ' + pointVerificationLabel(row) : '') + (row.verification === 'contingency' ? (row.contingencyReview ? ' · Conferida pelo RH' : ' · Pendente de conferência') : '');
    });
    const notes = [...day.issues.map(key => pointIssues[key]), ...day.review.flags.map(key => pointReviewLabels[key])];
    if (day.holiday) notes.push(day.planned.length ? 'Feriado com jornada publicada' : 'Feriado');
    if (!day.past) notes.push('Em andamento ou futura');
    if (day.hasAbsence) notes.push('Ocorrência de frequência registrada');
    const cell = list => list.map(escape).join('<br>') || '—';
    return '<tr><th scope="row">' + civil(day.date) + '</th><td>' + cell(schedule.length ? schedule : [day.shifts[0]?.status || '']) + '</td><td>' + cell(marks) + '</td><td>'
      + (day.differenceReady ? pointHours(day.balance, true) : '—') + '</td><td>' + cell(notes) + '</td></tr>';
  });
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Comunica | Espelho operacional de jornada</title><style>
@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;padding:24px;font:14px system-ui,sans-serif;color:#0f172a;background:#f8fafc}main{max-width:1150px;margin:auto;background:white;padding:24px;border:1px solid #cbd5e1;border-radius:14px}
header{border-top:4px solid #1d4ed8;padding-top:12px}h1{font-size:25px;margin:.3em 0}p{margin:8px 0}button{margin-bottom:12px;padding:10px;border:0;border-radius:8px;background:#1d4ed8;color:white;font:inherit;cursor:pointer}
dl{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}dl div{flex:1 1 130px;padding:9px;border:1px solid #cbd5e1;border-radius:8px}dd{margin:4px 0 0;font-weight:bold}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border-bottom:1px solid #cbd5e1;padding:7px;text-align:left;vertical-align:top}thead th{background:#eff6ff}tr{break-inside:avoid}tfoot,footer{font-size:11px;color:#475569}footer{margin-top:14px}@media print{body,main{padding:0;background:#fff;border:0}button{display:none}}
</style></head><body><main><button id="point-print" type="button">Imprimir ou salvar em PDF</button><header>
<strong>COMUNICA GESTÃO</strong><h1>Espelho operacional de jornada</h1><p>${escape(companyName)} · ${escape(employeeName)} · Competência ${escape(month.split('-').reverse().join('/'))}</p>
<p><strong>${escape(status)}</strong> · Uso interno | Modo piloto · Horários de Brasília</p></header>
<dl>${summary.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + pointHours(value) + '</dd></div>').join('')}</dl>
<table><thead><tr><th>Dia</th><th>Escala publicada</th><th>Batidas e ajustes</th><th>Saldo do dia</th><th>Ocorrências para revisão</th></tr></thead>
<tbody>${rows.join('') || '<tr><td colspan="5">Sem jornadas no período.</td></tr>'}</tbody></table>
<footer>Relatório de conferência. Não substitui espelho fiscal, AEJ, AFD ou comprovante oficial. Minutos observados não calculam adicional, hora noturna reduzida ou descontos. Não inclui motivos detalhados de ajustes, dados médicos ou coordenadas. ${escape(reportSignature)}</footer></main></body></html>`;
}

export function openPointOperationalReport(report) {
  const preview = window.open('', '_blank');
  if (!preview) return false;
  try {
    preview.opener = null;
    preview.document.open();
    preview.document.write(pointOperationalReport(report));
    preview.document.close();
    preview.document.getElementById('point-print').addEventListener('click', () => preview.print());
    return true;
  } catch {
    preview.close();
    return false;
  }
}
