import { payrollClosedTime } from './payrollEmployeeParameters.js'
import { pointTimeBalance } from './timeBalanceTreatment.js'
import { careerUpcomingInterview } from './careerInterview.js'

export function settlement(record) {
  const totals = payrollClosedTime(record)
  if (!totals) return null
  const {bank,overtime,deficit} = pointTimeBalance(record)
  const amount = bank ?? (deficit || overtime) ?? totals.balance
  const label = bank !== null ? 'Banco de horas' : deficit ? 'Déficit a conferir' :
    overtime !== null ? 'Extras a conferir' : 'Saldo sem classificação'
  return label + ' · ' + (amount < 0 ? '−' : '') + Math.floor(Math.abs(amount)/60) + 'h ' +
    String(Math.abs(amount)%60).padStart(2,'0') + 'min'
}

export function nextToday(applications, day, now) {
  let next
  for (const application of applications) {
    const slot = careerUpcomingInterview(application,now)
    if (slot?.date === day && (!next || slot.time < next.time)) next = {time:slot.time,id:application.id}
  }
  return next
}

export function prioritize(items,allowed) {
  const modules = {'unread-messages':'inbox','overdue-conversations':'inbox','document-reads':'documents',
    'poll-responses':'polls','candidate-updates':'careers',interview:'careers',coverage:'scale',
    'overdue-services':'services','today-activities':'services','overdue-activities':'services','unassigned-services':'services'}
  const weight = {rose:3,amber:2,violet:1}
  return items.filter(item=>item && modules[item.id] && allowed(modules[item.id]))
    .sort((a,b)=>(weight[b.tone]||0)-(weight[a.tone]||0))
}
