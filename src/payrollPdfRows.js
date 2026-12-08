import { payrollLabelKey, suggestPayrollLines } from './payrollImport.js';

const amount = String.raw`(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`;
const trailingAmounts = new RegExp(String.raw`\s+(${amount}(?:\s+${amount})*)$`, 'i');
const amountPattern = new RegExp(amount, 'gi');

export function suggestPdfPayrollLines(items) {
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

  const cells = rows.map(row => {
    const ordered = row.items.sort((a, b) => a.transform[4] - b.transform[4]);
    let text = '';
    let right = -Infinity;
    for (const item of ordered) {
      const x = item.transform[4];
      if (x < right - 2) return [];
      if (x - right > 12) text += '  ';
      else if (x - right > 1) text += ' ';
      text += item.str;
      right = x + item.width;
    }
    text = text.trim();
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
