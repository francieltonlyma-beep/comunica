import { payrollSuggestion } from './payrollSuggestion.js';
import { validPayroll, emptyPayroll } from './payrollModel.js';

export const overtimeRates = [
  ['overtime50', '50%', '50'], ['overtime100', '100%', '100'], ['overtimeOther', 'Outro', null],
];

export function overtimeDraft(closure, input, existing) {
  const total = closure?.totals?.balance;
  if (closure?.status !== 'closed' || closure.treatment !== 'overtime' ||
      !Number.isSafeInteger(total) || total <= 0 || total > 99999999) return null;
  const values = {};
  const referenceDrafts = {};
  let left = total;
  for (const [key, , percent] of overtimeRates) {
    if (String(existing.values[key] ?? '').trim() || String(existing.referenceDrafts[key]?.value ?? '').trim()) {
      return { error: 'Já há horas extras preenchidas. Confira as rubricas existentes para evitar duplicidade.' };
    }
    const raw = String(input[key] ?? '').trim();
    if (!/^\d{0,8}$/.test(raw)) return { error: 'Use minutos inteiros e positivos.' };
    const minutes = Number(raw);
    if (!minutes) continue;
    if (existing.archived.has(key)) return { error: 'Há uma rubrica indisponível na divisão escolhida.' };
    left -= minutes;
    referenceDrafts[key] = { unit: 'minutes', value: String(minutes) };
    if (input.rate?.trim()) {
      const amount = payrollSuggestion({ ...referenceDrafts[key], mode: 'hours', rate: input.rate, extra: percent ?? input.extra });
      if (!amount || Number(amount) <= 0 || !validPayroll({ ...emptyPayroll, [key]: amount })) {
        return { error: 'Confira o valor da hora e o adicional. Use até duas casas decimais.' };
      }
      values[key] = amount;
    }
  }
  if (left) return { error: left > 0 ? 'Faltam distribuir ' + left + ' min.' : 'O total excede o saldo em ' + (-left) + ' min.' };
  return { values, referenceDrafts };
}
