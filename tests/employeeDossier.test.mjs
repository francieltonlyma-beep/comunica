import test from 'node:test';
import assert from 'node:assert/strict';
import readExcel from 'read-excel-file/node';
import writeExcel from 'write-excel-file/node';
import { buildEmployeeDossier, employeeDossierPrintHtml, employeeDossierWorkbook, openEmployeeDossierPdf } from '../src/employeeDossier.js';
import { reportExcelOptions } from '../src/reportWorkbook.js';

const data = {
  companyName: 'Empresa Fictícia',
  employee: {
    id: 'emp-demo', name: 'Ágata Exemplo', role: 'Operadora', birthDate: '1998-05-21', hireDate: '2025-01-07',
    email: 'agata@example.invalid', registrationNumber: '001', emergencyName: 'Nome Fictício',
    emergencyPhone: '000-000', emergencyRelationship: 'Irmã', prodGroup: 'Equipe Azul', pin: 'SEGREDO-PIN',
    secret: 'SEGREDO-EMPREGADO', health: 'SEGREDO-SAÚDE', documents: [{ url: 'SEGREDO-ANEXO' }],
  },
  departmentNames: ['Loja', 'Estoque', 'Loja'],
  managerName: 'Gestor Fictício',
  scopeNote: 'Dados de cadastro e atividades. Não inclui folha.',
  generatedAt: '2026-12-12T13:05:00Z',
  indicators: [{ label: 'Atividades concluídas', value: 0, period: '2026-12', pin: 'SEGREDO-INDICADOR' }],
  workHistory: [{ date: '2026-12-10', type: 'Atividade', title: 'Inventário', status: 'Concluída', medicalNote: 'SEGREDO-HISTÓRICO' }],
};

test('gera e relê um dossiê Excel com marca, dados permitidos e nenhuma credencial ou anexo', async () => {
  const dossier = buildEmployeeDossier(data);
  const workbook = await readExcel(await writeExcel(employeeDossierWorkbook(dossier), reportExcelOptions).toBuffer());
  assert.deepEqual(workbook.map(item => item.sheet), ['Identificação', 'Dados pessoais', 'Vínculo e lotação', 'Indicadores de trabalho', 'Histórico de trabalho']);
  for (const item of workbook) {
    assert.equal(item.data[0][0], 'Comunica');
    assert.match(item.data[2][0], /Ágata Exemplo .* Confidencial/);
  }
  const rows = Object.fromEntries(workbook[2].data.slice(6));
  assert.match(Object.fromEntries(workbook[0].data.slice(6))['Recorte consultado'], /Não inclui folha/);
  assert.equal(rows['Setor(es) cadastrado(s)'], 'Loja, Estoque');
  assert.equal(rows['Admissão'], '07/01/2025');
  assert.equal(rows['Responsável'], 'Gestor Fictício');
  assert.equal(rows['Grupo de produtividade'], 'Equipe Azul');
  assert.equal(Object.fromEntries(workbook[1].data.slice(6))['Contato de emergência'], 'Nome Fictício');
  assert.deepEqual(workbook[3].data[6], ['Atividades concluídas', 0, '2026-12']);
  assert.deepEqual(workbook[4].data[6], ['10/12/2026', 'Atividade', 'Inventário', 'Concluída']);
  assert.doesNotMatch(JSON.stringify(workbook), /SEGREDO-|undefined/);
});

test('a impressão escapa campos, ignora fontes externas e diferencia dados ausentes de fonte não consultada', () => {
  const dossier = buildEmployeeDossier({ ...data, employee: { ...data.employee, name: '<script>alert(1)</script>' }, indicators: [], workHistory: undefined });
  const html = employeeDossierPrintHtml(dossier);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|<img|SEGREDO-/);
  assert.match(html, /Nenhum indicador disponível no recorte consultado/);
  assert.match(html, /Histórico não consultado nesta exportação/);
  assert.match(html, /Salvar como PDF/);
  assert.match(html, /Confidencial/);
  assert.match(html, /Recorte consultado/);
  assert.throws(() => buildEmployeeDossier({ employee: { name: data.employee.name } }), /identification/);
});

test('o botão PDF abre uma impressão sem opener e chama a impressão só sob ação do usuário', () => {
  const trace = [];
  const listeners = {};
  const preview = {
    opener: {},
    document: {
      open() {}, write(html) { assert.match(html, /Dossiê do colaborador/); }, close() {},
      getElementById(id) { return { addEventListener(_type, callback) { listeners[id] = callback; } }; },
    },
    print() { trace.push('print'); }, close() { trace.push('close'); }, focus() { trace.push('focus'); },
  };
  const original = globalThis.window;
  globalThis.window = { open(href, target) { assert.equal(href, ''); assert.equal(target, '_blank'); return preview; } };
  try {
    assert.equal(openEmployeeDossierPdf(buildEmployeeDossier(data)), preview);
    assert.equal(preview.opener, null);
    assert.deepEqual(trace, ['focus']);
    listeners['dossier-print']();
    listeners['dossier-close']();
    assert.deepEqual(trace, ['focus', 'print', 'close']);
  } finally { globalThis.window = original; }
});
