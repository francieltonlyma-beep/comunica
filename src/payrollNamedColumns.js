import { payrollLabelKey } from './payrollImport.js';
import { payrollReferenceUnits } from './payrollReferences.js';

export const namedTypes = ['earning', 'deduction', 'ref', 'note', 'description', 'employer'];
export const cleanHeading = raw => String(raw ?? '').replace(/\s*\([CD]\)\s*$/i, '').replace(/\s+/g, ' ').trim();
export const namedKey = (type, label, unit = '') => JSON.stringify([type, label, unit]);
export function namedParts(key) {
  if (!key?.startsWith('[')) return null;
  try {
    const [type, label, unit] = JSON.parse(key);
    if (namedTypes.includes(type) && typeof label === 'string' && typeof unit === 'string') return { type, label, unit };
  } catch { return null; }
  return null;
}

export const rubricNameKey = name => payrollLabelKey(cleanHeading(name).replace(/^(?!13\s)\d+\s+(?=[a-zÀ-ÿ])/i, ''))
  .replace(/^13o? /, '13 ');
const equivalents = new Map([
  ['13 salario valor bruto', 'thirteenthPay'], ['13 salario integral', 'thirteenthPay'],
  ['13 salario adiantamento', 'advance'], ['desconto 13o salario adiantamento', 'advance'],
  ['inss s 13o salario', 'inss'], ['inss', 'inss'], ['irrf', 'irrf'], ['irrf s 13o salario', 'irrf'],
]);

export function resolveNames(mapping, fields, importing) {
  const additions = [];
  const errors = [];
  const names = new Map();
  const resolved = mapping.map((key, index) => {
    const spec = namedParts(key);
    if (!spec) return key;
    const { type, label, unit } = spec;
    const name = cleanHeading(label);
    const token = rubricNameKey(name);
    const fail = message => {
      errors.push('Coluna ' + (index + 1) + ' · ' + message);
      return '';
    };
    if (!token || name.length > 80) return fail('Informe um nome de até 80 caracteres.');
    if (type === 'note' || type === 'description') return type;
    if (type === 'ref' && !Object.hasOwn(payrollReferenceUnits, unit)) return fail('Escolha a unidade da referência.');
    const all = [...fields, ...additions];
    const matches = all.filter(([, title]) => rubricNameKey(title) === token);
    const candidates = matches.length ? matches : all.filter(([id]) => id === equivalents.get(token));
    const compatible = candidates.filter(([, , group]) => type === 'ref'
      ? ['earning', 'deduction', 'employer'].includes(group) : type === group);
    const standard = compatible.filter(([id]) => !id.startsWith('custom_'));
    const preferred = standard.length === 1 ? standard[0] : compatible.length === 1 ? compatible[0] : null;
    if ((compatible.length > 1 && !preferred) || (importing && candidates.length && !compatible.length)) {
      return fail(name + ' · Há mais de uma rubrica compatível ou o tipo é diferente do cadastro. Selecione a rubrica existente ou ajuste o tipo.');
    }
    let id = preferred?.[0];
    if (!id) {
      const group = type === 'ref' ? 'earning' : type;
      // Identificador temporário apenas para cálculo da prévia. Nunca gravar na folha.
      id = 'custom_' + group + '_' + (index + 1).toString(16).padStart(32, '0');
      if (all.some(([other]) => other === id)) return fail('Identificador em uso.');
      additions.push([id, name, group]);
    }
    names.set(id, name);
    return type === 'ref' ? 'ref:' + unit + ':' + id : id;
  });
  return { resolved, additions, errors, names };
}
