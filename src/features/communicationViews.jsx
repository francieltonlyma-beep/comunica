import ResultSummary from './ResultSummary.jsx';
import { CheckCircle2, Heart, Megaphone, Plus, Trash2, Activity, BookOpen, Clock, Search, TrendingUp, Users, Download, FileText, Filter, Building } from 'lucide-react';
import { Suspense } from 'react';
import { isSurveyManager } from '../../functions/src/surveyModel.mjs';
import { pollFormCompletion, pollOptionResults, pollParticipation, pollVoteCount } from '../pollInsights';
import { DEFAULT_DOCUMENT_FOLDER, documentFileType, documentReviewStatus, normalizeDocumentFolder } from '../documentOrganization';

// Components receive the parent workspace state, guards and element keys.
export function AnnouncementsView({
  TextoComEmojis,
  announcements,
  canViewEngagement,
  currentUser,
  expandedAnnouncements,
  getRelativeDate,
  handleConfirmAnnouncementRead,
  handleDeleteAnnouncement,
  handleLikeAnnouncement,
  setEngagementDetail,
  setExpandedAnnouncements,
  setShowAnnModal
}) {
  return (
            <div data-tour="announcements" className="flex flex-col gap-6 animate-in fade-in duration-300">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                    <Megaphone className="h-5 w-5 text-slate-700" /> Avisos Oficiais e Políticas
                  </h3>
                  <p className="text-slate-500 text-xs mt-1">Acompanhe as diretrizes do RH e da gestão.</p>
                </div>
                {currentUser.isAdmin && (
                  <button
                    onClick={() => setShowAnnModal(true)}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center gap-1.5 shadow flex-shrink-0"
                    type="button"
                  >
                    <Plus className="h-4 w-4" /> Novo Aviso
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {announcements.map((ann) => (
                  <div id={`notification-item-${ann.id}`} key={ann.id} className={`bg-white p-5 rounded-2xl border shadow-sm flex flex-col gap-3 ${ann.category === 'Emergência' ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-200'}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded border ${ann.category === 'Emergência' ? 'bg-rose-600 text-white border-rose-700' : 'bg-slate-100 text-slate-800 border-slate-200'}`}>
                        {ann.category === 'Emergência' ? '🚨 COMUNICADO DE EMERGÊNCIA' : ann.category}
                      </span>
{/* Substitua a linha da data por esta chamada: */}
<span className="text-slate-500 text-xs">
  {getRelativeDate(ann.date || ann.createdAt || ann.timestamp)}
</span>                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-base break-words [overflow-wrap:anywhere]">{ann.title}</h4>
                      <p className={`text-slate-600 text-xs mt-1 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${expandedAnnouncements[ann.id] ? '' : 'line-clamp-4'}`}><TextoComEmojis texto={ann.content} ranges={ann.contentRanges} /></p>
                      {String(ann.content || '').length > 240 && <button type="button" onClick={() => setExpandedAnnouncements(previous => ({ ...previous, [ann.id]: !previous[ann.id] }))} className="mt-2 text-[10px] font-extrabold text-blue-700 hover:underline" aria-expanded={Boolean(expandedAnnouncements[ann.id])}>{expandedAnnouncements[ann.id] ? 'Mostrar menos' : 'Ler comunicado completo'}</button>}
                      {ann.image && (
                        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200">
                          <img src={ann.image} alt={ann.title} loading="lazy" className="block w-full h-auto rounded-xl object-contain" />
                        </div>
                      )}
                    </div>
                    <div className="h-[1px] bg-slate-100 my-1"></div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Por: <strong className="text-slate-700 font-semibold">{ann.author}</strong></span>
                      <div className="flex items-center gap-3">
                        {currentUser.isAdmin && (
                          <button type="button" onClick={() => handleDeleteAnnouncement(ann)} title="Remover comunicado" aria-label={`Remover comunicado ${ann.title}`} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4"/></button>
                        )}
                        <button
                          onClick={() => handleLikeAnnouncement(ann.id)}
                          className={`flex items-center gap-1 text-xs font-semibold ${ann.likedBy?.includes(currentUser.id) ? 'text-blue-900' : 'text-slate-400 hover:text-blue-900'}`}
                          type="button"
                        >
                          <Heart className={`h-4 w-4 ${ann.likedBy?.includes(currentUser.id) ? 'fill-blue-900 text-blue-900' : ''}`} /> {ann.likes}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                      <span className="text-[10px] font-semibold text-slate-500">
                        {ann.readBy?.length || 0} confirmação(ões) de leitura
                      </span>
                      {canViewEngagement && <button type="button" onClick={() => setEngagementDetail({ title: ann.title, readIds: ann.readBy || [], likedIds: ann.likedBy || [] })} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-blue-700 hover:border-blue-200">Ver pessoas</button>}
                      {(ann.readBy || []).includes(currentUser.id) ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Leitura confirmada</span>
                      ) : (
                        <button type="button" onClick={() => handleConfirmAnnouncementRead(ann)} className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-700">
                          Confirmar leitura
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
}

export function PollsView({
  POLL_QUESTION_TYPES,
  SurveyLibrary,
  TextoComEmojis,
  activeCompany,
  activePollsCount,
  currentPollVote,
  currentUser,
  eligiblePollsList,
  employeesList,
  formatDate,
  functionsClient,
  handleVotePoll,
  pendingPollResponses,
  pollAverageParticipation,
  pollEmployeeIds,
  pollFormGroups,
  pollSearch,
  pollTimelineEntries,
  pollViewFilter,
  setActiveTutorial,
  setPollSearch,
  setPollViewFilter,
  setShowPollModal,
  setSurveyResponseGroup,
  todayStr,
  triggerNotification,
  visiblePolls
}) {
  return (
            <div data-tour="polls" className="flex flex-col gap-5 animate-in fade-in duration-300">
              <section data-tour="polls-overview" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-800 p-6 text-white shadow-lg sm:p-7">
                <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-cyan-300/10 blur-2xl" />
                <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-2xl"><span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-100"><Activity className="h-3.5 w-3.5" /> Escuta ativa</span><h3 className="mt-4 text-2xl font-black tracking-tight">Enquetes e clima organizacional</h3><p className="mt-2 max-w-xl text-xs leading-relaxed text-blue-100/80">Transforme opiniões em indicadores claros, acompanhe a participação da equipe e responda às pesquisas sem sair do Comunica.</p><div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={() => setActiveTutorial('polls')} className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"><BookOpen className="h-4 w-4" /> Como usar</button>{currentUser.isAdmin && <button type="button" onClick={() => setShowPollModal(true)} className="rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-blue-950 shadow hover:bg-blue-50">+ Nova pesquisa</button>}</div></div>
                  <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur"><div className="grid h-24 w-24 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#67e8f9 ${pollAverageParticipation * 3.6}deg, rgba(255,255,255,.12) 0deg)` }}><div className="grid h-16 w-16 place-items-center rounded-full bg-blue-950/95 text-center"><strong className="text-xl">{pollAverageParticipation}%</strong><span className="text-[8px] font-bold uppercase text-blue-200">participação</span></div></div><div><strong className="block text-sm">Visão geral</strong><span className="mt-1 block text-[10px] leading-relaxed text-blue-100/75">Média de respostas em todas as perguntas publicadas.</span></div></div>
                </div>
              </section>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { id: 'Todas', label: 'Publicações', value: pollTimelineEntries.length, detail: 'enquetes e pesquisas', tone: 'border-sky-100 bg-sky-50 text-sky-950', labelTone: 'text-sky-700' },
                  { id: 'Ativas', label: 'Perguntas ativas', value: activePollsCount, detail: 'aceitando respostas', tone: 'border-emerald-100 bg-emerald-50 text-emerald-950', labelTone: 'text-emerald-700' },
                  { id: 'Pendentes', label: 'Aguardando você', value: pendingPollResponses, detail: 'respostas pendentes', tone: 'border-amber-100 bg-amber-50 text-amber-950', labelTone: 'text-amber-700' },
                  { id: 'Formulários', label: 'Formulários', value: pollFormGroups.length, detail: 'pesquisas estruturadas', tone: 'border-violet-100 bg-violet-50 text-violet-950', labelTone: 'text-violet-700' },
                ].map(metric => {
                  const active = pollViewFilter === metric.id;
                  return <button key={metric.id} type="button" aria-pressed={active} onClick={() => setPollViewFilter(previous => previous === metric.id && metric.id !== 'Todas' ? 'Todas' : metric.id)} className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${metric.tone} ${active ? 'ring-2 ring-current ring-offset-2' : ''}`}><span className={`text-[10px] font-bold uppercase tracking-wide ${metric.labelTone}`}>{metric.label}</span><strong className="mt-2 block text-2xl">{metric.value}</strong><span className={`text-[10px] ${metric.labelTone}`}>{metric.detail}</span></button>;
                })}
              </div>

              <Suspense fallback={<p>Carregando pesquisas...</p>}><SurveyLibrary polls={eligiblePollsList} companyId={activeCompany?.id} functionsClient={functionsClient} manager={isSurveyManager(currentUser)} onRespond={setSurveyResponseGroup} onNotice={message=>triggerNotification(message)} onError={message=>{if(message)triggerNotification(message,'error');}}/></Suspense>
              {currentUser.isAdmin && pollFormGroups.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><div><h4 className="text-sm font-extrabold text-slate-900">Acompanhamento dos formulários</h4><p className="mt-1 text-xs text-slate-500">Conclusão integral por colaborador.</p></div><TrendingUp className="h-5 w-5 text-cyan-700" /></div><div className="mt-4 grid gap-3 lg:grid-cols-2">{pollFormGroups.map(group => { const completionTargets = group[0].surveyTargetType === 'people' ? (group[0].surveyUserIds || []) : group[0].surveySectorId ? pollEmployeeIds.filter(userId => { const employee = employeesList.find(user => user.id === userId); return [employee?.dept, employee?.department, ...(Array.isArray(employee?.departments) ? employee.departments : []), ...(Array.isArray(employee?.depts) ? employee.depts : [])].map(value => String(value || '').trim()).includes(String(group[0].surveySectorId)); }) : pollEmployeeIds; const completion = pollFormCompletion(group, completionTargets); return <div key={group[0].formId} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-start justify-between gap-3"><div><strong className="block text-xs text-slate-800">{group[0].formTitle}</strong><span className="text-[10px] text-slate-500">{group.length} perguntas · {group[0].isAnonymous ? `${completion.completed} resposta(s) anônima(s)` : `${completion.completed} de ${completionTargets.length} concluíram`}</span></div><strong className="text-sm text-cyan-800">{completion.percentage}%</strong></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400" style={{ width: `${completion.percentage}%` }} /></div></div>; })}</div></section>}

              <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={pollSearch} onChange={event => setPollSearch(event.target.value)} aria-label="Buscar enquete ou formulário" placeholder="Buscar por título ou pergunta" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-xs focus:border-cyan-500 focus:outline-none" /></div><select value={pollViewFilter} onChange={event => setPollViewFilter(event.target.value)} aria-label="Filtrar enquetes" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold"><option>Todas</option><option>Ativas</option><option>Encerradas</option><option>Pendentes</option><option>Formulários</option></select></div>
      {(pollSearch || pollViewFilter !== 'Todas') && <ResultSummary onReset={() => { setPollSearch(''); setPollViewFilter('Todas'); }}>
        {visiblePolls.length} {visiblePolls.length === 1 ? 'enquete encontrada' : 'enquetes encontradas'}
      </ResultSummary>}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{visiblePolls.map(poll => { const total = pollVoteCount(poll); const voted = currentPollVote(poll); const expired = poll.expiresAt && poll.expiresAt < todayStr; const results = pollOptionResults(poll); const showResults = currentUser.isAdmin || voted !== undefined || expired; return <article id={`notification-item-${poll.id}`} key={poll.id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${voted !== undefined ? 'border-emerald-200' : expired ? 'border-slate-200 opacity-90' : 'border-cyan-200'}`}><div className={`h-1.5 ${voted !== undefined ? 'bg-emerald-500' : expired ? 'bg-slate-300' : 'bg-gradient-to-r from-blue-600 to-cyan-400'}`} /><div className="p-5"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-cyan-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-cyan-800">{poll.category || 'Enquete'}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-bold text-slate-600">{POLL_QUESTION_TYPES[poll.type]?.label || 'Escolha única'}</span>{poll.formTitle && <span className="ml-auto text-[9px] font-bold uppercase text-blue-700">Pergunta {poll.formOrder}/{poll.formQuestionCount}</span>}</div>{poll.formTitle && <h4 className="mt-3 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{poll.formTitle}{poll.topicTitle && ` · ${poll.topicTitle}`}</h4>}<h5 className="mt-2 break-words text-base font-extrabold leading-snug text-slate-900">{poll.question}</h5><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500"><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {total} voto(s)</span>{poll.expiresAt && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> até {formatDate(poll.expiresAt)}</span>}{currentUser.isAdmin && <span>{pollParticipation(poll, pollEmployeeIds)}% da equipe</span>}</div><div className="mt-5 flex flex-col gap-2.5">{poll.options.map((option, index) => <button disabled={voted !== undefined || expired} type="button" onClick={() => handleVotePoll(poll, index)} key={`${poll.id}-${index}`} className={`group relative overflow-hidden rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-all ${voted === index ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-100' : 'border-slate-200 text-slate-700 hover:border-cyan-400 hover:bg-cyan-50/40'} disabled:cursor-default`}><span className={`absolute inset-y-0 left-0 ${voted === index ? 'bg-emerald-100/70' : 'bg-cyan-50'}`} style={{ width: `${showResults ? results[index].percentage : 0}%` }} /><span className="relative flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[9px] ${voted === index ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white text-slate-500'}`}>{voted === index ? '✓' : index + 1}</span><TextoComEmojis texto={option} /></span>{showResults && <span className="shrink-0 font-extrabold text-slate-700">{results[index].count} · {results[index].percentage}%</span>}</span></button>)}</div><div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className={`text-[10px] font-semibold ${expired ? 'text-slate-400' : voted !== undefined ? 'text-emerald-700' : 'text-cyan-800'}`}>{expired ? 'Votação encerrada' : voted !== undefined ? 'Resposta registrada com sucesso' : 'Escolha uma alternativa para participar'}</p><span className="text-[9px] text-slate-400">por {poll.author || 'Equipe responsável'}</span></div></div></article>; })}</div>
              {visiblePolls.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Activity className="mx-auto h-8 w-8 text-slate-300" /><strong className="mt-3 block text-sm text-slate-600">Nenhuma enquete encontrada</strong><span className="mt-1 block text-xs text-slate-400">Ajuste a busca ou os filtros para visualizar outras publicações.</span></div>}
            </div>
          );
}

export function DocumentsView({
  DOCUMENT_CATEGORIES,
  TextoComEmojis,
  accessibleDocuments,
  availableDocumentFolders,
  canViewEngagement,
  channelDepts,
  currentUser,
  departmentsList,
  documentCategoryFilter,
  documentDepartmentFilter,
  documentFolderFilter,
  documentReadingFilter,
  documentReviewFilter,
  documentSearch,
  documentSort,
  documentTypeFilter,
  editingDocumentFolder,
  editingDocumentFolderId,
  editingDocumentReviewDate,
  editingDocumentReviewId,
  formatDate,
  handleConfirmDocumentRead,
  handleDeleteDocument,
  handleDownload,
  handleMoveDocument,
  handleUpdateDocumentReview,
  overdueDocumentReviews,
  pendingDocumentReads,
  setActiveTutorial,
  setDocumentCategoryFilter,
  setDocumentDepartmentFilter,
  setDocumentFolderFilter,
  setDocumentReadingFilter,
  setDocumentReviewFilter,
  setDocumentSearch,
  setDocumentSort,
  setDocumentTypeFilter,
  setEditingDocumentFolder,
  setEditingDocumentFolderId,
  setEditingDocumentReviewDate,
  setEditingDocumentReviewId,
  setEngagementDetail,
  setShowDocumentFilters,
  setShowDocumentModal,
  showDocumentFilters,
  todayStr,
  upcomingDocumentReviews,
  visibleDocuments
}) {
  return (
            <div data-tour="documents" className="flex flex-col gap-6 animate-in fade-in duration-300">
              <div data-tour="documents-overview" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-800"><FileText className="h-5 w-5" /> Central de Documentos</h3>
                  <p className="mt-1 text-xs text-slate-500">Encontre arquivos por pasta, categoria, setor ou tipo.</p>
                </div>
                <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setActiveTutorial('documents')} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"><BookOpen className="h-4 w-4" /> Como usar</button>{currentUser.isAdmin && <button type="button" onClick={() => setShowDocumentModal(true)} className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-slate-800"><Plus className="h-4 w-4" /> Adicionar documento</button>}</div>
              </div>
              <div data-tour="documents-filters" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600"><span className="mr-auto"><strong className="text-slate-900">{accessibleDocuments.length}</strong> documentos disponíveis</span><button type="button" onClick={() => setDocumentReadingFilter(value => value === 'Pendentes' ? 'Todos' : 'Pendentes')} className={`rounded-full px-3 py-1.5 font-bold ${documentReadingFilter === 'Pendentes' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800'}`}>{pendingDocumentReads} leituras pendentes</button><button type="button" onClick={() => setDocumentReviewFilter(value => value === 'vencida' ? 'Todas' : 'vencida')} className={`rounded-full px-3 py-1.5 font-bold ${documentReviewFilter === 'vencida' ? 'bg-rose-700 text-white' : 'bg-rose-50 text-rose-800'}`}>{overdueDocumentReviews} revisões vencidas</button><button type="button" onClick={() => setDocumentReviewFilter(value => value === 'proxima' ? 'Todas' : 'proxima')} className={`rounded-full px-3 py-1.5 font-bold ${documentReviewFilter === 'proxima' ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-800'}`}>{upcomingDocumentReviews} próximas revisões</button></div>
                <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={documentSearch} onChange={event => setDocumentSearch(event.target.value)} className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-blue-400" placeholder="Buscar título, descrição, nome do arquivo ou etiqueta..." aria-label="Buscar documentos" /></div>
                <div className="flex flex-wrap gap-2" aria-label="Pastas de documentos"><button type="button" onClick={() => setDocumentFolderFilter('Todas as pastas')} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${documentFolderFilter === 'Todas as pastas' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>Todas as pastas</button>{availableDocumentFolders.map(folder => <button key={folder} type="button" onClick={() => setDocumentFolderFilter(folder)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${documentFolderFilter === folder ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{folder}</button>)}</div>
                <button type="button" onClick={() => setShowDocumentFilters(value => !value)} className="flex items-center gap-1 text-xs font-bold text-blue-700 sm:hidden" aria-expanded={showDocumentFilters}><Filter className="h-4 w-4" /> {showDocumentFilters ? 'Ocultar filtros' : 'Mais filtros'}</button>
                <div className={`${showDocumentFilters ? 'grid' : 'hidden'} grid-cols-1 gap-2 sm:grid sm:grid-cols-2 xl:grid-cols-4`}>
                  <select aria-label="Filtrar categoria" value={documentCategoryFilter} onChange={event => setDocumentCategoryFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"><option value="Todos">Todas as categorias</option>{DOCUMENT_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}</select>
                  <select aria-label="Filtrar setor" value={documentDepartmentFilter} onChange={event => setDocumentDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"><option value="Todos os setores">Todos os setores</option><option value="all">Compartilhados com todos</option>{departmentsList.filter(dept => channelDepts.includes(dept.id)).map(dept => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select>
                  <select aria-label="Filtrar tipo de arquivo" value={documentTypeFilter} onChange={event => setDocumentTypeFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"><option value="Todos os tipos">Todos os tipos</option>{['PDF', 'Imagem', 'Planilha', 'Texto', 'Outros'].map(type => <option key={type} value={type}>{type}</option>)}</select>
                  <select aria-label="Ordenar documentos" value={documentSort} onChange={event => setDocumentSort(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700"><option value="recentes">Mais recentes</option><option value="titulo">Título de A a Z</option></select>
                </div>
                <ResultSummary onReset={() => {
                  setDocumentSearch(''); setDocumentCategoryFilter('Todos'); setDocumentFolderFilter('Todas as pastas');
                  setDocumentDepartmentFilter('Todos os setores'); setDocumentTypeFilter('Todos os tipos');
                  setDocumentReadingFilter('Todos'); setDocumentReviewFilter('Todas'); setDocumentSort('recentes');
                }}>Exibindo {visibleDocuments.length} de {accessibleDocuments.length} documentos</ResultSummary>
              </div>
              <div data-tour="documents-list" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleDocuments.map(item => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><div className="flex items-center gap-2"><FileText className="h-5 w-5 shrink-0 text-blue-700" /><h4 className="break-words text-sm font-extrabold text-slate-800">{item.title}</h4></div><div className="mt-2 flex flex-wrap gap-1"><span className="inline-flex rounded-full bg-blue-50 px-2 py-1 text-[9px] font-extrabold uppercase text-blue-700">{item.category || 'Geral'}</span><span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-700">{documentFileType(item)}</span></div></div>
                      {currentUser.isAdmin && <button type="button" onClick={() => handleDeleteDocument(item.id)} className="text-rose-500 hover:text-rose-700" title="Remover documento"><Trash2 className="h-4 w-4" /></button>}
                    </div>
                    {item.description && <p className="text-xs leading-relaxed text-slate-600"><TextoComEmojis texto={item.description} /></p>}
                    <div className="text-[10px] font-semibold text-slate-600">Pasta: {normalizeDocumentFolder(item.folder)}{currentUser.isAdmin && editingDocumentFolderId !== item.id && <button type="button" onClick={() => { setEditingDocumentFolderId(item.id); setEditingDocumentFolder(item.folder || ''); }} className="ml-2 text-blue-700 hover:underline" aria-label={`Mudar pasta de ${item.title}`}>Mudar</button>}</div>
                    {currentUser.isAdmin && editingDocumentFolderId === item.id && <div className="flex flex-wrap gap-2"><input value={editingDocumentFolder} onChange={event => setEditingDocumentFolder(event.target.value)} maxLength={60} list="document-folder-suggestions" placeholder={DEFAULT_DOCUMENT_FOLDER} aria-label={`Nova pasta de ${item.title}`} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /><button type="button" onClick={() => handleMoveDocument(item)} className="rounded-lg bg-blue-700 px-2 py-1.5 text-xs font-bold text-white">Salvar</button><button type="button" onClick={() => setEditingDocumentFolderId(null)} className="text-xs text-slate-500">Cancelar</button></div>}
                    <div className="flex flex-wrap gap-1"><span className="w-max rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold uppercase text-slate-600">{item.accessMode === 'people' ? `${item.allowedUserIds?.length || 0} pessoa(s) selecionada(s)` : item.accessMode === 'department' ? departmentsList.find(dept => dept.id === item.dept)?.name || item.dept : item.dept === 'all' ? 'Toda a empresa' : departmentsList.find(dept => dept.id === item.dept)?.name || item.dept}</span>{item.accessMode === 'people' && <span className="w-max rounded-full bg-blue-50 px-2 py-1 text-[9px] font-bold uppercase text-blue-700">Acesso restrito</span>}</div>
                    {(item.tags || []).length > 0 && <div className="flex flex-wrap gap-1.5">{item.tags.map(tag => <span key={tag} className="rounded-md bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-600">#{tag}</span>)}</div>}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500"><span>Versão {item.version || '1.0'}</span>{item.reviewDate && <span>Revisão: {formatDate(item.reviewDate)}</span>}</div>
                    {documentReviewStatus(item.reviewDate, todayStr) === 'vencida' && <span className="w-max rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700">Revisão vencida</span>}
                    {documentReviewStatus(item.reviewDate, todayStr) === 'proxima' && <span className="w-max rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700">Revisão nos próximos 30 dias</span>}
                    {currentUser.isAdmin && editingDocumentReviewId !== item.id && <button type="button" onClick={() => { setEditingDocumentReviewId(item.id); setEditingDocumentReviewDate(item.reviewDate || ''); }} className="w-max text-[10px] font-bold text-blue-700 hover:underline">Atualizar prazo de revisão</button>}
                    {currentUser.isAdmin && editingDocumentReviewId === item.id && <div className="flex flex-wrap items-center gap-2"><input type="date" value={editingDocumentReviewDate} onChange={event => setEditingDocumentReviewDate(event.target.value)} aria-label={`Novo prazo de revisão de ${item.title}`} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /><button type="button" disabled={!editingDocumentReviewDate} onClick={() => handleUpdateDocumentReview(item)} className="rounded-lg bg-blue-700 px-2 py-1.5 text-xs font-bold text-white disabled:opacity-50">Salvar</button><button type="button" onClick={() => setEditingDocumentReviewId(null)} className="text-xs text-slate-500">Cancelar</button></div>}
                    {currentUser.isAdmin && (item.reviewHistory || []).length > 0 && <details className="text-[10px] text-slate-500"><summary className="cursor-pointer font-semibold">Histórico de prazos ({item.reviewHistory.length})</summary><ul className="mt-1 space-y-1">{[...item.reviewHistory].reverse().map((entry, index) => <li key={`${entry.changedAt}-${index}`}>{entry.previousDate ? formatDate(entry.previousDate) : 'Sem data'} → {formatDate(entry.nextDate)} · {entry.changedByName || 'Administrador'}</li>)}</ul></details>}
                    {item.requiredRead && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10px] font-semibold text-amber-800"><span>Leitura obrigatória {canViewEngagement ? `· ${item.readBy?.length || 0} confirmações` : ''}</span>{canViewEngagement && <button type="button" onClick={() => setEngagementDetail({ title: item.title, readIds: item.readBy || [], likedIds: [] })} className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[9px] font-bold text-amber-800">Ver pessoas</button>}{!(item.readBy || []).includes(currentUser.id) && <button type="button" onClick={() => handleConfirmDocumentRead(item)} className="rounded-lg bg-amber-600 px-2 py-1 text-[9px] font-bold text-white hover:bg-amber-700">Confirmar leitura</button>}{(item.readBy || []).includes(currentUser.id) && <span className="text-emerald-700">· confirmada</span>}</div>}
                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3"><span className="text-[10px] text-slate-400">Por {item.author}</span><button type="button" onClick={() => handleDownload(item.file, item.file?.name)} className="flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"><Download className="h-4 w-4" /> Abrir</button></div>
                  </div>
                ))}
                {visibleDocuments.length === 0 && <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs italic text-slate-400">Nenhum documento encontrado com esses filtros.</div>}
              </div>
              <datalist id="document-folder-suggestions">{availableDocumentFolders.filter(folder => folder !== DEFAULT_DOCUMENT_FOLDER).map(folder => <option key={folder} value={folder} />)}</datalist>
            </div>
          );
}

export function SectorsView({
  TextoComEmojis,
  channelDepts,
  currentUser,
  departmentsList,
  filteredSectorPosts,
  formatSectorPostDate,
  handleDeletePost,
  isAutomaticSectorPost,
  openSectorPublication,
  sectorFilter,
  sectorPostType,
  setNewPost,
  setSectorFilter,
  setSectorPostLimit,
  setSectorPostType,
  setShowPostModal,
  todayStr,
  visibleSectorPosts,
  yesterday
}) {
  return (
            <div data-tour="sectors" className="flex flex-col gap-6 animate-in fade-in duration-300">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                    <Building className="h-5 w-5 text-slate-700" /> Canais de Setor
                  </h3>
                  <p className="text-slate-500 text-xs mt-1">Feed de novidades e manuais compartilhados entre as equipes.</p>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <select
                    value={sectorFilter}
                    onChange={(e) => { setSectorFilter(e.target.value); setSectorPostLimit(8); }}
                    className="px-3 py-2 w-full sm:w-auto rounded-xl border border-slate-200 text-xs focus:outline-none flex-1"
                  >
                    <option value="all">Todos os meus setores</option>
                    {departmentsList.filter(d => channelDepts.includes(d.id)).map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                  <select value={sectorPostType} onChange={event => { setSectorPostType(event.target.value); setSectorPostLimit(8); }} aria-label="Filtrar origem das publicações" className="px-3 py-2 w-full sm:w-auto rounded-xl border border-slate-200 bg-white text-xs focus:outline-none flex-1"><option value="all">Todas as publicações</option><option value="human">Publicações da equipe</option><option value="automatic">Avisos automáticos</option></select>
                  <button
                    onClick={() => { setNewPost(prev => ({ ...prev, depts: [sectorFilter === 'all' ? (channelDepts[0] || 'rh') : sectorFilter] })); setShowPostModal(true); }}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center gap-1.5 shadow flex-shrink-0"
                    type="button"
                  >
                    <Plus className="h-4 w-4" /> Postar
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-4">
                {visibleSectorPosts.map((post) => (
                  <div id={`notification-item-${post.id}`} key={post.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5"><span className="bg-slate-100 text-slate-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded border border-slate-200 uppercase">{departmentsList.find(d => d.id === post.dept)?.name || post.dept}</span>{isAutomaticSectorPost(post) && <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-700">Aviso automático</span>}</div>
                      <span className="text-[10px] text-slate-500 font-semibold" title={post.date}>{formatSectorPostDate(post.date, todayStr, yesterday)}</span>
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-base break-words [overflow-wrap:anywhere]">{post.title}</h4>
                      <p className="text-slate-600 text-xs mt-1 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] line-clamp-3"><TextoComEmojis texto={post.content} ranges={post.contentRanges} /></p>
                      {post.tags && post.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {post.tags.map(t => <span key={t} className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">#{t}</span>)}
                        </div>
                      )}
                      {post.image && (
                        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200">
                          <img src={post.image} alt={post.title} loading="lazy" className="block w-full h-auto rounded-xl object-contain" />
                        </div>
                      )}
                    </div>
                    <div className="h-[1px] bg-slate-100 my-1"></div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Por: <strong className="text-slate-700 font-semibold">{post.author}</strong></span>
                      <div className="flex items-center gap-3">
                        {(currentUser.isAdmin || currentUser.id === post.authorId) && (
                          <button onClick={() => handleDeletePost(post.id)} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4"/></button>
                        )}
                        <button type="button" onClick={() => openSectorPublication(post)} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">Abrir publicação</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {filteredSectorPosts.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">Nenhuma publicação encontrada com os filtros selecionados.</div>}
              {visibleSectorPosts.length < filteredSectorPosts.length && <button type="button" onClick={() => setSectorPostLimit(previous => previous + 8)} className="self-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-extrabold text-blue-700 shadow-sm hover:border-blue-200 hover:bg-blue-50">Mostrar mais {Math.min(8, filteredSectorPosts.length - visibleSectorPosts.length)} publicação(ões)</button>}
            </div>
          );
}
