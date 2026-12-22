import { isCompanyEmployee } from './teamMembership.js';
import { isInactiveEmployee } from './personnelModel.js';

export const roleNameKey = (name) => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export const isActiveRole = role => Boolean(role && !role.mergedIntoRoleId && role.active !== false);

export function getRoleDepts(role) {
  const departments = Array.isArray(role?.depts) ? role.depts.filter(Boolean) : [];
  return [...new Set(departments.length ? departments : [role?.dept].filter(Boolean))];
}

export function matchingRoles(roles, name, departments = []) {
  const key = roleNameKey(name);
  return roles.filter(role => !role.mergedIntoRoleId && roleNameKey(role.name) === key).sort((a, b) => {
    const aDepartments = getRoleDepts(a);
    const bDepartments = getRoleDepts(b);
    const overlap = ids => ids.filter(id => departments.includes(id)).length;
    return overlap(bDepartments) - overlap(aDepartments) || bDepartments.length - aDepartments.length || a.id.localeCompare(b.id);
  });
}

export function employeeRoleOptions(roles, departments, currentName) {
  const keys = new Set(roles.map(role => roleNameKey(role.name)).filter(Boolean));
  return [...keys].map(key => {
    const matches = matchingRoles(roles, key, departments).filter(role => isActiveRole(role) || role.name === currentName);
    return matches.find(role => role.name === currentName) || matches[0];
  }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function getRoleUsers(role, roles, users, getUserDepts) {
  const matches = matchingRoles(roles, role.name);
  const roleDepartments = getRoleDepts(role);
  return users.filter(user => isCompanyEmployee(user) && roleNameKey(user.role) === roleNameKey(role.name)
    && (matches.length <= 1 || getUserDepts(user).some(id => roleDepartments.includes(id))));
}

// Em exclusão, IDs explícitos prevalecem. Um vínculo legado ambíguo ainda bloqueia.
export function getRoleDeletionUsers(role, roles, users, getUserDepts, today) {
  const matches = matchingRoles(roles, role.name);
  const byId = new Map(roles.filter(item => !item.mergedIntoRoleId).map(item => [item.id, item]));
  return users.filter(user => {
    if (!isCompanyEmployee(user) || (today && isInactiveEmployee(user, today))) return false;
    const linked = byId.get(user.roleId);
    if (linked) return linked.id === role.id;
    if (roleNameKey(user.role) !== roleNameKey(role.name)) return false;
    if (matches.length <= 1) return true;
    const sectors = getUserDepts(user);
    const candidates = matches.filter(candidate => getRoleDepts(candidate).some(id => sectors.includes(id)));
    return candidates.length === 0 || candidates.some(candidate => candidate.id === role.id);
  });
}

export function roleSalaryRemovalBlocked(planRecord, operation = 'delete') {
  if (planRecord == null) return false;
  // The detached hierarchy record is retained as a historical revision, not deleted.
  return operation !== 'delete' || planRecord.plan?.hierarchyOnly !== true || planRecord.plan.supervisor !== '';
}

export function mergeRoleFields(source, target) {
  const depts = [...new Set([...getRoleDepts(target), ...getRoleDepts(source)])];
  const descriptions = [...new Set([target.description, source.description].map(value => (value || '').trim()).filter(Boolean))];
  const description = descriptions.join('\n\n');
  if (description.length > 2000) throw new Error('Os descritivos juntos passam de 2.000 caracteres. Ajuste os textos antes de unificar.');

  const approvedHeadcountByDept = { ...target.approvedHeadcountByDept };
  for (const [dept, planned] of Object.entries(source.approvedHeadcountByDept || {})) {
    if (approvedHeadcountByDept[dept] != null && approvedHeadcountByDept[dept] !== planned) {
      throw new Error('Há dois quadros previstos diferentes para o mesmo setor. Revise o quadro previsto antes de unificar.');
    }
    approvedHeadcountByDept[dept] = planned;
  }
  return { depts, dept: depts[0] || '', description, approvedHeadcountByDept };
}

export function resolveEmployeeRole(employee, roles) {
  if (!employee) return null;
  const catalog = roles.filter(role => !role.mergedIntoRoleId);
  const linked = catalog.find(role => role.id === employee.roleId);
  if (linked) return linked;
  const name = roleNameKey(employee.role);
  if (!name) return null;
  const named = catalog.filter(role => roleNameKey(role.name) === name);
  return named.length === 1 ? named[0] : null;
}
