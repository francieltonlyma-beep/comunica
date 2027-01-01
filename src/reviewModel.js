export function indexAttendance(records, normalize) {
  const byUser = new Map();
  const legacy = new Map();
  for (const record of records) {
    const index = record.userId ? byUser : legacy;
    const key = record.userId ? String(record.userId) : normalize(record.userName);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(record);
  }
  return person => {
    const own = byUser.get(String(person.id)) || [];
    const previous = legacy.get(normalize(person.name));
    return previous ? own.concat(previous) : own;
  };
}

export function payrollReview(days, missed) {
  return {
    absences: days.filter(day => day.past && day.attendance.some(missed)).map(day => day.date),
    holidays: days.filter(day => day.holiday && day.planned.length).map(day => day.date),
  };
}

export function stageEntry(application, toMillis) {
  return toMillis(application.stageStart?.at) || toMillis(application.createdAt) || Number.MAX_SAFE_INTEGER;
}
