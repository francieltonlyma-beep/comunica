import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePayrollAmount, suggestPayrollLines } from '../src/payrollImport.js';

test('sugere rubricas e valores de folha com colunas de referência e valor', () => {
  const lines = suggestPayrollLines([
    ['Código', 'Descrição', 'Referência', 'Proventos', 'Descontos'],
    [100, 'Salário contratual', 30, '2.500,00', null],
    [200, 'Desconto INSS', 9, null, '225,10'],
    [300, 'Líquido a receber', null, '2.274,90', null],
    [400, 'Rubrica desconhecida', null, '70,00', null],
  ]);
  assert.deepEqual(lines.map(line => line.field), ['base', 'inss', '']);
  assert.equal(lines[0].amounts[lines[0].amountIndex].value, '2500.00');
  assert.equal(lines[1].amounts[lines[1].amountIndex].value, '225.10');
});

test('rejeita montantes negativos e textos não monetários', () => {
  assert.equal(parsePayrollAmount('-5,00'), '');
  assert.equal(parsePayrollAmount('R$ 1.234,56'), '1234.56');
  assert.equal(parsePayrollAmount('setembro'), '');
});

test('conferência em lote vincula por matrícula, sinaliza duplicatas e confere totais', async () => {
  const { buildBatch, findBatchHeader, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const rows = [['Título'], ['Nome', 'Matrícula', 'Salário base', 'Salário bruto do mês', 'Salário líq. folha'],
    ['Ana Silva', '0001', '1000,00', '1000,00', '999,99'], ['Ana Silva', '1', 1000, 1000, 1000]];
  const header = findBatchHeader(rows);
  assert.equal(header, 1);
  const columns = suggestBatchColumns(rows[header]);
  const entries = buildBatch(rows.slice(header + 1), columns, [{ id: 'ana', name: 'Ana Silva', matricula: '1' }],
    { 'ana_2026-10': { values: { base: '1000.00' }, revision: 1 } }, '2026-10', {});
  assert.equal(entries[0].employee.id, 'ana');
  assert.equal(entries[0].differences.length, 0);
  assert.match(entries[0].issues.join(' '), /Líquido informado difere.*mais de uma linha/);
});

test('distingue correções, divergências novas e colunas numéricas sem vínculo', async () => {
  const { buildBatch, compareBatchVersions, unmappedBatchColumns } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana' }];
  const records = { 'ana_2026-10': { values: { base: '100', pharmacy: '10' }, revision: 2 } };
  const mapping = ['name', 'base', 'pharmacy'];
  const original = buildBatch([['Ana', 99, 10]], mapping, employees, records, '2026-10', {});
  const [current] = buildBatch([['Ana', 100, 15]], mapping, employees, records, '2026-10', {});
  assert.deepEqual(compareBatchVersions(original, current).map(row => row.status), ['Corrigida', 'Nova divergência']);
  assert.deepEqual(unmappedBatchColumns(['Nome', 'Extra'], [['Ana', 0], ['Bia', '']], ['name', '']),
    [{ index: 1, label: 'Extra', count: 1 }]);
});
