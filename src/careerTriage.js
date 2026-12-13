export function careerFitScore(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 && score <= 100 ? score : null;
}

export function careerDateMs(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000 + (value.nanoseconds || 0) / 1e6;
  return Number(value) || 0;
}

export const CAREER_STAGES = [
  { id: 'received', label: 'Recebidas', color: 'bg-sky-500' },
  { id: 'reviewing', label: 'Em análise', color: 'bg-amber-500' },
  { id: 'preselected', label: 'Pré-seleção', color: 'bg-blue-600' },
  { id: 'interview', label: 'Entrevistas', color: 'bg-violet-500' },
  { id: 'hired', label: 'Contratados', color: 'bg-emerald-500' },
  { id: 'rejected', label: 'Não aderentes', color: 'bg-rose-500' },
  { id: 'withdrawn', label: 'Desistentes da vaga', color: 'bg-orange-500', labelSingular: 'Desistente da vaga' },
  { id: 'no_show', label: 'Não compareceram à entrevista', color: 'bg-pink-600', labelSingular: 'Não compareceu à entrevista' },
  { id: 'closed', label: 'Concluídas', color: 'bg-slate-500' },
];

export function careerStageNote(application, stage) {
  const saved = application.stageNotes?.[stage];
  if (typeof saved === 'string') return saved;
  if (stage === 'rejected') return application.discardReason || '';
  const updateType = application.recruitmentUpdate?.type;
  if ((stage === 'preselected' && updateType === 'approved')
    || (stage === 'interview' && updateType === 'interview' && application.interview)) {
    return application.reviewNotes || '';
  }
  return '';
}

export function matchesCareerOpportunity(application, vacancy, source, vacancyId) {
  const origin = application.source === 'talent_pool' ? 'talent_pool' : 'vacancy';
  if (source !== 'all' && source !== origin) return false;
  if (vacancyId !== 'all') return application.vacancyId === vacancyId;
  return origin === 'talent_pool' || Boolean(vacancy && vacancy.status !== 'archived');
}

export function groupCareerApplications(applications) {
  const groups = Object.fromEntries(CAREER_STAGES.map(stage => [stage.id, []]));
  applications.forEach(application => {
    const stage = Object.hasOwn(groups, application.status) ? application.status : 'received';
    groups[stage].push(application);
  });
  return groups;
}

const finalStages = new Set(['hired','rejected','withdrawn','no_show','closed']);
export function activeCareerApplication({status}) {
  return !finalStages.has(status);
}

export function countCareerVacancyApplications(applications) {
  const counts = new Map();
  for (const { vacancyId, source, status } of applications) {
    if (!vacancyId || source === 'talent_pool' || !activeCareerApplication({status})) continue;
    counts.set(vacancyId, (counts.get(vacancyId) || 0) + 1);
  }
  return counts;
}

export function countCareerCandidates(applications) {
  return new Set(applications.map(({ candidateUid, email, id }) => candidateUid
    ? `uid:${candidateUid}`
    : email?.trim() ? `email:${email.trim().toLowerCase()}` : `application:${id}`)).size;
}

export const CAREER_STALLED_DAYS = 7;
const dayMs = 86_400_000;

function careerStageSince(application) {
  const stage = application.status || 'received';
  const recorded = application.stageStart?.status === stage && careerDateMs(application.stageStart.at);
  const type = application.recruitmentUpdate?.type;
  const hasDecisionDate = (stage === 'preselected' && type === 'approved') || (stage === 'rejected' && type === 'rejected');
  const fallback = stage === 'received' ? application.createdAt
    : stage === 'interview' ? application.interviewScheduledAt
    : hasDecisionDate ? application.decisionAt : null;
  return recorded || careerDateMs(fallback);
}

export function careerStageAge(application, now) {
  const since = careerStageSince(application);
  return since > 0 && now >= since ? Math.floor((now - since) / dayMs) : null;
}

const brazilDay = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'});

export function careerStageDue(application) {
  const since = careerStageSince(application);
  return since > 0 ? brazilDay.format(new Date(since + CAREER_STALLED_DAYS * dayMs)) : '';
}

export function careerIsStalled(application, now) {
  if (!['received', 'reviewing', 'preselected', 'interview'].includes(application.status || 'received')) return false;
  return (careerStageAge(application, now) ?? -1) >= CAREER_STALLED_DAYS;
}

export function careerInterviewNeedsReview(application, now) {
  if (application.status !== 'interview' || application.interviewReview || !application.interview?.date) return false;
  const { date, time } = application.interview;
  const scheduled = Date.parse(`${date}T${time || '23:59'}:00-03:00`);
  return scheduled < now;
}
