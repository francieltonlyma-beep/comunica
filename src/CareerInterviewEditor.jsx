import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from './useDialogFocus.js';
import { CAREER_INTERVIEW_FORMATS, careerInterviewDraft, prepareCareerInterview } from './careerInterview.js';

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900';
const labelClass = 'grid gap-1 text-sm font-semibold text-slate-700';
const locationFields = {
  Online: { label: 'Link da videochamada', placeholder: 'https://…', type: 'url' },
  Presencial: { label: 'Endereço da entrevista', placeholder: 'Rua, número e referência', type: 'text' },
  Telefone: { label: 'Número de telefone da entrevista', placeholder: '(00) 00000-0000', type: 'tel' },
};

export default function CareerInterviewEditor({ application, onSave, onClose }) {
  const [draft, setDraft] = useState(() => careerInterviewDraft(application));
  const [locations, setLocations] = useState(() => ({ [draft.format]: draft.location }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const field = name => event => {
    const value = event.target.value;
    setDraft(previous => ({ ...previous, [name]: value }));
    setError('');
  };
  const location = locationFields[draft.format];
  const close = () => { if (!savingRef.current) onClose(); };
  const dialogRef = useDialogFocus(true, close);

  async function submit(event) {
    event.preventDefault();
    if (savingRef.current) return;
    try {
      const details = prepareCareerInterview(draft);
      savingRef.current = true;
      setSaving(true);
      setError('');
      await onSave(draft, details);
    } catch (failure) {
      setError(failure.message || 'Não foi possível salvar a pré-entrevista.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1002] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4">
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="career-interview-heading" className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 id="career-interview-heading" className="font-extrabold text-slate-900">{application.interview ? 'Editar pré-entrevista' : 'Agendar pré-entrevista'}</h3>
            <p className="mt-1 break-words text-xs text-slate-600">{application.name} · {application.vacancyTitle}</p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Fechar" className="p-1 text-slate-600 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </header>
        <form onSubmit={submit} className="p-5">
          <fieldset disabled={saving} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className={labelClass}>Data<input required type="date" value={draft.date} onChange={field('date')} className={inputClass} /></label>
              <label className={labelClass}>Horário (Brasília)<input required type="time" value={draft.time} onChange={field('time')} className={inputClass} /></label>
              <label className={labelClass}>Formato<select value={draft.format} onChange={event => {
                const format = event.target.value;
                setLocations(previous => ({ ...previous, [draft.format]: draft.location }));
                setDraft(previous => ({ ...previous, format, location: locations[format] || '' }));
                setError('');
              }} className={inputClass}>
                {CAREER_INTERVIEW_FORMATS.map(format => <option key={format}>{format}</option>)}
              </select></label>
            </div>
            <label className={labelClass}>{location.label} (opcional)
              <input type={location.type} maxLength={300} value={draft.location} onChange={field('location')} className={inputClass} placeholder={location.placeholder} />
            </label>
            <label className={labelClass}>Contato para confirmação
              <input required maxLength={160} value={draft.contact} onChange={field('contact')} className={inputClass} placeholder="E-mail, telefone ou nome do recrutador" />
            </label>
            <label className={labelClass}>Mensagem ao candidato (opcional)
              <textarea rows={3} maxLength={1600} value={draft.message} onChange={field('message')} className={inputClass} placeholder="Inclua orientações para o candidato." />
            </label>
            <label className={labelClass}>Anotação interna (opcional)
              <input maxLength={400} value={draft.internalNote} onChange={field('internalNote')} className={inputClass} />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={draft.openEmail} onChange={event => {
                const openEmail = event.target.checked;
                setDraft(previous => ({ ...previous, openEmail }));
              }} /> Abrir e-mail preenchido depois de salvar
            </label>
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="px-3 py-2 text-sm font-bold text-slate-600 disabled:opacity-50">Cancelar</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Salvando…' : 'Salvar pré-entrevista'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
