export function nextAttendanceChange(records, now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const date = now.getDate();
  const day = [year, String(month + 1).padStart(2,'0'), String(date).padStart(2,'0')].join('-');
  let next = new Date(year, month, date + 1).getTime();
  for (const row of records) {
    if (row.startDate > day || row.endDate < day || !row.startTime) continue;
    for (const clock of [row.startTime, row.endTime]) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) continue;
      const [hours, minutes] = clock.split(':').map(Number);
      const at = new Date(year, month, date, hours, minutes).getTime();
      if (at > now.getTime()) next = Math.min(next, at);
    }
  }
  return next;
}
