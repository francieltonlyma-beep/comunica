import {useEffect, useState} from 'react';
import {deleteDoc, doc, onSnapshot, query, setDoc, where} from 'firebase/firestore';

export default function HrRoutines({source, editable, date, start, end, onSelectDate}) {
  const [collection] = useState(source);
  const [rows,setRows] = useState([]);
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  useEffect(() => onSnapshot(query(collection, where('date','>=',start), where('date','<=',end)),
    snap => setRows(snap.docs.map(d => ({...d.data(), ref:d.ref}))
      .sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time))),
    () => setRows(null)), [collection,start,end]);

  function change(event) {
    setDraft({...draft,[event.target.name]:event.target.value});
  }
  async function save(event) {
    event.preventDefault();
    const {ref,title,date:day,time,notes} = draft;
    if (!title.trim()) return setNotice('Informe o título da rotina.');
    setBusy(true);
    setNotice('Salvando…');
    try {
      await setDoc(ref,{title:title.trim(),date:day,time,notes:notes.trim()});
      onSelectDate(day);
      setDraft(null);
      setNotice('Rotina salva.');
    } catch {
      setNotice('Não foi possível salvar. Confira sua conexão e permissão de edição.');
    } finally { setBusy(false); }
  }
  async function remove(row) {
    if (!window.confirm('Excluir a rotina “'+row.title+'”?')) return;
    setBusy(true);
    try {
      await deleteDoc(row.ref);
      setNotice('Rotina excluída.');
    } catch { setNotice('Não foi possível excluir a rotina.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 rounded-xl border border-slate-300/60 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-bold">Rotinas do RH</h4>
      {editable && !draft && <button type="button" className="sc-button" disabled={busy}
        onClick={()=>{setNotice('');setDraft({ref:doc(collection),title:'',date,time:'09:00',notes:''});}}>+ Nova rotina</button>}
    </div>
    {editable && draft && <form onSubmit={save}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">Título<input className="block w-full rounded-lg border bg-transparent p-2" required name="title" maxLength={120} value={draft.title} onChange={change}/></label>
        <label>Data<input className="block w-full rounded-lg border bg-transparent p-2" required name="date" type="date" max="9999-12-31" value={draft.date} onChange={change}/></label>
        <label>Horário<input className="block w-full rounded-lg border bg-transparent p-2" required name="time" type="time" value={draft.time} onChange={change}/></label>
        <label className="sm:col-span-2">Observações<textarea className="block w-full rounded-lg border bg-transparent p-2" name="notes" maxLength={1500} value={draft.notes} onChange={change}/></label>
        <button className="sc-button" type="submit">Salvar rotina</button>
        <button type="button" onClick={()=>{setDraft(null);setNotice('');}}>Cancelar</button>
      </fieldset>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {!rows && <p role="alert">Não foi possível carregar as rotinas.</p>}
    {rows?.length === 0 && <p className="sc-muted">Nenhuma rotina neste período.</p>}
    {rows?.filter(row=>row.date>=start && row.date<=end).map(row=><article key={row.ref.id} className="sc-record break-words">
      <strong>{row.date.split('-').reverse().join('/')} · {row.time} · {row.title}</strong>
      <p className="whitespace-pre-wrap">{row.notes}</p>
      {editable && !draft && <div className="flex gap-4">
        <button type="button" disabled={busy} className="sc-link" onClick={()=>{setNotice('');setDraft(row);}}>Editar</button>
        <button type="button" disabled={busy} className="sc-link" onClick={()=>remove(row)}>Excluir</button>
      </div>}
    </article>)}
  </section>;
}
