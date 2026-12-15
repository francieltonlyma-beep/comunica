export function dimension(volume, minutes, duration, utilization) {
  return Math.ceil(volume * minutes * 100 / (duration * utilization))
}

export function rotation(count, work, rest, length) {
  const cycle = work + rest
  return Array.from({length:count}, (_, person) =>
    Array.from({length}, (_, day) => (day + Math.floor(person*cycle/count)) % cycle < work))
}

export function coverageRows(days, extra = 0) {
  return days.flatMap(day => (day.coverage || day).rules.flatMap(rule =>
    rule.segments.map(segment => {
      const target = Math.max(0, rule.minimum + extra)
      return {date:day.date, department:rule.department, ...segment, target,
        uncertain:Boolean(rule.unknown || rule.configurationMissing || rule.closedConflict),
        difference:segment.available-target}
    })))
}

export function missingHours(rows) {
  const minute = time => Number(time.split(':')[0])*60+Number(time.split(':')[1])
  return rows.reduce((sum,row)=>sum + (row.uncertain ? 0 :
    Math.max(0,-row.difference)*((minute(row.end)||1440)-minute(row.start))),0)/60
}
