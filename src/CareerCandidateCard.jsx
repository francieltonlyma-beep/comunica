import { useState } from 'react';
import { candidateWhatsAppUrl } from './careerContact.js';
import CareerInterviewDetails from './CareerInterviewDetails.jsx';
import CareerInterviewReview from './CareerInterviewReview.jsx';
import { careerUpcomingInterview } from './careerInterview.js';
import { CAREER_STAGES, careerDateMs, careerFitScore, careerStageNote } from './careerTriage.js';

const stageDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

const actionClass = 'rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-slate-50 disabled:opacity-50';

export default function CareerCandidateCard({
  application, title, retentionLabel, expiring, expired, comparisonSelected, comparisonFull, onCompare,
  refreshingFit, analyzing, vacancy, onRefreshFit, onDownload, onAssessment, onAcknowledge,
  onExtend, onStageChange, onAdvance, onInterview, onInterviewReview, onReject, onAdmission, stageAge,
  now, inProfile, onOpenProfile, internalReview,
}) {
  const [stageDraft, setStageDraft] = useState(null);
  const [savingStage, setSavingStage] = useState(false);
  const stage = CAREER_STAGES.find(item => item.id === application.status) || CAREER_STAGES[0];
  const currentNote = careerStageNote(application, stage.id);
  const pastNotes = CAREER_STAGES.filter(item => item.id !== stage.id)
    .map(item => ({ ...item, note: careerStageNote(application, item.id) }))
    .filter(item => item.note);

  const openStageDraft = status => setStageDraft({
    application, status, note: careerStageNote(application, status),
  });
  const submitStage = async event => {
    event.preventDefault();
    setSavingStage(true);
    try {
      if (await onStageChange(stageDraft.application, stageDraft.status, stageDraft.note)) setStageDraft(null);
    } finally {
      setSavingStage(false);
    }
  };
  const upcomingInterview = inProfile && careerUpcomingInterview(application, now);
  const stageStartedAt = application.stageStart?.status === stage.id ? careerDateMs(application.stageStart.at) : 0;
  const hasStageDate = stageStartedAt > 0 && Number.isFinite(new Date(stageStartedAt).getTime());
  const fit = careerFitScore(application.fit?.percentage);
  const whatsappUrl = expired ? null : candidateWhatsAppUrl(application.phone);
  const isRejected = stage.id === 'rejected';
  const endedEarly = isRejected || ['withdrawn', 'no_show'].includes(stage.id);
  const canAssess = Boolean(vacancy) && !endedEarly;
  const assessmentStale = application.aiAssessment && vacancy
    && (careerDateMs(vacancy.updatedAt || vacancy.createdAt) > careerDateMs(application.aiAssessmentVacancyUpdatedAt)
      || careerDateMs(application.candidateUpdatedAt) > careerDateMs(application.aiAssessmentAt));

  return (
    <article id={`career-application-${application.id}`} tabIndex={-1} className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm focus:outline-blue-600">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="break-words text-base font-extrabold text-slate-900">{application.name}</h5>
          <p className="mt-0.5 break-words text-xs text-slate-600">{title} · {application.city || 'Cidade não informada'}</p>
        </div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 has-[:disabled]:text-slate-500">
          <input type="checkbox" checked={comparisonSelected} disabled={!comparisonSelected && comparisonFull}
            aria-label={`Comparar ${application.name} · ${title}`} onChange={event => onCompare(event.target.checked)} /> Comparar
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-700">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${stage.color}`} />{stage.labelSingular || stage.label}{Number.isInteger(stageAge) && ' · ' + stageAge + ' d'}
        </span>
        <span className="rounded-lg bg-blue-50 px-2 py-1 font-semibold text-blue-800">{fit === null ? 'Aderência sem cálculo' : `Aderência ${fit}%`}</span>
        {application.candidateUpdatePending && <span className="rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-900">Currículo atualizado pelo candidato</span>}
      </div>
      <p className={`mt-3 text-xs ${expired ? 'font-semibold text-rose-700' : expiring ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>
        {expired ? 'Retenção encerrada em' : 'Currículo disponível até'} {retentionLabel}{application.retentionExtendedCount ? ' · prazo prorrogado' : ''}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-emerald-700"
          aria-label={`Abrir WhatsApp de ${application.name} (${application.phone})`}>WhatsApp · {application.phone}</a>}
        {onOpenProfile && <button type="button" onClick={onOpenProfile} className={actionClass} aria-label={`Abrir perfil de ${application.name}`}>Abrir perfil</button>}
        <button type="button" onClick={onDownload} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white">Baixar currículo</button>
        {onAdmission && stage.id === 'hired' && <button type="button" onClick={onAdmission} className={actionClass}>Preparar admissão</button>}
        {application.candidateUpdatePending && <button type="button" onClick={onAcknowledge} className={actionClass}>Marcar atualização como revisada</button>}
        {!endedEarly && expiring && !application.retentionExtendedCount &&
          <button type="button" onClick={onExtend} className={actionClass}>Prorrogar 90 dias</button>}
      </div>
      {internalReview}
      {inProfile && <section aria-label="Próxima entrevista" className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-slate-800">
        <h6 className="mb-2 font-extrabold text-blue-900">Próxima entrevista</h6>
        {upcomingInterview
          ? <><CareerInterviewDetails interview={upcomingInterview} /><p className="mt-1 text-slate-700">Horário de Brasília</p></>
          : <p>Nenhuma entrevista futura agendada.</p>}
      </section>}
      <details className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
        <summary className="cursor-pointer font-bold text-blue-800">Currículo, quiz e compatibilidade</summary>
        <div className="mt-3 space-y-2">
          {(application.email || application.phone) && <p className="break-words">{[application.email, application.phone].filter(Boolean).join(' · ')}</p>}
          {application.resumeText && <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words">{application.resumeText}</p>}
          {(application.quizQuestions || []).map((question, index) => (
            <p key={index}><strong>{question.question}</strong><br />{question.options?.[application.quizAnswers?.[index]] || 'Sem resposta'}</p>
          ))}
          <div className="space-y-1 rounded-xl bg-slate-50 p-3">
            <strong>Critérios de compatibilidade</strong>
            <p>{application.fit?.version === 3
              ? `${application.fit.matchedCount} de ${application.fit.criteriaCount} critérios identificados na descrição, nas experiências e nos requisitos da vaga.`
              : 'Recalcule a compatibilidade para incluir a descrição e os requisitos disponíveis.'}</p>
            <p>Informados pelo candidato: {(application.fit?.matchedDeclared || application.fit?.matched || []).join(', ') || 'Nenhum'}</p>
            <p>Encontrados no currículo ou resumo: {(application.fit?.matchedFromCv || []).join(', ') || 'Nenhum'}</p>
            {(application.fit?.evidenceFromCv || []).map(item => (
              <p key={item.skill} className="border-l-2 border-emerald-200 pl-2"><strong>{item.skill}</strong> “{item.excerpt}” ({item.source})</p>
            ))}
            <p>Não identificados: {(application.fit?.missing || []).join(', ') || 'Nenhum'}</p>
            {application.resumeAnalysisPartial && <p className="font-semibold text-amber-800">O currículo ultrapassou o limite da análise de texto. Confira o arquivo completo.</p>}
            {application.resumeReadable === false && <p className="font-semibold text-amber-800">A leitura automática do arquivo falhou. Abra o currículo para revisar.</p>}
          </div>
          <button type="button" disabled={Boolean(refreshingFit)} onClick={onRefreshFit} className={actionClass}>
            {refreshingFit === application.id ? 'Recalculando…' : 'Recalcular compatibilidade'}
          </button>
        </div>
      </details>
      {(canAssess || application.aiAssessment) && <details className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
        <summary className="cursor-pointer font-bold text-blue-800">Parecer assistido por IA</summary>
        <p className="mt-2 text-slate-600">Use o parecer como apoio à avaliação do RH.</p>
        {assessmentStale && <p className="mt-2 font-semibold text-amber-800">A vaga ou o currículo mudou desde este parecer.</p>}
        {application.aiAssessment && <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3">{application.aiAssessment}</p>}
        {canAssess && <button type="button" disabled={Boolean(analyzing)} onClick={onAssessment} className={`mt-2 ${actionClass}`}>
          {analyzing === application.id ? 'Gerando parecer…' : application.aiAssessment ? 'Atualizar parecer' : 'Gerar parecer'}
        </button>}
      </details>}
      {application.interview && !upcomingInterview && (
        <section aria-label="Pré-entrevista" className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-slate-800">
          <h6 className="mb-2 font-extrabold text-blue-900">Pré-entrevista registrada</h6>
          <CareerInterviewDetails interview={application.interview} />
        </section>
      )}
      {(application.interviewReview || (stage.id === 'interview' && onInterviewReview)) &&
        <CareerInterviewReview key={application.interviewReview?.updatedAt?.toMillis?.() || 'new'} review={application.interviewReview}
          onSave={stage.id === 'interview' ? onInterviewReview : undefined} />}
      <section aria-label="Classificação da candidatura" className="mt-3 space-y-3 border-t border-slate-100 pt-3">
        {(inProfile || currentNote) && <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
          <h6 className="font-bold">Informação adicional da etapa atual</h6>
          <p className="mt-1 whitespace-pre-wrap break-words">{currentNote || 'Nenhum motivo registrado para esta etapa.'}</p>
          {inProfile && hasStageDate && <p className="mt-1 text-slate-600">
            Etapa iniciada em {stageDate.format(stageStartedAt)} (horário de Brasília){application.stageStart.actorName ? ` · ${application.stageStart.actorName}` : ''}
          </p>}
        </div>}
        {pastNotes.length > 0 && <details className="text-xs text-slate-700">
          <summary className="cursor-pointer font-bold text-blue-800">{inProfile ? 'Histórico de observações por etapa' : 'Informações de outras etapas'}</summary>
          <dl className="mt-2 space-y-2">
            {pastNotes.map(item => <div key={item.id} className="rounded-lg bg-slate-50 p-3">
              <dt className="font-bold">{item.labelSingular || item.label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words">{item.note}</dd>
            </div>)}
          </dl>
        </details>}
        {onStageChange && <div className="flex flex-wrap items-center gap-2">
          {!isRejected && <select aria-label={`Etapa de ${application.name}`} disabled={savingStage} value={stageDraft?.status || stage.id}
            onChange={event => openStageDraft(event.target.value)} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs">
            {CAREER_STAGES.map(item => <option key={item.id} value={item.id}>{item.labelSingular || item.label}</option>)}
          </select>}
          {!stageDraft && <button type="button" onClick={() => openStageDraft(stage.id)} className={actionClass}>
            {currentNote ? 'Editar informação da etapa' : 'Adicionar informação da etapa'}
          </button>}
        </div>}
        {onStageChange && stageDraft && <form onSubmit={submitStage} className="space-y-2 rounded-xl bg-slate-50 p-3">
          <label className="block text-xs font-bold text-slate-700">Informação adicional da etapa (opcional, uso interno)
            <textarea rows={3} maxLength={400} value={stageDraft.note} disabled={savingStage}
              onChange={event => setStageDraft({ ...stageDraft, note: event.target.value })}
              placeholder="Por que o candidato foi classificado nesta etapa?"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={savingStage} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
              {savingStage ? 'Salvando…' : stageDraft.status === stage.id ? 'Salvar informação' : 'Confirmar classificação'}
            </button>
            <button type="button" disabled={savingStage} onClick={() => setStageDraft(null)} className={actionClass}>Cancelar</button>
          </div>
        </form>}
        {onStageChange && !endedEarly && <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onAdvance} className={actionClass}>Pré-selecionar e avisar</button>
          {onInterview && <button type="button" onClick={onInterview} className={actionClass}>{application.interview ? 'Editar pré-entrevista' : 'Agendar pré-entrevista'}</button>}
          <button type="button" onClick={onReject} className="px-2 py-2 text-xs font-bold text-rose-800">Descartar e avisar</button>
        </div>}
      </section>
    </article>
  );
}
