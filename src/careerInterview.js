import { careerStageNote } from './careerTriage.js';

export const CAREER_INTERVIEW_FORMATS = ['Online', 'Presencial', 'Telefone'];

export function careerInterviewUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function careerPortalUrl(origin, companyId, vacancyId) {
  const url = new URL('/carreiras', origin);
  url.searchParams.set('empresa', companyId);
  if (vacancyId) url.searchParams.set('candidatura', vacancyId);
  return url.href;
}

export function careerInterviewWhen({date, time}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !time) return '';
  return `${date.split('-').reverse().join('/')} às ${time}`;
}

export function careerUpcomingInterview(application, now) {
  const interview = application.status === 'interview' ? application.interview : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(interview?.date || '') || !/^\d{2}:\d{2}$/.test(interview?.time || '')) return null;
  const local = `${interview.date}T${interview.time}`;
  const date = new Date(`${local}:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 16) !== local) return null;
  const scheduled = Date.parse(`${local}:00-03:00`);
  return scheduled >= now ? interview : null;
}

export function careerInterviewDraft(application) {
  const saved = application.interview || {};
  const message = application.recruitmentUpdate?.type === 'interview' ? application.recruitmentUpdate.message : '';
  const legacyDefault = `Você foi pré-selecionado(a) para entrevista em ${careerInterviewWhen(saved)}. ${saved.format}${saved.location ? `: ${saved.location}` : ''}. Para confirmar ou tirar dúvidas, entre em contato por ${saved.contact}.`;
  return {
    date: saved.date || '',
    time: saved.time || '',
    format: CAREER_INTERVIEW_FORMATS.includes(saved.format) ? saved.format : 'Online',
    location: saved.location || '',
    contact: saved.contact || '',
    internalNote: careerStageNote(application, 'interview'),
    message: saved.invitationMessage ?? (message === legacyDefault ? '' : message || ''),
    openEmail: true,
  };
}

export function prepareCareerInterview(draft) {
  const {date, time, format} = draft;
  const contact = draft.contact.trim();
  const location = draft.location.trim();
  if (!careerInterviewWhen({date, time}) || !CAREER_INTERVIEW_FORMATS.includes(format) || !contact) {
    throw new Error('Preencha a data, o horário, e o contato da pré-entrevista.');
  }
  if (format === 'Online' && location && !careerInterviewUrl(location)) {
    throw new Error('Informe um link de videochamada válido que comece com https://.');
  }
  const invitationMessage = draft.message.trim();
  return {
    interview: {date, time, format, location, contact, invitationMessage},
    message: invitationMessage || 'Você foi convidado(a) para uma pré-entrevista. Confira os dados do agendamento.',
  };
}

export function careerInterviewsByDate(applications) {
  const byDate = new Map();
  for (const application of applications) {
    const interview = application.interview;
    if (application.status !== 'interview' || !interview || !careerInterviewWhen(interview)) continue;
    const entries = byDate.get(interview.date) || [];
    entries.push(application);
    byDate.set(interview.date, entries);
  }
  for (const entries of byDate.values()) {
    entries.sort((a, b) => a.interview.time.localeCompare(b.interview.time) || String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  }
  return byDate;
}

export function careerInterviewNotice(application, interview, note = '') {
  const previous = application.status === 'interview' ? application.interview : null;
  if (!interview) {
    const previousWhen = previous && careerInterviewWhen(previous);
    return {
      title: 'Pré-entrevista cancelada',
      message: previousWhen
        ? `A pré-entrevista de ${previousWhen} (horário de Brasília) foi cancelada. Se houver um novo agendamento, você poderá consultá-lo no portal.`
        : 'Sua pré-entrevista foi cancelada. Se houver um novo agendamento, você poderá consultá-lo no portal.',
    };
  }
  const rescheduled = previous && (previous.date !== interview.date || previous.time !== interview.time);
  const title = rescheduled ? 'Pré-entrevista remarcada' : previous ? 'Pré-entrevista atualizada' : 'Convite para pré-entrevista';
  const opening = rescheduled ? 'Sua pré-entrevista foi remarcada. Confira o novo horário.'
    : previous ? 'Os dados da sua pré-entrevista foram atualizados.' : 'Você foi convidado(a) para uma pré-entrevista.';
  return { title, message: [opening, note].filter(Boolean).join('\n\n') };
}

export function careerInterviewVersion(application) {
  return Math.max(Date.now(), (application.interviewScheduledAt || 0) + 1);
}
