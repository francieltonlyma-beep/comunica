import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPunchPosition } from '../src/timePunchLocation.js';

function source() {
  let receive;
  let fail;
  const cleared = [];
  const geo = {
    watchPosition(success, error, options) {
      assert.equal(options.enableHighAccuracy, true);
      assert.equal(options.maximumAge, 0);
      receive = accuracy => success({ coords: { latitude: -25.5, longitude: -54.5, accuracy } });
      fail = code => error({ code });
      return 7;
    },
    clearWatch(id) { cleared.push(id); },
  };
  return { geo, cleared, receive: accuracy => receive(accuracy), fail: code => fail(code) };
}

test('espera uma leitura mais precisa e encerra o acompanhamento ao obtê-la', async () => {
  const mock = source();
  const position = getPunchPosition(mock.geo, 1000);
  mock.receive(250);
  assert.deepEqual(mock.cleared, []);
  mock.receive(11);
  assert.equal((await position).accuracy, 11);
  assert.deepEqual(mock.cleared, [7]);
});

test('usa a melhor leitura no limite de espera e ignora medidas inválidas', async () => {
  const mock = source();
  const position = getPunchPosition(mock.geo, 15);
  mock.receive(85);
  mock.receive(0);
  mock.receive(170);
  mock.fail(2);
  assert.equal((await position).accuracy, 85);
  assert.deepEqual(mock.cleared, [7]);
});

test('encerra imediatamente quando a permissão de localização é negada', async () => {
  const mock = source();
  const position = getPunchPosition(mock.geo, 1000);
  mock.fail(1);
  await assert.rejects(position, /pointLocation/);
  assert.deepEqual(mock.cleared, [7]);
});


test('limpa a localização quando a confirmação do aparelho for cancelada', async () => {
  const mock = source();
  const controller = new AbortController();
  const position = getPunchPosition(mock.geo, 1000, controller.signal);
  mock.receive(50);
  controller.abort();
  await assert.rejects(position, /pointLocation/);
  assert.deepEqual(mock.cleared, [7]);
});
