import { Precheck } from './RhChecks.jsx';
import PayrollSalary from './PayrollSalary.jsx';
import PayrollComparisonPicker from './PayrollComparisonPicker.jsx';
import PayrollSuggestion from './PayrollSuggestion.jsx';
import AccountingDesk from './AccountingDesk.jsx';
import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import PurchaseSelect from './PurchaseSelect.jsx';
import { customPayrollGroup, emptyPayroll, payrollBalanceLabels, payrollBalances, payrollDisplayLabel, payrollFields, payrollNature, payrollOutsideTotals, payrollRevisionChanges, payrollTotals, validPayroll } from './payrollModel.js';
import { buildPayrollReferences, formatPayrollReference, payrollReferenceChanges, payrollReferenceDrafts, payrollReferenceUnits } from './payrollReferences.js';
import { removeSelectedPayroll, savePayrollRevision, setPayrollRemoved } from './payrollPersistence.js';
import { payrollWorkbook } from './payrollExcel.js';
import { saveReportWorkbook } from './reportWorkbook.js';
import PayrollBatchReview from './PayrollBatchReview.jsx';
import PayrollSpreadsheetImport from './PayrollSpreadsheetImport.jsx';
import PayrollTaxEstimate from './PayrollTaxEstimate.jsx';
import PayrollPaymentBreakdown from './PayrollPaymentBreakdown.jsx';
import PayrollAccountingExport from './PayrollAccountingExport.jsx';
import PayrollPresetShortcut from './PayrollPresetShortcut.jsx';
import EmployeeIdentifierEditor from './EmployeeIdentifierEditor.jsx';
import {useEmployeeIdentifiers} from './useEmployeeIdentifiers.js';
import PayrollPriorCycle from './PayrollPriorCycle.jsx';
import { emptyPayrollPresetEntries, payrollRecurringFields } from './payrollEmployeeParameters.js';
import PayrollEmployeeParameters from './PayrollEmployeeParameters.jsx';
import { duplicatePayrollDisplayNames, findPayrollFields, sortPayrollFields, payrollFieldGroupLabel, sortPayrollFieldsByEntry, hasPayrollFieldEntry, payrollFieldLabel } from './payrollFieldFilters.js';
import PayrollRubricSearch, { PayrollRubricLabelEditor } from './PayrollRubricSearch.jsx';
import { usePayrollRubricLabels } from './usePayrollRubricLabels.js';
import { usePayrollCustomRubrics } from './usePayrollCustomRubrics.js';
import PayrollCustomRubricEditor from './PayrollCustomRubricEditor.jsx';
import { useEmployeeHistory } from './useEmployeeHistory.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const views = [
  ['edit', 'Lançar rubricas'],
  ['parameters', 'Parâmetros do funcionário'],
  ['team-import', 'Importar equipe (.xlsx)'],
  ['spreadsheet', 'Importar individual (.xlsx)'],
  ['pdf', 'Conferir PDF individual'],
  ['batch', 'Conferir folha da equipe'],
];
const secondaryButton = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100';
const fieldClass = 'block w-full rounded-xl border border-slate-300 bg-white p-2 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white';
const validField = (key, value) => validPayroll({ ...emptyPayroll, [key]: value });
const normalizeAmount = input => {
  const value = input.trim().replace(/\s/g, '');
  return value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;
};

export default function PayrollWorkspace({ db, company, companyName, uid, employees, today, getSalaryPlan, onOpenPoint, onOpenMatrix, onOpenAdjustments }) {
  const [view, setView] = useState('edit');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState('');
  const [records, setRecords] = useState({});
  const [recordsCompany, setRecordsCompany] = useState('');
  const [recordsConfirmed, setRecordsConfirmed] = useState('');
  const [presetDraft, setPresetDraft] = useState(null);
  const autoApplied = useRef('');
  const [exporting, setExporting] = useState(false);
  const [salaryChanges, setSalaryChanges] = useState([]);
  const [values, setValues] = useState({ ...emptyPayroll });
  const [referenceDrafts, setReferenceDrafts] = useState({});
  const [referenceMode, setReferenceMode] = useState({});
  const [note, setNote] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [baseRevision, setBaseRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [rubricQuery, setRubricQuery] = useState('');
  const [rubricCompletion, setRubricCompletion] = useState('filled');
  const [rubricGroup, setRubricGroup] = useState('all');
  const [renamingRubrics, setRenamingRubrics] = useState(false);
  const [focusedRubric, setFocusedRubric] = useState('');
  const [dirty, setDirty] = useState(false);
  const [bulkSelection, setBulkSelection] = useState({ scope: '', revisions: {} });
  const selected = recordsCompany === company ? records[`${person}_${month}`] : null;
  const removed = selected?.removed === true;
  const activeSelected = removed ? null : selected;
  const selectionRef = useRef({ person, month, dirty });
  useEffect(() => { selectionRef.current = { person, month, dirty }; }, [person, month, dirty]);

  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles'), { includeMetadataChanges: true },
    snapshot => {
      const nextRecords = Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()]));
      setRecords(nextRecords);
      setRecordsCompany(company);
      setRecordsConfirmed(!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites ? company : '');
      const current = selectionRef.current;
      if (current.person && !current.dirty) {
        const saved = nextRecords[`${current.person}_${current.month}`];
        const active = saved?.removed ? null : saved;
        setValues({ ...emptyPayroll, ...active?.values });
        setReferenceDrafts(payrollReferenceDrafts(active?.references));
        setNote(active?.note || '');
        setBaseRevision(saved?.revision || 0);
        setChangeReason('');
      }
    },
    () => { setRecordsCompany(''); setRecordsConfirmed(''); setStatus('Não foi possível consultar as apurações. Verifique a permissão de RH confidencial.'); }), [db, company]);
  useEffect(() => onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'salaryChanges'),
    snapshot => setSalaryChanges(snapshot.docs.map(item => item.data())),
    () => setStatus('Não foi possível consultar os salários vigentes.')), [db, company]);

  function choose(nextPerson, nextMonth) {
    if (busy) return;
    if (dirty && !window.confirm('Há alterações não salvas. Descartar e trocar de colaborador ou competência?')) return;
    const saved = records[`${nextPerson}_${nextMonth}`];
    const active = saved?.removed ? null : saved;
    if (nextMonth !== month) setBulkSelection({ scope: '', revisions: {} });
    autoApplied.current = '';
    setPresetDraft(null);
    setPerson(nextPerson);
    setMonth(nextMonth);
    setValues({ ...emptyPayroll, ...active?.values });
    setReferenceDrafts(payrollReferenceDrafts(active?.references));
    setReferenceMode({});
    setNote(active?.note || '');
    setBaseRevision(saved?.revision || 0);
    setChangeReason('');
    setHistory([]);
    setStatus('');
    setDirty(false);
    setRubricCompletion('filled');
    setRubricGroup('all');
    setRubricQuery('');
    setFocusedRubric('');
  }

  useEffect(() => {
    if (!selected) return undefined;
    return onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company,
      'payrollCycles', `${person}_${month}`, 'history'), snapshot =>
      setHistory(snapshot.docs.map(item => item.data()).sort((a, b) => b.revision - a.revision)),
    () => setStatus('Não foi possível consultar o histórico da apuração.'));
  }, [db, company, month, person, selected]);

  const catalog = usePayrollCustomRubrics({ db, company, uid, enabled: Boolean(company && uid) });
  const customFields = catalog.fields;
  const allFields = [...payrollFields, ...customFields];
  const [comparisonScope, setComparisonScope] = useState(null);
  const scopeId = JSON.stringify([company, month]);
  const excluded = comparisonScope?.id === scopeId ? comparisonScope.keys :
    new Set(payrollFields.filter(([, , type]) => ['outside', 'payment'].includes(type)).map(([id]) => id));
  const canCompare = allFields.some(([key]) => !excluded.has(key));
  const activeCustomFields = customFields.filter(([key]) => !catalog.archivedKeys.has(key));
  const formFields = allFields.filter(([key]) => !catalog.archivedKeys.has(key) ||
    hasPayrollFieldEntry(key, activeSelected?.values, activeSelected?.references));
  const totals = payrollTotals(values);
  const outside = payrollOutsideTotals(values, totals);
  const balances = payrollBalances(values, totals, outside);
  const { references, invalid: invalidReferenceKeys } = buildPayrollReferences(referenceDrafts);
  const invalidReferences = invalidReferenceKeys.map(key => allFields.find(([field]) => field === key)?.[1] ?? key);
  const archivedDraftChanged = key =>
    (values[key] ?? '') !== (activeSelected?.values?.[key] ?? '') ||
    (references[key] ?? '') !== (activeSelected?.references?.[key] ?? '');
  const archivedDraftsNeedReview = [...catalog.archivedKeys].some(archivedDraftChanged);
  const setRubricArchived = (key, archived, remove) => {
    if (archived && archivedDraftChanged(key)) throw new Error('custom-rubric-unsaved-payroll');
    return catalog.setArchived(key, archived, remove);
  };
  const changedRubrics = activeSelected ? [...payrollRevisionChanges(activeSelected.values, values, customFields), ...payrollReferenceChanges(activeSelected.references, references, customFields)] : [];
  const historyByRevision = new Map(history.map(item => [item.revision, item]));
  const group = rubricGroup;
  const invalidFields = allFields.filter(([key]) => !validField(key, values[key] ?? '')).map(([, label]) => label);
  const individualChanges = salaryChanges.filter(item => item.person === person)
    .sort((a, b) => b.effective.localeCompare(a.effective));
  const salary = individualChanges.find(item => item.effective <= `${month}-01`);
  const hasMidMonthRaise = individualChanges.some(item => item.effective.startsWith(`${month}-`) && item.effective > `${month}-01`);
  const [simulation, setSimulation] = useState({});
  const salaryScope = JSON.stringify([company, person, month]);
  const scenario = simulation.scope === salaryScope ? simulation : { scope: salaryScope, divisor: '30', contract: '' };
  const registered = !hasMidMonthRaise && Number(salary?.amount) > 0 ? salary : null;
  const contract = registered?.amount ?? scenario.contract;
  const allowNavigate = () => !dirty || window.confirm('Há alterações não salvas na apuração. Sair desta tela sem salvar?');
  function applyEmployeeParameters(suggested, automatic = false) {
    const entries = emptyPayrollPresetEntries(suggested, values, referenceDrafts);
    const count = Object.keys(entries.values).length + Object.keys(entries.referenceDrafts).length;
    if (count) {
      selectionRef.current = { person, month, dirty: true };
      setValues(current => ({ ...current, ...entries.values }));
      setReferenceDrafts(current => ({ ...current, ...entries.referenceDrafts }));
      setDirty(true);
    }
    if (automatic && !count) return;
    if (view !== 'edit') {
      setRubricCompletion('filled');
    setRubricGroup('all');
    setRubricQuery('');
      setView('edit');
    }
    setStatus(count ? `${count} campos vazios preenchidos${automatic ? ' automaticamente com padrões vigentes' : ''}. Revise e salve a apuração.`
      : 'Nenhum campo vazio para preencher. Os lançamentos existentes foram mantidos.');
  }
  const recordsReady = recordsCompany === company;
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const former = useEmployeeHistory({ db, company, uid });
  const activeIds = new Set(employees.map(item => item.id));
  const historical = former.rows.filter(item => !activeIds.has(item.id) && records[`${item.id}_${month}`]);
  const identifiers = useEmployeeIdentifiers(db, company);
  const codedEmployees = employees.map(item => ({...item, accountingCode: identifiers.records[item.id]?.externalCode ?? ''}));
  const payrollPeople = [...codedEmployees, ...historical.map(item => ({...item, accountingCode: identifiers.records[item.id]?.externalCode ?? ''}))];
  const employee = payrollPeople.find(item => item.id === person);
  const employeeIndex = payrollPeople.findIndex(item => item.id === person);
  const formerSelected = Boolean(employee?.former);
  const canEdit = recordsReady && validMonth && Boolean(employee) && !formerSelected;
  const { aliases, save: saveRubricLabel, ready: rubricLabelsReady, error: rubricLabelsError } = usePayrollRubricLabels({ db, company, uid, enabled: view === 'edit' && canEdit });
  const filterActive = Boolean(rubricQuery.trim()) || rubricCompletion !== 'all' || rubricGroup !== 'all';
  const matchingFields = findPayrollFields({ fields: formFields, query: rubricQuery, completion: rubricCompletion, fieldGroup: rubricGroup, values, references: referenceDrafts, aliases });
  const visibleFields = sortPayrollFieldsByEntry(formFields.filter(([key]) => key === focusedRubric || matchingFields.some(([match]) => match === key)),
    values, referenceDrafts, aliases);
  const duplicateNames = duplicatePayrollDisplayNames(formFields, aliases);
  function applyAutomatic(suggested) {
    if (autoApplied.current === salaryScope || dirty || selected || recordsConfirmed !== company) return;
    autoApplied.current = salaryScope;
    applyEmployeeParameters(suggested, true);
  }
  function managePreset(key, reference) {
    if (key) {
      const [year, number] = month.split('-').map(Number);
      const effective = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 10);
      setPresetDraft({ field: key, unit: reference?.unit ?? 'brl', value: reference?.value ?? values[key] ?? '', effective, enabled: true });
    } else setPresetDraft(null);
    setView('parameters');
  }
  const teamView = view === 'team-import' || view === 'batch';
  const importing = view === 'spreadsheet' || view === 'pdf';

  const selectionScope = `${company}:${month}`;
  const checkedRevisions = bulkSelection.scope === selectionScope ? bulkSelection.revisions : {};
  const savedRows = recordsReady ? employees.flatMap(employee => {
    const record = records[`${employee.id}_${month}`];
    return record && !record.removed ? [{ person: employee.id, revision: record.revision }] : [];
  }) : [];
  const eligibleRemovalCount = savedRows.length;
  const savedCount = eligibleRemovalCount + historical.filter(item => !records[`${item.id}_${month}`].removed).length;
  const checkedRows = savedRows.filter(row => checkedRevisions[row.person] === row.revision);
  const allRowsChecked = eligibleRemovalCount > 0 && checkedRows.length === eligibleRemovalCount;

  function toggleRow(employeeId, revision) {
    const next = { ...checkedRevisions };
    if (next[employeeId] === revision) delete next[employeeId];
    else next[employeeId] = revision;
    setBulkSelection({ scope: selectionScope, revisions: next });
  }

  function toggleAllRows() {
    setBulkSelection({ scope: selectionScope, revisions: allRowsChecked ? {} :
      Object.fromEntries(savedRows.map(row => [row.person, row.revision])) });
  }

  async function removeCheckedRows() {
    if (!recordsReady || !validMonth || busy || exporting || !checkedRows.length) return;
    const period = month.split('-').reverse().join('/');
    const discard = dirty && checkedRows.some(row => row.person === person)
      ? ' As alterações não salvas na apuração selecionada serão descartadas se ela for excluída.' : '';
    if (!window.confirm(`Excluir ${checkedRows.length} apuração(ões) de ${period}? Elas sairão dos totais e dos novos arquivos Excel. O histórico será mantido. Você poderá lançar ou importar uma nova apuração.${discard}`)) return;
    setBusy(true);
    setStatus('Excluindo as apurações selecionadas…');
    try {
      const { succeeded, failed } = await removeSelectedPayroll({ db, company, uid, month, selection: checkedRows });
      const removedCurrent = succeeded.find(row => row.person === person);
      if (removedCurrent) {
        setValues({ ...emptyPayroll });
        setReferenceDrafts({});
        setReferenceMode({});
        setNote('');
        setBaseRevision(removedCurrent.revision);
        setChangeReason('');
        setDirty(false);
      }
      setBulkSelection({ scope: selectionScope, revisions: {} });
      const result = `${succeeded.length} de ${checkedRows.length} apurações excluídas. O histórico foi mantido.`;
      const names = failed.slice(0, 4).map(row => employees.find(item => item.id === row.person)?.name ?? 'Colaborador');
      setStatus(failed.length ? `${result} Não excluídas: ${names.join(', ')}${failed.length > names.length ? ` e mais ${failed.length - names.length}` : ''}. Confira as revisões salvas e selecione novamente.` : result);
    } catch {
      setStatus('Não foi possível concluir a exclusão. Confira as situações na lista e tente novamente.');
    } finally { setBusy(false); }
  }

  async function exportExcel(accountingOnly = false, accountingFields) {
    if (!recordsReady || !former.ready || former.error || !catalog.ready || !savedCount || exporting || busy || !identifiers.ready) return;
    const missingCodes = payrollPeople.filter(item => records[`${item.id}_${month}`] && !records[`${item.id}_${month}`].removed && !item.accountingCode);
    if (accountingOnly && missingCodes.length && !window.confirm(`${missingCodes.length} colaborador(es) sem código externo. O Excel terá esses códigos em branco. Exportar mesmo assim?`)) return;
    setExporting(true);
    try {
      const filename = accountingOnly ? 'comunica-folha-contabilidade' : 'comunica-apuracao-folha';
      await saveReportWorkbook(payrollWorkbook(month, payrollPeople, records, { companyName, accountingOnly, accountingFields, customFields, includeExternalCodes: true }), `${filename}-${month}.xlsx`);
      setStatus(`Excel gerado com ${savedCount} apurações salvas de ${month.split('-').reverse().join('/')}.`);
    } catch { setStatus('Não foi possível gerar o Excel. Tente novamente.'); }
    finally { setExporting(false); }
  }
  async function save(event) {
    event.preventDefault();
    if (archivedDraftsNeedReview) {
      setStatus('Uma rubrica alterada foi arquivada. Reative a rubrica ou carregue a revisão salva antes de continuar.');
      return;
    }
    if (!canEdit || !catalog.ready || !validPayroll(values) || invalidReferences.length > 0 || totals.net < 0 || busy) {
      setStatus(invalidReferences.length ? `Corrija as referências de: ${invalidReferences.join(', ')}.` : invalidFields.length ? `Corrija os valores de: ${invalidFields.join(', ')}.` : 'Confira o período e os valores. O líquido não pode ser negativo.'); return;
    }
    if (removed && !Object.values(values).some(value => value !== '' && value != null) && !Object.keys(references).length) {
      setStatus('Preencha ao menos uma rubrica ou referência para iniciar a nova apuração.');
      return;
    }
    const confirmation = removed ? 'Criar nova apuração' : 'Salvar apuração';
    if (!window.confirm(`${confirmation} de ${employee.name} para ${month.split('-').reverse().join('/')}?${removed ? ' Os valores excluídos não serão restaurados.' : ''}`)) return;
    setBusy(true);
    try {
      await savePayrollRevision({ db, company, uid, person, month, baseRevision, values, references, note, changeReason, recreate: removed });
      setBaseRevision(baseRevision + 1);
      setChangeReason('');
      setDirty(false);
      setStatus('Apuração salva com histórico.');
    } catch (error) {
      setStatus(['payroll-revision-conflict', 'payroll-state-conflict'].includes(error.message)
        ? 'Outra pessoa atualizou a apuração. Use “Carregar revisão salva” e confira seus ajustes antes de salvar novamente.'
        : 'Falha ao salvar. Confira a conexão e a permissão de RH confidencial.');
    }
    finally { setBusy(false); }
  }

  async function changeRemoval(nextRemoved) {
    if (!canEdit || !selected || busy || removed === nextRemoved) return;
    const period = month.split('-').reverse().join('/');
    const action = nextRemoved ? 'Excluir' : 'Restaurar';
    const effect = nextRemoved ? 'A apuração sairá dos totais e de novos arquivos Excel. O histórico ficará disponível.'
      : 'A apuração voltará aos totais e aos novos arquivos Excel.';
    const discard = dirty ? ' Alterações não salvas serão descartadas.' : '';
    if (!window.confirm(`${action} a apuração de ${employee.name} de ${period}? ${effect}${discard}`)) return;
    setBusy(true);
    try {
      const revision = await setPayrollRemoved({ db, company, uid, person, month, baseRevision, removed: nextRemoved });
      setValues({ ...emptyPayroll, ...(nextRemoved ? {} : selected.values) });
      setReferenceDrafts(nextRemoved ? {} : payrollReferenceDrafts(selected.references));
      setReferenceMode({});
      setNote(nextRemoved ? '' : selected.note || '');
      setBaseRevision(revision);
      setChangeReason('');
      setDirty(false);
      setStatus(nextRemoved ? 'Apuração excluída dos totais. O histórico foi mantido.' : 'Apuração restaurada.');
    } catch (error) {
      setStatus(['payroll-revision-conflict', 'payroll-state-conflict'].includes(error.message)
        ? 'A apuração foi atualizada por outra pessoa. Reabra a revisão salva e confira antes de tentar novamente.'
        : 'Não foi possível alterar a apuração. Confira a conexão e sua permissão.');
    } finally { setBusy(false); }
  }

  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-xl font-bold">Apuração mensal da folha</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{savedCount} de {payrollPeople.length} apurações salvas na competência</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => exportExcel()} disabled={!validMonth || !former.ready || former.error || !catalog.ready || !identifiers.ready || !savedCount || exporting || busy} className={secondaryButton}>
          {exporting ? 'Gerando Excel…' : 'Exportar apurações'}
        </button>
        <PayrollAccountingExport customFields={customFields} disabled={!validMonth || !former.ready || former.error || !catalog.ready || !identifiers.ready || !savedCount || exporting || busy} onExport={fields => exportExcel(true, fields)} />
      </div>
    </header>
    {validMonth && recordsReady && former.ready && !former.error && <AccountingDesk key={company+month} db={db} company={company} uid={uid} month={month} savedCount={savedCount} records={records}/>}
    <div className="grid gap-3 sm:grid-cols-[minmax(10rem,1fr)_2fr]">
      <label className="text-sm font-semibold">Competência
        <input type="month" value={month} onChange={e => choose(person, e.target.value)} disabled={busy} className={`${fieldClass} mt-1`} />
      </label>
      {!teamView && <div className="text-sm"><p className="mb-1 font-semibold">Colaborador</p>
        <PurchaseSelect label="Colaborador da folha" searchPlaceholder="Buscar por nome ou código externo" value={person} onChange={id => choose(id, month)}
          disabled={busy} placeholder="Selecione um colaborador" options={payrollPeople.map(p => [p.id, p.name + (p.accountingCode ? ' · ' + p.accountingCode : '') + (p.former ? ' (Desligado)' : '')])} />
      </div>}
    </div>
    <nav aria-label="Ações da folha" className="grid grid-cols-2 gap-2 lg:grid-cols-6">
      {views.map(([key, label]) => <button key={key} type="button" aria-pressed={view === key}
        onClick={() => { setPresetDraft(null); if (key === 'edit') { setRubricCompletion('filled'); setRubricGroup('all'); setRubricQuery(''); } setView(key); }} disabled={busy}
        className={view === key
          ? 'rounded-lg border border-blue-800 bg-blue-800 px-3 py-2 text-sm font-semibold text-white'
          : secondaryButton}>{label}</button>)}
    </nav>
    {identifiers.error && <p role="alert">Não foi possível consultar os códigos externos. A exportação e a importação estão indisponíveis até a consulta ser confirmada.</p>}
    {employee && !teamView && <p className="text-sm">Código externo: <strong>{employee.accountingCode || 'Não informado'}</strong></p>}
    {canEdit && !teamView && ['edit','parameters'].includes(view) && <EmployeeIdentifierEditor key={company + ':' + person} db={db} company={company} employee={person} />}
    {former.error && <p role="alert" className="text-sm">Não foi possível consultar os desligados. A exportação foi bloqueada para evitar uma folha incompleta.</p>}
    {formerSelected && !teamView && <p className="text-sm">Colaborador desligado. Consulta e exportação do histórico estão disponíveis; novos lançamentos não são permitidos.</p>}
    {!formerSelected && !teamView && !canEdit && <p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
      {validMonth ? (employee ? 'Aguardando as apurações da competência.' : 'Selecione um colaborador para continuar.') : 'Informe uma competência válida.'}
    </p>}
    {teamView && (!recordsReady || !validMonth) && <p className="text-sm">Informe a competência e aguarde o carregamento das apurações.</p>}
    {recordsReady && validMonth && ['pdf','batch'].includes(view) &&
      <PayrollComparisonPicker fields={allFields} excluded={excluded}
        change={keys => setComparisonScope(keys ? { id: scopeId, keys } : null)} />}
    {recordsReady && validMonth && identifiers.ready && <div hidden={view !== 'batch' || !canCompare}>
      <PayrollBatchReview key={company + month} {...{ db, company, companyName, uid, month, records, customFields, excluded }} employees={payrollPeople} />
    </div>}
    {view === 'team-import' && recordsReady && validMonth && identifiers.ready && !catalog.ready && <p role="status">Aguardando o cadastro de rubricas antes de importar.</p>}
    {view === 'team-import' && recordsReady && validMonth && identifiers.ready &&
      <PayrollBatchReview key={company + month} {...{ db, company, companyName, uid, month, records }} employees={codedEmployees}
        catalogReady={catalog.ready} createRubric={catalog.ready ? catalog.create : null} customFields={activeCustomFields} historicalCustomFields={customFields} importing onSaving={setBusy} />}
    {view === 'parameters' && canEdit && <PayrollEmployeeParameters key={`${company}:${person}:${month}`}
      {...{ db, company, uid, employee, month, today, salary, hasMidMonthRaise }}
      salaryPlan={getSalaryPlan?.(employee)} initialPreset={presetDraft} onApply={applyEmployeeParameters}
      overtimeContext={catalog.ready && !busy ? { values, referenceDrafts, archived: new Set([...catalog.archivedKeys, ...catalog.deletedKeys]) } : null}
      onOvertime={draft => {
        setReferenceMode(current => ({ ...current, ...Object.fromEntries(Object.keys(draft.referenceDrafts).map(key => [key, !draft.values[key]])) }));
        applyEmployeeParameters(draft);
      }}
      onPoint={onOpenPoint ? date => { if (allowNavigate()) onOpenPoint(employee.id, date.slice(0, 7)); } : undefined}
      onSalaryMatrix={onOpenMatrix ? () => { if (allowNavigate()) onOpenMatrix(employee); } : undefined}
      onSalaryAdjustments={onOpenAdjustments ? () => { if (allowNavigate()) onOpenAdjustments(employee.id); } : undefined} />}
    {canEdit && importing && identifiers.ready && (view !== 'pdf' || canCompare) && <div>
      <PayrollSpreadsheetImport key={`${company}_${person}_${month}_${view === 'pdf' ? 'pdf' : 'spreadsheet'}`}
        company={company} month={month} employee={employee} employees={codedEmployees} format={view === 'pdf' ? 'pdf' : 'spreadsheet'}
        savedValues={activeSelected?.values} customFields={activeCustomFields} excluded={view === 'pdf' ? excluded : undefined}
        onApply={(imported, importedReferences) => {
          setValues(current => ({ ...current, ...imported }));
          setReferenceDrafts(current => ({ ...current, ...importedReferences }));
          setDirty(true);
          setRubricCompletion('filled');
    setRubricGroup('all');
    setRubricQuery('');
          setView('edit');
          setStatus(`${Object.keys(imported).length} rubricas carregadas. Revise os valores e grave a apuração.`);
        }} />
    </div>}
    <p role="status" aria-live="polite" className={status ? 'rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800' : 'sr-only'}>{status}</p>
    {canEdit && removed && !teamView && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 p-3 text-sm">
      <p>Não há apuração ativa. Você pode lançar ou importar uma nova sem trazer os valores excluídos.</p>
      <button type="button" className={secondaryButton} disabled={busy} onClick={() => changeRemoval(false)}>Restaurar versão excluída</button>
    </div>}
    {view === 'edit' && recordsReady && validMonth && <PayrollCustomRubricEditor {...catalog} setArchived={setRubricArchived} ready={catalog.ready && !busy} edit={(key, input) => {
      if (archivedDraftChanged(key)) throw new Error('custom-rubric-unsaved-payroll');
      return catalog.edit(key, input);
    }} />}
    {view === 'edit' && canEdit && <form onSubmit={save} className="space-y-4">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300 bg-blue-50 p-3 shadow-sm dark:border-blue-800 dark:bg-slate-900" aria-label="Colaborador em preenchimento">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">Lançando rubricas · {month.split('-').reverse().join('/')}</p>
          <h4 className="break-words font-bold text-lg">{employee.name}</h4>
          <p className="text-xs">Código externo: {employee.accountingCode || "Não informado"}</p>
          <p className="text-xs">{activeSelected ? `Apuração salva · revisão ${activeSelected.revision}` : 'Novo lançamento'}
            {dirty && <span className="ml-2 font-semibold text-amber-700 dark:text-amber-300">Alterações não salvas</span>}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" className={secondaryButton} aria-label="Colaborador anterior" disabled={busy || employeeIndex <= 0}
            onClick={() => choose(payrollPeople[employeeIndex - 1].id, month)}>← Anterior</button>
          <button type="button" className={secondaryButton} aria-label="Próximo colaborador" disabled={busy || employeeIndex >= payrollPeople.length - 1}
            onClick={() => choose(payrollPeople[employeeIndex + 1].id, month)}>Próximo →</button>
        </div>
      </header>
      <PayrollRubricSearch query={rubricQuery} onQuery={query => { setFocusedRubric(''); setRubricQuery(query); if (query.trim() && rubricCompletion === 'filled') setRubricCompletion('all'); }} completion={rubricCompletion} onCompletion={setRubricCompletion} group={rubricGroup} onGroup={setRubricGroup}
        active={filterActive} count={matchingFields.length} renaming={renamingRubrics} renameError={rubricLabelsError} onRenaming={() => { if (!renamingRubrics) setRubricCompletion('all'); setRenamingRubrics(current => !current); }} />
      <PayrollPresetShortcut key={salaryScope} {...{ db, company, person, month, values, referenceDrafts, busy }}
        onApply={applyEmployeeParameters} onManage={() => managePreset()}
         autoEligible={!selected && !dirty && recordsConfirmed === company} onAutoApply={applyAutomatic} />
       {recordsConfirmed === company && catalog.ready && <PayrollPriorCycle key={'prior:' + salaryScope} {...{ records, person, month, values, referenceDrafts, busy }}
         fields={sortPayrollFields(allFields.filter(([key]) => !catalog.archivedKeys.has(key)), aliases).map(([key, label, kind]) => [key, payrollFieldLabel(key, label, aliases), kind])}
         onApply={applyEmployeeParameters} />}
      <fieldset className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><legend className="px-2 font-semibold">Rubricas · {visibleFields.length}</legend>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Só os valores em reais entram nos totais. Use Referência para registrar a quantidade ou o percentual do contracheque, sem alterar o valor da rubrica.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} aria-pressed={rubricCompletion === 'filled'} onClick={() => { setRubricCompletion('filled'); setRubricGroup('all'); setRubricQuery(''); }}>Somente preenchidas</button>
          <button type="button" className={secondaryButton} aria-pressed={rubricCompletion === 'all'} onClick={() => setRubricCompletion('all')}>Mostrar todas / adicionar rubrica</button>
        </div>
        {!visibleFields.length && <p className="text-sm">Nenhuma rubrica encontrada. Use Mostrar todas para incluir um lançamento ou ajuste a busca.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleFields.map(([key, label, type]) => {
            const displayLabel = payrollFieldLabel(key, label, aliases);
            const duplicateDetail = duplicateNames.has(key) ? <p className="text-xs text-amber-800 dark:text-amber-300">
              Mesmo nome em outra rubrica · {key.startsWith('custom_') ? 'Personalizada' : 'Padrão'} · {label} · {payrollFieldGroupLabel(type)}
            </p> : null;
            if (catalog.archivedKeys.has(key)) {
              const historicalValue = activeSelected?.values?.[key];
              const historicalReference = activeSelected?.references?.[key];
              return <div key={key} className="space-y-1 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700">
                <p className="font-semibold">{payrollDisplayLabel(key, displayLabel, type)}</p>
                {duplicateDetail}
                <p>{catalog.deletedKeys.has(key) ? 'Excluída' : 'Arquivada'} · somente leitura nesta apuração</p>
                {historicalValue && <p>Valor salvo: {money.format(historicalValue)}</p>}
                {historicalReference && <p>Referência salva: {formatPayrollReference(historicalReference)}</p>}
              </div>;
            }
            const supportsReference = ['earning', 'deduction', 'employer'].includes(type);
            const editingReference = supportsReference && (referenceMode[key] ?? (!hasPayrollFieldEntry(key, values, {}) && Boolean(referenceDrafts[key]?.value || catalog.units[key])));
            const reference = referenceDrafts[key] || { unit: catalog.units[key] || 'days', value: '' };
            const nature = payrollNature(key, type);
            const onReference = patch => {
              setReferenceDrafts(current => ({ ...current, [key]: { ...reference, ...patch } }));
              setDirty(true);
              setStatus('');
            };
            if (key === 'base') return <div key={key} onFocusCapture={() => setFocusedRubric(key)} onBlurCapture={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRubric(current => current === key ? '' : current);
            }}><PayrollSalary label={displayLabel} contract={contract} registered={registered}
              changed={hasMidMonthRaise} divisor={scenario.divisor} simulate={patch => setSimulation({ ...scenario, ...patch })}
              reference={reference} updateReference={onReference} amount={values.base ?? ''} invalid={!validField(key, values.base ?? '')}
              updateAmount={amount => {
                setValues(current => ({ ...current, base: normalizeAmount(amount) }));
                setDirty(true);
                setStatus('');
              }}>
              {duplicateDetail}
              {renamingRubrics && <PayrollRubricLabelEditor field={key} original={label} alias={aliases[key]}
                save={saveRubricLabel} ready={rubricLabelsReady && !busy} />}
            </PayrollSalary></div>;
            return <div key={key} className="space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-700"
              onFocusCapture={() => setFocusedRubric(key)} onBlurCapture={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRubric(current => current === key ? '' : current);
              }}>
              {duplicateDetail}
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <label htmlFor={`rubric-${key}`} className="text-sm font-medium">{editingReference
                  ? `${displayLabel} · Referência${nature ? ` (${nature})` : ''}` : payrollDisplayLabel(key, displayLabel, type)}</label>
                {supportsReference && <button type="button" className="text-sm text-blue-800 underline dark:text-blue-300"
                  aria-label={`${editingReference ? 'Editar valor em reais de' : 'Editar referência de'} ${label}`}
                  onClick={() => setReferenceMode(current => ({ ...current, [key]: !editingReference }))}>
                  {editingReference ? 'Valor em R$' : 'Referência'}
                </button>}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{payrollFieldGroupLabel(type)}</p>
              {displayLabel !== label && <p className="text-xs text-slate-600 dark:text-slate-300">Nome padrão: {label}</p>}
              {editingReference ? <>
                <div className="grid grid-cols-2 gap-2">
                  <input id={`rubric-${key}`} type="text" inputMode="decimal" autoComplete="off" placeholder="Ex.: 2"
                    value={reference.value} aria-invalid={invalidReferences.includes(label)}
                    onChange={e => onReference({ value: e.target.value })} className={fieldClass} />
                  <select aria-label={`Unidade de referência de ${label}`} className={fieldClass} value={reference.unit}
                    onChange={e => onReference({ unit: e.target.value })}>
                    {Object.entries(payrollReferenceUnits).map(([unit, unitLabel]) => <option key={unit} value={unit}>{unitLabel}</option>)}
                  </select>
                </div>
                <PayrollSuggestion key={JSON.stringify([company, person, month, key, reference.unit])}
                  reference={reference} base={values.base} current={values[key]} valid={amount => validField(key, amount)}
                  apply={amount => {
                    setValues(current => ({ ...current, [key]: amount }));
                    setDirty(true);
                    setStatus('');
                  }} />
                {values[key] && validField(key, values[key]) && <p className="text-xs">Valor que entra nos totais: {money.format(values[key])}</p>}
              </> : <>
                <input id={`rubric-${key}`} type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" value={values[key] ?? ''}
                  aria-invalid={!validField(key, values[key] ?? '')} onChange={e => {
                    setValues(current => ({ ...current, [key]: normalizeAmount(e.target.value) }));
                    setDirty(true);
                    setStatus('');
                  }} className={`${fieldClass} tabular-nums`} />
                {references[key] && <p className="text-xs">Referência: {formatPayrollReference(references[key])}</p>}
              </>}
              {payrollRecurringFields.includes(key) && (!editingReference || reference.unit !== 'money') && <button type="button" disabled={busy}
                className="text-xs font-semibold text-blue-800 underline dark:text-blue-300"
                onClick={() => managePreset(key, editingReference ? reference : null)}>Definir como recorrente</button>}
              {renamingRubrics && !key.startsWith('custom_') && <PayrollRubricLabelEditor key={`${company}:${uid}:${key}`} field={key}
                original={label} alias={aliases[key]} save={saveRubricLabel} ready={rubricLabelsReady && !busy} />}
            </div>;
          })}
        </div>
      </fieldset>
      {((group === 'outside') || outside.complement !== 0 || outside.advance !== 0 || outside.deduction !== 0) && <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
        <p>Informe o complemento efetivo e os adiantamentos ou descontos feitos sobre ele. O salário-base fora serve de referência.</p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[
          ['Custo estimado com complemento interno', outside.costWithComplement],
        ].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className="font-bold tabular-nums">{money.format(amount)}</dd></div>)}</dl>
      </div>}
      {(group === 'payment' || visibleFields.some(([, , kind]) => kind === 'payment')) && <PayrollPaymentBreakdown values={values} />}
      <PayrollTaxEstimate key={`${company}_${month}_${person}`} month={month} values={values} gross={totals.gross}
        manualBases={Object.entries(values).some(([key, amount]) => customPayrollGroup(key) === 'earning' && Number(amount) > 0)}
        onApply={estimated => {
          setValues(current => ({ ...current, ...estimated }));
          setDirty(true);
          setStatus('Estimativa preenchida. Confira as rubricas e salve a apuração.');
        }} />
      {group === 'employer' && <p className="text-xs text-slate-600 dark:text-slate-300">Informe os tributos conforme a folha oficial. Esta apuração não substitui o processamento contábil.</p>}
      <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <summary className="cursor-pointer font-semibold">Observações e justificativa</summary>
        <label className="mt-3 block">Observações<textarea maxLength={1500} value={note} onChange={e => { setNote(e.target.value); setDirty(true); }} placeholder="Informações adicionais, se aplicável" className={`${fieldClass} min-h-20`} /></label>
        {changedRubrics.length > 0 && <label className="block font-medium">Justificativa das alterações (opcional)
          <span className="block text-sm font-normal">{changedRubrics.map(item => item.label).join(', ')}</span>
          <textarea maxLength={1500} value={changeReason} onChange={event => setChangeReason(event.target.value)}
            placeholder="Explique o motivo das alterações nas rubricas listadas." className={`${fieldClass} min-h-20`} />
        </label>}
      </details>
      {selected && (selected.revision !== baseRevision || archivedDraftsNeedReview) && <button type="button" onClick={() => choose(person, month)} className="rounded-lg border px-3 py-2 text-sm font-semibold">Carregar revisão salva</button>}
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-blue-50 p-4 dark:bg-slate-800 sm:grid-cols-3">{[
        ...Object.entries(payrollBalanceLabels).map(([key, label]) => [label, balances[key]]),
        ['Bruto da folha', totals.gross], ['Descontos da folha', totals.deductions],
        ['Tributos informados', totals.taxes], ['Encargos e provisões', totals.employer], ['Custo total estimado', totals.totalCost],
      ].map(([label, amount]) => <div key={label}><dt className="text-xs">{label}</dt><dd className="font-bold tabular-nums">{money.format(amount)}</dd></div>)}</dl>
      {archivedDraftsNeedReview && <p className="text-sm text-red-700 dark:text-red-300">Uma rubrica alterada foi arquivada. Reative-a ou recarregue a revisão salva antes de gravar.</p>}
      {invalidReferences.length > 0 && <p className="text-sm text-red-700 dark:text-red-300">Corrija as referências de: {invalidReferences.join(', ')}.</p>}
      {invalidFields.length > 0 && <p className="text-sm text-red-700 dark:text-red-300">Corrija os valores de: {invalidFields.join(', ')}.</p>}
      {totals.net < 0 && <p className="text-sm text-red-700 dark:text-red-300">Os descontos excedem o bruto.</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || !catalog.ready || archivedDraftsNeedReview || !validPayroll(values) || invalidReferences.length > 0 || totals.net < 0} className="w-full rounded-xl bg-blue-800 px-4 py-3 font-semibold text-white disabled:opacity-50 sm:w-auto">{busy ? 'Salvando…' : removed ? 'Gravar nova apuração' : 'Salvar apuração'}</button>
        {activeSelected && <button type="button" disabled={busy || exporting}
          className="rounded-xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-50 dark:text-red-300"
          onClick={() => changeRemoval(true)}>Excluir apuração salva</button>}
      </div>
    </form>}
    {view === 'edit' && (canEdit || formerSelected) && selected && <details><summary className="cursor-pointer font-semibold">Histórico · {history.length} revisões</summary>
        <ol className="mt-2 space-y-2">{history.map(item => {
          const previous = historyByRevision.get(item.revision - 1);
          const changes = previous ? payrollRevisionChanges(previous.values, item.values, customFields) : [];
          const referenceChanges = payrollReferenceChanges(previous?.references, item.references, customFields);
          const displayCents = amount => amount == null ? 'Sem valor' : money.format(amount / 100);
          return <li key={item.revision} className="rounded-lg border p-2">
            <p>Revisão {item.revision} · {item.updatedAt?.toDate().toLocaleString('pt-BR') || 'Aguardando registro'} · {employees.find(employee => employee.id === item.updatedBy)?.name || item.updatedBy}</p>
            {item.removed ? <p className="font-semibold">Apuração excluída</p>
              : previous?.removed && item.replacesRemovedRevision === previous.revision ? <p className="font-semibold">Nova apuração, sem restaurar a anterior</p>
                : previous?.removed ? <p className="font-semibold">Apuração restaurada</p> : null}
            {changes.length > 0 && <ul className="list-disc pl-5">{changes.map(({ key, label, before, after }) =>
              <li key={key}>{label} · {displayCents(before)} → {displayCents(after)}</li>)}</ul>}
            {referenceChanges.length > 0 && <ul className="list-disc pl-5">{referenceChanges.map(({ key, label, before, after }) =>
              <li key={key}>{label} · {formatPayrollReference(before)} → {formatPayrollReference(after)}</li>)}</ul>}
            {item.changeReason && <p><strong>Justificativa</strong> · {item.changeReason}</p>}
            {item.note && <p>{item.note}</p>}
          </li>;
        })}</ol>
      </details>}
    {view === 'edit' && recordsReady && validMonth && <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <summary className="cursor-pointer font-semibold">Apurações da equipe · {savedCount} de {payrollPeople.length} salvas</summary>
{recordsConfirmed === company && <Precheck people={payrollPeople} records={records} month={month} choose={choose} />}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={secondaryButton} disabled={busy || exporting || !eligibleRemovalCount} onClick={toggleAllRows}>
            {allRowsChecked ? 'Limpar seleção' : 'Selecionar todas as apurações salvas'}
          </button>
          <button type="button" className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50 dark:text-red-300"
            disabled={busy || exporting || !checkedRows.length} onClick={removeCheckedRows}>Excluir selecionadas ({checkedRows.length})</button>
          <p className="text-xs">A seleção vale apenas para esta competência.</p>
        </div>
        <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-100 dark:bg-slate-800"><tr>
            <th scope="col" className="p-3">Selecionar</th><th scope="col" className="p-3">Colaborador</th><th scope="col" className="p-3">Bruto</th><th scope="col" className="p-3">Descontos</th>{Object.entries(payrollBalanceLabels).map(([key, label]) => <th key={key} scope="col" className="p-3">{label}</th>)}<th scope="col" className="p-3">Situação</th>
          </tr></thead><tbody>{payrollPeople.map(employee => {
            const record = records[`${employee.id}_${month}`];
            const sum = record && !record.removed && payrollTotals(record.values);
            const rowBalances = sum ? payrollBalances(record.values, sum) : null;
            return <tr key={employee.id} className={`border-t border-slate-200 dark:border-slate-700 ${person === employee.id ? 'bg-blue-50 dark:bg-slate-800' : ''}`}>
              <td className="p-3">{!employee.former && record && !record.removed && <input type="checkbox" aria-label={`Selecionar apuração de ${employee.name}`}
                checked={checkedRevisions[employee.id] === record.revision} disabled={busy || exporting}
                onChange={() => toggleRow(employee.id, record.revision)} />}</td>
              <th scope="row" className="p-3 font-medium"><button type="button" className="text-left text-blue-700 underline dark:text-blue-300" onClick={() => choose(employee.id, month)}>{employee.name}{employee.former ? ' (Desligado)' : ''}</button></th>
              <td className="p-3 tabular-nums">{sum ? money.format(sum.gross) : '—'}</td><td className="p-3 tabular-nums">{sum ? money.format(sum.deductions) : '—'}</td>{Object.keys(payrollBalanceLabels).map(key => <td key={key} className="p-3 tabular-nums">{rowBalances ? money.format(rowBalances[key]) : '—'}</td>)}
              <td className="p-3">{record?.removed ? 'Excluída' : record ? `Salvo · rev. ${record.revision}` : 'Pendente'}</td>
            </tr>;
          })}</tbody></table>
        </div>
      </details>}
  </section>;
}


