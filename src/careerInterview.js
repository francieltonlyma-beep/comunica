export const CAREER_INTERVIEW_FORMATS = ['Online', 'Presencial', 'Telefone'];

export function careerInterviewUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function careerPortalUrl(origin, companyId) {
  const url = new URL('/carreiras', origin);
  url.searchParams.set('empresa', companyId);
  return url.href;
}

export function careerInterviewWhen({date, time}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !time) return '';
  return `${date.split('-').reverse().join('/')} às ${time}`;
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
    internalNote: application.reviewNotes || '',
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
