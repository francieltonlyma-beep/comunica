export const INBOX_ATTACHMENT_LIMIT = 10;
export const INBOX_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const INBOX_ATTACHMENT_RETENTION_MS = 120 * 24 * 60 * 60 * 1000;
export const INBOX_ATTACHMENT_EXPIRED = 'Este anexo expirou. Solicite ao remetente o reenvio do arquivo.';

export function inboxMessageAttachments(message) {
  return Array.isArray(message?.attachments) && message.attachments.length
    ? message.attachments : message?.attachment ? [message.attachment] : [];
}

export function inboxAttachmentExpired(file, now = Date.now()) {
  return Number(file?.expiresAt) > 0 && Number(file.expiresAt) <= now;
}

export function inboxAttachmentSelectionError(files, existing = []) {
  if (files.length + existing.length > INBOX_ATTACHMENT_LIMIT) return 'Você pode anexar até 10 arquivos por mensagem.';
  if (files.some(file => file.size <= 0 || file.size > INBOX_ATTACHMENT_MAX_BYTES)) return 'Cada anexo deve ter até 5 MB e não pode estar vazio.';
  return '';
}
