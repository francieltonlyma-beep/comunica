// Resolve only attachment records listed on the actual message, never a caller's URL.
export function resolveInboxAttachment(
  message: Record<string, unknown> | undefined,
  uid: string,
  support: boolean,
  storagePath: string,
  now: number,
) {
  if (!message) return null;
  const isParticipant = (Array.isArray(message.participants) && message.participants.includes(uid))
    || message.senderId === uid || message.receiverId === uid;
  if (!support && !isParticipant) return null;
  const files = Array.isArray(message.attachments) && message.attachments.length
    ? message.attachments : message.attachment ? [message.attachment] : [];
  const file = files.find(item => item && typeof item === 'object' && item.storagePath === storagePath);
  if (!file) return null;
  const expiresAt = Number(file.expiresAt || 0);
  if (expiresAt > 0 && expiresAt <= now) return null;
  return {name: String(file.name || 'anexo').slice(0, 180)};
}
