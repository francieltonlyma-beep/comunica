import { payrollFields, payrollOutsideTotals, payrollTotals } from './payrollModel.js';
import { reportCurrency as money, reportOverview, reportTable } from './reportWorkbook.js';

const groupLabels = {
  earning: 'Provento', deduction: 'Desconto', reference: 'Base de cálculo',
  outside: 'Fora do contracheque', employer: 'Encargo da empresa',
};

export function payrollWorkbook(month, employees, records, { companyName } = {}) {
  const period = month.split('-').reverse().join('/');
  const context = [companyName, `Competência ${period}`].filter(Boolean).join('  |  ');
  const saved = employees.flatMap(employee => {
    const record = records[`${employee.id}_${month}`];
    if (!record) return [];
    const totals = payrollTotals(record.values);
    return [{ employee, record, totals, outside: payrollOutsideTotals(record.values, totals) }];
  });
  const total = (group, key) => money(saved.reduce((sum, item) => sum + Math.round(item[group][key] * 100), 0) / 100);

  return [
    reportOverview({ title: 'Apuração mensal da folha', context, groups: [
      { label: 'Folha apurada', metrics: [
        [['Colaboradores com apuração', saved.length], ['Bruto da folha', total('totals', 'gross')]],
        [['Descontos da folha', total('totals', 'deductions')], ['Líquido da folha', total('totals', 'net')]],
        [['Encargos e provisões', total('totals', 'employer')], ['Custo estimado da folha', total('totals', 'totalCost')]],
      ] },
      { label: 'Complementos e fechamento', metrics: [
        [['Complementos fora da folha', total('outside', 'complement')], ['Adiantamentos do complemento', total('outside', 'advance')]],
        [['Descontos do complemento', total('outside', 'deduction')], ['Saldo do complemento', total('outside', 'balance')]],
        [['Total a pagar', total('outside', 'totalPayable')], ['Custo com complementos', total('outside', 'costWithComplement')]],
      ] },
    ] }),
    reportTable({ name: 'Resumo', title: 'Resumo por colaborador', context,
      headers: ['Colaborador', 'Bruto', 'Descontos', 'Líquido estimado', 'Total a pagar', 'Encargos e provisões', 'Custo estimado'],
      widths: [39, 17, 17, 19, 19, 22, 19],
      emphasis: [3, 4],
      rows: saved.map(({ employee, totals, outside }) => [
        employee.name, money(totals.gross), money(totals.deductions), money(totals.net), money(outside.totalPayable),
        money(totals.employer), money(totals.totalCost),
      ]),
    }),
    reportTable({ name: 'Complementos', title: 'Complementos fora do contracheque', context,
      headers: ['Colaborador', 'Complemento', 'Adiantamento', 'Descontos', 'Saldo do complemento', 'Total a pagar', 'Custo com complemento'],
      widths: [39, 17, 18, 17, 22, 19, 24],
      emphasis: [4, 5],
      rows: saved.map(({ employee, outside }) => [
        employee.name, money(outside.complement), money(outside.advance), money(outside.deduction), money(outside.balance),
        money(outside.totalPayable), money(outside.costWithComplement),
      ]),
    }),
    reportTable({ name: 'Rubricas', title: 'Rubricas lançadas', context,
      headers: ['Colaborador', 'Grupo', 'Rubrica', 'Valor', 'Competência', 'ID do colaborador'],
      widths: [39, 24, 44, 19, 16, 42],
      rows: saved.flatMap(({ employee, record }) =>
        payrollFields.filter(([key]) => record.values?.[key] != null && record.values[key] !== '').map(([key, label, group]) => [
          employee.name, groupLabels[group], label, money(record.values[key]), month, employee.id,
        ])),
    }),
    reportTable({ name: 'Conferência', title: 'Revisões e observações', context,
      headers: ['Colaborador', 'Revisão', 'Observações', 'Competência', 'ID do colaborador'],
      widths: [39, 12, 56, 16, 42], wrap: [2],
      rows: saved.map(({ employee, record }) => [employee.name, record.revision, record.note || '', month, employee.id]),
    }),
    reportTable({ name: 'Dados para importação', title: 'Rubricas por colaborador para importação em lote', context,
      headers: ['Colaborador', 'ID do colaborador', 'Competência', ...payrollFields.map(([, label]) => label)],
      widths: [39, 42, 16, ...payrollFields.map(() => 24)],
      rows: saved.map(({ employee, record }) => [employee.name, employee.id, month,
        ...payrollFields.map(([key]) => money(record.values?.[key]))]),
    }),
  ];
}

export function payrollImportTemplate() {
  return [reportTable({ name: 'Rubricas', title: 'Modelo de importação de rubricas',
    headers: ['Rubrica', 'Valor'], widths: [52, 31], rows: payrollFields.map(([, label]) => [label, null]),
  })];
}
