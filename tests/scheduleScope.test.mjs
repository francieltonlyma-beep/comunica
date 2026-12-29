import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scopedScheduleSources, scheduleDepartmentForEmployee, scheduleRecordInScope, scheduleScopeForUser } from '../src/scheduleScope.js';

const departments = [{ id: 'sales' }, { id: 'plant' }, { id: 'finance' }];
const employees = [
  { id: 'manager', depts: ['plant'] },
  { id: 'worker', depts: ['plant'] },
  { id: 'shared', depts: ['sales', 'plant'] },
  { id: 'seller', depts: ['sales'] },
];
const getDepartments = user => user?.depts || [];

test('publicação e trocas consultam no servidor somente os setores permitidos', () => {
  const scope = scheduleScopeForUser(employees[0], employees, departments, getDepartments);
  const api = { query: (...args) => args, where: (...args) => args };
  assert.deepEqual(scopedScheduleSources('schedules', scope, api), [['schedules', ['dept', 'in', ['plant']]]]);
  assert.deepEqual(scopedScheduleSources('schedules', { allDepartments: true }, api), ['schedules']);
  assert.deepEqual(scopedScheduleSources('schedules', { allDepartments: false, departmentIds: [] }, api), []);
});

test('gestor comum vê somente setores e colaboradores vinculados a ele', () => {
  const scope = scheduleScopeForUser(employees[0], employees, departments, getDepartments);
  assert.deepEqual(scope.departmentIds, ['plant']);
  assert.deepEqual(scope.departments.map(item => item.id), ['plant']);
  assert.deepEqual(scope.employees.map(item => item.id), ['manager', 'worker', 'shared']);
});

test('administrador mantém visão de toda a empresa', () => {
  const scope = scheduleScopeForUser({ id: 'admin', isAdmin: true }, employees, departments, getDepartments);
  assert.equal(scope.allDepartments, true);
  assert.equal(scope.employees.length, employees.length);
  assert.equal(scope.departments.length, departments.length);
});

test('registro e novo lançamento usam somente um setor permitido', () => {
  const scope = scheduleScopeForUser(employees[0], employees, departments, getDepartments);
  assert.equal(scheduleRecordInScope({ userId: 'shared', dept: 'plant' }, scope, employees, getDepartments), true);
  assert.equal(scheduleRecordInScope({ userId: 'shared', dept: 'sales' }, scope, employees, getDepartments), false);
  assert.equal(scheduleDepartmentForEmployee(employees[2], scope, getDepartments), 'plant');
});

test('Firebase limita leitura e escrita de escalas ao setor do gestor', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /function scheduleDepartmentInScope/);
  assert.match(rules, /kind == 'schedules'[\s\S]*scheduleDepartmentInScope\(app, company, resource\.data\)/);
  assert.ok(rules.includes("allow update: if kind == 'schedules' && canWriteSchedules(app, company, [resource.data.get('dept', ''), request.resource.data.get('dept', '')])"));
});

test('escopo individual da loja permite planejar os setores escolhidos', () => {
  const manager = { ...employees[0], role: 'Gerente da loja', scheduleDepartmentIds: ['plant', 'sales'] };
  const scope = scheduleScopeForUser(manager, employees, departments, getDepartments);
  assert.deepEqual(scope.departmentIds, ['plant', 'sales']);
  assert.deepEqual(scope.employees.map(item => item.id), ['manager', 'worker', 'shared', 'seller']);
  assert.equal(scheduleRecordInScope({ dept: 'finance' }, scope, employees, getDepartments), false);
  const revoked = scheduleScopeForUser({ ...manager, permissions: { canManageCalendar: false } }, employees, departments, getDepartments);
  assert.deepEqual(revoked.departmentIds, ['plant']);
});

test('consultas de lojas com mais de 30 setores cobrem todos os setores autorizados', () => {
  const departmentIds = Array.from({ length: 35 }, (_, index) => `sector-${index}`);
  const api = { query: (_collection, filter) => filter, where: (_field, _operator, values) => values };
  assert.deepEqual(scopedScheduleSources('schedules', { departmentIds }, api).flat(), departmentIds);
});

test('permissão específica de calendário mantém o escopo delegado sem liberar edição geral', () => {
  const manager = { ...employees[0], scheduleDepartmentIds: ['sales'], permissions: { canEdit: false, canManageCalendar: true } };
  assert.deepEqual(scheduleScopeForUser(manager, employees, departments, getDepartments).departmentIds, ['sales']);
  assert.deepEqual(scheduleScopeForUser({ ...manager, permissions: { canEdit: false } }, employees, departments, getDepartments).departmentIds, ['plant']);
});
