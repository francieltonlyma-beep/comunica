/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

import {setGlobalOptions} from "firebase-functions";
import {onDocumentCreated, onDocumentDeleted, onDocumentUpdated} from "firebase-functions/v2/firestore";
import {onCall as callable, HttpsError, type CallableOptions, type CallableRequest} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {defineSecret} from "firebase-functions/params";
import {initializeApp} from "firebase-admin/app";
import {FieldValue, getFirestore} from "firebase-admin/firestore";
import {getAuth} from "firebase-admin/auth";
import {getMessaging} from "firebase-admin/messaging";
import {getStorage} from "firebase-admin/storage";
import {privateCredentials, credentialKey, hashPin} from "./privateCredentials";
import {publicDirectoryProfile} from './userDirectory';
import {registerEmployee, checkCapacity} from './employeeRegistration';
import {manageEmployeeIdentifiers} from './employeeIdentifiers';
import {archiveEmployeeCard, employeeHistoryDossier, removeEmployeeAccess} from './employeeRemoval';
import {SUPPORT_UID, verifyPlatformSupport} from './platformSupport';
import {registerPlatformPushToken, getSupportNotificationTokens} from './platformSupportPush';
import {listAccessibleDocuments} from './documents';
import {listPublicVacancies, saveCandidateProfile, getCandidateApplication, getCandidateProfile, withdrawCandidateApplication, deleteCandidateAccount, extendApplicationRetention, purgeExpiredApplications, initializeApplicationRetention, submitApplication, uploadCandidateResume, downloadCandidateResume, refreshCandidateFit, isHumanResourcesProfile, careerInternalReview} from './careers';
import {randomUUID} from 'node:crypto';
import {getPublicCompany, submitPublicReport, getPublicReportStatus, listPrivateReports, updatePrivateReport, deletePrivateReport, deleteConfirmedTestReport} from './whistleblowing';
import {managePlatformLab} from './platformLab';
import {accessPlatformDemo, assertDemoSession, expirePlatformDemoLink, isPlatformDemoCompany} from './platformDemo';
import {maintainPlatformRecord} from './platformRecordMaintenance';
import {getPlatformCompanyHealth} from './platformCompanyHealth';
import {refreshPlatformStorageInventory} from './platformStorageInventory';
import {resolveInboxAttachment} from './inboxAttachmentRead';
import {submitSalesLead} from './salesLeads';
import {saveCoverageSettings} from './scheduleCoverage';
import {isServiceOpeningMessage, isServiceRequestRecipient, canSeeSectorPost, notificationEnabled, notificationTab} from './notificationPreferences.mjs';
import {buildPendingReminders} from './pendingReminders.mjs';
import {conversationGuests} from './conversationGuests';
import {approvePurchaseQuoteGroup} from './purchaseQuoteApproval';
import {loadStartupInbox} from './startupInbox';

// Start writing functions
// https://firebase.google.com/docs/functions/typescript

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
setGlobalOptions({ maxInstances: 10 });

initializeApp();

function onCall<T = any, R = unknown>(options: CallableOptions<T>, handler: (request: CallableRequest<T>) => R) {
  return callable(options, async request => {
    if (isPlatformDemoCompany(String(request.auth?.token.companyId || ''))) {
      await assertDemoSession(getFirestore(), request.auth);
    }
    return handler(request);
  });
}

const storagePathFromFileRecord = (file: unknown) => {
  if (!file || typeof file !== 'object') return '';
  const record = file as Record<string, unknown>;
  const explicitPath = String(record.storagePath || '');
  if (explicitPath.startsWith('companies/')) return explicitPath;
  const downloadUrl = String(record.data || record.url || '');
  const firebasePath = downloadUrl.match(/\/o\/([^?]+)/);
  if (firebasePath?.[1]) {
    try {
      const decoded = decodeURIComponent(firebasePath[1]);
      return decoded.startsWith('companies/') ? decoded : '';
    } catch {
      return '';
    }
  }
  return '';
};

const careerIdentity = (auth: {uid: string; token: Record<string, unknown>} | undefined) => auth ? {
  uid: auth.uid,
  email: String(auth.token.email || ''),
  email_verified: auth.token.email_verified === true,
  token: auth.token,
} : undefined;

export const listCareerVacancies = onCall({invoker: 'public', maxInstances: 2}, async request =>
  listPublicVacancies(request.data?.companyId));

export const saveCareerProfile = onCall({invoker: 'public', maxInstances: 2}, async request =>
  saveCandidateProfile(careerIdentity(request.auth), request.data || {}));

export const getCareerProfile = onCall({invoker: 'public', maxInstances: 2}, async request =>
  getCandidateProfile(careerIdentity(request.auth)));

export const getCareerApplication = onCall({invoker: 'public', maxInstances: 2}, async request =>
  getCandidateApplication(careerIdentity(request.auth), request.data || {}));

export const withdrawCareerApplication = onCall({invoker: 'public', maxInstances: 2}, async request =>
  withdrawCandidateApplication(careerIdentity(request.auth), request.data || {}));

export const deleteCareerCandidateAccount = onCall({invoker: 'public', maxInstances: 2}, async request =>
  deleteCandidateAccount(careerIdentity(request.auth)));

export const extendCareerApplicationRetention = onCall({invoker: 'public', maxInstances: 2}, async request =>
  extendApplicationRetention(careerIdentity(request.auth), request.data || {}));

export const purgeExpiredCareerApplications = onCall({invoker: 'public', maxInstances: 2}, async request =>
  purgeExpiredApplications(careerIdentity(request.auth), request.data || {}));

export const initializeCareerRetention = onCall({invoker: 'public', maxInstances: 2}, async request =>
  initializeApplicationRetention(careerIdentity(request.auth), request.data || {}));

export const submitCareerApplication = onCall({invoker: 'public', maxInstances: 2}, async request =>
  submitApplication(careerIdentity(request.auth), request.data || {}));

export const uploadCareerResume = onCall({invoker: 'public', maxInstances: 2}, async request =>
  uploadCandidateResume(careerIdentity(request.auth), request.data || {}));

export const downloadCareerResume = onCall({invoker: 'public', maxInstances: 2}, async request =>
  downloadCandidateResume(careerIdentity(request.auth), request.data || {}));

export const manageCareerInternalReview = onCall({invoker: 'public', maxInstances: 5}, async request =>
  careerInternalReview(careerIdentity(request.auth), request.data || {}));

export const refreshCareerFit = onCall({invoker: 'public', maxInstances: 2}, async request =>
  refreshCandidateFit(careerIdentity(request.auth), request.data || {}));

export const listCompanyDocuments = onCall({invoker: 'public', maxInstances: 5}, async request =>
  listAccessibleDocuments(request.auth as {uid: string; token: Record<string, unknown>} | undefined, request.data?.companyId));

export const getWhistleblowingCompany = onCall({invoker: 'public', maxInstances: 3}, async request =>
  getPublicCompany(request.data?.companyId));

export const submitWhistleblowingReport = onCall({invoker: 'public', maxInstances: 3}, async request =>
  submitPublicReport(request.data || {}, String(request.rawRequest.ip || '')));

export const getWhistleblowingStatus = onCall({invoker: 'public', maxInstances: 3}, async request =>
  getPublicReportStatus(request.data || {}));

export const listWhistleblowingReports = onCall({invoker: 'public', maxInstances: 3}, async request =>
  listPrivateReports(request.auth as {uid: string; token: Record<string, unknown>} | undefined, request.data?.companyId));

export const updateWhistleblowingReport = onCall({invoker: 'public', maxInstances: 3}, async request =>
  updatePrivateReport(request.auth as {uid: string; token: Record<string, unknown>} | undefined, request.data || {}));

export const deleteWhistleblowingReport = onCall({invoker: 'public', maxInstances: 3}, async request =>
  deletePrivateReport(request.auth as {uid: string; token: Record<string, unknown>} | undefined, request.data || {}));

export const deleteConfirmedWhistleblowingTest = onCall({invoker: 'public', maxInstances: 1}, async request =>
  deleteConfirmedTestReport(request.auth as {uid: string; token: Record<string, unknown>} | undefined, request.data || {}));

export const platformLab = onCall({invoker: 'public', maxInstances: 1, concurrency: 1, timeoutSeconds: 300}, async request =>
  managePlatformLab(request.auth, request.data?.action));

export const platformDemo = callable({invoker: 'public', maxInstances: 3, timeoutSeconds: 15}, request =>
  accessPlatformDemo(getFirestore(), request.auth, request.data?.action, request.data?.token));

export const expirePlatformDemo = onSchedule({schedule: 'every 10 minutes', maxInstances: 1}, () =>
  expirePlatformDemoLink(getFirestore()));

export const platformRecordMaintenance = onCall({invoker: 'public', maxInstances: 1}, async request =>
  maintainPlatformRecord(getFirestore(), request.auth, request.data || {}));

export const platformStorageInventory = onSchedule({schedule: '15 3 * * *', timeZone: 'America/Sao_Paulo', maxInstances: 1, timeoutSeconds: 540}, async () => {
  await refreshPlatformStorageInventory();
});

export const platformCompanyHealth = onCall({invoker: 'public', maxInstances: 1}, async request =>
  getPlatformCompanyHealth(
    getFirestore(),
    request.auth as {uid: string; token: Record<string, unknown>} | undefined,
    request.data?.forceRefresh === true,
  ));

export const submitPlatformSalesContact = onCall({invoker: 'public', maxInstances: 2}, async request => {
  const database = getFirestore();
  const result = await submitSalesLead(database, request.data || {}, String(request.rawRequest.ip || ''));
  if (result.leadId) {
    try {
      const tokens = await getSupportNotificationTokens(database, 'comunica-salvador', [SUPPORT_UID], 'public-sales-contact');
      if (tokens.length) await getMessaging().sendEachForMulticast({
        tokens,
        notification: {title: 'Novo contato comercial', body: `${String(request.data?.companyName || 'Uma empresa').slice(0, 80)} quer conhecer o Comunica.`},
        data: {type: 'sales_lead', leadId: result.leadId},
        android: {priority: 'high'},
      });
    } catch (error) {
      console.error('Contato comercial salvo, mas a notificação ao suporte falhou.', error);
    }
  }
  return result;
});

export const getStartupInbox = onCall({invoker: 'public', timeoutSeconds: 15}, request =>
  loadStartupInbox(getFirestore(), request.auth));

export const manageConversationGuests = onCall({invoker: 'public', maxInstances: 3}, async request =>
  conversationGuests(getFirestore(), request.auth, request.data || {}));

export const createConversation = onCall({invoker: 'public', maxInstances: 10}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente para abrir uma conversa.');
  const appId = String(request.data?.appId || '');
  const isDeveloper = request.auth.token.isDeveloper === true;
  const companyId = String(request.auth.token.companyId || (isDeveloper ? request.data?.companyId : '') || '');
  const message = request.data?.message && typeof request.data.message === 'object' ? request.data.message as Record<string, unknown> : null;
  const participants = Array.isArray(message?.participants) ? [...new Set(message.participants.map(String))] : [];
  const messageId = String(message?.id || '');
  const threadId = String(message?.threadId || '');
  const subject = String(message?.subject || '').trim();
  const content = String(message?.content || '').trim();
  if (isPlatformDemoCompany(companyId) && participants.includes(SUPPORT_UID)) {
    throw new HttpsError('permission-denied', 'O suporte real não recebe conversas da demonstração.');
  }
  const isServiceRequest = message?.serviceRequest === true;
  const serviceCategoryId = String(message?.serviceCategoryId || '');
  const servicePriority = String(message?.servicePriority || 'normal');
  const serviceAssigneeId = participants.includes(String(message?.serviceAssigneeId || '')) ? String(message?.serviceAssigneeId || '') : '';
  const allowedServiceCategories = new Set(['people', 'technology', 'maintenance', 'uniforms', 'schedule', 'documents', 'purchases', 'improvement']);
  const allowedServicePriorities = new Set(['normal', 'important', 'urgent']);
  if (appId !== 'comunica-salvador' || !/^[a-zA-Z0-9_-]+$/.test(companyId) ||
      !/^msg-[a-zA-Z0-9_-]+$/.test(messageId) || !/^thread-[a-zA-Z0-9_-]+$/.test(threadId) ||
      subject.length < 1 || subject.length > 180 || participants.length < 2 || participants.length > 25 ||
      !participants.includes(request.auth.uid) || String(message?.senderId || '') !== request.auth.uid ||
      (!content && !message?.attachment) || content.length > 12000 ||
      (message?.attachments !== undefined && (!Array.isArray(message.attachments) || message.attachments.length > 10)) ||
      (isServiceRequest && (!allowedServiceCategories.has(serviceCategoryId) || !allowedServicePriorities.has(servicePriority) || message?.serviceStatus !== (message?.serviceRequiresApproval === true ? 'approval' : 'open')))) {
    throw new HttpsError('invalid-argument', 'Confira o assunto, os participantes e a mensagem.');
  }
  const validatedMessage: Record<string, unknown> = {
    ...(message as Record<string, unknown>),
    ...(isServiceRequest ? {
      serviceRequest: true,
      serviceCategoryId,
      serviceCategory: String(message?.serviceCategory || '').slice(0, 80),
      servicePriority,
      servicePriorityLabel: String(message?.servicePriorityLabel || '').slice(0, 30),
      serviceRequiresApproval: message?.serviceRequiresApproval === true,
      serviceDecision: '',
      serviceDecisionBy: '',
      serviceDecisionAt: null,
      serviceStatus: message?.serviceRequiresApproval === true ? 'approval' : 'open',
      serviceRequestedAt: Number(message?.serviceRequestedAt || Date.now()),
      serviceSlaDays: Math.min(30, Math.max(1, Number(message?.serviceSlaDays || 3))),
      serviceExtraDetail: String(message?.serviceExtraDetail || '').slice(0, 1000),
      serviceAssigneeId,
      serviceAssigneeName: serviceAssigneeId ? String(message?.serviceAssigneeName || '').slice(0, 120) : '',
      serviceStartedAt: null,
      serviceWaitingSince: null,
    } : {}),
  };

  const database = getFirestore();
  const companyRef = database.doc(`artifacts/${appId}/public/data/companies/${companyId}`);
  const [companySnapshot, existingMessages, serviceCatalogSnapshot] = await Promise.all([
    companyRef.get(),
    companyRef.collection('messages').select('threadId', 'ticketNumber').get(),
    companyRef.collection('settings').doc('service-catalog').get(),
  ]);
  if (!companySnapshot.exists) throw new HttpsError('not-found', 'Empresa não encontrada.');
  if (isServiceRequest && serviceCatalogSnapshot.exists) {
    const configuredItems = Array.isArray(serviceCatalogSnapshot.data()?.items) ? serviceCatalogSnapshot.data()!.items as Array<Record<string, unknown>> : [];
    const configuredCategory = configuredItems.find(item => String(item?.id || '') === serviceCategoryId);
    if (configuredCategory?.active === false) throw new HttpsError('failed-precondition', 'Este serviço está indisponível no catálogo da empresa.');
    if (configuredCategory) {
      const requiresApproval = typeof configuredCategory.requiresApproval === 'boolean'
        ? configuredCategory.requiresApproval
        : message?.serviceRequiresApproval === true;
      validatedMessage.serviceRequiresApproval = requiresApproval;
      validatedMessage.serviceStatus = requiresApproval ? 'approval' : 'open';
      validatedMessage.serviceSlaDays = Math.min(30, Math.max(1, Number(configuredCategory.slaDays || validatedMessage.serviceSlaDays || 3)));
    }
  }
  const knownThreads = new Set<string>();
  let highestTicket = 0;
  existingMessages.docs.forEach(item => {
    const data = item.data();
    if (data.threadId) knownThreads.add(String(data.threadId));
    highestTicket = Math.max(highestTicket, Number(data.ticketNumber || 0));
  });
  const baseline = Math.max(knownThreads.size, highestTicket);
  const counterRef = companyRef.collection('settings').doc('ticket-counter');
  const requestRef = companyRef.collection('conversationTickets').doc(threadId);
  const messageRef = companyRef.collection('messages').doc(messageId);
  const auditRef = companyRef.collection('auditLogs').doc();
  const now = Date.now();
  const ticketNumber = await database.runTransaction(async transaction => {
    const requestSnapshot = await transaction.get(requestRef);
    if (requestSnapshot.exists) {
      const existingTicket = Number(requestSnapshot.data()?.ticketNumber || 0);
      if (existingTicket > 0) return existingTicket;
    }
    const counterSnapshot = await transaction.get(counterRef);
    const next = Math.max(Number(counterSnapshot.data()?.lastNumber || 0), baseline) + 1;
    transaction.set(counterRef, {lastNumber: next, updatedAt: now}, {merge: true});
    transaction.create(requestRef, {ticketNumber: next, messageId, createdAt: now, createdBy: request.auth!.uid});
    transaction.create(messageRef, {...validatedMessage, ticketNumber: next, timestamp: Number(validatedMessage.timestamp || now)});
    transaction.create(auditRef, {
      actorId: request.auth!.uid,
      actorName: String(validatedMessage.senderName || request.auth!.token.name || 'Colaborador'),
      actorRole: String(request.auth!.token.role || 'Colaborador'),
      action: 'conversation.created',
      collection: 'messages',
      documentId: messageId,
      fields: ['ticketNumber', 'subject', 'participants', 'dueDate', ...(isServiceRequest ? ['serviceCategory', 'servicePriority', 'serviceStatus'] : [])],
      ticketNumber: next,
      timestamp: now,
    });
    return next;
  });
  return {created: true, ticketNumber};
});

const googleGenAiApiKey = defineSecret("GOOGLE_GENAI_API_KEY");

type CompanyRecord = {id: string; name?: string; code?: string};
type UserRecord = Record<string, unknown> & {id: string; name?: string; pin?: string; isAdmin?: boolean; isDeveloper?: boolean; role?: string};

const getCompanyByCode = async (appId: string, rawCode: string) => {
  const code = rawCode.trim().toUpperCase();
  if (appId !== 'comunica-salvador' || !code) throw new HttpsError("invalid-argument", "Empresa inválida.");
  const snapshot = await getFirestore().collection(`artifacts/${appId}/public/data/companies`).where("code", "==", code).limit(1).get();
  if (snapshot.empty) throw new HttpsError("not-found", "Empresa não encontrada.");
  const item = snapshot.docs[0];
  if (item.data().codeBlocked === true) {
    throw new HttpsError("failed-precondition", "Acesso não autorizado. Por favor, contate o suporte da plataforma.");
  }
  return {id: item.id, ...item.data()} as CompanyRecord;
};

const safeUserProfile = (user: UserRecord, companyId: string) => {
  const {pin: _pin, pushTokens: _pushTokens, ...profile} = user;
  return {...profile, companyId};
};

const validatePrivatePin = async (appId: string, companyId: string, userId: string, providedPin: unknown) => {
  const credentials = privateCredentials(getFirestore());
  const scope = {appId, companyId, userId};
  if (!await credentials.migrateLegacy(scope)) return false;
  const result = await credentials.verify(scope, String(providedPin || ""));
  if (result === 'locked') throw new HttpsError('resource-exhausted', 'Muitas tentativas. Aguarde 30 segundos e tente novamente.');
  return result === 'ok';
};

// Staged integration: do not deploy separately from the remaining PIN flows.
export const changeOwnPin = onCall({invoker: "public"}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Entre novamente para alterar seu PIN.");
  const appId = String(request.data?.appId || "");
  const companyId = String(request.auth.token.companyId || "");
  const userId = request.auth.uid;
  const currentPin = String(request.data?.currentPin || "");
  const newPin = String(request.data?.newPin || "");
  if (appId !== "comunica-salvador" || !companyId || !/^\d{4,6}$/.test(currentPin) || !/^\d{4,6}$/.test(newPin)) {
    throw new HttpsError("invalid-argument", "Confira os dados e o formato do PIN.");
  }
  const database = getFirestore();
  const credentials = privateCredentials(database);
  const scope = {appId, companyId, userId};
  if (!await credentials.migrateLegacy(scope)) {
    throw new HttpsError("permission-denied", "Não foi possível alterar o PIN. Confira o PIN atual ou aguarde e tente novamente.");
  }
  const now = Date.now();
  const companyPath = `artifacts/${appId}/public/data/companies/${companyId}`;
  const changeResult = await credentials.change(scope, currentPin, newPin, {
    profileRef: database.doc(`${companyPath}/users/${userId}`),
    profileData: {mustChangePin: false, pinChangedAt: now, updatedAt: now},
    auditRef: database.collection(`${companyPath}/auditLogs`).doc(),
    auditData: {
      actorId: userId,
      actorName: String(request.auth.token.name || 'Colaborador'),
      action: 'security.pin_changed',
      collection: 'users',
      documentId: userId,
      fields: ['pinChangedAt'],
      timestamp: now,
    },
  });
  if (changeResult === 'locked') throw new HttpsError('resource-exhausted', 'Muitas tentativas. Aguarde 30 segundos e tente novamente.');
  if (changeResult === 'conflict') throw new HttpsError('aborted', 'O PIN foi alterado em outra tentativa. Entre novamente.');
  if (changeResult !== 'changed') throw new HttpsError('permission-denied', 'O PIN atual informado não confere.');
  return {changed: true};
});

const capacityError = () => new HttpsError('resource-exhausted', 'Limite de usuários atingido. Solicite mais vagas ao suporte.');
export const companyUserCapacity = onCall({invoker: 'public'}, async request => {
  if (request.auth?.uid !== SUPPORT_UID || request.auth.token.isDeveloper !== true)
    throw new HttpsError('permission-denied', 'Exclusivo do suporte.');
  const {companyId, limit, appId} = request.data || {};
  if (appId !== 'comunica-salvador' || typeof companyId !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(companyId)
      || (limit != null && (!Number.isSafeInteger(limit) || limit < 0)))
    throw new HttpsError('invalid-argument', 'Confira a empresa e a quantidade.');
  const db = getFirestore();
  return db.runTransaction(async tx => {
    const support = await tx.get(db.collection('_platformSupport').doc(SUPPORT_UID));
    if (support.get('enabled') !== true || support.get('appId') !== appId)
      throw new HttpsError('permission-denied', 'Suporte inativo.');
    const company = db.doc('artifacts/'+appId+'/public/data/companies/'+companyId);
    if (!(await tx.get(company)).exists) throw new HttpsError('not-found', 'Empresa não encontrada.');
    const ref = db.collection('_companyCapacity').doc(companyId);
    const prior = (await tx.get(ref)).get('limit') ?? null;
    const used = (await tx.get(company.collection('users').select())).size;
    if (limit !== undefined && limit !== prior) {
      if (request.data.previous !== prior) throw new HttpsError('aborted','Limite alterado. Consulte novamente.');
      const change = {limit, prior, used, by: SUPPORT_UID, at: Date.now()};
      tx.set(ref, change);
      tx.create(ref.collection('history').doc(), change);
    }
    return {used, limit: limit === undefined ? prior : limit};
  });
});

export const createEmployee = onCall({invoker: 'public'}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente.');
  const appId = String(request.data?.appId || '');
  const companyId = String(request.auth.token.companyId || '');
  const userId = String(request.data?.userId || '');
  if (appId !== 'comunica-salvador' || !request.data?.profile || typeof request.data.profile !== 'object') {
    throw new HttpsError('invalid-argument', 'Cadastro invalido.');
  }
  try {
    return await registerEmployee(getFirestore(), appId, companyId, request.auth.uid, userId,
      request.data.profile, String(request.data?.pin || ''));
  } catch (error) {
    if (error instanceof Error && error.message === 'user-limit') throw capacityError();
    throw new HttpsError('failed-precondition', 'Cadastro nao confirmado. Confira os dados, a permissao ou se ja existe.');
  }
});

type BulkEmployeeInput = {name?: unknown; department?: unknown; role?: unknown};

// Keeps imports consistent even when the spreadsheet uses different accents, spacing
// or capitalisation from the records already stored by the company.
const normalizeImportText = (value: unknown) => String(value || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

const importDocumentId = (prefix: string, value: string) => {
  const slug = normalizeImportText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 110);
  return `${prefix}-${slug || 'registro'}-${randomUUID().slice(0, 8)}`;
};

/**
 * Restricted, server-side personnel import. This deliberately does not use the
 * client Firestore rules: a spreadsheet import creates a user, their presence
 * record and their private PIN credential as one controlled operation.
 */
export const bulkImportEmployees = onCall({invoker: 'public', maxInstances: 1}, async request => {
  if (!request.auth || request.auth.uid !== SUPPORT_UID || request.auth.token.isDeveloper !== true) {
    throw new HttpsError('permission-denied', 'A importação é exclusiva do suporte da plataforma.');
  }
  const appId = String(request.data?.appId || '');
  const companyId = String(request.data?.companyId || '');
  const companyCode = String(request.data?.companyCode || '').trim().toUpperCase();
  const defaultPin = String(request.data?.defaultPin || '');
  const entries = Array.isArray(request.data?.employees) ? request.data.employees as BulkEmployeeInput[] : [];
  if (appId !== 'comunica-salvador' || !/^[a-zA-Z0-9_-]+$/.test(companyId) ||
      !/^[A-Z0-9-]{4,30}$/.test(companyCode) || !/^\d{4,6}$/.test(defaultPin) || !entries.length || entries.length > 200) {
    throw new HttpsError('invalid-argument', 'Confira a empresa, os colaboradores e o PIN provisório.');
  }

  const database = getFirestore();
  const support = await database.doc(`_platformSupport/${SUPPORT_UID}`).get();
  if (!support.exists || support.data()?.enabled !== true || support.data()?.appId !== appId) {
    throw new HttpsError('permission-denied', 'Acesso de suporte não autorizado.');
  }

  const companyRef = database.doc(`artifacts/${appId}/public/data/companies/${companyId}`);
  const [companySnapshot, usersSnapshot, departmentsSnapshot, rolesSnapshot] = await Promise.all([
    companyRef.get(),
    companyRef.collection('users').get(),
    companyRef.collection('departments').get(),
    companyRef.collection('roles').get(),
  ]);
  if (!companySnapshot.exists || String(companySnapshot.data()?.code || '').trim().toUpperCase() !== companyCode) {
    throw new HttpsError('not-found', 'Empresa não encontrada para esse código.');
  }

  const employees: Array<{name: string; department: string; role: string}> = [];
  const duplicateRows = new Set<string>();
  for (const entry of entries) {
    const name = String(entry?.name || '').trim().replace(/\s+/g, ' ');
    const department = String(entry?.department || '').trim().replace(/\s+/g, ' ');
    const role = String(entry?.role || '').trim().replace(/\s+/g, ' ');
    if (!name || !department || !role || name.length > 250 || department.length > 120 || role.length > 250) {
      throw new HttpsError('invalid-argument', 'A planilha contém uma linha com nome, setor ou cargo inválido.');
    }
    const key = normalizeImportText(name);
    if (duplicateRows.has(key)) continue;
    duplicateRows.add(key);
    employees.push({name, department, role});
  }
  if (!employees.length) throw new HttpsError('invalid-argument', 'Não há colaboradores válidos para importar.');

  const existingNames = new Set(usersSnapshot.docs.map(item => normalizeImportText(item.data().name)));
  const departmentsByName = new Map(departmentsSnapshot.docs.map(item => [normalizeImportText(item.data().name), item.id]));
  const rolesByName = new Map<string, {id: string; name: string; depts: string[]; created?: boolean}>();
  for (const item of rolesSnapshot.docs) {
    const role = item.data();
    const name = normalizeImportText(role.name);
    if (!name || role.mergedIntoRoleId) continue;
    const depts = Array.isArray(role.depts) ? role.depts.filter(Boolean) : [];
    if (!depts.length && role.dept) depts.push(role.dept);
    if ((rolesByName.get(name)?.depts.length ?? -1) < depts.length) {
      rolesByName.set(name, {id: item.id, name: role.name, depts});
    }
  }
  const now = Date.now();
  const docs: Array<{ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown>; update?: boolean}> = [];
  const changedRoles = new Set<string>();
  const importedUsers: string[] = [];
  let skippedExisting = 0;
  let createdDepartments = 0;
  let createdRoles = 0;

  for (const employee of employees) {
    const nameKey = normalizeImportText(employee.name);
    if (existingNames.has(nameKey)) {
      skippedExisting += 1;
      continue;
    }
    existingNames.add(nameKey);
    const departmentKey = normalizeImportText(employee.department);
    let departmentId = departmentsByName.get(departmentKey);
    if (!departmentId) {
      const id = importDocumentId('dept-import', employee.department);
      departmentId = id;
      departmentsByName.set(departmentKey, departmentId);
      docs.push({ref: companyRef.collection('departments').doc(id), data: {id, name: employee.department, color: '#2563eb'}});
      createdDepartments += 1;
    }
    const roleKey = normalizeImportText(employee.role);
    let role = rolesByName.get(roleKey);
    if (!role) {
      role = {id: importDocumentId('role-import', employee.role), name: employee.role, depts: [departmentId], created: true};
      changedRoles.add(roleKey);
      rolesByName.set(roleKey, role);
      createdRoles += 1;
    } else if (!role.depts.includes(departmentId)) {
      role.depts.push(departmentId);
      changedRoles.add(roleKey);
    }
    const userId = `user-${randomUUID()}`;
    const user = {id: userId, name: employee.name, role: role.name, avatar: '', birthDate: '', hireDate: '',
      emergencyName: '', emergencyPhone: '', emergencyRelationship: '', prodGroup: '', companyId, depts: [departmentId],
      isAdmin: false, isDeveloper: false, isEmployee: true, mustChangePin: true, createdAt: now, updatedAt: now};
    const presence = {id: `pres-${userId}`, userId, name: employee.name, dept: departmentId, status: 'Presencial', notes: ''};
    const credential = {...hashPin(defaultPin), failures: 0, windowStart: now, lockedUntil: 0, revision: 1};
    docs.push({ref: companyRef.collection('users').doc(userId), data: user});
    docs.push({ref: companyRef.collection('userDirectory').doc(userId), data: publicDirectoryProfile(user)});
    docs.push({ref: companyRef.collection('presence').doc(presence.id), data: presence});
    docs.push({ref: database.collection('_privateCredentials').doc(credentialKey({appId, companyId, userId})), data: credential});
    importedUsers.push(userId);
  }

  const roleWrites = [...changedRoles].map(key => {
    const {id, name, depts, created} = rolesByName.get(key)!;
    const ref = companyRef.collection('roles').doc(id);
    return created ? {ref, data: {id, name, depts, dept: depts[0]}} : {ref, data: {depts: FieldValue.arrayUnion(...depts)}, update: true};
  });
  const writes = [...roleWrites, ...docs];
  try {
    await database.runTransaction(async tx => {
      await checkCapacity(tx, companyRef, importedUsers.length);
      for (const item of writes) {
        if (item.update) tx.update(item.ref, item.data);
        else tx.create(item.ref, item.data);
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'user-limit') throw capacityError();
    throw error;
  }
  return {imported: importedUsers.length, skippedExisting, createdDepartments, createdRoles};
});

export const removeEmployee = onCall({invoker: 'public'}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente.');
  const appId = String(request.data?.appId || '');
  const targetId = String(request.data?.userId || '');
  const isDeveloper = request.auth.uid === SUPPORT_UID && request.auth.token.isDeveloper === true;
  const companyId = isDeveloper
    ? String(request.data?.companyId || '')
    : String(request.auth.token.companyId || '');
  const actor = {uid: request.auth.uid, companyId: String(request.auth.token.companyId || ''), isDeveloper};
  const mode = request.data?.mode || 'offboard';
  try {
    if (mode === 'dossier') return await employeeHistoryDossier(getFirestore(), appId, companyId, targetId, actor);
    if (mode === 'archive') return await archiveEmployeeCard(getFirestore(), appId, companyId, targetId, actor, String(request.data?.exportedFormat || ''));
    if (mode !== 'offboard') throw new Error('Invalid mode');
    const revision = request.data?.expectedUpdatedAt;
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) throw new Error('Invalid revision');
    const result = await removeEmployeeAccess(getFirestore(), appId, companyId, targetId, actor,
      String(request.data?.effective || ''), revision);
    return {removed: true, ...result};
  } catch {
    throw new HttpsError('failed-precondition', 'Não foi possível concluir a ação. Confira as permissões, a data e a equipe atual.');
  }
});

export const resetEmployeePin = onCall({invoker: "public"}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente.');
  const appId = String(request.data?.appId || '');
  const companyId = String(request.auth.token.companyId || '');
  const userId = String(request.data?.userId || '');
  const newPin = String(request.data?.newPin || '');
  if (appId !== 'comunica-salvador' || !/^[a-zA-Z0-9_-]+$/.test(companyId) ||
      !/^[a-zA-Z0-9_-]+$/.test(userId) || !/^\d{4}$/.test(newPin)) {
    throw new HttpsError('invalid-argument', 'Confira o colaborador e o PIN de quatro digitos.');
  }
  const changed = await privateCredentials(getFirestore()).resetByCompanyAdmin(
    {appId, companyId, userId}, companyId, request.auth.uid, newPin);
  if (!changed) throw new HttpsError('permission-denied', 'Nao foi possivel redefinir o PIN deste colaborador.');
  await getFirestore().doc(`artifacts/${appId}/public/data/companies/${companyId}/users/${userId}`).update({
    mustChangePin: true,
    updatedAt: Date.now(),
  });
  return {changed: true};
});

const createSession = async (company: CompanyRecord, user: UserRecord, developer = false) => {
  const claims = {
    companyId: company.id,
    isAdmin: Boolean(user.isAdmin) || developer,
    isDeveloper: developer || Boolean(user.isDeveloper),
  };
  const token = await getAuth().createCustomToken(user.id, claims);
  return {token, company, user: safeUserProfile({...user, ...(developer ? {isDeveloper: true, isEmployee: false, isAdmin: true, role: "Suporte da Plataforma"} : {})}, company.id)};
};

export const refreshUploadSession = onCall({invoker: 'public', maxInstances: 5}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente para enviar arquivos.');
  const appId = String(request.data?.appId || '');
  const companyId = String(request.data?.companyId || '');
  const folder = String(request.data?.folder || '');
  const fileName = String(request.data?.fileName || '');
  const uploadSize = Number(request.data?.size || 0);
  const uploadContentType = String(request.data?.contentType || '').trim().toLowerCase();
  const messageId = String(request.data?.messageId || '');
  const allowedFolders = ['documents', 'attachments', 'inbox-attachments', 'avatars', 'images', 'whistleblowing-poster'];
  if (folder === 'inbox-attachments' && (!/^msg-[a-zA-Z0-9_-]+$/.test(messageId) || uploadSize > 5 * 1024 * 1024)) {
    throw new HttpsError('invalid-argument', 'Anexo de conversa inválido ou maior que 5 MB.');
  }
  if (appId !== 'comunica-salvador' || !/^[a-zA-Z0-9_-]+$/.test(companyId) ||
      !allowedFolders.includes(folder) || !/^[a-zA-Z0-9._-]{1,220}$/.test(fileName) ||
      !Number.isSafeInteger(uploadSize) || uploadSize <= 0) {
    throw new HttpsError('invalid-argument', 'Empresa inválida para o envio.');
  }
  const imageFolder = ['avatars', 'images', 'whistleblowing-poster'].includes(folder);
  const allowedBusinessTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ]);
  const validImage = imageFolder && uploadSize <= 25 * 1024 * 1024 && uploadContentType.startsWith('image/');
  const validBusinessFile = !imageFolder && uploadSize <= 50 * 1024 * 1024 && (
    uploadContentType.startsWith('image/') || uploadContentType.startsWith('audio/') ||
    uploadContentType.startsWith('video/') || uploadContentType.startsWith('text/') ||
    allowedBusinessTypes.has(uploadContentType)
  );
  if (!validImage && !validBusinessFile) {
    throw new HttpsError('invalid-argument', 'O tipo ou o tamanho deste arquivo não é permitido.');
  }
  const database = getFirestore();
  const companyDocument = await database.doc(`artifacts/${appId}/public/data/companies/${companyId}`).get();
  if (!companyDocument.exists) throw new HttpsError('not-found', 'Empresa não encontrada.');
  if (companyDocument.data()?.codeBlocked === true) throw new HttpsError('permission-denied', 'Acesso à empresa bloqueado.');

  const purchaseId = String(request.data?.purchaseId || '');
  let purchaseParticipants: unknown[] = [];
  let purchaseRequesterId = '';
  if (purchaseId) {
    if (folder !== 'attachments' || !/^[a-zA-Z0-9_-]+$/.test(purchaseId)) {
      throw new HttpsError('invalid-argument', 'Compra inválida para o anexo.');
    }
    const purchase = await database.doc(`artifacts/${appId}/public/data/companies/${companyId}/purchaseRequests/${purchaseId}`).get();
    if (!purchase.exists) throw new HttpsError('not-found', 'Compra não encontrada.');
    purchaseParticipants = Array.isArray(purchase.data()?.participantIds) ? purchase.data()!.participantIds : [];
    purchaseRequesterId = String(purchase.data()?.requesterId || '');
  }

  if (request.auth.uid === SUPPORT_UID) {
    const support = await database.doc(`_platformSupport/${SUPPORT_UID}`).get();
    if (!support.exists || support.data()?.enabled !== true || support.data()?.appId !== appId) {
      throw new HttpsError('permission-denied', 'Acesso de suporte não autorizado.');
    }
    return {token: await getAuth().createCustomToken(SUPPORT_UID, {
      companyId, isAdmin: true, isDeveloper: true,
      uploadAuthorized: true, uploadCompanyId: companyId, uploadFolder: folder, uploadFileName: fileName,
      uploadSize, uploadContentType, uploadPurchaseId: purchaseId, uploadMessageId: messageId,
    })};
  }

  if (request.auth.token.isDeveloper === true || String(request.auth.token.companyId || '') !== companyId) {
    throw new HttpsError('permission-denied', 'Acesso à empresa não autorizado.');
  }
  const profile = await database.doc(`artifacts/${appId}/public/data/companies/${companyId}/users/${request.auth.uid}`).get();
  if (!profile.exists || profile.data()?.terminationDate) throw new HttpsError('permission-denied', 'Colaborador não encontrado nesta empresa.');
  const profileData = profile.data() || {};
  const isAdmin = profileData.isAdmin === true;
  if (purchaseId && !isAdmin && purchaseRequesterId !== request.auth.uid && !purchaseParticipants.includes(request.auth.uid)) {
    throw new HttpsError('permission-denied','Você não participa desta compra.');
  }
  if (!isAdmin && !['attachments', 'inbox-attachments', 'images'].includes(folder)) {
    throw new HttpsError('permission-denied', 'Seu perfil não possui permissão para este tipo de envio.');
  }
  return {token: await getAuth().createCustomToken(request.auth.uid, {
    companyId,
    isAdmin,
    isDeveloper: false,
    uploadAuthorized: true,
    uploadCompanyId: companyId,
    uploadFolder: folder,
    uploadFileName: fileName,
    uploadSize,
    uploadContentType,
    uploadPurchaseId: purchaseId,
    uploadMessageId: messageId,
  })};
});

export const authorizePurchaseAttachmentRead = onCall({invoker:'public',maxInstances:5}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated','Entre novamente para acessar o documento.');
  const appId = 'comunica-salvador';
  const companyId = String(request.data?.companyId || '');
  const purchaseId = String(request.data?.purchaseId || '');
  const fileId = String(request.data?.fileId || '');
  if (![companyId,purchaseId,fileId].every(value => /^[a-zA-Z0-9_-]+$/.test(value))) {
    throw new HttpsError('invalid-argument','Documento da compra inválido.');
  }
  const database = getFirestore();
  const base = `artifacts/${appId}/public/data/companies/${companyId}`;
  const company = await database.doc(base).get();
  if (!company.exists || company.data()?.codeBlocked === true) throw new HttpsError('permission-denied','Empresa indisponível.');
  const supportProfile = request.auth.uid === SUPPORT_UID
    ? (await database.doc(`_platformSupport/${SUPPORT_UID}`).get()).data() : null;
  const support = supportProfile?.enabled === true && supportProfile.appId === appId;
  if (request.auth.uid === SUPPORT_UID && !support) throw new HttpsError('permission-denied','Acesso de suporte não autorizado.');
  if (!support) {
    if (request.auth.token.isDeveloper === true || request.auth.token.companyId !== companyId) {
      throw new HttpsError('permission-denied','Acesso à empresa não autorizado.');
    }
    const profile = await database.doc(`${base}/users/${request.auth.uid}`).get();
    if (!profile.exists) throw new HttpsError('permission-denied','Colaborador não encontrado.');
    const purchase = await database.doc(`${base}/purchaseRequests/${purchaseId}`).get();
    if (!purchase.exists || !(profile.data()?.isAdmin === true || purchase.data()?.requesterId === request.auth.uid ||
      (Array.isArray(purchase.data()?.participantIds) && purchase.data()?.participantIds.includes(request.auth.uid)))) {
      throw new HttpsError('permission-denied','Você não participa desta compra.');
    }
  }
  const attachment = await database.doc(`${base}/purchaseRequests/${purchaseId}/files/${fileId}`).get();
  const storagePath = String(attachment.data()?.storagePath || '');
  if (!attachment.exists || !storagePath.startsWith(`companies/${companyId}/users/`) ||
      !/^companies\/[^/]+\/users\/[^/]+\/attachments\/[^/]+$/.test(storagePath)) {
    throw new HttpsError('not-found','Documento da compra não encontrado.');
  }
  const token = await getAuth().createCustomToken(request.auth.uid,{
    companyId,purchaseReadPath:storagePath,purchaseReadId:purchaseId,
  });
  return {token,storagePath,name:String(attachment.data()?.name || 'documento')};
});

export const authorizeActivityAttachmentRead = onCall({invoker: 'public', maxInstances: 5}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente para acessar o anexo.');
  const {uid, token: claims} = request.auth;
  const companyId = String(request.data?.companyId || '');
  const activityId = String(request.data?.activityId || '');
  const fileId = String(request.data?.fileId || '');
  if (![companyId, activityId, fileId].every(value => /^[a-zA-Z0-9_-]{1,512}$/.test(value))) {
    throw new HttpsError('invalid-argument', 'Anexo de atividade inválido.');
  }
  const database = getFirestore();
  const base = `artifacts/comunica-salvador/public/data/companies/${companyId}`;
  const support = uid === SUPPORT_UID;
  if (!support && (claims.isDeveloper === true || claims.companyId !== companyId)) {
    throw new HttpsError('permission-denied', 'Acesso à empresa não autorizado.');
  }
  const [company, profile, snapshot] = await Promise.all([
    database.doc(base).get(),
    database.doc(support ? `_platformSupport/${uid}` : `${base}/users/${uid}`).get(),
    database.doc(`${base}/activities/${activityId}`).get(),
  ]);
  const activity = snapshot.data();
  const administrator = support
    ? profile.data()?.enabled === true && profile.data()?.appId === 'comunica-salvador'
    : profile.data()?.isAdmin === true;
  const involved = activity?.createdBy === uid || (Array.isArray(activity?.assigneeIds) && activity.assigneeIds.includes(uid))
    || ['invited', 'accepted'].includes(activity?.collaborators?.[uid]?.status);
  if (!company.exists || company.data()?.codeBlocked === true || !profile.exists || !activity
    || (support ? !administrator : !administrator && !involved)) {
    throw new HttpsError('permission-denied', 'Você não tem acesso a esta atividade.');
  }
  const attachment = Array.isArray(activity.attachments) ? activity.attachments.find(file => file?.id === fileId) : null;
  const storagePath = String(attachment?.storagePath || '');
  if (!storagePath.startsWith(`companies/${companyId}/users/`) ||
      !/^companies\/[^/]+\/users\/[^/]+\/attachments\/[^/]+$/.test(storagePath)) {
    throw new HttpsError('not-found', 'Anexo da atividade não encontrado.');
  }
  const token = await getAuth().createCustomToken(uid, {
    activityReadId: activityId, activityReadPath: storagePath, activityReadPrivileged: administrator, activityReadUntil: Date.now() + 120_000,
  });
  return {token, storagePath, name: String(attachment.name || 'anexo')};
});

// Verify membership and the exact message record on the server. Storage rules
// independently check the current company/profile and the object's 120-day age.
export const authorizeInboxAttachmentRead = onCall({invoker: 'public', maxInstances: 5}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente para acessar o anexo.');
  const {uid, token: claims} = request.auth;
  const storagePath = String(request.data?.storagePath || '');
  const match = /^companies\/([a-zA-Z0-9_-]+)\/users\/([a-zA-Z0-9_-]+)\/inbox-attachments\/[a-zA-Z0-9._-]{1,220}$/.exec(storagePath);
  const messageId = String(request.data?.messageId || '');
  if (!match || !/^msg-[a-zA-Z0-9_-]+$/.test(messageId) || messageId.length > 200) {
    throw new HttpsError('invalid-argument', 'Anexo de conversa inválido.');
  }
  const companyId = match[1];
  const support = uid === SUPPORT_UID;
  if (!support && (claims.isDeveloper === true || claims.companyId !== companyId)) {
    throw new HttpsError('permission-denied', 'Acesso à empresa não autorizado.');
  }
  const database = getFirestore();
  const base = 'artifacts/comunica-salvador/public/data/companies/' + companyId;
  const [company, profile, message] = await Promise.all([
    database.doc(base).get(),
    database.doc(support ? '_platformSupport/' + uid : base + '/users/' + uid).get(),
    database.doc(base + '/messages/' + messageId).get(),
  ]);
  const profileData = profile.data();
  const profileActive = support
    ? profileData?.enabled === true && profileData?.appId === 'comunica-salvador'
    : profile.exists && !profileData?.terminationDate && profileData?.isDeveloper !== true;
  const now = Date.now();
  const attachment = resolveInboxAttachment(message.data(), uid, support, storagePath, now);
  if (!company.exists || company.data()?.codeBlocked === true ||
      Number(company.data()?.demoExpiresAt || Number.MAX_SAFE_INTEGER) <= now ||
      !profileActive || !attachment) {
    throw new HttpsError('permission-denied', 'Anexo indisponível ou sem autorização.');
  }
  const token = await getAuth().createCustomToken(uid, {
    inboxReadCompanyId: companyId, inboxReadMessageId: messageId,
    inboxReadPath: storagePath, inboxReadUntil: now + 60_000,
  });
  return {token, storagePath, name: attachment.name};
});

export const saveEmployeeIdentifiers = onCall({invoker: 'public'}, async request => {
  if (!request.auth || request.auth.token.isDeveloper === true) throw new HttpsError('permission-denied', 'Acesso de RH necessário.');
  try {
    return await manageEmployeeIdentifiers(getFirestore(), String(request.auth.token.companyId || ''), request.auth.uid,
      String(request.data?.employeeId || ''), request.data?.externalCode);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'duplicate-code') throw new HttpsError('already-exists', 'Código externo já cadastrado.');
    if (message === 'invalid-code') throw new HttpsError('invalid-argument', 'Código externo inválido.');
    throw new HttpsError('permission-denied', 'Não foi possível salvar os códigos.');
  }
});

export const getLoginDirectory = onCall({invoker: "public"}, async (request) => {
  const appId = String(request.data?.appId || "");
  const company = await getCompanyByCode(appId, String(request.data?.companyCode || ""));
  const usersSnapshot = await getFirestore().collection(`artifacts/${appId}/public/data/companies/${company.id}/users`).get();
  const users = usersSnapshot.docs
    .map((item) => ({id: item.id, ...item.data()} as UserRecord))
    .filter((user) => !user.isDeveloper && !user.terminationDate)
    .map((user) => ({id: user.id, name: String(user.name || ""), role: String(user.role || "Colaborador"), avatar: String(user.avatar || "")}))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return {company, users};
});

export const authenticateWithPin = onCall({invoker: "public"}, async (request) => {
  const appId = String(request.data?.appId || "");
  const company = await getCompanyByCode(appId, String(request.data?.companyCode || ""));
  let userId = String(request.data?.userId || "");
  const internalCode = String(request.data?.internalCode || "").trim().toUpperCase();
  const tenant = getFirestore().doc(`artifacts/${appId}/public/data/companies/${company.id}`);
  if (!userId && /^[A-Z0-9-]{1,60}-[0-9]{6,9}$/.test(internalCode)) {
    const matches = await tenant.collection('employeeIdentifiers').where('internalCode', '==', internalCode).limit(2).get();
    if (matches.size !== 1) throw new HttpsError("permission-denied", "PIN inválido.");
    userId = matches.docs[0].id;
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(userId)) throw new HttpsError("invalid-argument", "Selecione um colaborador.");
  const userDocument = await tenant.collection('users').doc(userId).get();
  if (!userDocument.exists) throw new HttpsError("not-found", "Colaborador não encontrado.");
  const user = {...userDocument.data(), id: userDocument.id} as UserRecord;
  if (user.id === SUPPORT_UID || user.isDeveloper || user.terminationDate || !await validatePrivatePin(appId, company.id, user.id, request.data?.pin)) throw new HttpsError("permission-denied", "PIN inválido.");
  const requiresPinChange = user.mustChangePin === true || !user.lastLoginAt;
  await userDocument.ref.update({lastLoginAt: Date.now(), ...(requiresPinChange ? {mustChangePin: true} : {})});
  return {...await createSession(company, user), requiresPinChange};
});

// A sessão do Firebase permanece aberta entre visitas; o login por PIN sozinho
// não representa o último uso do aplicativo.
export const recordEmployeeAccess = onCall({invoker: 'public', maxInstances: 5}, async request => {
  const uid = request.auth?.uid;
  const companyId = String(request.auth?.token.companyId || '');
  if (!uid || uid === SUPPORT_UID || request.auth?.token.isDeveloper === true ||
      !/^[a-zA-Z0-9_-]+$/.test(companyId)) {
    throw new HttpsError('permission-denied', 'Sessão de colaborador inválida.');
  }
  const database = getFirestore();
  const base = `artifacts/comunica-salvador/public/data/companies/${companyId}`;
  const company = await database.doc(base).get();
  if (!company.exists || company.data()?.codeBlocked === true) {
    throw new HttpsError('permission-denied', 'Empresa indisponível.');
  }
  const profile = database.doc(`${base}/users/${uid}`);
  await database.runTransaction(async transaction => {
    const snapshot = await transaction.get(profile);
    if (!snapshot.exists || snapshot.data()?.isDeveloper === true) {
      throw new HttpsError('permission-denied', 'Colaborador não encontrado.');
    }
    const now = Date.now();
    if (now - Number(snapshot.data()?.lastLoginAt || 0) >= 15 * 60 * 1000) {
      transaction.update(profile, {lastLoginAt: now});
    }
  });
  return {recorded: true};
});

export const authenticateDeveloper = onCall({invoker: "public"}, async (request) => {
  const appId = String(request.data?.appId || "");
  const database = getFirestore();
  const scope = await verifyPlatformSupport(database, appId, String(request.data?.pin || ''));
  if (!scope) throw new HttpsError('permission-denied', 'Acesso de suporte nao autorizado.');
  const companyDocument = await database.doc(`artifacts/${appId}/public/data/companies/${scope.companyId}`).get();
  if (!companyDocument.exists) throw new HttpsError('failed-precondition', 'Ambiente de suporte indisponivel.');
  // Platform support is not an employee and must not depend on a company user document.
  await database.doc(`_platformSupport/${SUPPORT_UID}`).update({lastLoginAt: Date.now()});
  return createSession({...companyDocument.data(), id: companyDocument.id} as CompanyRecord,
    {id: SUPPORT_UID, name: 'FRANCIELTON LIMA NUNES', depts: [], avatar: ''} as UserRecord, true);
});

export const registerSupportPushToken = onCall({invoker: 'public'}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente no suporte.');
  const registered = await registerPlatformPushToken(getFirestore(), {
    uid: request.auth.uid,
    companyId: String(request.auth.token.companyId || ''),
    isDeveloper: request.auth.token.isDeveloper === true,
  }, request.data?.token);
  if (!registered) throw new HttpsError('permission-denied', 'Notificações de suporte não autorizadas.');
  return {registered: true};
});

export const registerCompany = onCall({invoker: "public"}, async (request) => {
  if (!request.auth || request.auth.uid !== SUPPORT_UID || request.auth.token.isDeveloper !== true) {
    throw new HttpsError('permission-denied', 'O cadastro de empresas é exclusivo do suporte da plataforma.');
  }
  const appId = String(request.data?.appId || "");
  const name = String(request.data?.name || "").trim();
  const code = String(request.data?.code || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const adminName = String(request.data?.adminName || "").trim();
  const adminPin = String(request.data?.adminPin || "");
  if (appId !== 'comunica-salvador' || !name || !code || !adminName || !/^\d{4}$/.test(adminPin)) throw new HttpsError("invalid-argument", "Dados de cadastro inválidos.");
  const database = getFirestore();
  const support = await database.doc(`_platformSupport/${SUPPORT_UID}`).get();
  if (!support.exists || support.data()?.enabled !== true || support.data()?.appId !== appId) {
    throw new HttpsError('permission-denied', 'Acesso de suporte não autorizado.');
  }
  const companyCollection = database.collection(`artifacts/${appId}/public/data/companies`);
  const now = Date.now();
  const company: CompanyRecord = {id: `company-${randomUUID()}`, name, code};
  const administrator: UserRecord = {id: `user-${randomUUID()}`, name: adminName, isAdmin: true, role: "Administrador", depts: ["rh"], avatar: "", companyId: company.id, mustChangePin: true};
  const secretRef = database.collection('_privateCredentials').doc(credentialKey({appId, companyId: company.id, userId: administrator.id}));
  const secret = {...hashPin(adminPin), failures: 0, windowStart: now, lockedUntil: 0, revision: 1};
  await database.runTransaction(async (transaction) => {
    const exists = await transaction.get(companyCollection.where('code', '==', code).limit(1));
    if (!exists.empty) throw new HttpsError('already-exists', 'Este codigo de empresa ja esta em uso.');
    transaction.set(companyCollection.doc(company.id), {...company, createdAt: now});
    transaction.create(companyCollection.doc(company.id).collection('platformAccess').doc('tabs'), {
      defaultEnabled: false, tabs: {}, updatedBy: SUPPORT_UID, updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(companyCollection.doc(company.id).collection("users").doc(administrator.id), administrator);
    transaction.set(companyCollection.doc(company.id).collection('userDirectory').doc(administrator.id), publicDirectoryProfile(administrator));
    transaction.create(companyCollection.doc(company.id).collection('departments').doc('rh'), {id:'rh', name:'Administrativo', color:'slate'});
    transaction.create(secretRef, secret);
  });
  return {company, user: administrator};
});

export const setCompanyCodeBlocked = onCall({invoker: "public", timeoutSeconds: 120}, async (request) => {
  if (!request.auth || request.auth.uid !== SUPPORT_UID || request.auth.token.isDeveloper !== true) {
    throw new HttpsError("permission-denied", "A alteração do código é exclusiva do suporte da plataforma.");
  }
  const appId = String(request.data?.appId || "");
  const companyId = String(request.data?.companyId || "");
  const blocked = request.data?.blocked;
  if (appId !== 'comunica-salvador' || !/^[a-zA-Z0-9_-]+$/.test(companyId) || typeof blocked !== 'boolean') {
    throw new HttpsError("invalid-argument", "Empresa ou estado do código inválido.");
  }
  const database = getFirestore();
  const companyRef = database.doc(`artifacts/${appId}/public/data/companies/${companyId}`);
  const result = await database.runTransaction(async transaction => {
    const [support, company] = await Promise.all([
      transaction.get(database.doc(`_platformSupport/${SUPPORT_UID}`)), transaction.get(companyRef),
    ]);
    if (!support.exists || support.data()?.enabled !== true || support.data()?.appId !== appId) {
      throw new HttpsError("permission-denied", "Acesso de suporte não autorizado.");
    }
    if (!company.exists) throw new HttpsError("not-found", "Empresa não encontrada.");
    if (company.data()?.codeBlocked === blocked) return {companyId, codeBlocked: blocked};
    const now = Date.now();
    transaction.update(companyRef, {codeBlocked: blocked, codeAccessUpdatedAt: now, codeAccessUpdatedBy: SUPPORT_UID});
    transaction.create(database.collection('_platformCompanyCodeAudit').doc(), {
      appId, companyId, companyCode: String(company.data()?.code || ''), blocked,
      actorId: SUPPORT_UID, timestamp: now,
    });
    return {companyId, codeBlocked: blocked};
  });
  if (!blocked) return result;
  // Invalidate renewal of every open employee session. The live rules deny access immediately.
  const users = await companyRef.collection('users').get();
  let revocationFailures = 0;
  for (let index = 0; index < users.docs.length; index += 20) {
    const batch = users.docs.slice(index, index + 20);
    const outcomes = await Promise.allSettled(batch.map(user => getAuth().revokeRefreshTokens(user.id)));
    revocationFailures += outcomes.filter(outcome => outcome.status === 'rejected' &&
      (outcome.reason as {code?: string})?.code !== 'auth/user-not-found').length;
  }
  if (revocationFailures) console.error(`Não foi possível revogar ${revocationFailures} sessão(ões) da empresa ${companyId}.`);
  return {...result, revocationFailures};
});

export const generateAiText = onCall(
  {secrets: [googleGenAiApiKey], maxInstances: 10, invoker: "public"},
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Faça login para usar a IA.");
    }
    const companyId = String(request.auth.token.companyId || '');
    if (!/^[a-zA-Z0-9_-]+$/.test(companyId) || isPlatformDemoCompany(companyId)) {
      throw new HttpsError('permission-denied', 'Acesso à IA indisponível para esta sessão.');
    }
    if (request.auth.uid === SUPPORT_UID && request.auth.token.isDeveloper === true) {
      const support = await getFirestore().doc(`_platformSupport/${SUPPORT_UID}`).get();
      if (!support.exists || support.data()?.enabled !== true || support.data()?.appId !== 'comunica-salvador') {
        throw new HttpsError('permission-denied', 'Acesso de suporte não autorizado.');
      }
    } else {
      if (request.auth.token.isDeveloper === true ||
          !await getFirestore().doc(`artifacts/comunica-salvador/public/data/companies/${companyId}/users/${request.auth.uid}`).get()
            .then(profile => profile.exists && profile.data()?.isDeveloper !== true)) {
        throw new HttpsError('permission-denied', 'Esta conta não está ativa na empresa.');
      }
    }

    const prompt = String(request.data?.prompt || "").trim();
    const systemInstruction = String(request.data?.systemInstruction || "").trim();
    if (!prompt || prompt.length > 50000 || systemInstruction.length > 12000) {
      throw new HttpsError("invalid-argument", "Solicitação de IA inválida.");
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${googleGenAiApiKey.value()}`,
      {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          system_instruction: {parts: [{text: systemInstruction}]},
          contents: [{role: "user", parts: [{text: prompt}]}],
        }),
      },
    );

    if (!response.ok) {
      console.error("Gemini request failed", response.status);
      throw new HttpsError("internal", "Não foi possível gerar a resposta da IA.");
    }

    const payload = await response.json() as {candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>};
    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
    if (!text) throw new HttpsError("internal", "A IA não retornou uma resposta.");
    return {text};
  },
);

type CompanyNotificationEvent = {
  id?: string;
  params: {appId: string; companyId: string; postId?: string};
  data?: {data: () => Record<string, unknown>};
};

const notifyCompany = async (
  event: CompanyNotificationEvent,
  title: string,
  body: string,
  type: string,
) => {
  const content = event.data?.data() ?? {};
  const usersPath = `artifacts/${event.params.appId}/public/data/companies/${event.params.companyId}/users`;
  const usersSnapshot = await getFirestore().collection(usersPath).get();
  const authorId = typeof content.authorId === "string" ? content.authorId : "";
  const tokens = usersSnapshot.docs
    .filter(user => type !== 'sector_post' || canSeeSectorPost(user.data(), content.dept))
    .filter((user) => user.id !== authorId && notificationEnabled(user.data().notificationPreferences, notificationTab(type)))
    .flatMap((user) => {
      const savedTokens = user.data().pushTokens;
      return Array.isArray(savedTokens) ? savedTokens : [];
    })
    .filter((token): token is string => typeof token === "string" && token.length > 0);

  if (tokens.length === 0) return;

  const uniqueTokens = [...new Set(tokens)];
  const data: Record<string, string> = {type, companyId: event.params.companyId, eventId: event.id ?? ""};
  if (type === 'sector_post' && event.params.postId) data.postId = event.params.postId;
  for (let index = 0; index < uniqueTokens.length; index += 500) {
    await getMessaging().sendEachForMulticast({
      tokens: uniqueTokens.slice(index, index + 500), notification: {title, body}, data,
      android: {priority: "high", ttl: 60 * 60 * 1000, notification: {sound: "default"}},
      webpush: {headers: {Urgency: "high", TTL: "3600"}},
    });
  }
};

const notifyMessageRecipients = async (event: CompanyNotificationEvent) => {
  const content = event.data?.data() ?? {};
  if (isServiceOpeningMessage(content)) {
    await sendActivityPush({
      database: getFirestore(), appId: event.params.appId, companyId: event.params.companyId,
      recipientIds: (Array.isArray(content.participants) ? content.participants : [])
        .filter((id): id is string => typeof id === 'string' && isServiceRequestRecipient(content, id)),
      actorId: String(content.senderId || ''), title: 'Nova solicitação de serviço', body: String(content.subject || 'Central de Serviços'),
      type: 'service_request', threadId: String(content.threadId), messageId: String(content.id),
      eventId: `service-request-${content.id}`,
    });
    return;
  }
  const participants = Array.isArray(content.participants)
    ? content.participants.filter((id): id is string => typeof id === "string")
    : [];
  const mutedBy = Array.isArray(content.mutedBy)
    ? content.mutedBy.filter((id): id is string => typeof id === "string")
    : [];
  const senderId = typeof content.senderId === "string" ? content.senderId : "";
  const actorId = typeof content.actorId === 'string' ? content.actorId : senderId;
  if (participants.length === 0) return;
  const notifiedParticipants = participants.filter((id) => !mutedBy.includes(id));

  const usersPath = `artifacts/${event.params.appId}/public/data/companies/${event.params.companyId}/users`;
  const usersSnapshot = await getFirestore().collection(usersPath).get();
  const tokenOwners = new Map<string, string[]>();
  usersSnapshot.docs
    .filter((user) => notifiedParticipants.includes(user.id) && user.id !== actorId &&
      notificationEnabled(user.data().notificationPreferences, 'inbox'))
    .forEach((user) => {
      const savedTokens = Array.isArray(user.data().pushTokens) ? user.data().pushTokens : [];
      savedTokens.forEach((token: unknown) => {
        if (typeof token !== 'string' || !token) return;
        tokenOwners.set(token, [...(tokenOwners.get(token) || []), user.id]);
      });
    });
  const tokens = [...tokenOwners.keys()];
  tokens.push(...await getSupportNotificationTokens(getFirestore(), event.params.appId, notifiedParticipants, actorId, 'inbox'));
  const uniqueTokens = [...new Set(tokens)];
  if (uniqueTokens.length === 0) {
    console.info("Message push skipped: recipients have no registered devices", {
      messageId: event.id ?? "", companyId: event.params.companyId, recipientCount: notifiedParticipants.filter((id) => id !== actorId).length,
    });
    return;
  }

  const threadId = String(content.threadId ?? "");
  const previewText = typeof content.content === "string" ? content.content.replace(/\s+/gu, " ").trim() : "";
  const characters = Array.from(previewText);
  const body = characters.length > 160
    ? `${characters.slice(0, 159).join("").trimEnd()}…`
    : previewText || (content.attachment ? "Enviou um anexo." : "Você recebeu uma nova mensagem.");
  const title = (typeof content.senderName === "string" && content.senderName.trim()) || "Nova mensagem no Comunica";
  const response = await getMessaging().sendEachForMulticast({
    tokens: uniqueTokens,
    notification: {title, body},
    data: {type: "message", companyId: event.params.companyId, threadId, eventId: event.id ?? ""},
    android: {priority: "high", ttl: 60 * 60 * 1000, notification: {sound: "default"}},
    webpush: {
      headers: {Urgency: "high", TTL: "3600"},
      notification: {
        title,
        body,
        ...(threadId && content.senderId !== "system" && !content.completedAt
          ? {actions: [{action: "reply", title: "Responder"}]} : {}),
        icon: "/pwa/icon-192.png",
        tag: `comunica-message-${threadId || event.id || "new"}`,
        renotify: true,
      },
      fcmOptions: {link: `https://comunica-info.web.app/?messageCompany=${encodeURIComponent(event.params.companyId)}&messageThread=${encodeURIComponent(threadId)}`},
    },
  });
  const staleTokens = response.responses.flatMap((item, index) => {
    const code = item.error?.code || '';
    return !item.success && (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token')
      ? [uniqueTokens[index]] : [];
  });
  await Promise.all(staleTokens.flatMap(token => (tokenOwners.get(token) || []).map(userId =>
    getFirestore().doc(`${usersPath}/${userId}`).update({pushTokens: FieldValue.arrayRemove(token)}))));
  console.info("Message push delivery completed", {
    messageId: event.id ?? "", companyId: event.params.companyId,
    devices: uniqueTokens.length, successCount: response.successCount, failureCount: response.failureCount,
    failureCodes: [...new Set(response.responses.filter((item) => !item.success).map((item) => item.error?.code || "unknown"))],
  });
};

type MessageActivityData = {
  status: string;
  assigneeIds: string[];
  dueDate: string;
  createdBy: string;
  updatedBy: string;
  commentCount: number;
  attachmentCount: number;
};

type ActivityRecurrenceData = {frequency: 'none' | 'daily' | 'weekly' | 'monthly'; interval: number; anchorDay: number};

const activityRecurrenceData = (value: unknown): ActivityRecurrenceData => {
  const recurrence = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const frequency = ['daily', 'weekly', 'monthly'].includes(String(recurrence.frequency || ''))
    ? String(recurrence.frequency) as ActivityRecurrenceData['frequency'] : 'none';
  return {frequency, interval: Math.max(1, Math.min(12, Math.trunc(Number(recurrence.interval)) || 1)),
    anchorDay: Math.max(0, Math.min(31, Math.trunc(Number(recurrence.anchorDay)) || 0))};
};

const nextRecurringActivityDate = (dueDate: string, recurrenceValue: unknown) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return '';
  const recurrence = activityRecurrenceData(recurrenceValue);
  if (recurrence.frequency === 'none') return '';
  const [year, month, day] = dueDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (recurrence.frequency === 'daily') date.setUTCDate(date.getUTCDate() + recurrence.interval);
  if (recurrence.frequency === 'weekly') date.setUTCDate(date.getUTCDate() + (7 * recurrence.interval));
  if (recurrence.frequency === 'monthly') {
    const targetMonth = date.getUTCMonth() + recurrence.interval;
    const targetYear = date.getUTCFullYear() + Math.floor(targetMonth / 12);
    const normalizedMonth = ((targetMonth % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    date.setUTCFullYear(targetYear, normalizedMonth, Math.min(recurrence.anchorDay || day, lastDay));
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const recurringActivityPayload = (activityValue: unknown, nextDueDate: string, sourceId: string) => {
  const activity = activityValue && typeof activityValue === 'object' ? activityValue as Record<string, unknown> : {};
  const now = Date.now();
  const checklist = Array.isArray(activity.checklist) ? activity.checklist.map((item, index) => {
    const entry = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return {id: `item-${now}-${index}`, text: String(entry.text || '').slice(0, 180), completed: false};
  }).filter((item) => item.text).slice(0, 30) : [];
  return {
    ...activity,
    status: 'pending', dueDate: nextDueDate, checklist, comments: [], attachments: [],
    collaborators: Object.fromEntries(Object.entries(activity.collaborators || {}).filter(([, person]) => person?.status === 'accepted')),
    recurrence: {...activityRecurrenceData(activity.recurrence),
      anchorDay: activityRecurrenceData(activity.recurrence).anchorDay || Number(String(activity.dueDate || '').slice(-2)) || 0},
    history: [{
      id: `history-${now}-recurrence`, type: 'created',
      text: 'Próxima ocorrência criada automaticamente', actorId: '', actorName: 'Comunica', timestamp: now,
    }],
    createdAt: now, updatedAt: now, resolvedAt: null, resolvedBy: '',
    recurringSourceId: sourceId, recurringGeneratedAt: now,
  };
};

const messageActivityData = (value: unknown): MessageActivityData | null => {
  if (!value || typeof value !== 'object') return null;
  const activity = value as Record<string, unknown>;
  return {
    status: typeof activity.status === 'string' ? activity.status : 'pending',
    assigneeIds: Array.isArray(activity.assigneeIds)
      ? [...new Set(activity.assigneeIds.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)))]
      : [],
    dueDate: typeof activity.dueDate === 'string' ? activity.dueDate : '',
    createdBy: typeof activity.createdBy === 'string' ? activity.createdBy : '',
    updatedBy: typeof activity.updatedBy === 'string' ? activity.updatedBy : '',
    commentCount: Array.isArray(activity.comments) ? activity.comments.length : 0,
    attachmentCount: Array.isArray(activity.attachments) ? activity.attachments.length : 0,
  };
};

const sendActivityPush = async ({
  database, appId, companyId, recipientIds, recipientFilter, actorId = '', title, body, type, threadId = '', messageId = '', eventId, purchaseId = '', careerVacancyId = '',
}: {
  database: ReturnType<typeof getFirestore>;
  appId: string;
  companyId: string;
  recipientIds?: string[];
  recipientFilter?: (profile: Record<string, unknown>) => boolean;
  actorId?: string;
  title: string;
  body: string;
  type: 'activity_assignment' | 'activity_update' | 'activity_deadline' | 'message' | 'purchase' | 'career_application' | 'service_request';
  threadId?: string;
  messageId?: string;
  eventId: string;
  purchaseId?: string;
  careerVacancyId?: string;
}) => {
  const usersPath = `artifacts/${appId}/public/data/companies/${companyId}/users`;
  const recipients = new Set(recipientIds?.filter((id) => id && id !== actorId));
  if (recipients.size === 0 && !recipientFilter) return {successCount: 0, failureCount: 0};
  const usersSnapshot = await database.collection(usersPath).get();
  const tokenOwners = new Map<string, string[]>();
  const tab = notificationTab(type, threadId);
  usersSnapshot.docs.filter((user) => user.id !== actorId &&
    (recipientFilter ? recipientFilter(user.data()) : recipients.has(user.id)) &&
    notificationEnabled(user.data().notificationPreferences, tab)).forEach((user) => {
    const savedTokens = Array.isArray(user.data().pushTokens) ? user.data().pushTokens : [];
    savedTokens.forEach((token: unknown) => {
      if (typeof token !== 'string' || !token) return;
      tokenOwners.set(token, [...(tokenOwners.get(token) || []), user.id]);
    });
  });
  const tokens = [...tokenOwners.keys()];
  if (tokens.length === 0) return {successCount: 0, failureCount: 0};
  let successCount = 0;
  let failureCount = 0;
  const staleTokens: string[] = [];
  for (let index = 0; index < tokens.length; index += 500) {
    const batchTokens = tokens.slice(index, index + 500);
    const response = await getMessaging().sendEachForMulticast({
      tokens: batchTokens,
      notification: {title, body: body.slice(0, 220)},
      data: {type, companyId, threadId, messageId, eventId, purchaseId, ...(careerVacancyId ? {careerVacancyId} : {})},
      webpush: {
        headers: {Urgency: 'high', TTL: '3600'},
        notification: {icon: '/pwa/icon-192.png', tag: eventId, renotify: false},
        fcmOptions: {link: careerVacancyId
          ? `https://comunica-info.web.app/?careerCompany=${encodeURIComponent(companyId)}&careerVacancy=${encodeURIComponent(careerVacancyId)}` : purchaseId
          ? `https://comunica-info.web.app/?purchaseCompany=${encodeURIComponent(companyId)}&purchaseId=${encodeURIComponent(purchaseId)}` : threadId
          ? `https://comunica-info.web.app/?messageCompany=${encodeURIComponent(companyId)}&messageThread=${encodeURIComponent(threadId)}&messageId=${encodeURIComponent(messageId)}`
          : `https://comunica-info.web.app/?activityCompany=${encodeURIComponent(companyId)}&activityId=${encodeURIComponent(messageId)}`},
      },
      android: {priority: 'high', ttl: 60 * 60 * 1000, notification: {tag: eventId, sound: 'default'}},
    });
    successCount += response.successCount;
    failureCount += response.failureCount;
    response.responses.forEach((item, responseIndex) => {
      const code = item.error?.code || '';
      if (!item.success && (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token')) staleTokens.push(batchTokens[responseIndex]);
    });
  }
  await Promise.all(staleTokens.flatMap((token) => (tokenOwners.get(token) || []).map((userId) =>
    database.doc(`${usersPath}/${userId}`).update({pushTokens: FieldValue.arrayRemove(token)}))));
  return {successCount, failureCount};
};

const purchaseNextRole = (purchase: Record<string, unknown>) => {
  if (purchase.status === 'quotation' && (!purchase.supplier || !purchase.expectedDate || !(Number(purchase.quotedPrice) > 0))) return 'buyerId';
  return ({requested:'buyerId',quotation:'approverId',approved:'buyerId',ordered:'buyerId',in_transit:'receiverId',
    received:'receiverId',exception:'receiverId',stored:'recipientId',delivered:'financeId',finance_dispute:'receiverId'} as Record<string,string>)[String(purchase.status)] || '';
};

export const notifyPurchaseAssignment = onDocumentUpdated(
  'artifacts/{appId}/public/data/companies/{companyId}/purchaseRequests/{purchaseId}', async event => {
    const before = event.data?.before.data() || {};
    const after = event.data?.after.data() || {};
    const role = purchaseNextRole(after);
    const responsible = String(after[role] || '');
    if (!responsible || (before.status === after.status && before[role] === responsible)) return;
    await sendActivityPush({database:getFirestore(),appId:event.params.appId,companyId:event.params.companyId,
      recipientIds:[responsible],actorId:String(after.updatedBy || ''),title:'Compra aguardando sua ação',
      body:`${String(after.item || 'Solicitação').slice(0,100)} · ${String(after.status || '')}`,
      type:'purchase',threadId:'',messageId:'',eventId:`purchase-${event.params.purchaseId}-${after.updatedAt}`,purchaseId:event.params.purchaseId});
  });

export const notifyPendingPurchases = onSchedule({schedule:'15 9 * * *',timeZone:'America/Sao_Paulo',maxInstances:1},async () => {
  const database = getFirestore();
  const date = saoPauloCivilDate();
  const now = Date.now();
  const appId = 'comunica-salvador';
  const companies = await database.collection(`artifacts/${appId}/public/data/companies`).get();
  for (const company of companies.docs) {
    const companyId = company.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(companyId)) continue;
    const snapshot = await company.ref.collection('purchaseRequests').get();
    for (const purchase of snapshot.docs) {
    const data = purchase.data();
    if (data.workflowVersion !== 2) continue;
    const role = purchaseNextRole(data);
    const responsible = String(data[role] || '');
    if (!responsible || !['requested','quotation','approved','ordered','in_transit','received','exception','stored','delivered','finance_dispute'].includes(data.status)) continue;
    const overdue = typeof data.neededBy === 'string' && data.neededBy <= date;
    const stalled = now - Number(data.updatedAt || now) >= 2 * 24 * 60 * 60 * 1000;
    if (!overdue && !stalled) continue;
    const receipt = company.ref.collection('notificationReceipts').doc(`purchase-${purchase.id}-${date}`);
    const acquired = await database.runTransaction(async tx => {
      if ((await tx.get(receipt)).exists) return false;
      tx.create(receipt,{type:'purchase_pending',purchaseId:purchase.id,notificationDate:date,status:'processing',createdAt:now});
      return true;
    });
    if (!acquired) continue;
    try {
      const result = await sendActivityPush({database,appId,companyId,recipientIds:[responsible],actorId:'',
        title:overdue ? 'Compra com prazo vencido' : 'Compra aguardando sua ação',
        body:String(data.item || 'Solicitação').slice(0,180),type:'purchase',threadId:'',messageId:'',
        eventId:`purchase-${purchase.id}-${date}`,purchaseId:purchase.id});
      await receipt.update({status:'sent',successCount:result.successCount,failureCount:result.failureCount});
    } catch (problem) { await receipt.update({status:'failed'}); console.error('Falha no lembrete de compra',problem); }
    }
  }
});

export const notifyNewCareerApplication = onDocumentCreated(
  {document: 'artifacts/{appId}/public/data/companies/{companyId}/applications/{applicationId}', maxInstances: 2},
  async event => {
    const application = event.data?.data();
    if (application?.status !== 'received' || typeof application.vacancyId !== 'string' || !application.vacancyId) return;
    const {appId, companyId} = event.params;
    await sendActivityPush({
      database: getFirestore(),
      appId,
      companyId,
      recipientFilter: profile => profile.isAdmin === true || isHumanResourcesProfile(profile),
      title: 'Nova candidatura no Banco de Talentos',
      body: 'Abra o Comunica para consultar a candidatura na Central de triagem.',
      type: 'career_application',
      careerVacancyId: application.vacancyId,
      eventId: event.id,
    });
  },
);

export const notifyNewAnnouncement = onDocumentCreated(
  "artifacts/{appId}/public/data/companies/{companyId}/announcements/{announcementId}",
  async (event) => {
    const content = event.data?.data() ?? {};
    await notifyCompany(
      event,
      String(content.category ?? "") === "Emergência" ? "🚨 Comunicado de emergência" : "Novo aviso no Comunica",
      String(content.title ?? "Um novo aviso foi publicado."),
      "announcement",
    );
  },
);

export const notifyNewSectorPost = onDocumentCreated(
  "artifacts/{appId}/public/data/companies/{companyId}/posts/{postId}",
  async (event) => {
    const content = event.data?.data() ?? {};
    await notifyCompany(
      event,
      "Nova publicação no Comunica",
      String(content.title ?? "Uma nova publicação foi compartilhada."),
      "sector_post",
    );
  },
);

export const notifyNewMessage = onDocumentCreated(
  "artifacts/{appId}/public/data/companies/{companyId}/messages/{messageId}",
  async (event) => {
    await notifyMessageRecipients(event);
  },
);

export const notifyMessageActivityChange = onDocumentUpdated(
  "artifacts/{appId}/public/data/companies/{companyId}/messages/{messageId}",
  async (event) => {
    const before = event.data?.before.data() ?? {};
    const after = event.data?.after.data() ?? {};
    const previous = messageActivityData(before.activity);
    const activity = messageActivityData(after.activity);
    if (!activity) return;

    const newAssignees = activity.assigneeIds.filter((id) => !previous?.assigneeIds.includes(id));
    const subject = String(after.subject || after.content || 'Atividade da conversa').slice(0, 160);
    const threadId = String(after.threadId || '');
    const messageId = String(event.params.messageId || '');
    const actorId = activity.updatedBy || String(after.actorId || after.senderId || '');
    if (!/^[a-zA-Z0-9_-]+$/.test(threadId) || !/^[a-zA-Z0-9_-]+$/.test(messageId)) return;

    if (previous && previous.status !== 'resolved' && activity.status === 'resolved') {
      const nextDueDate = nextRecurringActivityDate(activity.dueDate, after.activity?.recurrence);
      if (nextDueDate) {
        const database = getFirestore();
        const nextId = `recurring-${messageId}-${nextDueDate}`;
        const nextRef = database.doc(`artifacts/${event.params.appId}/public/data/companies/${event.params.companyId}/messages/${nextId}`);
        await database.runTransaction(async (transaction) => {
          if ((await transaction.get(nextRef)).exists) return;
          transaction.create(nextRef, {
            ...after,
            id: nextId,
            timestamp: Date.now(),
            date: new Intl.DateTimeFormat('pt-BR', {timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short'}).format(new Date()),
            readBy: [actorId].filter(Boolean),
            likedBy: [], savedBy: [], highlightedBy: [], replyTo: null, attachment: null,
            activity: recurringActivityPayload(after.activity, nextDueDate, messageId),
          });
        });
      }
    }

    let recipientIds: string[] = [];
    let title = '';
    let body = '';
    let type: 'activity_assignment' | 'activity_update' = 'activity_update';
    if (!previous && newAssignees.length === 0) {
      recipientIds = Array.isArray(after.participants) ? after.participants : [];
      title = '📋 Nova atividade disponível na conversa';
      body = subject;
      type = 'activity_assignment';
    } else if (newAssignees.length > 0) {
      recipientIds = newAssignees;
      title = '📋 Nova atividade atribuída a você';
      body = subject;
      type = 'activity_assignment';
    } else if (previous && previous.status !== activity.status) {
      recipientIds = [...activity.assigneeIds, activity.createdBy];
      title = activity.status === 'resolved' ? '✅ Atividade concluída' : '🔄 Situação da atividade atualizada';
      body = subject;
    } else if (previous && previous.dueDate !== activity.dueDate && activity.assigneeIds.length > 0) {
      recipientIds = activity.assigneeIds;
      title = activity.dueDate ? '📅 Prazo da atividade atualizado' : '📅 Prazo removido da atividade';
      body = activity.dueDate ? `${subject} · ${activity.dueDate.split('-').reverse().join('/')}` : subject;
    } else if (previous && previous.commentCount < activity.commentCount) {
      recipientIds = [...activity.assigneeIds, activity.createdBy];
      title = '💬 Novo comentário na atividade';
      body = subject;
    } else if (previous && previous.attachmentCount < activity.attachmentCount) {
      recipientIds = [...activity.assigneeIds, activity.createdBy];
      title = '📎 Novo anexo na atividade';
      body = subject;
    } else {
      return;
    }

    const mutedBy = Array.isArray(after.mutedBy) ? after.mutedBy.filter((id): id is string => typeof id === 'string') : [];
    const participants = new Set([...(Array.isArray(after.participants) ? after.participants : []), after.senderId, after.receiverId]);
    recipientIds = recipientIds.filter((id) => !mutedBy.includes(id)).filter(id => participants.has(id));
    await sendActivityPush({
      database: getFirestore(), appId: event.params.appId, companyId: event.params.companyId,
      recipientIds, actorId, title, body, type, threadId, messageId,
      eventId: `activity-change-${messageId}-${Number(after.activity?.updatedAt || Date.now())}`,
    });
  },
);

export const notifyStandaloneActivityCreated = onDocumentCreated(
  "artifacts/{appId}/public/data/companies/{companyId}/activities/{activityId}",
  async (event) => {
    const content = event.data?.data() ?? {};
    const activity = messageActivityData(content);
    if (!activity) return;
    const assigned = activity.assigneeIds.length > 0;
    await sendActivityPush({
      database: getFirestore(), appId: event.params.appId, companyId: event.params.companyId,
      recipientIds: activity.assigneeIds, actorId: activity.createdBy,
      title: assigned ? '📋 Nova atividade avulsa atribuída a você' : '📋 Nova atividade disponível',
      body: String(content.title || 'Atividade na Central de Serviços'),
      type: 'activity_assignment', threadId: '', messageId: event.params.activityId,
      eventId: `standalone-activity-created-${event.params.activityId}`,
    });
  },
);

export const notifyStandaloneActivityChange = onDocumentUpdated(
  "artifacts/{appId}/public/data/companies/{companyId}/activities/{activityId}",
  async (event) => {
    const before = event.data?.before.data() ?? {};
    const after = event.data?.after.data() ?? {};
    const previous = messageActivityData(before);
    const activity = messageActivityData(after);
    if (!activity) return;
    const activityId = String(event.params.activityId || '');
    const actorId = activity.updatedBy || activity.createdBy;
    const database = getFirestore();

    if (previous && previous.status !== 'resolved' && activity.status === 'resolved') {
      const nextDueDate = nextRecurringActivityDate(activity.dueDate, after.recurrence);
      if (nextDueDate) {
        const nextId = `recurring-${activityId}-${nextDueDate}`;
        const nextRef = database.doc(`artifacts/${event.params.appId}/public/data/companies/${event.params.companyId}/activities/${nextId}`);
        await database.runTransaction(async (transaction) => {
          if ((await transaction.get(nextRef)).exists) return;
          transaction.create(nextRef, {
            ...after, ...recurringActivityPayload(after, nextDueDate, activityId), id: nextId,
          });
        });
      }
    }

    const beforeCollaborators = before.collaborators && typeof before.collaborators === 'object' ? before.collaborators as Record<string, {status?: string}> : {};
    const afterCollaborators = after.collaborators && typeof after.collaborators === 'object' ? after.collaborators as Record<string, {status?: string}> : {};
    const newInvitees = Object.keys(afterCollaborators).filter((id) => afterCollaborators[id]?.status === 'invited' && beforeCollaborators[id]?.status !== 'invited');
    const respondedInvitees = Object.keys(afterCollaborators).filter((id) => beforeCollaborators[id]?.status === 'invited' && ['accepted', 'declined'].includes(afterCollaborators[id]?.status || ''));
    const acceptedCollaborators = Object.keys(afterCollaborators).filter((id) => afterCollaborators[id]?.status === 'accepted');
    const newAssignees = activity.assigneeIds.filter((id) => !previous?.assigneeIds.includes(id));
    let recipientIds: string[] = [];
    let title = '';
    let body = String(after.title || 'Atividade na Central de Serviços');
    let type: 'activity_assignment' | 'activity_update' = 'activity_update';
    if (newInvitees.length > 0) {
      recipientIds = newInvitees;
      title = '🤝 Convite para participar de uma atividade';
      body = `Aceite ou recuse o convite: ${body}`;
    } else if (respondedInvitees.length > 0) {
      recipientIds = [activity.createdBy, ...activity.assigneeIds];
      title = afterCollaborators[respondedInvitees[0]]?.status === 'accepted' ? '✅ Convite para atividade aceito' : '↩️ Convite para atividade recusado';
      body = `${String(afterCollaborators[respondedInvitees[0]]?.status === 'accepted' ? 'Participação confirmada' : 'Participação recusada')}: ${body}`;
    } else if (newAssignees.length > 0) {
      recipientIds = newAssignees;
      title = '📋 Nova atividade avulsa atribuída a você';
      type = 'activity_assignment';
    } else if (previous && previous.status !== activity.status) {
      recipientIds = [...activity.assigneeIds, activity.createdBy, ...acceptedCollaborators];
      title = activity.status === 'resolved' ? '✅ Atividade avulsa concluída' : '🔄 Situação da atividade atualizada';
    } else if (previous && previous.dueDate !== activity.dueDate) {
      recipientIds = [...activity.assigneeIds, ...acceptedCollaborators];
      title = activity.dueDate ? '📅 Prazo da atividade atualizado' : '📅 Prazo removido da atividade';
      if (activity.dueDate) body = `${body} · ${activity.dueDate.split('-').reverse().join('/')}`;
    } else if (previous && previous.commentCount < activity.commentCount) {
      recipientIds = [...activity.assigneeIds, activity.createdBy, ...acceptedCollaborators];
      title = '💬 Novo comentário na atividade avulsa';
    } else if (previous && previous.attachmentCount < activity.attachmentCount) {
      recipientIds = [...activity.assigneeIds, activity.createdBy, ...acceptedCollaborators];
      title = '📎 Novo anexo na atividade avulsa';
    } else return;
    await sendActivityPush({
      database, appId: event.params.appId, companyId: event.params.companyId,
      recipientIds, actorId, title, body, type, threadId: '', messageId: activityId,
      eventId: `standalone-activity-change-${activityId}-${Number(after.updatedAt || Date.now())}`,
    });
  },
);

export const cleanupDeletedDocumentFile = onDocumentDeleted(
  "artifacts/{appId}/public/data/companies/{companyId}/documents/{documentId}",
  async (event) => {
    const companyId = String(event.params.companyId || '');
    const filePath = storagePathFromFileRecord(event.data?.data()?.file);
    if (!companyId || !filePath.startsWith(`companies/${companyId}/users/`) || !filePath.includes('/documents/')) return;
    await getStorage().bucket().file(filePath).delete({ignoreNotFound: true});
  },
);

export const cleanupDeletedActivityFiles = onDocumentDeleted(
  "artifacts/{appId}/public/data/companies/{companyId}/activities/{activityId}",
  async (event) => {
    const companyId = String(event.params.companyId || '');
    const attachments = event.data?.data()?.attachments;
    if (!companyId || !Array.isArray(attachments)) return;
    const paths = [...new Set(attachments.map(storagePathFromFileRecord).filter((filePath) =>
      filePath.startsWith(`companies/${companyId}/users/`) && filePath.includes('/attachments/')) )];
    await Promise.all(paths.map((filePath) => getStorage().bucket().file(filePath).delete({ignoreNotFound: true})));
  },
);

type ConversationDeadlineStage = 'due_soon' | 'due_today' | 'overdue';
type ConversationDeadlineItem = {
  appId: string;
  companyId: string;
  threadId: string;
  dueDate: string;
  stage: ConversationDeadlineStage;
  subject: string;
  participants: string[];
  ticketNumber: number;
  timestamp: number;
};

type ActivityDeadlineItem = {
  appId: string;
  companyId: string;
  threadId: string;
  messageId: string;
  dueDate: string;
  stage: ConversationDeadlineStage;
  subject: string;
  recipientIds: string[];
};

const saoPauloCivilDate = (dayOffset = 0) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value || 0);
  const shifted = new Date(Date.UTC(part('year'), part('month') - 1, part('day') + dayOffset));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
};

const deadlineNotificationCopy = (stage: ConversationDeadlineStage) => {
  if (stage === 'due_soon') return {title: '⏰ Prazo de conversa vence amanhã', prefix: 'Prazo amanhã'};
  if (stage === 'due_today') return {title: '⚠️ Prazo de conversa vence hoje', prefix: 'Prazo hoje'};
  return {title: '🚨 Conversa com prazo vencido', prefix: 'Em atraso'};
};

const activityDeadlineNotificationCopy = (stage: ConversationDeadlineStage) => {
  if (stage === 'due_soon') return {title: '⏰ Atividade vence amanhã', prefix: 'Prazo amanhã'};
  if (stage === 'due_today') return {title: '⚠️ Atividade vence hoje', prefix: 'Prazo hoje'};
  return {title: '🚨 Atividade com prazo vencido', prefix: 'Em atraso'};
};

export const notifyConversationDeadlines = onSchedule({
  schedule: '0 9 * * *',
  timeZone: 'America/Sao_Paulo',
  retryCount: 1,
  maxInstances: 1,
}, async () => {
  const database = getFirestore();
  const notificationDate = saoPauloCivilDate();
  const tomorrow = saoPauloCivilDate(1);
  const deadlineStage = (dueDate: string): ConversationDeadlineStage | undefined => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return undefined;
    if (dueDate < notificationDate) return 'overdue';
    if (dueDate === notificationDate) return 'due_today';
    if (dueDate === tomorrow) return 'due_soon';
    return undefined;
  };
  const conversations = new Map<string, ConversationDeadlineItem>();
  const activities = new Map<string, ActivityDeadlineItem>();
  const appId = 'comunica-salvador';
  const companies = await database.collection(`artifacts/${appId}/public/data/companies`).get();
  for (const company of companies.docs) {
    const companyId = company.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(companyId)) continue;
    const messageSnapshot = await company.ref.collection('messages').where('dueDate', '>', '').where('dueDate', '<=', tomorrow).get();
    messageSnapshot.docs.forEach((messageDocument) => {
      const content = messageDocument.data();
      const threadId = String(content.threadId || '');
      const dueDate = String(content.dueDate || '');
      const stage = deadlineStage(dueDate);
      const participants = Array.isArray(content.participants)
        ? [...new Set(content.participants.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)))]
        : [];
      const mutedBy = Array.isArray(content.mutedBy)
        ? content.mutedBy.filter((id): id is string => typeof id === 'string')
        : [];
      const notifiedParticipants = participants.filter((id) => !mutedBy.includes(id));
      if (!/^[a-zA-Z0-9_-]+$/.test(threadId) || !stage || participants.length === 0 || content.completedAt) return;
      const key = `${appId}/${companyId}/${threadId}`;
      const timestamp = Number(content.timestamp || 0);
      const previous = conversations.get(key);
      if (!previous || timestamp >= previous.timestamp) {
        conversations.set(key, {
          appId, companyId, threadId, dueDate, stage,
          subject: String(content.subject || 'Conversa sem assunto').slice(0, 140),
          participants: notifiedParticipants,
          ticketNumber: Number(content.ticketNumber || 0),
          timestamp,
        });
      }
    });

    const activitySnapshot = await company.ref.collection('messages').where('activity.dueDate', '>', '').where('activity.dueDate', '<=', tomorrow).get();
    activitySnapshot.docs.forEach((messageDocument) => {
      const content = messageDocument.data();
      const activity = messageActivityData(content.activity);
      const threadId = String(content.threadId || '');
      const dueDate = activity?.dueDate || '';
      const stage = deadlineStage(dueDate);
      if (!activity || activity.status === 'resolved' || !stage || !/^[a-zA-Z0-9_-]+$/.test(threadId)) return;
      const mutedBy = Array.isArray(content.mutedBy) ? content.mutedBy.filter((id): id is string => typeof id === 'string') : [];
      const recipientIds = (activity.assigneeIds.length > 0 ? activity.assigneeIds : [activity.createdBy].filter(Boolean))
        .filter((id) => !mutedBy.includes(id));
      if (recipientIds.length === 0) return;
      activities.set(`${appId}/${companyId}/${messageDocument.id}`, {
        appId, companyId, threadId, messageId: messageDocument.id, dueDate, stage, recipientIds,
        subject: String(content.subject || content.content || 'Atividade da conversa').slice(0, 160),
      });
    });

    const standaloneActivitySnapshot = await company.ref.collection('activities').where('dueDate', '>', '').where('dueDate', '<=', tomorrow).get();
    standaloneActivitySnapshot.docs.forEach((activityDocument) => {
      const content = activityDocument.data();
      const activity = messageActivityData(content);
      const dueDate = activity?.dueDate || '';
      const stage = deadlineStage(dueDate);
      if (!activity || activity.status === 'resolved' || !stage) return;
      const recipientIds = activity.assigneeIds.length > 0 ? activity.assigneeIds : [activity.createdBy].filter(Boolean);
      if (recipientIds.length === 0) return;
      activities.set(`${appId}/${companyId}/standalone/${activityDocument.id}`, {
        appId, companyId, threadId: '', messageId: activityDocument.id, dueDate, stage, recipientIds,
        subject: String(content.title || 'Atividade avulsa').slice(0, 160),
      });
    });
  }

  const companyUsers = new Map<string, Map<string, string[]>>();
  for (const conversation of conversations.values()) {
    const companyKey = `${conversation.appId}/${conversation.companyId}`;
    if (!companyUsers.has(companyKey)) {
      const users = await database.collection(`artifacts/${conversation.appId}/public/data/companies/${conversation.companyId}/users`).get();
      const optedIn = users.docs.filter(user => notificationEnabled(user.data().notificationPreferences, 'inbox'));
      companyUsers.set(companyKey, new Map(optedIn.map((user) => [
        user.id,
        Array.isArray(user.data().pushTokens)
          ? user.data().pushTokens.filter((token: unknown): token is string => typeof token === 'string' && token.length > 0)
          : [],
      ])));
    }
    const receiptId = `deadline-${conversation.threadId}-${conversation.dueDate}-${conversation.stage}-${notificationDate}`;
    const receiptRef = database.doc(`artifacts/${conversation.appId}/public/data/companies/${conversation.companyId}/notificationReceipts/${receiptId}`);
    const acquired = await database.runTransaction(async (transaction) => {
      if ((await transaction.get(receiptRef)).exists) return false;
      transaction.create(receiptRef, {
        type: 'conversation_deadline', threadId: conversation.threadId, dueDate: conversation.dueDate,
        stage: conversation.stage, notificationDate, status: 'processing', createdAt: Date.now(),
      });
      return true;
    });
    if (!acquired) continue;

    try {
      const users = companyUsers.get(companyKey)!;
      const tokens = conversation.participants.flatMap((participantId) => users.get(participantId) || []);
      tokens.push(...await getSupportNotificationTokens(database, conversation.appId, conversation.participants, '', 'inbox'));
      const uniqueTokens = [...new Set(tokens)];
      if (uniqueTokens.length === 0) {
        await receiptRef.set({status: 'no_registered_devices', completedAt: Date.now()}, {merge: true});
        continue;
      }
      const copy = deadlineNotificationCopy(conversation.stage);
      const ticket = conversation.ticketNumber > 0 ? `#${String(conversation.ticketNumber).padStart(6, '0')} · ` : '';
      const body = `${copy.prefix}: ${ticket}${conversation.subject}`.slice(0, 220);
      let successCount = 0;
      let failureCount = 0;
      for (let index = 0; index < uniqueTokens.length; index += 500) {
        const response = await getMessaging().sendEachForMulticast({
          tokens: uniqueTokens.slice(index, index + 500),
          notification: {title: copy.title, body},
          data: {
            type: 'message_deadline', companyId: conversation.companyId, threadId: conversation.threadId,
            dueDate: conversation.dueDate, stage: conversation.stage, eventId: receiptId,
          },
          webpush: {
            headers: {Urgency: 'high', TTL: '3600'},
            notification: {icon: '/pwa/icon-192.png', tag: receiptId, renotify: false},
            fcmOptions: {link: `https://comunica-info.web.app/?messageCompany=${encodeURIComponent(conversation.companyId)}&messageThread=${encodeURIComponent(conversation.threadId)}`},
          },
          android: {priority: 'high', ttl: 60 * 60 * 1000, notification: {tag: receiptId, sound: 'default'}},
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
      }
      await receiptRef.set({status: 'delivered', successCount, failureCount, completedAt: Date.now()}, {merge: true});
    } catch (error) {
      console.error('Conversation deadline notification failed', {
        companyId: conversation.companyId, threadId: conversation.threadId, stage: conversation.stage, error,
      });
      await receiptRef.delete();
      throw error;
    }
  }

  for (const activity of activities.values()) {
    const receiptId = `activity-deadline-${activity.messageId}-${activity.dueDate}-${activity.stage}-${notificationDate}`;
    const receiptRef = database.doc(`artifacts/${activity.appId}/public/data/companies/${activity.companyId}/notificationReceipts/${receiptId}`);
    const acquired = await database.runTransaction(async (transaction) => {
      if ((await transaction.get(receiptRef)).exists) return false;
      transaction.create(receiptRef, {
        type: 'activity_deadline', threadId: activity.threadId, messageId: activity.messageId,
        dueDate: activity.dueDate, stage: activity.stage, notificationDate, status: 'processing', createdAt: Date.now(),
      });
      return true;
    });
    if (!acquired) continue;

    try {
      const copy = activityDeadlineNotificationCopy(activity.stage);
      const delivery = await sendActivityPush({
        database, appId: activity.appId, companyId: activity.companyId,
        recipientIds: activity.recipientIds, actorId: '', title: copy.title,
        body: `${copy.prefix}: ${activity.subject}`, type: 'activity_deadline',
        threadId: activity.threadId, messageId: activity.messageId, eventId: receiptId,
      });
      await receiptRef.set({
        status: delivery.successCount > 0 ? 'delivered' : 'no_registered_devices',
        ...delivery, completedAt: Date.now(),
      }, {merge: true});
    } catch (error) {
      console.error('Activity deadline notification failed', {
        companyId: activity.companyId, messageId: activity.messageId, stage: activity.stage, error,
      });
      await receiptRef.delete();
      throw error;
    }
  }
});




export const saveScheduleCoverage = onCall({region: 'us-central1', maxInstances: 3}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente no Comunica.');
  return saveCoverageSettings(getFirestore(), String(request.data?.companyId || ''), {
    uid: request.auth.uid, companyId: String(request.auth.token.companyId || ''), isDeveloper: request.auth.token.isDeveloper === true,
  }, request.data?.requirements, Number(request.data?.expectedVersion));
});

export const approvePurchaseQuote = onCall({region: 'us-central1', maxInstances: 3}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre novamente no Comunica.');
  const companyId = String(request.data?.companyId || '');
  if (request.auth.token.companyId !== companyId || request.auth.token.isDeveloper === true) {
    throw new HttpsError('permission-denied', 'Sem acesso à empresa selecionada.');
  }
  return approvePurchaseQuoteGroup(getFirestore(), companyId, String(request.data?.bundleId || ''), request.auth.uid, String(request.data?.requestId || ''), request.data?.expectedItems);
});

/** Independent of deadlines: remind about unread messages and 24-hour inactivity. */
export const notifyPendingReminders = onSchedule({
  schedule: '0 9 * * *',
  timeZone: 'America/Sao_Paulo',
  retryCount: 1,
  maxInstances: 1,
}, async () => {
  const database = getFirestore();
  const now = Date.now();
  const notificationDate = saoPauloCivilDate();
  const appId = 'comunica-salvador';
  const companies = await database.collection(`artifacts/${appId}/public/data/companies`).get();
  let failed = false;
  let delivered = 0;
  for (const company of companies.docs) {
    const companyId = company.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(companyId)) continue;
    const [messages, activities] = await Promise.all([
      company.ref.collection('messages').select(
        'threadId', 'senderId', 'participants', 'readBy', 'mutedBy',
        'timestamp', 'subject', 'completedAt', 'activity',
      ).get(),
      company.ref.collection('activities').select(
        'title', 'status', 'assigneeIds', 'createdBy', 'createdAt', 'updatedAt',
      ).get(),
    ]);
    const reminders = buildPendingReminders(
      messages.docs.map(item => ({...item.data(), id: item.id})),
      activities.docs.map(item => ({...item.data(), id: item.id})),
      now,
    );
    for (const reminder of reminders) {
      const receiptId = `pending-${reminder.key}-${notificationDate}`;
      const receiptRef = company.ref.collection('notificationReceipts').doc(receiptId);
      const acquired = await database.runTransaction(async transaction => {
        const existing = await transaction.get(receiptRef);
        // Allow recovery after an interrupted execution, retaining same-day deduplication.
        if (existing.exists && !(existing.data()?.status === 'processing' &&
            now - Number(existing.data()?.createdAt || now) > 10 * 60 * 1000)) return false;
        transaction.set(receiptRef, {
          type: 'pending_reminder', kind: reminder.kind, notificationDate,
          threadId: reminder.threadId, messageId: reminder.messageId,
          status: 'processing', createdAt: now,
        });
        return true;
      });
      if (!acquired) continue;
      try {
        const delivery = await sendActivityPush({
          database, appId, companyId, recipientIds: reminder.recipientIds,
          actorId: '', title: reminder.title, body: reminder.body,
          type: reminder.kind === 'unread' ? 'message' : 'activity_update',
          threadId: reminder.threadId, messageId: reminder.messageId, eventId: receiptId,
        });
        if (delivery.successCount === 0 && delivery.failureCount > 0) {
          throw new Error('No pending reminder could be delivered to registered devices.');
        }
        await receiptRef.set({
          status: delivery.successCount > 0 ? 'delivered' : 'no_registered_devices',
          ...delivery, completedAt: Date.now(),
        }, {merge: true});
        delivered += delivery.successCount;
      } catch (error) {
        failed = true;
        await receiptRef.delete();
        console.error('Pending reminder failed', {companyId, kind: reminder.kind, error});
      }
    }
  }
  console.info('Pending reminders completed', {notificationDate, delivered, failed});
  if (failed) throw new Error('Some pending reminders failed; retry requested.');
});


export const purchaseWorkspace = onCall({region:'us-central1', invoker:'public', maxInstances:3, timeoutSeconds:30}, async request => {
  try {
    const {purchaseWorkspaceAction} = await import('./purchaseWorkspace.js');
    return await purchaseWorkspaceAction(getFirestore(), request.data || {}, request.auth);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'Confira os dados da cotação.');
  }
});

export const surveyWorkspace = onCall({region:'us-central1',invoker:'public',maxInstances:3,timeoutSeconds:60},async request=>{
 const {surveyWorkspaceAction}=await import('./surveyWorkspace.js');
 return surveyWorkspaceAction(getFirestore(),request.data || {},request.auth,request.rawRequest.ip || 'unknown');
});

export const timeDeviceVerification = onCall({invoker: 'public', maxInstances: 2}, async request => {
  const {timeDevice} = await import('./timeDevice.js');
  return timeDevice(getFirestore(), request);
});

export const notifyTimePunchReminders = onSchedule({
  schedule: '* * * * *',
  timeZone: 'America/Sao_Paulo',
  maxInstances: 1,
  retryCount: 1,
}, async event => {
  const minute = new Date(event.scheduleTime);
  if (!Number.isFinite(minute.getTime()) || Date.now() - minute.getTime() > 300_000) return;
  const {sendDuePunchReminders} = await import('./timePunchReminders.js');
  await sendDuePunchReminders(getFirestore(), new Date());
});

import {editUnusedRubric} from './editPayrollRubric';
export const editPayrollRubric = onCall({region:'us-central1', invoker:'public', maxInstances:3, timeoutSeconds:120}, editUnusedRubric);
