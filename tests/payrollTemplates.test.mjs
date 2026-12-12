import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBatch, planPayrollImport, payrollBatchColumns } from '../src/payrollBatch.js';
import { buildPdfBatchSheet, pdfFieldMatches, readPdfTextRows } from '../src/payrollPdfRows.js';
import { findPayrollTemplateSheet, mapPayrollTemplate, readPayrollTemplate } from '../src/payrollTemplates.js';

const mappings = [[0, 'registro interno', 'code'], [1, 'mes trabalhado', 'period'], [2, 'ordenado', 'base']];
const model = (kind, extra) => readPayrollTemplate({
  name: 'Layout da equipe', columns: JSON.stringify({ version: 2, kind, sheet: 'Fechamento', header: 1, mappings, ...extra }),
});
const allowed = new Set(payrollBatchColumns().map(([key]) => key));

test('reutiliza o modelo da empresa após mudança na ordem das colunas, da aba e do cabeçalho', () => {
  const book = [
    { sheet: 'Capa', data: [['Fechamento de dezembro']] },
    { sheet: 'Dados', data: [['Empresa fictícia'], [], ['Ordenado', 'Mês trabalhado', 'Registro Interno'],
      [2750, '12/2026', '0007'], [2900, '11/2026', '0007']] },
  ];
  const matched = findPayrollTemplateSheet(book, model('company-xlsx'), key => allowed.has(key));
  assert.deepEqual(matched, { sheet: 1, header: 2, mapping: ['base', 'period', 'code'], missing: 0 });
  const [a, b] = buildBatch(book[1].data.slice(3), matched.mapping, [{ id: 'a', matricula: '7' }],
    { 'a_2026-12': { values: { base: '2700.00' } } }, '2026-12', {}, book[1].data[2], true);
  assert.equal(a.duplicateEmployee, false);
  assert.equal(a.values.base, '2750.00');
  assert.equal(a.differences[0].difference, 5000);
  assert.equal(planPayrollImport(a, null).blocked, '');
  assert.equal(planPayrollImport(b, null).blocked, 'Competência da linha diferente ou ausente');
  assert.equal(b.saved, false);
});

test('sinaliza coluna removida ou ambígua e aceita modelos legados já gravados', () => {
  const previous = readPayrollTemplate({ columns: JSON.stringify(mappings) });
  assert.deepEqual(previous.mappings, mappings);
  assert.equal(previous.kind, undefined);
  assert.equal(readPayrollTemplate({ columns: 'null' }), null);
  const rules = model('accounting-xlsx', { mappings: [...mappings, [3, 'desconto inss', 'inss']] });
  const row = ['Registro Interno', 'Mês trabalhado', 'Ordenado', 'Ordenado'];
  assert.deepEqual(mapPayrollTemplate(rules.mappings, row, key => allowed.has(key)),
    { mapping: ['code', 'period', '', ''], missing: 2 });
  assert.equal(findPayrollTemplateSheet([{ sheet: 'Fechamento', data: [[], row] }], rules, key => allowed.has(key)), null);
  const partial = findPayrollTemplateSheet([{ sheet: 'Fechamento', data: [[], row.slice(0, 3)] }], rules, key => allowed.has(key));
  assert.deepEqual(partial, { sheet: 0, header: 1, mapping: ['code', 'period', 'base'], missing: 1 });
  assert.equal(findPayrollTemplateSheet([{ sheet: 'Fechamento', data: [[], ['Registro Interno', 'Ordenado']] }],
    rules, key => allowed.has(key)), null);
});

test('relê um PDF usando os títulos da contabilidade e mantém a natureza dos valores no mapeamento', () => {
  const rows = readPdfTextRows([
    [780, [[25, 'Beneficiário: Ana Silva']]],
    [765, [[20, 'Evento Nº'], [100, 'Verba'], [245, 'Quantidade'], [345, 'A Receber'], [455, 'Retenções']]],
    [750, [[20, '102'], [55, 'Mensalidade'], [252, '30,00'], [352, '2.750,00']]],
    [735, [[20, '103'], [55, 'Taxa interna'], [252, '2%'], [457, '55,00']]],
  ].flatMap(([y, cells]) => cells.map(([x, str]) => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 5 }))));
  const pdf = model('accounting-pdf', { pdfHeadings: { code: 'Evento Nº', label: 'Verba', reference: 'Quantidade',
    earning: 'A Receber', deduction: 'Retenções', employee: 'Beneficiário' },
    mappings: [[0, 'nome do colaborador', 'name'], [1, 'mensalidade c', 'base'], [2, 'taxa interna d', 'otherDeduction']] });
  const employees = [{ id: 'a', name: 'Ana Silva' }];
  const pages = [{ title: 'Página 1', rows }];
  const parsed = buildPdfBatchSheet(pages, employees, pdf.pdfHeadings);
  assert.deepEqual(parsed.lines[0].map(line => line.reference), ['30,00', '2%']);
  const [headings, ...data] = parsed.data;
  const { mapping, missing } = mapPayrollTemplate(pdf.mappings, headings,
    (key, index) => allowed.has(key) && pdfFieldMatches(parsed.columns[index]?.group, key));
  assert.equal(missing, 0);
  const [entry] = buildBatch(data, mapping, employees, {}, '2026-12', {}, headings, false, [], parsed.lines);
  assert.equal(entry.employee.id, 'a');
  assert.deepEqual(entry.values, { base: '2750.00', otherDeduction: '55.00' });
  assert.equal(buildPdfBatchSheet(pages, employees, { ...pdf.pdfHeadings, deduction: 'Outro título' }).data.length, 1);
});
