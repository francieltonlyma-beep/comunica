import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { batchColumns, buildBatch, findBatchHeader, suggestBatchColumns } from './payrollBatch.js';
import { payrollLabelKey } from './payrollImport.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const amount = value => value == null ? '—' : money.format(value / 100);
const control = 'rounded-lg border border-slate-400 bg-transparent px-3 py-2 dark:bg-slate-900';
const action = control + ' font-semibold disabled:opacity-50';
const totals = [['gross', 'Bruto'], ['deductions', 'Descontos'], ['net', 'Líquido']];
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  byte => byte.toString(16).padStart(2, '0')).join('');

export default function PayrollBatchReview({ db, company, uid, month, employees, records }) {
  const [book, setBook] = useState([]);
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
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const searchRef = useRef(null);
  const path = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];

  useEffect(() => {
    const base = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];
    const templatesOff = onSnapshot(collection(db, ...base, 'payrollReviewTemplates'),
      snap => setTemplates(snap.docs.map(item => ({ ...item.data(), id: item.id }))),
      () => setStatus('Não foi possível consultar os modelos compartilhados.'));
    const reviewsOff = onSnapshot(query(collection(db, ...base, 'payrollBatchReviews'), where('month', '==', month)),
      snap => setReviews(snap.docs.map(item => item.data())),
      () => setStatus('Não foi possível carregar o histórico desta competência.'));
    return () => { templatesOff(); reviewsOff(); };
  }, [db, company, month]);

  const data = book[sheet]?.data ?? [];
  const headings = data[header] ?? [];
  const entries = buildBatch(data.slice(header + 1), mapping, employees, records, month, overrides);
  const markKey = entry => JSON.stringify([fileKey, sheet, header, entry.index, entry.employee?.id, entry.revision, mapping]);
  const marks = new Map(reviews.map(review => [review.key, review]));
  const history = entry => marks.get(markKey(entry));
  const pending = entry => (entry.issues.length || entry.differences.length) && !history(entry);
  const filtered = entries.filter(entry => (filter !== 'pending' || pending(entry)) &&
    payrollLabelKey(entry.name + ' ' + entry.code).includes(payrollLabelKey(search)));
  const closing = totals.map(([key, label]) => {
    const unique = new Map(entries.filter(entry => entry.saved).map(entry => [entry.employee.id, entry.saved]));
    const saved = [...unique.values()].reduce((sum, item) => sum + Math.round(item[key] * 100), 0);
    const official = entries.filter(entry => entry.official[key] != null);
    const received = official.reduce((sum, entry) => sum + entry.official[key], 0);
    return { key, label, saved, received, linked: unique.size, reported: official.length };
  });
  const active = filtered.find(entry => entry.index === selected) || filtered[0];
  const signatures = mapping.map((key, index) => key ? [index, payrollLabelKey(headings[index]), key] : null).filter(Boolean);

  function configure(rows, nextSheet, nextHeader = findBatchHeader(rows)) {
    setSheet(nextSheet);
    setHeader(nextHeader);
    setMapping(suggestBatchColumns(rows[nextHeader] ?? []));
    setOverrides({});
    setSelected(-1);
    setNote('');
  }

  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      setStatus('Escolha um Excel .xlsx de até 10 MB.'); return;
    }
    setBusy(true);
    setBook([]);
    setStatus('Lendo o Excel…');
    try {
      const { default: readExcel } = await import('read-excel-file/browser');
      const [sheets, hash] = await Promise.all([readExcel(file), file.arrayBuffer().then(digest)]);
      const available = sheets.filter(item => item.data.length);
      if (!available.length) throw new Error('empty');
      const candidates = available.map((item, index) => {
        const columns = suggestBatchColumns(item.data[findBatchHeader(item.data)]);
        return { index, score: columns.some(key => key === 'name' || key === 'code') ? new Set(columns.filter(Boolean)).size : 0 };
      });
      const chosen = candidates.sort((left, right) => right.score - left.score)[0].index;
      setBook(available);
      setFileKey(hash);
      configure(available[chosen].data, chosen);
      setStatus('Confira a aba, o cabeçalho e o vínculo dos colaboradores.');
    } catch {
      setStatus('Não foi possível ler o arquivo. Use uma cópia .xlsx sem senha para importar.');
    } finally { setBusy(false); }
  }

  async function saveTemplate() {
    if (!templateName.trim() || !signatures.length) return;
    setBusy(true);
    try {
      const name = templateName.trim();
      await setDoc(doc(db, ...path, 'payrollReviewTemplates', await digest(new TextEncoder().encode(name.toLocaleLowerCase('pt-BR')))),
        { name, columns: JSON.stringify(signatures), updatedBy: uid, updatedAt: serverTimestamp() });
      setStatus('Modelo salvo e disponível para o RH autorizado da empresa.');
    } catch { setStatus('Não foi possível salvar o modelo.'); }
    finally { setBusy(false); }
  }

  function applyTemplate() {
    const template = templates.find(item => item.id === templateId);
    if (!template) return;
    try {
      const next = headings.map(() => '');
      let missing = 0;
      for (const [oldIndex, label, key] of JSON.parse(template.columns)) {
        if (!batchColumns.some(([valid]) => valid === key)) continue;
        const matches = headings.map(payrollLabelKey).flatMap((value, index) => value === label ? [index] : []);
        if (label && matches.length === 1) next[matches[0]] = key;
        else if (label && matches.includes(oldIndex)) next[oldIndex] = key;
        else missing++;
      }
      setMapping(next);
      setOverrides({});
      setNote('');
      setStatus(missing ? `${missing} colunas do modelo mudaram ou estão ausentes. Revise o mapeamento.` : 'Modelo aplicado. Confira as colunas na prévia.');
    } catch { setStatus('Não foi possível aplicar o modelo.'); }
  }

  function jump(delta) {
    const next = filtered[filtered.indexOf(active) + delta];
    if (next) { setSelected(next.index); setNote(''); }
  }

  async function review() {
    if (!active?.employee || !pending(active) || busy || (active.issues.length && !note.trim())) return;
    const key = markKey(active);
    setBusy(true);
    try {
      await setDoc(doc(db, ...path, 'payrollBatchReviews', crypto.randomUUID()), {
        key, month, person: active.employee.id, note: note.trim(), updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setNote('');
      setStatus('Conferência registrada no histórico.');
    } catch { setStatus('Não foi possível registrar a conferência.'); }
    finally { setBusy(false); }
  }

  async function exportPending() {
    setBusy(true);
    try {
      const { default: writeExcel } = await import('write-excel-file/browser');
      const rows = entries.filter(pending).flatMap(entry => {
        const name = entry.employee?.name || entry.name || entry.code;
        return [
          ...entry.differences.map(diff => [name, diff.label, diff.status, diff.previous == null ? null : diff.previous / 100,
            diff.received == null ? null : diff.received / 100, diff.difference / 100]),
          ...entry.issues.map(issue => [name, '', issue, null, null, null]),
        ];
      });
      await writeExcel([['Colaborador', 'Rubrica', 'Pendência', 'Apuração', 'Folha recebida', 'Diferença'], ...rows])
        .toFile(`pendencias-folha-${month}.xlsx`);
    } catch { setStatus('Não foi possível exportar as pendências.'); }
    finally { setBusy(false); }
  }

  return <details className="space-y-3 rounded-xl border p-3" onKeyDown={event => {
    if (!event.altKey || !book.length) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      jump(event.key === 'ArrowRight' ? 1 : -1);
    }
    if (event.code === 'KeyF') { event.preventDefault(); searchRef.current?.focus(); }
  }}>
    <summary className="cursor-pointer font-semibold">Conferir folha da equipe em lote</summary>
    <label className="block">Excel da contabilidade (.xlsx)<input className="block max-w-full" type="file" accept=".xlsx" disabled={busy} onChange={read} /></label>
    <p role="status" aria-live="polite">{status}</p>
    {reviews.length > 0 && <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Histórico da competência · {reviews.length} registros</summary>
      <ul className="mt-2 max-h-56 space-y-2 overflow-auto">{[...reviews].sort((a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0)).map((item, index) =>
        <li key={index} className="border-b pb-2"><strong>{employees.find(person => person.id === item.person)?.name || 'Colaborador fora da lista'}</strong>
          <span> · {item.updatedAt?.toDate().toLocaleString('pt-BR') ?? 'Registrando…'}</span>
          {item.note && <p>{item.note}</p>}</li>)}</ul>
    </details>}
    {book.length > 0 && <>
      <div className="flex flex-wrap items-end gap-2">
        <label>Aba<select className={control + ' block max-w-64'} value={sheet} onChange={event => {
          const index = Number(event.target.value);
          configure(book[index].data, index);
        }}>{book.map((item, index) => <option key={index} value={index}>{item.sheet}</option>)}</select></label>
        <label>Linha do cabeçalho<input className={control + ' block w-28'} type="number" min={1} max={data.length} value={header + 1} onChange={event => {
          const next = Number(event.target.value) - 1;
          if (data[next]) configure(data, sheet, next);
        }} /></label>
        <label>Modelo da contabilidade<select className={control + ' block max-w-64'} value={templateId} onChange={event => setTemplateId(event.target.value)}>
          <option value="">Selecionar</option>{templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button type="button" className={action} disabled={!templateId || busy} onClick={applyTemplate}>Aplicar modelo</button>
      </div>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Revisar mapeamento · {signatures.length} colunas vinculadas</summary>
        <div className="my-2 grid max-h-72 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
          {headings.map((label, index) => label == null || label === '' ? null : <label key={index} className="min-w-0">
            <span className="block break-words">{String(label)}</span><select className={control + ' w-full'} value={mapping[index] ?? ''} onChange={event => {
              const value = event.target.value;
              setMapping(current => current.map((key, i) => index === i ? value : key));
              setOverrides({});
              setNote('');
            }}><option value="">Ignorar</option>{batchColumns.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select>
          </label>)}
        </div>
        <label>Nome do modelo<input className={control + ' mx-2'} maxLength={80} value={templateName} onChange={event => setTemplateName(event.target.value)} /></label>
        <button type="button" className={action} disabled={busy || !templateName.trim() || !signatures.length} onClick={saveTemplate}>Salvar modelo</button>
      </details>
      <div className="flex flex-wrap items-end gap-2">
        <label>Buscar na fila<input ref={searchRef} type="search" className={control + ' block'} value={search} onChange={event => { setSearch(event.target.value); setNote(''); }} /></label>
        <label>Exibir<select className={control + ' block'} value={filter} onChange={event => { setFilter(event.target.value); setNote(''); }}>
          <option value="pending">Pendências</option><option value="all">Todas as linhas</option>
        </select></label>
        <button type="button" className={action} disabled={busy || !entries.some(pending)} onClick={exportPending}>Exportar pendências</button>
      </div>
      <p aria-live="polite">{entries.length} linhas · {entries.filter(pending).length} pendentes · {entries.filter(history).length} conferidas</p>
      {entries.length > 0 && <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Totais do lote</summary>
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
            {filtered.map(entry => <option key={entry.index} value={entry.index}>{header + entry.index + 2} · {entry.name || entry.code}</option>)}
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
          <thead><tr>{['Total', 'Apuração salva', 'Informado', 'Rubricas lidas'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{totals.map(([key, label]) => <tr key={key} className="border-t"><th scope="row" className="p-2">{label}</th>
            <td>{active.saved ? money.format(active.saved[key]) : '—'}</td><td>{amount(active.official[key])}</td><td>{money.format(active.calculated[key])}</td></tr>)}</tbody>
        </table></div>
        {active.issues.length > 0 && <ul className="list-disc pl-5">{active.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
        {active.differences.length > 0 && <div className="overflow-auto"><table className="w-full text-left text-sm">
          <thead><tr>{['Rubrica', 'Apuração', 'Recebida', 'Diferença'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{active.differences.map(diff => <tr key={diff.key} className="border-t"><th scope="row" className="p-2">{diff.label}<span className="block font-normal">{diff.status}</span></th>
            <td>{amount(diff.previous)}</td><td>{amount(diff.received)}</td><td>{amount(diff.difference)}</td></tr>)}</tbody>
        </table></div>}
        {history(active) ? <p>Conferida {history(active).updatedAt?.toDate().toLocaleString('pt-BR')} {history(active).note && `· ${history(active).note}`}</p> :
          <><label>Justificativa {active.issues.length ? '(obrigatória para avisos)' : '(opcional)'}<textarea className={control + ' block w-full'} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} /></label>
            <button type="button" className={action} disabled={busy || !active.employee || !pending(active) || (active.issues.length > 0 && !note.trim())} onClick={review}>Marcar como conferida</button></>}
      </>}
    </>}
  </details>;
}
