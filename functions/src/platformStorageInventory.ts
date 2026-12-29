import {getFirestore} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';

const RETENTION_MS = 120 * 24 * 60 * 60 * 1000;
const INBOX_PATH = /^companies\/([a-zA-Z0-9_-]+)\/users\/[^/]+\/inbox-attachments\/[^/]+$/;
type Usage = {bytes: number; files: number};

export function storageClassification(path: string, custom: Record<string, unknown> = {}) {
  const company = /^companies\/([^/]+)\//.exec(path)?.[1] || /^career-resumes\/([^/]+)\//.exec(path)?.[1] || '';
  const folder = /^companies\/[^/]+\/users\/[^/]+\/([^/]+)\//.exec(path)?.[1];
  const module = INBOX_PATH.test(path) ? 'Caixa de entrada'
    : path.startsWith('career-resumes/') ? 'Currículos'
      : folder === 'documents' ? 'Documentos'
        : folder === 'avatars' ? 'Fotos de perfil'
          : folder === 'images' ? 'Imagens'
            : folder === 'attachments' ? custom.purchaseId ? 'Compras' : custom.activityId ? 'Atividades' : 'Anexos anteriores e outros'
              : 'Outros arquivos';
  return {companyId: company, module};
}

export function isExpiredInboxObject(path: string, metadata: {timeCreated?: string; metadata?: Record<string, unknown>}, now: number) {
  const created = Date.parse(metadata.timeCreated || '');
  const custom = metadata.metadata || {};
  return INBOX_PATH.test(path) && /^msg-[a-zA-Z0-9_-]+$/.test(String(custom.messageId || '')) &&
    !custom.activityId && !custom.purchaseId && Number.isFinite(created) && created + RETENTION_MS <= now;
}

// One daily inventory covers all live objects in the application bucket.
// Only the dedicated inbox namespace is eligible for automatic deletion.
export async function refreshPlatformStorageInventory() {
  const bucket = getStorage().bucket();
  const now = Date.now();
  const companies = new Map<string, Usage>();
  const modules = new Map<string, Usage>();
  const companyModules = new Map<string, Map<string, Usage>>();
  const total: Usage = {bytes: 0, files: 0};
  let removed = 0;
  let removalFailures = 0;
  let pageToken: string | undefined;
  const add = (map: Map<string, Usage>, key: string, bytes: number) => {
    const usage = map.get(key) || {bytes: 0, files: 0};
    usage.bytes += bytes;
    usage.files++;
    map.set(key, usage);
  };
  do {
    const [files, nextQuery] = await bucket.getFiles({autoPaginate: false, maxResults: 500, pageToken});
    for (const file of files) {
      const metadata = file.metadata;
      if (isExpiredInboxObject(file.name, metadata, now) && metadata.generation) {
        try {
          await file.delete({ignoreNotFound: true, ifGenerationMatch: Number(metadata.generation)});
          removed++;
          continue;
        } catch {
          removalFailures++;
        }
      }
      const bytes = Number(metadata.size);
      if (!Number.isFinite(bytes) || bytes < 0) throw new Error('Storage inventory contains unknown file size.');
      const classification = storageClassification(file.name, metadata.metadata);
      total.bytes += bytes;
      total.files++;
      add(companies, classification.companyId || 'sem-empresa', bytes);
      add(modules, classification.module, bytes);
      const companyKey = classification.companyId || "sem-empresa";
      const breakdown = companyModules.get(companyKey) || new Map<string, Usage>();
      add(breakdown, classification.module, bytes);
      companyModules.set(companyKey, breakdown);
    }
    pageToken = nextQuery?.pageToken;
  } while (pageToken);
  const snapshot = {
    generatedAt: now, bucket: bucket.name, total, removed, removalFailures,
    companies: Array.from(companies, ([companyId, usage]) => ({companyId, ...usage, modules: Array.from(companyModules.get(companyId) || [], ([module, totals]) => ({module, ...totals}))})),
    modules: Array.from(modules, ([module, usage]) => ({module, ...usage})),
  };
  const database = getFirestore();
  const inventoryRef = database.doc('_platformMetrics/storageInventory');
  const day = new Date(now).toISOString().slice(0, 10);
  const batch = database.batch();
  batch.set(inventoryRef, snapshot);
  batch.set(inventoryRef.collection('daily').doc(day), snapshot);
  await batch.commit();
  return snapshot;
}
