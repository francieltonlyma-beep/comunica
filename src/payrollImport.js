import { payrollFields, payrollTotals } from './payrollModel.js';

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
  inss: ['inss', 'desconto inss', 'inss empregado', 'inss folha', 'inss sobre salario'],
  irrf: ['irrf', 'imposto renda retido', 'irrf folha', 'irrf sobre salario'],
  fgts: ['deposito fgts', 'fgts do mes', 'fgts mes', 'valor do fgts', 'valor fgts', 'fgts a recolher'],
  employerInss: ['inss patronal', 'inss empresa'],
  thirteenth: ['provisao decimo terceiro', 'provisao 13'],
  vacation: ['provisao ferias'],
  overtime50: ['hora extra 50', 'horas extras 50', 'he 50', 'he 50 por cento'],
  overtime100: ['hora extra 100', 'horas extras 100', 'he 100', 'he 100 por cento'],
  overtimeOther: ['horas extras', 'hora extra'],
  weeklyRest: ['dsr', 'dsr sobre horas extras', 'repouso semanal remunerado'],
  vacationPay: ['ferias', 'ferias gozadas', 'remuneracao de ferias'],
  vacationThird: ['1 3 de ferias', '1 3 ferias', 'terco de ferias'],
  thirteenthPay: ['13 salario', 'decimo terceiro salario', 'decimo terceiro'],
  foodDeduction: ['desconto vale alimentacao', 'desconto vale refeicao', 'vale alimentacao', 'vale refeicao'],
  outsideBase: ['salario base por fora'],
  outsidePay: ['complemento de salario que nao consta no contracheque', 'complemento salarial por fora'],
  outsideAdvance: ['adto fora', 'adiantamento por fora'],
  advanceBank: ['itau adiantamento', 'itau adiantamento folha', 'pix adiantamento folha'],
  advanceCash: ['em maos adiantamento folha', 'em maos adiantamento folha2'],
  advanceOutsideBank: ['itau adiantamento fora', 'pix adiantamento fora'],
  advanceOutsideCash: ['em maos adiantamento fora', 'em maos adiantamento fora2', 'em maos adiantamento fora 2'],
  paymentBank: ['itau folha', 'itau folha2', 'itau folha 2', 'pix folha', 'banco folha'],
  paymentCash: ['em maos folha', 'em maos folha2', 'em maos folha 2'],
  paymentOutsideBank: ['itau fora', 'itau fora2', 'pix fora da folha', 'banco fora da folha'],
  paymentOutsideCash: ['em maos fora', 'em maos fora2', 'em maos fora 2'],
  inssBase: ['base inss', 'base calc inss', 'base de calculo inss', 'salario de contribuicao', 'salario contribuicao'],
  fgtsBase: ['base fgts', 'base calc fgts', 'base de calculo fgts'],
  irrfBase: ['base irrf', 'base calc irrf', 'base de calculo irrf'],
};

export const payrollTotalFields = [
  ['gross', 'Total de proventos', ['bruto', 'salario bruto', 'total bruto', 'total proventos', 'total vencimentos', 'total de vencimentos']],
  ['deductions', 'Total de descontos', ['total descontos']],
  ['net', 'Líquido informado', ['liquido', 'liquido a receber', 'valor liquido', 'salario liquido']],
  ['employer', 'Total de encargos', ['total encargos', 'encargos e provisoes']],
  ['totalCost', 'Custo total', ['custo total da empresa', 'custo estimado']],
];

const labels = new Map([...payrollFields, ...payrollTotalFields].flatMap(([key, label, totalAliases]) =>
  [label, ...(aliases[key] ?? (Array.isArray(totalAliases) ? totalAliases : []))].map(alias => [normalize(alias), key])));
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
    if (!label || (!suggestPayrollField(label.value) && excluded.test(normalize(label.value)))) return [];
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

export function comparePayroll(saved, mapped, includeEmpty = false, includePayment = false, customFields = []) {
  const cents = value => Math.round(Number(value || 0) * 100);
  const sums = new Map();
  for (const line of mapped) {
    sums.set(line.field, (sums.get(line.field) || 0) + cents(line.amounts[line.amountIndex].value));
  }
  return [...payrollFields, ...customFields].flatMap(([key, label, group]) => {
    if (!includePayment && group === 'payment') return [];
    const before = saved?.[key];
    const previous = before == null || before === '' ? null : cents(before);
    const received = sums.get(key) ?? null;
    if (previous === null && received === null) {
      return includeEmpty ? [{ key, label, previous, received, difference: null, status: 'Em branco nos dois' }] : [];
    }
    const difference = (received ?? 0) - (previous ?? 0);
    const status = previous === null ? 'Só na folha recebida' : received === null ? 'Só na apuração' : difference ? 'Valor divergente' : 'Igual';
    return [{ key, label, previous, received, difference, status }];
  });
}

export function comparePayrollTotals(saved, mapped, offsets = {}) {
  const totals = saved && payrollTotals(saved);
  return payrollTotalFields.flatMap(([key, label]) => {
    const line = mapped.findLast(item => item.field === key);
    if (!line) return [];
    const received = Math.round(Number(line.amounts[line.amountIndex].value) * 100) - Math.round((offsets[key] ?? 0) * 100);
    const previous = totals == null ? null : Math.round(totals[key] * 100);
    return [{ key, label, previous, received, difference: received - (previous ?? 0),
      status: previous == null ? 'Só na folha recebida' : previous === received ? 'Igual' : 'Valor divergente' }];
  });
}

export function comparisonValues(values, excluded) {
  if (!values || !excluded?.size) return values;
  return Object.fromEntries(Object.entries(values).filter(([key]) => !excluded.has(key)));
}

// Keep discrepancies in the supplied totals. Deduct only explicitly mapped, excluded amounts.
export function excludedTotals(values, excluded) {
  return payrollTotals(Object.fromEntries(Object.entries(values).filter(([key]) => excluded.has(key))));
}
