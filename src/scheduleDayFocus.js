const clock = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || '')
  ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  : null;

export function coverageDayFocus(date, rule, segment = null) {
  return { date, department: rule.department, start: segment?.start || rule.start || '', end: segment?.end || rule.end || '' };
}

export function rowsForCoverageFocus(rows, focus, getEnd = row => row.shiftEnd) {
  if (!focus) return rows;
  const from = clock(focus.start), to = clock(focus.end);
  return rows.filter(row => {
    if (row.date !== focus.date || String(row.dept) !== String(focus.department)) return false;
    if (from == null || to == null || to <= from || !['Presencial', 'Home Office'].includes(row.status)) return true;
    const start = clock(row.shiftStart), end = clock(getEnd(row));
    // Off-duty and unknown shifts are kept as possible corrections.
    return start == null || end == null || end === start || (start < to && (end < start ? end + 1440 : end) > from);
  });
}
