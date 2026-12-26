import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement, Suspense } from 'react';
import { renderToPipeableStream } from 'react-dom/server';

function renderAsync(element) {
  return new Promise((resolve, reject) => {
    const stream = new PassThrough();
    let html = '';
    stream.setEncoding('utf8');
    stream.on('data', chunk => { html += chunk; });
    stream.on('end', () => resolve(html));
    stream.on('error', reject);
    const rendering = renderToPipeableStream(element, {
      onAllReady() { rendering.pipe(stream); },
      onShellError: reject,
      onError: reject,
    });
  });
}

test('real lazy views render without a Firebase session using fictional inputs', async () => {
  const server = await createServer({
    configFile: false, plugins: [react()], server: { middlewareMode: true, watch: null }, appType: 'custom',
  });
  try {
    const { AnnouncementsView, ProductivityView } = await server.ssrLoadModule('/src/features/lazyViews.jsx');
    const notice = { id: 'fictional', title: 'Aviso fictício', content: 'Texto de teste', category: 'Geral', author: 'RH', readBy: [] };
    const props = {
      announcements: [notice], currentUser: { id: 'employee', isAdmin: false }, expandedAnnouncements: {},
      getRelativeDate: () => 'Hoje', TextoComEmojis: ({ texto }) => createElement('span', null, texto),
      canViewEngagement: false,
    };
    const html = await renderAsync(createElement(Suspense, { fallback: null }, createElement(AnnouncementsView, props)));
    assert.match(html, /Aviso fictício/);
    assert.match(html, /Confirmar leitura/);
    assert.doesNotMatch(html, /Novo Aviso|Remover comunicado/);
    const adminHtml = await renderAsync(createElement(Suspense, { fallback: null }, createElement(AnnouncementsView, { ...props, currentUser: { id: 'admin', isAdmin: true } })));
    assert.match(adminHtml, /Novo Aviso/);
    assert.match(adminHtml, /Remover comunicado/);
    const restricted = await renderAsync(createElement(Suspense, { fallback: null }, createElement(ProductivityView, { canAccessProductivity: false })));
    assert.match(restricted, /(?:acesso|restrito|permissão)/i);

    const { PointView } = await server.ssrLoadModule('/src/features/pointViews.jsx');
    const point = PointView({
      TimePilotWorkspace: () => null, calendarEvents: [], dbUser: { uid: 'employee' }, pointContext: { employee: 'employee', month: '2026-12' },
      activeCompany: { id: 'fictional', name: 'Empresa fictícia' }, timePilotCompany: 'fictional',
      currentUser: { isAdmin: false }, canOpenModule: () => false, canUsePersonnel: false,
      scheduleCoverageSources: { companyId: 'fictional', absences: 'ready' }, operationalPresence: [], confidentialPersonnel: false,
      medicalKinds: ['private'], employeesList: [], departmentsList: [], absences: [],
    }).props.children.props;
    assert.equal(point.company, 'fictional');
    assert.equal(point.initialMonth, '2026-12');
    assert.equal(point.medicalKinds, null);
    assert.equal(point.onEmployee, null);
    assert.equal(point.onCalendar, null);
    assert.equal(point.canPlanJourney('employee'), false);
  } finally {
    await server.close();
  }
});

test('apuração mensal mantém originais, separa ajustes efetivos e sinaliza feriados', async () => {
  const server = await createServer({
    configFile: false, plugins: [react()], server: { middlewareMode: true, watch: null }, appType: 'custom',
  });
  try {
    const { default: PointMonthlyReview } = await server.ssrLoadModule('/src/PointMonthlyReview.jsx');
    const date = '2026-12-25';
    const mark = (id, time, kind, status, superseded) => ({
      id, kind, status, superseded, punchType: 'entry', at: Date.parse(date + 'T' + time + ':00-03:00'),
    });
    const entry = {
      date, holiday: true, planned: [], shifts: [], past: true, issues: [], review: { flags: [] },
      records: [
        mark('original', '08:05', 'punch', '', true),
        mark('approved', '08:00', 'adjustment', 'approved', false),
        mark('pending', '08:33', 'adjustment', 'pending', false),
        mark('historical', '08:22', 'adjustment', 'approved', true),
      ],
      pending: 1, plannedMinutes: 0, worked: 0, justified: 0, balance: 0, differenceReady: false,
    };
    const html = await renderAsync(createElement(PointMonthlyReview, {
      days: [entry], month: '2026-12', today: '2026-12-26', complete: true, showEmpty: true, renderDetails: () => null,
    }));
    assert.match(html, /Feriado/);
    assert.match(html, /Sem carga prevista/);
    assert.match(html, /Original substituída/);
    assert.match(html, /08:05/);
    assert.match(html, /08:00/);
    assert.doesNotMatch(html, /08:33|08:22/);
    assert.match(html, /ajuste\(s\) pendente\(s\)/);
    assert.match(html, /Sem jornada publicada ou registros/);
    assert.match(html, /aria-expanded="false"/);
  } finally {
    await server.close();
  }
});
