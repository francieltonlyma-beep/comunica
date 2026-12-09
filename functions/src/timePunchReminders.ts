import {createHash} from 'node:crypto';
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
type DueSlot = {uid: string; type: SlotType; workDate: string; scheduledAt: Date};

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
    return start <= workDate && workDate <= end ? [{uid: schedule.userId, type, workDate, scheduledAt: currentMinute}] : [];
  });
}

async function findDueSchedules(db: Firestore, minute: Date) {
  const time = clock.format(minute);
  const {today, previous} = punchDays(minute);
  const results = await Promise.all(Object.keys(slotTypes).flatMap(field => {
    const startsAt = db.collectionGroup('schedules').where(field, '==', time);
    return [
      startsAt.where('endDate', '>=', previous).where('startDate', '<=', today)
        .orderBy('endDate').orderBy('startDate').get(),
      startsAt.where('date', 'in', [previous, today]).get(),
    ];
  }));
  const unique = new Map<string, QueryDocumentSnapshot>();
  for (const result of results) for (const row of result.docs) unique.set(row.ref.path, row);
  return [...unique.values()];
}

async function dispatchSlot(db: Firestore, tenant: DocumentReference, slot: DueSlot) {
  const {uid, type, workDate, scheduledAt} = slot;
  const user = tenant.collection('users').doc(uid);
  const employee = tenant.collection('timePilotUsers').doc(uid);
  const workStart = new Date(workDate + 'T00:00:00-03:00');
  const profile = (await user.get()).data();
  if (!profile || profile.isDeveloper || !notificationEnabled(profile.notificationPreferences, 'point')) return;
  const tokens = [...new Set<string>(Array.isArray(profile.pushTokens) ?
    profile.pushTokens.filter((token: unknown) => typeof token === 'string' && token.length > 0) : [])];
  if (!tokens.length) return;

  const events = employee.collection('records').where('occurredAt', '>=', workStart).where('occurredAt', '<=', new Date());
  const receipt = employee.collection('reminders').doc('recent');
  const key = workDate + ':' + type;
  const eventId = 'point-' + createHash('sha256').update(tenant.path + '/' + uid + '/' + key).digest('hex').slice(0, 32);
  const claimed = await db.runTransaction(async tx => {
    const previous = (await tx.get(receipt)).data() || {};
    if (previous[key]) return false;
    const marks = await tx.get(events);
    if (marks.docs.some(mark => mark.get('punchType') === type &&
        (mark.get('kind') === 'punch' || (mark.get('status') === 'approved' &&
          (!mark.get('workStart') || mark.get('workStart').toMillis() === workStart.getTime()))))) return false;
    tx.set(receipt, {...Object.fromEntries(Object.entries(previous).filter(([date]) => date.slice(0, 10) >= punchDays(scheduledAt).previous)),
      [key]: true});
    return true;
  });
  if (!claimed) return;

  let success = 0;
  try {
    for (let index = 0; index < tokens.length; index += 500) {
      const result = await getMessaging().sendEachForMulticast({
        tokens: tokens.slice(index, index + 500),
        notification: {title: 'Hora de bater o ponto', body: `São ${clock.format(scheduledAt)}. Hora de ${slotLabels[type]}.`},
        data: {type: 'time_punch_reminder', companyId: tenant.id, eventId},
        webpush: {
          headers: {Urgency: 'high', TTL: '300'},
          notification: {icon: '/pwa/icon-192.png', tag: eventId},
          fcmOptions: {link: 'https://comunica-info.web.app/?ponto=1'},
        },
        android: {priority: 'high', ttl: 300_000, notification: {tag: eventId, sound: 'default'}},
      });
      success += result.successCount;
      if (result.responses.some(item => !item.success && ['messaging/internal-error', 'messaging/server-unavailable'].includes(item.error?.code || ''))) {
        throw new Error('Temporary error sending a point reminder');
      }
    }
  } catch (error) {
    if (!success) await db.runTransaction(async tx => {
      const latest = (await tx.get(receipt)).data() || {};
      delete latest[key];
      tx.set(receipt, latest);
    });
    throw error;
  }
}

export async function sendDuePunchReminders(db: Firestore, minute: Date) {
  const due = new Map<string, {tenant: DocumentReference; slots: Map<string, DueSlot>}>();
  for (const schedule of await findDueSchedules(db, minute)) {
    const tenant = schedule.ref.parent.parent;
    if (!tenant || !tenantPath.test(tenant.path)) continue;
    const slots = duePunchSlots(schedule.data(), minute);
    if (!slots.length) continue;
    const entry = due.get(tenant.path) || {tenant, slots: new Map()};
    for (const slot of slots) entry.slots.set(JSON.stringify([slot.uid, slot.workDate, slot.type]), slot);
    due.set(tenant.path, entry);
  }
  let failed = false;
  for (const {tenant, slots} of due.values()) {
    const [company, pilot] = await db.getAll(tenant, tenant.collection('timePilot').doc('config'));
    if (!company.exists || company.get('codeBlocked') === true || pilot.get('enabled') !== true) continue;
    const recipients = [...slots.values()];
    for (let index = 0; index < recipients.length; index += 20) {
      const results = await Promise.allSettled(recipients.slice(index, index + 20).map(slot => dispatchSlot(db, tenant, slot)));
      if (results.some(item => item.status === 'rejected')) failed = true;
    }
  }
  if (failed) throw new Error('Uma ou mais notificações de ponto falharam temporariamente.');
}
