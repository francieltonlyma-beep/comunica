import { payrollLabelKey, suggestPayrollLines } from './payrollImport.js';

const amount = String.raw`(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`;
const trailingAmounts = new RegExp(String.raw`\s+(${amount}(?:\s+${amount})*)$`, 'i');
const amountPattern = new RegExp(amount, 'gi');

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
  const cells = rows.map(text => {
    const values = trailingAmounts.exec(text);
    if (!values) return [];
    const label = text.slice(0, values.index).replace(/^\d{1,8}(?:\s*[-–.]\s*|\s+)/, '')
      .replace(/(?:\s{2,}\d+|\s+\d+:\d{2}|\s+\d+(?:[,.]\d+)?%)$/, '').trim();
    if (!/^[\p{L}]/u.test(label) || label.match(amountPattern) ||
        /^(?:valor liquido|salario liquido|liquido|saldo|totais|pagamento|data|empresa|funcionario|colaborador|matricula|competencia|base inss|base fgts|base irrf)\b/.test(payrollLabelKey(label))) return [];
    return [label, ...values[1].match(amountPattern)];
  });
  return suggestPayrollLines(cells);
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
    for (const { label, amounts: candidates, amountIndex } of entry.lines) {
      const key = payrollLabelKey(label);
      headings.set(key, headings.get(key) || label);
      const cents = Math.round(Number(candidates[amountIndex].value) * 100);
      amounts.set(key, (amounts.get(key) || 0) + cents);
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
