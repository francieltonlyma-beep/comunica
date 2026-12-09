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
  assert.deepEqual(summary[6], ['Ana', 2000.10, 20.05, 1980.05, 2080.05, 160.01, 2160.11]);
  assert.deepEqual(complements[6], ['Ana', 150, 50, 0, 100, 2080.05, 2310.11]);
  assert.deepEqual(details.slice(6).map(row => row[2]), ['Salário-base', 'Farmácia', 'FGTS', 'Complemento fora do contracheque', 'Adiantamento do complemento']);
  assert.deepEqual(allocation[8], ['Ana', 'Líquido da folha', 1900, null, 1900, 1980.05, 80.05]);
  assert.deepEqual(allocation[9], ['Ana', 'Saldo fora da folha', null, 80, 80, 100, 20]);
  assert.deepEqual(details.slice(6).map(row => row[6]), ['C', 'D', null, 'C', 'D']);
  assert.deepEqual(audit[6], ['Ana', 2, 'Conferido', '2026-10', 'one']);
  assert.equal(workbook[1].data[5][0].textColor, '#FFFFFF');
  assert.equal(workbook[1].reportFilter, 'A6:G7');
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
});
