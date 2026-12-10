import {createHash, randomBytes} from 'node:crypto';
import type {Firestore} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {SUPPORT_UID} from './platformSupport';

const DEMO_DURATION_MS = 72 * 60 * 60 * 1000;
const APP_ID = 'comunica-salvador';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export async function accessPlatformDemo(
  db: Firestore,
  auth: {uid: string; token: Record<string, unknown>} | undefined,
  action: unknown,
  token: unknown,
  now = Date.now(),
) {
  const invitation = db.doc('_platformDemo/current');
  if (action === 'visit') {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      throw new HttpsError('invalid-argument', 'Link de demonstração inválido.');
    }
    const current = await invitation.get();
    const expiresAt = current.get('expiresAt');
    if (current.get('digest') !== digest(token) || typeof expiresAt !== 'number' || expiresAt <= now) {
      throw new HttpsError('permission-denied', 'Este link expirou ou foi revogado.');
    }
    return {expiresAt, remainingMs: expiresAt - now};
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
    const authorization = await transaction.get(support);
    if (authorization.get('enabled') !== true || authorization.get('appId') !== APP_ID) {
      throw new HttpsError('permission-denied', 'Acesso de suporte desativado.');
    }
    if (action === 'revoke') {
      transaction.delete(invitation);
      return {expiresAt: null};
    }
    if (action === 'create') {
      const expiresAt = now + DEMO_DURATION_MS;
      transaction.set(invitation, {digest: digest(newToken), expiresAt});
      return {expiresAt, token: newToken};
    }
    const current = await transaction.get(invitation);
    const expiresAt = current.get('expiresAt');
    return {expiresAt: typeof expiresAt === 'number' && expiresAt > now ? expiresAt : null};
  });
}
