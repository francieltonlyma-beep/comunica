import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const appSource = readWorkspaceSource('communication');
const storageRules = readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
const functionsSource = readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');

test('uploads carry owner and record identifiers used by storage authorization', () => {
  assert.match(appSource, /customMetadata = Object\.fromEntries\(Object\.entries\(\{ ownerUid: uploader\.uid, \.\.\.accessMetadata \}\)/);
  assert.match(appSource, /uploadFileToStorage\([\s\S]{0,160}file,[\s\S]{0,80}'documents',[\s\S]{0,80}\{ documentId \}/);
  assert.match(appSource, /uploadFileToStorage\(file, 'inbox-attachments', \{ messageId, threadId \}\)/);
  assert.match(storageRules, /resource\.metadata\.get\('messageId', ''\) == request\.auth\.token\.get\('uploadMessageId', ''\)/);
  assert.match(storageRules, /resource\.metadata\.get\('documentId'/);
  assert.match(storageRules, /resource\.metadata\.get\('messageId'/);
  assert.match(storageRules, /uploadCompanyId/);
  assert.match(storageRules, /uploadFolder/);
  assert.match(storageRules, /uploadFileName/);
  assert.match(storageRules, /uploadSize/);
  assert.match(storageRules, /uploadContentType/);
  assert.match(storageRules, /function currentSessionUpload\(companyId, userId, folder\)/);
  assert.match(storageRules, /folder == 'images'[\s\S]*?request\.auth\.token\.get\('companyId', ''\) == companyId/);
  assert.match(storageRules, /boundUpload\(companyId, userId, folder, fileName\)/);
  assert.match(storageRules, /folder in \['avatars', 'images', 'whistleblowing-poster'\]\s*&& \(activeEmployee\(companyId\) \|\| activePlatformSupport\(\)\)/);
  assert.match(storageRules, /allow create:[\s\S]*?\(activeEmployee\(companyId\) \|\| activePlatformSupport\(\)\)\s*&& boundUpload/);
});

test('restricted files are downloaded through authenticated storage reads', () => {
  assert.match(appSource, /const fileRef = ref\(storage, file\.storagePath \|\| fileUrl\)/);
  assert.match(appSource, /getBlob\(fileRef\)/);
  assert.match(appSource, /handleDownload\(item\.file, item\.file\?\.name\)/);
  assert.match(appSource, /inboxMessageAttachments\(msg\)\.map\(\(file, index\)/);
  assert.match(appSource, /handleDownload\(file, file\.name\)/);
  assert.match(appSource, /httpsCallable\(functionsClient, 'authorizeInboxAttachmentRead'\)/);
  assert.match(appSource, /await getBlob\(ref\(getStorage\(temporaryApp\), storagePath\)\)/);
  assert.match(storageRules, /request\.auth\.token\.get\('inboxReadUntil', 0\) > request\.time\.toMillis\(\)/);
});

test('mobile attachments separate preview from direct downloads', () => {
  assert.match(appSource, /const isNativeContainer = Boolean\(window\.cordova \|\| window\.Capacitor\)/);
  assert.match(appSource, /isMobileBrowser && \(isNativeContainer \|\| expectsInlinePreview\)/);
  assert.match(appSource, /const authenticatedUrl = await waitForFileAccess\(getDownloadURL\(fileRef\)\)/);
  assert.match(appSource, /previewWindow\.location\.href = authenticatedUrl/);
  assert.match(appSource, /const blob = await waitForFileAccess\(isRetainedInboxFile \? readRetainedInboxBlob\(file\) : getBlob\(fileRef\)\)/);
  assert.match(appSource, /link\.download = fileName/);
  assert.doesNotMatch(appSource, /window\.location\.assign\(authenticatedUrl\)/);
});

test('file access has a timeout and closes the temporary preview on errors', () => {
  assert.match(appSource, /Tempo esgotado ao preparar o arquivo/);
  assert.match(appSource, /if \(previewWindow && !previewWindow\.closed\) previewWindow\.close\(\)/);
});
test('Firebase download URLs open directly during the original click', () => {
  assert.match(appSource, /const hasDirectFirebaseUrl = !isRetainedInboxFile && \/\^https:/);
  assert.match(appSource, /if \(!isRetainedInboxFile && isMobileBrowser && \(isNativeContainer \|\| expectsInlinePreview\)\)/);
  assert.match(appSource, /const directWindow = window\.open\(fileUrl, '_blank'\)/);
  assert.match(appSource, /directLink\.href = fileUrl/);
  assert.doesNotMatch(appSource, /const isLegacyTokenUrl/);
});
test('document deletion also removes its physical object', () => {
  assert.match(appSource, /deleteStoredFile\(documentItem\?\.file\)/);
  assert.match(functionsSource, /export const cleanupDeletedDocumentFile = onDocumentDeleted/);
  assert.match(functionsSource, /getStorage\(\)\.bucket\(\)\.file\(filePath\)\.delete\(\{ignoreNotFound: true\}\)/);
});
