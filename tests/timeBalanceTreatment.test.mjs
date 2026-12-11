import test from 'node:test';
import assert from 'node:assert/strict';
import { accumulatedTimeBank, effectiveTimeBalance, pointTimeBalance } from '../src/timeBalanceTreatment.js';

const config = { changes: { '2026-01': 'bank', '2026-03': 'overtime', '2026-06': 'unclassified', '2026-13': 'bank' } };
const close = (id, balance, treatment, status = 'closed') => ({ id, status, treatment, totals: { balance } });

test('o tratamento é individual por vigência, continua nas próximas competências e pode ser desativado', () => {
  assert.deepEqual(effectiveTimeBalance(config, '2025-12'), { month: '', mode: '' });
  assert.deepEqual(effectiveTimeBalance(config, '2026-02'), { month: '2026-01', mode: 'bank' });
  assert.deepEqual(effectiveTimeBalance(config, '2026-03'), { month: '2026-03', mode: 'overtime' });
  assert.deepEqual(effectiveTimeBalance(config, '2026-12'), { month: '2026-06', mode: 'unclassified' });
  assert.deepEqual(effectiveTimeBalance(config, '2026-13'), { month: '', mode: '' });
});

test('hora extra usa apenas saldo positivo, déficit fica separado e não entra no banco', () => {
  assert.deepEqual(pointTimeBalance(null, config, '2026-03', 75), { mode: 'overtime', bank: null, overtime: 75, deficit: 0 });
  assert.deepEqual(pointTimeBalance(null, config, '2026-03', -35), { mode: 'overtime', bank: null, overtime: 0, deficit: 35 });
  assert.deepEqual(pointTimeBalance(null, config, '2026-01', -30), { mode: 'bank', bank: -30, overtime: null, deficit: null });
});

test('fechamentos antigos não recebem classificação retroativa; acumulado soma somente banco fechado', () => {
  const jan = close('2026-01', 25);
  const feb = close('2026-02', 60, 'bank');
  const mar = close('2026-03', 20, 'overtime');
  const apr = close('2026-04', -15, 'bank');
  assert.deepEqual(pointTimeBalance(jan, config, jan.id, 999), { mode: '', bank: null, overtime: null, deficit: null });
  assert.equal(pointTimeBalance(apr, config, apr.id, 999).bank, -15);
  assert.equal(accumulatedTimeBank([jan, feb, mar, apr, close('2026-05', 20, 'bank', 'open')], '2026-05'), 45);
  assert.equal(accumulatedTimeBank([jan, feb, mar, apr], '2026-03'), 60);
});
