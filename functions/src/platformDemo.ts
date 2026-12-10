import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {getAuth} from 'firebase-admin/auth';
import type {DocumentReference, Firestore, Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {SUPPORT_UID} from './platformSupport';

type Identity = {uid: string; token: Record<string, unknown>};
const DEMO_DURATION_MS = 72 * 60 * 60 * 1000;
const APP_ID = 'comunica-salvador';
export const isPlatformDemoCompany = (companyId: string) => /^demo-[a-f0-9-]{36}$/.test(companyId);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const companies = (db: Firestore) => db.collection(`artifacts/${APP_ID}/public/data/companies`);
const visitorId = (companyId: string) => `visitor-${companyId}`;

function seedCompany(transaction: Transaction, company: DocumentReference, expiresAt: number, now: number) {
  transaction.create(company, {
    id: company.id,
    name: 'Laboratório do Comunica',
    platformLab: true,
    platformDemo: true,
    demoExpiresAt: expiresAt,
    createdAt: now,
  });
  for (const department of [
    {id: 'rh', name: 'Recursos Humanos', color: 'violet'},
    {id: 'operacao', name: 'Operação', color: 'blue'},
    {id: 'compras', name: 'Compras', color: 'emerald'},
  ]) {
    transaction.create(company.collection('departments').doc(department.id), department);
  }
  for (const employee of [
    {id: visitorId(company.id), name: 'Administrador', role: 'Administrador', depts: ['rh'], isAdmin: true},
    {id: `ana-${company.id}`, name: 'Ana Martins', role: 'Supervisora', depts: ['operacao'], isAdmin: false},
    {id: `rafael-${company.id}`, name: 'Rafael Lima', role: 'Comprador', depts: ['compras'], isAdmin: false},
  ]) {
    const profile = {...employee, companyId: company.id};
    transaction.create(company.collection('users').doc(employee.id), profile);
    transaction.create(company.collection('userDirectory').doc(employee.id), profile);
  }
  transaction.create(company.collection('settings').doc('integra-access'), {enabled: true, userIds: []});
  transaction.create(company.collection('announcements').doc('ann-demonstracao'), {
    id: 'ann-demonstracao',
    title: 'Boas-vindas à empresa de demonstração',
    content: 'Experimente publicar um comunicado, organizar a equipe ou iniciar uma solicitação de compra. Use somente dados fictícios.',
    category: 'Aviso Geral',
    author: 'Recursos Humanos',
    date: new Date(now).toLocaleDateString('pt-BR', {timeZone: 'America/Sao_Paulo'}),
    pinned: true,
    likes: 0,
    likedBy: [],
    comments: [],
  });
}

async function closeDemoCompany(db: Firestore, transaction: Transaction, companyId: unknown) {
  if (typeof companyId !== 'string' || !isPlatformDemoCompany(companyId)) return;
  const company = await transaction.get(companies(db).doc(companyId));
  if (company.get('platformDemo') !== true) return;
  transaction.update(company.ref, {codeBlocked: true});
  transaction.delete(company.ref.collection('users').doc(visitorId(companyId)));
}

export async function expirePlatformDemoLink(db: Firestore, now = Date.now()) {
  const link = db.doc('_platformDemo/current');
  await db.runTransaction(async transaction => {
    const current = await transaction.get(link);
    const expiresAt = current.get('expiresAt');
    if (typeof expiresAt !== 'number' || expiresAt > now) return;
    await closeDemoCompany(db, transaction, current.get('companyId'));
    transaction.delete(link);
  });
}

export async function assertDemoSession(db: Firestore, auth: Identity | undefined, now = Date.now()) {
  const companyId = String(auth?.token.companyId || '');
  if (!isPlatformDemoCompany(companyId)) return;
  const company = await companies(db).doc(companyId).get();
  if (auth?.uid !== visitorId(companyId) || company.get('platformDemo') !== true ||
      company.get('codeBlocked') === true || !(Number(company.get('demoExpiresAt')) > now)) {
    throw new HttpsError('permission-denied', 'A demonstração expirou ou foi revogada.');
  }
}

export async function accessPlatformDemo(
  db: Firestore,
  auth: Identity | undefined,
  action: unknown,
  token: unknown,
  now = Date.now(),
) {
  const invitation = db.doc('_platformDemo/current');
  if (action === 'visit' || action === 'open') {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      throw new HttpsError('invalid-argument', 'Link de demonstração inválido.');
    }
    const tokenDigest = digest(token);
    const open = action === 'open';
    const newCompanyId = open ? `demo-${randomUUID()}` : '';
    const {expiresAt, companyId} = await db.runTransaction(async transaction => {
      const current = await transaction.get(invitation);
      const expiresAt = current.get('expiresAt');
      if (current.get('digest') !== tokenDigest || typeof expiresAt !== 'number' || expiresAt <= now) {
        throw new HttpsError('permission-denied', 'Este link expirou ou foi revogado.');
      }
      const companyId = current.get('companyId') || newCompanyId;
      if (open && !current.get('companyId')) {
        seedCompany(transaction, companies(db).doc(companyId), expiresAt, now);
        transaction.update(invitation, {companyId});
      }
      return {expiresAt, companyId};
    });
    const result = {expiresAt, remainingMs: expiresAt - now};
    if (!open) return result;
    const uid = visitorId(companyId);
    return {...result, sessionToken: await getAuth().createCustomToken(uid, {companyId, isAdmin: true, isDeveloper: false})};
  }

  if (auth?.uid !== SUPPORT_UID || auth.token.isDeveloper !== true) {
    throw new HttpsError('permission-denied', 'Somente o suporte pode gerenciar links de demonstração.');
  }
  if (action !== 'status' && action !== 'create' && action !== 'revoke') {
    throw new HttpsError('invalid-argument', 'Ação de demonstração inválida.');
  }

  const support = db.doc(`_platformSupport/${SUPPORT_UID}`);
  const newToken = action === 'create' ? randomBytes(32).toString('hex') : '';
  return db.runTransaction(async transaction => {
    const [authorization, current] = await transaction.getAll(support, invitation);
    if (authorization.get('enabled') !== true || authorization.get('appId') !== APP_ID) {
      throw new HttpsError('permission-denied', 'Acesso de suporte desativado.');
    }
    if (action === 'status') {
      const expiresAt = current.get('expiresAt');
      return {expiresAt: typeof expiresAt === 'number' && expiresAt > now ? expiresAt : null};
    }
    await closeDemoCompany(db, transaction, current.get('companyId'));
    if (action === 'revoke') {
      transaction.delete(invitation);
      return {expiresAt: null};
    }
    const expiresAt = now + DEMO_DURATION_MS;
    transaction.set(invitation, {digest: digest(newToken), expiresAt});
    return {expiresAt, token: newToken};
  });
}
