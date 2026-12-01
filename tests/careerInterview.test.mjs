import assert from 'node:assert/strict';
import test from 'node:test';
import { careerInterviewDraft, careerInterviewUrl, careerInterviewWhen, careerPortalUrl, prepareCareerInterview } from '../src/careerInterview.js';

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
