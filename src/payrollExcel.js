import { payrollFields, payrollOutsideTotals, payrollTotals } from './payrollModel.js';

const currency = value => ({ value: Number(value || 0), format: '"R$" #,##0.00' });

function sheet(name, columns, rows) {
  return {
    sheet: name,
    stickyRowsCount: 1,
    columns: columns.map((_, index) => ({ width: index === 0 ? 32 : index === 1 ? 24 : 20 })),
    data: [columns.map(value => ({ value, fontWeight: 'bold', backgroundColor: '#1E3A5F', color: '#FFFFFF' })),
      ...rows.map(row => row.map(value => value == null || value === '' ? null : typeof value === 'object' ? value : { value }))],
  };
}

export function payrollWorkbook(month, employees, records) {
  const saved = employees.map(employee => ({ employee, record: records[`${employee.id}_${month}`] })).filter(({ record }) => record);
  return [
    sheet('Resumo', ['Colaborador', 'ID do colaborador', 'Competência', 'Bruto', 'Descontos', 'Líquido estimado', 'Encargos e provisões', 'Custo estimado', 'Revisão', 'Observações', 'Complemento fora do contracheque', 'Adiantamento do complemento',
      'Descontos sobre o complemento', 'Saldo do complemento', 'Total a pagar', 'Custo com complemento'],
      saved.map(({ employee, record }) => {
        const totals = payrollTotals(record.values);
        const outside = payrollOutsideTotals(record.values, totals);
        return [employee.name, employee.id, month, currency(totals.gross), currency(totals.deductions), currency(totals.net),
          currency(totals.employer), currency(totals.totalCost), record.revision, record.note || '', currency(outside.complement), currency(outside.advance), currency(outside.deduction),
          currency(outside.balance), currency(outside.totalPayable), currency(outside.costWithComplement)];
      })),
    sheet('Rubricas', ['Colaborador', 'ID do colaborador', 'Competência', 'Grupo', 'Rubrica', 'Valor'],
      saved.flatMap(({ employee, record }) => payrollFields.filter(([key]) => record.values?.[key] != null && record.values[key] !== '').map(([key, label, group]) => [
        employee.name, employee.id, month, group === 'earning' ? 'Provento' : group === 'deduction' ? 'Desconto' : group === 'reference' ? 'Base de cálculo' : group === 'outside' ? 'Fora do contracheque' : 'Encargo da empresa',
        label, currency(record.values[key]),
      ]))),
  ];
}

export function payrollImportTemplate() {
  return [sheet('Rubricas', ['Rubrica', 'Valor'], payrollFields.map(([, label]) => [label, null]))];
}
