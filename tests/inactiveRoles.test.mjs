import test from 'node:test';
import assert from 'node:assert/strict';
import { isActiveRole, employeeRoleOptions, resolveEmployeeRole } from '../src/roleCatalog.js';
import { teamHeadcount, employeeInRoleHeadcount } from '../src/teamHeadcount.js';

const active = {id:'a', name:'Analista', depts:['s'], approvedHeadcountByDept:{s:2}};
const inactive = {id:'b', name:'Assistente', active:false, depts:['s'], approvedHeadcountByDept:{s:7}};
const employees = [{id:'u1',roleId:'a',role:'Analista',depts:['s']},{id:'u2',roleId:'b',role:'Assistente',depts:['s']}];
const vacancies = [{roleId:'b',sectorId:'s',status:'published',positions:4}];
const calc = rolesList => teamHeadcount({activeEmployees:employees,departmentsList:[{id:'s',name:'Setor'}],rolesList,vacanciesList:vacancies,getUserDepts:user=>user.depts,employeeStatusDay:'2026-12-22',mgmtSectorFilter:'all'});

test('cargo inativo sai da composição, quadro previsto, vagas e excedentes; reativação preserva valores e vínculos', () => {
  const roles = [active,inactive];
  const result = calc(roles);
  assert.deepEqual(result.headcountRows.map(row=>row.role.id),['a']);
  assert.deepEqual(result.headcountMetrics,{planned:2,vacancies:1,excess:0,configuredRoles:1});
  assert.deepEqual(employees.filter(employee => employeeInRoleHeadcount(employee, roles)).map(employee=>employee.id),['u1']);
  assert.equal(resolveEmployeeRole(employees[1],roles),inactive);
  const reactivated = calc([active,{...inactive,active:true}]);
  assert.equal(reactivated.headcountMetrics.planned,9);
  assert.equal(reactivated.headcountRows.find(row=>row.role.id==='b').current,1);
  assert.equal(reactivated.headcountRows.find(row=>row.role.id==='b').activeRecruitment,4);
});

test('cadastros antigos contam como ativos; inativos não aparecem em novas seleções de cargo', () => {
  assert.equal(isActiveRole(active),true);
  assert.equal(isActiveRole(inactive),false);
  assert.equal(isActiveRole({...active,mergedIntoRoleId:'b'}),false);
  assert.deepEqual(employeeRoleOptions([active,inactive],['s'],'').map(role=>role.id),['a']);
  assert.deepEqual(employeeRoleOptions([active,inactive],['s'],inactive.name).map(role=>role.id),['a','b']);
});
