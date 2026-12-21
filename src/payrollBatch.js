import { rubricNameKey } from './payrollNamedColumns.js';
import { buildPayrollReferences, formatPayrollReference, readPayrollReference } from './payrollReferences.js';
import { comparisonValues, excludedTotals, comparePayroll, parsePayrollAmount, payrollLabelKey, payrollTotalFields, suggestPayrollField, suggestPayrollLines } from './payrollImport.js';
import { emptyPayroll, payrollFields, payrollPaymentFields, payrollPaymentTotals, payrollRevisionChanges, payrollTotals, validPayroll } from './payrollModel.js';

export const batchColumns = [
  ['name', 'Nome do colaborador'], ['code', 'Matrícula / código externo'], ['period', 'Competência'],
  ...payrollTotalFields.map(([key, label]) => [key, label]),
  ...payrollFields.map(([key, label]) => [key, label]),
];
const customKey = /^custom_(earning|deduction|employer)_[a-f0-9]{32}$/;
const definedCustomFields = (customFields = []) => {
  const all = new Map();
  for (const [key, label, group] of customFields) {
    if (group && typeof key === 'string' && customKey.exec(key)?.[1] === group && typeof label === 'string' && label.trim()) {
      all.set(key, [key, label, group]);
    }
  }
  return [...all.values()];
};

export function payrollBatchFields(customFields) {
  return [...payrollFields, ...definedCustomFields(customFields)];
}

export function payrollBatchColumns(customFields) {
  return [...batchColumns, ...definedCustomFields(customFields).map(([key, label]) => [key, label])];
}

export function payrollBatchFieldLabel(key, label) {
  return customKey.test(key) ? label + ' · Personalizada (' + key.slice(-8) + ')' : label;
}

const headerLabel = cell => String(cell ?? '').replace(/\s*\([cd]\)\s*$/i, '');
const customHeaderLabels = customFields => new Set(definedCustomFields(customFields).map(([, label]) => payrollLabelKey(headerLabel(label))));
const headers = new Map([
  ['nome', 'name'], ['nome do colaborador', 'name'], ['nome do empregado', 'name'], ['nome do funcionario', 'name'],
  ['colaborador', 'name'], ['funcionario', 'name'], ['empregado', 'name'],
  ['competencia', 'period'],
  ['matricula', 'code'], ['chapa', 'code'], ['id do colaborador', 'code'], ['codigo externo', 'code'], ['codigo externo do colaborador', 'code'], ['codigo do colaborador', 'code'],
  ['bruto', 'gross'], ['total proventos', 'gross'], ['total de proventos', 'gross'], ['total vencimentos', 'gross'],
  ['descontos', 'deductions'], ['total descontos', 'deductions'], ['total de descontos', 'deductions'],
  ['salario bruto do mes', 'gross'], ['salario liq folha', 'net'],
  ['gratificacao de funcao 40', 'functionBonus'], ['quebra de caixa 10', 'cashBonus'],
  ['insalubridade s salario minimo', 'hazard'], ['falta', 'absence'], ['quebra de caixa descontar', 'cashDifference'],
  ['compras farmacia', 'pharmacy'], ['compras crediario', 'credit'], ['adto salarial', 'advance'],
  ['irrf', 'irrf'], ['inss', 'inss'],
  ['13 e encargos', 'thirteenth'], ['ferias 1 3', 'vacation'], ['dias trab sem registro', 'unregisteredDays'],
  ['meta vendas lojas', 'salesBonus'], ['liquido', 'net'], ['liquido a receber', 'net'], ['valor liquido', 'net'],
]);
export function suggestBatchColumns(row, customFields) {
  const customLabels = customHeaderLabels(customFields);
  return row.map(cell => {
    const label = headerLabel(cell);
    const labelKey = payrollLabelKey(label);
    const builtIn = headers.get(labelKey) || suggestPayrollField(label);
    // Never auto-map names shared by customizable and standard rubrics.
    return ['name', 'code', 'period'].includes(builtIn) || !customLabels.has(labelKey) ? builtIn : '';
  });
}
export function findBatchHeader(rows, customFields) {
  const customLabels = customHeaderLabels(customFields);
  const candidates = rows.slice(0, 60).map((row, index) => {
    const columns = suggestBatchColumns(row, customFields);
    const customCount = new Set(row.map(cell => payrollLabelKey(headerLabel(cell))).filter(label => customLabels.has(label))).size;
    return { index, score: columns.some(key => key === 'name' || key === 'code') ? new Set(columns.filter(Boolean)).size + customCount : 0 };
  });
  return candidates.sort((a, b) => b.score - a.score)[0]?.index ?? 0;
}
export const paymentColumnKeys = new Set(payrollPaymentFields.map(([key]) => key));
const nameKey = payrollLabelKey;
const codeKey = value => String(value ?? '').trim().replace(/^0+(?=\d)/, '');
const unique = matches => matches.length === 1 ? matches[0] : undefined;
const exactCode = value => String(value ?? '').trim().toUpperCase();
const externalHeading = heading => /^codigo externo(?: do colaborador)?$/.test(payrollLabelKey(heading));
function employeeByCode(employees, raw, externalOnly = false, technicalOnly = false) {
  const exact = exactCode(raw);
  if (!exact) return undefined;
  if (technicalOnly) return unique(employees.filter(person => String(person.id) === String(raw).trim()));
  // External identifiers are text: 001 and 1 are distinct, even in Excel.
  const external = employees.filter(person => exactCode(person.accountingCode) === exact);
  if (external.length || externalOnly) return unique(external);
  const normalized = codeKey(raw);
  return unique(employees.filter(person =>
    [person.matricula, person.registrationNumber, person.employeeNumber, person.id].some(value => codeKey(value) === normalized)));
}
const cents = value => Math.round(Number(value) * 100);

// O importador individual também aceita abas com identidade do colaborador.
export function suggestSpreadsheetRubrics(rows, employee, employees, month) {
  const header = findBatchHeader(rows);
  const headings = rows[header] ?? [];
  const columns = suggestBatchColumns(headings);
  const nameColumn = columns.indexOf('name');
  const codeColumn = columns.indexOf('code');
  if (nameColumn < 0 && codeColumn < 0) return { lines: suggestPayrollLines(rows) };

  const monthColumn = columns.indexOf('period');
  const labelColumn = headings.findIndex(heading => /^(rubrica|descricao|evento)$/.test(nameKey(heading)));
  const valueColumn = headings.findIndex(heading => /^(valor|valor r)$/.test(nameKey(heading)));
  const matchingRows = rows.slice(header + 1).filter(row => {
    const code = String(row[codeColumn] ?? '').trim();
    const name = nameKey(row[nameColumn]);
    const match = code
      ? employeeByCode(employees, code, externalHeading(headings[codeColumn]), payrollLabelKey(headings[codeColumn]) === 'id do colaborador')
      : name && unique(employees.filter(person => nameKey(person.name) === name));
    const period = row[monthColumn];
    const monthMatches = monthColumn < 0 || [month, month.split('-').reverse().join('/')].includes(String(period ?? '').trim());
    return match?.id === employee.id && (!name || name === nameKey(employee.name)) && monthMatches;
  });
  if (!matchingRows.length) return { lines: [], message: 'Nenhuma linha corresponde ao colaborador e à competência selecionados nesta aba.' };
  if (labelColumn >= 0 && valueColumn >= 0) {
    return { lines: suggestPayrollLines([['Rubrica', 'Valor'], ...matchingRows.map(row => [row[labelColumn], row[valueColumn]])]) };
  }
  if (matchingRows.length > 1) {
    return { lines: [], message: 'Há mais de uma linha para este colaborador. Use uma aba com uma linha por pessoa ou o modelo de rubricas.' };
  }
  const row = matchingRows[0];
  return { lines: headings.flatMap((heading, col) => {
    const label = String(heading ?? '').trim();
    const value = parsePayrollAmount(row[col]);
    if (!label || !value || [nameColumn, codeColumn, monthColumn].includes(col)) return [];
    return [{ row: col + 1, label, field: columns[col], amounts: [{ col, value }], amountIndex: 0 }];
  }) };
}

export function buildBatch(rows, columns, employees, records, month, overrides, headings = [], importing = false, customFields, pdfLines, excluded = new Set()) {
  const custom = definedCustomFields(customFields);
  const rubrics = new Set([...payrollFields, ...custom].map(([key]) => key));
  const totalKeys = new Set(payrollTotalFields.map(([key]) => key));
  if (importing && !columns.includes('name') && !columns.includes('code')) return [];
  const mappedPeriod = columns.indexOf('period');
  const periodColumn = mappedPeriod >= 0 ? mappedPeriod
    : importing ? headings.findIndex(heading => nameKey(heading) === 'competencia') : -1;
  const entries = rows.flatMap((row, index) => {
    const identity = key => row[columns.indexOf(key)];
    const name = String(identity('name') ?? '').trim();
    const code = String(identity('code') ?? '').trim();
    const externalOnly = externalHeading(headings[columns.indexOf('code')]);
    const hasRubric = importing && columns.some((key, column) => rubrics.has(key) && row[column] != null && row[column] !== '');
    const repeatedHeader = importing && columns.some((key, col) => (key === 'name' || key === 'code') &&
      nameKey(row[col]) && nameKey(row[col]) === nameKey(headings[col]));
    if (repeatedHeader || (!name && !code && !hasRubric) || /^(total|subtotal|totais|total geral)$/.test(nameKey(name))) return [];
    const byCode = code && employeeByCode(employees, code, externalOnly, payrollLabelKey(headings[columns.indexOf('code')]) === 'id do colaborador');
    const byName = name && unique(employees.filter(person => nameKey(person.name) === nameKey(name)));
    const conflicting = byCode && name && nameKey(byCode.name) !== nameKey(name);
    const employee = Object.hasOwn(overrides, index) ? employees.find(person => person.id === overrides[index])
      : conflicting || ((importing || externalOnly) && code && !byCode) ? undefined : byCode || byName;
    const period = row[periodColumn];
    const periodText = period instanceof Date && Number.isFinite(period.valueOf()) ? period.toISOString().slice(0, 7) : String(period ?? '').trim();
    const wrongPeriod = periodColumn >= 0 && ![month, month.split('-').reverse().join('/')].includes(periodText);
    const linkedRecord = !wrongPeriod && employee && records[`${employee.id}_${month}`];
    const removed = linkedRecord?.removed === true;
    const record = removed ? null : linkedRecord;
    const values = {};
    const official = {};
    const annotations = [];
    const notes = [];
    const referenceDrafts = {};
    const mappingErrors = [];
    const issues = [];
    const invalidFields = new Set();
    const invalidSourceValues = {};
    const unmappedValues = [];
    Array.from({length: Math.max(row.length, columns.length)}, (_, col) => columns[col]).forEach((key, col) => {
      if (['name', 'code', 'period'].includes(key) || col === periodColumn || row[col] == null || row[col] === '') return;
      if (key === 'ignore') return;
      const label = String(headings[col] || `Coluna ${col + 1}`);
      if (key === 'description' || key === 'note') {
        const value = String(row[col]).trim();
        if (value) {
          const line = (key === 'description' ? 'Descrição · ' : '') + label + ': ' + value;
          notes.push(line);
          annotations.push(line);
        }
        return;
      }
      if (key?.startsWith('ref:')) {
        const [, unit, field] = key.split(':');
        if (excluded.has(field)) return;
        const draft = readPayrollReference(String(row[col]));
        if (!draft || (draft.unit && draft.unit !== unit) || Object.hasOwn(referenceDrafts, field)) {
          mappingErrors.push('Referência inválida ou repetida em ' + label);
        } else {
          referenceDrafts[field] = { unit, value: draft.value };
          annotations.push(label + ': ' + row[col] + ' (referência)');
        }
        return;
      }
      const parsed = parsePayrollAmount(row[col]);
      if (!rubrics.has(key) && !totalKeys.has(key)) {
        if (parsed !== '') issues.push(`Campo sem vínculo: ${headings[col] || `coluna ${col + 1}`}`);
        if (importing && String(row[col]).trim()) unmappedValues.push({index:col,label,value:String(row[col])});
        return;
      }
      if (parsed === '') {
        if (excluded.has(key)) return;
        if (!/^[-–—]$/.test(String(row[col]).trim())) {
          issues.push(`Valor inválido em ${headings[col] || `coluna ${col + 1}`}`);
          if (rubrics.has(key)) { invalidFields.add(key); invalidSourceValues[key] = String(row[col]); }
        }
        return;
      }
      if (rubrics.has(key)) values[key] = ((cents(values[key] || 0) + cents(parsed)) / 100).toFixed(2);
      else official[key] = cents(parsed);
    });
    const { references, invalid } = buildPayrollReferences(referenceDrafts);
    mappingErrors.push(...invalid.map(label => 'Referência inválida em ' + label));
    issues.push(...mappingErrors);
    if (!importing && record) {
      for (const [key, received] of Object.entries(references)) {
        const before = record.references?.[key];
        const label = [...payrollFields, ...custom].find(([id]) => id === key)?.[1] ?? key;
        const show = raw => formatPayrollReference(raw);
        if (before !== received && !(before && before.split(':')[0] === received.split(':')[0] &&
          Number(before.split(':')[1]) === Number(received.split(':')[1]))) {
          issues.push(label + ' · Referência salva ' + show(before) + ' · Recebida ' + show(received));
        }
      }
    }
    const removedTotals = excludedTotals(values, excluded);
    const hadAmounts = Object.keys(values).length > 0;
    for (const key of excluded) delete values[key];
    for (const key of Object.keys(official)) official[key] -= cents(removedTotals[key]);
    const calculated = payrollTotals(values);
    const readLines = pdfLines?.[index]?.filter(line => line.group) ?? [];
    if (readLines.length) {
      const sum = group => readLines.filter(line => line.group === group)
        .reduce((total, line) => total + cents(line.amounts[line.amountIndex].value), 0);
      const gross = sum('earning') - cents(removedTotals.gross);
      const deductions = sum('deduction') - cents(removedTotals.deductions);
      Object.assign(calculated, { gross: gross / 100, deductions: deductions / 100, net: (gross - deductions) / 100 });
    }
    if (!hadAmounts) issues.push(readLines.length ? 'Nenhuma rubrica lida está vinculada' : 'Nenhuma rubrica com valor lido');
    const comparison = comparePayroll(record?.values, Object.entries(values).map(([field, value]) => ({
      field, amounts: [{ value }], amountIndex: 0,
    })), true, columns.some(key => paymentColumnKeys.has(key))).filter(row => !excluded.has(row.key));
    for (const [key, label] of custom) {
      if (excluded.has(key)) continue;
      if (!columns.includes(key) && (importing || !record?.values?.[key])) continue;
      const amountOrNull = value => value == null || value === '' ? null : cents(value);
      const previous = amountOrNull(record?.values?.[key]);
      const received = amountOrNull(values[key]);
      comparison.push({ key, label: payrollBatchFieldLabel(key, label), previous, received,
        difference: previous == null && received == null ? null : (received ?? 0) - (previous ?? 0),
        status: previous == null && received == null ? 'Em branco nos dois' : previous == null ? 'Só na folha recebida'
          : received == null ? 'Só na apuração' : previous === received ? 'Igual' : 'Valor divergente' });
    }
    const differences = comparison.filter(item => item.status !== 'Igual' && item.status !== 'Em branco nos dois');
    if (wrongPeriod) issues.push('Competência da linha diferente ou ausente');
    else if (!employee) issues.push('Confirme o vínculo com o colaborador');
    else if (removed && !importing) issues.push('Apuração excluída; sem apuração ativa para comparar');
    else if (!record) issues.push('Sem apuração salva nesta competência');
    for (const [key, label] of batchColumns) {
      if (official[key] != null && official[key] !== cents(calculated[key])) issues.push(`${label} difere da soma das rubricas`);
    }
    const saved = record && payrollTotals(comparisonValues(record.values, excluded));
    const officialComparison = payrollTotalFields.flatMap(([key, label]) => {
      const received = official[key];
      const previous = saved ? cents(saved[key]) : null;
      if (received == null) return [];
      return [{ key, label, previous, received, difference: received - (previous ?? 0),
        status: previous == null ? 'Só na folha recebida' : received === previous ? 'Igual' : 'Valor divergente' }];
    });
    return [{ index, name, code, employee, removed, revision: linkedRecord?.revision ?? 0, comparison: [...comparison, ...officialComparison],
      differences: [...differences, ...officialComparison.filter(row => row.status !== 'Igual')], issues,
      annotations, notes, references, mappingErrors, values, official, calculated, saved, unmappedValues, invalidSourceValues, invalidFields: [...invalidFields], wrongPeriod }];
  });
  const counts = new Map();
  for (const entry of entries) {
    const id = entry.wrongPeriod ? null : entry.employee?.id;
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  for (const entry of entries) {
    entry.duplicateEmployee = !entry.wrongPeriod && counts.get(entry.employee?.id) > 1;
    if (entry.duplicateEmployee) entry.issues.push('Colaborador vinculado a mais de uma linha');
  }
  return entries;
}

export function planPayrollImport(entry, previous, edits = {}, customFields, historicalCustomFields = customFields) {
  const custom = definedCustomFields(customFields);
  const fieldLabels = new Map(payrollBatchFields(custom).map(([key, label]) => [key, payrollBatchFieldLabel(key, label)]));
  const pendingFields = new Set((entry.invalidFields ?? []).filter(key => fieldLabels.has(key)));
  const fields = {};
  for (const [key, value] of Object.entries(entry.values)) {
    if (!fieldLabels.has(key)) continue;
    if (!parsePayrollAmount(value)) pendingFields.add(key);
    if (!pendingFields.has(key)) fields[key] = value;
  }
  for (const [key, raw] of Object.entries(edits)) {
    if (!fieldLabels.has(key)) continue;
    const parsed = parsePayrollAmount(raw);
    if (raw === '' || parsed) {
      fields[key] = parsed;
      pendingFields.delete(key);
    } else {
      pendingFields.add(key);
      delete fields[key];
    }
  }

  const priorValues = previous?.removed ? null : previous?.values;
  const values = { ...emptyPayroll, ...priorValues, ...fields };
  // A new import must not double a salary or another equivalent rubric already
  // present in the same period under a legacy/custom identifier.
  const allFields = payrollBatchFields(historicalCustomFields);
  const equivalentAmounts = allFields.filter(([key, label, group]) => Object.hasOwn(fields, key) &&
    ['earning', 'deduction', 'employer'].includes(group) && Number(values[key]) !== 0 &&
    allFields.some(([other, title, otherGroup]) => other !== key && otherGroup === group &&
      rubricNameKey(title) === rubricNameKey(label) && Number(values[other] || 0) !== 0));
  const duplicateAmounts = equivalentAmounts.filter(([key]) => Number(priorValues?.[key] || 0) === 0);
  const existingEquivalentAmounts = equivalentAmounts.filter(([key]) => Number(priorValues?.[key] || 0) !== 0);
  const calculated = payrollTotals(values);
  const changes = payrollRevisionChanges(priorValues ?? emptyPayroll, values, custom);
  const totalsDifferences = payrollTotalFields.flatMap(([key, label]) => {
    const received = entry.official[key];
    const projected = cents(calculated[key]);
    return received == null || received === projected ? [] : [{ key, label, received, projected, difference: projected - received }];
  });
  const warnings = [...pendingFields].map(key => fieldLabels.get(key) + ': valor pendente de revisão');
  for (const [, label] of existingEquivalentAmounts) warnings.push(label + ': já existe outra rubrica equivalente com valor nesta competência. Confira os totais.');
  for (const total of totalsDifferences) warnings.push(`${total.label}: divergência com o arquivo`);
  if (Object.keys(fields).some(key => paymentColumnKeys.has(key))) {
    for (const part of payrollPaymentTotals(values).sections) {
      if ((part.bank != null || part.cash != null) && part.difference) warnings.push(`Rateio divergente: ${part.label}`);
    }
  }
  if (calculated.net < 0) warnings.push('Descontos excedem os proventos');
  if (entry.unmappedValues?.length) warnings.push(`${entry.unmappedValues.length} campos do Excel sem vínculo não serão gravados: ${entry.unmappedValues.map(item => item.label).join(', ')}`);
  const oldNote = previous?.removed ? '' : previous?.note || '';
  const note = [oldNote, ...(entry.notes ?? []).filter(line => !oldNote.split('\n').includes(line))].filter(Boolean).join('\n');
  const priorReferences = previous?.removed ? {} : previous?.references ?? {};
  const references = { ...priorReferences, ...entry.references };
  const metadataChanged = note !== oldNote || Object.keys(references).some(key => references[key] !== priorReferences[key]);
  let blocked = '';
  if (entry.wrongPeriod) blocked = 'Competência da linha diferente ou ausente';
  else if (!entry.employee) blocked = 'Vínculo do colaborador pendente';
  else if (entry.duplicateEmployee) blocked = 'Colaborador em mais de uma linha';
  else if (duplicateAmounts.length) blocked = 'Rubricas equivalentes com valores na mesma competência: ' + duplicateAmounts.map(([,label]) => label).join(', ') + '. Revise o vínculo ou corrija a apuração existente antes de gravar.';
  else if (entry.mappingErrors?.length) blocked = entry.mappingErrors.join(' · ');
  else if (note.length > 1500) blocked = 'Observações excedem 1.500 caracteres';
  else if (!validPayroll(values)) blocked = 'Valor fora do limite de uma rubrica';
  else if (!(metadataChanged && (previous && !previous.removed || Object.keys(references).length)) && !Object.values(fields).some(value => value !== '') && (previous?.removed || !Object.keys(fields).length)) blocked = 'Nenhuma rubrica válida para gravar';

  return { ...entry, note, references, metadataChanged, valuesFromFile: entry.values, referencesFromFile: entry.references, values, net: calculated.net, changes, blocked, warnings, totalsDifferences, pendingFields };
}

export function hasPendingBatchEntry(entry, decision) {
  return entry.removed || entry.duplicateEmployee || ((entry.issues.length > 0 || entry.differences.length > 0) && decision !== 'accepted');
}

export function compareBatchVersions(original, current, customFields) {
  const id = current.employee?.id;
  if (!id || current.removed || current.wrongPeriod || current.duplicateEmployee) return [];
  const before = unique((original ?? []).filter(entry => entry.employee?.id === id));
  if (!before || before.removed || before.wrongPeriod || before.duplicateEmployee) return [];

  // Both accounting files are judged against the apuração saved when the original was selected.
  const originalRubrics = new Map(before.comparison.map(row => [row.key, row.previous]));
  return [
    ...payrollBatchFields(customFields).map(([key, label]) => [key, payrollBatchFieldLabel(key, label), originalRubrics.get(key) ?? null, true]),
    ...payrollTotalFields.map(([key, label]) => [key, label, before.saved ? cents(before.saved[key]) : null, false]),
  ].flatMap(([key, label, target, rubric]) => {
    const received = entry => rubric
      ? (entry.values[key] == null ? null : cents(entry.values[key]))
      : entry.official[key] ?? null;
    const originalValue = received(before);
    const currentValue = received(current);
    if (originalValue === currentValue) return [];

    const status = currentValue == null ? 'Ausente no arquivo atual'
      : target == null ? 'Valor atualizado'
      : currentValue === target ? 'Corrigida'
      : originalValue === target ? 'Nova divergência' : 'Continua divergente';
    return [{ key, label, originalValue, currentValue, status }];
  });
}

export function unmappedBatchColumns(headings, rows, mapping) {
  return Array.from({ length: rows.reduce((max, row) => Math.max(max, row.length), headings.length) }, (_, index) => {
    if (mapping[index]) return null;
    const count = rows.filter(row => parsePayrollAmount(row[index]) !== '').length;
    return count ? { index, label: String(headings[index] ?? '').trim() || `Coluna ${index + 1}`, count } : null;
  }).filter(Boolean);
}

