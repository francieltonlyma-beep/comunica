import { comparePayroll, parsePayrollAmount, payrollLabelKey, payrollTotalFields, suggestPayrollField } from './payrollImport.js';
import { payrollFields, payrollTotals } from './payrollModel.js';

export const batchColumns = [
  ['name', 'Nome do colaborador'], ['code', 'Matrícula'],
  ...payrollTotalFields.map(([key, label]) => [key, label]),
  ...payrollFields.map(([key, label]) => [key, label]),
];
const headers = new Map([
  ['nome', 'name'], ['nome do colaborador', 'name'], ['nome do empregado', 'name'], ['nome do funcionario', 'name'],
  ['colaborador', 'name'], ['funcionario', 'name'], ['empregado', 'name'],
  ['matricula', 'code'], ['chapa', 'code'],
  ['bruto', 'gross'], ['total proventos', 'gross'], ['total de proventos', 'gross'], ['total vencimentos', 'gross'],
  ['descontos', 'deductions'], ['total descontos', 'deductions'], ['total de descontos', 'deductions'],
  ['salario bruto do mes', 'gross'], ['salario liq folha', 'net'],
  ['gratificacao de funcao 40', 'functionBonus'], ['quebra de caixa 10', 'cashBonus'],
  ['insalubridade s salario minimo', 'hazard'], ['falta', 'absence'], ['quebra de caixa descontar', 'cashDifference'],
  ['compras farmacia', 'pharmacy'], ['compras crediario', 'credit'], ['adto salarial', 'advance'],
  ['adto fora', 'advanceOutside'], ['irrf', 'irrf'], ['inss', 'inss'],
  ['13 e encargos', 'thirteenth'], ['ferias 1 3', 'vacation'], ['dias trab sem registro', 'unregisteredDays'],
  ['meta vendas lojas', 'salesBonus'], ['liquido', 'net'], ['liquido a receber', 'net'], ['valor liquido', 'net'],
]);
export function suggestBatchColumns(row) {
  return row.map(cell => headers.get(payrollLabelKey(cell)) || suggestPayrollField(cell));
}
export function findBatchHeader(rows) {
  const candidates = rows.slice(0, 60).map((row, index) => {
    const columns = suggestBatchColumns(row);
    return { index, score: columns.some(key => key === 'name' || key === 'code') ? new Set(columns.filter(Boolean)).size : 0 };
  });
  return candidates.sort((a, b) => b.score - a.score)[0]?.index ?? 0;
}
const rubrics = new Set(payrollFields.map(([key]) => key));
const nameKey = payrollLabelKey;
const codeKey = value => String(value ?? '').trim().replace(/^0+(?=\d)/, '');
const unique = matches => matches.length === 1 ? matches[0] : undefined;
const cents = value => Math.round(Number(value) * 100);

export function buildBatch(rows, columns, employees, records, month, overrides, headings = []) {
  const entries = rows.flatMap((row, index) => {
    const identity = key => row[columns.indexOf(key)];
    const name = String(identity('name') ?? '').trim();
    const code = codeKey(identity('code'));
    if ((!name && !code) || /^(total|subtotal|totais|total geral)$/.test(nameKey(name))) return [];
    const byCode = code && unique(employees.filter(person =>
      [person.matricula, person.registrationNumber, person.employeeNumber, person.id].some(value => codeKey(value) === code)));
    const byName = name && unique(employees.filter(person => nameKey(person.name) === nameKey(name)));
    const conflicting = byCode && name && nameKey(byCode.name) !== nameKey(name);
    const employee = Object.hasOwn(overrides, index) ? employees.find(person => person.id === overrides[index])
      : conflicting ? undefined : byCode || byName;
    const record = employee && records[`${employee.id}_${month}`];
    const values = {};
    const official = {};
    const issues = [];
    columns.forEach((key, col) => {
      if (key === 'name' || key === 'code' || row[col] == null || row[col] === '') return;
      const parsed = parsePayrollAmount(row[col]);
      if (!key) {
        if (parsed !== '') issues.push(`Campo sem vínculo: ${headings[col] || `coluna ${col + 1}`}`);
        return;
      }
      if (parsed === '') {
        if (!/^[-–—]$/.test(String(row[col]).trim())) issues.push(`Valor inválido na coluna ${col + 1}`);
        return;
      }
      if (rubrics.has(key)) values[key] = ((cents(values[key] || 0) + cents(parsed)) / 100).toFixed(2);
      else official[key] = cents(parsed);
    });
    const calculated = payrollTotals(values);
    if (!Object.keys(values).length) issues.push('Nenhuma rubrica com valor lido');
    const comparison = comparePayroll(record?.values, Object.entries(values).map(([field, value]) => ({
      field, amounts: [{ value }], amountIndex: 0,
    })), true);
    const differences = comparison.filter(item => item.status !== 'Igual' && item.status !== 'Em branco nos dois');
    if (!employee) issues.push('Confirme o vínculo com o colaborador');
    else if (!record) issues.push('Sem apuração salva nesta competência');
    for (const [key, label] of batchColumns) {
      if (official[key] != null && official[key] !== cents(calculated[key])) issues.push(`${label} difere da soma das rubricas`);
    }
    const saved = record && payrollTotals(record.values);
    const officialComparison = payrollTotalFields.flatMap(([key, label]) => {
      const received = official[key];
      const previous = saved ? cents(saved[key]) : null;
      if (received == null) return [];
      return [{ key, label, previous, received, difference: received - (previous ?? 0),
        status: previous == null ? 'Só na folha recebida' : received === previous ? 'Igual' : 'Valor divergente' }];
    });
    return [{ index, name, code, employee, revision: record?.revision ?? 0, comparison: [...comparison, ...officialComparison],
      differences: [...differences, ...officialComparison.filter(row => row.status !== 'Igual')], issues,
      values, official, calculated, saved }];
  });
  const counts = new Map();
  for (const entry of entries) {
    const id = entry.employee?.id;
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  for (const entry of entries) {
    if (counts.get(entry.employee?.id) > 1) entry.issues.push('Colaborador vinculado a mais de uma linha');
  }
  return entries;
}

export function compareBatchVersions(original, current) {
  const matches = original?.filter(entry => entry.employee?.id && entry.employee.id === current.employee?.id) ?? [];
  if (matches.length !== 1) return [];
  const before = matches[0];
  return payrollFields.flatMap(([key, label]) => {
    const originalValue = before.values[key] == null ? null : cents(before.values[key]);
    const currentValue = current.values[key] == null ? null : cents(current.values[key]);
    const wasPending = before.differences.some(item => item.key === key);
    const isPending = current.differences.some(item => item.key === key);
    if (originalValue === currentValue && !wasPending && !isPending) return [];
    const status = wasPending ? (isPending ? 'Continua divergente' : 'Corrigida')
      : isPending ? 'Nova divergência' : 'Valor atualizado';
    return [{ key, label, originalValue, currentValue, status }];
  });
}

export function unmappedBatchColumns(headings, rows, mapping) {
  return Array.from({ length: rows.reduce((max, row) => Math.max(max, row.length), headings.length) }, (_, index) => {
    if (mapping[index]) return null;
    const count = rows.filter(row => parsePayrollAmount(row[index]) !== '').length;
    return count ? { index, label: String(headings[index] ?? '').trim() || `Coluna ${index + 1}`, count } : null;
  }).filter(Boolean);
}
