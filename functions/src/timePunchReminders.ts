import {createHash, randomUUID} from 'node:crypto';
import type {DocumentReference, Firestore, QueryDocumentSnapshot} from 'firebase-admin/firestore';
import {getMessaging} from 'firebase-admin/messaging';
import {notificationEnabled} from './notificationPreferences.mjs';
import {punchDays} from './timePunch.js';

const slotTypes = {
  shiftStart: 'entry',
  breakStart: 'breakStart',
  breakEnd: 'breakEnd',
  shiftEnd: 'exit',
} as const;
const slotLabels = {
  entry: 'registrar a entrada',
  breakStart: 'iniciar o intervalo',
  breakEnd: 'voltar do intervalo',
  exit: 'registrar a saída',
};
const clock = new Intl.DateTimeFormat('pt-BR', {timeZone: 'America/Sao_Paulo', hourCycle: 'h23', hour: '2-digit', minute: '2-digit'});
const civilDay = /^\d{4}-\d{2}-\d{2}$/;
const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const tenantPath = /^artifacts\/comunica-salvador\/public\/data\/companies\/[^/]+$/;
type SlotType = keyof typeof slotLabels;
const recoveryMinutes = 3;
const maxFollowUpMinutes = 10;
const minuteMs = 60_000;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
type Receipt = {status: string; lease?: string; leaseUntil?: number; sent?: string[]; attempted?: number; accepted?: number; failed?: number};
type DueSlot = {uid: string; type: SlotType; workDate: string; scheduledAt: Date; shiftStartAt: Date};

export function duePunchSlots(schedule: FirebaseFirestore.DocumentData, currentMinute: Date): DueSlot[] {
  if (!['Presencial', 'Home Office'].includes(schedule.status) ||
      typeof schedule.userId !== 'string' || !schedule.userId || schedule.userId.includes('/') ||
      !hour.test(schedule.shiftStart) || !hour.test(schedule.shiftEnd) ||
      schedule.shiftStart === schedule.shiftEnd) return [];
  const start = schedule.startDate || schedule.date;
  const end = schedule.endDate || schedule.date || start;
  if (!civilDay.test(start) || !civilDay.test(end)) return [];

  const {today, previous} = punchDays(currentMinute);
  const time = clock.format(currentMinute);
  const overnight = schedule.shiftEnd < schedule.shiftStart;
  return Object.entries(slotTypes).flatMap(([field, type]) => {
    if (schedule[field] !== time) return [];
    if ((field === 'breakStart' || field === 'breakEnd') &&
        (!hour.test(schedule.breakStart) || !hour.test(schedule.breakEnd))) return [];
    const workDate = overnight && time < schedule.shiftStart ? previous : today;
    return start <= workDate && workDate <= end ? [{uid: schedule.userId, type, workDate, scheduledAt: currentMinute, shiftStartAt: new Date(workDate + 'T' + schedule.shiftStart + ':00-03:00')}] : [];
  });
}

// Recover skipped scheduler minutes, including at midnight. One bounded query
// per field instead of a query per minute. The date range also supports legacy rows.
export function reminderMinutes(minute: Date) {
  const rounded = Math.floor(minute.getTime() / minuteMs) * minuteMs;
  return Array.from({length: recoveryMinutes + maxFollowUpMinutes + 1}, (_, i) => new Date(rounded - i * minuteMs));
}

export function reminderPhases(age: number, followUp: number): string[] {
  const phases: string[] = [];
  if (age >= 0 && age <= recoveryMinutes) phases.push('initial');
  if ([5, 10].includes(followUp) && age >= followUp && age <= followUp + recoveryMinutes) phases.push('followup');
  return phases;
}

async function findDueSchedules(db: Firestore, minutes: Date[]) {
  const times = [...new Set(minutes.map(value => clock.format(value)))];
  const {today} = punchDays(minutes[0]);
  const {previous} = punchDays(minutes[minutes.length - 1]);
  const results = await Promise.allSettled(Object.keys(slotTypes).flatMap(field => {
    const startsAt = db.collectionGroup('schedules').where(field, 'in', times);
    return [
      startsAt.where('endDate', '>=', previous).where('startDate', '<=', today)
        .orderBy('endDate').orderBy('startDate').get(),
      startsAt.where('date', '>=', previous).where('date', '<=', today).orderBy('date').get(),
    ];
  }));
  const unique = new Map<string, QueryDocumentSnapshot>();
  for (const result of results) if (result.status === 'fulfilled') for (const row of result.value.docs) unique.set(row.ref.path, row);
  return {schedules: [...unique.values()], failed: results.some(result=>result.status==='rejected')};
}

async function dispatchSlot(db: Firestore, tenant: DocumentReference, slot: DueSlot, phase: string) {
  const {uid, type, workDate, scheduledAt, shiftStartAt} = slot;
  const employee = tenant.collection('timePilotUsers').doc(uid);
  const workStart = new Date(workDate + 'T00:00:00-03:00');
  const profile = (await tenant.collection('users').doc(uid).get()).data();
  if (!profile || profile.isDeveloper) return;
  const tokens = [...new Set<string>(Array.isArray(profile.pushTokens) ?
    profile.pushTokens.filter((token: unknown) => typeof token === 'string' && token.length > 0) : [])];
  const enabled = notificationEnabled(profile.notificationPreferences, 'point');
  // A prior overnight exit must not suppress the exit of today's shift.
  const from = new Date(shiftStartAt.getTime() - (type === 'entry' ? 120 * minuteMs : 0));
  const events = employee.collection('records').where('occurredAt', '>=', from).where('occurredAt', '<=', new Date());
  const receipt = employee.collection('reminders').doc('recent');
  // Reuse the point-record read guard. The diagnostic document never has an occurredAt
  // field and therefore never enters punch queries or payroll totals.
  const health = employee.collection('records').doc('_reminderDiagnostics');
  const baseKey = workDate + ':' + type;
  const key = baseKey + ':' + clock.format(scheduledAt).replace(':','') + ':' + phase;
  const eventId = 'point-' + hash(tenant.path + '/' + uid + '/' + key).slice(0, 32);
  const lease = randomUUID();
  const now = Date.now();
  const claimed = await db.runTransaction(async tx => {
    const [prior, diagnostics] = await Promise.all([tx.get(receipt), tx.get(health)]);
    const previous = prior.data() || {};
    const current: Receipt | undefined = previous[key];
    if ((phase === 'initial' && previous[baseKey] === true) || current?.status === 'sent' ||
        current?.status === 'registered' || (current?.leaseUntil || 0) > now) return null;
    const marks = await tx.get(events);
    const alreadyMarked = marks.docs.some(mark => mark.get('punchType') === type &&
        (mark.get('kind') === 'punch' || mark.get('status') === 'approved') &&
        (!mark.get('workStart') || mark.get('workStart').toMillis() === workStart.getTime()));
    const diagnosis = {date: workDate, type, phase, scheduledAt: scheduledAt.toISOString(), updatedAt: now};
    const status = alreadyMarked ? 'registered' : !enabled ? 'disabled' : !tokens.length ? 'no_device' : 'sending';
    const sent = current?.sent || [];
    const pending = tokens.filter(token => !sent.includes(hash(token)));
    if (status !== 'sending' || !pending.length) {
      const finalStatus = status === 'sending' ? 'sent' : status;
      tx.set(receipt, {...Object.fromEntries(Object.entries(previous).filter(([date]) => date.slice(0, 10) >= punchDays(scheduledAt).previous)),
        [key]: {status: finalStatus, sent, leaseUntil: 0}});
      tx.set(health, {...Object.fromEntries(Object.entries(diagnostics.data() || {}).filter(([date]) => date.slice(0, 10) >= punchDays(scheduledAt).previous)),
        [key]: {...diagnosis, status: finalStatus, accepted: sent.length, failed: 0}});
      return null;
    }
    tx.set(receipt, {...Object.fromEntries(Object.entries(previous).filter(([date]) => date.slice(0, 10) >= punchDays(scheduledAt).previous)),
      [key]: {status: 'sending', lease, leaseUntil: now + 90_000, sent}});
    return {pending, sent, diagnosis};
  });
  if (!claimed) return;
  const accepted = new Set(claimed.sent);
  let failed = 0;
  for (let index = 0; index < claimed.pending.length; index += 500) {
    const batch = claimed.pending.slice(index, index + 500);
    try {
      const result = await getMessaging().sendEachForMulticast({
        tokens: batch,
        notification: {title: 'Hora de bater o ponto', body: `${phase === 'followup' ? 'Ainda sem registro. ' : ''}Horário previsto: ${clock.format(scheduledAt)}. Hora de ${slotLabels[type]}.`},
        data: {type: 'time_punch_reminder', companyId: tenant.id, eventId},
        webpush: {
          headers: {Urgency: 'high', TTL: '300'},
          notification: {icon: '/pwa/icon-192.png', tag: eventId},
          fcmOptions: {link: 'https://comunica-info.web.app/?ponto=1'},
        },
        android: {priority: 'high', ttl: 300_000, notification: {tag: eventId, sound: 'default'}},
      });
      result.responses.forEach((item, i) => {
        if (item.success) accepted.add(hash(batch[i]));
        else failed++;
      });
    } catch { failed += batch.length; }
  }
  // Commit only after FCM accepts the request. Failed tokens remain retryable;
  // successful tokens are not sent a second time during recovery.
  await db.runTransaction(async tx => {
    const [latest, diagnostic] = await Promise.all([tx.get(receipt), tx.get(health)]);
    const data = latest.data() || {};
    if (data[key]?.lease !== lease) return;
    const status = failed ? 'retry' : 'sent';
    tx.set(receipt, {...data, [key]: {status, leaseUntil: 0, sent: [...accepted]}});
    tx.set(health, {...Object.fromEntries(Object.entries(diagnostic.data() || {}).filter(([date]) => date.slice(0, 10) >= punchDays(scheduledAt).previous)),
      [key]: {...claimed.diagnosis, updatedAt: Date.now(), status, accepted: accepted.size, failed}});
  });
}

export async function sendDuePunchReminders(db: Firestore, minute: Date) {
  const due = new Map<string, {tenant: DocumentReference; slots: Map<string, DueSlot>}>();
  const minutes = reminderMinutes(minute);
  const lookup = await findDueSchedules(db, minutes);
  for (const schedule of lookup.schedules) {
    const tenant = schedule.ref.parent.parent;
    if (!tenant || !tenantPath.test(tenant.path)) continue;
    const slots = minutes.flatMap(at => duePunchSlots(schedule.data(), at));
    if (!slots.length) continue;
    const entry = due.get(tenant.path) || {tenant, slots: new Map()};
    for (const slot of slots) { const key = JSON.stringify([slot.uid, slot.workDate, slot.type]);
      if (!entry.slots.has(key) || entry.slots.get(key)!.scheduledAt < slot.scheduledAt) entry.slots.set(key, slot); }
    due.set(tenant.path, entry);
  }
  let failed = lookup.failed;
  for (const {tenant, slots} of due.values()) {
    const [company, pilot, parameters] = await db.getAll(tenant, tenant.collection('timePilot').doc('config'), tenant.collection('timePilot').doc('parameters'));
    if (!company.exists || company.get('codeBlocked') === true || pilot.get('enabled') !== true) continue;
    const recipients = [...slots.values()].flatMap(slot => reminderPhases(Math.floor((minutes[0].getTime() - slot.scheduledAt.getTime()) / minuteMs), parameters.get('reminderFollowUp') || 0).map(phase => ({slot, phase})));
    for (let index = 0; index < recipients.length; index += 20) {
      const results = await Promise.allSettled(recipients.slice(index, index + 20).map(({slot,phase}) => dispatchSlot(db, tenant, slot, phase)));
      if (results.some(item => item.status === 'rejected')) failed = true;
    }
  }
  if (failed) throw new Error('Uma ou mais notificações de ponto falharam temporariamente.');
}
