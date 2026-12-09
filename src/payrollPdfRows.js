import { payrollLabelKey, payrollTotalFields, suggestPayrollField, suggestPayrollLines } from './payrollImport.js';

const amount = String.raw`(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`;
const trailingAmounts = new RegExp(String.raw`\s+(${amount}(?:\s+${amount})*)$`, 'i');
const amountPattern = new RegExp(amount, 'gi');
const isMoney = new RegExp(`^${amount}$`, 'i');
const reportedFields = new Set(payrollTotalFields.map(([key]) => key));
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
    let right = -Infinity;
    for (const item of ordered) {
      const x = item.transform[4];
      if (x < right - 2) return '';
      if (x - right > 12) text += '  ';
      else if (x - right > 1) text += ' ';
      text += item.str;
      right = x + item.width;
    }
    return text.trim();
  });
}

export function suggestPdfPayrollLines(rows) {
  const cells = rows.flatMap((text, index) => {
    const labels = text.split(/\s{2,}/);
    if (labels.length > 1 && labels.some(label => footerFields.has(suggestPayrollField(label)))) {
      const footerValues = rows[index + 1]?.split(/\s{2,}/) ?? [];
      if (footerValues.length === labels.length && footerValues.every(value => isMoney.test(value))) {
        return labels.flatMap((label, column) => footerFields.has(suggestPayrollField(label))
          ? [[label, footerValues[column]]] : []);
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
    return [[trimmedLabel, ...values[1].match(amountPattern)]];
  });
  return suggestPayrollLines(cells).filter((line, index, lines) =>
    !footerFields.has(line.field) || lines.findLastIndex(item => item.field === line.field) === index);
}

export function buildPdfBatchSheet(pages, employees) {
  const names = new Map();
  for (const employee of employees) {
    const normalized = payrollLabelKey(employee.name);
    if (normalized) names.set(normalized, employee.name);
  }

  // O vínculo automático exige um nome completo em uma linha de identificação.
  const identify = row => {
    const normalized = payrollLabelKey(row);
    const explicit = /^(?:nome(?: do (?:colaborador|funcionario|empregado))?|colaborador|funcionario|empregado) (.+)$/.exec(normalized);
    const candidate = (explicit?.[1] ?? normalized)
      .replace(/^(?:colaborador |funcionario |empregado )?\d+ /, '');
    const coded = /^\d+ ([a-z ]+?) \d[\d ]*$/.exec(normalized);
    return names.get(normalized) || names.get(candidate) || names.get(coded?.[1]) ||
      (explicit && /^[a-z]+(?: [a-z]+)+$/.test(candidate) ? candidate : '');
  };

  const entries = pages.flatMap(page => {
    const sections = [];
    let section = { name: '', rows: [] };
    for (const row of page.rows) {
      const name = identify(row);
      if (name) {
        sections.push(section);
        section = { name, rows: [] };
      } else {
        section.rows.push(row);
      }
    }
    sections.push(section);
    return sections.flatMap(({ name, rows }) => {
      const lines = suggestPdfPayrollLines(rows);
      return lines.length ? [{ title: page.title, name, lines }] : [];
    });
  });

  const headings = new Map();
  const mapped = entries.map(entry => {
    const amounts = new Map();
    for (const { label, field, amounts: candidates, amountIndex } of entry.lines) {
      const key = payrollLabelKey(label);
      headings.set(key, headings.get(key) || label);
      const cents = Math.round(Number(candidates[amountIndex].value) * 100);
      amounts.set(key, reportedFields.has(field) ? cents : (amounts.get(key) || 0) + cents);
    }
    return amounts;
  });
  const data = [
    ['Nome do colaborador', ...headings.values()],
    ...entries.map((entry, index) => [entry.name || entry.title, ...Array.from(headings.keys(),
      key => mapped[index].has(key) ? mapped[index].get(key) / 100 : null)]),
  ];
  return { sheet: 'PDF da contabilidade', fromPdf: true, titles: entries.map(entry => entry.title), data };
}
