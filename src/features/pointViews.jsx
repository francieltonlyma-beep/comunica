import { officialHolidayDates } from '../scheduleCalendarModel.js';
import { canEditPublishedSchedule } from '../publishedScheduleEdit.js';
import { ModuleLoading } from '../app/StatusIndicators';
import { Suspense } from 'react';

// Components receive the parent workspace state, guards and element keys.
export function PointView({
  TimePilotWorkspace,
  absences,
  activeCompany,
  activeEmployeeIds,
  appId,
  calendarEvents,
  canConfigureScheduleRules,
  canOpenModule,
  canReviewCompanyPoint,
  canUsePersonnel,
  confidentialPersonnel,
  currentUser,
  db,
  dbUser,
  departmentsList,
  employeesList,
  functionsClient,
  getUserDepts,
  isSavingBulkSchedule,
  isScheduleManager,
  liveTenantStatus = {},
  medicalKinds,
  openPublishedScheduleEdit,
  openPointAttendance,
  openBulkSchedule,
  openTeamEmployeeView,
  operationalPresence,
  planningJourney,
  pointContext,
  pointGuide,
  pointManagerDepartments,
  pointReminderLaunch,
  reviewAttendanceFrom,
  saveBulkSchedule,
  savedScheduleRules,
  scheduleAccessProfile,
  scheduleCoverageReady,
  scheduleCoverageSources,
  schedulePlanningDataReady,
  scheduleRangeKey,
  scheduleScope,
  setActiveTab,
  setAutomaticScheduleRuleTab,
  setPointPlanning,
  setSelectedCalendarDay,
  timePilotCompany,
  timePilotSetting
}) {
  const sameCompany = timePilotCompany === activeCompany?.id;
  const canEditJourney = sameCompany && canOpenModule('scale') && isScheduleManager &&
    (currentUser.isAdmin || currentUser.isDeveloper || (scheduleAccessProfile.canEdit !== false && scheduleAccessProfile.canManageCalendar !== false));
  const inScheduleScope = id => scheduleScope.employees.some(user => String(user.id) === String(id));

  return (
            <Suspense fallback={<ModuleLoading label="o ponto e jornada" />}>
              <TimePilotWorkspace guide={pointGuide} bankSchedule={scheduleCoverageReady ? savedScheduleRules : null}
                manageBankGroups={canConfigureScheduleRules && canOpenModule('scale') && isScheduleManager ? () => {
                  setActiveTab('scale'); openBulkSchedule('month'); setAutomaticScheduleRuleTab('rules');
                } : undefined}
                onPlanning={setPointPlanning}
                journeyReady={planningJourney && savedScheduleRules && scheduleCoverageSources.range === scheduleRangeKey && schedulePlanningDataReady() && liveTenantStatus.events === 'ready'}
                journeyBusy={isSavingBulkSchedule}
                holidays={sameCompany && liveTenantStatus.events === 'ready' ? officialHolidayDates(calendarEvents) : []}
                holidaysReady={sameCompany && liveTenantStatus.events === 'ready'}
                onEditJourney={canEditJourney ? (row, date) => {
                  if (inScheduleScope(row.userId) && canEditPublishedSchedule(row)) openPublishedScheduleEdit(row, date);
                } : undefined}
                canEditJourney={id => canEditJourney && inScheduleScope(id)}
                onRegisterAttendance={sameCompany && canOpenModule('scale') && openPointAttendance ? (date, id) => {
                  if (inScheduleScope(id)) openPointAttendance(date, id);
                } : undefined}
                canPlanJourney={id=>canOpenModule('scale') && isScheduleManager && canReviewCompanyPoint &&
                  (currentUser.isAdmin || (scheduleAccessProfile.canEdit !== false && scheduleAccessProfile.canManageCalendar !== false)) &&
                  scheduleScope.employees.some(user=>user.id===id) && activeEmployeeIds.has(id)}
                publishJourney={(event,id,draft,periods)=>saveBulkSchedule(event,null,{periods,form:{
                  userIds:[id],status:draft.status,shift:'Personalizado',customShiftStart:draft.entry,customShiftEnd:draft.exit,
                  customBreakStart:draft.pause,customBreakEnd:draft.resume,startDate:draft.start,endDate:draft.end,
                  repeatInterval:'semanal',notes:'Jornada cadastrada pelo ponto',pointJourney:true
                }})}
                functionsClient={functionsClient} key={JSON.stringify([timePilotCompany, dbUser.uid, pointContext?.employee, pointContext?.month, pointReminderLaunch])} db={db}
                initialEmployee={pointContext?.employee} initialMonth={pointContext?.month} appId={appId}
                company={timePilotCompany} companyName={activeCompany?.id === timePilotCompany ? activeCompany.name : ''} uid={dbUser.uid} employees={employeesList}
                absences={absences} absencesReady={scheduleCoverageSources.companyId === timePilotCompany && scheduleCoverageSources.absences === 'ready'}
                medicalKinds={confidentialPersonnel ? medicalKinds : null} departments={departmentsList} getDepartments={getUserDepts}
                activeEmployeeIds={activeEmployeeIds}
                dailyPresence={timePilotCompany === activeCompany?.id ? operationalPresence : []}
                onReviewAttendance={canUsePersonnel && canOpenModule('management') ? reviewAttendanceFrom : undefined}
                onCalendar={canOpenModule('scale') ? date => { setSelectedCalendarDay(date); setActiveTab('scale'); } : null}
                onEmployee={canUsePersonnel && canOpenModule('management') ? person => { setActiveTab('management'); openTeamEmployeeView('hr-file', person.id); } : null}
                admin={currentUser.isAdmin} canReviewCompany={canReviewCompanyPoint} canClose={canUsePersonnel}
                managerDepartments={pointManagerDepartments}
                settings={timePilotSetting?.company === timePilotCompany ? timePilotSetting : null} />
            </Suspense>
          );
}
