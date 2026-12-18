// Decimal inputs in hundredths. Round only the final amount to cents.
function hundredths(raw) {
  const value = String(raw ?? '').trim().replace(',', '.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  return BigInt(whole + decimal.padEnd(2, '0'));
}

export function payrollSuggestion({ mode, unit, value, base, rate, extra }) {
  const quantity = hundredths(value);
  if (quantity === null) return null;
  let multiplier = hundredths(rate);
  let divisor = 100n;
  if (mode === 'percent' && unit === 'percent') {
    multiplier = hundredths(base);
    divisor = 10000n;
  } else if (mode === 'hours' && ['hours', 'minutes'].includes(unit)) {
    const bonus = hundredths(extra);
    if (bonus === null || multiplier === null) return null;
    multiplier *= 10000n + bonus;
    divisor *= 10000n * (unit === 'minutes' ? 60n : 1n);
  } else if (mode !== 'unit') return null;
  if (multiplier === null) return null;
  const cents = (quantity * multiplier + divisor / 2n) / divisor;
  return (cents / 100n).toString() + '.' + (cents % 100n).toString().padStart(2, '0');
}

export function salarySuggestion(contract, days, divisor) {
  const salary = hundredths(contract);
  const count = hundredths(days);
  const period = hundredths(divisor);
  if (!salary || salary > 1000000000n || count === null || !period ||
      period > 3100n || count > period) return null;
  const cents = (salary * count + period / 2n) / period;
  return String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
}
