import { ModuleLoading } from '../app/StatusIndicators';
import ScheduleCoverageApprovalHistory from '../ScheduleCoverageApprovalHistory.jsx';
import { Suspense } from 'react';

// Components receive the parent workspace state, guards and element keys.
export function ScheduleView({
  ScheduleCalendar,
  activeCompany,
  activityRowsForMonth,
  appId,
  calendarEvents,
  attendanceReport,
  canConfigureScheduleRules,
  canEditCareerInterview,
  canOpenCareers,
  canOpenModule,
  canRegisterMedicalAttendance,
  canUsePersonnel,
  careerAgendaState,
  careerApplications,
  careerInterviewDraft,
  currentUser,
  dashboardAttendanceState,
  db,
  dbUser,
  deletingScheduleId,
  getTenantCollection,
  getUserDepts,
  handleDeleteAbsence,
  handleDeleteEvent,
  handleDeleteSchedule,
  isFirebaseAvailable,
  isManager,
  isSavingPublishedSchedule,
  isSavingScheduleSwapRequest,
  isScheduleManager,
  openBulkSchedule,
  openCareerInterview,
  openPresenceForDate,
  openPublishedScheduleEdit,
  openPublishedScheduleSwap,
  openPublishedScheduleSwapRequest,
  openServiceActivityFromView,
  presenceReady,
  publishedScheduleEdit,
  publishedScheduleSwap,
  publishedScheduleSwapRequest,
  reviewAttendanceFrom,
  reviewScheduleRuleOrigin,
  reviewScheduleSwapRequest,
  saveScheduleCoverageRequirements,
  scheduleAccessProfile,
  scheduleCoverageError,
  scheduleCoverageReady,
  scheduleCoverageSources,
  scheduleDurationToText,
  schedulePresence,
  scheduleScope,
  scheduleScopedAbsences,
  scheduleScopedCoverageRequirements,
  scheduleScopedSchedules,
  scheduleSwapRequests,
  selectedCalendarDay,
  setActiveTab,
  setNewAbsence,
  setNewEvent,
  setSelectedCalendarDay,
  setServiceWorkspace,
  setShowAbsenceModal,
  setShowEventModal,
  showAbsenceModal,
  showBulkScheduleModal,
  showEventModal,
  showPresenceModal,
  teamStatus,
  todayStr,
  updateScheduleSwapRequest
}) {
  return (
            <Suspense fallback={<ModuleLoading label="as escalas" />}><ScheduleCalendar
              key={activeCompany?.id || 'local'} companyName={activeCompany?.name || 'Comunica'}
              today={todayStr} selectedDate={selectedCalendarDay} onSelectDate={setSelectedCalendarDay}
              careerAgenda={canOpenCareers && canOpenModule('scale') ? {
                state: careerAgendaState,
                routines: getTenantCollection('hrRoutines'),
                scope: JSON.stringify([activeCompany.id, dbUser.uid]),
                applications: careerAgendaState === 'ready' ? careerApplications : [],
                onEdit: canEditCareerInterview ? openCareerInterview : undefined,
              } : undefined}
              schedules={scheduleScopedSchedules} absences={scheduleScopedAbsences} events={calendarEvents}
              schedulesLoading={isFirebaseAvailable && dashboardAttendanceState === 'loading'}
              dailyPresence={schedulePresence} presenceReady={presenceReady}
              attendanceReport={attendanceReport}
              onReviewAttendance={canUsePersonnel && canOpenModule('management') ? reviewAttendanceFrom : undefined}
              activityAgenda={canOpenModule('services') ? { forMonth: month => activityRowsForMonth(month).filter(row => row.activity.dueDate.startsWith(month)), onOpen: row => {
                setActiveTab('services');
                setServiceWorkspace('activities');
                openServiceActivityFromView(row);
              } } : undefined}
              employees={scheduleScope.employees} departments={scheduleScope.departments} getDepartments={getUserDepts}
              currentUser={currentUser} canManage={isScheduleManager} canManageSwapRequests={Boolean(isManager || currentUser.isDeveloper)}
              canWrite={Boolean(currentUser.isAdmin || currentUser.isDeveloper || (scheduleAccessProfile.canEdit !== false && scheduleAccessProfile.canManageCalendar !== false))}
              deletingScheduleId={deletingScheduleId} onDeleteSchedule={handleDeleteSchedule} onEditSchedule={openPublishedScheduleEdit}
              onReviewRule={(row, ruleId) => reviewScheduleRuleOrigin(row, ruleId, true)}
              onSwapSchedule={openPublishedScheduleSwap}
              onRequestSwap={openPublishedScheduleSwapRequest} swapRequests={scheduleSwapRequests} swapRequestBusy={isSavingScheduleSwapRequest || isSavingPublishedSchedule} onSwapRequestAction={updateScheduleSwapRequest} onReviewSwapRequest={reviewScheduleSwapRequest}
              onDeleteAbsence={handleDeleteAbsence} onDeleteEvent={handleDeleteEvent} canDeleteRecordedUnavailability={canRegisterMedicalAttendance}
              coverageHistory={(currentUser.isAdmin || currentUser.isDeveloper) && db && activeCompany?.id ? <ScheduleCoverageApprovalHistory key={activeCompany.id} db={db} path={`artifacts/${appId}/public/data/companies/${activeCompany.id}/scheduleCoverageApprovals`} departments={scheduleScope.departments}/> : null}
              coverageRequirements={scheduleScopedCoverageRequirements}
              coverageReady={scheduleCoverageReady && scheduleCoverageSources.companyId === activeCompany?.id && ['users', 'departments', 'schedules', 'absences'].every(source => scheduleCoverageSources[source] === 'ready')} coverageError={scheduleCoverageError || (Object.values(scheduleCoverageSources).includes('error') ? 'Não foi possível carregar todos os dados da cobertura. Confira sua conexão e atualize a página.' : '')}
              canConfigureCoverage={Boolean(canConfigureScheduleRules)} onSaveCoverage={saveScheduleCoverageRequirements}
              onPlan={openBulkSchedule} formatDuration={scheduleDurationToText} presence={teamStatus}
              modalOpen={showBulkScheduleModal || showAbsenceModal || showEventModal || showPresenceModal || Boolean(publishedScheduleEdit) || Boolean(publishedScheduleSwap) || Boolean(publishedScheduleSwapRequest) || Boolean(careerInterviewDraft)}
              onAbsence={() => {
                setNewAbsence({ targetUserId: currentUser.id, startDate: selectedCalendarDay, endDate: selectedCalendarDay, startTime: '09:00', endTime: '12:00', reason: '', status: 'Ausente' });
                setShowAbsenceModal(true);
              }}
              onEvent={holiday => {
                if (holiday) setNewEvent({ title: 'Feriado', date: selectedCalendarDay, type: 'Feriado', location: 'Calendário oficial', description: 'Dia marcado como feriado para o planejamento das escalas.' });
                else setNewEvent(previous => ({ ...previous, date: selectedCalendarDay }));
                setShowEventModal(true);
              }}
              onPresence={openPresenceForDate}
            /></Suspense>
          );
}
