import { payrollLabelKey } from './payrollImport.js';

export const pdfTemplateHeadings = [
  ['label', 'Descrição'], ['reference', 'Referência'], ['earning', 'Proventos'], ['deduction', 'Descontos'],
  ['code', 'Código'], ['employee', 'Identificação do colaborador'],
];

const kinds = new Set(['company-xlsx', 'accounting-xlsx', 'accounting-pdf']);

export function readPayrollTemplate(record) {
  try {
    const raw = JSON.parse(record.columns);
    const mappings = Array.isArray(raw) ? raw : raw?.mappings;
    if (!Array.isArray(mappings) || !mappings.length || !mappings.every(item => Array.isArray(item) &&
      Number.isSafeInteger(item[0]) && item[0] >= 0 && typeof item[1] === 'string' && typeof item[2] === 'string')) return null;
    if (Array.isArray(raw)) return { ...record, mappings };
    if (raw.version !== 2 || !kinds.has(raw.kind)) return null;
    const pdfHeadings = Object.fromEntries(pdfTemplateHeadings.flatMap(([key]) => {
      const label = raw.pdfHeadings?.[key];
      return typeof label === 'string' && label.trim() ? [[key, label.trim().slice(0, 80)]] : [];
    }));
    return { ...record, kind: raw.kind, sheet: raw.sheet, header: raw.header, mappings, pdfHeadings };
  } catch {
    return null;
  }
}

export function mapPayrollTemplate(mappings, headings, allowField, { legacy = false } = {}) {
  const positions = new Map();
  headings.forEach((heading, index) => {
    const label = payrollLabelKey(heading);
    if (label) positions.set(label, [...(positions.get(label) ?? []), index]);
  });
  const mapping = headings.map(() => '');
  let missing = 0;
  for (const [oldIndex, label, key] of mappings) {
    const matches = positions.get(label) ?? [];
    const found = matches.length === 1 ? matches[0]
      : legacy && !key.startsWith('custom_') && matches.includes(oldIndex) ? oldIndex : -1;
    if (found < 0 || mapping[found] || !allowField(key, found)) {
      missing++;
      continue;
    }
    mapping[found] = key;
  }
  return { mapping, missing };
}

export function findPayrollTemplateSheet(book, template, allowField) {
  const named = book.findIndex(item => item.sheet === template.sheet);
  const expected = Number.isSafeInteger(template.header) && template.header >= 0 ? template.header : 0;
  const exact = book.flatMap(({ data }, sheet) => {
    const rows = new Set([...data.slice(0, 60).keys(), expected]);
    return [...rows].flatMap(header => {
      if (!data[header]) return [];
      const { mapping, missing } = mapPayrollTemplate(template.mappings, data[header], allowField);
      return missing ? [] : [{ sheet, header, mapping, missing }];
    });
  });
  const matchingSheet = exact.filter(item => item.sheet === named);
  if (matchingSheet.length === 1) return matchingSheet[0];
  if (matchingSheet.length > 1 || exact.length > 1) return null;
  if (exact.length === 1) return exact[0];
  if (named < 0 || !book[named].data[expected]) return null;
  const partial = mapPayrollTemplate(template.mappings, book[named].data[expected], allowField);
  if (template.mappings.some(([, , key]) => key === 'period') && !partial.mapping.includes('period')) return null;
  if (!partial.mapping.some(key => key === 'name' || key === 'code') ||
      !partial.mapping.some(key => key && !['name', 'code', 'period'].includes(key))) return null;
  return { sheet: named, header: expected, ...partial };
}
