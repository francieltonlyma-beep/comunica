import TeamManagementNavigation from '../TeamManagementNavigation.jsx';
import EmployeeAbsenceReport from '../EmployeeAbsenceReport.jsx';
import { Suspense } from 'react';
import { resolveEmployeeRole } from '../roleCatalog.js';

// Render helpers receive workspace state through explicit inputs.
export function renderTeamNavigation({
  canUsePersonnel,
  confidentialPersonnel,
  currentUser,
  managementView,
  openEmployeeList,
  openTeamSalary,
  setAttendanceReportTarget,
  setMgmtSubTab,
  setTeamSalaryView,
  teamSalaryView
}) {
  return (
            <TeamManagementNavigation view={managementView} salaryView={teamSalaryView} admin={currentUser.isAdmin} personnel={canUsePersonnel} confidential={confidentialPersonnel}
              onNavigate={view => {
                if (view === 'employees') openEmployeeList();
                else if (['matrix', 'hierarchy', 'compensation', 'payroll'].includes(view)) {
                  if (managementView === 'salary') setTeamSalaryView(view);
                  else openTeamSalary('', view);
                } else if (view === 'salary' && managementView !== 'salary') openTeamSalary();
                else { setAttendanceReportTarget(null); setMgmtSubTab(view); }
              }} />
          );
}

export function renderAbsenceReport({
  absences,
  activeCompany,
  attendanceReportTarget,
  canRegisterMedicalAttendance,
  confidentialPersonnel,
  dbUser,
  departmentsList,
  employeesList,
  medicalKinds,
  openMedicalAttendance,
  operationalPresence,
  presenceReady,
  privateAttendance,
  scheduleCoverageSources,
  setLiveDataAttempt,
  todayStr
}) {
  return (
            <EmployeeAbsenceReport key={`${activeCompany.id}|${dbUser.uid}|${attendanceReportTarget?.version || ''}`} records={absences} departments={departmentsList} today={todayStr}
              initialFilters={attendanceReportTarget?.company === activeCompany.id ? attendanceReportTarget : null}
              dailyPresence={operationalPresence} presenceReady={presenceReady} employees={employeesList}
              medicalKinds={confidentialPersonnel ? medicalKinds : null} medicalLoading={privateAttendance.loading} medicalError={privateAttendance.error}
              onRegister={canRegisterMedicalAttendance ? openMedicalAttendance : undefined}
              status={scheduleCoverageSources.companyId === activeCompany.id ? scheduleCoverageSources.absences : 'loading'}
              onRetry={() => setLiveDataAttempt(attempt => attempt + 1)} />
          );
}

export function renderMyDevelopment({
  DevelopmentWorkspace,
  activeCompany,
  currentUser,
  db,
  dbUser,
  getAllowedMessageRecipients,
  openPrivateDraft,
  setActiveTab,
  triggerNotification
}) {
  return (
            <div className="space-y-3">
              <button type="button" onClick={() => setActiveTab('dashboard')} className="rounded-lg border bg-white px-4 py-2 text-xs font-semibold text-blue-800">Voltar ao início</button>
              <Suspense fallback={<p>Carregando desenvolvimento…</p>}>
                <DevelopmentWorkspace key={activeCompany.id + dbUser.uid} db={db} company={activeCompany.id} uid={dbUser.uid}
                  requestConversation={title => {
                    const managerId = currentUser.managerId || '';
                    if (!managerId || !getAllowedMessageRecipients().some(person => person.id === managerId)) {
                      triggerNotification('Peça ao RH para verificar o gestor vinculado ao seu cadastro.', 'error');
                      return;
                    }
                    openPrivateDraft(managerId, `Conversa sobre PDI — ${title}`.slice(0, 150));
                  }} />
              </Suspense>
            </div>
          );
}

export function renderTeamDevelopment({
  DevelopmentWorkspace,
  activeCompany,
  activeEmployees,
  canOpenModule,
  db,
  dbUser,
  localDevelopmentLink,
  personnelEmployee,
  serviceActivityRows,
  setActiveTab,
  setDevelopmentLink,
  setPersonnelEmployee,
  setSelectedServiceActivityKey,
  setServiceWorkspace,
  triggerNotification
}) {
  return (
            <Suspense fallback={<p>Carregando metas do PDI…</p>}>
              <DevelopmentWorkspace key={activeCompany.id + dbUser.uid} db={db} company={activeCompany.id}
                uid={dbUser.uid} employees={activeEmployees} employeeId={personnelEmployee} selectEmployee={setPersonnelEmployee} editable
                activityDraft={localDevelopmentLink?.activity} clearActivityDraft={() => setDevelopmentLink(null)} goalFocusId={localDevelopmentLink?.goalId}
                openActivity={id => {
                  if (!canOpenModule('services') || !serviceActivityRows.some(row => row.key === id)) {
                    triggerNotification('Atividade de origem indisponível para este acesso.', 'error');
                    return;
                  }
                  setActiveTab('services'); setServiceWorkspace('activities'); setSelectedServiceActivityKey(id);
                }} />
            </Suspense>
          );
}

export function renderPersonnel({
  PersonnelWorkspace,
  activeCompany,
  activeEmployeeIds,
  activeEmployees,
  attendanceDepartmentFor,
  canOpenCareers,
  canOpenModule,
  careerIndicatorApplications,
  careerNow,
  confidentialPersonnel,
  currentUser,
  db,
  dbUser,
  departmentsList,
  employeesList,
  localAdmissionDraft,
  managementView,
  mayRegisterCompanyMissedWork,
  openDevelopmentGoal,
  openHrApplication,
  openPoint,
  openTeamEmployeeView,
  openTeamSalary,
  personnelEmployee,
  reviewDemands,
  rolesList,
  setActiveTab,
  setAdmissionDraft,
  setMgmtSubTab,
  setNewPresence,
  setPersonnelEmployee,
  setSelectedCalendarDay,
  setShowPresenceModal,
  triggerNotification
}) {
  return (
            <Suspense fallback={<p>Carregando rotinas do RH…</p>}>
              <PersonnelWorkspace planCalendar={mayRegisterCompanyMissedWork && canOpenModule('scale') ? (id,start,end)=>{
                  setSelectedCalendarDay(start);
                  const employee=employeesList.find(user=>user.id===id);
                  if(!employee)return triggerNotification('Revise o vínculo do colaborador.','error');
                  setNewPresence({userId:id,name:employee.name,dept:attendanceDepartmentFor(employee)||'rh',startDate:start,endDate:end,notes:'',status:'Férias'});
                  setActiveTab('scale');
                  setShowPresenceModal(true);
                }:undefined} key={JSON.stringify([activeCompany.id, dbUser.uid, confidentialPersonnel, localAdmissionDraft?.caseId, managementView === 'hr-action'])}
                db={db} company={activeCompany.id} uid={dbUser.uid} employees={employeesList} departments={departmentsList}
                confidential={confidentialPersonnel} employeeId={personnelEmployee} selectEmployee={setPersonnelEmployee}
                roles={rolesList} reviewActivities={currentUser.isAdmin ? reviewDemands : undefined}
                admissionDraft={localAdmissionDraft} clearAdmissionDraft={() => setAdmissionDraft(null)}
                activeEmployees={activeEmployees} applications={canOpenCareers ? careerIndicatorApplications : undefined}
                now={careerNow} openApplication={openHrApplication} openGoal={openDevelopmentGoal}
                openPoint={canOpenModule('time-pilot') ? openPoint : undefined}
                simulateRaise={confidentialPersonnel ? person => {
                  setPersonnelEmployee(person.id);
                  openTeamSalary(resolveEmployeeRole(person, rolesList)?.id, 'compensation', person.id);
                } : undefined}
                careerActions={confidentialPersonnel ? (view, person) => {
                  if (view === 'development' && !activeEmployeeIds.has(person.id)) {
                    triggerNotification('O cadastro precisa estar ativo para editar as metas do PDI.', 'error');
                    return;
                  }
                  if (view === 'salary') {
                    setPersonnelEmployee(person.id);
                    openTeamSalary(resolveEmployeeRole(person, rolesList)?.id, activeEmployeeIds.has(person.id) ? 'compensation' : 'matrix');
                  } else openTeamEmployeeView(view, person.id);
                } : undefined}
                initialQueueView={managementView === 'hr-action' ? 'action' : 'cases'} view={managementView === 'hr-file' ? 'file' : 'pending'} go={view => setMgmtSubTab(view === 'file' ? 'hr-file' : 'hr-pending')} />
            </Suspense>
          );
}

export function renderSalaryAndDpi({
  DpiWorkspace,
  activeCompany,
  activeEmployees,
  canOpenModule,
  currentUser,
  db,
  dbUser,
  departmentsList,
  employeeStatusDay,
  employeesList,
  getUserDepts,
  handleDeleteRole,
  managementView,
  openPoint,
  openServiceActivityFromView,
  openTeamEmployeeView,
  openThread,
  personnelEmployee,
  reviewDemands,
  rolesList,
  salaryRoleId,
  savingRole,
  serviceActivityRows,
  setActiveTab,
  setPersonnelEmployee,
  setServiceWorkspace,
  setTeamSalaryView,
  suggestedRaisePerson,
  teamSalaryView,
  triggerNotification
}) {
  return (
            <Suspense fallback={<p>Carregando ferramentas da equipe…</p>}>
              <DpiWorkspace key={JSON.stringify([activeCompany.id, dbUser.uid, managementView, salaryRoleId])}
                db={db} company={activeCompany.id} companyName={activeCompany.name} uid={dbUser.uid}
                view={managementView === 'salary' ? 'salary' : managementView === 'managers' ? 'management' : 'performance'}
                initialRoleId={managementView === 'salary' ? salaryRoleId : ''} salaryView={teamSalaryView} setSalaryView={setTeamSalaryView} suggestRaise={suggestedRaisePerson}
                roles={rolesList} employees={employeesList} activeEmployees={activeEmployees} today={employeeStatusDay}
                onDeleteRole={currentUser.isAdmin ? handleDeleteRole : undefined} deletingRole={savingRole}
                employeeId={personnelEmployee} selectEmployee={setPersonnelEmployee} openEmployee={openTeamEmployeeView}
                openPayrollPoint={canOpenModule('time-pilot') ? openPoint : undefined}
                departments={departmentsList} getDepartments={getUserDepts}
                activities={reviewDemands}
                openActivity={id => {
                  if (id.startsWith('request:') && canOpenModule('inbox')) {
                    setActiveTab('inbox'); openThread(id.slice('request:'.length)); return;
                  }
                  const row = serviceActivityRows.find(activity => activity.key === id);
                  if (row && canOpenModule('services')) {
                    setActiveTab('services'); setServiceWorkspace('activities'); openServiceActivityFromView(row); return;
                  }
                  triggerNotification('Demanda indisponível para este acesso.', 'error');
                }} />
            </Suspense>
          );
}
