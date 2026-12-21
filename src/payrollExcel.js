import { payrollBalanceLabels, payrollBalances, payrollFields, payrollNature, payrollOutsideTotals, payrollPaymentTotals, payrollTotals } from './payrollModel.js';
import { decodePayrollReference, payrollReferenceUnits } from './payrollReferences.js';
import { reportCurrency as money, reportOverview, reportTable } from './reportWorkbook.js';

const groupLabels = {
  earning: 'Provento', deduction: 'Desconto', reference: 'Base de cálculo',
  outside: 'Fora do contracheque', employer: 'Encargo da empresa',
};

export const accountingPayrollFields = payrollFields.filter(([, , group]) => group !== 'payment' && group !== 'outside');

export const accountingPayrollCatalog = (customFields = []) => [...accountingPayrollFields, ...customFields];

export function payrollWorkbook(month, employees, records, { companyName, accountingOnly = false, accountingFields, customFields = [], includeExternalCodes = false } = {}) {
  const externalIdentity = accountingOnly && includeExternalCodes;
  const identityHeader = externalIdentity ? 'Código externo' : 'ID do colaborador';
  const code = employee => String(employee.accountingCode ?? '');
  const identityValue = employee => externalIdentity ? code(employee) : employee.id;
  const period = month.split('-').reverse().join('/');
  const chosen = accountingOnly && Array.isArray(accountingFields) ? new Set(accountingFields) : null;
  const accountingCatalog = accountingPayrollCatalog(customFields);
  const exportedFields = accountingOnly
    ? accountingCatalog.filter(([key]) => !chosen || chosen.has(key))
    : [...payrollFields, ...customFields];
  if (chosen && !exportedFields.length) throw new Error('no-accounting-fields');
  const partial = accountingOnly && exportedFields.length !== accountingCatalog.length;
  const context = [companyName, `Competência ${period}`, partial && 'Seleção parcial de rubricas'].filter(Boolean).join('  |  ');
  const saved = employees.flatMap(employee => {
    const record = records[`${employee.id}_${month}`];
    if (!record || record.removed) return [];
    const totals = payrollTotals(record.values);
    const outside = payrollOutsideTotals(record.values, totals);
    return [{ employee, record, totals, outside, balances: payrollBalances(record.values, totals, outside) }];
  });
  const total = (group, key) => money(saved.reduce((sum, item) => sum + Math.round(item[group][key] * 100), 0) / 100);

  const referenceRows = saved.flatMap(({ employee, record }) => exportedFields.flatMap(([key, label, group]) => {
    const reference = decodePayrollReference(record.references?.[key]);
    return reference ? [[employee.name, label, payrollNature(key, group), Number(reference.value),
      payrollReferenceUnits[reference.unit], month, identityValue(employee)]] : [];
  }));

  return [
    ...(partial ? [
      reportOverview({ title: 'Seleção parcial de rubricas da folha', context, groups: [
        { label: 'Exportação parcial · sem totais da folha', metrics: [
          [['Colaboradores com apuração', saved.length], ['Rubricas selecionadas', exportedFields.length]],
        ] },
      ] }),
      reportTable({ name: 'Identificação', title: 'Identificação dos colaboradores', context,
        headers: ['Colaborador', identityHeader, 'Competência'],
        widths: [39, 42, 16],
        rows: saved.map(({ employee }) => [employee.name, identityValue(employee), month]),
      }),
    ] : [
    reportOverview({ title: 'Apuração mensal da folha', context, groups: [
      { label: 'Folha apurada', metrics: [
        [['Colaboradores com apuração', saved.length], ['Bruto da folha', total('totals', 'gross')]],
        [['Descontos da folha', total('totals', 'deductions')], [accountingOnly ? 'Líquido da folha' : payrollBalanceLabels.payrollNet, total('totals', 'net')]],
        [['Encargos e provisões', total('totals', 'employer')], ['Custo estimado da folha', total('totals', 'totalCost')]],
      ] },
      ...(!accountingOnly ? [{ label: 'Complementos e fechamento', metrics: [
        [['Complementos fora da folha', total('outside', 'complement')], ['Adiantamentos do complemento', total('outside', 'advance')]],
        [['Descontos do complemento', total('outside', 'deduction')], ['Custo com complementos', total('outside', 'costWithComplement')]],
        [[payrollBalanceLabels.outsideBalance, total('balances', 'outsideBalance')], [payrollBalanceLabels.combined, total('balances', 'combined')]],
      ] }] : []),
    ] }),
    reportTable({ name: 'Resumo', title: 'Resumo por colaborador', context,
      headers: ['Colaborador', 'Bruto (C)', 'Descontos (D)', accountingOnly ? 'Líquido estimado' : payrollBalanceLabels.payrollNet,
        ...(!accountingOnly ? [payrollBalanceLabels.outsideBalance, payrollBalanceLabels.combined] : []), 'Encargos e provisões', 'Custo estimado', ...(includeExternalCodes ? ['Código externo'] : [])],
      widths: [39, 17, 17, 22, ...(!accountingOnly ? [19, 22] : []), 22, 19, ...(includeExternalCodes ? [24] : [])],
      emphasis: accountingOnly ? [3] : [3, 4, 5],
      rows: saved.map(({ employee, totals, balances }) => [
        employee.name, money(totals.gross), money(totals.deductions), money(totals.net),
        ...(!accountingOnly ? [money(balances.outsideBalance), money(balances.combined)] : []), money(totals.employer), money(totals.totalCost), ...(includeExternalCodes ? [code(employee)] : []),
      ]),
    }),
    ]),
    ...(!accountingOnly ? [reportTable({ name: 'Complementos', title: 'Complementos fora do contracheque', context,
      headers: ['Colaborador', 'Complemento (C)', 'Adiantamento (D)', 'Descontos (D)', payrollBalanceLabels.outsideBalance, payrollBalanceLabels.combined, 'Custo com complemento'],
      widths: [39, 17, 18, 17, 22, 19, 24],
      emphasis: [4, 5],
      rows: saved.map(({ employee, outside }) => [
        employee.name, money(outside.complement), money(outside.advance), money(outside.deduction), money(outside.balance),
        money(outside.totalPayable), money(outside.costWithComplement),
      ]),
    }),
    reportTable({ name: 'Rateio', title: 'Demonstrativo do rateio do pagamento', context,
      headers: ['Colaborador', 'Parcela', 'Banco/Pix (C)', 'Em mãos (C)', 'Rateado (C)', 'Valor de referência', 'Diferença a ratear'],
      widths: [39, 29, 19, 18, 18, 22, 22], emphasis: [4, 6],
      rows: saved.flatMap(({ employee, record }) => payrollPaymentTotals(record.values).sections.map(item => [
        employee.name, item.label, item.bank == null ? null : money(item.bank / 100), item.cash == null ? null : money(item.cash / 100),
        money(item.allocated / 100), money(item.due / 100), money(item.difference / 100),
      ])),
    })] : []),
    reportTable({ name: 'Rubricas', title: 'Rubricas lançadas', context,
      headers: ['Colaborador', 'Grupo', 'Rubrica', 'Valor', 'Competência', identityHeader, 'Natureza (C/D)'],
      widths: [39, 24, 44, 19, 16, 42, 18],
      rows: saved.flatMap(({ employee, record }) =>
        exportedFields.filter(([key, , group]) => group !== 'payment' && record.values?.[key] != null && record.values[key] !== '').map(([key, label, group]) => [
          employee.name, groupLabels[group], label, money(record.values[key]), month, identityValue(employee), payrollNature(key, group),
        ])),
    }),
    ...(!accountingOnly ? [reportTable({ name: 'Conferência', title: 'Revisões e observações', context,
      headers: ['Colaborador', 'Revisão', 'Observações', 'Competência', identityHeader],
      widths: [39, 12, 56, 16, 42], wrap: [2],
      rows: saved.map(({ employee, record }) => [employee.name, record.revision, record.note || '', month, identityValue(employee)]),
    })] : []),
    ...(referenceRows.length ? [reportTable({ name: 'Referências', title: 'Referências das rubricas do contracheque', context,
      headers: ['Colaborador', 'Rubrica', 'Natureza (C/D)', 'Referência', 'Unidade', 'Competência', identityHeader],
      widths: [39, 44, 18, 16, 15, 16, 42], rows: referenceRows,
    })] : []),
    reportTable({ name: 'Dados para importação', title: 'Rubricas por colaborador para importação em lote', context,
      headers: ['Colaborador', identityHeader, 'Competência', ...exportedFields.map(([, label]) => label)],
      widths: [39, 42, 16, ...exportedFields.map(() => 24)],
      rows: saved.map(({ employee, record }) => [employee.name, identityValue(employee), month,
        ...exportedFields.map(([key]) => money(record.values?.[key]))]),
    }),
  ];
}

export function payrollImportTemplate() {
  return [reportTable({ name: 'Rubricas', title: 'Modelo de importação de rubricas',
    headers: ['Rubrica', 'Valor', 'Natureza (C/D)'], widths: [59, 20, 18],
    rows: payrollFields.map(([key, label, group]) => [label, null, payrollNature(key, group)]),
  })];
}
