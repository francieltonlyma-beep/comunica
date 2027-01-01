import ResultSummary from './ResultSummary.jsx';
import { Briefcase, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { CAREER_STAGES, careerDateMs, careerFitScore, careerStageAge } from '../careerTriage.js';
import CareerStageTiming from '../CareerStageTiming.jsx';
import CareerVacancyHistory from '../CareerVacancyHistory.jsx';
import { CareerVacancyPublishedDetails } from '../CareerVacancyDetails.jsx';
import { HiredList } from '../PeopleFlow.jsx';
import { Suspense, useState } from 'react';
import { canEditCareerVacancy, careerVacancyEditDeadline, isCareerVacancyOpen } from '../../functions/src/careerVacancyAvailability.mjs';
import { doc } from 'firebase/firestore';

const CareerShareLink = ({ url, storageKey, copy }) => {
  const [greeting, setGreeting] = useState(() => {
    try { return localStorage.getItem(storageKey) ?? 'Olá! Confira nossas vagas abertas e envie seu currículo pelo link abaixo.'; }
    catch { return 'Olá! Confira nossas vagas abertas e envie seu currículo pelo link abaixo.'; }
  });
  return <div className="mt-4 space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
    <label className="block text-sm font-bold text-blue-950">Saudação para compartilhar
      <textarea value={greeting} maxLength={600} rows={2} onChange={event => {
        setGreeting(event.target.value);
        try { localStorage.setItem(storageKey, event.target.value); } catch { /* Remains available for this session. */ }
      }} className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-blue-950" />
    </label>
    <label className="block text-sm font-bold text-blue-950">Link de inscrição nas vagas da empresa
      <input readOnly value={url} onFocus={event => event.target.select()} className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-blue-950" />
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => copy(greeting)} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white">Copiar mensagem e link</button>
      <a href={url} target="_blank" rel="noreferrer" className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800">Abrir página de vagas</a>
    </div>
  </div>;
};

// Components receive the parent workspace state, guards and element keys.
export function CareersView({
  ExternalDesk,
  activeCompany,
  applicationRetentionMs,
  callGemini,
  canPrepareAdmission,
  careerActiveScope,
  careerAgendaState,
  careerApplicationDetail,
  careerApplications,
  careerAverageFit,
  careerCandidateSearch,
  careerCities,
  careerCityFilter,
  careerComparisonApplications,
  careerDetailSelected,
  careerExpired,
  careerExpiring,
  careerFilteredApplications,
  careerFilteredPeople,
  careerFilteredScope,
  careerFitFilter,
  careerNow,
  careerOpportunityTitle,
  careerQueueFilter,
  careerRegistrationUrl,
  careerRoleFilter,
  careerRoleNames,
  careerSectorFilter,
  careerSelectedVacancy,
  careerSort,
  careerSourceFilter,
  careerStageFilter,
  careerStageGroups,
  careerTimingGroups,
  careerToday,
  careerVacancyCounts,
  careerVacancyDetail,
  careerVacancyFilter,
  careerVacancyOptions,
  careerVacancySearch,
  careerVacancyStatus,
  careerViewMode,
  careerVisibleGroups,
  careerVisibleVacancies,
  careerWorkspace,
  confidentialPersonnel,
  confirmCareerCleanup,
  copyCareerRegistrationUrl,
  db,
  dbUser,
  departmentsList,
  editPublishedVacancy,
  editVacancyDeadline,
  getTenantCollection,
  handleArchiveVacancy,
  handleCloseVacancy,
  handlePurgeExpiredCareers,
  openCareerApplicationDetail,
  openCareerApplications,
  openCareerVacancy,
  openVacancyForm,
  prepareHiredAdmission,
  renderCareerCandidateCard,
  returnToCareerBoard,
  saveVacancyDeadline,
  savingVacancyDeadline,
  setActiveTutorial,
  setCareerApplicationSelection,
  setCareerCandidateSearch,
  setCareerCityFilter,
  setCareerComparisonIds,
  setCareerFitFilter,
  setCareerLibraryCompanyId,
  setCareerQueueFilter,
  setCareerRoleFilter,
  setCareerSectorFilter,
  setCareerSort,
  setCareerSourceFilter,
  setCareerStageFilter,
  setCareerVacancyDetailId,
  setCareerVacancyFilter,
  setCareerVacancySearch,
  setCareerVacancyStatus,
  setCareerViewMode,
  setCareerWorkspace,
  setConfirmCareerCleanup,
  setVacancyDeadlineDraft,
  vacancyDeadlineDraft,
  vacancyEditorDate
}) {
  return (
            <div data-tour="careers" className="flex flex-col gap-4">
              <header data-tour="careers-overview" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                    <Briefcase className="h-5 w-5 text-blue-700" /> Banco de Talentos
                  </h3>
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <button type="button" onClick={() => setActiveTutorial('careers')} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700">Como usar</button>
                    <button type="button" onClick={() => setCareerLibraryCompanyId(activeCompany?.id)} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700">Pré-cadastros de vagas</button>
                    <button type="button" onClick={() => openVacancyForm()} className="rounded-lg bg-blue-700 px-3 py-2 text-white">Nova vaga</button>
                  </div>
                </div>
                {canPrepareAdmission && careerAgendaState === 'ready' && (
                  <HiredList key={JSON.stringify([activeCompany.id,dbUser.uid])}
                    applications={careerApplications.filter(item=>item.status==='hired').sort((a,b)=>careerDateMs(b.stageStart?.at || b.createdAt)-careerDateMs(a.stageStart?.at || a.createdAt))}
                    title={careerOpportunityTitle} onAdmission={prepareHiredAdmission}
                    onProfile={id=>{setCareerWorkspace('triage');openCareerApplicationDetail(id);}} />
                )}
                {careerRegistrationUrl && <CareerShareLink key={careerRegistrationUrl + dbUser.uid}
                  url={careerRegistrationUrl} storageKey={`career-share-greeting:${activeCompany.id}:${dbUser.uid}`}
                  copy={copyCareerRegistrationUrl} />}
                <nav aria-label="Banco de Talentos" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  {[['vacancies', 'Vagas'], ['triage', 'Triagem']].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={careerWorkspace === value} onClick={() => {
                      if (value === 'vacancies') setCareerVacancyDetailId('');
                      setCareerApplicationSelection(null);
                      setCareerWorkspace(value);
                    }}
                      className="rounded-lg px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">{label}</button>
                  ))}
                </nav>
              </header>
              {careerWorkspace === 'vacancies' && (
                <section className="space-y-3" aria-label="Gestão de vagas">
                  {careerVacancyDetail ? <button type="button" onClick={() => setCareerWorkspace('triage')} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-blue-800">
                    Voltar à triagem
                  </button> : <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                    <label className="relative min-w-0 flex-1 basis-52">
                      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input aria-label="Buscar vagas" placeholder="Buscar por título ou local" value={careerVacancySearch} onChange={event => setCareerVacancySearch(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
                    </label>
                    <select aria-label="Situação da vaga" value={careerVacancyStatus} onChange={event => setCareerVacancyStatus(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                      <option value="current">Abertas e encerradas</option>
                      <option value="open">Abertas para inscrição</option>
                      <option value="closed">Encerradas</option>
                      <option value="archived">Arquivadas</option>
                    </select>
                    {careerRoleFilter && <button type="button" className="px-2 py-2 text-xs font-bold text-blue-800" onClick={() => setCareerRoleFilter('')}>
                      Limpar cargo: {careerRoleNames.get(careerRoleFilter) || 'Selecionado'}
                    </button>}
                    <select aria-label="Setor da vaga" value={careerSectorFilter} onChange={event => setCareerSectorFilter(event.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                      <option value="">Todos os setores</option>
                      {departmentsList.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                    </select>
                    <span className="text-xs text-slate-600">{careerVisibleVacancies.length} {careerVisibleVacancies.length === 1 ? 'vaga' : 'vagas'}</span>
                  </div>}
                  <div className={careerVacancyDetail ? 'grid gap-3' : 'grid items-start gap-3 lg:grid-cols-2'}>
                    {(careerVacancyDetail ? [careerVacancyDetail] : careerVisibleVacancies).map(vacancy => {
                      const open = isCareerVacancyOpen(vacancy, careerToday);
                      const archived = vacancy.status === 'archived';
                      const published = vacancy.status === 'published';
                      const canEdit = canEditCareerVacancy(vacancy);
                      const editDeadline = careerVacancyEditDeadline(vacancy);
                      const editing = vacancyDeadlineDraft?.id === vacancy.id && vacancyDeadlineDraft.companyId === activeCompany?.id;
                      const deadline = /^\d{4}-\d{2}-\d{2}$/.test(vacancy.closesAt || '')
                        ? `Inscrições até ${vacancy.closesAt.split('-').reverse().join('/')}`
                        : vacancy.closesAt ? 'Prazo inválido' : 'Sem prazo de inscrição';

                      return (
                        <article key={vacancy.id} id={`career-vacancy-${vacancy.id}`} tabIndex={-1} className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm focus:outline-blue-600">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="break-words text-base font-extrabold text-slate-900">{vacancy.title}</h4>
                              <p className="mt-0.5 text-xs text-slate-600">{vacancy.location || 'Local não informado'}{vacancy.mode && ` · ${vacancy.mode}`}</p>
                              {vacancy.positions > 1 && <p className="mt-1 text-xs text-slate-600">{vacancy.positions} posições</p>}
                              {vacancy.sectorId && <p className="mt-1 text-xs font-semibold text-blue-800">{departmentsList.find(department => department.id === vacancy.sectorId)?.name || 'Setor indisponível'}</p>}
                            </div>
                            <span className={`rounded-lg px-2 py-1 text-xs font-semibold ${open ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                              {open ? 'Aberta para inscrição' : archived ? 'Arquivada' : published ? 'Prazo encerrado' : 'Encerrada'}
                            </span>
                          </div>
                          <p className="mt-3 text-xs font-semibold text-slate-600">{deadline}</p>
                          {published && <p className="mt-1 text-xs text-slate-600">{canEdit ? `Edição até ${vacancyEditorDate.format(editDeadline)}` : 'Prazo de edição encerrado'}</p>}
                          <details className="mt-3 text-xs text-slate-700">
                            <summary className="cursor-pointer font-bold text-blue-800">Descrição e requisitos</summary>
                            <p className="mt-3 whitespace-pre-wrap break-words">{vacancy.description}</p>
                            <CareerVacancyPublishedDetails details={vacancy.details} />
                            <p className="mt-3">Competências: {(vacancy.skills || []).join(', ') || 'Não especificadas'} · Quiz: {(vacancy.quiz || []).length} perguntas</p>
                          </details>
                          <CareerVacancyHistory key={activeCompany.id + vacancy.id} vacancyRef={doc(getTenantCollection('vacancies'), vacancy.id)} revision={vacancy.changeId || ''} />
                          {editing && <form onSubmit={saveVacancyDeadline} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                            <label className="grid gap-1 text-xs font-semibold text-slate-700">Inscrições até (opcional)
                              <input type="date" min={careerToday} value={vacancyDeadlineDraft.deadline} onChange={event => setVacancyDeadlineDraft(current => ({...current, deadline: event.target.value}))} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs" />
                            </label>
                            <button type="submit" disabled={savingVacancyDeadline} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{vacancyDeadlineDraft.reopen ? 'Salvar e reabrir' : 'Salvar prazo'}</button>
                            <button type="button" disabled={savingVacancyDeadline} onClick={() => setVacancyDeadlineDraft(null)} className="px-2 py-2 text-xs font-bold text-slate-600">Cancelar</button>
                          </form>}
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                            <button type="button" onClick={() => {
                              openCareerApplications(vacancy.id, '', {source: 'vacancy'});
                            }} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 font-bold text-blue-800">
                              Candidaturas ativas ({careerVacancyCounts.get(vacancy.id) || 0}) <ChevronRight aria-hidden="true" className="h-4 w-4" />
                            </button>
                            <div className="flex flex-wrap gap-3">
                              {canEdit && published && !editing && <button type="button" onClick={() => editPublishedVacancy(vacancy)} className="py-2 font-bold text-blue-800">Editar vaga</button>}
                              {canEdit && vacancy.status === 'closed' && !editing && <button type="button" onClick={() => editVacancyDeadline(vacancy)} className="py-2 font-bold text-blue-800">Editar prazo</button>}
                              <button type="button" onClick={() => handleCloseVacancy(vacancy)} className="py-2 font-bold text-blue-800">{published ? 'Encerrar vaga' : 'Reabrir vaga'}</button>
                              {!published && <button type="button" onClick={() => handleArchiveVacancy(vacancy)} className="py-2 font-bold text-slate-600">{archived ? 'Desarquivar' : 'Arquivar'}</button>}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {!careerVacancyDetail && !careerVisibleVacancies.length && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">Nenhuma vaga encontrada.</p>}
                </section>
              )}
              {careerWorkspace === 'triage' && (careerDetailSelected ? (
                <section aria-label="Candidatura selecionada" className="w-full max-w-3xl space-y-3">
                  <button type="button" onClick={returnToCareerBoard}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-blue-800">
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" /> {careerViewMode === 'pipeline' ? 'Voltar ao quadro' : 'Voltar à lista'}
                  </button>
                  {careerApplicationDetail ? renderCareerCandidateCard(careerApplicationDetail, true)
                    : careerAgendaState === 'loading'
                      ? <p role="status" className="rounded-xl bg-white p-4 text-sm text-slate-700">Carregando candidatura…</p>
                      : <p id="career-application-unavailable" tabIndex={-1} className="rounded-xl bg-white p-4 text-sm text-slate-700">Candidatura indisponível para este acesso.</p>}
                </section>
              ) : <>
                <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Filtros da triagem">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5" aria-label="Origem da candidatura" role="group">
                      {[['all', 'Todas as origens'], ['vacancy', 'Inscrições em vagas'], ['talent_pool', 'Futuras oportunidades']].map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={careerSourceFilter === value} onClick={() => {
                          setCareerSourceFilter(value);
                          if ((value === 'vacancy' && !careerSelectedVacancy) || (value === 'talent_pool' && careerSelectedVacancy)) {
                            setCareerVacancyFilter('all');
                          }
                          setCareerCityFilter('all');
                        }} className="rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">{label}</button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-lg bg-slate-100 p-1" aria-label="Visualização" role="group">
                      {[['list', 'Lista'], ['pipeline', 'Quadro']].map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={careerViewMode === value} onClick={() => setCareerViewMode(value)}
                          className="rounded-md px-3 py-1.5 text-xs font-bold text-slate-600 aria-pressed:bg-white aria-pressed:text-blue-800 aria-pressed:shadow-sm">{label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="relative">
                      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input aria-label="Buscar candidato" value={careerCandidateSearch} onChange={event => setCareerCandidateSearch(event.target.value)} placeholder="Nome, e-mail, cidade ou oportunidade" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
                    </label>
                    <select aria-label="Filtrar oportunidade" value={careerVacancyFilter} onChange={event => { setCareerVacancyFilter(event.target.value); setCareerCityFilter('all'); }} className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                      <option value="all">{careerSourceFilter === 'talent_pool' ? 'Todos os cargos' : 'Todas as oportunidades'}</option>
                      {careerVacancyOptions.map(vacancy => <option key={vacancy.id} value={vacancy.id}>{vacancy.title}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select aria-label="Filtrar aderência" value={careerFitFilter} onChange={event => setCareerFitFilter(event.target.value)} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2">
                      <option value="all">Toda aderência</option><option value="scored">Aderência calculada</option><option value="high">Alta (75% ou mais)</option>
                      <option value="medium">Média (50% a menos de 75%)</option><option value="low">Baixa (abaixo de 50%)</option><option value="unscored">Sem cálculo</option>
                    </select>
                    <select aria-label="Filtrar cidade" value={careerCityFilter} onChange={event => setCareerCityFilter(event.target.value)} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2">
                      <option value="all">Todas as cidades</option>{careerCities.map(city => <option key={city} value={city}>{city}</option>)}
                    </select>
                    <select aria-label="Filtrar pendências" value={careerQueueFilter} onChange={event => { setCareerQueueFilter(event.target.value); if(event.target.value==='retention') setCareerStageFilter('all'); setCareerCityFilter('all'); }} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2">
                      <option value="all">Qualquer pendência</option><option value="updated">Currículos atualizados</option><option value="interview-review">Entrevistas sem avaliação</option><option value="stalled">Candidaturas paradas</option><option value="retention">Vencidos ou a vencer em 15 dias</option>
                    </select>
                    <select aria-label="Ordenar candidaturas" value={careerSort} onChange={event => setCareerSort(event.target.value)} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2">
                      <option value="recent">Mais recentes</option><option value="oldest-stage">Mais tempo na etapa</option><option value="fit">Maior aderência</option><option value="name">Nome A–Z</option>
                    </select>
                    {careerSelectedVacancy && <button type="button" onClick={() => openCareerVacancy(careerSelectedVacancy)} className="px-2 py-2 font-bold text-blue-800">Ver vaga</button>}

                  </div>
                  <ResultSummary onReset={() => {
                  setCareerSourceFilter('all'); setCareerVacancyFilter('all'); setCareerStageFilter('active');
                  setCareerFitFilter('all'); setCareerCityFilter('all'); setCareerQueueFilter('all');
                  setCareerCandidateSearch(''); setCareerSort('recent');
                }}>
                  {careerStageFilter === 'active' ? 'Candidaturas ativas' : 'Triagem'} · {careerSort === 'oldest-stage' ? 'Mais tempo na etapa' : careerSort === 'fit' ? 'Maior aderência' : careerSort === 'name' ? 'Nome A–Z' : 'Mais recentes'}
                </ResultSummary>
                <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3" role="group" aria-label="Etapas da seleção">
                    {[{id:'active',label:'Ativas'}, {id:'finished',label:'Finalizadas'}, {id: 'all', label: 'Todas as etapas'}, ...CAREER_STAGES].map(stage => (
                      <button key={stage.id} type="button" aria-pressed={careerStageFilter === stage.id} onClick={() => setCareerStageFilter(stage.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 aria-pressed:border-blue-300 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                        {stage.color && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${stage.color}`} />}
                        {stage.label} <span className="font-extrabold tabular-nums">{stage.id === 'active' ? careerActiveScope.length : stage.id === 'finished' ? careerFilteredScope.length-careerActiveScope.length : stage.id === 'all' ? careerFilteredScope.length : careerStageGroups[stage.id].length}</span>
                      </button>
                    ))}
                  </div>
                </section>
                {confidentialPersonnel && dbUser && activeCompany?.id && <Suspense fallback={null}><ExternalDesk key={activeCompany.id} db={db} company={activeCompany.id} uid={dbUser.uid} scope="interviews" kind="Entrevista" ai={callGemini} titleFor={careerOpportunityTitle} applications={careerFilteredApplications.filter(a=>applicationRetentionMs(a)>careerNow)} /></Suspense>}
                {careerTimingGroups && <CareerStageTiming rows={careerTimingGroups} stage={careerStageFilter} now={careerNow}
                  selectStage={stage => { setCareerStageFilter(stage); setCareerQueueFilter('all'); }}
                  selectStalled={stage => { setCareerStageFilter(stage); setCareerQueueFilter('stalled'); }} />}
                {(careerExpired > 0 || careerExpiring > 0) && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <button type="button" onClick={() => openCareerApplications('all', '', {queue: 'retention'})} className="font-bold hover:underline">
                    Prazos de retenção ({careerExpired} vencidos, {careerExpiring} a vencer)
                  </button>
                  {careerExpired > 0 && !confirmCareerCleanup && <button type="button" onClick={() => setConfirmCareerCleanup(true)} className="ml-auto font-bold text-rose-800">Remover vencidos</button>}
                  {confirmCareerCleanup && <>
                    <span>Remover definitivamente as candidaturas e os arquivos vencidos?</span>
                    <button type="button" onClick={handlePurgeExpiredCareers} className="rounded-lg bg-rose-700 px-3 py-2 font-bold text-white">Confirmar limpeza</button>
                    <button type="button" onClick={() => setConfirmCareerCleanup(false)} className="px-2 py-2 font-bold">Cancelar</button>
                  </>}
                </div>}
                {careerComparisonApplications.length > 0 && <details open className="rounded-2xl border border-blue-100 bg-white p-4 text-xs shadow-sm">
                  <summary className="cursor-pointer font-bold text-blue-800">Comparação ({careerComparisonApplications.length} de 3)</summary>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left">
                      <thead><tr><th className="p-2">Candidatura</th>{careerComparisonApplications.map(application => <th key={application.id} scope="col" className="min-w-32 p-2">
                        {application.name}<span className="block font-normal text-slate-600">{careerOpportunityTitle(application)}</span>
                        <button type="button" onClick={() => setCareerComparisonIds(ids => ids.filter(id => id !== application.id))} className="mt-1 font-semibold text-blue-800">Remover da comparação</button>
                      </th>)}</tr></thead>
                      <tbody>
                        <tr className="border-t border-slate-100"><th scope="row" className="p-2">Aderência</th>{careerComparisonApplications.map(application => <td key={application.id} className="p-2">{careerFitScore(application.fit?.percentage) === null ? '—' : `${application.fit.percentage}%`}</td>)}</tr>
                        <tr className="border-t border-slate-100"><th scope="row" className="p-2">Competências</th>{careerComparisonApplications.map(application => <td key={application.id} className="p-2">{(application.fit?.matched || []).join(', ') || '—'}</td>)}</tr>
                        <tr className="border-t border-slate-100"><th scope="row" className="p-2">Cidade</th>{careerComparisonApplications.map(application => <td key={application.id} className="p-2">{application.city || '—'}</td>)}</tr>
                      </tbody>
                    </table>
                  </div>
                </details>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 id="career-application-results" tabIndex={-1} aria-live="polite" className="scroll-mt-24 text-sm font-bold text-slate-800">
                    {careerFilteredApplications.length} {careerFilteredApplications.length === 1 ? 'candidatura' : 'candidaturas'} · {careerFilteredPeople} {careerFilteredPeople === 1 ? 'pessoa' : 'pessoas'}
                  </h4>
                  {careerAverageFit !== null && <button type="button" onClick={() => setCareerFitFilter('scored')} className="text-xs font-semibold text-blue-800 hover:underline">
                    {careerAverageFit}% de aderência média
                  </button>}
                </div>
                {careerFilteredApplications.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">Nenhuma candidatura corresponde aos filtros.</p>}
                {careerViewMode === 'pipeline' && careerFilteredApplications.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {CAREER_STAGES.filter(stage => careerVisibleGroups[stage.id].length > 0).map(stage => (
                      <section key={stage.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <h5 className="mb-3 flex items-center gap-2 text-xs font-extrabold text-slate-800">
                          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${stage.color}`} />{stage.label} ({careerVisibleGroups[stage.id].length})
                        </h5>
                        <div className="space-y-2">{careerVisibleGroups[stage.id].map(application => (
                          <button type="button" key={application.id} id={`career-application-${application.id}`}
                            onClick={() => openCareerApplicationDetail(application.id)} className="scroll-mt-24 block w-full rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-blue-300">
                            <span className="flex items-start justify-between gap-2 text-sm font-bold text-slate-900">{application.name}<ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" /></span>
                            <span className="mt-1 block text-xs text-slate-600">{careerOpportunityTitle(application)} · {application.city || 'Cidade não informada'}</span>
                            {careerStageAge(application, careerNow) !== null && <span className="mt-1 block text-xs text-slate-600">{careerStageAge(application, careerNow)} dia(s) na etapa</span>}
                          </button>
                        ))}</div>
                      </section>
                    ))}
                  </div>
                )}
                {careerViewMode === 'list' && <div className="grid items-start gap-3 lg:grid-cols-2">
                  {careerFilteredApplications.map(application => renderCareerCandidateCard(application))}
                </div>}
              </>)}
            </div>
          );
}
