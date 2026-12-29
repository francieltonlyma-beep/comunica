import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INBOX_ATTACHMENT_RETENTION_MS, inboxMessageAttachments, inboxAttachmentExpired, inboxAttachmentSelectionError } from '../src/inboxAttachments.js';
test('preserva o anexo legado e não duplica a primeira entrada do novo formato', () => {
  const a = {name:'a.pdf'}, b = {name:'b.pdf'};
  assert.deepEqual(inboxMessageAttachments({attachment:a}), [a]);
  assert.deepEqual(inboxMessageAttachments({attachment:a, attachments:[a,b]}), [a,b]);
  assert.deepEqual(inboxMessageAttachments({}), []);
});
test('limita quantidade cumulativa e tamanho individual', () => {
  const file = {size:5*1024*1024};
  assert.equal(inboxAttachmentSelectionError(Array(10).fill(file)), '');
  assert.ok(inboxAttachmentSelectionError([file], Array(10).fill(file)));
  assert.ok(inboxAttachmentSelectionError([{size:file.size+1}]));
  assert.ok(inboxAttachmentSelectionError([{size:0}]));
});
test('a expiração preserva registros legados e ocorre aos 120 dias', () => {
  const start=1000, expiry=start+INBOX_ATTACHMENT_RETENTION_MS;
  assert.equal(inboxAttachmentExpired({}, expiry),false);
  assert.equal(inboxAttachmentExpired({expiresAt:expiry}, expiry-1),false);
  assert.equal(inboxAttachmentExpired({expiresAt:expiry},expiry),true);
});
