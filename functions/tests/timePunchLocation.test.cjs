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
