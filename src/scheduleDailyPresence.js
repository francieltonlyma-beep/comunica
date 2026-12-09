import { DAILY_PRESENCE_STATUSES, dayPresenceId } from './employeeAttendance.js';

export function confirmedDailyPresence(records, { visibleEmployeeIds = null, allowedDepartmentIds = null } = {}) {
  const people = visibleEmployeeIds && new Set(visibleEmployeeIds.map(String));
  const departments = allowedDepartmentIds && new Set(allowedDepartmentIds.map(String));
  return records.flatMap(({ id, userId, date, status, dept }) => userId && /^\d{4}-\d{2}-\d{2}$/.test(date || '')
    && id === dayPresenceId(userId, date) && DAILY_PRESENCE_STATUSES.includes(status)
    && (!people || people.has(String(userId))) && (!departments || departments.has(String(dept)))
    ? [{ userId: String(userId), date, status, dept: String(dept || '') }] : []);
}
