import test from 'node:test';
import assert from 'node:assert/strict';
import readExcel from 'read-excel-file/node';
import writeExcel from 'write-excel-file/node';
import { payrollWorkbook } from '../src/payrollExcel.js';
import { reportExcelOptions } from '../src/reportWorkbook.js';
import { buildBatch, findBatchHeader, suggestBatchColumns } from '../src/payrollBatch.js';
import { emptyPayroll } from '../src/payrollModel.js';

const employees = [{ id: 'one', name: 'Ana' }, { id: 'two', name: 'Bia' }];
const records = {
  'one_2026-10': { values: { ...emptyPayroll, base: '2000.10', pharmacy: '20.05', fgts: '160.01', outsidePay: '150', outsideAdvance: '50', paymentBank: '1900', paymentOutsideCash: '80' },
    revision: 2, note: 'Conferido' },
  'two_2026-11': { values: { ...emptyPayroll, base: '3000' }, revision: 1 },
};

test('exporta Excel identificado com a marca, os totais, os complementos e a trilha da apuração', async () => {
  const workbook = payrollWorkbook('2026-10', employees, records, { companyName: 'Empresa Exemplo' });
  const reopened = await readExcel(await writeExcel(workbook, reportExcelOptions).toBuffer());
  assert.deepEqual(reopened.map(item => item.sheet), ['Visão geral', 'Resumo', 'Complementos', 'Rateio', 'Rubricas', 'Conferência', 'Dados para importação']);
  const [overview, summary, complements, allocation, details, audit] = reopened.map(item => item.data);
  for (const { data } of reopened) {
    assert.equal(data[0][0], 'Comunica');
    assert.equal(data[2][0], 'Empresa Exemplo  |  Competência 10/2026');
    assert.equal(data[3][0], 'https://comunica-info.web.app');
  }
  assert.deepEqual(overview[6].slice(0, 2), ['Colaboradores com apuração', 1]);
  assert.equal(summary.length, 7);
  assert.deepEqual(summary[5].slice(3, 6), ['Saldo líquido da folha', 'Saldo por fora', 'Saldo total a pagar']);
  assert.deepEqual(summary[6], ['Ana', 2000.10, 20.05, 1980.05, 100, 2080.05, 160.01, 2160.11]);
  assert.deepEqual(complements[6], ['Ana', 150, 50, 0, 100, 2080.05, 2310.11]);
  assert.deepEqual(details.slice(6).map(row => row[2]), ['Salário-base', 'Farmácia', 'FGTS', 'Complemento fora do contracheque', 'Adiantamento do complemento']);
  assert.deepEqual(allocation[8], ['Ana', 'Saldo líquido da folha', 1900, null, 1900, 1980.05, 80.05]);
  assert.deepEqual(allocation[9], ['Ana', 'Saldo por fora', null, 80, 80, 100, 20]);
  assert.deepEqual(details.slice(6).map(row => row[6]), ['C', 'D', null, 'C', 'D']);
  assert.deepEqual(audit[6], ['Ana', 2, 'Conferido', '2026-10', 'one']);
  assert.equal(workbook[1].data[5][0].textColor, '#FFFFFF');
  assert.equal(workbook[1].reportFilter, 'A6:H7');
});

test('a aba técnica permite reimportar em lote as rubricas originais', async () => {
  const workbook = payrollWorkbook('2026-10', employees, records);
  const source = workbook.at(-1).data.map(row => row.map(cell => cell?.value ?? null));
  const header = findBatchHeader(source);
  assert.equal(header, 5);
  const columns = suggestBatchColumns(source[header]);
  const items = buildBatch(source.slice(header + 1), columns, employees, {}, '2026-10', {}, source[header], true);
  assert.equal(items.length, 1);
  assert.equal(items[0].employee.id, 'one');
  assert.deepEqual(items[0].values, { base: '2000.10', pharmacy: '20.05', fgts: '160.01', outsidePay: '150.00', outsideAdvance: '50.00', paymentBank: '1900.00', paymentOutsideCash: '80.00' });
});

test('o arquivo contábil contém só as rubricas da folha e seus totais', async () => {
  const workbook = payrollWorkbook('2026-10', employees, records, { accountingOnly: true });
  const reopened = await readExcel(await writeExcel(workbook, reportExcelOptions).toBuffer());
  assert.deepEqual(reopened.map(item => item.sheet), ['Visão geral', 'Resumo', 'Rubricas', 'Dados para importação']);
  assert.deepEqual(reopened[1].data[6], ['Ana', 2000.10, 20.05, 1980.05, 160.01, 2160.11]);
  assert(!JSON.stringify(reopened).includes('Complemento fora do contracheque'));
  assert(!JSON.stringify(reopened).includes('Pagamento em banco/Pix'));
  assert(!JSON.stringify(reopened).includes('Saldo por fora'));
  assert(!JSON.stringify(reopened).includes('Saldo total a pagar'));
  assert(!JSON.stringify(reopened).includes('2080.05'));
});

test('a exportação parcial limita as rubricas e referências e não expõe os totais completos', async () => {
  const workbook = payrollWorkbook('2026-10', employees, {
    ...records, 'one_2026-10': { ...records['one_2026-10'], references: { base: 'days:30', pharmacy: 'money:8' } },
  }, { accountingOnly: true, accountingFields: ['base', 'outsidePay', 'paymentBank', 'missing'] });
  const reopened = await readExcel(await writeExcel(workbook, reportExcelOptions).toBuffer());
  assert.deepEqual(reopened.map(item => item.sheet), ['Visão geral', 'Identificação', 'Rubricas', 'Referências', 'Dados para importação']);
  assert.deepEqual(reopened[1].data[6], ['Ana', 'one', '2026-10']);
  assert.deepEqual(reopened[2].data[6], ['Ana', 'Provento', 'Salário-base', 2000.10, '2026-10', 'one', 'C']);
  assert.deepEqual(reopened[3].data[6], ['Ana', 'Salário-base', 'C', 30, 'dias', '2026-10', 'one']);
  assert.deepEqual(reopened[4].data[5], ['Colaborador', 'ID do colaborador', 'Competência', 'Salário-base']);
  assert.deepEqual(reopened[4].data[6], ['Ana', 'one', '2026-10', 2000.10]);
  const contents = JSON.stringify(reopened);
  for (const excluded of ['Farmácia', 'Complemento fora do contracheque', 'Pagamento em banco/Pix', 'Bruto da folha', 'Líquido estimado', 'Conferido']) {
    assert(!contents.includes(excluded), excluded);
  }
  assert.match(contents, /Exportação parcial · sem totais da folha/);
});

test('rejeita seleção contábil vazia ou com apenas rubricas internas', () => {
  assert.throws(() => payrollWorkbook('2026-10', employees, records, { accountingOnly: true, accountingFields: [] }), /no-accounting-fields/);
  assert.throws(() => payrollWorkbook('2026-10', employees, records, { accountingOnly: true, accountingFields: ['paymentBank'] }), /no-accounting-fields/);
  const workbook = payrollWorkbook('2026-10', employees, records, { accountingFields: ['base'] });
  assert(workbook.some(item => item.sheet === 'Rateio'));
});

test('exclui a apuração retirada de qualquer Excel da competência', async () => {
  const data = { ...records, 'one_2026-10': { ...records['one_2026-10'], removed: true } };
  for (const accountingOnly of [true, false]) {
    const workbook = payrollWorkbook('2026-10', employees, data, { accountingOnly });
    const reopened = await readExcel(await writeExcel(workbook, reportExcelOptions).toBuffer());
    assert.equal(reopened[0].data[6][1], 0);
    assert.ok(reopened.every(sheet => sheet.data.every(row => !row.includes('Ana'))));
  }
});
test('rubricas personalizadas integram o catálogo contábil e respeitam a seleção em cada aba', async () => {
  const bonus = 'custom_earning_' + '1'.repeat(32);
  const discount = 'custom_deduction_' + '2'.repeat(32);
  const cost = 'custom_employer_' + '3'.repeat(32);
  const customFields = [[bonus, 'Prêmio de plantão', 'earning'], [discount, 'Desconto conveniado', 'deduction'],
    [cost, 'Encargo específico', 'employer']];
  const customRecords = { ...records, 'one_2026-10': { ...records['one_2026-10'],
    values: { ...records['one_2026-10'].values, [bonus]: '150', [discount]: '60', [cost]: '22' },
    references: { [bonus]: 'hours:3', [discount]: 'percent:4' },
  } };
  const selected = payrollWorkbook('2026-10', employees, customRecords,
    { accountingOnly: true, accountingFields: [bonus], customFields });
  const reopened = await readExcel(await writeExcel(selected, reportExcelOptions).toBuffer());
  assert.deepEqual(reopened.map(item => item.sheet), ['Visão geral', 'Identificação', 'Rubricas', 'Referências', 'Dados para importação']);
  assert.deepEqual(reopened[2].data[6], ['Ana', 'Provento', 'Prêmio de plantão', 150, '2026-10', 'one', 'C']);
  assert.deepEqual(reopened[3].data[6], ['Ana', 'Prêmio de plantão', 'C', 3, 'horas', '2026-10', 'one']);
  assert.deepEqual(reopened[4].data[5], ['Colaborador', 'ID do colaborador', 'Competência', 'Prêmio de plantão']);
  assert.deepEqual(reopened[4].data[6], ['Ana', 'one', '2026-10', 150]);
  assert(!JSON.stringify(reopened).includes('Desconto conveniado'));
  assert(!JSON.stringify(reopened).includes('Encargo específico'));

  const readWorkbook = async options => readExcel(await writeExcel(
    payrollWorkbook('2026-10', employees, customRecords, { ...options, customFields }), reportExcelOptions).toBuffer());
  const full = await readWorkbook({ accountingOnly: true });
  const internal = await readWorkbook({});
  const customDetails = [['Prêmio de plantão', 'C'], ['Desconto conveniado', 'D'], ['Encargo específico', null]];
  for (const reports of [full, internal]) {
    const details = reports.find(item => item.sheet === 'Rubricas');
    assert.deepEqual(details.data.slice(-3).map(row => [row[2], row[6]]), customDetails);
    assert.deepEqual(reports.at(-1).data[5].slice(-3), customFields.map(([, label]) => label));
  }
  assert(!full.some(item => item.sheet === 'Rateio'));
  assert(internal.some(item => item.sheet === 'Rateio'));
});

test('exportação contábil identifica o funcionário pelo código externo textual e preserva zeros', async () => {
  const coded = [{...employees[0], accountingCode: '000123'}, employees[1]];
  const workbook = payrollWorkbook('2026-10', coded, records, {accountingOnly: true, includeExternalCodes: true, accountingFields: ['base']});
  const reopened = await readExcel(await writeExcel(workbook, reportExcelOptions).toBuffer());
  assert.deepEqual(reopened[1].data[6], ['Ana', '000123', '2026-10']);
  assert.equal(reopened.at(-1).data[5][1], 'Código externo');
  assert.equal(reopened.at(-1).data[6][1], '000123');
  const header = findBatchHeader(reopened.at(-1).data);
  const columns = suggestBatchColumns(reopened.at(-1).data[header]);
  const items = buildBatch(reopened.at(-1).data.slice(header + 1), columns, coded, {}, '2026-10', {}, reopened.at(-1).data[header], true);
  assert.equal(items[0].employee.id, 'one');
});
