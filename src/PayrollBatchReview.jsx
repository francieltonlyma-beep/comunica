import { payrollReferenceUnits } from './payrollReferences.js';
import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { buildBatch, compareBatchVersions, findBatchHeader, hasPendingBatchEntry, paymentColumnKeys, payrollBatchColumns, payrollBatchFieldLabel, payrollBatchFields, suggestBatchColumns, unmappedBatchColumns } from './payrollBatch.js';
import { payrollLabelKey, payrollTotalFields } from './payrollImport.js';
import PayrollBatchImport from './PayrollBatchImport.jsx';
import { buildPdfBatchSheet, payrollPdfTextWarning, pdfFieldMatches } from './payrollPdfRows.js';
import { findPayrollTemplateSheet, mapPayrollTemplate, pdfTemplateHeadings, readPayrollTemplate } from './payrollTemplates.js';
import { reportCurrency, reportTable, saveReportWorkbook } from './reportWorkbook.js';
import { payrollDisplayLabel } from './payrollModel.js';
import { namedKey, namedParts, cleanHeading, resolveNames, namedTypes, rubricNameKey } from './payrollNamedColumns.js';
import PayrollPaymentBreakdown from './PayrollPaymentBreakdown.jsx';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const amount = value => value == null ? '—' : money.format(value / 100);
const control = 'rounded-lg border border-slate-400 bg-transparent px-3 py-2 dark:bg-slate-900';
const action = control + ' font-semibold disabled:opacity-50';
const totals = payrollTotalFields;
const decisionLabel = decision => ({ accepted: 'Diferença aceita', corrected: 'Correção registrada' }[decision] || 'Revisada');
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  byte => byte.toString(16).padStart(2, '0')).join('');

export default function PayrollBatchReview({ db, company, companyName, uid, month, employees, records, importing = false, onSaving, customFields, historicalCustomFields, createRubric, catalogReady = true, excluded = new Set() }) {
  const [original, setOriginal] = useState(null);
  const [fileName, setFileName] = useState('');
  const [book, setBook] = useState([]);
  const [pdfPages, setPdfPages] = useState([]);
  const pdfWarning = payrollPdfTextWarning(pdfPages);
  const [pdfHeadings, setPdfHeadings] = useState({});
  const [fileKey, setFileKey] = useState('');
  const [sheet, setSheet] = useState(0);
  const [header, setHeader] = useState(0);
  const [mapping, setMapping] = useState([]);
  const [overrides, setOverrides] = useState({});
  const [templates, setTemplates] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [templateName, setTemplateName] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [selected, setSelected] = useState(-1);
  const [filter, setFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [mappingSearch, setMappingSearch] = useState('');
  const [showMatched, setShowMatched] = useState(false);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const searchRef = useRef(null);
  const mappingRef = useRef(null);
  const path = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];

  useEffect(() => {
    const base = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];
    const templatesOff = onSnapshot(collection(db, ...base, 'payrollReviewTemplates'),
      snap => setTemplates(snap.docs.map(item => ({ ...item.data(), id: item.id }))),
      () => setStatus('Não foi possível consultar os modelos compartilhados.'));
    if (importing) return templatesOff;
    const reviewsOff = onSnapshot(query(collection(db, ...base, 'payrollBatchReviews'), where('month', '==', month)),
      snap => setReviews(snap.docs.map(item => item.data())),
      () => setStatus('Não foi possível carregar o histórico desta competência.'));
    return () => { templatesOff(); reviewsOff(); };
  }, [db, company, month, importing]);

  const usableTemplates = templates.map(readPayrollTemplate).filter(template =>
    template && (!template.kind || template.kind.startsWith(importing ? 'company-' : 'accounting-')))
    .sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'));
  const selectedTemplate = usableTemplates.find(item => item.id === templateId);
  const source = book[sheet];
  const fromPdf = source?.fromPdf;
  const data = source?.data ?? [];
  const sourceHeadings = data[header] ?? [];
  const width = data.slice(header).reduce((max, row) => Math.max(max, row.length), sourceHeadings.length);
  const headings = Array.from({ length: width }, (_, index) => sourceHeadings[index]);
  const availableColumns = payrollBatchColumns(customFields);
  const rubrics = new Map(payrollBatchFields(customFields).map(([key, label, group]) => [key, payrollDisplayLabel(key, payrollBatchFieldLabel(key, label), group)]));
  const mappingOptions = availableColumns;
  const allowedKeys = new Set(availableColumns.map(([key]) => key));
  const groups = new Map(payrollBatchFields(customFields).map(([key,,group]) => [key,group]));
  const types = { ignore: 'Ignorar', identity: 'Identificação', earning: 'Crédito · Provento (+)', deduction: 'Débito · Desconto (−)',
    ref: 'Referência', description: 'Descrição', note: 'Texto de observação', total: 'Total para conferência',
    reference: 'Base de cálculo', employer: 'Encargo', payment: 'Rateio', outside: 'Fora da folha' };
  const typeOf = key => {
    if (!key) return 'ignore';
    if (namedParts(key)) return namedParts(key).type;
    if (key.startsWith('choose:')) return key.slice(7);
    if (key.startsWith('ref:')) return 'ref';
    if (['name','code','period'].includes(key)) return 'identity';
    return groups.get(key) || (payrollTotalFields.some(([id]) => id === key) ? 'total' : key);
  };
  if (!fromPdf) {
    for (const key of ['description','note','ignore']) allowedKeys.add(key);
    for (const [key,group] of groups) {
      if (['earning','deduction','employer'].includes(group)) {
        for (const unit of Object.keys(payrollReferenceUnits)) allowedKeys.add('ref:' + unit + ':' + key);
      }
    }
  }
  const allowed = (key, column) => Boolean(namedParts(key)) || key === 'ignore' ||
    (allowedKeys.has(key) && pdfFieldMatches(column?.group, key, customFields));
  const activeMapping = mapping.map((key, index) => allowed(key, source?.columns?.[index]) ? key : '');
  const { resolved, additions, errors, names } = resolveNames(activeMapping, payrollBatchFields(customFields), importing);
  const previewFields = [...(customFields ?? []), ...additions];
  for (const [id, name] of names) rubrics.set(id, name);
  const incomplete = errors.length > 0 || mapping.some(key => key?.startsWith('choose:') || (key?.startsWith('ref:') && key.endsWith(':')));
  const displayHeadings = headings.map((label, i) => namedParts(mapping[i])?.label || label);
  const rowsForReview = data.slice(header + 1).map((row, i) => !fromPdf ? row : row.map((value, col) => {
    if (value == null || !resolved[col]?.startsWith('ref:') || !source.columns[col]?.group) return value;
    const line = source.lines[i].find(item => item.group === source.columns[col].group &&
      payrollLabelKey(item.label) === payrollLabelKey(cleanHeading(headings[col])));
    return line?.reference || 'Sem referência';
  }));
  const entries = incomplete ? [] : buildBatch(rowsForReview, resolved, employees, records, month, overrides, displayHeadings, importing, previewFields, fromPdf && !activeMapping.some(namedParts) ? source?.lines : undefined, excluded);
  const markKey = entry => JSON.stringify([fileKey, sheet, header, entry.index, entry.employee?.id, entry.revision, activeMapping, [...excluded].sort()]);
  async function registerNames() {
    if (busy || !createRubric || incomplete) return;
    setBusy(true);
    onSaving(true);
    let count = 0;
    try {
      for (const [,label,group] of additions) {
        await createRubric({ label, group });
        count++;
      }
      setStatus('Rubricas cadastradas. Confira a prévia antes de gravar a folha.');
    } catch (error) {
      setStatus(count + ' cadastradas. ' + (error.message === 'custom-rubric-limit' ? 'Limite de 50 rubricas personalizadas atingido.' :
        'Confira se o nome já existe ou está arquivado e verifique a conexão. A folha não foi gravada.'));
    } finally { setBusy(false); onSaving(false); }
  }
  const chronological = [...reviews].sort((a, b) => (a.updatedAt?.toMillis() ?? Infinity) - (b.updatedAt?.toMillis() ?? Infinity));
  const marks = new Map(chronological.map(review => [review.key, review]));
  const history = entry => marks.get(markKey(entry));
  const pending = entry => hasPendingBatchEntry(entry, history(entry)?.decision);
  const unmapped = unmappedBatchColumns(headings, data.slice(header + 1), activeMapping);
  const sameScope = original?.scope === JSON.stringify([...excluded].sort());
  const compareVersion = entry => sameScope && original && original.key !== fileKey ? compareBatchVersions(original.entries, entry, previewFields) : [];
  const filtered = entries.filter(entry => (filter === 'all' || (filter === 'changed' ? compareVersion(entry).length : pending(entry))) &&
    payrollLabelKey(entry.name + ' ' + entry.code).includes(payrollLabelKey(search)));
  const closing = totals.map(([key, label]) => {
    const unique = new Map(entries.filter(entry => entry.saved).map(entry => [entry.employee.id, entry.saved]));
    const saved = [...unique.values()].reduce((sum, item) => sum + Math.round(item[key] * 100), 0);
    const official = entries.filter(entry => !entry.wrongPeriod && entry.official[key] != null);
    const received = official.reduce((sum, entry) => sum + entry.official[key], 0);
    return { key, label, saved, received, linked: unique.size, reported: official.length };
  });
  const active = filtered.find(entry => entry.index === selected) || filtered[0];
  const activePdfLines = active ? source?.lines?.[active.index]?.filter(line => line.group) : null;
  const activeRubrics = active && (showMatched ? active.comparison : active.differences);
  const versionDiff = active ? compareVersion(active) : [];
  const missingFromUpload = original && original.key !== fileKey ? original.entries.filter(entry => entry.employee && !entry.wrongPeriod &&
    !entries.some(current => !current.wrongPeriod && current.employee?.id === entry.employee.id)) : [];
  const kind = importing ? 'company-xlsx' : fromPdf ? 'accounting-pdf' : 'accounting-xlsx';
  const signatures = activeMapping.map((key, index) => key ? [index, payrollLabelKey(headings[index]), key] : null).filter(Boolean);
  const canSaveTemplate = !incomplete && book.length > 0 && signatures.some(([, , key]) => key === 'name' || key === 'code') &&
    signatures.some(([, , key]) => !['name', 'code', 'period'].includes(key));

  function configure(rows, nextSheet, nextHeader = findBatchHeader(rows, customFields), pdfColumns) {
    setSheet(nextSheet);
    setHeader(nextHeader);
    const width = rows.slice(nextHeader).reduce((max, row) => Math.max(max, row.length), 0);
    const suggestions = suggestBatchColumns(Array.from({ length: width }, (_, index) => rows[nextHeader]?.[index]), customFields);
    const initial = suggestions.map((field, index) => {
      const column = pdfColumns?.[index];
      if (!pdfColumns && rows[nextHeader]) {
        const label = payrollLabelKey(rows[nextHeader]?.[index]);
        if (/^13[oº]? salario/.test(label)) {
          if (label.includes('liquido')) return 'net';
          if (label.endsWith('adiantamento')) return 'advance';
          if (label.endsWith('valor bruto')) return 'thirteenthPay';
          return '';
        }
        if (/^13[oº]? .*liquido/.test(label)) return 'net';
        if (/^(obs|observacoes|observacao)$/.test(label)) return 'note';
        if (field === 'base' && rows[nextHeader].some(cell => /^13o? salario .*bruto/.test(payrollLabelKey(cell)))) return '';
      }
      if (column?.group) return namedKey(column.group, cleanHeading(column.label));
      return field;
    });
    setMapping(initial.map((key, index) => {
      const label = cleanHeading(rows[nextHeader]?.[index]);
      if (namedParts(key) || !label) return key;
      const matches = payrollBatchFields(customFields).filter(([,name]) => rubricNameKey(name) === rubricNameKey(label));
      const standard = matches.find(([id]) => !id.startsWith('custom_'));
      const exact = standard || (new Set(matches.map(([, , group]) => group)).size === 1 ? matches[0] : undefined);
      const suffix = /\(([CD])\)\s*$/i.exec(String(rows[nextHeader]?.[index]));
      const type = !key && !exact && suffix ? (suffix[1].toUpperCase() === 'C' ? 'earning' : 'deduction') : exact?.[2] || typeOf(key);
      if (!key && !exact && !suffix) return '';
      if (!key && exact?.[0] === 'base' && rows[nextHeader].some(cell => /^13o? salario .*bruto/.test(payrollLabelKey(cell)))) return '';
      return namedTypes.includes(type) ? namedKey(type, label) : key || exact?.[0] || '';
    }));
    setOverrides({});
    setMappingSearch('');
    setSelected(-1);
    setNote('');
  }

  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const pdf = /\.pdf$/i.test(file.name);
    if ((importing && pdf) || (!pdf && !/\.xlsx$/i.test(file.name)) || file.size > 10 * 1024 * 1024) {
      setStatus(importing ? 'Escolha uma planilha .xlsx de até 10 MB.' : 'Escolha um PDF ou Excel (.xlsx) de até 10 MB.'); return;
    }
    setBusy(true);
    setBook([]);
    setPdfPages([]);
    setPdfHeadings({});
    setFileName(file.name);
    setStatus(importing ? 'Lendo a planilha…' : 'Lendo a folha da contabilidade…');
    try {
      const hashPromise = file.arrayBuffer().then(digest);
      const [parsed, hash] = await Promise.all([pdf ? (async () => {
        const { readPayrollPdf } = await import('./payrollPdf.js');
        return readPayrollPdf(file);
      })() : (async () => {
        const { default: readExcel } = await import('read-excel-file/browser');
        return readExcel(file);
      })(), hashPromise]);
      const currentKind = importing ? 'company-xlsx' : pdf ? 'accounting-pdf' : 'accounting-xlsx';
      const applicable = selectedTemplate && (!selectedTemplate.kind || selectedTemplate.kind === currentKind)
        ? selectedTemplate : null;
      setFileKey(hash);
      if (original) setFilter(original.key !== hash ? 'changed' : 'pending');
      if (pdf) {
        setPdfPages(parsed);
        const settings = applicable?.pdfHeadings ?? {};
        setPdfHeadings(settings);
        loadPdf(parsed, settings, applicable);
        if (selectedTemplate && !applicable) setStatus('O modelo selecionado é de Excel. Use um modelo de PDF ou configure os títulos deste arquivo.');
        return;
      }
      const available = parsed.filter(item => item.data.length);
      if (!available.length) throw new Error('empty');
      const totalKeys = new Set(totals.map(([key]) => key));
      const candidates = available.map((item, index) => {
        const columns = suggestBatchColumns(item.data[findBatchHeader(item.data, customFields)], customFields);
        const linked = columns.includes('name') || columns.includes('code');
        const mapped = columns.filter(key => key && !['name', 'code', 'period'].includes(key) && (!importing || !totalKeys.has(key)));
        return { index, score: linked ? new Set(mapped).size : 0 };
      });
      const chosen = candidates.sort((left, right) => right.score - left.score)[0].index;
      setBook(available);
      configure(available[chosen].data, chosen);
      if (applicable?.kind) applyExcelTemplate(applicable, available);
      else if (applicable) applyMappedTemplate(applicable, available[chosen], findBatchHeader(available[chosen].data, customFields));
      else setStatus(selectedTemplate ? 'O modelo selecionado é de PDF. Confira a aba e o mapeamento do Excel.'
        : 'Confira a aba, o cabeçalho e o vínculo dos colaboradores.');
    } catch (error) {
      if (pdf && error.message === 'page-limit') setStatus('O PDF tem mais de 150 páginas. Divida o arquivo para conferir as páginas em partes.');
      else setStatus('Não foi possível ler o arquivo. Confira se o PDF ou Excel está íntegro e sem senha.');
    } finally { setBusy(false); }
  }

  function applyMappedTemplate(template, item, row) {
    const headings = item.data[row] ?? [];
    const { mapping: next, missing } = mapPayrollTemplate(template.mappings, headings, (key, index) =>
      allowed(key, item.columns?.[index]), { legacy: !template.kind });
    let migrated = 0;
    if (!template.kind) {
      const suggestions = suggestBatchColumns(headings, customFields);
      next.forEach((key, index) => {
        if (['advance', 'advanceOutside', 'outsideAdvance'].includes(key) && paymentColumnKeys.has(suggestions[index])) {
          next[index] = suggestions[index];
          migrated++;
        }
      });
    }
    finishTemplate(template, next, missing, migrated);
  }

  function finishTemplate(template, next, missing, migrated = 0) {
    setMapping(next);
    if (missing && mappingRef.current) mappingRef.current.open = true;
    setOverrides({});
    setSelected(-1);
    setNote('');
    setStatus([
      `Modelo “${template.name}” aplicado à prévia.`,
      missing ? `${missing} campos do modelo estão ausentes, ambíguos ou sem destino. Revise o mapeamento.` : '',
      migrated ? `${migrated} colunas de forma de pagamento foram identificadas como rateio.` : '',
    ].filter(Boolean).join(' '));
  }

  function loadPdf(pages, headings, template) {
    const settings = Object.fromEntries(Object.entries(headings).flatMap(([key, value]) =>
      value.trim() ? [[key, value.trim()]] : []));
    if (pages.length && pages.every(page => !page.hasText)) {
      setBook([]);
      setStatus('');
      return;
    }
    const parsed = buildPdfBatchSheet(pages, employees, settings);
    if (parsed.data.length <= 1) {
      setBook([]);
      setStatus('Nenhuma rubrica com valor foi identificada. Confira os títulos em “Configurar leitura do PDF” ou use o Excel (.xlsx) da contabilidade.');
      return;
    }
    setBook([{ ...parsed, pdfHeadings: settings }]);
    configure(parsed.data, 0, 0, parsed.columns);
    if (template) applyMappedTemplate(template, parsed, 0);
    else setStatus('Confira as rubricas e os vínculos na fila. Revise o mapeamento para salvar um modelo deste layout.');
  }

  function applyExcelTemplate(template, available) {
    const found = findPayrollTemplateSheet(available, template, key => allowed(key));
    if (!found) {
      setMapping([]);
      if (mappingRef.current) mappingRef.current.open = true;
      setOverrides({});
      setSelected(-1);
      setNote('');
      setStatus(`O cabeçalho do modelo “${template.name}” não foi identificado com segurança. Escolha a aba e a linha do cabeçalho e revise o mapeamento.`);
      return;
    }
    configure(available[found.sheet].data, found.sheet, found.header);
    finishTemplate(template, found.mapping, found.missing);
  }

  async function saveTemplate(updating) {
    const name = templateName.trim();
    if (!name || !canSaveTemplate || busy || (updating && selectedTemplate?.kind !== kind)) return;
    if (usableTemplates.some(item => item.kind === kind && (!updating || item.id !== templateId) &&
        payrollLabelKey(item.name) === payrollLabelKey(name))) {
      setStatus('Já existe um modelo com esse nome neste formato. Selecione-o para atualizar ou escolha outro nome.');
      return;
    }
    const sourceLabels = headings.map(payrollLabelKey);
    if (signatures.some(([, label]) => !label || sourceLabels.indexOf(label) !== sourceLabels.lastIndexOf(label))) {
      setStatus('Use cabeçalhos distintos nas colunas vinculadas antes de salvar o modelo.');
      return;
    }
    const columns = JSON.stringify({ version: 2, kind, sheet: source.sheet, header, mappings: signatures,
      ...(fromPdf && { pdfHeadings: source.pdfHeadings }) });
    if (columns.length > 20000) {
      setStatus('O modelo tem campos demais para salvar. Mantenha apenas os vínculos usados no fechamento.');
      return;
    }
    setBusy(true);
    try {
      const id = updating ? templateId : crypto.randomUUID();
      await setDoc(doc(db, ...path, 'payrollReviewTemplates', id),
        { name, columns, updatedBy: uid, updatedAt: serverTimestamp() });
      setTemplateId(id);
      setStatus(`Modelo “${name}” ${updating ? 'atualizado' : 'salvo'} e disponível para o RH autorizado da empresa.`);
    } catch { setStatus('Não foi possível salvar o modelo.'); }
    finally { setBusy(false); }
  }

  function applyTemplate() {
    if (!selectedTemplate) return;
    if (selectedTemplate.kind && selectedTemplate.kind !== (pdfPages.length ? 'accounting-pdf' : kind)) {
      setStatus('Escolha um modelo do mesmo formato do arquivo aberto.');
      return;
    }
    if (pdfPages.length) {
      const settings = selectedTemplate.kind ? selectedTemplate.pdfHeadings : pdfHeadings;
      setPdfHeadings(settings);
      loadPdf(pdfPages, settings, selectedTemplate);
    } else if (selectedTemplate.kind) applyExcelTemplate(selectedTemplate, book);
    else applyMappedTemplate(selectedTemplate, source, header);
  }

  function jump(delta) {
    const next = filtered[filtered.indexOf(active) + delta];
    if (next) { setSelected(next.index); setNote(''); }
  }

  async function review(decision) {
    if (!active?.employee || active.removed || active.wrongPeriod || (!pending(active) && decision !== 'corrected') || busy || (decision === 'accepted' && (active.duplicateEmployee || !note.trim()))) return;
    const key = markKey(active);
    setBusy(true);
    try {
      await setDoc(doc(db, ...path, 'payrollBatchReviews', crypto.randomUUID()), {
        decision, evidence: JSON.stringify({
          excluded: [...excluded], differences: active.differences, issues: active.issues, totals: active.official,
          previousFile: original?.name, currentFile: fileName, versions: versionDiff,
        }),
        key, month, person: active.employee.id, note: note.trim(), updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setNote('');
      setStatus(decision === 'reviewed' ? 'Revisão registrada. A divergência continua na fila.' : decisionLabel(decision));
    } catch { setStatus('Não foi possível registrar a conferência.'); }
    finally { setBusy(false); }
  }

  async function exportPending() {
    setBusy(true);
    try {
      const rows = entries.filter(pending).flatMap(entry => {
        const name = entry.employee?.name || entry.name || entry.code;
        return [
          ...entry.differences.map(diff => [name, rubrics.get(diff.key) || diff.label, diff.status, diff.previous == null ? null : reportCurrency(diff.previous / 100),
            diff.received == null ? null : reportCurrency(diff.received / 100), reportCurrency(diff.difference / 100)]),
          ...entry.issues.map(issue => [name, '', issue, null, null, null]),
        ];
      });
      const context = [companyName, `Competência ${month.split('-').reverse().join('/')}`].filter(Boolean).join('  |  ');
      await saveReportWorkbook([reportTable({
        name: 'Pendências', title: 'Pendências da folha', context,
        headers: ['Colaborador', 'Rubrica', 'Pendência', 'Apuração', 'Folha recebida', 'Diferença'],
        widths: [40, 37, 48, 19, 19, 18], wrap: [2], rows,
      })], `comunica-pendencias-folha-${month}.xlsx`);
    } catch { setStatus('Não foi possível exportar as pendências.'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-3 rounded-xl border p-4" onKeyDown={event => {
    if (importing || !event.altKey || !book.length) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      jump(event.key === 'ArrowRight' ? 1 : -1);
    }
    if (event.code === 'KeyF') { event.preventDefault(); searchRef.current?.focus(); }
  }}>
    <h4 className="text-base font-semibold">{importing ? 'Importar rubricas da equipe' : 'Conferir folha da equipe em lote'}</h4>
    {importing && <p className="text-sm text-slate-600 dark:text-slate-300">Envie um Excel com uma linha por colaborador e uma coluna por rubrica. O vínculo usa matrícula ou nome único. Confira a competência e as rubricas antes de gravar.</p>}
    <section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <h5 className="font-semibold">{importing ? 'Modelos da planilha interna' : 'Modelos da contabilidade'}</h5>
      <p className="text-sm">Envie um arquivo de exemplo, revise o mapeamento e salve o modelo para reutilizar. O modelo guarda os vínculos, os títulos e a aba, sem gravar o arquivo.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label>Modelo para usar<select className={control + ' block max-w-64'} value={templateId} disabled={busy}
          onChange={event => {
            const next = usableTemplates.find(item => item.id === event.target.value);
            setTemplateId(event.target.value);
            setTemplateName(next?.name ?? '');
          }}>
          <option value="">Detectar automaticamente</option>
          {usableTemplates.map(item => <option key={item.id} value={item.id}>
            {item.name} · {item.kind ? (item.kind.endsWith('-pdf') ? 'PDF' : 'Excel') : 'Legado'}
          </option>)}
        </select></label>
        <label>{importing ? 'Planilha da equipe (.xlsx)' : 'PDF ou Excel da contabilidade'}
          <input className="block max-w-full" type="file" accept={importing ? '.xlsx' : '.pdf,.xlsx,application/pdf'} disabled={busy || !catalogReady} onChange={read} />
        </label>
        {selectedTemplate && (book.length > 0 || pdfPages.length > 0) && <button type="button" className={action}
          disabled={busy} onClick={applyTemplate}>Aplicar ao arquivo aberto</button>}
      </div>
      {fileName && <p className="break-all text-sm">{fileName}</p>}
    </section>
    {pdfWarning && <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">{pdfWarning}</p>}
    {pdfPages.some(page => page.hasText) && <details open={book.length === 0} className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Configurar leitura do PDF</summary>
      <p className="my-2 text-sm">Se os títulos forem diferentes, digite-os como aparecem no PDF. Preencha a identificação apenas quando o nome vier depois de um rótulo na mesma linha.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {pdfTemplateHeadings.map(([key, label]) => <label key={key}>{label}
          <input className={control + ' block w-full'} value={pdfHeadings[key] ?? ''} placeholder={key === 'employee' ? 'Ex.: Beneficiário' : label}
            disabled={busy} maxLength={80} onChange={event => setPdfHeadings(current => ({ ...current, [key]: event.target.value }))} />
        </label>)}
      </div>
      <button type="button" className={action + ' mt-2'} disabled={busy} onClick={() => loadPdf(pdfPages, pdfHeadings)}>Reler PDF com estes títulos</button>
    </details>}
    <p role="status" aria-live="polite">{status}</p>
    {reviews.length > 0 && <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Histórico da competência · {reviews.length} registros</summary>
      <ul className="mt-2 max-h-56 space-y-2 overflow-auto">{[...reviews].sort((a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0)).map((item, index) =>
        <li key={index} className="border-b pb-2"><strong>{employees.find(person => person.id === item.person)?.name || 'Colaborador fora da lista'}</strong>
          <span> · {item.updatedAt?.toDate().toLocaleString('pt-BR') ?? 'Registrando…'}</span>
          <span> · {decisionLabel(item.decision)}</span>
          {item.note && <p>{item.note}</p>}
          {item.evidence && <details><summary>Valores registrados</summary><ReviewEvidence evidence={item.evidence} /></details>}</li>)}</ul>
    </details>}
    {book.length > 0 && <fieldset disabled={busy} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        {!fromPdf && <><label>Aba<select className={control + ' block max-w-64'} value={sheet} onChange={event => {
          const index = Number(event.target.value);
          configure(book[index].data, index);
        }}>{book.map((item, index) => <option key={index} value={index}>{item.sheet}</option>)}</select></label>
        <label>Linha do cabeçalho<input className={control + ' block w-28'} type="number" min={1} max={data.length} value={header + 1} onChange={event => {
          const next = Number(event.target.value) - 1;
          if (data[next]) configure(data, sheet, next);
        }} /></label>
        <button type="button" className={action} onClick={() => {
          configure(data, sheet, header);
          setStatus('Sugestões recalculadas. Confira o mapeamento.');
        }}>Sugerir vínculos para este cabeçalho</button></>}
      </div>
      {!importing && <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={action} disabled={busy || !entries.some(entry => entry.employee && !entry.removed && !entry.wrongPeriod) || fileKey === original?.key} onClick={() => {
          setOriginal({ entries, scope: JSON.stringify([...excluded].sort()), name: fileName, key: fileKey });
          setFilter('all');
          setStatus('Folha original guardada nesta sessão. Agora selecione o arquivo corrigido.');
        }}>Usar esta folha como original</button>
        {original && !sameScope && <p>Seleção alterada. Guarde a folha original novamente para comparar versões.</p>}
        {original && <button type="button" className={action} onClick={() => { setOriginal(null); setFilter('pending'); }}>Limpar comparação de versões</button>}
      </div>
      {original && <p>Original: {original.name} · Atual: {fileName}</p>}
      {original && original.key === fileKey && <p className="text-amber-700 dark:text-amber-300">
        O PDF ou Excel selecionado é o mesmo arquivo guardado como original. Para ver alterações entre versões, selecione o arquivo devolvido pela contabilidade. Para conferir este arquivo com a apuração, use a fila abaixo.
      </p>}
      {missingFromUpload.length > 0 && <details><summary>{missingFromUpload.length} linhas vinculadas da original sem par no arquivo atual</summary>
        <ul className="list-disc pl-5">{missingFromUpload.map(entry => <li key={entry.index}>{entry.employee.name}</li>)}</ul></details>}
      </>}
      {unmapped.length > 0 && <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-semibold">{unmapped.length} {fromPdf ? 'rubricas' : 'colunas'} com valores sem vínculo</summary>
        {importing && <p className="my-2">Vincule as colunas que deseja gravar. As demais serão ignoradas.</p>}
        {fromPdf && <p className="my-2">Os valores abaixo foram lidos do PDF, mas ainda não entram na comparação. Revise os vínculos antes de aceitar a conferência.</p>}
        <ul className="my-2 list-disc pl-5">{unmapped.map(col => <li key={col.index}>{col.label} · {col.count} linhas com valor</li>)}</ul>
        <button type="button" className={action} onClick={() => {
          if (!mappingRef.current) return;
          mappingRef.current.open = true;
          mappingRef.current.querySelector('input[type="search"]')?.focus();
        }}>Corrigir vínculos</button>
      </details>}
      {incomplete && <p role="alert">{errors.join(' · ') || 'Complete as colunas pendentes para continuar.'}</p>}
      <details open ref={mappingRef} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Revisar mapeamento · {signatures.length} {fromPdf ? 'campos vinculados' : 'colunas vinculadas'}</summary>
        <p className="my-2 text-sm">Escolha o tipo e vincule uma rubrica existente ou use o nome do arquivo. Quando há nomes equivalentes, a rubrica padrão tem prioridade; você pode trocar o vínculo. Referências e observações não entram na soma.</p>
        <datalist id={importing ? 'empresa-rubricas' : 'contabilidade-rubricas'}>
          {payrollBatchFields(customFields).map(([id,name]) => <option key={id} value={name} />)}
        </datalist>
        <label className="my-2 block">Buscar coluna no arquivo
          <input type="search" value={mappingSearch} onChange={event => setMappingSearch(event.target.value)}
            placeholder="Ex.: Itaú, desconto, em mãos" className={control + ' block w-full'} />
        </label>
        <div className="my-2 grid max-h-72 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
          {headings.map((raw, index) => {
            if (!raw && !data.some((row,i) => i > header && row[index] != null && row[index] !== '')) return null;
            const label = String(raw || `Coluna ${index + 1}`);
            if (!payrollLabelKey(label).includes(payrollLabelKey(mappingSearch))) return null;
            const key = mapping[index] || '';
            const type = key ? typeOf(key) : '';
            const spec = namedParts(key);
            const oldField = type === 'ref' ? key.split(':')[2] : key;
            const name = spec?.label ?? availableColumns.find(([id]) => id === oldField)?.[1] ?? cleanHeading(label);
            const unit = spec?.unit || (key.startsWith('ref:') ? key.split(':')[1] : '');
            const change = value => {
              setMapping(current => headings.map((_, i) => index === i ? value : current[i] ?? ''));
              setOverrides({});
              setNote('');
            };
            const linkable = ['earning','deduction','employer','ref'].includes(type);
            const compatibleFields = linkable ? payrollBatchFields(customFields).filter(([id,,group]) =>
              (type === 'ref' ? ['earning','deduction','employer'].includes(group) : type === group) &&
              (type === 'ref' && !unit || allowed(type === 'ref' ? 'ref:' + unit + ':' + id : id, source?.columns?.[index]))) : [];
            const explicitField = !spec && compatibleFields.some(([id]) => id === oldField) ? oldField : '';
            const inferredField = resolved[index]?.startsWith('ref:') ? resolved[index].split(':')[2] : resolved[index];
            const inferredLabel = compatibleFields.find(([id]) => id === inferredField)?.[1];
            const sample = data.find((row,i) => i > header && row[index] != null && row[index] !== '')?.[index];
            return <div key={index} className="min-w-0 rounded-lg border p-2">
              <span className="block break-words text-sm font-semibold">{label}</span>
              <small className="block truncate">Coluna {index + 1} · {String(sample ?? 'Sem exemplo')}</small>
              <select aria-label={'Tipo de ' + label} disabled={busy} className={control + ' my-1 w-full'} value={type}
                onChange={event => {
                  const next = event.target.value;
                  change(next === 'ignore' ? 'ignore' : namedTypes.includes(next)
                    ? namedKey(next, spec?.label || cleanHeading(label), next === 'ref' ? unit : '') : 'choose:' + next);
                }}>
                {!key && <option value="" disabled>Escolha o tipo</option>}
                {Object.entries(types).map(([id,title]) => <option key={id} value={id}>{title}</option>)}
              </select>
              {namedTypes.includes(type) && <label className="block text-xs">Nome da rubrica
                <input className={control + ' w-full text-sm'} disabled={busy} value={name} maxLength={80}
                  list={importing ? 'empresa-rubricas' : 'contabilidade-rubricas'}
                  onChange={e => change(namedKey(type, e.target.value, unit))} />
              </label>}
              {type === 'ref' && <select className={control + ' w-full'} disabled={busy} aria-label={'Unidade de ' + label}
                value={unit} onChange={e => change(explicitField ? 'ref:' + e.target.value + ':' + explicitField : namedKey(type, name, e.target.value))}>
                <option disabled value="">Escolha a unidade</option>
                {Object.entries(payrollReferenceUnits).map(([id,title]) => <option key={id} value={id}>{title}</option>)}
              </select>}
              {linkable && <label className="block text-xs">Vincular rubrica existente
                <select className={control + ' w-full text-sm'} disabled={busy || (type === 'ref' && !unit)}
                  aria-label={'Rubrica existente de ' + label} value={explicitField}
                  onChange={event => change(event.target.value
                    ? type === 'ref' ? 'ref:' + unit + ':' + event.target.value : event.target.value
                    : namedKey(type, name, unit))}>
                  <option value="">{inferredLabel ? 'Automático: ' + inferredLabel : 'Automático pelo nome'}</option>
                  {compatibleFields.map(([id, title]) => <option key={id} value={id}>
                    {id.startsWith('custom_') ? payrollBatchFieldLabel(id, title) : title + ' · Padrão'}
                  </option>)}
                </select>
              </label>}
              {type && !namedTypes.includes(type) && type !== 'ignore' && <select className={control + ' w-full'} disabled={busy}
                aria-label={'Campo de ' + label} value={activeMapping[index] || ''} onChange={e => change(e.target.value)}>
                <option disabled value="">Escolha o campo</option>
                {mappingOptions.filter(([id]) => typeOf(id) === type).map(([id,title]) => <option key={id} value={id}>{title}</option>)}
              </select>}
            </div>;
          })}
        </div>
      </details>
      <section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <h5 className="font-semibold">Salvar mapeamento como modelo</h5>
        {!canSaveTemplate && <p className="text-sm">Vincule nome ou matrícula e pelo menos uma rubrica ou total.</p>}
        <div className="flex flex-wrap items-end gap-2">
          <label>Nome do modelo<input className={control + ' block max-w-full'} maxLength={80} value={templateName}
            onChange={event => setTemplateName(event.target.value)} /></label>
          <button type="button" className={action} disabled={!templateName.trim() || !canSaveTemplate}
            onClick={() => saveTemplate(false)}>Salvar novo modelo</button>
          {selectedTemplate?.kind === kind && <button type="button" className={action}
            disabled={!templateName.trim() || !canSaveTemplate} onClick={() => saveTemplate(true)}>Atualizar modelo selecionado</button>}
        </div>
      </section>
      {importing
        ? incomplete ? null : additions.length ? <section className="rounded-lg border p-3">
          <p>Novas rubricas da empresa · {additions.map(([,name]) => name).join(' · ')}</p>
          <p>Confira os nomes antes de cadastrá-los. A folha será gravada em uma etapa separada.</p>
          <button type="button" disabled={busy || !createRubric} className={action} onClick={registerNames}>Cadastrar {additions.length} rubrica(s) e continuar</button>
        </section> : <PayrollBatchImport key={JSON.stringify([fileKey, sheet, header, activeMapping])}
          {...{ db, company, uid, month, employees, records, entries, header, customFields, historicalCustomFields, names }} busy={busy || !catalogReady}
          onSaving={saving => { setBusy(saving); onSaving(saving); }}
          onLink={(index, id) => setOverrides(current => ({ ...current, [index]: id }))} />
        : <>
      <div className="flex flex-wrap items-end gap-2">
        <label>Buscar na fila<input ref={searchRef} type="search" className={control + ' block'} value={search} onChange={event => { setSearch(event.target.value); setNote(''); }} /></label>
        <label>Exibir<select className={control + ' block'} value={filter} onChange={event => { setFilter(event.target.value); setNote(''); }}>
          <option value="pending">Pendências</option><option value="all">Todas as linhas</option>{original && <option value="changed">Alterações entre versões</option>}
        </select></label>
        <button type="button" className={action} disabled={busy || !entries.some(pending)} onClick={exportPending}>Exportar pendências</button>
      </div>
      <p aria-live="polite">{entries.length} linhas{pdfWarning ? ' nas páginas lidas' : ''} · {entries.filter(pending).length} pendentes · {entries.filter(entry => history(entry)?.decision === 'accepted').length} aceitas</p>
      {entries.length > 0 && <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Totais do lote · rubricas selecionadas</summary>
        {active?.annotations?.map((line,i) => <p key={i}>{line}</p>)}
        <div className="overflow-auto"><table className="w-full text-left text-sm">
          <thead><tr>{['Total', 'Apuração vinculada', 'Folha recebida', 'Diferença'].map(label => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr></thead>
          <tbody>{closing.map(item => <tr key={item.key} className="border-t"><th scope="row" className="p-2">{item.label}</th>
            <td>{item.linked ? amount(item.saved) : '—'} ({item.linked}/{entries.length})</td>
            <td>{item.reported ? amount(item.received) : '—'} ({item.reported}/{entries.length})</td>
            <td>{item.linked === entries.length && item.reported === entries.length ? amount(item.received - item.saved) : 'Cobertura parcial'}</td></tr>)}</tbody>
        </table></div>
      </details>}
      {entries.length === 0 && <p>Vincule a coluna de nome ou matrícula para montar a fila.</p>}
      {active && <>
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" className={action} disabled={filtered.indexOf(active) === 0} onClick={() => jump(-1)}>Anterior</button>
          <label>Linha da fila<select className={control + ' block max-w-64'} value={active.index} onChange={event => { setSelected(Number(event.target.value)); setNote(''); }}>
            {filtered.map(entry => <option key={entry.index} value={entry.index}>{fromPdf ? source.titles[entry.index] : header + entry.index + 2} · {entry.name || entry.code}</option>)}
          </select></label>
          <button type="button" className={action} disabled={filtered.indexOf(active) === filtered.length - 1} onClick={() => jump(1)}>Próxima</button>
        </div>
        <p className="text-sm">Alt + ← / → alterna linhas · Alt + F abre a busca.</p>
        <label>Vínculo no Comunica<select className={control + ' block max-w-full'} value={active.employee?.id ?? ''} onChange={event => {
          const value = event.target.value;
          setOverrides(current => ({ ...current, [active.index]: value }));
          setNote('');
        }}><option value="">Escolher colaborador</option>{employees.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <div className="overflow-auto"><table className="w-full text-left text-sm">
          <thead><tr>{['Total', 'Apuração selecionada', 'Recebido na seleção', 'Rubricas selecionadas'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{totals.map(([key, label]) => <tr key={key} className="border-t"><th scope="row" className="p-2">{label}</th>
            <td>{active.saved ? money.format(active.saved[key]) : '—'}</td><td>{amount(active.official[key])}</td><td>{money.format(active.calculated[key])}</td></tr>)}</tbody>
        </table></div>
        {Boolean(activePdfLines?.length) && <details open className="rounded-lg border p-3">
          <summary className="cursor-pointer font-semibold">Rubricas lidas do contracheque</summary>
          <div className="max-h-80 overflow-auto"><table className="w-full text-left text-sm tabular-nums">
            <thead><tr>{['Descrição', 'Referência', 'Proventos (R$)', 'Descontos (R$)'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
            <tbody>{activePdfLines.map(line => {
              const value = money.format(Number(line.amounts[line.amountIndex].value));
              return <tr key={line.row} className="border-t"><th scope="row" className="p-2 font-medium">{line.label}</th>
                <td className="p-2">{line.reference || '—'}</td>
                <td className="whitespace-nowrap p-2">{line.group === 'earning' ? value : '—'}</td>
                <td className="whitespace-nowrap p-2">{line.group === 'deduction' ? value : '—'}</td></tr>;
            })}</tbody>
          </table></div>
        </details>}
        {Object.keys(active.values).some(key => paymentColumnKeys.has(key)) && <PayrollPaymentBreakdown values={active.values} />}
        {active.issues.length > 0 && <ul className="list-disc pl-5">{active.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={showMatched} onChange={event => setShowMatched(event.target.checked)} /> Mostrar todas as rubricas, inclusive as que estão em branco</label>
        {activeRubrics.length > 0 && <div className="overflow-auto"><table className="w-full text-left text-sm">
          <thead><tr>{['Rubrica', 'Apuração', 'Recebida', 'Diferença'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{activeRubrics.map(diff => <tr key={diff.key} className="border-t"><th scope="row" className="p-2">{rubrics.get(diff.key) || diff.label}<span className="block font-normal">{diff.status}</span></th>
            <td>{amount(diff.previous)}</td><td>{amount(diff.received)}</td><td>{amount(diff.difference)}</td></tr>)}</tbody>
        </table></div>}
        {original && original.key !== fileKey && <section className="space-y-2">
          <h4 className="font-semibold">Original × corrigida</h4>
          <p>A comparação de versões usa a apuração salva quando você guardou a folha original.</p>
          {versionDiff.length ? <VersionRows rows={versionDiff} /> : <p>Sem valores alterados ou sem vínculo único nos dois arquivos.</p>}
        </section>}
        {history(active) && <p>{decisionLabel(history(active).decision)} · {history(active).note || 'Sem observação'}</p>}
        {pending(active) && <>
          <label>Justificativa para aceitar a diferença<textarea className={control + ' block w-full'} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={action} disabled={busy || !active.employee || active.removed || active.wrongPeriod || Boolean(history(active))} onClick={() => review('reviewed')}>Marcar como revisada</button>
            <button type="button" className={action} disabled={busy || !active.employee || active.removed || active.wrongPeriod || active.duplicateEmployee || !note.trim()} onClick={() => review('accepted')}>Aceitar diferença</button>
          </div>
        </>}
        {!pending(active) && original && original.key !== fileKey && versionDiff.some(row => row.status === 'Corrigida') && !history(active) &&
          <button type="button" className={action} disabled={busy || !active.employee || active.removed} onClick={() => review('corrected')}>Registrar correção no histórico</button>}
      </>}
      </>}
    </fieldset>}
  </section>;
}

function VersionRows({ rows }) {
  return <div className="overflow-auto"><table className="w-full text-left text-sm">
    <thead><tr>{['Rubrica', 'Original', 'Corrigida', 'Situação'].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.key} className="border-t"><th scope="row" className="p-2">{row.label}</th>
      <td>{amount(row.originalValue)}</td><td>{amount(row.currentValue)}</td><td>{row.status}</td></tr>)}</tbody>
  </table></div>;
}

function ReviewEvidence({ evidence }) {
  let saved;
  try { saved = JSON.parse(evidence); } catch { return <p>Registro indisponível.</p>; }
  if (!saved || typeof saved !== 'object') return <p>Registro indisponível.</p>;
  return <div className="space-y-2">
    {Array.isArray(saved.versions) && saved.versions.length > 0 && <VersionRows rows={saved.versions} />}
    {Array.isArray(saved.differences) && saved.differences.map(row => <p key={row.key}>{row.label} · Apuração {amount(row.previous)} · Recebida {amount(row.received)}</p>)}
    {Array.isArray(saved.issues) && saved.issues.map((issue, index) => <p key={index}>{issue}</p>)}
  </div>;
}

