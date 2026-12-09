// Portaria Interministerial MPS/MF nº 13/2026 e tabela de retenção mensal da Receita Federal de 2026.
const socialSecurity = [[162100, 75], [290284, 90], [435427, 120], [847555, 140]];
const incomeTax = [[242880, 0, 0], [282665, 0.075, 18216], [375105, 0.15, 39416],
  [466468, 0.225, 67549], [Infinity, 0.275, 90873]];

export const hasMonthlyPayrollTaxTable = month => /^2026-(0[1-9]|1[0-2])$/.test(month);
const cents = value => Math.round(Number(value) * 100);
const money = value => (value / 100).toFixed(2);
const positive = value => Math.max(0, value);

export function monthlyInss(base) {
  let lower = 0;
  let total = 0;
  for (const [upper, rate] of socialSecurity) {
    total += Math.trunc(positive(Math.min(base, upper) - lower) * rate / 1000);
    lower = upper;
  }
  return total;
}

export function monthlyIrrf(taxable, base) {
  const [, rate, deduction] = incomeTax.find(([upper]) => base <= upper);
  const tax = positive(Math.round(base * rate - deduction));
  const reduction = taxable <= 500000 ? 31289
    : taxable <= 735000 ? positive(Math.round(97862 - taxable * 0.133145)) : 0;
  return positive(tax - reduction);
}

export function estimateMonthlyPayrollTaxes(input) {
  const inssBase = cents(input.inssBase);
  const fgtsBase = cents(input.fgtsBase);
  const taxable = cents(input.taxable);
  const inss = monthlyInss(inssBase);
  const inssDeduction = input.inssDeduction === '' ? inss : cents(input.inssDeduction);
  const legal = inssDeduction + Number(input.dependents) * 18959 + cents(input.otherDeductions);
  const irrfBase = input.irrfBase === '' ? positive(taxable - Math.max(60720, legal)) : cents(input.irrfBase);
  const fgts = Math.trunc(fgtsBase * Number(input.fgtsRate) / 100);
  const employerInss = input.employerRate === '' ? null : Math.round(inssBase * Number(input.employerRate) / 100);
  const otherEmployer = input.otherEmployerRate === '' ? null : Math.round(inssBase * Number(input.otherEmployerRate) / 100);
  return { inssBase, fgtsBase, irrfBase, inss, irrf: monthlyIrrf(taxable, irrfBase), fgts, employerInss, otherEmployer };
}

export function taxEstimateRubrics(estimate) {
  return Object.fromEntries(Object.entries(estimate).filter(([, value]) => value != null)
    .map(([key, value]) => [key, money(value)]));
}

export function estimateComplementTaxDifference(input, complement) {
  const before = estimateMonthlyPayrollTaxes(input);
  const extra = cents(complement);
  const add = base => money(cents(base) + extra);
  const incrementalInss = monthlyInss(before.inssBase + extra) - before.inss;
  const inferredDeduction = cents(input.taxable) - before.irrfBase;
  const projectedInput = {
    ...input, inssBase: add(input.inssBase), fgtsBase: add(input.fgtsBase), taxable: add(input.taxable),
    irrfBase: '', inssDeduction: input.inssDeduction === '' ? '' : money(cents(input.inssDeduction) + incrementalInss),
  };
  const projected = estimateMonthlyPayrollTaxes(projectedInput);
  // Quando a base veio do contracheque, preserve as deduções inferidas no cenário.
  const heldDeduction = inferredDeduction + (inferredDeduction > 60720 ? incrementalInss : 0);
  const increased = input.irrfBase === '' ? projected
    : { ...projected, irrf: monthlyIrrf(cents(projectedInput.taxable),
      Math.min(projected.irrfBase, positive(cents(projectedInput.taxable) - heldDeduction))) };
  return Object.fromEntries(['inss', 'irrf', 'fgts', 'employerInss', 'otherEmployer']
    .map(key => [key, before[key] == null ? null : increased[key] - before[key]]));
}
