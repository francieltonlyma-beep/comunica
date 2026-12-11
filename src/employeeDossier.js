import { reportBrand } from './reportBrand.js';
import { reportTable, saveReportWorkbook } from './reportWorkbook.js';

const confidential = 'Confidencial · uso interno do RH';
const absent = 'Não informado';
const generationDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});
const escapeHtml = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const text = value => typeof value === 'string' ? value.trim().slice(0, 300) : '';
const stringOrNumber = value => typeof value === 'number' && Number.isFinite(value) ? value : text(value);
function dateOnly(value) {
  const input = text(value);
  const pattern = /^(\d{4})-(\d{2})-(\d{2})$/;
  const match = pattern.exec(input);
  if (match) {
    const check = new Date(input + 'T12:00:00Z');
    if (!Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === input) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  return '';
}

export function buildEmployeeDossier({
  employee, companyName, departmentNames, managerName, generatedAt = new Date(), workHistory, indicators, scopeNote,
}) {
  const name = text(employee?.name);
  const id = text(employee?.id);
  if (!name || !id) throw new Error('employee-dossier-missing-identification');
  const company = text(companyName) || absent;
  const date = new Date(generatedAt);
  const stamp = Number.isNaN(date.getTime()) ? absent : generationDate.format(date);
  const departments = Array.isArray(departmentNames) ? [...new Set(departmentNames.map(text).filter(Boolean))].join(', ') : '';
  const metadata = [
    ['Empresa', company],
    ['Colaborador', name],
    ['ID interno', id],
    ['Matrícula', stringOrNumber(employee.registrationNumber ?? employee.employeeNumber ?? employee.matricula) || absent],
    ['Gerado em · horário de Brasília', stamp],
    ['Classificação', confidential],
    ...(text(scopeNote) ? [['Recorte consultado', text(scopeNote)]] : []),
  ];
  const personal = [
    ['Nome', name],
    ['Nascimento', dateOnly(employee.birthDate) || absent],
    ['E-mail cadastrado', text(employee.email) || absent],
    ['Telefone cadastrado', text(employee.phone ?? employee.phoneNumber) || absent],
    ['Contato de emergência', text(employee.emergencyName) || absent],
    ['Telefone de emergência', text(employee.emergencyPhone) || absent],
    ['Vínculo do contato de emergência', text(employee.emergencyRelationship) || absent],
  ];
  const employment = [
    ['Cargo cadastrado', text(employee.role) || absent],
    ['Setor(es) cadastrado(s)', departments || absent],
    ['Responsável', text(managerName) || absent],
    ['Grupo de produtividade', text(employee.prodGroup) || absent],
    ['Admissão', dateOnly(employee.hireDate) || absent],
    ['Desligamento', dateOnly(employee.terminationDate) || absent],
  ];
  // The caller provides person-scoped, reviewed rows. Project only these fields;
  // never serialize source documents, personal notes, medical details, or attachments.
  const history = Array.isArray(workHistory) ? workHistory.flatMap(row => {
    const type = text(row?.type), title = text(row?.title);
    return type || title ? [[dateOnly(row.date) || absent, type || absent, title || absent, text(row.status) || absent]] : [];
  }) : [];
  const metrics = Array.isArray(indicators) ? indicators.flatMap(row => {
    const label = text(row?.label), value = stringOrNumber(row?.value);
    return label && value !== '' ? [[label, value, text(row.period) || absent]] : [];
  }) : [];

  return {
    name, company, stamp, confidential, sections: [
      { name: 'Identificação', headers: ['Campo', 'Registro'], widths: [32, 75], rows: metadata },
      { name: 'Dados pessoais', headers: ['Campo', 'Registro'], widths: [32, 75], rows: personal },
      { name: 'Vínculo e lotação', headers: ['Campo', 'Registro'], widths: [32, 75], rows: employment },
      { name: 'Indicadores de trabalho', headers: ['Indicador', 'Resultado', 'Período'], widths: [44, 32, 31], rows: metrics,
        empty: indicators == null ? 'Indicadores não consultados nesta exportação.' : 'Nenhum indicador disponível no recorte consultado.' },
      { name: 'Histórico de trabalho', headers: ['Data', 'Tipo', 'Registro', 'Situação'], widths: [18, 25, 46, 18], rows: history,
        empty: workHistory == null ? 'Histórico não consultado nesta exportação.' : 'Nenhum registro disponível no recorte consultado.' },
    ],
  };
}

function titleContext(dossier) {
  return `${dossier.company}  |  ${dossier.name}  |  ${dossier.confidential}`;
}

export function employeeDossierWorkbook(dossier) {
  return dossier.sections.map(section => reportTable({
    ...section, title: `Dossiê do colaborador · ${section.name}`, context: titleContext(dossier),
    rows: section.rows.length ? section.rows : [[section.empty]],
    wrap: section.headers.map((_, index) => index),
  }));
}

export function downloadEmployeeDossierExcel(dossier, signal) {
  return saveReportWorkbook(employeeDossierWorkbook(dossier), 'comunica-dossie-colaborador.xlsx', signal);
}

export function employeeDossierPrintHtml(dossier) {
  const sections = dossier.sections.map(section => `<section><h2>${escapeHtml(section.name)}</h2>${section.rows.length
    ? `<table><colgroup>${section.widths.map(width => `<col style="width:${width / section.widths.reduce((sum, item) => sum + item, 0) * 100}%">`).join('')}</colgroup><thead><tr>${section.headers.map(value => `<th scope="col">${escapeHtml(value)}</th>`).join('')}</tr></thead>
      <tbody>${section.rows.map(row => `<tr>${row.map((value, index) => index === 0
        ? `<th scope="row">${escapeHtml(value)}</th>` : `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : `<p class="empty">${escapeHtml(section.empty)}</p>`}</section>`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Comunica · Dossiê do colaborador</title><style>
@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;background:#edf3f6;color:#163652;font:12px/1.5 Arial,sans-serif}
nav{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:14px;background:#163652;color:white}
nav p{flex:1 1 240px;margin:0}button{background:#fff;color:#163652;border:1px solid #9bb9c9;padding:8px 11px;border-radius:6px;font:inherit;cursor:pointer}
button:focus-visible{outline:2px solid #00d5f0;outline-offset:2px}main{max-width:820px;margin:20px auto;padding:24px;background:white}
header{border-bottom:3px solid #075a76;margin-bottom:14px;padding-bottom:9px}.brand{font-size:12px;color:#075a76;text-transform:uppercase;letter-spacing:.12em;font-weight:bold}
h1{font-size:23px;line-height:1.2;margin:6px 0}h2{font-size:15px;margin:12px 0 4px;break-after:avoid}
p{margin:3px 0}.attribution{font-size:11px;color:#435c73}.badge{display:inline-block;color:#075a76;background:#e4f4f7;font-size:10px;padding:2px 8px;font-weight:bold}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px}thead{display:table-header-group;background:#e4f4f7}
th,td{border:1px solid #bfd1de;padding:4px 7px;text-align:left;overflow-wrap:anywhere}th[scope=row]{font-weight:600}
tbody tr:nth-child(even){background:#f2f7fa}tr{break-inside:avoid}.empty{color:#435c73}.note,footer{font-size:10px;color:#435c73}
footer{border-top:1px solid #bfd1de;margin-top:13px;padding-top:7px;break-inside:avoid}
@media print{nav{display:none}body{background:white;line-height:1.35}main{max-width:none;margin:0;padding:0}
header{margin-bottom:10px}h2{margin-top:10px}th,td{padding:3px 6px}footer{margin-top:9px}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body><nav aria-label="Ações de impressão"><p>Para baixar o PDF, clique em Imprimir e selecione Salvar como PDF.</p><button id="dossier-print" type="button">Imprimir / Salvar em PDF</button><button id="dossier-close" type="button">Fechar</button></nav><main>
<header><div class="brand">${reportBrand.name}</div><h1>Dossiê do colaborador</h1><p><strong>${escapeHtml(dossier.name)}</strong> · ${escapeHtml(dossier.company)}</p>
<p class="attribution">Gerado em ${escapeHtml(dossier.stamp)} · horário de Brasília</p>
<p><span class="badge">${escapeHtml(dossier.confidential)}</span></p></header>
${sections}
<p class="note">Retrato dos dados consultados no momento da geração. Não inclui credenciais, anexos ou informações de saúde.</p>
<footer>Gerado por <strong>${reportBrand.name}</strong> · ${reportBrand.site}</footer></main></body></html>`;
}

export function openEmployeeDossierPdf(dossier) {
  const preview = window.open('', '_blank');
  if (!preview) throw new Error('O navegador bloqueou a versão de impressão. Permita novas janelas para o Comunica.');
  try {
    preview.opener = null;
    preview.document.open();
    preview.document.write(employeeDossierPrintHtml(dossier));
    preview.document.close();
    preview.document.getElementById('dossier-print').addEventListener('click', () => preview.print());
    preview.document.getElementById('dossier-close').addEventListener('click', () => preview.close());
    preview.focus();
    return preview;
  } catch (error) {
    preview.close();
    throw error;
  }
}
