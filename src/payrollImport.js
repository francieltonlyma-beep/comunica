import { payrollFields } from './payrollModel.js';

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
export const payrollLabelKey = normalize;

const aliases = {
  base: ['salario contratual', 'salario mensal', 'salario normal', 'salario basico', 'salario base', 'salario'],
  functionBonus: ['gratificacao funcao', 'gratificacao de cargo'],
  cashBonus: ['quebra caixa'],
  hazard: ['adicional insalubridade'],
  night: ['adicional noturno'],
  sunday: ['domingos trabalhados'],
  workedDayOff: ['folga trabalhada'],
  holiday: ['feriados trabalhados'],
  attendance: ['premio assiduidade'],
  commission: ['comissoes'],
  salesBonus: ['premio meta', 'meta vendas'],
  award: ['premio', 'bonificacao'],
  absence: ['faltas injustificadas', 'desconto faltas'],
  transport: ['vale transporte', 'desconto vt'],
  health: ['plano saude'],
  alimony: ['pensao alimenticia'],
  pharmacy: ['desconto farmacia'],
  advance: ['adiantamento salarial', 'adiantamento salario'],
  inss: ['desconto inss', 'inss empregado'],
  irrf: ['imposto renda retido', 'irrf folha'],
  fgts: ['deposito fgts'],
  employerInss: ['inss patronal', 'inss empresa'],
  thirteenth: ['provisao decimo terceiro', 'provisao 13'],
  vacation: ['provisao ferias'],
};

const labels = new Map(payrollFields.flatMap(([key, label]) => [label, ...(aliases[key] || [])].map(alias => [normalize(alias), key])));
const excluded = /^(?:total|subtotal|liquido|base de calculo)(?:\s|$)|^(?:vencimentos|descontos|proventos|competencia|matricula|colaborador|funcionario|empregado|referencia|codigo|rubrica|descricao)$/;

export function suggestPayrollField(label) {
  const text = normalize(label);
  return labels.get(text) || '';
}

export function parsePayrollAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 && value <= 10000000 ? value.toFixed(2) : '';
  if (typeof value !== 'string') return '';
  const text = value.replace(/R\$/gi, '').replace(/\s/g, '').trim();
  if (!text || !/^[0-9.,]+$/.test(text)) return '';
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(normalized)) return '';
  return Number(normalized) <= 10000000 ? Number(normalized).toFixed(2) : '';
}

// Sugere linhas de rubrica/valor em folhas individuais, sem inferir totais ou identidade.
export function suggestPayrollLines(rows) {
  let headers = [];
  return rows.flatMap((cells, index) => {
    const headings = cells.map(normalize);
    if (headings.some(value => /^(descricao|rubrica|evento)$/.test(value)) &&
        headings.some(value => /^(valor|proventos|vencimentos|descontos|referencia)$/.test(value))) {
      headers = headings;
      return [];
    }
    const texts = cells.map((value, col) => ({ value: String(value ?? '').trim(), col }))
      .filter(({ value }) => value.length >= 3 && /[a-zà-ÿ]/i.test(value));
    const label = texts.find(({ value }) => suggestPayrollField(value)) || texts.find(({ value }) =>
      value.length <= 100 && !excluded.test(normalize(value)));
    if (!label || excluded.test(normalize(label.value))) return [];
    const amounts = cells.map((value, col) => ({ value: parsePayrollAmount(value), col }))
      .filter(({ value, col }) => value && col !== label.col &&
        !/^(codigo|referencia|horas|dias|quantidade|base de calculo)$/.test(headers[col] || ''));
    if (!amounts.length) return [];
    const field = suggestPayrollField(label.value);
    // Quando há referência/horas e valor, o último número costuma ser o montante;
    // a prévia oferece todos os candidatos para correção antes de aplicar.
    return [{ row: index + 1, label: label.value, field, amounts, amountIndex: amounts.length - 1 }];
  });
}

export function comparePayroll(saved, mapped) {
  const cents = value => Math.round(Number(value || 0) * 100);
  const sums = new Map();
  for (const line of mapped) {
    sums.set(line.field, (sums.get(line.field) || 0) + cents(line.amounts[line.amountIndex].value));
  }
  return payrollFields.flatMap(([key, label]) => {
    const before = saved?.[key];
    const previous = before == null || before === '' ? null : cents(before);
    const received = sums.get(key) ?? null;
    if (previous === null && received === null) return [];
    const difference = (received ?? 0) - (previous ?? 0);
    const status = previous === null ? 'Só na folha recebida' : received === null ? 'Só na apuração' : difference ? 'Valor divergente' : 'Igual';
    return [{ key, label, previous, received, difference, status }];
  });
}
