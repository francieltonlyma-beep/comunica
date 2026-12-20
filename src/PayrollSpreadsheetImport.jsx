import { useState } from 'react';
import { payrollDisplayLabel, payrollFields, validPayroll, emptyPayroll } from './payrollModel.js';
import { comparisonValues, excludedTotals, comparePayroll, comparePayrollTotals, payrollLabelKey, payrollTotalFields } from './payrollImport.js';
import { suggestSpreadsheetRubrics } from './payrollBatch.js';
import { payrollImportTemplate } from './payrollExcel.js';
import { saveReportWorkbook } from './reportWorkbook.js';
import { importedPayrollReferenceDrafts, payrollReferenceUnits, readPayrollReference } from './payrollReferences.js';
import { payrollPdfTextWarning, pdfFieldMatches, suggestPdfPayrollLines } from './payrollPdfRows.js';
import PurchaseSelect from './PurchaseSelect.jsx';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PayrollSpreadsheetImport({ company, employee, employees, savedValues, month, format, customFields = [], excluded = new Set(), onApply }) {
  const [sheets, setSheets] = useState([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const isPdf = format === 'pdf';
  const [fileName, setFileName] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [lines, setLines] = useState([]);
  const [onlyDifferences, setOnlyDifferences] = useState(true);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pdfWarning, setPdfWarning] = useState('');
  const writableFields = new Set([...payrollFields, ...customFields].map(([key]) => key));
  const importFields = [...payrollFields, ...customFields, ...payrollTotalFields];
  const mappingOptions = [['', 'Ignorar linha'], ...importFields.map(([key, label, group]) => [key, payrollDisplayLabel(key, label, group)])];
  const mappingKey = `comunica-payroll-rubricas-${company}`;
  function withRememberedMappings(suggestions) {
    let saved = {};
    try { saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}') || {}; }
    catch { /* O mapeamento sugerido continua disponível. */ }
    return suggestions.map(line => {
      const label = payrollLabelKey(line.label);
      const remembered = saved[line.group ? `${line.group}:${label}` : label];
      const matches = customFields.filter(([, name, group]) => group === line.group && payrollLabelKey(name) === label);
      const proposed = matches.length ? (matches.length === 1 && !line.field ? matches[0][0] : '') : line.field;
      return { ...line, referenceDraft: line.reference ? readPayrollReference(line.reference) : null,
        field: importFields.some(([key]) => key === remembered) && pdfFieldMatches(line.group, remembered, customFields)
          ? remembered : proposed };
    });
  }

  async function downloadTemplate() {
    setDownloading(true);
    try {
      await saveReportWorkbook(payrollImportTemplate(), 'comunica-modelo-rubricas.xlsx');
    } catch {
      setMessage('Não foi possível baixar o modelo. Tente novamente.');
    } finally {
      setDownloading(false);
    }
  }

  async function load(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLines([]); setSheets([]); setMessage(''); setPdfWarning(''); setQuery(''); setFileName('');
    const extension = isPdf ? /\.pdf$/i : /\.xlsx$/i;
    if (!extension.test(file.name) || file.size > 10 * 1024 * 1024) {
      setMessage(isPdf ? 'Escolha um PDF de até 10 MB.' : 'Escolha uma planilha .xlsx de até 10 MB.');
      return;
    }
    setBusy(true);
    setMessage('Lendo o arquivo…');
    try {
      let available;
      if (isPdf) {
        const { readPayrollPdf } = await import('./payrollPdf.js');
        const pages = await readPayrollPdf(file);
        setPdfWarning(payrollPdfTextWarning(pages));
        if (pages.length && pages.every(page => !page.hasText)) {
          setMessage('');
          return;
        }
        available = pages.map(page => ({
          title: page.title, hasText: page.hasText, suggestions: suggestPdfPayrollLines(page.rows),
        }));
        if (!available.some(page => page.suggestions.length)) {
          setMessage('Nenhuma rubrica com valor foi identificada. Use um PDF com texto selecionável ou importe um Excel (.xlsx).');
          return;
        }
      } else {
        const { default: readExcelFile } = await import('read-excel-file/browser');
        const parsed = await readExcelFile(file);
        available = parsed.filter(sheet => Array.isArray(sheet.data) && sheet.data.length).map(sheet => ({
          ...sheet, ...suggestSpreadsheetRubrics(sheet.data, employee, employees, month),
        }));
        if (!available.length) throw new Error('empty');
      }
      setSheets(available);
      setFileName(file.name);
      if (isPdf && available.length > 1) {
        setSheetIndex(-1);
        setMessage('Selecione a página do colaborador para comparar as rubricas.');
      } else {
        const hasRubrics = sheet => sheet.lines.some(line => writableFields.has(line.field));
        const detail = isPdf ? 0 : available.findIndex(sheet => sheet.sheet === 'Rubricas' && hasRubrics(sheet));
        const index = detail >= 0 ? detail : Math.max(0, available.findIndex(hasRubrics));
        showSheet(available[index], index);
      }
    } catch (error) {
      if (!isPdf) setMessage('Não foi possível ler esta planilha. Verifique se é um .xlsx válido e sem senha.');
      else if (error.message === 'page-limit') setMessage('O PDF tem mais de 150 páginas. Selecione um arquivo menor com as páginas da folha que quer conferir.');
      else if (error.name === 'PasswordException') setMessage('O PDF está protegido por senha. Selecione uma cópia sem senha.');
      else setMessage('Não foi possível ler este PDF. Confira se o arquivo abre normalmente.');
    } finally {
      setBusy(false);
    }
  }

  function showSheet(sheet, index) {
    setSheetIndex(index);
    setQuery('');
    const suggestions = withRememberedMappings(isPdf ? sheet.suggestions : sheet.lines);
    setLines(suggestions);
    setMessage(suggestions.length
      ? `Confira ${suggestions.length} linhas sugeridas. A leitura fica neste aparelho.`
      : sheet.message || `Nenhuma rubrica com valor nesta ${isPdf ? 'página' : 'aba'}.`);
  }

  function edit(row, patch) {
    setLines(current => current.map(item => item.row === row ? { ...item, ...patch } : item));
  }

  const mapped = lines.filter(line => line.field);
  const allRows = comparePayroll(savedValues, mapped, !onlyDifferences, !isPdf || mapped.some(line => !excluded.has(line.field) && payrollFields.some(([id,,group]) => id === line.field && group === 'payment')), customFields);
  const rubricComparison = allRows.filter(row => !excluded.has(row.key));
  const offsets = excludedTotals(Object.fromEntries(allRows.map(row => [row.key, (row.received ?? 0) / 100])), excluded);
  const comparison = [...rubricComparison, ...comparePayrollTotals(comparisonValues(savedValues, excluded), mapped, offsets)];
  const writable = mapped.filter(line => !excluded.has(line.field) && writableFields.has(line.field));
  const imported = Object.fromEntries(rubricComparison.filter(row => row.received !== null)
    .map(row => [row.key, (row.received / 100).toFixed(2)]));
  const invalid = !validPayroll({ ...emptyPayroll, ...imported });
  const isDifference = row => row.status !== 'Igual' && row.status !== 'Em branco nos dois';
  const differences = comparison.filter(isDifference).length;
  const matches = comparison.filter(row => row.status === 'Igual').length;
  const display = value => value === null ? '—' : currency.format(value / 100);

  function apply() {
    if (!writable.length || invalid) return;
    if (!window.confirm(`Aplicar ${writable.length} linhas à apuração de ${employee.name} em ${month.split('-').reverse().join('/')}? Confira o colaborador e a competência. As rubricas mapeadas serão atualizadas no formulário para revisão.`)) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}');
      for (const line of mapped) {
        const label = payrollLabelKey(line.label);
        saved[line.group ? `${line.group}:${label}` : label] = line.field;
      }
      window.localStorage.setItem(mappingKey, JSON.stringify(saved));
    } catch { /* A importação funciona mesmo se o navegador impedir armazenamento local. */ }
    onApply(imported, importedPayrollReferenceDrafts(writable));
  }

  return <section className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
      <h4 className="text-base font-semibold">{isPdf ? 'Conferir PDF individual' : 'Preencher rubricas por planilha'}</h4>
      <p className="text-slate-600 dark:text-slate-300">{employee.name} · {month.split('-').reverse().join('/')}</p>
      <p>{isPdf
        ? 'Use um PDF com texto selecionável e escolha a página do colaborador para comparar as rubricas.'
        : 'Use o modelo com as colunas Rubrica e Valor ou uma planilha com uma linha por colaborador e uma coluna por rubrica. Confira a prévia antes de preencher a apuração.'}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-blue-800 px-4 py-2 font-semibold text-white focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2">
          {isPdf ? 'Selecionar PDF' : 'Selecionar planilha (.xlsx)'}
          <input type="file" accept={isPdf ? '.pdf,application/pdf' : '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
            disabled={busy} onChange={load} className="sr-only" />
        </label>
        {!isPdf && <button type="button" disabled={downloading} onClick={downloadTemplate}
          className="rounded-lg border border-slate-400 px-4 py-2 font-semibold disabled:opacity-50">
          {downloading ? 'Gerando modelo…' : 'Baixar modelo Excel'}
        </button>}
        {fileName && <span className="break-all">{fileName}</span>}
      </div>
      {sheets.length > 1 && <label className="block font-medium">{isPdf ? 'Página do PDF' : 'Aba'}<select value={sheetIndex} onChange={event => {
        const index = Number(event.target.value);
        showSheet(sheets[index], index);
      }} className="ml-2 rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
        {isPdf && <option value={-1} disabled>Selecione a página</option>}
        {sheets.map((sheet, index) => <option key={index} value={index} disabled={sheet.hasText === false}>
          {sheet.title || sheet.sheet || `Aba ${index + 1}`}{sheet.hasText === false ? ' · sem texto selecionável' : ''}
        </option>)}
      </select></label>}
      {pdfWarning && <p role="alert" className="text-amber-800 dark:text-amber-300">{pdfWarning}</p>}
      {message && <p role="status">{message}</p>}
      {lines.length > 0 && <>
        <section className="space-y-2">
        <label className="block font-medium">Buscar rubrica no arquivo<input type="search" value={query} onChange={event => setQuery(event.target.value)} className="block w-full rounded-lg border bg-transparent p-2" /></label>
        {isPdf && lines.some(line => line.group) ? <div className="max-h-80 overflow-auto rounded-lg border">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800"><tr>{['Descrição', 'Referência', 'Proventos (R$)', 'Descontos (R$)', 'Rubrica no Comunica'].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead>
            <tbody>{lines.filter(line => payrollLabelKey(line.label).includes(payrollLabelKey(query))).map(line => {
              const value = currency.format(Number(line.amounts[line.amountIndex].value));
              return <tr key={line.row} className="border-t">
                <th scope="row" className="p-2 font-medium">{line.label}</th>
                <td className="p-2">{line.reference || '—'}
                  {line.referenceDraft && !readPayrollReference(line.reference)?.unit && <select aria-label={`Unidade de referência de ${line.label}`}
                    value={line.referenceDraft.unit} onChange={event => edit(line.row, { referenceDraft: { ...line.referenceDraft, unit: event.target.value } })}
                    className="block rounded border bg-transparent p-1 dark:bg-slate-800">
                    <option value="">Escolher unidade</option>
                    {Object.entries(payrollReferenceUnits).map(([unit, label]) => <option key={unit} value={unit}>{label}</option>)}
                  </select>}
                </td>
                <td className="whitespace-nowrap p-2">{line.group === 'earning' ? value : '—'}</td>
                <td className="whitespace-nowrap p-2">{line.group === 'deduction' ? value : '—'}</td>
                <td className="p-2">{line.group
                  ? <PurchaseSelect label={`Rubrica de ${line.label}`} options={mappingOptions.filter(([key]) => pdfFieldMatches(line.group, key, customFields))}
                    value={line.field} sort={false} onChange={field => edit(line.row, { field })} />
                  : value}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <div className="max-h-80 space-y-2 overflow-auto">{lines.filter(line => payrollLabelKey(line.label).includes(payrollLabelKey(query))).map(line => <div key={line.row} className="grid gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-[1fr_1fr_8rem] sm:items-center">
          <span title={line.label}>{line.label}</span>
          <div><span className="block">Rubrica</span>
            <PurchaseSelect label={`Rubrica de ${line.label}`} options={mappingOptions} value={line.field} sort={false}
              searchPlaceholder="Buscar rubrica, crédito ou débito" onChange={field => edit(line.row, { field })} />
          </div>
          <label>Valor<select value={line.amountIndex} onChange={event => edit(line.row, { amountIndex: Number(event.target.value) })} className="block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
            {line.amounts.map((amount, index) => <option key={index} value={index}>{Number(amount.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{!isPdf && ` · col. ${amount.col + 1}`}</option>)}
          </select></label>
        </div>)}</div>}
        </section>
        {invalid && <p role="alert">Confira a soma dos valores em cada rubrica antes de aplicar.</p>}
        <p>{writable.length} linhas serão aplicadas. Totais informados no documento entram apenas na conferência. Rubricas repetidas serão somadas.</p>
        <button type="button" disabled={!writable.length || invalid} onClick={apply} className="rounded-xl bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Preencher rubricas no formulário</button>
        <details id="payroll-comparison" open={isPdf} className="scroll-mt-24 space-y-2 rounded-lg border p-3">
          <summary className="cursor-pointer font-semibold">Comparar com a apuração salva</summary>
          {!savedValues && <p>Sem apuração salva disponível para esta competência.</p>}
          <p aria-live="polite">{differences} divergências · {matches} iguais · {lines.length - mapped.length} linhas sem vínculo</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={onlyDifferences} onChange={event => setOnlyDifferences(event.target.checked)} /> Mostrar só divergências</label>
          <div className="max-h-80 overflow-auto rounded-lg border">
            <table className="w-full text-left tabular-nums">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800"><tr>{['Rubrica', 'Apuração', 'Recebida', 'Diferença', 'Situação'].map(label => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr></thead>
              <tbody>{comparison.filter(row => !onlyDifferences || isDifference(row)).map(row =>
                <tr key={row.key} className="border-t"><th scope="row" className="p-2 font-medium">{row.label}</th>
                  <td className="whitespace-nowrap p-2">{display(row.previous)}</td><td className="whitespace-nowrap p-2">{display(row.received)}</td>
                  <td className="whitespace-nowrap p-2">{display(row.difference)}</td><td className="p-2">{row.status}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </>}
  </section>;
}
