const { test } = require('node:test');
const { doesNotThrow, deepEqual, throws } = require('node:assert/strict');
const { confirmPunchLocation, punchAreaDepartments } = require('../lib/timePunchLocation.js');

const shop = { latitude: -25.5, longitude: -54.5, radius: 100 };
const office = { latitude: -25.6, longitude: -54.6, radius: 150 };
const position = (area, accuracy = 10) => ({ latitude: area.latitude, longitude: area.longitude, accuracy });

test('uses the assigned sector and falls back to the company location for an unconfigured sector', () => {
  doesNotThrow(() => confirmPunchLocation(position(shop), [shop], office));
  doesNotThrow(() => confirmPunchLocation(position(office), [], office));
  throws(() => confirmPunchLocation(position(office), [shop], office), /fora da área/);
  doesNotThrow(() => confirmPunchLocation(position(office), [shop, office], undefined));
  throws(() => confirmPunchLocation(position(shop), [], undefined), /configurado/);
});

test('requires a valid location with accuracy that fits the authorized radius', () => {
  throws(() => confirmPunchLocation(undefined, [shop], office), /Autorize/);
  throws(() => confirmPunchLocation({ ...position(shop), latitude: Infinity }, [shop], office), /Autorize/);
  throws(() => confirmPunchLocation(position(shop, 0), [shop], office), /precisão/);
  throws(() => confirmPunchLocation(position(shop, Infinity), [shop], office), /precisão/);
  const nearEdge = { ...position(shop, 5), latitude: shop.latitude + 0.0008 };
  doesNotThrow(() => confirmPunchLocation(nearEdge, [shop], office));
  throws(() => confirmPunchLocation({ ...nearEdge, accuracy: 20 }, [shop], office), /imprecisa/);
});

test('accepts company profiles created with legacy or current department fields', () => {
  deepEqual(punchAreaDepartments({ dept: 'a', department: 'b', depts: ['a', 'c'], departments: ['b', 'd', 'x/y', ''] }), ['a', 'b', 'c', 'd']);
  deepEqual(punchAreaDepartments({}), []);
});
