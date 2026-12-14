import { timeBalanceMonth } from './timeBalanceTreatment.js';

export const defaultBankRule = { name: '', months: 0, order: 'oldest', limit: 0, negative: 'carry', group: '' };

export function bankRuleAt(config, month) {
  const key = Object.keys(config?.policies || {}).filter(k => timeBalanceMonth(k) && k <= month).sort().at(-1);
  return key ? config.policies[key] : null;
}

function expiry(month, months) {
  if (!months) return '';
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + months;
  return Math.floor(index / 12) + '-' + String(index % 12 + 1).padStart(2, '0');
}

export function bankStatement(closures, config, month) {
  const lots = [];
  let expired = 0, excess = 0, pendingDebit = 0, offset = 0;
  function expire(before) {
    for (const lot of lots) {
      if (lot.amount > 0 && lot.due && lot.due < before) {
        expired += lot.amount;
        lot.amount = 0;
      }
    }
  }
  const rows = closures.filter(row => row.id <= month && row.status === 'closed' && row.treatment === 'bank')
    .sort((a,b) => a.id.localeCompare(b.id));
  for (const row of rows) {
    expire(row.id);
    const policy = bankRuleAt(config, row.id) || defaultBankRule;
    let amount = row.totals.balance;
    const payable = policy.order === 'newest' ? [...lots].reverse() : lots;
    if (policy.order !== 'manual') {
      for (const lot of payable) {
        if (amount * lot.amount >= 0) continue;
        const used = Math.min(Math.abs(amount), Math.abs(lot.amount));
        offset += used;
        lot.amount += Math.sign(amount) * used;
        amount -= Math.sign(amount) * used;
      }
    }
    if (amount < 0 && policy.negative === 'review') {
      pendingDebit -= amount;
      amount = 0;
    }
    if (amount > 0 && policy.limit > 0) {
      const held = lots.reduce((sum, lot) => sum + Math.max(0, lot.amount), 0);
      const overflow = Math.max(0, amount - Math.max(0, policy.limit * 60 - held));
      excess += overflow;
      amount -= overflow;
    }
    if (amount) lots.push({ month: row.id, amount, due: amount > 0 ? expiry(row.id, policy.months) : '' });
  }
  expire(month);
  const open = lots.filter(lot => lot.amount);
  return { open, expired, excess, pendingDebit, offset,
    credit: open.reduce((sum, lot) => sum + Math.max(0, lot.amount), 0),
    debt: open.reduce((sum, lot) => sum + Math.max(0, -lot.amount), 0) };
}
