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
