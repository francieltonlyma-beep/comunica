const originalPayrollFields = [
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

const additionalPayrollFields = [
  ['overtime50', 'Horas extras 50%', 'earning'], ['overtime100', 'Horas extras 100%', 'earning'],
  ['overtimeOther', 'Outras horas extras', 'earning'], ['weeklyRest', 'Descanso semanal remunerado', 'earning'],
  ['vacationPay', 'Férias pagas', 'earning'], ['vacationThird', 'Terço constitucional de férias', 'earning'],
  ['thirteenthPay', '13º salário pago', 'earning'], ['foodDeduction', 'Vale-alimentação / refeição', 'deduction'],
  ['inssBase', 'Base de cálculo do INSS', 'reference'], ['fgtsBase', 'Base de cálculo do FGTS', 'reference'],
  ['irrfBase', 'Base de cálculo do IRRF', 'reference'],
  ['outsideBase', 'Salário-base fora do contracheque (referência)', 'outside'],
  ['outsidePay', 'Complemento fora do contracheque', 'outside'],
  ['outsideAdvance', 'Adiantamento do complemento', 'outside'],
  ['outsideDeduction', 'Descontos sobre o complemento', 'outside'],
  ['advanceBank', 'Adiantamento em banco/Pix (folha)', 'payment'],
  ['advanceCash', 'Adiantamento em mãos (folha)', 'payment'],
  ['advanceOutsideBank', 'Adiantamento em banco/Pix (fora da folha)', 'payment'],
  ['advanceOutsideCash', 'Adiantamento em mãos (fora da folha)', 'payment'],
  ['paymentBank', 'Pagamento em banco/Pix (folha)', 'payment'],
  ['paymentCash', 'Pagamento em mãos (folha)', 'payment'],
  ['paymentOutsideBank', 'Pagamento em banco/Pix (fora da folha)', 'payment'],
  ['paymentOutsideCash', 'Pagamento em mãos (fora da folha)', 'payment'],
];

export const payrollFields = [...originalPayrollFields, ...additionalPayrollFields];

const customKeyPattern = /^custom_(earning|deduction|employer)_[0-9a-f]{32}$/;
export const customPayrollGroup = key => customKeyPattern.exec(key)?.[1] || '';

export const payrollPaymentFields = additionalPayrollFields.filter(([, , group]) => group === 'payment');

export function payrollNature(key, group) {
  if (group === 'earning' || group === 'payment' || key === 'outsidePay') return 'C';
  if (group === 'deduction' || key === 'outsideAdvance' || key === 'outsideDeduction') return 'D';
  return '';
}

export function payrollDisplayLabel(key, label, group) {
  const nature = payrollNature(key, group);
  const natureLabel = nature === 'C' ? 'Crédito (C)' : nature === 'D' ? 'Débito (D)' : '';
  const name = group === 'payment' ? `Rateio · ${label}` : label;
  return natureLabel ? `${name} · ${natureLabel}` : name;
}

export const emptyPayroll = Object.fromEntries(payrollFields.map(([key]) => [key, '']));

export function payrollTotals(values) {
  const cents = value => Math.round(Number(value || 0) * 100);
  const sum = kind => payrollFields.filter(([, , group]) => group === kind).reduce((total, [key]) => total + cents(values[key]), 0);
  const custom = { earning: 0, deduction: 0, employer: 0 };
  for (const [key, value] of Object.entries(values)) {
    const group = customPayrollGroup(key);
    if (group) custom[group] += cents(value);
  }
  const gross = sum('earning') + custom.earning, deductions = sum('deduction') + custom.deduction,
    employer = sum('employer') + custom.employer;
  return { gross: gross / 100, deductions: deductions / 100, net: (gross - deductions) / 100,
    employer: employer / 100, totalCost: (gross + employer) / 100,
    taxes: ['inss', 'irrf', 'fgts', 'employerInss'].reduce((n, key) => n + cents(values[key]), 0) / 100 };
}

export function payrollOutsideTotals(values, official = payrollTotals(values)) {
  const cents = value => Math.round(Number(value || 0) * 100);
  const complement = cents(values.outsidePay);
  const advance = cents(values.outsideAdvance);
  const deduction = cents(values.outsideDeduction);
  const balance = complement - advance - deduction;
  return {
    complement: complement / 100, advance: advance / 100, deduction: deduction / 100,
    balance: balance / 100, totalPayable: (cents(official.net) + balance) / 100,
    costWithComplement: (cents(official.totalCost) + complement) / 100,
  };
}

export const payrollBalanceLabels = {
  payrollNet: 'Saldo líquido da folha',
  outsideBalance: 'Saldo por fora',
  combined: 'Saldo total a pagar',
};

export function payrollBalances(values, official = payrollTotals(values), outside = payrollOutsideTotals(values, official)) {
  return { payrollNet: official.net, outsideBalance: outside.balance, combined: outside.totalPayable };
}

export function payrollPaymentTotals(values) {
  const official = payrollTotals(values);
  const outside = payrollOutsideTotals(values, official);
  const balances = payrollBalances(values, official, outside);
  const amount = value => {
    const cents = payrollCents(value);
    return Number.isFinite(cents) ? cents : null;
  };
  const sections = [
    ['advanceInside', 'Adiantamento da folha', values.advance, ['advanceBank', 'advanceCash']],
    ['advanceOutside', 'Adiantamento fora da folha', values.outsideAdvance, ['advanceOutsideBank', 'advanceOutsideCash']],
    ['paymentInside', payrollBalanceLabels.payrollNet, balances.payrollNet, ['paymentBank', 'paymentCash']],
    ['paymentOutside', payrollBalanceLabels.outsideBalance, balances.outsideBalance, ['paymentOutsideBank', 'paymentOutsideCash']],
  ].map(([key, label, due, [bankKey, cashKey]]) => {
    const bank = amount(values[bankKey]);
    const cash = amount(values[cashKey]);
    const dueCents = amount(due == null || due === '' ? 0 : due);
    const allocated = (bank ?? 0) + (cash ?? 0);
    return { key, label, bank, cash, allocated, due: dueCents, difference: dueCents == null ? null : dueCents - allocated };
  });
  const total = sections.reduce((sum, item) => sum + item.allocated, 0);
  return { sections, total, balances };
}

export function validPayroll(values) {
  const customKeys = Object.keys(values).filter(customPayrollGroup);
  return customKeys.length <= 50 && [...payrollFields.map(([key]) => key), ...customKeys].every(key => values[key] === '' ||
    (typeof values[key] === 'string' && /^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(values[key]) && Number(values[key]) <= 10000000));
}

const payrollCents = value => value == null || value === '' ? null : Math.round(Number(value) * 100);

export function payrollRevisionChanges(previous, current, customFields = []) {
  const named = new Map(customFields.map(([key, label]) => [key, label]));
  const keys = new Set([...Object.keys(previous ?? {}), ...Object.keys(current ?? {})].filter(customPayrollGroup));
  return [...payrollFields, ...Array.from(keys, key => [key, named.get(key) ?? 'Rubrica personalizada'])].flatMap(([key, label]) => {
    const before = payrollCents(previous?.[key]);
    const after = payrollCents(current?.[key]);
    return before === after ? [] : [{ key, label, before, after }];
  });
}

export function payrollValuesForSave(previous, values) {
  const changes = new Set(payrollRevisionChanges(previous, values).map(change => change.key));
  const saved = Object.fromEntries(originalPayrollFields.map(([key]) =>
    [key, changes.has(key) ? values[key] : previous?.[key] ?? values[key]]));
  for (const [key] of additionalPayrollFields) {
    if (changes.has(key)) saved[key] = values[key];
    else if (previous?.[key] != null) saved[key] = previous[key];
  }
  for (const key of new Set([...Object.keys(previous ?? {}), ...Object.keys(values)].filter(customPayrollGroup))) {
    const value = Object.hasOwn(values, key) ? values[key] : previous[key];
    if (value !== '' && value != null) saved[key] = value;
  }
  return saved;
}
