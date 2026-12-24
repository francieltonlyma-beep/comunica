import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = readWorkspaceSource('services');
const storageRules = fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
const firestoreRules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const functionsSource = fs.readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');

test('activity details expose comments, files and history for both activity sources', () => {
  assert.match(app, /Comentários \(\$\{activity\.comments\.length\}\)/);
  assert.match(app, /Anexos \(\$\{activity\.attachments\.length\}\)/);
  assert.match(app, /Histórico \(\$\{activity\.history\.length\}\)/);
  assert.match(app, /handleAddActivityComment/);
  assert.match(app, /handleActivityAttachmentUpload/);
  assert.match(app, /Abrir mensagem original/);
});

test('standalone activity attachments are bound to an existing tenant activity', () => {
  assert.match(storageRules, /function activityPath\(companyId, activityId\)/);
  assert.match(storageRules, /firestore\.get\(activityPath\(companyId, activityId\)\)/);
  assert.match(functionsSource, /export const authorizeActivityAttachmentRead = onCall/);
  assert.match(storageRules, /get\('activityId', ''\)\.matches\('\(activity\|recurring\)-\.\+'\)/);
  assert.match(app, /\{ activityId: row\.id \}/);
});

test('a recurring occurrence starts with clean collaboration data and its own history', () => {
  assert.match(functionsSource, /comments: \[\], attachments: \[\]/);
  assert.match(functionsSource, /Próxima ocorrência criada automaticamente/);
});

test('deleting a standalone activity also removes its stored attachments', () => {
  assert.match(functionsSource, /export const cleanupDeletedActivityFiles = onDocumentDeleted/);
  assert.match(functionsSource, /filePath\.includes\('\/attachments\/'\)/);
});

test('standalone invitations alert the invitee and require their own response', () => {
  assert.match(app, /Convites para participar/);
  assert.match(app, /handleRespondActivityInvitation/);
  assert.match(functionsSource, /Convite para participar de uma atividade/);
  assert.match(firestoreRules, /function respondsToActivityInvitation/);
  assert.match(firestoreRules, /after\.diff\(before\)\.affectedKeys\(\)\.hasOnly\(\[uid\]\)/);
});
