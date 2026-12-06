import { useState } from 'react';
import { payrollFields, validPayroll, emptyPayroll } from './payrollModel.js';
import { payrollLabelKey, suggestPayrollLines } from './payrollImport.js';

export default function PayrollSpreadsheetImport({ company, personName, onApply }) {
  const [sheets, setSheets] = useState([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const mappingKey = `comunica-payroll-rubricas-${company}`;
  function withRememberedMappings(suggestions) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}');
      return suggestions.map(line => {
        const remembered = saved[payrollLabelKey(line.label)];
        return { ...line, field: payrollFields.some(([key]) => key === remembered) ? remembered : line.field };
      });
    } catch { return suggestions; }
  }

  async function load(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setLines([]); setSheets([]); setMessage('');
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      setMessage('Escolha um arquivo .xlsx de até 10 MB.'); return;
    }
    setBusy(true);
    try {
      const { default: readExcelFile } = await import('read-excel-file/browser');
      const parsed = await readExcelFile(file);
      const available = parsed.filter(sheet => Array.isArray(sheet.data) && sheet.data.length);
      if (!available.length) throw new Error('empty');
      setSheets(available);
      setSheetIndex(0);
      const suggestions = withRememberedMappings(suggestPayrollLines(available[0].data));
      setLines(suggestions);
      setMessage(suggestions.length ? `Confira ${suggestions.length} linhas sugeridas. A leitura fica neste aparelho até você salvar a apuração.` : 'Não identifiquei linhas de rubrica e valor nesta aba. Selecione outra aba ou preencha manualmente.');
    } catch { setMessage('Não foi possível ler esta planilha. Verifique se é um .xlsx válido e sem senha.'); }
    finally { setBusy(false); }
  }

  function selectSheet(index) {
    setSheetIndex(index);
    const suggestions = withRememberedMappings(suggestPayrollLines(sheets[index].data));
    setLines(suggestions);
    setMessage(suggestions.length ? `Confira ${suggestions.length} linhas sugeridas antes de aplicar.` : 'Esta aba não contém rubricas reconhecíveis.');
  }

  function edit(row, patch) {
    setLines(current => current.map(item => item.row === row ? { ...item, ...patch } : item));
  }

  const mapped = lines.filter(line => line.field);
  const invalid = mapped.some(line => !validPayroll({ ...emptyPayroll, [line.field]: line.amounts[line.amountIndex]?.value ?? '' }));

  function apply() {
    if (!mapped.length || invalid) return;
    if (!window.confirm(`Aplicar ${mapped.length} linhas à apuração de ${personName}? Confira se a aba selecionada contém apenas os dados desse colaborador. Os valores atuais das mesmas rubricas serão substituídos; a apuração continuará sem salvar.`)) return;
    const imported = {};
    for (const line of mapped) {
      const amount = line.amounts[line.amountIndex]?.value;
      imported[line.field] = ((Math.round(Number(imported[line.field] || 0) * 100) + Math.round(Number(amount) * 100)) / 100).toFixed(2);
    }
    try {
      const saved = JSON.parse(window.localStorage.getItem(mappingKey) || '{}');
      for (const line of mapped) saved[payrollLabelKey(line.label)] = line.field;
      window.localStorage.setItem(mappingKey, JSON.stringify(saved));
    } catch { /* A importação funciona mesmo se o navegador impedir armazenamento local. */ }
    onApply(imported);
    setMessage(`${mapped.length} linhas aplicadas ao formulário. Confira os totais e salve quando estiver correto. As rubricas reconhecidas serão sugeridas novamente neste navegador.`);
  }

  return <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <summary className="cursor-pointer font-semibold">Importar valores de uma folha Excel</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-slate-600 dark:text-slate-300">Para uma folha individual de {personName}. Aceita .xlsx com rubricas e valores em linhas; nenhum dado é gravado automaticamente. Confirme que a aba escolhida é deste colaborador.</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">As correções de nomes de rubricas são lembradas apenas neste navegador, para as próximas folhas da empresa.</p>
      <label className="block font-medium">Selecionar planilha (.xlsx)<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={load} className="mt-1 block w-full text-sm" /></label>
      {sheets.length > 1 && <label className="block font-medium">Aba<select value={sheetIndex} onChange={event => selectSheet(Number(event.target.value))} className="ml-2 rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
        {sheets.map((sheet, index) => <option key={index} value={index}>{sheet.sheet || `Aba ${index + 1}`}</option>)}
      </select></label>}
      {message && <p role="status">{message}</p>}
      {lines.length > 0 && <>
        <div className="max-h-80 space-y-2 overflow-auto">{lines.map(line => <div key={line.row} className="grid gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-[1fr_1fr_8rem] sm:items-center">
          <span title={line.label}>Linha {line.row}: {line.label}</span>
          <label>Rubrica<select value={line.field} onChange={event => edit(line.row, { field: event.target.value })} className="block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
            <option value="">Ignorar esta linha</option>{payrollFields.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Valor<select value={line.amountIndex} onChange={event => edit(line.row, { amountIndex: Number(event.target.value) })} className="block w-full rounded-lg border bg-white p-2 text-slate-900 dark:bg-slate-800 dark:text-white">
            {line.amounts.map((amount, index) => <option key={index} value={index}>{Number(amount.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · col. {amount.col + 1}</option>)}
          </select></label>
        </div>)}</div>
        <p>{mapped.length} linhas serão aplicadas. Linhas sem rubrica selecionada serão ignoradas; rubricas repetidas serão somadas.</p>
        <button type="button" disabled={!mapped.length || invalid} onClick={apply} className="rounded-xl bg-blue-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Aplicar ao formulário para revisar</button>
      </>}
    </div>
  </details>;
}
