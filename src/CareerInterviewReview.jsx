import { useRef, useState } from 'react';

const criteria = {
  experience: 'Experiência relevante para a vaga',
  technical: 'Conhecimento técnico demonstrado',
  communication: 'Clareza nas respostas sobre o trabalho',
};
const ratings = ['Abaixo do esperado', 'Atende parcialmente', 'Atende ao esperado', 'Supera o esperado', 'Sem evidência na entrevista'];
const field = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-2';

export default function CareerInterviewReview({ review, onSave }) {
  const [draft, setDraft] = useState(() => review || { experience: '', technical: '', communication: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const patch = (key, value) => setDraft(current => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (!onSave || busy.current || !draft.notes.trim() || !event.currentTarget.reportValidity()) return;
    busy.current = true;
    setSaving(true);
    try {
      await onSave({
        experience: Number(draft.experience), technical: Number(draft.technical), communication: Number(draft.communication),
        notes: draft.notes.trim(),
      });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return <details className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
    <summary className="cursor-pointer font-bold text-blue-800">
      Avaliação da entrevista · {review ? 'Registrada' : 'Pendente'}
    </summary>
    {review && <p className="mt-2 text-slate-600">Última revisão por {review.reviewerName}</p>}
    {onSave ? <form onSubmit={submit} className="mt-3 grid gap-3">
      {Object.entries(criteria).map(([id, label]) => <label key={id} className="grid gap-1 font-semibold">
        {label}
        <select required className={field} value={draft[id]} onChange={event => patch(id, event.target.value)}>
          <option value="">Selecione</option>
          {ratings.map((rating, index) => <option key={rating} value={index + 1}>{rating}</option>)}
        </select>
      </label>)}
      <label className="grid gap-1 font-semibold">Evidências observadas e próximos passos
        <textarea required maxLength={1200} rows={3} className={field} value={draft.notes} onChange={event => patch('notes', event.target.value)} />
      </label>
      <button type="submit" disabled={saving || !draft.notes.trim()} className="justify-self-start rounded-lg bg-blue-700 px-3 py-2 font-bold text-white disabled:opacity-50">
        {saving ? 'Salvando…' : 'Salvar avaliação interna'}
      </button>
    </form> : <dl className="mt-3 grid gap-2">
      {Object.entries(criteria).map(([id, label]) => <div key={id}><dt className="font-semibold">{label}</dt><dd>{ratings[review[id] - 1]}</dd></div>)}
      <div><dt className="font-semibold">Evidências e próximos passos</dt><dd className="whitespace-pre-wrap break-words">{review.notes}</dd></div>
    </dl>}
  </details>;
}
