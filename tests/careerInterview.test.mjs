import assert from 'node:assert/strict';
import test from 'node:test';
import { careerInterviewDraft, careerInterviewNotice, careerInterviewsByDate, careerInterviewUrl, careerInterviewWhen, careerPortalUrl, careerUpcomingInterview, prepareCareerInterview } from '../src/careerInterview.js';

test('company registration link opens the public careers route for the current company', () => {
  const url = new URL(careerPortalUrl('https://comunica-info.web.app/painel', 'empresa&outra'));
  assert.equal(url.pathname, '/carreiras');
  assert.deepEqual([...url.searchParams], [['empresa', 'empresa&outra']]);
});

test('the saved interview link and invitation reappear when editing an application', () => {
  const original = {
    ...careerInterviewDraft({}),
    date: '2026-12-03',
    time: '09:30',
    location: '  https://meet.example.com/interview  ',
    contact: ' RH ',
    message: 'Tenha o currículo em mãos.',
    internalNote: 'Validar disponibilidade.',
  };
  const {interview, message} = prepareCareerInterview(original);
  const reopened = careerInterviewDraft({
    interview,
    reviewNotes: original.internalNote,
    recruitmentUpdate: { type: 'interview', message },
  });
  assert.deepEqual(reopened, { ...original, location: original.location.trim(), contact: 'RH' });
  assert.equal(careerInterviewWhen(interview), '03/12/2026 às 09:30');
  assert.equal(careerInterviewUrl(interview.location), 'https://meet.example.com/interview');
});

test('editing a legacy interview keeps the URL and regenerates its automatic invitation', () => {
  const interview = {date: '2026-12-03', time: '09:30', format: 'Online', location: 'https://meet.example.com/room', contact: 'RH'};
  const message = 'Você foi pré-selecionado(a) para entrevista em 03/12/2026 às 09:30. Online: https://meet.example.com/room. Para confirmar ou tirar dúvidas, entre em contato por RH.';
  const draft = careerInterviewDraft({interview, recruitmentUpdate: {type: 'interview', message}});
  assert.equal(draft.message, '');
  assert.equal(draft.location, interview.location);
  assert.equal(careerInterviewDraft({interview, recruitmentUpdate: {type: 'interview', message: 'Convite personalizado'}}).message, 'Convite personalizado');
});

test('only HTTPS meeting links can be saved or opened and existing offline formats still work', () => {
  const draft = {...careerInterviewDraft({}), date: '2026-12-03', time: '09:30', contact: 'RH'};
  for (const location of ['javascript:alert(1)', 'http://example.com', 'https://user@meet.example.com', 'meet.example.com']) {
    assert.equal(careerInterviewUrl(location), '');
    assert.throws(() => prepareCareerInterview({...draft, location}), /https/);
  }
  assert.equal(prepareCareerInterview(draft).interview.location, '');
  assert.equal(prepareCareerInterview({...draft, format: 'Telefone', location: '(45) 99999-0000'}).interview.location, '(45) 99999-0000');
});

test('the candidate invitation links directly to the tracked application', () => {
  const url = new URL(careerPortalUrl('https://comunica-info.web.app', 'empresa', 'vaga_1'));
  assert.deepEqual([...url.searchParams], [['empresa', 'empresa'], ['candidatura', 'vaga_1']]);
});

test('the agenda uses current interview dates and preserves chronological order', () => {
  const interview = { date: '2026-12-03', time: '09:30' };
  const application = { id: 'a', status: 'interview', interview };
  const earlier = { id: 'b', status: 'interview', interview: { ...interview, time: '08:30' } };
  const notAttending = { id: 'c', status: 'no_show', interview };
  const canceled = { id: 'd', status: 'preselected', interview: null };
  assert.deepEqual(careerInterviewsByDate([application, earlier, notAttending, canceled]).get(interview.date), [earlier, application]);
  const rescheduled = { ...application, interview: { ...interview, date: '2026-12-04' } };
  const agenda = careerInterviewsByDate([rescheduled]);
  assert.equal(agenda.has(interview.date), false);
  assert.deepEqual(agenda.get(rescheduled.interview.date), [rescheduled]);
});

test('candidate notices distinguish invitations, updates, rescheduling, and cancellations', () => {
  const interview = { date: '2026-12-03', time: '09:30', location: 'https://meet.google.com/old-room' };
  const application = { status: 'interview', interview };
  assert.equal(careerInterviewNotice({}, interview).title, 'Convite para pré-entrevista');
  assert.equal(careerInterviewNotice(application, { ...interview, location: 'https://meet.google.com/new-room' }).title, 'Pré-entrevista atualizada');
  const rescheduled = careerInterviewNotice(application, { ...interview, time: '11:00' }, 'Traga seu currículo.');
  assert.equal(rescheduled.title, 'Pré-entrevista remarcada');
  assert.match(rescheduled.message, /Traga seu currículo/);
  const cancellation = careerInterviewNotice(application, null);
  assert.equal(cancellation.title, 'Pré-entrevista cancelada');
  assert.match(cancellation.message, /03\/12\/2026 às 09:30/);
  assert.doesNotMatch(cancellation.message, /meet\.google\.com/);
});

test('the profile shows only a future interview for an active interview-stage application', () => {
  const interview = { date: '2026-12-09', time: '09:30' };
  const now = Date.parse('2026-12-09T12:29:59Z');
  assert.equal(careerUpcomingInterview({ status: 'interview', interview }, now), interview);
  assert.equal(careerUpcomingInterview({ status: 'interview', interview }, now + 2_000), null);
  assert.equal(careerUpcomingInterview({ status: 'preselected', interview }, now), null);
  assert.equal(careerUpcomingInterview({ status: 'no_show', interview }, now), null);
  assert.equal(careerUpcomingInterview({ status: 'interview' }, now), null);
  assert.equal(careerUpcomingInterview({ status: 'interview', interview: { date: '2027-02-30', time: '09:30' } }, now), null);
});
