import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, doc, FieldPath, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-comunica',
  firestore: { host: '127.0.0.1', port: 8088, rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
});
const base = 'artifacts/comunica-salvador/public/data/companies/tenant-vila';
const auth = (uid, companyId = 'tenant-vila') => env.authenticatedContext(uid, { companyId }).firestore();
const activity = db => doc(db, base, 'activities', 'activity-test');
const message = db => doc(db, base, 'messages', 'msg-activity');
const record = { source: 'standalone', status: 'pending', createdBy: 'author', assigneeIds: ['responsible'],
  departmentId: 'finance', collaborators: { invited: { status: 'invited' }, accepted: { status: 'accepted' }, declined: { status: 'declined' } } };

try {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, base), { name: 'Vila' });
    await Promise.all([
      ...['admin', 'author', 'responsible', 'invited', 'accepted', 'declined', 'outsider'].map(id =>
        setDoc(doc(db, base, 'users', id), { isAdmin: id === 'admin', depts: ['finance'] })),
      setDoc(activity(db), record),
      setDoc(message(db), { senderId: 'author', receiverId: 'responsible', participants: ['author', 'responsible'], activity: record }),
    ]);
  });
  for (const uid of ['admin', 'author', 'responsible', 'invited', 'accepted']) {
    await assertSucceeds(getDoc(activity(auth(uid))));
  }
  for (const uid of ['declined', 'outsider']) await assertFails(getDoc(activity(auth(uid))));
  await assertFails(getDoc(activity(auth('author', 'other-tenant'))));
  await assertFails(getDocs(collection(auth('author'), base, 'activities')));
  await assertFails(getDocs(query(collection(auth('outsider'), base, 'activities'), where('departmentId', '==', 'finance'))));
  await assertSucceeds(getDocs(collection(auth('admin'), base, 'activities')));
  await assertSucceeds(getDocs(query(collection(auth('author'), base, 'activities'), where('createdBy', '==', 'author'))));
  await assertSucceeds(getDocs(query(collection(auth('responsible'), base, 'activities'), where('assigneeIds', 'array-contains', 'responsible'))));
  for (const uid of ['invited', 'accepted', 'outsider']) {
    await assertSucceeds(getDocs(query(collection(auth(uid), base, 'activities'),
      where(new FieldPath('collaborators', uid, 'status'), 'in', ['invited', 'accepted']))));
  }
  await assertSucceeds(updateDoc(activity(auth('author')), { assigneeIds: ['outsider'] }));
  await assertFails(getDoc(activity(auth('responsible'))));
  await assertSucceeds(getDoc(activity(auth('outsider'))));
  await assertFails(getDoc(message(auth('outsider'))));
  await assertSucceeds(getDoc(message(auth('responsible'))));
  await assertSucceeds(updateDoc(message(auth('admin')), { 'activity.assigneeIds': ['author'] }));
  await assertFails(updateDoc(message(auth('admin')), { 'activity.assigneeIds': ['responsible'], content: 'changed' }));
  console.log('Activity audience rules passed.');
} finally {
  await env.cleanup();
}
