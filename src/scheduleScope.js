const ids = values => [...new Set((values || []).filter(Boolean).map(String))];

export function schedulePublicationDepartments(user) {
  const grants = user?.scheduleDepartmentIds;
  return Array.isArray(grants) ? ids(grants.filter(id => typeof id === 'string')) : [];
}

export function scheduleDepartmentScope(user, getDepartments) {
  const delegated = schedulePublicationDepartments(user);
  const canEdit = user?.permissions?.canEdit !== false && user?.permissions?.canManageCalendar !== false;
  return delegated.length && canEdit ? delegated : ids(getDepartments(user));
}

export function scopedScheduleSources(collection, scope, { query, where }) {
  if (scope.allDepartments) return [collection];
  const { departmentIds } = scope;
  return Array.from({ length: Math.ceil(departmentIds.length / 30) }, (_, index) =>
    query(collection, where('dept', 'in', departmentIds.slice(index * 30, (index + 1) * 30))));
}

export function scheduleScopeForUser(currentUser, employees, departments, getDepartments) {
  const allDepartments = Boolean(currentUser?.isAdmin || currentUser?.isDeveloper);
  const departmentIds = allDepartments ? ids(departments.map(item => item.id)) : scheduleDepartmentScope(currentUser, getDepartments);
  const allowed = new Set(departmentIds);
  const scopedEmployees = allDepartments
    ? employees
    : employees.filter(user => ids(getDepartments(user)).some(departmentId => allowed.has(departmentId)));
  return {
    allDepartments,
    departmentIds,
    departments: allDepartments ? departments : departments.filter(item => allowed.has(String(item.id))),
    employees: scopedEmployees,
    employeeIds: ids(scopedEmployees.map(user => user.id)),
  };
}

export function scheduleRecordInScope(record, scope, employees, getDepartments) {
  if (scope.allDepartments) return true;
  const allowed = new Set(scope.departmentIds);
  if (record?.dept) return allowed.has(String(record.dept));
  const employee = employees.find(user => String(user.id) === String(record?.userId));
  return Boolean(employee && ids(getDepartments(employee)).some(departmentId => allowed.has(departmentId)));
}

export function scheduleDepartmentForEmployee(employee, scope, getDepartments) {
  const employeeDepartments = ids(getDepartments(employee));
  if (scope.allDepartments) return employeeDepartments[0] || '';
  const allowed = new Set(scope.departmentIds);
  return employeeDepartments.find(departmentId => allowed.has(departmentId)) || '';
}
