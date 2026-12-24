import { Activity, BookOpen, Calendar, ChevronRight, Coffee, Heart, MapPin, Megaphone, Sparkles, Trash2, UserCheck, Users, X } from 'lucide-react';
import { AssignedCareerReviews } from '../CareerInternalReviews.jsx';
import { Capacitor } from '@capacitor/core';
import DayTools from '../DayTools.jsx';
import { Suspense } from 'react';
import { isActiveRole } from '../roleCatalog.js';
import { pollVoteCount } from '../pollInsights';

// Render helpers preserve the parent workspace state, guards and element keys.
export function renderDashboard({
  PeoplePortal,
  TextoComEmojis,
  activeCompany,
  activePresences,
  authScope,
  birthdayMembers,
  canConfigureScheduleRules,
  canEditTeamAttendance,
  canOpenModule,
  canRegisterMissedWork,
  canUpdateDailyPresence,
  currentUser,
  dashboardAlertsState,
  dashboardAttendanceState,
  dashboardAttentionItems,
  dashboardAttentionTone,
  dashboardDetail,
  dashboardDetailMembers,
  dashboardDetailTitle,
  dashboardEventsState,
  dashboardFeedItems,
  dashboardFeedState,
  dashboardQuickActions,
  dashboardRoleLabel,
  dashboardUpcomingEvents,
  db,
  dbUser,
  departmentsList,
  employeesList,
  functionsClient,
  getNotifTs,
  getUserDepts,
  handleDeleteAnnouncement,
  handleDeleteEvent,
  handleEnablePushNotifications,
  handleLikeAnnouncement,
  handleLikePost,
  isChatOpen,
  isDemoWorkspace,
  isFirebaseAvailable,
  liveTenantStatus,
  newMembers,
  offDutyCount,
  openBulkSchedule,
  openDashboardInbox,
  openSectorPublication,
  pushToken,
  rolesList,
  scheduleScopedCoverageRequirements,
  setActiveTab,
  setActiveTutorial,
  setChatInput,
  setDashboardDetail,
  setIsChatOpen,
  setMgmtSubTab,
  setPollSearch,
  setPollViewFilter,
  startupCounter,
  tabReleased,
  todayStr,
  unreadSummaryReady,
  unreadThreadCount,
  vacationCount,
  workspaceToolbar
}) {
  return (
            <div data-tour="dashboard" className="flex flex-col gap-3 sm:gap-4 animate-in fade-in duration-300">
              {db && dbUser && currentUser?.id === dbUser.uid && activeCompany?.id && !currentUser.isDeveloper && authScope.companyId === activeCompany.id &&
                <Suspense fallback={null}><PeoplePortal point={canOpenModule('time-pilot')} key={activeCompany.id+dbUser.uid} db={db} company={activeCompany.id} uid={dbUser.uid} today={todayStr} name={currentUser.name} companyName={activeCompany.name}
                  links={ [['scale','Escalas'],['time-pilot','Meu ponto'],['documents','Arquivos'],['services','Serviços'],['my-development','Meu desenvolvimento']].filter(([id])=>canOpenModule(id)).map(([id,label])=>[label,()=>setActiveTab(id)]) } /></Suspense>}
              {db && dbUser && currentUser?.id === dbUser.uid && activeCompany?.id && !currentUser.isDeveloper && authScope.companyId === activeCompany.id && <AssignedCareerReviews key={activeCompany.id + ":" + dbUser.uid} functionsClient={functionsClient} companyId={activeCompany.id} />}
              <section data-tour="dashboard-overview" aria-label="Visão geral" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="break-words text-xl font-bold tracking-tight text-slate-900">{[new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite', currentUser?.name?.trim().split(/\s+/)[0]].filter(Boolean).join(', ')}!</h2>
                    <p className="break-words text-xs text-slate-600">{[activeCompany?.name, dashboardRoleLabel].filter(Boolean).join(' · ')}</p>
                  </div>
                  <button type="button" aria-label="Abrir ComunicaAI" aria-expanded={isChatOpen} onClick={() => setIsChatOpen(open => !open)} className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-200 text-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600 sm:hidden">
                    <Sparkles className="h-4 w-4" />
                  </button>
                  <details className="relative shrink-0 text-xs font-semibold text-blue-700">
                    <summary aria-label="Ajuda do painel" title="Ajuda do painel" className="focus-visible:ring-2 focus-visible:ring-blue-600 grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full border border-slate-200"><BookOpen className="h-4 w-4" /></summary>
                    <div className="absolute right-0 z-10 grid w-36 rounded-xl border border-slate-200 bg-white px-3 py-1 shadow-lg">
                    <button type="button" onClick={() => setActiveTutorial('dashboard')} className="inline-flex min-h-9 items-center gap-1.5 hover:underline"><BookOpen className="h-4 w-4" /> Guia do painel</button>
                    <button type="button" onClick={() => setActiveTutorial('platform')} className="min-h-9 hover:underline">Tour completo</button>
                    </div>
                  </details>
                </div>
                <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 pt-2">
                  {[
                    { label: 'Alertas', count: startupCounter(dashboardAlertsState, dashboardAttentionItems.length), action: () => document.querySelector('[data-tour="dashboard-priorities"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) },
                    { label: 'Não lidas', count: startupCounter(unreadSummaryReady ? 'ready' : liveTenantStatus.messages, unreadThreadCount), action: () => { openDashboardInbox('unread'); } },
                    { label: 'Próximos eventos', count: startupCounter(dashboardEventsState, dashboardUpcomingEvents.length), action: () => document.getElementById('dashboard-upcoming-events')?.scrollIntoView({ block: 'start' }) },
                  ].map(({ label, count, action }) => (
                    <button key={label} type="button" onClick={action} className="flex min-w-0 flex-col items-start justify-center min-h-11 rounded-lg px-2 py-1 text-left hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600 sm:flex-row sm:items-center sm:justify-start sm:gap-2">
                      <strong className="text-xl font-bold tabular-nums text-slate-900">{count}</strong>
                      <span className="text-xs font-medium text-slate-600">{label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <DayTools key={JSON.stringify([activeCompany?.id,currentUser.id])} demo={isDemoWorkspace}
                tour={()=>setActiveTutorial('platform')}
                setup={currentUser.isAdmin && canOpenModule('management') ? [
                  ['Setores',departmentsList.length,'sectors'],['Cargos',rolesList.filter(isActiveRole).length,'roles'],
                  ['Colaboradores',employeesList.filter(person=>person.id!==currentUser.id && !person.isDeveloper).length,'employees'],
                ].map(([name,count,tab])=>[name,count,()=>{setMgmtSubTab(tab);setActiveTab('management');}]).concat(
                  canOpenModule('scale') && canConfigureScheduleRules ? [['Regras de cobertura',scheduleScopedCoverageRequirements.length,()=>{setActiveTab('scale');openBulkSchedule();}]]:[]) : []}
                steps={[
                  ['scale','Escalas','Confira a equipe de hoje e localize horários sem cobertura.'],
                  ['careers','Talentos','Abra uma vaga e acompanhe as etapas de uma candidatura.'],
                  ['integra','Compras','Veja como uma solicitação passa pela cotação e aprovação.'],
                  ['services','Serviços','Acompanhe um chamado do responsável até a conclusão.'],
                  ['documents','Documentos','Veja como consultar as leituras obrigatórias.'],
                ].filter(([id])=>canOpenModule(id)).map(([id,label,text])=>[label,text,()=>setActiveTab(id)])}
                access={[
                  ...[['management','Gestão','Requer administração ou acesso ao RH'],['careers','Talentos','Confira a função de RH e a permissão da aba'],
                    ['integra','Integra','Confira o perfil de acesso ao Integra'],['time-pilot','Ponto','Ponto indisponível nesta empresa ou sessão'],
                    ['scale','Escalas','Aba desativada no perfil']].map(([id,label,reason])=>[label,!tabReleased(id)?'Módulo desativado na empresa':canOpenModule(id)?'Acesso à aba liberado':reason]),
                  ...(canOpenModule('scale') ? [['Presença da equipe',canUpdateDailyPresence?'Habilitada no escopo do perfil':!canEditTeamAttendance?'Confira edição e gestão do calendário':'Confira a função e os setores vinculados'],
                    ['Registro de falta',canRegisterMissedWork?'Habilitado no escopo do perfil':!canEditTeamAttendance?'Edição ou calendário bloqueado':'Confira delegação de setor e publicação de ausências']]:[]),
                ]}
                device={!isDemoWorkspace && !Capacitor.isNativePlatform() && {registered:Boolean(pushToken && currentUser.pushTokens?.includes(pushToken)),enable:handleEnablePushNotifications}} />

              {workspaceToolbar}

              <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1.25fr_.75fr]">
                <section data-tour="dashboard-priorities" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                  <h3 className="text-sm font-bold text-slate-900">Central de pendências</h3>
                  {dashboardAttentionItems.length>0 && <button className="mt-2 rounded-xl bg-indigo-50 p-3 text-left text-xs text-indigo-900" onClick={()=>{
                    setChatInput('Como resolver esta pendência? '+dashboardAttentionItems[0].label+' — '+dashboardAttentionItems[0].detail);
                    setIsChatOpen(true);
                  }}>ComunicaAI · Comece por <strong>{dashboardAttentionItems[0].label}</strong> · Pedir orientação ↗</button>}
                  <div className="mt-2 grid gap-2">
                    {dashboardAttentionItems.map(({ id, icon: Icon, action, tone, label, detail }) => (
                      <button key={id} type="button" onClick={action} className="flex min-h-14 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-left hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600">
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white ${dashboardAttentionTone[tone]}`}><Icon className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1 break-words">
                          <strong className="block text-sm text-slate-900">{label}</strong>
                          <span className={`block text-xs ${tone === 'rose' ? dashboardAttentionTone.rose : 'text-slate-600'}`}>{detail}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                      </button>
                    ))}
                    {dashboardAttentionItems.length === 0 && <p role="status" className="flex items-center gap-2 py-2 text-sm text-slate-600">{startupCounter(dashboardAlertsState, 'Tudo em ordem por aqui.')}</p>}
                  </div>
                </section>
                <section data-tour="dashboard-actions" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                  <h3 className="text-sm font-bold text-slate-900">Acesso rápido</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {dashboardQuickActions.slice(0, 6).map(({ id, icon: Icon, action, label, detail }) => (
                      <button key={id} type="button" onClick={action} className="min-w-0 break-words rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600">
                        <Icon className="h-4 w-4 text-blue-700" />
                        <strong className="mt-1 block text-xs text-slate-900">{label}</strong>
                        <span className="mt-0.5 block text-xs text-slate-600">{detail}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button type="button" onClick={() => setDashboardDetail('active')} disabled={isFirebaseAvailable && dashboardAttendanceState !== 'ready'} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 text-left hover:border-slate-400 hover:shadow-md transition-all">
                  <div className="p-3 rounded-xl bg-slate-100 text-slate-800 border border-slate-200">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Membros Ativos</span>
                    <strong className="text-xl text-slate-800 font-black">{startupCounter(dashboardAttendanceState, `${activePresences} Integrantes`)}</strong>
                  </div>
                </button>

                <button type="button" onClick={() => setDashboardDetail('offDuty')} disabled={isFirebaseAvailable && dashboardAttendanceState !== 'ready'} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 text-left hover:border-slate-400 hover:shadow-md transition-all">
                  <div className="p-3 rounded-xl bg-slate-50 text-slate-600 border border-slate-200">
                    <Coffee className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">De Folga Hoje</span>
                    <strong className="text-xl text-slate-800 font-black">{startupCounter(dashboardAttendanceState, `${offDutyCount} Colaboradores`)}</strong>
                  </div>
                </button>

                <button type="button" onClick={() => setDashboardDetail('vacation')} disabled={isFirebaseAvailable && dashboardAttendanceState !== 'ready'} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 text-left hover:border-slate-400 hover:shadow-md transition-all">
                  <div className="p-3 rounded-xl bg-slate-100 text-slate-700 border border-slate-250">
                    <BookOpen className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Em Férias</span>
                    <strong className="text-xl text-slate-800 font-black">{startupCounter(dashboardAttendanceState, `${vacationCount} Pessoas`)}</strong>
                  </div>
                </button>
              </div>

              {(birthdayMembers.length > 0 || newMembers.length > 0) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-blue-950">🎉 Aniversariantes de hoje</h3>
                    {birthdayMembers.length ? <div className="mt-3 flex flex-wrap gap-2">{birthdayMembers.map(member => <span key={member.id} className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-blue-900 shadow-sm">{member.name}</span>)}</div> : <p className="mt-2 text-xs text-blue-700">Não há aniversariantes cadastrados para hoje.</p>}
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-950">👋 Boas-vindas à equipe</h3>
                    {newMembers.length ? <div className="mt-3 flex flex-wrap gap-2">{newMembers.map(member => <span key={member.id} className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-emerald-900 shadow-sm">{member.name}</span>)}</div> : <p className="mt-2 text-xs text-emerald-700">Novos colaboradores aparecerão aqui durante os primeiros 30 dias.</p>}
                  </div>
                </div>
              )}


              {dashboardDetail && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="bg-slate-900 px-5 py-3 text-white flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-extrabold">{dashboardDetailTitle}</h4>
                      <p className="text-[10px] text-slate-300">{dashboardDetailMembers.length} colaborador(es)</p>
                    </div>
                    <button type="button" onClick={() => setDashboardDetail(null)} className="p-1 rounded hover:bg-slate-800"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="max-h-64 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {dashboardDetailMembers.length === 0 ? (
                      <p className="col-span-full py-4 text-center text-xs italic text-slate-400">Nenhum colaborador nesta situação.</p>
                    ) : dashboardDetailMembers
                      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
                      .map(member => (
                        <div key={member.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="min-w-0">
                            <strong className="block truncate text-xs text-slate-800">{member.name}</strong>
                            <span className="block truncate text-[10px] text-slate-500">{departmentsList.find(dept => getUserDepts(member).includes(dept.id))?.name || member.role}</span>
                          </div>
                          <span className="shrink-0 rounded bg-slate-200 px-2 py-1 text-[9px] font-bold text-slate-700">{member.currentStatus}</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                <div className="lg:col-span-2 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                      <Megaphone className="h-5 w-5 text-slate-700" /> Feed Dinâmico (Destaques Recentes)
                    </h3>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] font-semibold text-slate-400 italic">Atualizado em tempo real</span>
                    </div>
                  </div>

                  {dashboardFeedItems.slice(0, 4).map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-slate-300 transition-all flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded border uppercase ${item.notifType === 'announcement' ? 'bg-blue-50 text-blue-800 border-blue-200' : item.notifType === 'poll' ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-slate-100 text-slate-800 border-slate-200'}`}>
                          {item.category || (departmentsList.find(d => d.id === item.dept)?.name || item.dept)}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">{item.date || (getNotifTs(item) ? new Date(getNotifTs(item)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')}</span>
                      </div>
                      <div>
                        <h4 className="font-extrabold text-slate-800 text-base break-words [overflow-wrap:anywhere]">{item.title}</h4>
                        <p className="text-slate-600 text-xs mt-1 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><TextoComEmojis texto={item.content} ranges={item.contentRanges} /></p>
                        {item.notifType === 'poll' && <button type="button" onClick={() => { setPollSearch(item.formTitle || item.question || ''); setPollViewFilter('Todas'); setActiveTab('polls'); }} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-cyan-800"><Activity className="h-4 w-4" /> Participar agora</button>}

                        {item.image && (
                          <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200">
                            <img src={item.image} alt={item.title} loading="lazy" className="block w-full h-auto rounded-xl object-contain" />
                          </div>
                        )}
                      </div>

                      <div className="h-[1px] bg-slate-100 my-1"></div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Postado por: <strong className="text-slate-700 font-semibold">{item.author}</strong></span>
                        <div className="flex items-center gap-3">
                          {currentUser.isAdmin && item.notifType === 'announcement' && (
                            <button type="button" onClick={() => handleDeleteAnnouncement(item)} title="Remover comunicado" aria-label={`Remover comunicado ${item.title}`} className="text-slate-400 hover:text-rose-600">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                          {item.notifType === 'post' && tabReleased('sectors') && <button onClick={() => openSectorPublication(item)} className="text-xs font-bold text-blue-700">Abrir publicação</button>}
                          {item.notifType !== 'poll' && (item.notifType !== 'post' || item.allowLikes !== false) && <button
                            onClick={() => item.notifType === 'announcement' ? handleLikeAnnouncement(item.id) : handleLikePost(item.id)}
                            className={`flex items-center gap-1 text-xs font-semibold ${
                              item.likedBy?.includes(currentUser.id) ? 'text-blue-900' : 'text-slate-400 hover:text-blue-900'
                            }`}
                            type="button"
                          >
                            <Heart className={`h-4.5 w-4.5 ${item.likedBy?.includes(currentUser.id) ? 'fill-blue-900 text-blue-900' : ''}`} /> {item.likes}
                          </button>}
                          {item.notifType === 'poll' && <span className="flex items-center gap-1 text-xs font-semibold text-cyan-800"><Users className="h-4 w-4" /> {pollVoteCount(item)} participação(ões)</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                  {dashboardFeedItems.length === 0 && (
                    <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center text-slate-400 text-xs italic">
                      {startupCounter(dashboardFeedState, 'Seu feed está vazio. Não há novos destaques para o seu perfil.')}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-4">
                  <h3 id="dashboard-upcoming-events" className="scroll-mt-36 font-bold text-slate-800 text-sm flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-slate-700" /> Próximos eventos
                  </h3>

                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
                    {dashboardUpcomingEvents.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="p-3 rounded-xl bg-slate-50 border border-slate-150 flex flex-col gap-1.5 hover:border-slate-300 transition-all relative group">

                        {currentUser.isAdmin && (
                          <button
                            onClick={() => handleDeleteEvent(ev.id)}
                            title="Remover Evento Oficial"
                            className="canais de setor top-2 right-2 p-1 text-slate-400 hover:text-rose-600 bg-white shadow-sm border border-slate-250 rounded transition-all opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <div className="flex items-center justify-between">
                          <span className="text-[9px] bg-slate-200 text-slate-800 font-extrabold px-1.5 py-0.5 rounded">
                            {ev.type}
                          </span>
                          <span className="text-[10px] text-slate-800 font-bold">{ev.date.split('-')[2]}/{ev.date.split('-')[1]}</span>
                        </div>
                        <h5 className="font-extrabold text-slate-800 text-xs">{ev.title}</h5>
                        <p className="text-slate-500 text-[11px] leading-tight flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" /> {ev.location}
                        </p>
                      </div>
                    ))}

                    <button
                      onClick={() => setActiveTab('scale')}
                      className="w-full text-center py-2 text-xs font-bold text-slate-700 hover:text-slate-900 hover:underline"
                      type="button"
                    >
                      Acessar Calendário Geral
                    </button>
                  </div>
                </div>

              </div>

            </div>
          );
}
