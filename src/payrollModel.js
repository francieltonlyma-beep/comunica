export const payrollFields = [
  ['base', 'Salário-base', 'earning'], ['functionBonus', 'Gratificação de função', 'earning'],
  ['cashBonus', 'Quebra de caixa', 'earning'], ['hazard', 'Insalubridade', 'earning'],
  ['night', 'Adicional noturno', 'earning'], ['sunday', 'Domingos', 'earning'],
  ['workedDayOff', 'Folga trabalhada', 'earning'], ['holiday', 'Feriado', 'earning'],
  ['attendance', 'Assiduidade', 'earning'], ['commission', 'Comissão', 'earning'],
  ['salesBonus', 'Meta de vendas', 'earning'], ['award', 'Premiação e bonificação', 'earning'],
  ['supplement', 'Complemento informado', 'earning'], ['unregisteredDays', 'Dias trabalhados sem registro', 'earning'],
  ['otherEarning', 'Outros proventos', 'earning'],
  ['absence', 'Faltas', 'deduction'], ['cashDifference', 'Quebra de caixa descontada', 'deduction'],
  ['transport', 'Vale-transporte', 'deduction'], ['union', 'Sindicato', 'deduction'],
  ['health', 'Plano de saúde', 'deduction'], ['alimony', 'Pensão', 'deduction'],
  ['purchases', 'Vale compras', 'deduction'], ['pharmacy', 'Farmácia', 'deduction'],
  ['credit', 'Crediário', 'deduction'], ['advance', 'Adiantamento', 'deduction'],
  ['advanceOutside', 'Adiantamento complementar', 'deduction'],
  ['inss', 'INSS retido', 'deduction'], ['irrf', 'IRRF retido', 'deduction'],
  ['otherDeduction', 'Outros descontos', 'deduction'],
  ['fgts', 'FGTS', 'employer'], ['employerInss', 'INSS patronal', 'employer'],
  ['thirteenth', 'Provisão 13º e encargos', 'employer'], ['vacation', 'Provisão férias e 1/3', 'employer'],
  ['otherEmployer', 'Outros encargos', 'employer'],
];

export const emptyPayroll = Object.fromEntries(payrollFields.map(([key]) => [key, '']));

export function payrollTotals(values) {
  const cents = value => Math.round(Number(value || 0) * 100);
  const sum = kind => payrollFields.filter(([, , group]) => group === kind).reduce((total, [key]) => total + cents(values[key]), 0);
  const gross = sum('earning'), deductions = sum('deduction'), employer = sum('employer');
  return { gross: gross / 100, deductions: deductions / 100, net: (gross - deductions) / 100,
    employer: employer / 100, totalCost: (gross + employer) / 100,
    taxes: ['inss', 'irrf', 'fgts', 'employerInss'].reduce((n, key) => n + cents(values[key]), 0) / 100 };
}

export function validPayroll(values) {
  return payrollFields.every(([key]) => values[key] === '' ||
    (typeof values[key] === 'string' && /^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(values[key]) && Number(values[key]) <= 10000000));
}
