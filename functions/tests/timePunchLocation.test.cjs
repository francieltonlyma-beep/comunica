const { test } = require('node:test');
const { doesNotThrow, deepEqual, throws } = require('node:assert/strict');
const { confirmPunchLocation, punchAreaDepartments, readPunchAreas } = require('../lib/timePunchLocation.js');

const shop = { latitude: -25.5, longitude: -54.5, radius: 100 };
const office = { latitude: -25.6, longitude: -54.6, radius: 150 };
const position = (area, accuracy = 10) => ({ latitude: area.latitude, longitude: area.longitude, accuracy });

test('reads personal, sector and company locations in priority order, including old locations', async () => {
  const documents = new Map([
    ['tenant/timePunchAreas/company', office],
    ['tenant/timePunchAreas/company/locations/office2', { ...office, radius: 200 }],
    ['tenant/timePunchDepartments/store', shop],
    ['tenant/timePunchDepartments/store/locations/branch', { ...shop, radius: 120 }],
    ['tenant/timePunchEmployees/employee/locations/destination', office],
    ['tenant/timePunchEmployees/employee/locations/store', shop],
  ]);
  const ref = path => ({ path, doc: id => ref(path + '/' + id), collection: name => ref(path + '/' + name) });
  const tenant = ref('tenant');
  const tx = { get: async reference => ({
    exists: documents.has(reference.path), data: () => documents.get(reference.path),
    docs: [...documents].filter(([key]) => key.startsWith(reference.path + '/')).map(([, area]) => ({ data: () => area })),
  }) };
  const company = await readPunchAreas(tx, tenant, 'other', { dept: 'unconfigured' });
  const sectors = await readPunchAreas(tx, tenant, 'other', { departments: ['store', 'unconfigured'] });
  const employee = await readPunchAreas(tx, tenant, 'employee', { dept: 'store' });
  deepEqual(company, [{ ...office, radius: 200 }, office]);
  deepEqual(sectors, [{ ...shop, radius: 120 }, shop]);
  deepEqual(employee, [office, shop]);
  doesNotThrow(() => confirmPunchLocation(position(office), employee));
  doesNotThrow(() => confirmPunchLocation(position(shop), employee));
  throws(() => confirmPunchLocation(position(office), sectors), /fora da área/);
  throws(() => confirmPunchLocation(position(shop), []), /configurado/);
});

test('requires a valid location with accuracy that fits the authorized radius', () => {
  throws(() => confirmPunchLocation(undefined, [shop]), /Autorize/);
  throws(() => confirmPunchLocation({ ...position(shop), latitude: Infinity }, [shop]), /Autorize/);
  throws(() => confirmPunchLocation(position(shop, 0), [shop]), /precisão/);
  throws(() => confirmPunchLocation(position(shop, Infinity), [shop]), /precisão/);
  throws(() => confirmPunchLocation(position(shop, 125), [shop]), /imprecisa.*125 m/);
  const nearEdge = { ...position(shop, 5), latitude: shop.latitude + 0.0008 };
  doesNotThrow(() => confirmPunchLocation(nearEdge, [shop]));
  throws(() => confirmPunchLocation({ ...nearEdge, accuracy: 20 }, [shop]), /imprecisa/);
});

test('accepts company profiles created with legacy or current department fields', () => {
  deepEqual(punchAreaDepartments({ dept: 'a', department: 'b', depts: ['a', 'c'], departments: ['b', 'd', 'x/y', ''] }), ['a', 'b', 'c', 'd']);
  deepEqual(punchAreaDepartments({}), []);
});

test('contingency records original server-time punch once and cannot be represented as verified', async () => {
  const { timeDevice } = require('../lib/timeDevice.js');
  const { rejects, equal, ok } = require('node:assert/strict');
  const root = 'artifacts/comunica-salvador/public/data/companies/demo';
  const documents = new Map([
    [root, {}], [root + '/users/person', {}], [root + '/timePilot/config', {enabled: true}],
    [root + '/timePilot/parameters', {deviceVerification: true}],
  ]);
  const ref = path => ({
    path, id: path.split('/').at(-1),
    doc: id => ref(path + '/' + id), collection: name => ref(path + '/' + name),
    where: () => ref(path), orderBy: () => ({...ref(path), query: true}),
  });
  const snapshot = reference => ({
    exists: documents.has(reference.path), get: key => documents.get(reference.path)?.[key],
    data: () => documents.get(reference.path), docs: [],
  });
  const tx = {
    getAll: async (...refs) => refs.map(snapshot),
    get: async reference => snapshot(reference),
    set: (reference, data) => documents.set(reference.path, data),
    create: (reference, data) => {
      ok(!documents.has(reference.path));
      documents.set(reference.path, data);
    },
  };
  const db = { doc: ref, collection: ref, runTransaction: fn => fn(tx) };
  const request = {
    auth: { uid: 'person', token: { companyId: 'demo' } },
    rawRequest: { get: () => 'https://comunica-info.web.app' },
    data: { company: 'demo', action: 'contingency', reason: 'device', requestId: 'a'.repeat(20),
      verification: 'webauthn', position: { latitude: 42, longitude: 42 } },
  };
  await rejects(timeDevice(db, {...request, data: {...request.data, action: 'record'}}), /Confirme a biometria/);
  await rejects(timeDevice(db, {...request, data: {...request.data, reason: 'arbitrary text'}}), /motivo da contingência/);
  await rejects(timeDevice(db, {...request, data: {...request.data, company: 'foreign'}}), /conta da empresa/);
  const result = await timeDevice(db, request);
  equal(result.contingency, true);
  equal(result.punchType, 'entry');
  const row = documents.get(root + '/timePilotUsers/person/records/' + request.data.requestId);
  equal(row.verification, 'contingency');
  equal(row.contingencyReason, 'device');
  ok(row.createdAt && row.occurredAt);
  equal(row.position, undefined);
  equal(row.status, undefined);
  deepEqual(await timeDevice(db, request), result);
  const next={adjustmentDays:7,reasonLength:8,deviceVerification:true,reminderFollowUp:5,attendanceTolerance:3};
  const save={...request,data:{company:'demo',action:'savePolicy',next,expected:{deviceVerification:true}}};
  await rejects(timeDevice(db,save), /Somente administradores/);
  documents.set(root+'/users/person',{isAdmin:true});
  await rejects(timeDevice(db,{...save,data:{...save.data,next:{...next,reminderFollowUp:1}}}),/Confira os parâmetros/);
  equal((await timeDevice(db,save)).saved,true);
  equal(documents.get(root+'/timePilot/parameters').reminderFollowUp,5);
  await rejects(timeDevice(db,save),/Os parâmetros mudaram/);
});
