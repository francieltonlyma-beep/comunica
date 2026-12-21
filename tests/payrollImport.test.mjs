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
  assert.deepEqual(lines.map(line => line.field), ['base', 'inss', 'net', '']);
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
  assert.deepEqual(entries[0].differences.map(row => row.key), ['net']);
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

test('compara o líquido informado entre arquivos mesmo sem mudança nas rubricas', async () => {
  const { buildBatch, compareBatchVersions } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana' }];
  const month = '2026-10';
  const records = { [`ana_${month}`]: { values: { base: '100' }, revision: 1 } };
  const batch = net => buildBatch([['Ana', 100, net]], ['name', 'base', 'net'], employees, records, month, {});
  assert.deepEqual(compareBatchVersions(batch(99), batch(100)[0]), [
    { key: 'net', label: 'Líquido informado', originalValue: 9900, currentValue: 10000, status: 'Corrigida' },
  ]);
});

test('não confunde edição interna com correção da contabilidade', async () => {
  const { buildBatch, compareBatchVersions } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana' }];
  const month = '2026-10';
  const batch = (received, base, revision) => buildBatch([['Ana', received, received]], ['name', 'base', 'net'], employees,
    { [`ana_${month}`]: { values: { base }, revision } }, month, {});
  const original = batch(100, '110', 1);
  assert.deepEqual(compareBatchVersions(original, batch(100, '100', 2)[0]), []);
  assert.deepEqual(compareBatchVersions(original, batch(110, '100', 2)[0]).map(row => [row.key, row.status]),
    [['base', 'Corrigida'], ['net', 'Corrigida']]);
});

test('bloqueia comparações de vínculos duplicados em cada arquivo e mantém a duplicata pendente', async () => {
  const { buildBatch, compareBatchVersions, hasPendingBatchEntry } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana' }];
  const month = '2026-10';
  const records = { [`ana_${month}`]: { values: { base: '100' }, revision: 1 } };
  const batch = (...amounts) => buildBatch(amounts.map(value => ['Ana', value]), ['name', 'base'], employees, records, month, {});
  const original = batch(99);
  const duplicates = batch(100, 100);
  for (const row of duplicates) {
    assert.deepEqual(compareBatchVersions(original, row), []);
    assert.equal(hasPendingBatchEntry(row, 'accepted'), true);
  }
  assert.deepEqual(compareBatchVersions(batch(99, 99), batch(100)[0]), []);
  assert.equal(hasPendingBatchEntry(original[0], 'accepted'), false);
});

test('lê rubricas de um PDF na ordem visual e compara os montantes em centavos', async () => {
  const { readPdfTextRows, suggestPdfPayrollLines } = await import('../src/payrollPdfRows.js');
  const { comparePayroll } = await import('../src/payrollImport.js');
  const fragment = (str, x, y, width = str.length * 5) =>
    ({ str, transform: [10, 0, 0, 10, x, y], width });
  const lines = suggestPdfPayrollLines(readPdfTextRows([
    fragment('2.500,00', 360, 720),
    fragment('100', 20, 720),
    fragment('Salário', 65, 720),
    fragment('contratual', 105, 720),
    fragment('30,00', 260, 720),
    fragment('225,10', 440, 700.5),
    fragment('200 Desconto INSS', 20, 700),
    fragment('Líquido a receber', 65, 680),
    fragment('2.274,90', 440, 680),
    fragment('999 Rubrica da contabilidade', 20, 660),
    fragment('70,00', 440, 660),
  ]));
  assert.deepEqual(lines.map(line => line.field), ['base', 'inss', 'net', '']);
  assert.deepEqual(comparePayroll({ base: '2400.00', inss: '225.10' }, lines.filter(line => line.field))
    .map(({ status, difference }) => [status, difference]), [['Valor divergente', 10000], ['Igual', 0]]);
});

test('ignora páginas sem texto e linhas com duas tabelas lado a lado', async () => {
  const { readPdfTextRows, suggestPdfPayrollLines } = await import('../src/payrollPdfRows.js');
  const item = str => ({ str, transform: [10, 0, 0, 10, 20, 700], width: 300 });
  assert.deepEqual(suggestPdfPayrollLines([]), []);
  assert.deepEqual(suggestPdfPayrollLines(readPdfTextRows([item('Salário base 2.500,00   Salário base 3.300,00')])), []);
});

test('sinaliza PDFs sem texto e páginas não conferidas em um PDF misto', async () => {
  const { payrollPdfTextWarning } = await import('../src/payrollPdfRows.js');
  assert.equal(payrollPdfTextWarning([]), '');
  assert.equal(payrollPdfTextWarning([{ hasText: true }]), '');
  assert.match(payrollPdfTextWarning([{ hasText: false }]), /conferência do PDF não foi realizada.*Excel/);
  const mixed = payrollPdfTextWarning([true, false, true, false].map(hasText => ({ hasText })));
  assert.match(mixed, /Leitura parcial.*2, 4.*apenas as rubricas lidas.*Excel/);
});

test('conferência em lote separa colaboradores na mesma página e sinaliza páginas sem identificação', async () => {
  const { buildPdfBatchSheet } = await import('../src/payrollPdfRows.js');
  const { buildBatch, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana Silva' }, { id: 'bia', name: 'Bia Souza' }];
  const [headings, ...rows] = buildPdfBatchSheet([
    { title: 'Página 1', rows: ['Funcionário: 0001 - Ana Silva', '100 Salário base 2.500,00',
      'Bia Souza', '100 Salário base 3.100,00', '200 Rubrica nova 30,00'] },
    { title: 'Página 2', rows: ['100 Salário base 4.000,00'] },
  ], employees).data;
  const records = { 'ana_2026-10': { values: { base: '2400.00' }, revision: 1 } };
  const entries = buildBatch(rows, suggestBatchColumns(headings), employees, records, '2026-10', {});
  assert.deepEqual(headings, ['Nome do colaborador', 'Salário base', 'Rubrica nova']);
  assert.deepEqual(entries.map(entry => entry.employee?.id), ['ana', 'bia', undefined]);
  assert.deepEqual(entries.map(entry => entry.values.base), ['2500.00', '3100.00', '4000.00']);
  assert.equal(entries[0].differences[0].difference, 10000);
  assert.ok(entries[2].issues.includes('Confirme o vínculo com o colaborador'));
});

test('confronta INSS, FGTS, bases, proventos, descontos e totais do PDF por colaborador', async () => {
  const { buildPdfBatchSheet } = await import('../src/payrollPdfRows.js');
  const { buildBatch, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana Silva' }];
  const [headings, ...rows] = buildPdfBatchSheet([{ title: 'Página 1', rows: [
    'Ana Silva', '100 Salário base 2.500,00', '200 Horas extras 50% 100,00', '300 INSS 225,10',
    '400 Farmácia 20,00', '500 Rubrica sem cadastro 15,00',
    'Base Calc. FGTS  FGTS do mês  Total de Proventos  Total de Descontos  Líquido a receber',
    '2.600,00  208,00  2.600,00  245,10  2.354,90',
  ] }], employees).data;
  const records = { 'ana_2026-10': { values: { base: '2500', overtime50: '100', inss: '220', pharmacy: '20', fgts: '200', fgtsBase: '2500' } } };
  const [entry] = buildBatch(rows, suggestBatchColumns(headings), employees, records, '2026-10', {}, headings);
  assert.deepEqual(entry.official, { gross: 260000, deductions: 24510, net: 235490 });
  assert.deepEqual(entry.differences.map(row => row.key), ['inss', 'fgts', 'fgtsBase', 'deductions', 'net']);
  assert.equal(entry.comparison.find(row => row.key === 'overtime50').status, 'Igual');
  assert.equal(entry.comparison.find(row => row.key === 'irrfBase').status, 'Em branco nos dois');
  assert.ok(entry.issues.includes('Campo sem vínculo: Rubrica sem cadastro'));
});

test('vincula rubricas de envelope de pagamento sem confundir referência com valor', async () => {
  const { buildPdfBatchSheet } = await import('../src/payrollPdfRows.js');
  const { buildBatch, suggestBatchColumns, unmappedBatchColumns } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'ana', name: 'Ana Silva' }, { id: 'bia', name: 'Bia Souza' }];
  const data = buildPdfBatchSheet([{ title: 'Página fictícia', rows: [
    'Ana Silva', '101 SALARIO NORMAL 28 Dias  2.800,00',
    '102 DSR S/HORAS EXTRAS 004:27  22,35', '102 DSR S/HORAS EXTRAS 008:55  66,77',
    '103 FERIADO TRABALHADO 007:20 hs  80,15', '104 PG IND. DOMINGO TRABALHADO 2 Dias  40,12',
    '105 ASSIDUIDADE CCT  115,45', '106 DESCONTO ADIANTAMENTO SALARIAL  300,00',
    '107 MENSALIDADE SINDICAL  12,56', '108 DESC. QUEBRA DE CAIXA  14,01',
    '109 LICENCA MEDICA- DIURNA 2 Dias  120,00', '110 DESCONTO MERCADORIAS  13,12',
    '111 Empréstimo Crédito do Trabalhador  114,00',
    'Bia Souza', '101 SALARIO NORMAL 30 Dias  3.000,00', '112 Horas extras 50% 004:27 hs  101,05',
  ] }], employees).data;
  const [headings, ...rows] = data;
  const columns = suggestBatchColumns(headings);
  const entries = buildBatch(rows, columns, employees, {}, '2026-12', {}, headings);
  assert.deepEqual(entries.map(entry => entry.employee.id), ['ana', 'bia']);
  assert.deepEqual(entries[0].values, { base: '2800.00', weeklyRest: '89.12', holiday: '80.15',
    sunday: '40.12', attendance: '115.45', advance: '300.00', union: '12.56', cashDifference: '14.01' });
  assert.deepEqual(entries[1].values, { base: '3000.00', overtime50: '101.05' });
  assert.equal(headings.filter(label => label === 'SALARIO NORMAL').length, 1);
  assert.deepEqual(unmappedBatchColumns(headings, rows, columns).map(row => row.label),
    ['LICENCA MEDICA- DIURNA 2 Dias', 'DESCONTO MERCADORIAS', 'Empréstimo Crédito do Trabalhador']);
});

test('importa as rubricas da linha do colaborador na competência selecionada', async () => {
  const { suggestSpreadsheetRubrics } = await import('../src/payrollBatch.js');
  const ana = { id: 'ana', name: 'Ana Silva', matricula: '1' };
  const bia = { id: 'bia', name: 'Bia Souza', matricula: '2' };
  const header = ['Colaborador', 'Matrícula', 'Competência', 'Salário-base', 'INSS', 'Rubrica própria'];
  const row = ['Ana Silva', '0001', '10/2026', 2500, '200,00', 42];
  const other = ['Bia Souza', '2', '10/2026', 5000, 350, 99];
  const next = ['Ana Silva', '1', '2026-11', 4100, 310, 75];
  const importForAna = rows => suggestSpreadsheetRubrics(rows, ana, [ana, bia], '2026-10');
  const { lines } = importForAna([header, other, next, row]);
  assert.deepEqual(lines.map(line => [line.field, line.amounts[0].value]), [
    ['base', '2500.00'], ['inss', '200.00'], ['', '42.00'],
  ]);
  assert.match(importForAna([header, row, row]).message, /mais de uma linha/);
  assert.match(importForAna([header, other, next]).message, /Nenhuma linha/);
  assert.match(importForAna([header, ['Ana Silva', '002', '10/2026', 5000]]).message, /Nenhuma linha/);
});

test('lê o modelo de rubricas e restringe a aba exportada à pessoa e ao mês', async () => {
  const { suggestSpreadsheetRubrics } = await import('../src/payrollBatch.js');
  const { payrollImportTemplate, payrollWorkbook } = await import('../src/payrollExcel.js');
  const ana = { id: 'ana', name: 'Ana Silva' };
  const bia = { id: 'bia', name: 'Bia Souza' };
  const employees = [ana, bia];
  const fromCells = sheet => sheet.data.map(row => row.map(cell => cell?.value ?? null));
  const template = fromCells(payrollImportTemplate()[0]);
  template[6][1] = 1500;
  assert.deepEqual(suggestSpreadsheetRubrics(template, ana, employees, '2026-10').lines.map(line => line.field), ['base']);
  const sheets = payrollWorkbook('2026-10', employees, {
    'ana_2026-10': { values: { inss: '200' }, revision: 1 }, 'bia_2026-10': { values: { inss: '300' }, revision: 1 },
  });
  const { lines } = suggestSpreadsheetRubrics(fromCells(sheets.find(sheet => sheet.sheet === 'Rubricas')), ana, employees, '2026-10');
  assert.deepEqual(lines.map(line => [line.field, line.amounts[0].value]), [['inss', '200.00']]);
});

test('prepara importação da equipe preservando rubricas existentes e limitando a competência', async () => {
  const { buildBatch, planPayrollImport, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const month = '2026-10';
  const employees = [{ id: 'ana', name: 'Ana' }, { id: 'bia', name: 'Bia' }, { id: 'caio', name: 'Caio' }];
  const headers = ['Colaborador', 'ID do colaborador', 'Competência', 'Salário-base', 'Farmácia', 'Líquido'];
  const records = {};
  records['ana_2026-10'] = { values: { base: '2000', pharmacy: '20', fgts: '160' }, revision: 3 };
  const rows = [
    ['Ana', 'ana', '10/2026', 2100, null, 2100],
    ['Bia', 'bia', new Date(Date.UTC(2026, 9, 1)), 1700, 25, 1675],
    ['Caio', 'caio', '2026-11', 1950, 20, 1930],
  ];
  const entries = buildBatch(rows, suggestBatchColumns(headers), employees, records, month, {}, headers, true);
  const [ana, bia, caio] = entries.map(entry => planPayrollImport(entry, records[`${entry.employee.id}_${month}`]));
  assert.deepEqual(ana.changes.map(change => change.key), ['base']);
  assert.equal(ana.values.pharmacy, '20');
  assert.equal(ana.values.fgts, '160');
  assert.equal(ana.net, 2080);
  assert.equal(bia.blocked, '');
  assert.equal(bia.revision, 0);
  assert.equal(bia.net, 1675);
  assert.match(caio.blocked, /Competência/);
  assert.equal(planPayrollImport(entries[0], { values: ana.values }).changes.length, 0);
});

test('preserva bloqueios de vínculo e permite importar rubricas válidas com pendências', async () => {
  const { buildBatch, planPayrollImport, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const employees = [{ id: '1', name: 'Ana' }, { id: '2', name: 'Bia' }, { id: '3', name: 'Caio' }, { id: '4', name: 'Diego' }];
  const headings = ['Nome', 'Matrícula', 'Salário-base', 'INSS'];
  const rows = [
    ['Ana', 'errada', 2100, 100], ['Bia', '2', 'inválido', 100],
    ['Caio', '3', 2300, 0], ['Caio', '3', 2100, 100], ['Diego', '4', null, 150],
  ];
  const entries = buildBatch(rows, suggestBatchColumns(headings), employees, {}, '2026-10', {}, headings, true);
  assert.deepEqual(entries.map(entry => planPayrollImport(entry).blocked), [
    'Vínculo do colaborador pendente', '', 'Colaborador em mais de uma linha',
    'Colaborador em mais de uma linha', '',
  ]);
  const partial = planPayrollImport(entries[1], { values: { base: '2300.00' } });
  assert.equal(partial.values.base, '2300.00');
  assert.equal(partial.values.inss, '100.00');
  assert.match(partial.warnings[0], /Salário-base/);
  const corrected = planPayrollImport(entries[1], undefined, { base: '2.450,50' });
  assert.equal(corrected.values.base, '2450.50');
  assert.deepEqual(corrected.warnings, []);
  assert.match(planPayrollImport(entries[4]).warnings[0], /Descontos excedem/);
});

test('recalcula as diferenças entre o total recebido e as rubricas corrigidas na prévia', async () => {
  const { buildBatch, planPayrollImport, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const headings = ['Nome', 'Salário-base', 'INSS', 'Líquido'];
  const [entry] = buildBatch([['Ana', 2200, 100, 2000]], suggestBatchColumns(headings), [{ id: '1', name: 'Ana' }],
    {}, '2026-11', {}, headings, true);
  const plan = planPayrollImport(entry);
  assert.equal(plan.blocked, '');
  assert.deepEqual(plan.totalsDifferences.map(item => [item.key, item.received, item.projected]), [['net', 200000, 210000]]);
  assert.deepEqual(planPayrollImport(entry, undefined, { inss: '200,00' }).totalsDifferences, []);
});

test('colunas de pagamento do Excel alimentam o rateio sem duplicar os descontos da folha', async () => {
  const { buildBatch, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const { payrollTotals, payrollOutsideTotals, payrollPaymentTotals, payrollNature } = await import('../src/payrollModel.js');
  const headers = ['Nome', 'Salário-base (C)', 'ADTO SALARIAL', 'ADTO FORA', 'ITAU ADIANTAMENTO',
    'EM MÃOS ADIANTAMENTO (FOLHA)', 'EM MÃOS ADIANTAMENTO (FORA)', 'ITAU FOLHA2', 'EM MÃOS (FOLHA)', 'EM MÃOS (FORA)2',
    'COMPLEMENTO DE SALARIO QUE NÃO CONSTA NO CONTRACHEQUE'];
  const columns = suggestBatchColumns(headers);
  const [entry] = buildBatch([['Ana', 2400, 700, 300, 500, 200, 300, 1500, 200, 700, 1000]],
    columns, [{ id: 'ana', name: 'Ana' }], {}, '2026-12', {}, headers, true);
  assert.equal(payrollTotals(entry.values).net, 1700);
  assert.equal(payrollOutsideTotals(entry.values).totalPayable, 2400);
  assert.equal(payrollPaymentTotals(entry.values).total, 340000);
  assert.deepEqual(payrollPaymentTotals(entry.values).sections.map(item => item.difference), [0, 0, 0, 0]);
  assert.equal(payrollNature('paymentBank', 'payment'), 'C');
  assert.equal(payrollNature('advance', 'deduction'), 'D');
});

test('rateio salvo fica fora da comparação com o contracheque', async () => {
  const { comparePayroll } = await import('../src/payrollImport.js');
  const payment = { field: 'paymentBank', amounts: [{ value: '1700' }], amountIndex: 0 };
  assert.deepEqual(comparePayroll({ paymentBank: '1600' }, []), []);
  assert.deepEqual(comparePayroll({ paymentBank: '1600' }, [payment], false, true).map(row => row.difference), [10000]);
});

test('apuração excluída não participa das comparações e a importação inicia sem valores antigos', async () => {
  const { buildBatch, hasPendingBatchEntry, compareBatchVersions, planPayrollImport } = await import('../src/payrollBatch.js');
  const employees = [{ id: 'p', name: 'Pessoa Exemplo' }];
  const saved = { revision: 2, removed: true, values: { base: '5000.00', inss: '160.00', outsidePay: '90.00' } };
  const [current] = buildBatch([['Pessoa Exemplo', '1200']], ['name', 'base'], employees, { 'p_2026-12': saved }, '2026-12', {});
  const [original] = buildBatch([['Pessoa Exemplo', '5000']], ['name', 'base'], employees, { 'p_2026-12': { ...saved, removed: false } }, '2026-12', {});
  assert.equal(current.saved, null);
  assert.equal(current.revision, 2);
  assert.equal(current.comparison.find(row => row.key === 'base').previous, null);
  assert.equal(hasPendingBatchEntry(current, 'accepted'), true);
  assert.deepEqual(compareBatchVersions([original], current), []);
  const plan = planPayrollImport(current, saved);
  assert.equal(plan.blocked, '');
  assert.equal(plan.removed, true);
  assert.equal(plan.values.base, '1200.00');
  assert.equal(plan.values.inss, '');
  assert.equal(plan.values.outsidePay, '');
  assert.equal(plan.changes.length, 1);
  assert.match(planPayrollImport(current, saved, {base:''}).blocked, /Nenhuma rubrica válida/);
});

test('rubricas personalizadas homônimas exigem vínculo manual distinto e são comparadas por ID', async () => {
  const { buildBatch, compareBatchVersions, findBatchHeader, payrollBatchFieldLabel, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const bonus = 'custom_earning_' + 'a'.repeat(32);
  const charge = 'custom_deduction_' + 'b'.repeat(32);
  const unrelated = 'custom_earning_' + 'c'.repeat(32);
  const custom = [[bonus, 'Benefício especial', 'earning'], [charge, 'Benefício especial', 'deduction']];
  const employees = [{ id: 'p', name: 'Pessoa Exemplo' }];
  const month = '2026-11';
  const records = { ['p_' + month]: { values: { [bonus]: '20', [charge]: '10', [unrelated]: '50' }, revision: 1 } };
  const headings = ['Nome', 'Benefício especial (C)', 'Benefício especial (D)', 'Rubrica desconhecida'];
  assert.deepEqual(suggestBatchColumns(headings, custom), ['name', '', '', '']);
  assert.equal(findBatchHeader([['Comunica'], headings], custom), 1);
  assert.notEqual(payrollBatchFieldLabel(bonus, 'Benefício especial'), payrollBatchFieldLabel(charge, 'Benefício especial'));
  const fromRows = amounts => buildBatch([['Pessoa Exemplo', ...amounts, '5,00']], ['name', bonus, charge, unrelated], employees, records, month, {}, headings, false, custom);
  const original = fromRows(['30,00', '11,00']);
  const [current] = fromRows(['20,00', '12,00']);
  assert.deepEqual(current.values, { [bonus]: '20.00', [charge]: '12.00' });
  assert.equal(current.calculated.gross, 20);
  assert.equal(current.calculated.deductions, 12);
  assert.ok(current.issues.some(issue => issue.includes('Rubrica desconhecida')));
  assert.equal(current.comparison.some(row => row.key === unrelated), false);
  assert.deepEqual(compareBatchVersions(original, current, custom).map(item => [item.key, item.status]),
    [[bonus, 'Corrigida'], [charge, 'Continua divergente']]);
});

test('importar valor ou revisar erro de rubrica personalizada não altera outras rubricas nem referências', async () => {
  const { buildBatch, planPayrollImport, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const bonus = 'custom_earning_' + 'a'.repeat(32);
  const retained = 'custom_deduction_' + 'b'.repeat(32);
  const custom = [[bonus, 'Salário base', 'earning'], [retained, 'Outro lançamento', 'deduction']];
  assert.deepEqual(suggestBatchColumns(['Nome', 'Salário base'], custom), ['name', '']);
  const previous = { values: { base: '2100', [bonus]: '14', [retained]: '9' }, references: { [bonus]: 'days:2' }, revision: 1 };
  const [entry] = buildBatch([['Pessoa Exemplo', 'inválido']], ['name', bonus], [{ id: 'p', name: 'Pessoa Exemplo' }],
    { 'p_2026-11': previous }, '2026-11', {}, ['Nome', 'Salário base'], true, custom);
  const unresolved = planPayrollImport(entry, previous, {}, custom);
  assert.equal(unresolved.values[bonus], '14');
  assert.ok(unresolved.pendingFields.has(bonus));
  assert.match(unresolved.warnings[0], /Personalizada/);
  const resolved = planPayrollImport(entry, previous, { [bonus]: '21,25' }, custom);
  assert.equal(resolved.blocked, '');
  assert.equal(resolved.values.base, '2100');
  assert.equal(resolved.values[bonus], '21.25');
  assert.equal(resolved.values[retained], '9');
  assert.deepEqual(resolved.changes.map(change => change.key), [bonus]);
  assert.deepEqual(previous.references, { [bonus]: 'days:2' });
});

test('saldo oficial, por fora e combinado são distintos e a conferência só usa o oficial', async () => {
  const { payrollBalances, payrollPaymentTotals } = await import('../src/payrollModel.js');
  const { buildBatch, planPayrollImport } = await import('../src/payrollBatch.js');
  const values = { base: '2000.10', advance: '300.05', inss: '100', outsidePay: '350.10',
    outsideAdvance: '150.05', outsideDeduction: '20', paymentBank: '1600.05' };
  const balances = payrollBalances(values);
  assert.deepEqual(balances, { payrollNet: 1600.05, outsideBalance: 180.05, combined: 1780.1 });
  const { sections, total } = payrollPaymentTotals(values);
  assert.equal(sections.find(section => section.key === 'paymentInside').due, 160005);
  assert.equal(sections.find(section => section.key === 'paymentOutside').due, 18005);
  assert.equal(total, 160005);
  const employees = [{ id: 'p', name: 'Pessoa Exemplo' }];
  const saved = { values, revision: 1 };
  const [entry] = buildBatch([['Pessoa Exemplo', 1780.10]], ['name', 'net'], employees, { 'p_2026-12': saved }, '2026-12', {});
  const official = entry.comparison.find(row => row.key === 'net');
  assert.equal(official.previous, 160005);
  assert.equal(official.received, 178010);
  assert.equal(official.status, 'Valor divergente');
  assert.deepEqual(planPayrollImport(entry, saved).totalsDifferences.map(item => item.projected), [160005]);
});

test('lê as quatro colunas do contracheque e conserva valores sem vínculo nos totais do PDF', async () => {
  const { buildPdfBatchSheet, pdfFieldMatches, readPdfTextRows, suggestPdfPayrollLines } = await import('../src/payrollPdfRows.js');
  const { buildBatch, suggestBatchColumns } = await import('../src/payrollBatch.js');
  const add = (y, cells) => cells.map(([x, str]) => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 5 }));
  const rows = readPdfTextRows([
    ...add(800, [[35, 'Ana Silva']]),
    ...add(780, [[20, 'Código'], [135, 'Descrição'], [260, 'Referência'], [355, 'Proventos'], [448, 'Descontos']]),
    ...add(765, [[22, '101'], [65, 'Salário normal'], [265, '30,00'], [360, '2.500,00'], [455, '0,00']]),
    ...add(750, [[22, '102'], [65, 'Horas extras 50%'], [267, '004:27'], [361, '80,00']]),
    ...add(735, [[22, '103'], [65, 'INSS'], [270, '9,00%'], [361, '0,00'], [455, '225,10']]),
    ...add(720, [[22, '104'], [65, 'Rubrica da contabilidade'], [455, '40,00']]),
    ...add(705, [[22, '105'], [65, 'Farmácia'], [361, '5,00']]),
    ...add(690, [[22, '106'], [65, 'Sem valor em reais'], [265, '12,00']]),
    ...add(675, [[55, 'Total de proventos'], [195, 'Total de descontos'], [350, 'Líquido a receber']]),
    ...add(660, [[55, '2.585,00'], [195, '265,10'], [350, '2.319,90']]),
  ]);
  const lines = suggestPdfPayrollLines(rows);
  assert.deepEqual(lines.filter(line => line.group).map(line =>
    [line.label, line.reference, line.group, line.field, line.amounts[0].value]), [
    ['Salário normal', '30,00', 'earning', 'base', '2500.00'],
    ['Horas extras 50%', '004:27', 'earning', 'overtime50', '80.00'],
    ['INSS', '9,00%', 'deduction', 'inss', '225.10'],
    ['Rubrica da contabilidade', '', 'deduction', '', '40.00'],
    ['Farmácia', '', 'earning', '', '5.00'],
  ]);
  assert.equal(pdfFieldMatches('earning', 'pharmacy'), false);
  const employees = [{ id: 'ana', name: 'Ana Silva' }];
  const parsed = buildPdfBatchSheet([{ title: 'Página 1', rows }], employees);
  const [headings, ...data] = parsed.data;
  const mapping = suggestBatchColumns(headings).map((field, index) =>
    parsed.columns[index]?.group ? parsed.columns[index].field : field);
  const [entry] = buildBatch(data, mapping, employees, {}, '2026-12', {}, headings, false, [], parsed.lines);
  assert.deepEqual(entry.official, { gross: 258500, deductions: 26510, net: 231990 });
  assert.equal(entry.calculated.gross, 2585);
  assert.equal(entry.calculated.deductions, 265.10);
  assert.equal(entry.calculated.net, 2319.90);
  assert.ok(entry.issues.includes('Campo sem vínculo: Farmácia (C)'));
  assert.ok(!entry.issues.some(issue => issue.includes('difere da soma')));
});

test('converte referências reconhecidas e pede a unidade quando o PDF traz só um número', async () => {
  const { importedPayrollReferenceDrafts, readPayrollReference } = await import('../src/payrollReferences.js');
  assert.deepEqual(readPayrollReference('004:27'), { unit: 'minutes', value: '267' });
  assert.deepEqual(readPayrollReference('2 dias'), { unit: 'days', value: '2' });
  assert.deepEqual(readPayrollReference('09,00%'), { unit: 'percent', value: '9.00' });
  assert.deepEqual(readPayrollReference('30,00'), { unit: '', value: '30.00' });
  assert.deepEqual(importedPayrollReferenceDrafts([
    { field: 'base', referenceDraft: readPayrollReference('30,00') },
    { field: 'inss', referenceDraft: readPayrollReference('9%') },
    { field: 'weeklyRest', referenceDraft: readPayrollReference('004:27') },
    { field: 'weeklyRest', referenceDraft: readPayrollReference('008:55') },
  ]), { inss: { unit: 'percent', value: '9' } });
});

test('vínculo por código externo distingue zeros e não associa código desconhecido pelo nome', async () => {
  const {buildBatch, suggestBatchColumns, suggestSpreadsheetRubrics} = await import('../src/payrollBatch.js');
  const people = [{id:'a', name:'Ana', accountingCode:'001'}, {id:'b', name:'Bia', accountingCode:'1'}];
  const headings = ['Nome', 'Código externo', 'Salário-base'];
  const columns = suggestBatchColumns(headings);
  const entries = buildBatch([['Ana','001',1000], ['Bia','1',2000], ['Ana','9',3000]], columns, people, {}, '2026-10', {}, headings, true);
  assert.equal(entries[0].employee.id, 'a');
  assert.equal(entries[1].employee.id, 'b');
  assert.equal(entries[2].employee, undefined);
  const wrong = suggestSpreadsheetRubrics([headings, ['Ana','1',1000]], people[0], people, '2026-10');
  assert.equal(wrong.lines.length, 0);
});


test('prévia preserva campos monetários, referências e valores do arquivo ainda sem vínculo ou inválidos', async () => {
  const {buildBatch,planPayrollImport} = await import('../src/payrollBatch.js');
  const {payrollReviewFields} = await import('../src/payrollFieldFilters.js');
  const {payrollFields} = await import('../src/payrollModel.js');
  const previous = {values:{inss:'120'},references:{fgts:'days:3'},revision:1};
  const [row] = buildBatch([['Ana',2100,2,'valor inválido',50,80]], ['name','base','ref:days:sunday','holiday','ignore'],
    [{id:'a',name:'Ana'}], {'a_2026-12':previous}, '2026-12', {}, ['Nome','Salário','Domingos','Feriado','Ignorado','Prêmio sem vínculo'], true);
  const plan = planPayrollImport(row,previous);
  assert.deepEqual(plan.unmappedValues,[{index:5,label:'Prêmio sem vínculo',value:'80'}]);
  assert.equal(plan.invalidSourceValues.holiday,'valor inválido');
  assert.ok(plan.warnings.some(w=>w.includes('Prêmio sem vínculo')));
  assert.equal(plan.referencesFromFile.sunday,'days:2');
  const displayed = payrollReviewFields(payrollFields,plan).map(([key])=>key);
  for (const key of ['base','inss','fgts','sunday','holiday']) assert.ok(displayed.includes(key));
  assert.ok(!displayed.includes('absence'));
});
