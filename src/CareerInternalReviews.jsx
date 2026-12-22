import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';

const opinions = { interested: 'Gostou do perfil', not_interested: 'Não gostou do perfil', uncertain: 'Em dúvida' };
const actions = { none: 'Sem encaminhamento', test: 'Teste prático marcado', interview: 'Entrevista presencial marcada', other: 'Outro encaminhamento' };
const button = 'rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-blue-800 disabled:opacity-50';
const field = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800';
const formatDate = value => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(value));
const call = async (functionsClient, companyId, data) =>
  (await httpsCallable(functionsClient, 'manageCareerInternalReview')({ companyId, ...data })).data;

function useReviewList(functionsClient, companyId, action, applicationId = '') {
  const [state, setState] = useState({ reviews: [], loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () => call(functionsClient, companyId, { action, applicationId }).then(result => {
      if (active) setState({ reviews: result.reviews || [], loading: false, error: '' });
    }).catch(() => {
      if (active) setState({ reviews: [], loading: false, error: 'Não foi possível carregar as avaliações.' });
    });
    load();
    const timer = setInterval(load, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [functionsClient, companyId, action, applicationId, attempt]);
  return { ...state, refresh: () => { setState(previous => ({ ...previous, loading: true, error: '' })); setAttempt(value => value + 1); } };
}

function ReviewHistory({ history = [] }) {
  if (!history.length) return <p className="text-xs text-slate-600">Aguardando parecer.</p>;
  return <ol className="space-y-2">
    {[...history].reverse().map((item, index) => <li key={index} className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
      <div className="flex flex-wrap justify-between gap-1"><strong className="text-slate-900">{opinions[item.opinion]}</strong><span>{formatDate(item.recordedAt)}</span></div>
      <p className="mt-1 font-semibold">{actions[item.nextAction]}{item.scheduledFor ? ' · ' + formatDate(item.scheduledFor + '-03:00') + ' (Brasília)' : ''}</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{item.observation}</p>
    </li>)}
  </ol>;
}

export function CareerReviewSharing({ functionsClient, companyId, applicationId, employees, expired, canShare }) {
  const { reviews, loading, error, refresh } = useReviewList(functionsClient, companyId, 'listApplication', applicationId);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const available = employees.filter(employee => !reviews.some(review => review.reviewerId === employee.id && !review.revoked));
  const filtered = available.filter(employee => String(employee.name || '').toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
  const recipients = selected.filter(id => available.some(employee => employee.id === id));
  const perform = async data => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await call(functionsClient, companyId, { ...data, applicationId });
      setNotice(data.action === 'share' ? 'Currículo compartilhado. O colaborador encontrará a avaliação no início do Comunica.' : 'Compartilhamento revogado.');
      setSelected([]);
      refresh();
    } catch (err) { setNotice(err.message || 'Não foi possível concluir a operação.'); }
    finally { setBusy(false); }
  };
  return <section aria-label="Avaliações internas do currículo" className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h6 className="font-extrabold text-blue-900">Compartilhar currículo e solicitar avaliação</h6>
      <button type="button" onClick={refresh} disabled={loading || busy} className={secondary}>Atualizar</button>
    </div>
    <p className="text-xs text-slate-600">O colaborador terá acesso apenas ao currículo compartilhado e ao próprio parecer. O candidato não verá estas observações.</p>
    {canShare && !expired && !loading && !error && <form onSubmit={event => { event.preventDefault(); perform({ action: 'share', reviewerIds: recipients }); }} className="space-y-2">
      <label className="block text-xs font-bold">Buscar colaboradores
        <input className={field} value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome do colaborador" />
      </label>
      <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
        {filtered.map(employee => <label className="flex items-center gap-2 rounded p-1.5 text-xs" key={employee.id}>
          <input type="checkbox" disabled={busy || (!selected.includes(employee.id) && selected.length >= 20)} checked={selected.includes(employee.id)}
            onChange={event => setSelected(previous => event.target.checked ? [...previous, employee.id] : previous.filter(id => id !== employee.id))} />
          <span>{employee.name}{employee.role ? ' · ' + employee.role : ''}</span>
        </label>)}
        {!filtered.length && <p className="p-1 text-xs text-slate-500">Nenhum colaborador disponível.</p>}
      </div>
      <button type="submit" disabled={busy || !recipients.length} className={button}>Compartilhar{recipients.length ? ' (' + recipients.length + ')' : ''}</button>
    </form>}
    {expired && <p className="text-xs font-semibold text-amber-800">Currículo vencido: novos compartilhamentos bloqueados.</p>}
    {notice && <p role="status" className="text-xs text-slate-700">{notice}</p>}
    {loading && <p role="status" className="text-xs">Carregando avaliações…</p>}
    {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
    {!loading && !error && !reviews.length && <p className="text-xs text-slate-600">Nenhuma avaliação solicitada.</p>}
    {reviews.map(review => <article key={review.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><strong className="block text-sm text-slate-900">{review.reviewerName || 'Colaborador'}</strong>
          <span className="text-xs text-slate-600">{review.revoked ? 'Acesso revogado' : review.history?.length ? 'Parecer registrado' : 'Pendente'} · {formatDate(review.sharedAt)}</span></div>
        {canShare && !review.revoked && <button type="button" className={secondary} disabled={busy || loading} onClick={() => {
          if (window.confirm('Revogar o acesso deste colaborador? Os pareceres já registrados serão mantidos.')) perform({ action: 'revoke', reviewId: review.id });
        }}>Revogar acesso</button>}
      </div>
      <ReviewHistory history={review.history} />
    </article>)}
  </section>;
}

function AssignedReview({ review, functionsClient, companyId, refresh }) {
  const latest = review.history?.at(-1);
  const [opinion, setOpinion] = useState(latest?.opinion || '');
  const [nextAction, setNextAction] = useState(latest?.nextAction || 'none');
  const [scheduledFor, setScheduledFor] = useState(latest?.scheduledFor || '');
  const [observation, setObservation] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const needsDate = ['test', 'interview'].includes(nextAction);
  const perform = async action => {
    if (busy) return;
    setBusy(true); setNotice('');
    try {
      const result = await call(functionsClient, companyId, { action, reviewId: review.id, opinion, nextAction, scheduledFor: needsDate ? scheduledFor : '', observation });
      if (action === 'download') {
        const bytes = Uint8Array.from(atob(result.base64), char => char.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: result.contentType }));
        const link = document.createElement('a');
        link.href = url; link.download = result.fileName; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      } else { setObservation(''); setNotice('Parecer enviado ao RH.'); refresh(); }
    } catch (err) { setNotice(err.message || 'Não foi possível concluir.'); }
    finally { setBusy(false); }
  };
  return <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><strong className="block break-words text-sm text-slate-900">{review.candidateName}</strong><p className="text-xs text-slate-600">{review.vacancyTitle} · {latest ? 'Respondido' : 'Pendente'}</p></div>
      <button type="button" className={secondary} disabled={busy} onClick={() => perform('download')}>Baixar currículo</button>
    </div>
    <form className="grid gap-2" onSubmit={event => { event.preventDefault(); perform('respond'); }}>
      <label className="text-xs font-bold">Parecer sobre o perfil
        <select className={field} required value={opinion} onChange={event => setOpinion(event.target.value)}><option value="">Selecione</option>{Object.entries(opinions).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select>
      </label>
      <label className="text-xs font-bold">Encaminhamento
        <select className={field} value={nextAction} onChange={event => setNextAction(event.target.value)}>{Object.entries(actions).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select>
      </label>
      {needsDate && <label className="text-xs font-bold">Data e hora marcada (horário de Brasília)
        <input className={field} type="datetime-local" required value={scheduledFor} onChange={event => setScheduledFor(event.target.value)} />
      </label>}
      <label className="text-xs font-bold">Observação interna para o RH
        <textarea className={field} rows={3} required maxLength={2000} value={observation} onChange={event => setObservation(event.target.value)} placeholder="Registre sua avaliação profissional e os próximos passos." />
      </label>
      <button className={button} type="submit" disabled={busy || !opinion || !observation.trim() || (needsDate && !scheduledFor)}>{latest ? 'Enviar novo parecer' : 'Enviar parecer ao RH'}</button>
    </form>
    {notice && <p role="status" className="text-xs text-slate-700">{notice}</p>}
    {latest && <details><summary className="cursor-pointer text-xs font-bold text-blue-800">Meus pareceres anteriores</summary><div className="mt-2"><ReviewHistory history={review.history} /></div></details>}
  </article>;
}

export function AssignedCareerReviews({ functionsClient, companyId }) {
  const { reviews, loading, error, refresh } = useReviewList(functionsClient, companyId, 'listAssigned');
  if (!reviews.length && !error) return null;
  return <section className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-extrabold text-blue-900">Currículos para minha avaliação ({reviews.filter(review => !review.history?.length).length} pendentes)</h3>
      <button className={secondary} disabled={loading} type="button" onClick={refresh}>Atualizar</button>
    </div>
    {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
    {reviews.map(review => <AssignedReview key={review.id} review={review} functionsClient={functionsClient} companyId={companyId} refresh={refresh} />)}
  </section>;
}
