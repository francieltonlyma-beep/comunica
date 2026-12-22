import {createHash} from 'node:crypto';
import {getFirestore, FieldPath, FieldValue, Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {getAuth} from 'firebase-admin/auth';
import {HttpsError} from 'firebase-functions/v2/https';
import {extractResumeText, RESUME_EXTRACTION_VERSION} from './resumeExtraction';
import {careerDateInBrazil, isCareerVacancyOpen} from './careerVacancyAvailability.mjs';
import {SUPPORT_UID} from './platformSupport';

const APP_ID = 'comunica-salvador';
const tenant = (companyId: string) => getFirestore().doc(`artifacts/${APP_ID}/public/data/companies/${companyId}`);

type CandidateIdentity = {uid: string; email?: string; email_verified?: boolean};
type Vacancy = {title?: string; status?: string; skills?: string[]; quiz?: {question: string; options: string[]}[]; closesAt?: string; source?: string; roleId?: string; description?: string; details?: {experience?: string; requirements?: string}; changeId?: string};
const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const CAREER_PRIVACY_VERSION = '2026-10-12';
const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const validId = (value: string) => /^[A-Za-z0-9_-]{1,240}$/.test(value);
const TALENT_POOL_PREFIX = 'talent-pool--';
const talentPoolRoleId = (vacancyId: string) => vacancyId.startsWith(TALENT_POOL_PREFIX) ? vacancyId.slice(TALENT_POOL_PREFIX.length) : '';

const cleanText = (value: unknown, max: number) => String(value || '').trim().slice(0, max);
const cleanSkills = (value: unknown) => Array.isArray(value)
  ? [...new Set(value.map(skill => cleanText(skill, 60)).filter(Boolean))].slice(0, 30)
  : [];
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
const competencyAliases: Record<string, string[]> = {
  'experiencia com operacao de caixa': ['operador de caixa', 'operadora de caixa', 'funcao caixa', 'cargo caixa', 'experiencia como caixa'],
  'ensino medio completo': ['segundo grau completo', '2 grau completo', 'colegial completo'],
  'trabalho em equipe': ['trabalhar em equipe', 'facilidade em trabalhar em equipe', 'facilidade para trabalhar em equipe', 'facilidade de trabalhar em equipe'],
  'disponibilidade de horario': ['disponibilidade total de horario', 'flexibilidade de horario', 'horarios flexiveis'],
  proatividade: ['proativa', 'proativo', 'iniciativa'],
  'boa comunicacao': ['comunicativa', 'comunicativo', 'facilidade de comunicacao', 'comunicacao clara'],
  'bom relacionamento interpessoal': ['bom relacionamento', 'facilidade de relacionamento', 'relacionamento interpessoal'],
};

const searchableText = (value: string) => ` ${normalized(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const containsPhrase = (text: string, phrase: string) => text.includes(` ${phrase} `);

type SkillEvidence = {skill: string; source: string; excerpt: string};

const filler = new Set('a as o os de da das do dos e ou em no na nos nas com para por ao aos um uma experiencia conhecimento habilidade atividades atribuicoes responsavel desejavel obrigatorio necessario requisitos requisito desejado'.split(' '));
const criterionWords = (text: string) => searchableText(text).trim().split(' ')
  .filter(word => word && !filler.has(word))
  .map(word => word.length > 4 ? word.replace(/s$/, '') : word);

type FitCriterion = {label: string; text: string; origin: string};
type FitSource = {label: string; lines: {original: string; searchable: string; words: Set<string>}[]};

function vacancyCriteria(required: string[], vacancy?: Vacancy): FitCriterion[] {
  const criteria = new Map<string, FitCriterion>();
  function add(label: string, origin: string) {
    const key = criterionWords(label).join(' ') || searchableText(label).trim();
    if (key && !criteria.has(key)) criteria.set(key, {label: label.slice(0, 240), text: label, origin});
  }
  required.forEach(label => add(label, 'Competências da vaga'));
  const fields = [
    [vacancy?.details?.requirements, 'Formação e requisitos'],
    [vacancy?.details?.experience, 'Experiências esperadas'],
    [vacancy?.description, 'Descrição da vaga'],
  ] as const;
  for (const [value, origin] of fields) {
    let skipSection = false;
    for (const line of String(value || '').split(/[\r\n]+/)) {
      const plain = searchableText(line).trim();
      if (/^(beneficios|remuneracao|salario|jornada|horario|local de trabalho|como se candidatar)( |$)/.test(plain)) skipSection = true;
      if (/^(requisitos|atividades|atribuicoes|responsabilidades|experiencias|formacao|diferenciais|competencias)( |$)/.test(plain)) skipSection = false;
      if (skipSection) continue;
      for (const clause of line.split(/[;!?•]|\.(?=\s|$)|,(?!\d)/)) {
        const label = clause.replace(/^\s*[-–—*]+\s*/, '').replace(/^[^:]{1,35}:\s*/, '').trim();
        if (!label || /^(buscamos|estamos contratando|sobre a empresa|oferecemos|candidate se|vem fazer parte)( |$)/.test(searchableText(label).trim())) continue;
        if (origin !== 'Descrição da vaga' || criterionWords(label).length >= 2) add(label, origin);
      }
    }
  }
  return [...criteria.values()];
}

function fitSource(label: string, text: string): FitSource {
  const lines = text.replace(/(\p{L})-\r?\n(?=\p{L})/gu, '$1')
    .replace(/(\p{L})[ \t]*\r?\n[ \t]*(?=\p{Ll})/gu, '$1 ')
    .split(/[.!?;]+(?=\s|$)|[\r\n]+/)
    .map(line => line.trim()).filter(Boolean)
    .filter(line => !/^(?:eu )?(?:sem |nao )(?:experiencia|conhecimento|tenho|possuo|trabalhei|domino|fiz|conclui|sou|sei)\b/.test(searchableText(line).trim()));
  return {label, lines: lines.map(original => ({
    original,
    searchable: searchableText(original),
    words: new Set(criterionWords(original)),
  }))};
}

function evidenceFor(criterion: FitCriterion, sources: FitSource[]): SkillEvidence | null {
  const {label: skill, origin} = criterion;
  const canonical = searchableText(criterion.text).trim();
  const aliases = [canonical, ...(competencyAliases[canonical] || [])];
  const words = [...new Set(criterionWords(criterion.text))];
  for (const source of sources) {
    for (const line of source.lines) {
      const exact = aliases.some(alias => containsPhrase(line.searchable, alias));
      const allTerms = origin !== 'Competências da vaga' && words.length >= 2 && words.every(word => line.words.has(word));
      if (exact || allTerms) {
        const normalizedExcerpt = searchableText(line.original).trim();
        const anchor = aliases.map(alias => normalizedExcerpt.indexOf(alias)).find(index => index >= 0) ?? 0;
        const start = Math.max(0, anchor - 50);
        return {skill, source: source.label, excerpt: line.original.slice(start, start + 220)};
      }
    }
  }
  return null;
}

export function isHumanResourcesProfile(profile: Record<string, unknown>) {
  const values = [
    profile.role,
    profile.department,
    profile.dept,
    ...(Array.isArray(profile.departments) ? profile.departments : []),
    ...(Array.isArray(profile.depts) ? profile.depts : []),
  ].map(value => normalized(String(value || '')));
  return values.some(value => value === 'rh' || value.includes('recursos humanos') || /(^|[^a-z])rh([^a-z]|$)/.test(value));
}

async function verifyCompanyRecruiter(identity: CandidateIdentity | undefined, companyId: string) {
  if (!identity?.uid || !validId(companyId)) throw new HttpsError('unauthenticated', 'Entre novamente.');
  const token = (identity as CandidateIdentity & {token?: Record<string, unknown>}).token || {};
  if (identity.uid === SUPPORT_UID && token.isDeveloper === true) {
    const support = await getFirestore().doc(`_platformSupport/${SUPPORT_UID}`).get();
    const supportData = support.data();
    if (support.exists && supportData?.enabled === true && supportData.appId === APP_ID) return identity;
  }
  const profile = await tenant(companyId).collection('users').doc(identity.uid).get();
  const profileData = profile.data() || {};
  if (token.companyId !== companyId || !profile.exists || !((token.isAdmin === true && profileData.isAdmin === true) || isHumanResourcesProfile(profileData))) {
    throw new HttpsError('permission-denied', 'Apenas administradores e profissionais de RH podem realizar esta ação.');
  }
  return identity;
}

export function matchCandidateSkills(required: string[], declared: string[], resumeText = '', profileSummary = '', vacancy?: Vacancy) {
  const criteria = vacancyCriteria(required, vacancy);
  const declaredSource = fitSource('Competências declaradas', declared.join('\n'));
  const sources = [fitSource('Currículo anexado', resumeText), fitSource('Resumo profissional', profileSummary)];
  const matchedDeclared = criteria.filter(item => evidenceFor(item, [declaredSource])).map(item => item.label);
  const evidenceFromCv = criteria.map(item => evidenceFor(item, sources))
    .filter((item): item is SkillEvidence => item !== null);
  const matchedFromCv = evidenceFromCv.map(item => item.skill);
  const matchedLabels = new Set([...matchedDeclared, ...matchedFromCv]);
  const matched = criteria.filter(item => matchedLabels.has(item.label)).map(item => item.label);
  const missing = criteria.filter(item => !matchedLabels.has(item.label)).map(item => item.label);
  const evidenceLimit = 60;
  return {version: 3, matched: matched.slice(0, evidenceLimit), matchedDeclared: matchedDeclared.slice(0, evidenceLimit),
    matchedFromCv: matchedFromCv.slice(0, evidenceLimit), evidenceFromCv: evidenceFromCv.slice(0, evidenceLimit),
    missing: missing.slice(0, evidenceLimit), criteriaCount: criteria.length, matchedCount: matched.length,
    percentage: criteria.length ? Math.round(matched.length / criteria.length * 100) : null};
}

async function listOpenVacancies(companyId: string) {
  const pageSize = 50;
  const query = tenant(companyId).collection('vacancies').where('status', '==', 'published')
    .orderBy(FieldPath.documentId(), 'desc').limit(pageSize);
  const today = careerDateInBrazil();
  const jobs: ({id: string} & FirebaseFirestore.DocumentData)[] = [];
  let page = await query.get();
  for (;;) {
    for (const document of page.docs) {
      if (isCareerVacancyOpen(document.data(), today)) jobs.push({...document.data(), id: document.id});
      if (jobs.length === pageSize) return jobs;
    }
    if (page.size < pageSize) return jobs;
    page = await query.startAfter(page.docs[page.docs.length - 1]).get();
  }
}

export async function listPublicVacancies(rawCompanyId: unknown) {
  const companyId = cleanText(rawCompanyId, 120);
  if (!validId(companyId)) throw new HttpsError('invalid-argument', 'Informe o link de carreiras da empresa.');
  const company = await tenant(companyId).get();
  if (!company.exists) throw new HttpsError('not-found', 'Empresa não encontrada.');
  const [jobs, roles] = await Promise.all([
    listOpenVacancies(companyId),
    tenant(companyId).collection('roles').limit(100).get(),
  ]);
  return {companyId, companyName: cleanText(company.data()?.name, 120), jobs, talentPoolRoles: roles.docs.map(document => {
      const role = document.data() || {};
      return {
        id: document.id,
        name: cleanText(role.name, 120),
        description: cleanText(role.description, 2000),
        departments: Array.isArray(role.depts) ? role.depts.map((value: unknown) => cleanText(value, 120)).filter(Boolean).slice(0, 20) : [],
      };
    }).filter(role => role.name)};
}

async function publicOpportunity(companyId: string, vacancyId: string) {
  const roleId = talentPoolRoleId(vacancyId);
  if (roleId) {
    if (!validId(roleId)) return null;
    const role = await tenant(companyId).collection('roles').doc(roleId).get();
    if (!role.exists) return null;
    const data = role.data() || {};
    return {title: cleanText(data.name, 120), status: 'published', skills: [], quiz: [], source: 'talent_pool', roleId, description: String(data.description || '')} as Vacancy;
  }
  const vacancy = await tenant(companyId).collection('vacancies').doc(vacancyId).get();
  return vacancy.exists ? vacancy.data() as Vacancy : null;
}

function verifiedCandidate(identity?: CandidateIdentity) {
  if (!identity?.uid || !identity.email || identity.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Confirme seu e-mail antes de continuar.');
  }
  return identity;
}

export async function saveCandidateProfile(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const candidate = verifiedCandidate(identity);
  const profile = {
    name: cleanText(input.name, 120),
    phone: cleanText(input.phone, 30),
    city: cleanText(input.city, 120),
    skills: cleanSkills(input.skills),
    resumeText: cleanText(input.resumeText, 12000),
    email: candidate.email,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (profile.name.length < 3 || profile.resumeText.length < 50) {
    throw new HttpsError('invalid-argument', 'Informe seu nome e um currículo com pelo menos 50 caracteres.');
  }
  await getFirestore().collection('_candidateProfiles').doc(candidate.uid).set(profile, {merge: true});
  return {saved: true};
}

export async function getCandidateProfile(identity?: CandidateIdentity) {
  const candidate = verifiedCandidate(identity);
  const snapshot = await getFirestore().collection('_candidateProfiles').doc(candidate.uid).get();
  if (!snapshot.exists) return {profile: null};
  const data = snapshot.data() || {};
  return {profile: {name: data.name || '', phone: data.phone || '', city: data.city || '', skills: data.skills || [], resumeText: data.resumeText || ''}};
}

export async function getCandidateApplication(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const candidate = verifiedCandidate(identity);
  const companyId = cleanText(input.companyId, 100);
  const vacancyId = cleanText(input.vacancyId, 100);
  if (!validId(companyId) || !validId(vacancyId)) throw new HttpsError('invalid-argument', 'Vaga inválida.');
  const snapshot = await tenant(companyId).collection('applications').doc(`${vacancyId}_${candidate.uid}`).get();
  if (!snapshot.exists) return {application: null};
  const data = snapshot.data() || {};
  if (data.candidateUid !== candidate.uid) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  return {application: {
    status: data.status || 'received',
    createdAt: data.createdAt?.toMillis?.() || null,
    retentionUntil: Number(data.retentionUntil || 0) || null,
    quizAnswers: Array.isArray(data.quizAnswers) ? data.quizAnswers : [],
    candidateUpdatedAt: data.candidateUpdatedAt?.toMillis?.() || null,
    recruitmentUpdate: data.recruitmentUpdate || null,
    interview: data.interview || null,
  }};
}

export async function withdrawCandidateApplication(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const candidate = verifiedCandidate(identity);
  const companyId = cleanText(input.companyId, 100);
  const vacancyId = cleanText(input.vacancyId, 100);
  if (!validId(companyId) || !validId(vacancyId)) throw new HttpsError('invalid-argument', 'Vaga inválida.');
  const applicationRef = tenant(companyId).collection('applications').doc(`${vacancyId}_${candidate.uid}`);
  const analysisRef = getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidate.uid}`);
  const snapshot = await applicationRef.get();
  if (!snapshot.exists) return {withdrawn: true};
  if (snapshot.data()?.candidateUid !== candidate.uid) throw new HttpsError('permission-denied', 'Acesso não autorizado.');
  const resumePath = `career-resumes/${companyId}/${vacancyId}/${candidate.uid}/resume`;
  await getStorage().bucket().file(resumePath).delete({ignoreNotFound: true});
  const batch = getFirestore().batch();
  batch.delete(applicationRef);
  batch.delete(analysisRef);
  await batch.commit();
  return {withdrawn: true};
}

export async function deleteCandidateAccount(identity?: CandidateIdentity) {
  const candidate = verifiedCandidate(identity);
  const applications = await getFirestore().collectionGroup('applications').where('candidateUid', '==', candidate.uid).limit(101).get();
  if (applications.size > 100) throw new HttpsError('resource-exhausted', 'Há muitas candidaturas vinculadas. Solicite atendimento para concluir a exclusão.');
  await Promise.all(applications.docs.map(async document => {
    const data = document.data();
    const companyId = document.ref.parent.parent?.id || '';
    const vacancyId = cleanText(data.vacancyId, 100);
    if (!validId(companyId) || !validId(vacancyId)) throw new HttpsError('failed-precondition', 'Uma candidatura possui dados inválidos.');
    await getStorage().bucket().file(`career-resumes/${companyId}/${vacancyId}/${candidate.uid}/resume`).delete({ignoreNotFound: true});
  }));
  const batch = getFirestore().batch();
  applications.docs.forEach(document => {
    const data = document.data();
    const companyId = document.ref.parent.parent?.id || '';
    const vacancyId = cleanText(data.vacancyId, 100);
    batch.delete(document.ref);
    batch.delete(getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidate.uid}`));
    batch.delete(getFirestore().collection('_candidateUploadLimits').doc(`${companyId}_${vacancyId}_${candidate.uid}`));
  });
  batch.delete(getFirestore().collection('_candidateProfiles').doc(candidate.uid));
  await batch.commit();
  await Promise.all(applications.docs.map(document => deleteInternalReviews(document.ref.parent.parent?.id || '', document.id)));
  await getAuth().deleteUser(candidate.uid);
  return {deleted: true};
}

export async function extendApplicationRetention(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const companyId = cleanText(input.companyId, 100);
  const applicationId = cleanText(input.applicationId, 220);
  const admin = await verifyCompanyRecruiter(identity, companyId);
  if (!validId(applicationId)) throw new HttpsError('invalid-argument', 'Candidatura inválida.');
  const reference = tenant(companyId).collection('applications').doc(applicationId);
  return getFirestore().runTransaction(async transaction => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
    const data = snapshot.data() || {};
    if (Number(data.retentionExtendedCount || 0) >= 1) throw new HttpsError('failed-precondition', 'O prazo desta candidatura já foi prorrogado uma vez.');
    const previous = Number(data.retentionUntil || 0) || Date.now();
    const next = Math.max(previous, Date.now()) + RETENTION_MS;
    transaction.update(reference, {
      retentionUntil: next,
      retentionExtendedCount: 1,
      retentionHistory: FieldValue.arrayUnion({previous, next, extendedBy: admin.uid, extendedAt: Timestamp.now(), reason: 'Continuidade do processo seletivo'}),
    });
    return {extended: true, retentionUntil: next};
  });
}

export async function purgeExpiredApplications(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const companyId = cleanText(input.companyId, 100);
  await verifyCompanyRecruiter(identity, companyId);
  const expired = await tenant(companyId).collection('applications').where('retentionUntil', '<=', Date.now()).limit(100).get();
  await Promise.all(expired.docs.map(async document => {
    const data = document.data();
    const vacancyId = cleanText(data.vacancyId, 100);
    const candidateUid = cleanText(data.candidateUid, 240);
    if (!validId(vacancyId) || !validId(candidateUid)) throw new HttpsError('failed-precondition', 'Uma candidatura vencida possui dados inválidos.');
    await getStorage().bucket().file(`career-resumes/${companyId}/${vacancyId}/${candidateUid}/resume`).delete({ignoreNotFound: true});
  }));
  const batch = getFirestore().batch();
  expired.docs.forEach(document => {
    const data = document.data();
    const vacancyId = cleanText(data.vacancyId, 100);
    const candidateUid = cleanText(data.candidateUid, 240);
    batch.delete(document.ref);
    batch.delete(getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidateUid}`));
    batch.delete(getFirestore().collection('_candidateUploadLimits').doc(`${companyId}_${vacancyId}_${candidateUid}`));
  });
  await batch.commit();
  await Promise.all(expired.docs.map(document => deleteInternalReviews(companyId, document.id)));
  return {deleted: expired.size, hasMore: expired.size === 100};
}

export async function initializeApplicationRetention(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const companyId = cleanText(input.companyId, 100);
  await verifyCompanyRecruiter(identity, companyId);
  const applications = await tenant(companyId).collection('applications').limit(200).get();
  const missing = applications.docs.filter(document => !Number(document.data().retentionUntil || 0));
  if (!missing.length) return {updated: 0, hasMore: applications.size === 200};
  const batch = getFirestore().batch();
  missing.forEach(document => {
    const createdAt = document.data().createdAt?.toMillis?.() || Date.now();
    batch.update(document.ref, {retentionUntil: createdAt + RETENTION_MS, retentionExtendedCount: 0, retentionHistory: []});
  });
  await batch.commit();
  return {updated: missing.length, hasMore: applications.size === 200};
}

export function resumeFormat(name: string, buffer: Buffer) {
  const extension = name.toLocaleLowerCase('pt-BR').split('.').pop();
  if (extension === 'pdf' && buffer.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (extension === 'docx' && buffer.subarray(0, 4).toString('hex') === '504b0304') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  throw new HttpsError('invalid-argument', 'Envie um arquivo PDF ou Word válido (.pdf ou .docx).');
}

export async function uploadCandidateResume(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const candidate = verifiedCandidate(identity);
  const companyId = cleanText(input.companyId, 100);
  const vacancyId = cleanText(input.vacancyId, 100);
  const fileName = cleanText(input.fileName, 180);
  const base64 = String(input.base64 || '');
  if (!validId(companyId) || !validId(vacancyId) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length > MAX_RESUME_BYTES * 1.4) {
    throw new HttpsError('invalid-argument', 'Arquivo inválido ou maior que 4 MB.');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (!bytes.length || bytes.length > MAX_RESUME_BYTES) throw new HttpsError('invalid-argument', 'O currículo deve ter até 4 MB.');
  const contentType = resumeFormat(fileName, bytes);
  const [vacancy, previous] = await Promise.all([
    publicOpportunity(companyId, vacancyId),
    tenant(companyId).collection('applications').doc(`${vacancyId}_${candidate.uid}`).get(),
  ]);
  if (!vacancy || !isCareerVacancyOpen(vacancy)) {
    throw new HttpsError('failed-precondition', 'Esta vaga não está aberta.');
  }
  if (previous.exists && previous.data()?.status === 'closed') throw new HttpsError('failed-precondition', 'Esta candidatura já foi encerrada pela empresa.');
  const limitRef = getFirestore().collection('_candidateUploadLimits').doc(`${companyId}_${vacancyId}_${candidate.uid}`);
  await getFirestore().runTransaction(async tx => {
    const limit = await tx.get(limitRef);
    const count = Number(limit.data()?.count || 0);
    const lastAt = Number(limit.data()?.lastAt || 0);
    if (count >= 3 || Date.now() - lastAt < 60000) throw new HttpsError('resource-exhausted', 'Aguarde um minuto antes de reenviar o currículo.');
    tx.set(limitRef, {count: count + 1, lastAt: Date.now()}, {merge: true});
  });
  const path = `career-resumes/${companyId}/${vacancyId}/${candidate.uid}/resume`;
  await getStorage().bucket().file(path).save(bytes, {
    resumable: false,
    contentType,
    metadata: {cacheControl: 'private, no-store', metadata: {ownerUid: candidate.uid, fileName, companyId, vacancyId}},
  });
  const extracted = await extractResumeText(bytes, contentType);
  await getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidate.uid}`).set({
    text: extracted.text,
    readable: extracted.readable,
    truncated: extracted.truncated,
    version: RESUME_EXTRACTION_VERSION,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return {uploaded: true, fileName};
}


const internalReviewCollection = (companyId: string) => tenant(companyId).collection('careerInternalEvaluations');
const reviewKey = (applicationId: string, reviewerId: string) => createHash('sha256').update(JSON.stringify([applicationId, reviewerId])).digest('hex');
const activeCareerEmployee = (profile: FirebaseFirestore.DocumentData | undefined) =>
  Boolean(profile && profile.disabled !== true && profile.active !== false &&
    !(profile.terminationDate && profile.terminationDate <= careerDateInBrazil()));
const careerReviewAvailable = (data: FirebaseFirestore.DocumentData | undefined) =>
  Boolean(data && (Number(data.retentionUntil) || (data.createdAt?.toMillis?.() || Date.now()) + RETENTION_MS) > Date.now());

async function verifyCareerReviewMember(identity: CandidateIdentity | undefined, companyId: string) {
  const token = (identity as CandidateIdentity & {token?: Record<string, unknown>})?.token || {};
  if (!identity?.uid || token.companyId !== companyId || token.isDeveloper === true || identity.uid === SUPPORT_UID)
    throw new HttpsError('permission-denied', 'Acesso restrito ao colaborador da empresa.');
  const [company, profile] = await Promise.all([tenant(companyId).get(), tenant(companyId).collection('users').doc(identity.uid).get()]);
  if (!company.exists || company.data()?.codeBlocked === true || Number(company.data()?.demoExpiresAt || Infinity) <= Date.now() || !activeCareerEmployee(profile.data()))
    throw new HttpsError('permission-denied', 'Vínculo inativo.');
  return identity.uid;
}

async function verifyCareerReviewManager(identity: CandidateIdentity | undefined, companyId: string, edit: boolean) {
  const manager = await verifyCompanyRecruiter(identity, companyId);
  if (manager.uid === SUPPORT_UID) return manager.uid;
  await verifyCareerReviewMember(identity, companyId);
  const profile = (await tenant(companyId).collection('users').doc(manager.uid).get()).data() || {};
  if (profile.isAdmin !== true && (profile.permissions?.tabs?.careers === false || (edit && profile.permissions?.canEdit === false)))
    throw new HttpsError('permission-denied', 'Sem permissão para esta ação.');
  return manager.uid;
}

export function validateCareerInternalReview(input: Record<string, unknown>) {
  const opinion = cleanText(input.opinion, 30);
  const nextAction = cleanText(input.nextAction, 30);
  const observation = cleanText(input.observation, 2001);
  const scheduledFor = cleanText(input.scheduledFor, 20);
  if (!['interested', 'not_interested', 'uncertain'].includes(opinion) ||
    !['none', 'test', 'interview', 'other'].includes(nextAction) || !observation || observation.length > 2000 ||
    (['test', 'interview'].includes(nextAction) && !scheduledFor) ||
    (scheduledFor && (!['test', 'interview'].includes(nextAction) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduledFor) || !Number.isFinite(Date.parse(scheduledFor + '-03:00')))))
    throw new HttpsError('invalid-argument', 'Informe o parecer, observação e, quando necessário, data e hora.');
  return {opinion, nextAction, observation, scheduledFor};
}

// Server-only collection: no direct access to applications or evaluations is
// granted to reviewers. Every operation checks the authenticated tenant.
export async function careerInternalReview(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const companyId = cleanText(input.companyId, 100);
  if (!validId(companyId)) throw new HttpsError('invalid-argument', 'Empresa inválida.');
  const action = input.action;
  const applicationId = cleanText(input.applicationId, 220);
  const reviews = internalReviewCollection(companyId);
  const applications = tenant(companyId).collection('applications');
  if (action === 'share' || action === 'listApplication' || action === 'revoke') {
    const uid = await verifyCareerReviewManager(identity, companyId, action !== 'listApplication');
    if (!validId(applicationId)) throw new HttpsError('invalid-argument', 'Candidatura inválida.');
    const appRef = applications.doc(applicationId);
    if (action === 'listApplication') {
      if (!(await appRef.get()).exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
      const result = await reviews.where('applicationId', '==', applicationId).get();
      return {reviews: result.docs.map(doc => ({...doc.data(), id: doc.id}))};
    }
    if (action === 'share') {
      const reviewerIds = Array.isArray(input.reviewerIds) ? [...new Set(input.reviewerIds.map(v => cleanText(v, 240)))] : [];
      if (!reviewerIds.length || reviewerIds.length > 20 || reviewerIds.some(id => !validId(id) || id === uid || id === SUPPORT_UID))
        throw new HttpsError('invalid-argument', 'Selecione de 1 a 20 outros colaboradores.');
      await getFirestore().runTransaction(async tx => {
        const app = await tx.get(appRef);
        if (!careerReviewAvailable(app.data())) throw new HttpsError('failed-precondition', 'Currículo indisponível ou vencido.');
        const refs = reviewerIds.map(id => reviews.doc(reviewKey(applicationId, id)));
        const profiles = await Promise.all(reviewerIds.map(id => tx.get(tenant(companyId).collection('users').doc(id))));
        const existing = await Promise.all(refs.map(ref => tx.get(ref)));
        if (profiles.some(profile => !activeCareerEmployee(profile.data()))) throw new HttpsError('failed-precondition', 'Um dos colaboradores está inativo.');
        const now = Date.now();
        for (let i = 0; i < refs.length; i++) {
          if (existing[i].exists && existing[i].data()?.revoked !== true) continue;
          tx.set(refs[i], {applicationId, reviewerId: reviewerIds[i], reviewerName: cleanText(profiles[i].data()?.name, 200),
            sharedBy: uid, sharedAt: now, revoked: false, history: existing[i].data()?.history || []});
        }
      });
      return {ok: true};
    }
    const reviewId = cleanText(input.reviewId, 100);
    if (!validId(reviewId)) throw new HttpsError('invalid-argument', 'Avaliação inválida.');
    await getFirestore().runTransaction(async tx => {
      const ref = reviews.doc(reviewId);
      const review = (await tx.get(ref)).data();
      if (!review || review.applicationId !== applicationId) throw new HttpsError('not-found', 'Avaliação não encontrada.');
      tx.update(ref, {revoked: true});
    });
    return {ok: true};
  }
  const uid = await verifyCareerReviewMember(identity, companyId);
  if (action === 'listAssigned') {
    const docs = await reviews.where('reviewerId', '==', uid).get();
    const result = await Promise.all(docs.docs.filter(doc => doc.data().revoked !== true).map(async doc => {
      const review = doc.data();
      const app = (await applications.doc(review.applicationId).get()).data();
      return careerReviewAvailable(app) && app
        ? {...review, id: doc.id, candidateName: app.name || 'Candidato', vacancyTitle: app.vacancyTitle || 'Banco de talentos'}
        : null;
    }));
    return {reviews: result.filter(Boolean)};
  }
  if (action !== 'respond' && action !== 'download') throw new HttpsError('invalid-argument', 'Ação inválida.');
  const reviewId = cleanText(input.reviewId, 100);
  if (!validId(reviewId)) throw new HttpsError('invalid-argument', 'Avaliação inválida.');
  const ref = reviews.doc(reviewId);
  if (action === 'respond') {
    const response = validateCareerInternalReview(input);
    await getFirestore().runTransaction(async tx => {
      const review = (await tx.get(ref)).data();
      if (!review || review.reviewerId !== uid || review.revoked === true) throw new HttpsError('permission-denied', 'Avaliação não compartilhada com você.');
      const app = (await tx.get(applications.doc(review.applicationId))).data();
      if (!careerReviewAvailable(app)) throw new HttpsError('failed-precondition', 'Currículo indisponível ou vencido.');
      const history = Array.isArray(review.history) ? review.history : [];
      if (history.length >= 50) throw new HttpsError('resource-exhausted', 'Limite de 50 pareceres por avaliação atingido.');
      tx.update(ref, {history: [...history, {...response, recordedAt: Date.now()}]});
    });
    return {ok: true};
  }
  const review = (await ref.get()).data();
  if (!review || review.reviewerId !== uid || review.revoked === true) throw new HttpsError('permission-denied', 'Currículo não compartilhado com você.');
  const app = (await applications.doc(review.applicationId).get()).data();
  if (!careerReviewAvailable(app) || !app) throw new HttpsError('failed-precondition', 'Currículo indisponível ou vencido.');
  return readCareerResume(companyId, app);
}

async function deleteInternalReviews(companyId: string, applicationId: string) {
  const docs = await internalReviewCollection(companyId).where('applicationId', '==', applicationId).get();
  const writer = getFirestore().bulkWriter();
  const deletions = docs.docs.map(doc => writer.delete(doc.ref));
  await Promise.all([writer.close(), ...deletions]);
}

export async function downloadCandidateResume(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  if (!identity?.uid) throw new HttpsError('unauthenticated', 'Entre novamente.');
  const companyId = cleanText(input.companyId, 100);
  const applicationId = cleanText(input.applicationId, 220);
  if (!validId(companyId) || !validId(applicationId)) throw new HttpsError('invalid-argument', 'Candidatura inválida.');
  const application = await tenant(companyId).collection('applications').doc(applicationId).get();
  if (!application.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
  const data = application.data() || {};
  const adminProfile = await tenant(companyId).collection('users').doc(identity.uid).get();
  const token = (identity as CandidateIdentity & {token?: Record<string, unknown>}).token || {};
  const profileData = adminProfile.data() || {};
  const isCompanyRecruiter = token.companyId === companyId && adminProfile.exists && ((token.isAdmin === true && profileData.isAdmin === true) || isHumanResourcesProfile(profileData));
  if (!isCompanyRecruiter && data.candidateUid !== identity.uid) throw new HttpsError('permission-denied', 'Acesso não autorizado ao currículo.');
  return readCareerResume(companyId, data);
}

async function readCareerResume(companyId: string, data: FirebaseFirestore.DocumentData) {
  const path = cleanText(data.resumePath, 500);
  if (!path.startsWith(`career-resumes/${companyId}/${data.vacancyId}/${data.candidateUid}/`)) {
    throw new HttpsError('failed-precondition', 'Arquivo indisponível.');
  }
  const [bytes] = await getStorage().bucket().file(path).download();
  if (bytes.length > MAX_RESUME_BYTES) throw new HttpsError('resource-exhausted', 'Arquivo fora do limite permitido.');
  return {base64: bytes.toString('base64'), fileName: data.resumeFileName || 'curriculo', contentType: data.resumeContentType || 'application/octet-stream'};
}

export async function refreshCandidateFit(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const companyId = cleanText(input.companyId, 100);
  const applicationId = cleanText(input.applicationId, 220);
  await verifyCompanyRecruiter(identity, companyId);
  if (!validId(applicationId)) throw new HttpsError('invalid-argument', 'Candidatura inválida.');

  const applicationRef = tenant(companyId).collection('applications').doc(applicationId);
  const applicationSnapshot = await applicationRef.get();
  if (!applicationSnapshot.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
  const application = applicationSnapshot.data() || {};
  const vacancyId = cleanText(application.vacancyId, 120);
  const candidateUid = cleanText(application.candidateUid, 240);
  if (!validId(vacancyId) || !validId(candidateUid)) throw new HttpsError('failed-precondition', 'A candidatura não possui os dados necessários para atualizar a análise.');

  const [vacancy, analysisSnapshot] = await Promise.all([
    publicOpportunity(companyId, vacancyId),
    getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidateUid}`).get(),
  ]);
  if (!vacancy) throw new HttpsError('not-found', 'A vaga desta candidatura não foi encontrada.');
  let analysis = analysisSnapshot.data() || {};
  if (analysis.version !== RESUME_EXTRACTION_VERSION) {
    const path = `career-resumes/${companyId}/${vacancyId}/${candidateUid}/resume`;
    if (application.resumePath === path) {
      const file = getStorage().bucket().file(path);
      try {
        const [metadata] = await file.getMetadata();
        if (metadata.metadata?.ownerUid === candidateUid && metadata.metadata?.vacancyId === vacancyId
          && Number(metadata.size) > 0 && Number(metadata.size) <= MAX_RESUME_BYTES) {
          const [bytes] = await file.download();
          if (bytes.length <= MAX_RESUME_BYTES) {
            analysis = await extractResumeText(bytes, resumeFormat(String(application.resumeFileName || metadata.metadata?.fileName || ''), bytes));
          }
        }
      } catch (error) {
        if ((error as {code?: number}).code !== 404 && !(error instanceof HttpsError && error.code === 'invalid-argument')) throw error;
        analysis = {};
      }
    }
  }
  const fit = matchCandidateSkills(
    Array.isArray(vacancy.skills) ? vacancy.skills : [],
    Array.isArray(application.declaredSkills) ? application.declaredSkills : Array.isArray(application.skills) ? application.skills : [],
    String(analysis.text || ''),
    String(application.resumeText || ''),
    vacancy,
  );
  const payload = {fit, resumeReadable: analysis.readable === true, resumeAnalysisPartial: analysis.truncated === true};
  await applicationRef.update(payload, {lastUpdateTime: applicationSnapshot.updateTime!});
  return payload;
}

export async function submitApplication(identity: CandidateIdentity | undefined, input: Record<string, unknown>) {
  const candidate = verifiedCandidate(identity);
  const companyId = cleanText(input.companyId, 100);
  const vacancyId = cleanText(input.vacancyId, 100);
  const answers = input.answers;
  if (!validId(companyId) || !validId(vacancyId) || !Array.isArray(answers) || input.consent !== true) {
    throw new HttpsError('invalid-argument', 'Revise a vaga, as respostas e o consentimento.');
  }
  const profileRef = getFirestore().collection('_candidateProfiles').doc(candidate.uid);
  const analysisRef = getFirestore().collection('_candidateResumeAnalyses').doc(`${companyId}_${vacancyId}_${candidate.uid}`);
  const applicationRef = tenant(companyId).collection('applications').doc(`${vacancyId}_${candidate.uid}`);
  const resumePath = `career-resumes/${companyId}/${vacancyId}/${candidate.uid}/resume`;
  const [fileExists] = await getStorage().bucket().file(resumePath).exists();
  if (!fileExists) throw new HttpsError('failed-precondition', 'Anexe seu currículo em PDF ou Word antes de enviar.');
  const [resumeMetadata] = await getStorage().bucket().file(resumePath).getMetadata();
  if (resumeMetadata.metadata?.ownerUid !== candidate.uid || resumeMetadata.metadata?.vacancyId !== vacancyId) {
    throw new HttpsError('permission-denied', 'Currículo inválido para esta vaga.');
  }
  const vacancy = await publicOpportunity(companyId, vacancyId);
  if (!vacancy || !isCareerVacancyOpen(vacancy)) {
    throw new HttpsError('failed-precondition', 'Esta oportunidade não está aberta.');
  }
  return getFirestore().runTransaction(async tx => {
    const [profileSnapshot, previous, analysisSnapshot] = await Promise.all([tx.get(profileRef), tx.get(applicationRef), tx.get(analysisRef)]);
    const profile = profileSnapshot.data();
    if (!profile) throw new HttpsError('failed-precondition', 'Complete seu cadastro antes de se candidatar.');
    const latest = vacancy.source === 'talent_pool' ? vacancy
      : (await tx.get(tenant(companyId).collection('vacancies').doc(vacancyId))).data() as Vacancy | undefined;
    if (!latest || !isCareerVacancyOpen(latest)) throw new HttpsError('failed-precondition', 'Esta oportunidade não está aberta.');
    if (typeof input.vacancyChangeId === 'string' && input.vacancyChangeId !== (latest.changeId || '')) {
      throw new HttpsError('failed-precondition', 'A vaga foi atualizada. Recarregue a página e revise as perguntas antes de reenviar.');
    }
    const quiz = Array.isArray(latest.quiz) ? latest.quiz : [];
    if (quiz.length !== answers.length || quiz.some((question, index) =>
      !Number.isInteger(answers[index]) || answers[index] < 0 || answers[index] >= (question.options || []).length)) {
      throw new HttpsError('invalid-argument', 'Responda todas as perguntas do questionário.');
    }
    const extracted = analysisSnapshot.data();
    const fit = matchCandidateSkills(
      Array.isArray(latest.skills) ? latest.skills : [],
      Array.isArray(profile.skills) ? profile.skills : [],
      extracted?.text || '',
      profile.resumeText || '',
      latest,
    );
    const applicationData = {
      id: applicationRef.id,
      candidateUid: candidate.uid,
      vacancyId,
      vacancyTitle: latest.title || '',
      source: latest.source || 'vacancy',
      roleId: latest.roleId || '',
      name: profile.name,
      email: candidate.email,
      phone: profile.phone || '',
      city: profile.city || '',
      skills: profile.skills || [],
      resumeText: profile.resumeText || '',
      resumePath,
      resumeFileName: resumeMetadata.metadata?.fileName || 'curriculo',
      resumeContentType: resumeMetadata.contentType || 'application/octet-stream',
      quizAnswers: answers,
      quizQuestions: quiz,
      fit,
      resumeReadable: extracted?.readable === true,
      resumeAnalysisPartial: extracted?.truncated === true,
      privacyVersion: CAREER_PRIVACY_VERSION,
      consentAt: FieldValue.serverTimestamp(),
    };
    if (previous.exists) {
      tx.update(applicationRef, {
        ...applicationData,
        candidateUpdatedAt: FieldValue.serverTimestamp(),
        candidateUpdatePending: true,
        candidateUpdateVersion: Number(previous.data()?.candidateUpdateVersion || 0) + 1,
      });
      return {submitted: false, updated: true, fit};
    }
    tx.create(applicationRef, {
      ...applicationData,
      status: 'received',
      retentionUntil: Date.now() + RETENTION_MS,
      retentionExtendedCount: 0,
      retentionHistory: [],
      candidateUpdatePending: false,
      candidateUpdateVersion: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    return {submitted: true, updated: false, fit};
  });
}
