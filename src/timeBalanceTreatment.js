export const timeBalanceModes = {
  bank: 'Banco de horas',
  overtime: 'Horas extras',
  unclassified: 'Sem classificação',
};

export const timeBalanceMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');
export const timeBalanceMode = value => Object.hasOwn(timeBalanceModes, value) ? value : '';

export function effectiveTimeBalance(config, month) {
  if (!timeBalanceMonth(month)) return { mode: '', month: '' };
  const effective = Object.keys(config?.changes || {})
    .filter(candidate => timeBalanceMonth(candidate) && candidate <= month && timeBalanceMode(config.changes[candidate]))
    .sort().at(-1);
  return effective ? { mode: config.changes[effective], month: effective } : { mode: '', month: '' };
}

// A closed record always uses its own snapshot. Do not infer a destination
// for an old closure from an employee's current setup.
export function pointTimeBalance(closure, config, month, total) {
  const closed = closure?.status === 'closed';
  const mode = closed ? timeBalanceMode(closure.treatment) : effectiveTimeBalance(config, month).mode;
  const net = closed ? closure.totals.balance : total;
  return {
    mode,
    bank: mode === 'bank' ? net : null,
    overtime: mode === 'overtime' ? Math.max(net, 0) : null,
    deficit: mode === 'overtime' ? Math.max(-net, 0) : null,
  };
}

export function accumulatedTimeBank(closures, month) {
  return closures.filter(item => item.id <= month && item.status === 'closed' && item.treatment === 'bank')
    .reduce((sum, item) => sum + item.totals.balance, 0);
}
