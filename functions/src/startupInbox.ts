import { FieldPath, Filter, Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { SUPPORT_UID } from './platformSupport';

type InboxCounts = {
  unread: number; open: number; overdue: number;
  activities: { active: number; today: number; overdue: number };
  services: { active: number; overdue: number; unassigned: number };
};
type InboxRecord = {
  threadId?: string; senderId?: string; receiverId?: string; participants?: string[];
  read?: boolean; readBy?: string[]; archivedBy?: string[]; date?: string; timestamp?: number;
  dueDate?: string; initialDueDate?: string; completedAt?: number;
  activity?: { status?: string; dueDate?: string };
  serviceRequest?: boolean; serviceStatus?: string; serviceDecision?: string; serviceAssigneeId?: string;
};

function timestamp(message: InboxRecord) {
  if (typeof message.timestamp === 'number') return message.timestamp;
  const [date, time = '00:00'] = String(message.date || '').replace(' às ', ' ').split(' ');
  const [day, month, year] = date.split('/');
  return Date.parse(`${year}-${month}-${day}T${time}`) || 0;
}

type ActivityStatus = { status?: string; dueDate?: string };

export function summarizeStartupInbox(
  messages: InboxRecord[], uid: string, today: string, activities: ActivityStatus[] = [],
): InboxCounts {
  const threads = new Map<string, { latest: InboxRecord; first: InboxRecord; metadata?: InboxRecord; member: boolean; unread: boolean; service: boolean }>();
  const counts = {
    unread: 0, open: 0, overdue: 0,
    activities: { active: 0, today: 0, overdue: 0 },
    services: { active: 0, overdue: 0, unassigned: 0 },
  };
  const countActivity = (activity: ActivityStatus) => {
    if (activity.status === 'resolved') return;
    counts.activities.active++;
    if (activity.dueDate === today) counts.activities.today++;
    if (activity.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(activity.dueDate) && activity.dueDate < today) counts.activities.overdue++;
  };
  activities.forEach(countActivity);
  for (const message of messages) {
    const participants = message.threadId ? (message.participants || []) : [message.senderId, message.receiverId];
    const threadId = message.threadId || `legacy-${[message.senderId, message.receiverId].sort().join('-')}`;
    const thread = threads.get(threadId) || { latest: message, first: message, member: false, unread: false, service: false };
    if (message.activity) countActivity(message.activity);
    if (timestamp(message) < timestamp(thread.first)) thread.first = message;
    thread.service ||= message.serviceRequest === true;
    if (timestamp(message) > timestamp(thread.latest)) thread.latest = message;
    if ((message.dueDate || message.completedAt || message.initialDueDate) &&
        (!thread.metadata || timestamp(message) < timestamp(thread.metadata))) thread.metadata = message;
    const member = participants.includes(uid);
    thread.member ||= member;
    const readBy = message.threadId ? (message.readBy || []) : message.read ? participants : [message.senderId];
    thread.unread ||= member && !readBy.includes(uid);
    threads.set(threadId, thread);
  }
  for (const thread of threads.values()) {
    if (thread.unread && !(thread.latest.archivedBy || []).includes(uid)) counts.unread++;
    if (thread.member && !thread.metadata?.completedAt) {
      counts.open++;
      if (thread.metadata?.dueDate && thread.metadata.dueDate < today) counts.overdue++;
    }
    if (thread.service) {
      const request = { ...thread.first, ...thread.metadata };
      if (request.completedAt || request.serviceStatus === 'rejected' || request.serviceDecision === 'rejected') continue;
      counts.services.active++;
      if (!request.serviceAssigneeId) counts.services.unassigned++;
      if (request.dueDate && request.dueDate < today) counts.services.overdue++;
    }
  }
  return counts;
}

export async function loadStartupInbox(db: Firestore, auth: { uid: string; token: Record<string, unknown> } | undefined) {
  if (!auth) throw new HttpsError('unauthenticated', 'Entre novamente no Comunica.');
  const { uid, token } = auth;
  const companyId = typeof token.companyId === 'string' ? token.companyId : '';
  if (token.isDeveloper === true || uid === SUPPORT_UID || !/^[a-zA-Z0-9_-]+$/.test(companyId)) {
    throw new HttpsError('permission-denied', 'Acesso à empresa indisponível.');
  }
  const company = db.doc(`artifacts/comunica-salvador/public/data/companies/${companyId}`);
  const [tenant, profile] = await db.getAll(company, company.collection('users').doc(uid));
  if (!tenant.exists || tenant.get('codeBlocked') === true || !profile.exists) {
    throw new HttpsError('permission-denied', 'Acesso à empresa indisponível.');
  }
  const messages = company.collection('messages').where(Filter.or(
    Filter.where('participants', 'array-contains', uid),
    Filter.where('senderId', '==', uid),
    Filter.where('receiverId', '==', uid),
  )).select('threadId', 'senderId', 'receiverId', 'participants', 'read', 'readBy', 'archivedBy',
    'date', 'timestamp', 'dueDate', 'initialDueDate', 'completedAt',
    'activity.status', 'activity.dueDate', 'serviceRequest', 'serviceStatus', 'serviceDecision', 'serviceAssigneeId');
  const activityCollection = company.collection('activities');
  const scopedActivities = profile.get('isAdmin') === true ? activityCollection : activityCollection.where(Filter.or(
    Filter.where('createdBy', '==', uid),
    Filter.where('assigneeIds', 'array-contains', uid),
    Filter.where(new FieldPath('collaborators', uid, 'status'), 'in', ['invited', 'accepted']),
  ));
  const [messageSnapshot, activitySnapshot] = await Promise.all([messages.get(), scopedActivities.select('status', 'dueDate').get()]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format();
  return summarizeStartupInbox(messageSnapshot.docs.map(message => message.data()), uid, today,
    activitySnapshot.docs.map(activity => activity.data()));
}
