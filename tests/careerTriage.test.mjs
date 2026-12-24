import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {careerDateMs, careerFitScore, countCareerCandidates, countCareerVacancyApplications, groupCareerApplications, matchesCareerOpportunity} from '../src/careerTriage.js';

test('a real zero contributes to candidate fit and missing scores do not', () => {
  assert.deepEqual([0, '0', 57, '20.5', null, undefined, '', ' ', false, -1, 101, NaN].map(careerFitScore),
    [0, 0, 57, 20.5, null, null, null, null, null, null, null, null]);
});

test('every stage shown in the triage counters has the same applications in the board and list', () => {
  const applications = [
    {id: 'missing-stage'},
    {id: 'reviewing', status: 'reviewing'},
    {id: 'rejected', status: 'rejected'},
    {id: 'withdrawn', status: 'withdrawn'},
    {id: 'no_show', status: 'no_show'},
    {id: 'closed', status: 'closed'},
    {id: 'hired', status: 'hired'},
  ];
  const groups = groupCareerApplications(applications);
  assert.equal(Object.values(groups).flat().length, applications.length);
  assert.deepEqual(groups.received, [applications[0]]);
  applications.slice(1).forEach(application => assert.deepEqual(groups[application.status], [application]));
  assert.deepEqual(groups.interview, []);
});

test('the triage distinguishes a talent pool role from closed and archived vacancies', () => {
  const vacancyApplication = {vacancyId: 'vacancy-1'};
  const poolApplication = {vacancyId: 'pool-role', source: 'talent_pool'};
  const closed = {status: 'closed'};
  const archived = {status: 'archived'};
  assert.equal(matchesCareerOpportunity(vacancyApplication, closed, 'vacancy', 'all'), true);
  assert.equal(matchesCareerOpportunity(vacancyApplication, archived, 'all', 'all'), false);
  assert.equal(matchesCareerOpportunity(vacancyApplication, archived, 'vacancy', 'vacancy-1'), true);
  assert.equal(matchesCareerOpportunity(vacancyApplication, archived, 'vacancy', 'vacancy-2'), false);
  assert.equal(matchesCareerOpportunity(vacancyApplication, closed, 'talent_pool', 'all'), false);
  assert.equal(matchesCareerOpportunity(poolApplication, undefined, 'vacancy', 'all'), false);
  assert.equal(matchesCareerOpportunity(poolApplication, undefined, 'talent_pool', 'pool-role'), true);
});

test('vacancies exclude unsuccessful outcomes from their counter and keep their history', () => {
  const applications = [
    {id: 'legacy', vacancyId: 'cashier'},
    {id: 'interview', vacancyId: 'cashier', status: 'interview'},
    {id: 'rejected', vacancyId: 'cashier', status: 'rejected'},
    {id: 'withdrawn', vacancyId: 'cashier', status: 'withdrawn'},
    {id: 'no-show', vacancyId: 'cashier', status: 'no_show'},
    {id: 'pool', vacancyId: 'cashier', source: 'talent_pool'},
    {id:'hired',vacancyId:'cashier',status:'hired'},
    {id:'closed',vacancyId:'cashier',status:'closed'},
    {id: 'other', vacancyId: 'stock', status: 'received'},
  ];
  assert.deepEqual([...countCareerVacancyApplications(applications)], [['cashier', 2], ['stock', 1]]);
  applications[1].status = 'rejected';
  assert.equal(countCareerVacancyApplications(applications).get('cashier'), 1);
  const groups = groupCareerApplications(applications.filter(item =>
    matchesCareerOpportunity(item, {status: 'published'}, 'vacancy', 'cashier')));
  assert.equal(groups.rejected.length, 2);
  assert.equal(groups.hired.length, 1);
  assert.equal(groups.closed.length, 1);
  assert.equal(groups.withdrawn.length, 1);
  assert.equal(groups.no_show.length, 1);
  applications[1].status = 'reviewing';
  assert.equal(countCareerVacancyApplications(applications).get('cashier'), 2);
});

test('people are counted once across applications and homonyms stay separate', () => {
  assert.equal(countCareerCandidates([
    {id: 'one', candidateUid: '1', name: 'Maria'},
    {id: 'two', candidateUid: '1', name: 'Maria'},
    {id: 'three', candidateUid: '2', name: 'Maria'},
    {id: 'four', email: ' Pessoa@example.com '},
    {id: 'five', email: 'pessoa@example.com'},
    {id: 'six'},
  ]), 4);
});

test('Firestore dates take precedence over numeric coercion', () => {
  assert.equal(careerDateMs({toMillis: () => 1700259000000, valueOf: () => '63835776800.0'}), 1700259000000);
  assert.equal(careerDateMs({seconds: 1700259001, nanoseconds: 345000000}), 1700259001345);
  assert.equal(careerDateMs(1700259000000), 1700259000000);
});

test('board cards open only the selected application and return without changing triage filters', () => {
  const app = readWorkspaceSource('careers');
  const detailStart = app.indexOf('  const careerApplicationDetail =');
  const openStart = app.indexOf('  const openCareerApplicationDetail =', detailStart);
  const backStart = app.indexOf('  const returnToCareerBoard =', openStart);
  const renderStart = app.indexOf('  const renderCareerCandidateCard =', backStart);
  assert.ok(detailStart >= 0 && openStart > detailStart && backStart > openStart && renderStart > backStart);
  const detail = app.slice(detailStart, openStart);
  const open = app.slice(openStart, backStart);
  const back = app.slice(backStart, renderStart);
  assert.match(detail, /careerApplications\.find\(application => application\.id === careerApplicationSelection\.applicationId[\s\S]*application\.vacancyId === careerApplicationSelection\.vacancyId/);
  assert.match(open, /setCareerApplicationSelection\(\{ companyId: activeCompany\.id, applicationId \}\)/);
  assert.match(back, /setCareerApplicationSelection\(null\)/);
  assert.match(back, /setCareerScrollTarget\(\{ applicationId: careerApplicationSelection\.applicationId \}\)/);
  assert.doesNotMatch(open + back, /setCareer(?:ViewMode|\w*Filter)\(/);

  const triage = app.indexOf("{careerWorkspace === 'triage' && (careerDetailSelected ?");
  const board = app.indexOf("{careerViewMode === 'pipeline' &&", triage);
  const list = app.indexOf("{careerViewMode === 'list' &&", board);
  assert.ok(triage >= 0 && board > triage && list > board);
  assert.match(app.slice(triage, board), /onClick=\{returnToCareerBoard\}[\s\S]*renderCareerCandidateCard\(careerApplicationDetail, true\)/);
  assert.match(app.slice(board, list), /onClick=\{\(\) => openCareerApplicationDetail\(application\.id\)\}/);
  assert.doesNotMatch(app.slice(board, list), /setCareerViewMode|openCareerApplications\(/);
});

test('notification and HR profile entry branches before resetting the return filters', () => {
  const app = readWorkspaceSource('careers');
  const link = app.slice(app.indexOf('  const openCareerApplications ='), app.indexOf('  const sectorsReleased ='));
  const detailBranch = link.slice(0, link.indexOf('    setCareerApplicationSelection(null);'));
  assert.match(detailBranch, /if \(applicationId && careerApplicationCompanyId\)[\s\S]*companyId: careerApplicationCompanyId, applicationId, vacancyId[\s\S]*return;/);
  assert.doesNotMatch(detailBranch, /setCareer(?:ViewMode|\w*Filter|CandidateSearch)\(/);
  assert.doesNotMatch(link, /setCareerViewMode\(/);
  assert.match(app, /onOpenProfile=\{inProfile \? undefined : \(\) => openCareerApplicationDetail\(application\.id\)\}/);
  assert.match(app, /'Voltar ao quadro' : 'Voltar à lista'/);
});
