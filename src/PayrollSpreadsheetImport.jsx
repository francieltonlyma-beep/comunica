import { useState } from 'react';
import { payrollFields, validPayroll, emptyPayroll } from './payrollModel.js';
import { comparePayroll, comparePayrollTotals, payrollLabelKey, payrollTotalFields, suggestPayrollLines } from './payrollImport.js';
import { suggestPdfPayrollLines } from './payrollPdfRows.js';

const importFields = [...payrollFields, ...payrollTotalFields];

export default function PayrollSpreadsheetImport({ company, personName, savedValues, month, onApply }) {
  const [sheets, setSheets] = useState([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [isPdf, setIsPdf] = useState(false);
  const [lines, setLines] = useState([]);
  const [onlyDifferences, setOnlyDifferences] = useState(true);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const mappingKey = `comunica-payroll-rubricas-${company}`;
  function withRememberedMappings(suggestions) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}');
      return suggestions.map(line => {
        const remembered = saved[payrollLabelKey(line.label)];
        return { ...line, field: importFields.some(([key]) => key === remembered) ? remembered : line.field };
      });
    } catch { return suggestions; }
  }

  async function load(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setLines([]); setSheets([]); setMessage('');
    if (!file) return;
    const pdf = /\.pdf$/i.test(file.name);
    setIsPdf(pdf);
    if ((!pdf && !/\.xlsx$/i.test(file.name)) || file.size > 10 * 1024 * 1024) {
      setMessage('Escolha um PDF ou Excel (.xlsx) de até 10 MB.');
      return;
    }
    setBusy(true);
    setMessage('Lendo o arquivo da contabilidade…');
    try {
      let available;
      if (pdf) {
        const { readPayrollPdf } = await import('./payrollPdf.js');
        available = (await readPayrollPdf(file)).map(page => ({
          title: page.title, suggestions: suggestPdfPayrollLines(page.rows),
        }));
        if (!available.some(page => page.suggestions.length)) {
          setMessage('Nenhuma rubrica com valor foi identificada. Use um PDF com texto selecionável ou importe um Excel (.xlsx).');
          return;
        }
      } else {
        const { default: readExcelFile } = await import('read-excel-file/browser');
        const parsed = await readExcelFile(file);
        available = parsed.filter(sheet => Array.isArray(sheet.data) && sheet.data.length);
        if (!available.length) throw new Error('empty');
      }
      setSheets(available);
      if (pdf && available.length > 1) {
        setSheetIndex(-1);
        setMessage('Selecione a página do colaborador para comparar as rubricas.');
      } else {
        showSheet(available[0], 0, pdf);
      }
    } catch (error) {
      if (!pdf) setMessage('Não foi possível ler esta planilha. Verifique se é um .xlsx válido e sem senha.');
      else if (error.message === 'page-limit') setMessage('O PDF tem mais de 150 páginas. Selecione um arquivo menor com as páginas da folha que quer conferir.');
      else if (error.name === 'PasswordException') setMessage('O PDF está protegido por senha. Selecione uma cópia sem senha.');
      else setMessage('Não foi possível ler este PDF. Confira se o arquivo abre normalmente.');
    } finally {
      setBusy(false);
    }
  }

  function showSheet(sheet, index, pdf) {
    setSheetIndex(index);
    const suggestions = withRememberedMappings(pdf ? sheet.suggestions : suggestPayrollLines(sheet.data));
    setLines(suggestions);
    setMessage(suggestions.length
      ? `Confira ${suggestions.length} linhas sugeridas. A leitura fica neste aparelho.`
      : `Nenhuma rubrica reconhecida nesta ${pdf ? 'página' : 'aba'}.`);
  }

  function edit(row, patch) {
    setLines(current => current.map(item => item.row === row ? { ...item, ...patch } : item));
  }

  const mapped = lines.filter(line => line.field);
  const rubricComparison = comparePayroll(savedValues, mapped, !onlyDifferences);
  const comparison = [...rubricComparison, ...comparePayrollTotals(savedValues, mapped)];
  const writable = mapped.filter(line => payrollFields.some(([key]) => key === line.field));
  const imported = Object.fromEntries(rubricComparison.filter(row => row.received !== null)
    .map(row => [row.key, (row.received / 100).toFixed(2)]));
  const invalid = !validPayroll({ ...emptyPayroll, ...imported });
  const isDifference = row => row.status !== 'Igual' && row.status !== 'Em branco nos dois';
  const differences = comparison.filter(isDifference).length;
  const matches = comparison.filter(row => row.status === 'Igual').length;
  const format = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const display = value => value === null ? '—' : format.format(value / 100);

  function apply() {
    if (!writable.length || invalid) return;
    if (!window.confirm(`Aplicar ${writable.length} linhas à apuração de ${personName}? Confira o colaborador e a competência. As rubricas mapeadas serão atualizadas no formulário para revisão.`)) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}');
      for (const line of mapped) saved[payrollLabelKey(line.label)] = line.field;
      window.localStorage.setItem(mappingKey, JSON.stringify(saved));
    } catch { /* A importação funciona mesmo se o navegador impedir armazenamento local. */ }
    onApply(imported);
    setMessage(`${writable.length} linhas aplicadas ao formulário. Confira os totais e salve quando estiver correto. As rubricas reconhecidas serão sugeridas novamente neste navegador.`);
  }

  return <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <summary className="cursor-pointer font-semibold">Conferir e importar folha da contabilidade</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-slate-600 dark:text-slate-300">{personName} · {month.split('-').reverse().join('/')}. Aceita PDF com texto selecionável ou Excel (.xlsx). Confira se o trecho escolhido contém apenas rubricas deste colaborador e desta competência.</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">As correções de nomes de rubricas são lembradas apenas neste navegador, para as próximas folhas da empresa.</p>
      <label className="block font-medium">Selecionar PDF ou Excel<input type="file" accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={load} className="mt-1 block w-full text-sm" /></label>
      {sheets.length > 1 && <label className="block font-medium">{isPdf ? 'Página do PDF' : 'Aba'}<select value={sheetIndex} onChange={event => {
        const index = Number(event.target.value);
        showSheet(sheets[index], index, isPdf);
      }} className="ml-2 rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
        {isPdf && <option value={-1} disabled>Selecione a página</option>}
        {sheets.map((sheet, index) => <option key={index} value={index}>{sheet.title || sheet.sheet || `Aba ${index + 1}`}</option>)}
      </select></label>}
      {message && <p role="status">{message}</p>}
      {lines.length > 0 && <>
        <nav aria-label="Atalhos da conferência" className="flex flex-wrap gap-3">
          <a className="underline" href="#payroll-comparison">Ir para comparação</a>
          <a className="underline" href="#payroll-mapping">Ir para mapeamento</a>
        </nav>
        <section id="payroll-comparison" tabIndex={-1} className="scroll-mt-24 space-y-2">
          <h4 className="font-semibold">Apuração salva × folha recebida</h4>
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
        </section>
        <section id="payroll-mapping" tabIndex={-1} className="scroll-mt-24 space-y-2">
        <label className="block font-medium">Buscar rubrica no arquivo<input type="search" value={query} onChange={event => setQuery(event.target.value)} className="block w-full rounded-lg border bg-transparent p-2" /></label>
        <div className="max-h-80 space-y-2 overflow-auto">{lines.filter(line => payrollLabelKey(line.label).includes(payrollLabelKey(query))).map(line => <div key={line.row} className="grid gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-[1fr_1fr_8rem] sm:items-center">
          <span title={line.label}>{!isPdf && `Linha ${line.row}: `}{line.label}</span>
          <label>Rubrica<select value={line.field} onChange={event => edit(line.row, { field: event.target.value })} className="block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
            <option value="">Ignorar esta linha</option>{importFields.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Valor<select value={line.amountIndex} onChange={event => edit(line.row, { amountIndex: Number(event.target.value) })} className="block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
            {line.amounts.map((amount, index) => <option key={index} value={index}>{Number(amount.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{!isPdf && ` · col. ${amount.col + 1}`}</option>)}
          </select></label>
        </div>)}</div>
        </section>
        {invalid && <p role="alert">Confira a soma dos valores em cada rubrica antes de aplicar.</p>}
        <p>{writable.length} linhas serão aplicadas. Totais informados no documento entram apenas na conferência. Rubricas repetidas serão somadas.</p>
        <button type="button" disabled={!writable.length || invalid} onClick={apply} className="rounded-xl bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Aplicar ao formulário para revisar</button>
      </>}
    </div>
  </details>;
}
