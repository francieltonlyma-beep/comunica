// A range is defined by its two visible grid cells, never by hidden employees.
export function manualSelection(employees, dates, range) {
  if (!range) return [];
  const row = cell => employees.findIndex(person => String(person.id) === String(cell.userId));
  const a = row(range.anchor), b = row(range.end);
  const x = dates.indexOf(range.anchor.date), y = dates.indexOf(range.end.date);
  if ([a, b, x, y].some(index => index < 0)) return [];
  return employees.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap(person =>
    dates.slice(Math.min(x, y), Math.max(x, y) + 1).map(date => ({ userId: person.id, date })));
}

export const manualCellKey = ({ userId, date }) => userId + '|' + date;

export function applyManualSelection(previous, cells, status) {
  const next = { ...previous };
  for (const cell of cells) {
    const key = manualCellKey(cell);
    if (status) next[key] = { ...cell, status };
    else delete next[key];
  }
  return next;
}
