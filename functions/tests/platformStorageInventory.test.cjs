const test = require('node:test');
const assert = require('node:assert/strict');
const {isExpiredInboxObject,storageClassification} = require('../lib/platformStorageInventory');
const now = Date.parse('2026-12-29T00:00:00Z');
const expiry = 120*24*60*60*1000;
const inbox = 'companies/company-a/users/employee/inbox-attachments/file.txt';
test('retention only affects new inbox documents at 120 days',()=>{
 const metadata = {timeCreated:new Date(now-expiry).toISOString(),metadata:{messageId:'msg-test'}};
 assert.equal(isExpiredInboxObject(inbox,metadata,now),true);
 assert.equal(isExpiredInboxObject(inbox,metadata,now-1),false);
 assert.equal(isExpiredInboxObject(inbox.replace('inbox-attachments','attachments'),metadata,now),false);
 assert.equal(isExpiredInboxObject(inbox,{...metadata,metadata:{messageId:'msg-test',activityId:'activity-1'}},now),false);
 assert.equal(isExpiredInboxObject(inbox,{...metadata,metadata:{messageId:'msg-test',purchaseId:'p1'}},now),false);
 assert.equal(isExpiredInboxObject('career-resumes/company-a/v/c/resume',metadata,now),false);
});
test('inventory classifies companies, modules and unknown files',()=>{
 assert.deepEqual(storageClassification(inbox),{companyId:'company-a',module:'Caixa de entrada'});
 assert.deepEqual(storageClassification('career-resumes/company-b/v/c/resume'),{companyId:'company-b',module:'Currículos'});
 assert.deepEqual(storageClassification('companies/company-a/users/e/attachments/file',{purchaseId:'p1'}),{companyId:'company-a',module:'Compras'});
 assert.deepEqual(storageClassification('other/file'),{companyId:'',module:'Outros arquivos'});
});

const {resolveInboxAttachment} = require('../lib/inboxAttachmentRead');
test('inbox authorization checks participant, exact stored path and expiry', () => {
  const item = {name:'anexo.txt',storagePath:inbox,expiresAt:now+1000};
  const message = {participants:['sender','recipient'],senderId:'sender',attachments:[item]};
  assert.deepEqual(resolveInboxAttachment(message,'recipient',false,inbox,now),{name:'anexo.txt'});
  assert.equal(resolveInboxAttachment(message,'unrelated',false,inbox,now),null);
  assert.equal(resolveInboxAttachment(message,'recipient',false,inbox+'-other',now),null);
  assert.equal(resolveInboxAttachment(message,'recipient',false,inbox,now+1000),null);
  assert.equal(resolveInboxAttachment(undefined,'recipient',false,inbox,now),null);
  assert.deepEqual(resolveInboxAttachment(message,'support',true,inbox,now),{name:'anexo.txt'});
});
