import { reportBrand } from './reportBrand.js';

const ink = '#163652';
const muted = '#435C73';
const accent = '#075A76';
const accentLight = '#E4F4F7';
const medium = { alignVertical: 'center' };
const workbookCurrency = '"R$" #,##0.00;[Red]-"R$" #,##0.00';

export const reportCurrency = value => value == null || value === '' || !Number.isFinite(Number(value))
  ? null : { value: Number(value), format: workbookCurrency };

function reportHeading(title, context, widths, columnSpan = Math.min(widths.length, 3)) {
  return [
    [{ value: reportBrand.name, height: 31, fontWeight: 'bold', fontSize: 16, textColor: ink, backgroundColor: accentLight, columnSpan, ...medium }],
    [{ value: title, height: 25, fontWeight: 'bold', fontSize: 14, textColor: ink, columnSpan, ...medium }],
    [{ value: context, height: 21, textColor: muted, wrap: true, columnSpan, ...medium }],
    [{ value: reportBrand.site, textColor: accent, height: 17, columnSpan, ...medium }],
    [{ height: 7 }],
  ];
}

export function reportTable({ name, title = name, context = reportBrand.description, headers, rows, widths, emphasis = [], wrap = [] }) {
  return {
    sheet: name,
    columns: widths.map(width => ({ width })),
    stickyRowsCount: 6,
    stickyColumnsCount: 1,
    showGridLines: false,
    orientation: 'landscape',
    reportFilter: rows.length ? `A6:${lastColumn(headers.length)}${rows.length + 6}` : null,
    data: [
      ...reportHeading(title, context, widths),
      headers.map(value => ({
        value, fontWeight: 'bold', backgroundColor: ink, textColor: '#FFFFFF',
        align: 'center', wrap: true, height: 28, ...medium,
      })),
      ...rows.map((row, index) => headers.map((_, col) => {
        const value = row[col];
        const cell = value && typeof value === 'object' && !(value instanceof Date) ? value : { value };
        const wraps = col === 0 || wrap.includes(col);
        const lineWidth = Math.max(10, (widths[col] ?? 16) - 5);
        const lines = wraps && typeof cell.value === 'string'
          ? cell.value.split(/\r?\n/).reduce((count, line) => count + Math.max(1, Math.ceil(line.length / lineWidth)), 0)
          : 1;
        return {
          ...medium, height: Math.min(409, lines * 13 + 5),
          backgroundColor: emphasis.includes(col) ? accentLight : index % 2 ? '#F2F7FA' : '#FFFFFF',
          textColor: emphasis.includes(col) ? accent : ink,
          ...(emphasis.includes(col) && { fontWeight: 'bold' }),
          ...(typeof cell.value === 'number' && { align: 'right' }),
          ...(wraps && { wrap: true }),
          ...cell,
        };
      })),
    ],
  };
}

function metricCells([label, value]) {
  return [
    { value: label, textColor: ink, height: 23, backgroundColor: '#F2F7FA', ...medium },
    { ...(typeof value === 'number' ? { value } : value), fontWeight: 'bold', align: 'right',
      textColor: accent, backgroundColor: accentLight, ...medium },
  ];
}

export function reportOverview({ title, context, groups }) {
  const widths = [36, 24, 3, 36, 24];
  return {
    sheet: 'Visão geral',
    columns: widths.map(width => ({ width })),
    showGridLines: false,
    orientation: 'landscape',
    data: [
      ...reportHeading(title, context, widths, widths.length),
      ...groups.flatMap(({ label, metrics }) => [
        [{ value: label, fontWeight: 'bold', height: 25, textColor: '#FFFFFF', backgroundColor: ink, columnSpan: widths.length, ...medium }],
        ...metrics.map(([left, right]) => [...metricCells(left), null, ...metricCells(right)]),
        [{ height: 9 }],
      ]),
      [{ value: reportBrand.description, fontStyle: 'italic', textColor: muted, columnSpan: widths.length }],
    ],
  };
}

function lastColumn(count) {
  let label = '';
  for (let index = count; index > 0; index = Math.floor((index - 1) / 26)) {
    label = String.fromCharCode(65 + (index - 1) % 26) + label;
  }
  return label;
}

export const reportExcelOptions = {
  fontFamily: 'Calibri',
  fontSize: 10,
  features: [{
    files: { transform: { 'xl/worksheets/sheet{id}.xml': {
      transform(content, sheet) {
        if (!sheet.reportFilter) return content;
        return content.replace('</sheetData>', `</sheetData><autoFilter ref="${sheet.reportFilter}"/>`);
      },
    } } },
  }],
};

export async function saveReportWorkbook(sheets, filename, signal) {
  const logo = fetch(reportBrand.icon, { signal })
    .then(response => response.ok ? response.blob() : null)
    .catch(() => null);
  const [{ default: writeExcelFile }, content] = await Promise.all([import('write-excel-file/browser'), logo]);
  if (signal?.aborted) return;
  const brandedSheets = content ? sheets.map(sheet => ({
    ...sheet,
    images: [{ content, contentType: 'image/png', width: 26, height: 26, dpi: 96,
      anchor: { row: 1, column: 1 }, offsetX: 115, offsetY: 7, title: reportBrand.name, description: 'Marca Comunica' }],
  })) : sheets;
  const output = await writeExcelFile(brandedSheets, reportExcelOptions).toBlob();
  if (signal?.aborted) return;
  const url = URL.createObjectURL(output);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
