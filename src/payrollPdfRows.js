import { payrollFields } from './payrollModel.js';
import { parsePayrollAmount, payrollLabelKey, payrollTotalFields, suggestPayrollField, suggestPayrollLines } from './payrollImport.js';

const amount = String.raw`(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`;
const trailingAmounts = new RegExp(String.raw`\s+(${amount}(?:\s+${amount})*)$`, 'i');
const amountPattern = new RegExp(amount, 'gi');
const isMoney = new RegExp(`^${amount}$`, 'i');
const reportedFields = new Set(payrollTotalFields.map(([key]) => key));
const fieldGroups = new Map(payrollFields.map(([key, , group]) => [key, group]));
export const pdfFieldMatches = (group, field, customFields = []) => !group || !field ||
  (fieldGroups.get(field) ?? customFields.find(([key]) => key === field)?.[2]) === group;

const footerFields = new Set([...reportedFields, 'inssBase', 'fgtsBase', 'irrfBase', 'fgts']);
// Accounting reports print a quantity in the description column. Remove it only
// when the remaining description is a recognized payroll line.
const pdfAliases = new Map([
  ['dsr s horas extras', 'DSR sobre horas extras'],
  ['feriado trabalhado', 'Feriado'],
  ['pg ind domingo trabalhado', 'Domingos'],
  ['assiduidade cct', 'Assiduidade'],
  ['desconto adiantamento salarial', 'Adiantamento'],
  ['mensalidade sindical', 'Sindicato'],
  ['desc quebra de caixa', 'Quebra de caixa descontada'],
]);
const referenceSuffix = /\s+(?:\d+(?:[,.]\d+)?\s*(?:dias?|h(?:oras?|s)?|unidades?)|\d{1,4}:\d{2}(?::\d{2})?\s*(?:h(?:oras?|s)?)?)$/iu;

function canonicalPdfRubric(label) {
  const exact = value => pdfAliases.get(payrollLabelKey(value)) || (suggestPayrollField(value) ? value : '');
  return exact(label) || exact(label.replace(referenceSuffix, '').trim()) || label;
}

export function payrollPdfTextWarning(pages) {
  const missing = pages.flatMap((page, index) => page.hasText === false ? [index + 1] : []);
  if (!missing.length) return '';
  const alternative = 'Use um PDF com texto selecionável ou o Excel (.xlsx) da contabilidade.';
  if (missing.length === pages.length) return `Nenhuma página tem texto selecionável. A conferência do PDF não foi realizada. ${alternative}`;
  return `Leitura parcial do PDF. Páginas sem texto selecionável: ${missing.join(', ')}. A conferência cobre apenas as rubricas lidas. ${alternative}`;
}

export function readPdfTextRows(items) {
  const fragments = items.filter(item => item.str?.trim()).sort((a, b) =>
    b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
  const rows = [];
  for (const item of fragments) {
    const y = item.transform[5];
    const previous = rows.at(-1);
    if (previous && Math.abs(previous.y - y) <= 2) {
      previous.items.push(item);
    } else {
      rows.push({ y, items: [item] });
    }
  }

  return rows.map(row => {
    const ordered = row.items.sort((a, b) => a.transform[4] - b.transform[4]);
    let text = '';
    const fragments = [];
    let right = -Infinity;
    for (const item of ordered) {
      const x = item.transform[4];
      if (x < right - 2) return { text: '', fragments: [] };
      if (x - right > 12) text += '  ';
      else if (x - right > 1) text += ' ';
      text += item.str;
      fragments.push({ text: item.str, x, width: item.width });
      right = x + item.width;
    }
    return { text: text.trim(), fragments };
  });
}

function suggestUnstructuredLines(rows, offset = 0) {
  const rowNumbers = [];
  const cells = rows.flatMap((text, index) => {
    const labels = text.split(/\s{2,}/);
    if (labels.length > 1 && labels.some(label => footerFields.has(suggestPayrollField(label)))) {
      const footerValues = rows[index + 1]?.split(/\s{2,}/) ?? [];
      if (footerValues.length === labels.length && footerValues.every(value => isMoney.test(value))) {
        return labels.flatMap((label, column) => {
          if (!footerFields.has(suggestPayrollField(label))) return [];
          rowNumbers.push(offset + index + 1 + column / labels.length);
          return [[label, footerValues[column]]];
        });
      }
    }
    const values = trailingAmounts.exec(text);
    if (!values) return [];
    const label = text.slice(0, values.index).replace(/^\d{1,8}(?:\s*[-–.]\s*|\s+)/, '')
      .replace(/\s{2,}\d+$/, '').trim();
    const canonical = canonicalPdfRubric(label);
    const trimmedLabel = suggestPayrollField(canonical) ? canonical : canonical.replace(/\s+\d+(?:[,.]\d+)?%$/, '').trim();
    if (!/^[\p{L}]/u.test(trimmedLabel) || trimmedLabel.match(amountPattern) ||
        (!suggestPayrollField(trimmedLabel) && /^(?:valor liquido|salario liquido|liquido|saldo|totais|pagamento|data|empresa|funcionario|colaborador|matricula|competencia|base inss|base fgts|base irrf)\b/.test(payrollLabelKey(trimmedLabel)))) return [];
    rowNumbers.push(offset + index + 1);
    return [[trimmedLabel, ...values[1].match(amountPattern)]];
  });
  return suggestPayrollLines(cells).map(line => ({ ...line, row: rowNumbers[line.row - 1] }));
}

const tableColumns = [
  ['label', /^(?:descri[cç][aã]o|rubrica|evento)(?:\s+(?:da rubrica|do evento))?$/iu],
  ['reference', /^(?:refer[eê]ncia|ref\.?)$/iu],
  ['earning', /^(?:proventos|vencimentos|cr[eé]ditos)(?:\s*(?:\(R\$\)|R\$))?$/iu],
  ['deduction', /^(?:descontos|d[eé]bitos)(?:\s*(?:\(R\$\)|R\$))?$/iu],
  ['code', /^(?:c[oó]digo|c[oó]d\.?)$/iu],
];

const rowText = row => typeof row === 'string' ? row : row.text;

function locateTable(row, headings) {
  const fragments = row.fragments ?? [];
  const columns = fragments.flatMap(({ text, x, width }) => {
    const label = payrollLabelKey(text);
    const configured = tableColumns.find(([key]) => headings?.[key] && payrollLabelKey(headings[key]) === label);
    const column = configured ?? tableColumns.find(([key, pattern]) => !headings?.[key] && pattern.test(text.trim()));
    return column ? [{ key: column[0], center: x + width / 2, x, right: x + width }] : [];
  });
  if (new Set(columns.filter(({ key }) => key !== 'code').map(({ key }) => key)).size !== 4 ||
      new Set(columns.map(({ key }) => key)).size !== columns.length) return null;
  return columns;
}

function readTableLine(row, columns, index) {
  const cells = {};
  for (const fragment of row.fragments ?? []) {
    const col = columns.findIndex(({ center, key, x, right }, i) => {
      if (i === columns.length - 1) return true;
      if (key === 'code') return fragment.x <= x + 3 ||
        (fragment.x < right + 4 && /^[a-z]?\d+[a-z]?$/i.test(fragment.text.trim()));
      const boundary = (center + columns[i + 1].center) / 2;
      return (key === 'label' ? fragment.x : fragment.x + fragment.width / 2) < boundary;
    });
    const key = columns[col].key;
    const last = cells[key];
    const space = last && fragment.x - last.right > 1 ? ' ' : '';
    cells[key] = { text: (last?.text ?? '') + space + fragment.text.trim(), right: fragment.x + fragment.width };
  }
  const label = cells.label?.text;
  if (!label || !/^[\p{L}\d]/u.test(label) || /^\d+[.,:][\d.,:]+$/.test(label)) return [];
  const reference = cells.reference?.text ?? '';
  const field = suggestPayrollField(canonicalPdfRubric(label));
  const groups = ['earning', 'deduction'];
  const values = groups.map(group => {
    const raw = cells[group]?.text ?? '';
    return isMoney.test(raw) ? parsePayrollAmount(raw) : '';
  });
  return groups.flatMap((group, offset) => {
    const value = values[offset];
    if (!value || (Number(value) === 0 && Number(values[1 - offset]) > 0)) return [];
    return [{ row: index + 1 + offset / 2, label, reference, group,
      field: pdfFieldMatches(group, field) ? field : '', amounts: [{ value }], amountIndex: 0 }];
  });
}

export function suggestPdfPayrollLines(rows, headings) {
  const texts = rows.map(rowText);
  const layouts = rows.map(row => locateTable(row, headings));
  let columns = null;
  const structured = layouts.some(Boolean);
  const configuredTable = tableColumns.some(([key]) => headings?.[key]);
  if (configuredTable && !structured) return [];
  const candidates = structured ? rows.flatMap((row, index) => {
    if (layouts[index]) {
      columns = layouts[index];
      return [];
    }
    const labels = texts[index].split(/\s{2,}/);
    if (labels.some(label => reportedFields.has(suggestPayrollField(label))) ||
        (labels.length > 1 && labels.some(label => footerFields.has(suggestPayrollField(label))) &&
          !labels.some(label => isMoney.test(label))) ||
        /^(?:total(?:es| de)? |valor l[ií]quido|l[ií]quido)/i.test(texts[index])) {
      columns = null;
    }
    return columns ? readTableLine(row, columns, index)
      : suggestUnstructuredLines(texts.slice(index, index + 2), index)
        .filter(line => Math.floor(line.row) === index + 1 && footerFields.has(line.field));
  }) : suggestUnstructuredLines(texts);
  return candidates.filter((line, index, lines) =>
    !footerFields.has(line.field) || lines.findLastIndex(item => item.field === line.field) === index);
}

export function buildPdfBatchSheet(pages, employees, pdfHeadings) {
  const names = new Map();
  for (const employee of employees) {
    const normalized = payrollLabelKey(employee.name);
    if (normalized) names.set(normalized, employee.name);
  }

  // O vínculo automático exige um nome completo em uma linha de identificação.
  const identify = row => {
    const normalized = payrollLabelKey(row);
    const explicit = /^(?:nome(?: do (?:colaborador|funcionario|empregado))?|colaborador|funcionario|empregado) (.+)$/.exec(normalized);
    const prefix = payrollLabelKey(pdfHeadings?.employee);
    const configured = prefix && normalized.startsWith(prefix + ' ') ? normalized.slice(prefix.length + 1) : '';
    const candidate = (configured || explicit?.[1] || normalized)
      .replace(/^(?:colaborador |funcionario |empregado )?\d+ /, '');
    const coded = /^\d+ ([a-z ]+?) \d[\d ]*$/.exec(normalized);
    return names.get(normalized) || names.get(candidate) || names.get(coded?.[1]) ||
      ((explicit || configured) && /^[a-z]+(?: [a-z]+)+$/.test(candidate) ? candidate : '');
  };

  const entries = pages.flatMap(page => {
    const sections = [];
    let section = { name: '', rows: [] };
    for (const row of page.rows) {
      const name = identify(rowText(row));
      if (name) {
        sections.push(section);
        section = { name, rows: [] };
      } else {
        section.rows.push(row);
      }
    }
    sections.push(section);
    return sections.flatMap(({ name, rows }) => {
      const lines = suggestPdfPayrollLines(rows, pdfHeadings);
      return lines.length ? [{ title: page.title, name, lines }] : [];
    });
  });

  const headings = new Map();
  const mapped = entries.map(entry => {
    const amounts = new Map();
    for (const { label, field, group, amounts: candidates, amountIndex } of entry.lines) {
      const key = group ? `${group}:${payrollLabelKey(label)}` : payrollLabelKey(label);
      const display = group ? `${label} (${group === 'earning' ? 'C' : 'D'})` : label;
      if (!headings.has(key)) headings.set(key, { label: display, group, field });
      const cents = Math.round(Number(candidates[amountIndex].value) * 100);
      amounts.set(key, reportedFields.has(field) ? cents : (amounts.get(key) || 0) + cents);
    }
    return amounts;
  });
  const data = [
    ['Nome do colaborador', ...Array.from(headings.values(), item => item.label)],
    ...entries.map((entry, index) => [entry.name || entry.title, ...Array.from(headings.keys(),
      key => mapped[index].has(key) ? mapped[index].get(key) / 100 : null)]),
  ];
  return { sheet: 'PDF da contabilidade', fromPdf: true, titles: entries.map(entry => entry.title), data,
    columns: [null, ...headings.values()], lines: entries.map(entry => entry.lines) };
}
