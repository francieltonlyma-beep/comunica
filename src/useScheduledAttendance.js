import { useMemo } from 'react';

// Select only timely Folga/Ausente records. Do not mutate the source array or
// records; when there are overlapping records, the existing last-record rule applies.
export function scheduledAttendanceFor(absences, todayStr, attendanceTime) {
  const active = new Map();
  for (const row of absences) {
    if (!['Folga', 'Ausente'].includes(row.status) || !row.startTime || !row.endTime ||
        !(row.startDate <= todayStr && todayStr <= row.endDate) ||
        (row.startDate === todayStr && attendanceTime < row.startTime) ||
        (row.endDate === todayStr && attendanceTime >= row.endTime)) continue;
    active.set(String(row.userId), row);
  }
  return active;
}

// Preserve the original cache/dependency boundary in a small React hook,
// separate from the workspace's event handlers and ref lifetimes.
export function useScheduledAttendance(absences, todayStr, attendanceTime) {
  return useMemo(() => scheduledAttendanceFor(absences, todayStr, attendanceTime), [absences, todayStr, attendanceTime]);
}
