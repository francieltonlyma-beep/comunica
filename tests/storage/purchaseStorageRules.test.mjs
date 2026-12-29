import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';
import { readFileSync } from 'node:fs';

const env = await initializeTestEnvironment({
  projectId: 'demo-comunica',
  firestore: { host: '127.0.0.1', port: 8088, rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  storage: { host: '127.0.0.1', port: 9199, rules: readFileSync(new URL('../../storage.rules', import.meta.url), 'utf8') },
});
const companyId = 'company-a';
const purchaseId = 'purchase123';
const userId = 'employee';
const fileName = '123-photo.jpg';
const path = `companies/${companyId}/users/${userId}/attachments/${fileName}`;
const bucket = 'gs://demo-comunica.appspot.com';
try {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const base = `artifacts/comunica-salvador/public/data/companies/${companyId}`;
    await setDoc(doc(db, base), { codeBlocked: false });
    await setDoc(doc(db, `${base}/users/${userId}`), { isAdmin: false });
    await setDoc(doc(db, `${base}/purchaseRequests/${purchaseId}`), {
      requesterId: userId, participantIds: [userId], status: 'requested',
    });
  });
  const uploader = env.authenticatedContext(userId, {
    companyId, uploadAuthorized: true, uploadCompanyId: companyId, uploadFolder: 'attachments',
    uploadFileName: fileName, uploadSize: 3, uploadContentType: 'image/jpeg', uploadPurchaseId: purchaseId,
  });
  const target = ref(uploader.storage(bucket), path);
  await assertSucceeds(uploadBytes(target, new Uint8Array([1, 2, 3]), {
    contentType: 'image/jpeg', customMetadata: { ownerUid: userId, purchaseId },
  }));
  console.log('PASS: anexo da compra enviado com autorização vinculada ao pedido');

  const mismatched = env.authenticatedContext('other', {
    companyId, uploadAuthorized: true, uploadCompanyId: companyId, uploadFolder: 'attachments',
    uploadFileName: fileName, uploadSize: 3, uploadContentType: 'image/jpeg', uploadPurchaseId: 'different',
  });
  await assertFails(uploadBytes(ref(mismatched.storage(bucket), `companies/${companyId}/users/other/attachments/${fileName}`),
    new Uint8Array([1, 2, 3]), {contentType:'image/jpeg', customMetadata:{ownerUid:'other',purchaseId}}));

  const reader = env.authenticatedContext(userId, {companyId, purchaseReadId: purchaseId, purchaseReadPath: path});
  await assertSucceeds(getBytes(ref(reader.storage(bucket), path)));
  const other = env.authenticatedContext('other', {companyId, purchaseReadId: 'different', purchaseReadPath: path});
  await assertFails(getBytes(ref(other.storage(bucket), path)));
  console.log('PASS: upload e leitura exigem autorização para o pedido e arquivo exatos');

  const activityId = 'activity-private';
  const activityFile = '456-notes.txt';
  const activityPath = `companies/${companyId}/users/${userId}/attachments/${activityFile}`;
  const activityDoc = `artifacts/comunica-salvador/public/data/companies/${companyId}/activities/${activityId}`;
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), activityDoc), { createdBy: userId, assigneeIds: ['responsible'], departmentId: 'finance' });
  });
  const activityUploader = env.authenticatedContext(userId, {
    companyId, uploadAuthorized: true, uploadCompanyId: companyId, uploadFolder: 'attachments',
    uploadFileName: activityFile, uploadSize: 3, uploadContentType: 'text/plain',
  });
  await assertSucceeds(uploadBytes(ref(activityUploader.storage(bucket), activityPath), new Uint8Array([1, 2, 3]),
    { contentType: 'text/plain', customMetadata: { ownerUid: userId, activityId } }));
  const activityClaims = { activityReadId: activityId, activityReadPath: activityPath, activityReadUntil: Date.now() + 120_000 };
  const activityReader = (uid, claims = activityClaims) => ref(env.authenticatedContext(uid, claims).storage(bucket), activityPath);
  await assertSucceeds(getBytes(activityReader('responsible')));
  await assertFails(getBytes(activityReader('unrelated')));
  await assertFails(getBytes(activityReader(userId, { ...activityClaims, activityReadPath: path })));
  await assertFails(getBytes(activityReader(userId, { ...activityClaims, activityReadUntil: Date.now() - 1 })));
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), activityDoc), { assigneeIds: ['replacement'] });
  });
  await assertFails(getBytes(activityReader('responsible')));
  await assertSucceeds(getBytes(activityReader('replacement')));
  console.log('PASS: anexo da atividade verifica arquivo, prazo e envolvimento atual do colaborador.');

  // The inbox has its own path, a message-bound upload claim and a smaller limit.
  const inboxId = 'msg-inbox-test';
  const inboxName = 'inbox-test.txt';
  const inboxPath = `companies/${companyId}/users/${userId}/inbox-attachments/${inboxName}`;
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const base = `artifacts/comunica-salvador/public/data/companies/${companyId}`;
    await setDoc(doc(db, `${base}/users/recipient`), {isAdmin:false});
    await setDoc(doc(db, `${base}/users/unrelated`), {isAdmin:false});
    await setDoc(doc(db, `${base}/messages/${inboxId}`), {senderId:userId, participants:[userId,'recipient']});
  });
  const inboxClaims = {companyId, uploadAuthorized:true, uploadCompanyId:companyId, uploadFolder:'inbox-attachments',
    uploadFileName:inboxName, uploadSize:3, uploadContentType:'text/plain', uploadMessageId:inboxId};
  const inboxUploader = env.authenticatedContext(userId,inboxClaims);
  const inboxMetadata = {contentType:'text/plain',customMetadata:{ownerUid:userId,messageId:inboxId}};
  await assertFails(uploadBytes(ref(inboxUploader.storage(bucket), inboxPath),new Uint8Array(3),
    {...inboxMetadata,customMetadata:{ownerUid:userId,messageId:'msg-other'}}));
  await assertSucceeds(uploadBytes(ref(inboxUploader.storage(bucket), inboxPath),new Uint8Array(3),inboxMetadata));

  const readClaims = {inboxReadCompanyId:companyId,inboxReadMessageId:inboxId,inboxReadPath:inboxPath,inboxReadUntil:Date.now()+60_000};
  const inboxReader = (claims = readClaims) => ref(env.authenticatedContext('recipient',claims).storage(bucket),inboxPath);
  await assertFails(getBytes(inboxReader({companyId})));
  await assertSucceeds(getBytes(inboxReader()));
  await assertFails(getBytes(inboxReader({...readClaims,inboxReadMessageId:'msg-other'})));
  await assertFails(getBytes(inboxReader({...readClaims,inboxReadPath:path})));
  await assertFails(getBytes(inboxReader({...readClaims,inboxReadUntil:Date.now()-1})));
  await assertFails(getBytes(ref(env.authenticatedContext('unrelated',{companyId}).storage(bucket),inboxPath)));
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), `artifacts/comunica-salvador/public/data/companies/${companyId}/users/recipient`), {terminationDate:'2026-12-29'});
  });
  await assertFails(getBytes(inboxReader()));
  const oversizedName = 'oversized.txt';
  const oversized = env.authenticatedContext(userId,{...inboxClaims,uploadFileName:oversizedName,uploadSize:5*1024*1024+1});
  await assertFails(uploadBytes(ref(oversized.storage(bucket),`companies/${companyId}/users/${userId}/inbox-attachments/${oversizedName}`),
    new Uint8Array(5*1024*1024+1),inboxMetadata));
  console.log('PASS: limites e autorização de anexos da caixa de entrada');

  await env.withSecurityRulesDisabled(async context => {
    await deleteDoc(doc(context.firestore(), `artifacts/comunica-salvador/public/data/companies/${companyId}/users/${userId}`));
  });
  await assertFails(getBytes(ref(reader.storage(bucket), path)));
  const revokedFile = 'revoked-photo.jpg';
  const revoked = env.authenticatedContext(userId, {
    companyId, uploadAuthorized: true, uploadCompanyId: companyId, uploadFolder: 'attachments',
    uploadFileName: revokedFile, uploadSize: 3, uploadContentType: 'image/jpeg', uploadPurchaseId: purchaseId,
  });
  await assertFails(uploadBytes(ref(revoked.storage(bucket), `companies/${companyId}/users/${userId}/attachments/${revokedFile}`),
    new Uint8Array([1, 2, 3]), {contentType:'image/jpeg', customMetadata:{ownerUid:userId,purchaseId}}));

} finally {
  await env.cleanup();
}
