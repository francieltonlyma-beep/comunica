import {createHash} from 'node:crypto';
import {FieldValue, Firestore} from 'firebase-admin/firestore';
import {CallableRequest, HttpsError} from 'firebase-functions/v2/https';
import {generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse} from '@simplewebauthn/server';

import {automaticPunchType, punchDays} from './timePunch.js';
import {confirmPunchLocation, readPunchAreas} from './timePunchLocation.js';

const origins = new Set(['https://comunica-info.web.app', 'https://comunica-info.firebaseapp.com']);
const lifetime = 120000;
const contingencyReasons = new Set(['device', 'location', 'other']);

export async function timeDevice(db: Firestore, request: CallableRequest) {
  const {auth, data} = request;
  const uid = auth?.uid;
  const company = auth?.token.companyId;
  const origin = request.rawRequest.get('origin') || '';
  if (!uid || uid === 'platform-support-francielton' || auth?.token.isDeveloper === true ||
      typeof company !== 'string' || !company || company.includes('/') || company !== data?.company) {
    throw new HttpsError('permission-denied', 'Acesse com sua conta da empresa.');
  }
  const contingency = data?.action === 'contingency';
  const normalPunch = data?.action === 'record' || contingency;
  if (contingency && !contingencyReasons.has(data.reason)) {
    throw new HttpsError('invalid-argument', 'Informe o motivo da contingência.');
  }
  if (!normalPunch && !origins.has(origin)) throw new HttpsError('failed-precondition', 'Abra o ponto no endereço oficial do Comunica.');
  const rpID = normalPunch ? '' : new URL(origin).hostname;
  const tenant = db.doc('artifacts/comunica-salvador/public/data/companies/' + company);
  const owner = createHash('sha256').update(JSON.stringify([company, uid, rpID])).digest('hex');
  const state = db.collection('_timeDeviceKeys').doc(owner);
  const user = tenant.collection('timePilotUsers').doc(uid);
  const records = user.collection('records');
  if (normalPunch && (typeof data.requestId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(data.requestId))) {
    throw new HttpsError('invalid-argument', 'Identificador da batida inválido.');
  }
  const record = normalPunch ? records.doc(data.requestId) : records.doc();
  return db.runTransaction(async tx => {
    const [org, profile, pilot, policy] = await tx.getAll(tenant, tenant.collection('users').doc(uid),
      tenant.collection('timePilot').doc('config'), tenant.collection('timePilot').doc('parameters'));
    if (!org.exists || org.get('codeBlocked') === true || !profile.exists || pilot.get('enabled') !== true) {
      throw new HttpsError('permission-denied', 'Registro de ponto indisponível nesta empresa.');
    }

    // Use the already authenticated tenant endpoint to save policy. The
    // Firestore ruleset is at its compiled-size limit; no new read/write grants.
    if (data?.action === 'savePolicy') {
      if (profile.get('isAdmin') !== true || (org.get('demoExpiresAt') ?? Number.MAX_SAFE_INTEGER) <= Date.now()) {
        throw new HttpsError('permission-denied', 'Somente administradores ativos podem alterar parâmetros do ponto.');
      }
      const normalized = (value: FirebaseFirestore.DocumentData) => ({
        adjustmentDays: value.adjustmentDays ?? 0, reasonLength: value.reasonLength ?? 4,
        deviceVerification: value.deviceVerification !== false,
        reminderFollowUp: value.reminderFollowUp ?? 0, attendanceTolerance: value.attendanceTolerance ?? 0,
      });
      const next = data.next;
      const expected = data.expected;
      if (!next || !expected || !Number.isInteger(next.adjustmentDays) || next.adjustmentDays < 0 || next.adjustmentDays > 365 ||
          !Number.isInteger(next.reasonLength) || next.reasonLength < 4 || next.reasonLength > 500 ||
          typeof next.deviceVerification !== 'boolean' || ![0, 5, 10].includes(next.reminderFollowUp) ||
          !Number.isInteger(next.attendanceTolerance) || next.attendanceTolerance < 0 || next.attendanceTolerance > 30) {
        throw new HttpsError('invalid-argument', 'Confira os parâmetros de ponto.');
      }
      if (JSON.stringify(normalized(policy.data() || {})) !== JSON.stringify(normalized(expected))) {
        throw new HttpsError('aborted', 'Os parâmetros mudaram. Revise os valores atuais.');
      }
      tx.set(tenant.collection('timePilot').doc('parameters'), {...normalized(next), updatedAt: FieldValue.serverTimestamp(), updatedBy: uid});
      return {saved: true};
    }

    const requiresDevice = policy.get('deviceVerification') !== false;

    async function writePunch(verified: boolean) {
      // Serialize regular and verified writes for this employee, including a first punch on an empty day.
      await tx.get(user);
      if (!verified) {
        const previous = await tx.get(record);
        if (previous.exists) {
          if (previous.get('kind') === 'punch') return {recordId: record.id, punchType: previous.get('punchType'),
            ...(previous.get('verification') === 'contingency' ? {contingency: true} : {})};
          throw new HttpsError('already-exists', 'Já existe um registro com esse identificador.');
        }
        if (requiresDevice && !contingency) {
          throw new HttpsError('failed-precondition', 'Confirme a biometria ou o desbloqueio do aparelho para bater o ponto. Atualize o Comunica se essa opção não aparecer.');
        }
      }
      // The alternative is explicitly identified, never represented as verified.
      // Keep the actual server time and original punch even when verification is unavailable.
      if (!contingency) confirmPunchLocation(data.position, await readPunchAreas(tx, tenant, uid!, profile.data() || {}));
      const now = new Date();
      const {previousStart} = punchDays(now);
      const history = await tx.get(records.where('occurredAt', '>=', previousStart).orderBy('occurredAt'));
      // A correction remains an audit row but only the latest authorized
      // correction for an original participates in automatic punch sequencing.
      const approved = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      const originals = new Map(history.docs.filter(item => item.get('kind') === 'punch').map(item => [item.id, item]));
      for (const item of history.docs) {
        const originalId = item.get('replacesId');
        if (typeof originalId !== 'string' || item.get('kind') !== 'adjustment' || item.get('status') !== 'approved') continue;
        const original = originals.get(originalId);
        if (!original || original.get('punchType') !== item.get('punchType')) continue;
        const previous = approved.get(originalId);
        const reviewed = item.get('reviewedAt')?.toMillis() || 0;
        const prior = previous?.get('reviewedAt')?.toMillis() || 0;
        if (!previous || reviewed > prior || (reviewed === prior && item.id > previous.id)) approved.set(originalId, item);
      }
      const marks = history.docs.flatMap(item => {
        if (item.get('kind') === 'punch' && approved.has(item.id)) return [];
        if (item.get('replacesId') && approved.get(item.get('replacesId'))?.id !== item.id) return [];
        if (item.get('kind') === 'punch') return [{at: item.get('occurredAt').toDate(), type: item.get('punchType') || 'entry'}];
        if (item.get('kind') === 'adjustment' && item.get('status') === 'approved') return [{at: item.get('occurredAt').toDate(), type: item.get('punchType')}];
        return [];
      });
      const schedules = marks.length ? (await tx.get(tenant.collection('schedules').where('userId', '==', uid)
        .select('date', 'startDate', 'endDate', 'status', 'shiftStart', 'shiftEnd', 'breakStart', 'breakEnd', 'updatedAt', 'createdAt')))
        .docs.map(item => item.data()) : [];
      const punchType = automaticPunchType(now, marks, schedules);
      tx.set(user, {lastPunchId: record.id}, {merge: true});
      tx.create(record, {kind: 'punch', punchType, ...(verified ? {verification: 'webauthn'} : contingency ? {
          verification: 'contingency', contingencyReason: data.reason,
        } : {}),
        createdAt: FieldValue.serverTimestamp(), occurredAt: FieldValue.serverTimestamp()});
      return {recordId: record.id, punchType, ...(contingency ? {contingency: true} : {})};
    }

    if (normalPunch) return writePunch(false);
    if (!requiresDevice) {
      throw new HttpsError('permission-denied', 'Verificação pelo aparelho indisponível nesta empresa.');
    }
    const existing = await tx.get(state);
    const key = existing.data()?.credential;
    if (data.action === 'revoke') {
      tx.delete(state);
      return {revoked: true};
    }
    if (data.action === 'begin') {
      const mode = key ? 'authenticate' : 'register';
      const options = key ? await generateAuthenticationOptions({
        rpID, allowCredentials: [{id: key.id, transports: ['internal']}], userVerification: 'required', timeout: lifetime,
      }) : await generateRegistrationOptions({
        rpID, rpName: 'Comunica Gestão', userID: new Uint8Array(Buffer.from(owner, 'hex')),
        userName: String(profile.get('name') || uid), timeout: lifetime, attestationType: 'none',
        authenticatorSelection: {authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required'},
      });
      tx.set(state, {pending: {challenge: options.challenge, mode, expires: Date.now() + lifetime}}, {merge: true});
      return {mode, options};
    }
    if (data.action !== 'finish') throw new HttpsError('invalid-argument', 'Operação desconhecida.');
    const pending = existing.data()?.pending;
    if (!pending || pending.expires <= Date.now()) throw new HttpsError('failed-precondition', 'Pedido expirado. Inicie novamente.');
    const checks = {expectedOrigin: origin, expectedRPID: rpID, expectedChallenge: pending.challenge, requireUserVerification: true};
    let counter: number;
    let enrollment;
    try {
      if (pending.mode === 'register' && !key) {
        const result = await verifyRegistrationResponse({...checks, response: data.response});
        if (!result.verified || !result.registrationInfo) throw new Error();
        enrollment = result.registrationInfo.credential;
        counter = enrollment.counter;
      } else {
        if (pending.mode !== 'authenticate' || !key || data.response?.id !== key.id) throw new Error();
        const result = await verifyAuthenticationResponse({...checks, response: data.response, credential: {
          id: key.id, counter: key.counter, publicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64url')),
        }});
        if (!result.verified) throw new Error();
        counter = result.authenticationInfo.newCounter;
      }
    } catch {
      throw new HttpsError('failed-precondition', 'A verificação do aparelho não foi confirmada.');
    }
    if (enrollment) {
      let punch;
      let locationError;
      if (data.recordRegistration === true) {
        try {
          punch = await writePunch(true);
        } catch (error) {
          if (!(error instanceof HttpsError) || error.code !== 'failed-precondition') throw error;
          locationError = error.message;
        }
      }
      tx.set(state, {credential: {id: enrollment.id, publicKey: Buffer.from(enrollment.publicKey).toString('base64url'), counter}});
      return {registered: true, ...punch, ...(locationError && {locationError})};
    }
    const punch = await writePunch(true);
    tx.update(state, {'credential.counter': counter, pending: FieldValue.delete()});
    return punch;
  });
}
