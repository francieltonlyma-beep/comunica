import ResultSummary from './ResultSummary.jsx';
import { Suspense } from 'react';
import { getRoleDeletionUsers, getRoleDepts, isActiveRole, matchingRoles } from '../roleCatalog.js';
import { Edit2, KeyRound, Plus, Search, Trash2 } from 'lucide-react';
import { Managers } from '../TeamInsights.jsx';
import { PeopleSearch } from '../PeopleFlow.jsx';
import TeamHeadcount from '../TeamHeadcount.jsx';
import TeamOverview from '../TeamOverview.jsx';
import { displayDay } from '../personnelModel.js';
import { employeeAccessLabel } from '../employeeAccess.js';

// Components receive workspace state through explicit inputs.
export function TeamManagementView({
  DEFAULT_AVATAR,
  EmployeeHistoryPanel,
  SECTOR_COLORS,
  activeCompany,
  activeEmployeeIds,
  activeEmployees,
  activeSectorCounts,
  canOpenCareers,
  canOpenModule,
  canUsePersonnel,
  confidentialPersonnel,
  currentUser,
  db,
  dbUser,
  departmentsList,
  editingRoleDepts,
  editingRoleDescription,
  editingRoleId,
  editingRoleValue,
  editingSectorColor,
  editingSectorId,
  editingSectorName,
  empProdGroupFilter,
  empRoleFilter,
  empSearchText,
  empSectorFilter,
  empStatusFilter,
  employeeAttention,
  employeeStatusDay,
  employeeViews,
  employeeRecords,
  employment,
  filteredEmployees,
  getUserDepts,
  handleAddRole,
  handleAddSector,
  handleDeleteRole,
  handleDeleteSector,
  handleEditRole,
  handleEditUser,
  handleMergeRole,
  handleMigrateLegacyUsers,
  handleResetUserPin,
  handleRoleActiveChange,
  handleSaveHeadcount,
  handleSaveRole,
  handleSaveSector,
  headcountDrafts,
  headcountEmployeeIds,
  headcountMetrics,
  headcountRows,
  headcountVisibleEmployees,
  isFirebaseAvailable,
  mgmtSectorFilter,
  mgmtSubTab,
  newRoleDepts,
  newRoleDescription,
  newRoleValue,
  newSectorColor,
  newSectorName,
  normalizedText,
  openEmployeeList,
  openPoint,
  openRoleRecruitment,
  openTeamEmployeeView,
  openTeamSalary,
  openVacancyForm,
  peopleAttentionList,
  peopleOverview,
  prodGroupCounts,
  reviewAttendanceFrom,
  roleCounts,
  roleSearch,
  roleSectorFilter,
  roleStatusFilter,
  rolesList,
  savingHeadcountKey,
  savingRole,
  sectorCounts,
  sectorSearch,
  setAdmissionSource,
  setEditingRoleDepts,
  setEditingRoleDescription,
  setEditingRoleId,
  setEditingRoleValue,
  setEditingSectorColor,
  setEditingSectorId,
  setEditingSectorName,
  setEditingUser,
  setEmpProdGroupFilter,
  setEmpRoleFilter,
  setEmpSearchText,
  setEmpSectorFilter,
  setEmpStatusFilter,
  setEmployeeAttention,
  setHeadcountDrafts,
  setHeadcountEmployeeIds,
  setMgmtSectorFilter,
  setMgmtSubTab,
  setNewRoleDepts,
  setNewRoleDescription,
  setNewRoleValue,
  setNewSectorColor,
  setNewSectorName,
  setPendingUserRemoval,
  setRoleSearch,
  setRoleSectorFilter,
  setRoleStatusFilter,
  setSectorSearch,
  setShowUserModal,
  setUserForm,
  todayStr,
  visibleRoles
}) {
  return (
            <div className="flex flex-col gap-6 animate-in fade-in duration-300">

               {mgmtSubTab === 'overview' && <PeopleSearch key={JSON.stringify([activeCompany.id,currentUser.id])}
                  people={activeEmployees.filter(person=>!person.isDeveloper)}
                  describe={person=>[person.role,...getUserDepts(person).map(id=>departmentsList.find(d=>d.id===id)?.name)].filter(Boolean).join(' · ')}
                  onEdit={handleEditUser}
                  onFile={canUsePersonnel ? id=>openTeamEmployeeView('hr-file',id) : undefined}
                  onAttendance={canUsePersonnel ? id=>reviewAttendanceFrom(todayStr,id) : undefined}
                  onPoint={canUsePersonnel && canOpenModule('time-pilot') ? id=>openPoint(id,todayStr.slice(0,7)) : undefined} />}
                {mgmtSubTab === 'overview' && <TeamOverview {...{employeeViews, peopleOverview, peopleAttentionList, activeSectorCounts,
                openEmployeeList, employeeAccessLabel, getUserDepts, handleEditUser}}
                openPersonnel={canUsePersonnel ? () => setMgmtSubTab('hr-action') : undefined}
                openPerformance={confidentialPersonnel ? () => setMgmtSubTab('dpi') : undefined} />}

              {mgmtSubTab === 'headcount' && <TeamHeadcount {...{employment, headcountMetrics, headcountRows,
                headcountVisibleEmployees, departmentsList, mgmtSectorFilter, setMgmtSectorFilter, headcountDrafts,
                setHeadcountDrafts, savingHeadcountKey, handleSaveHeadcount, canOpenCareers, openRoleRecruitment, openEmployeeList}}
                openRoleCatalog={() => setMgmtSubTab('roles')} createRecruitment={openVacancyForm} />}

              {mgmtSubTab === 'employees' && (
                <div className="bg-white p-4 sm:p-6 rounded-[26px] border border-slate-200 shadow-[0_18px_50px_-36px_rgba(15,23,42,.55)] flex flex-col gap-5">
                  <div className="rounded-[22px] bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 p-5 sm:p-6 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-[.18em] text-blue-200">Gestão de pessoas</span>
                      <h3 className="font-black text-white text-xl mt-1">Colaboradores</h3>
                      <p className="text-slate-300 text-xs mt-1">Consulte vínculos, acessos e situações que exigem atenção.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeCompany?.code === '082026' && <button type="button" onClick={handleMigrateLegacyUsers} className="bg-white/10 hover:bg-white/15 text-white font-bold text-xs py-2.5 px-4 rounded-xl border border-white/15">Migrar dados anteriores</button>}
                      <button type="button" onClick={() => { setAdmissionSource(null); setEditingUser(null); setUserForm({ name: '', role: '', depts: [], avatar: DEFAULT_AVATAR, isAdmin: false, pin: '1234', emergencyName: '', emergencyPhone: '', emergencyRelationship: '', prodGroup: '', managerId: '', birthDate: '', hireDate: '', terminationDate: '' }); setShowUserModal(true); }} className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center gap-1.5 shadow-lg transition-all flex-shrink-0"><Plus className="h-4 w-4" /> Novo colaborador</button>
                    </div>
                  </div>

                  {isFirebaseAvailable && dbUser && activeCompany?.id && <Suspense fallback={<p>Carregando histórico…</p>}>
                    <EmployeeHistoryPanel key={activeCompany.id + dbUser.uid} db={db} company={activeCompany.id} uid={dbUser.uid} onSelect={setPendingUserRemoval} />
                  </Suspense>}

                  {(employeeAttention || headcountEmployeeIds) && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-950">
                    <strong>{headcountEmployeeIds ? 'Ocupantes do cargo e setor selecionados' : employeeViews[employeeAttention][0]}</strong>
                    <button type="button" className="underline" onClick={() => { setEmployeeAttention(''); setHeadcountEmployeeIds(null); }}>Limpar recorte</button>
                  </div>}

                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
                    <label className="grid gap-1 text-xs font-semibold text-slate-700">Quadro
                      <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={employeeAttention} onChange={event => { setEmployeeAttention(event.target.value); setHeadcountEmployeeIds(null); }}>
                        <option value="">Todos os quadros</option>
                        {Object.entries(employeeViews).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Buscar por nome..."
                        value={empSearchText}
                        onChange={(e) => setEmpSearchText(e.target.value)}
                        className="pl-9 pr-3 py-2 w-full rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                    <select
                      value={empSectorFilter}
                      onChange={(e) => setEmpSectorFilter(e.target.value)}
                      className="px-3 py-2 w-full rounded-lg border border-slate-200 text-xs focus:outline-none bg-white font-semibold text-slate-700"
                    >
                      <option value="Todos">Todos os Setores</option>
                      {sectorCounts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.count})</option>)}
                    </select>
                    <select
                      value={empRoleFilter}
                      onChange={(e) => setEmpRoleFilter(e.target.value)}
                      className="px-3 py-2 w-full rounded-lg border border-slate-200 text-xs focus:outline-none bg-white font-semibold text-slate-700"
                    >
                      <option value="Todos">Todos os Cargos</option>
                      {roleCounts.map(r => <option key={r.name} value={r.name}>{r.name} ({r.count})</option>)}
                    </select>
                    <select
                      value={empProdGroupFilter}
                      onChange={(e) => setEmpProdGroupFilter(e.target.value)}
                      className="px-3 py-2 w-full rounded-lg border border-slate-200 text-xs focus:outline-none bg-white font-semibold text-slate-700"
                    >
                      <option value="Todos">Todos os Grupos</option>
                      <option value="">Sem Grupo ({employeeRecords.filter(u => !u.prodGroup).length})</option>
                      {prodGroupCounts.map(g => <option key={g.name} value={g.name}>{g.name} ({g.count})</option>)}
                    </select>
                    <select aria-label="Situação do colaborador" value={empStatusFilter} onChange={event => setEmpStatusFilter(event.target.value)}
                      className="px-3 py-2 w-full rounded-lg border border-slate-200 text-xs bg-white font-semibold text-slate-700">
                      <option value="Todos">Todas as situações</option>
                      <option value="active">Ativos</option>
                      <option value="inactive">Inativos</option>
                    </select>
                  </div>

                  <ResultSummary onReset={() => {
                    setEmpSearchText(''); setEmpSectorFilter('Todos'); setEmpStatusFilter('Todos');
                    setEmpRoleFilter('Todos'); setEmpProdGroupFilter('Todos');
                    setEmployeeAttention(''); setHeadcountEmployeeIds(null);
                  }}>
                    {filteredEmployees.length} {filteredEmployees.length === 1 ? 'colaborador encontrado' : 'colaboradores encontrados'}
                  </ResultSummary>
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full min-w-[760px] text-left text-xs text-slate-600 border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-400 uppercase font-black tracking-wide text-[9px] border-b border-slate-200">
                          <th className="p-4">Colaborador</th>
                          <th className="p-4">Vínculo</th>
                          <th className="p-4">Último acesso</th>
                          <th className="p-4">Situação</th>
                          <th className="p-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEmployees.map((user) => (
                          <tr key={user.id} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 transition-all group">
                            <td className="p-4 flex items-center gap-3">
                              <img src={user.avatar || DEFAULT_AVATAR} className="w-11 h-11 rounded-2xl object-cover border-2 border-white shadow-sm" alt="" />
                              <div>
                                <strong className="text-slate-900 font-extrabold block">{user.name}</strong>
                                <span className="text-[10px] text-slate-500 block font-medium mt-0.5">{user.isAdmin ? 'Administrador' : 'Colaborador'}</span>
                              </div>
                            </td>
                            <td className="p-4">
                              <strong className="block text-[11px] text-slate-800">{user.role || 'Cargo não informado'}</strong>
                              <div className="flex flex-wrap gap-1">
                                {getUserDepts(user).map(dId => (
                                  <span key={dId} className="mt-1 bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-full border border-slate-200 text-[9px]">
                                    {departmentsList.find(d => d.id === dId)?.name || dId}
                                  </span>
                                ))}
                              </div>
                              {user.prodGroup && <span className="block text-[9px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded mt-1 w-max">{user.prodGroup}</span>}
                              <span className="mt-2 block text-[9px] font-semibold text-slate-400">Gestor responsável</span>
                              <span className="block text-[10px] font-bold text-slate-700">{employeeRecords.find(manager => manager.id === user.managerId)?.name || 'Não definido'}</span>
                            </td>
                            <td className="p-4 text-[10px] font-medium text-slate-500 whitespace-nowrap">
                              {employeeAccessLabel(user.lastLoginAt) ? <><strong className="block text-slate-700">{employeeAccessLabel(user.lastLoginAt).date}</strong><span>{employeeAccessLabel(user.lastLoginAt).time}</span></> : <span className="font-bold text-amber-700">Ainda não acessou</span>}
                            </td>
                            <td className="p-4">
                              {!activeEmployeeIds.has(user.id) ? (
                                <><span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[9px] font-black text-slate-700">Inativo</span>
                                {user.terminationDate && <span className="mt-1 block text-[10px] text-slate-600">Demissão em {displayDay(user.terminationDate)}</span>}</>
                              ) : (!user.role || !getUserDepts(user).length) ? <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[9px] font-black text-amber-700">Cadastro incompleto</span> : employeeAccessLabel(user.lastLoginAt) ? <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[9px] font-black text-emerald-700">Ativo</span> : <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[9px] font-black text-blue-700">Aguardando acesso</span>}
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {canUsePersonnel && <button type="button" className="rounded-lg border px-2 py-1 text-blue-800" onClick={() => openTeamEmployeeView('hr-file', user.id)}>Ficha do RH</button>}
                                {canUsePersonnel && canOpenModule('time-pilot') && <button type="button" className="rounded-lg border px-2 py-1 text-blue-800" onClick={() => openPoint(user.id)}>Ponto</button>}
                                <button type="button" onClick={() => handleResetUserPin(user.id, user.name)} className="p-2 hover:bg-white rounded-xl text-slate-400 hover:text-blue-700 transition-all border border-transparent hover:border-blue-100" title="Redefinir PIN"><KeyRound className="h-4 w-4" /></button>
                                <button
                                  type="button"
                                  onClick={() => handleEditUser(user)}
                                  className="p-2 hover:bg-white rounded-xl text-slate-400 hover:text-slate-900 transition-all border border-transparent hover:border-slate-200"
                                  title="Editar Informações"
                                >
                                  <Edit2 className="h-4.5 w-4.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingUserRemoval(user)}
                                  className="p-2 hover:bg-white rounded-xl text-slate-400 hover:text-rose-600 transition-all border border-transparent hover:border-rose-100"
                                  aria-label={`Desligamento e exportação de ${user.name}`}
                                  title="Desligamento e exportação"
                                >
                                  <Trash2 className="h-4.5 w-4.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredEmployees.length === 0 && (
                          <tr>
                            <td colSpan="5" className="p-8 text-center text-slate-500 italic border-b border-slate-100">
                              Nenhum colaborador encontrado para os filtros selecionados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {mgmtSubTab === 'roles' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h3 className="font-extrabold text-slate-800 text-base">Cargos Existentes</h3>
                      <p className="text-slate-500 text-xs">Cargos ativos e inativos por setor. Inativos ficam fora do quadro sem excluir seus vínculos.</p>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="relative">
                        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          aria-label="Buscar por nome do cargo"
                          placeholder="Buscar por nome do cargo"
                          value={roleSearch}
                          onChange={event => setRoleSearch(event.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-700 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <select
                        aria-label="Filtrar cargos por setor"
                        value={roleSectorFilter}
                        onChange={event => setRoleSectorFilter(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="">Todos os setores</option>
                        {[...departmentsList].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(dept => (
                          <option key={dept.id} value={dept.id}>{dept.name}</option>
                        ))}
                      </select>
                    </div>
                    <select aria-label="Filtrar situação dos cargos" value={roleStatusFilter} onChange={event => setRoleStatusFilter(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:ring-1 focus:ring-blue-500">
                      <option value="all">Todas as situações</option><option value="active">Ativos</option><option value="inactive">Inativos</option>
                    </select>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <p role="status">{visibleRoles.length} de {rolesList.length} cargos · {rolesList.filter(isActiveRole).length} ativos</p>
                      {(roleSearch || roleSectorFilter || roleStatusFilter !== 'all') && (
                        <button type="button" onClick={() => { setRoleSearch(''); setRoleSectorFilter(''); setRoleStatusFilter('all'); }} className="font-bold text-blue-700 hover:underline">
                          Limpar filtros
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto pr-1">
                      {visibleRoles.length === 0 && (
                        <p className="rounded-xl border border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                          {rolesList.length ? 'Nenhum cargo encontrado com estes filtros.' : 'Nenhum cargo cadastrado.'}
                        </p>
                      )}
                      {visibleRoles.map(({ role, idx, roleDepartments }) => {
                        const isEditing = editingRoleId !== null && editingRoleId === role.id;
                        const linkedUsers = getRoleDeletionUsers(role, rolesList, employeeRecords, getUserDepts, employeeStatusDay);
                        const duplicates = matchingRoles(rolesList, role.name);
                        const mergeTarget = duplicates[0]?.id !== role.id ? duplicates[0] : null;

                        return (
                          <div
                            key={role.id || idx}
                            className="p-3 rounded-xl border border-slate-150 flex items-center justify-between bg-slate-50/50 hover:bg-slate-50 transition-all text-xs"
                          >
                            {isEditing ? (
                              <div className="flex flex-col gap-2 w-full">
                                <label className="flex flex-col gap-1 font-bold text-slate-700">
                                  Nome do cargo
                                  <input
                                    type="text"
                                    value={editingRoleValue}
                                    onChange={(e) => setEditingRoleValue(e.target.value)}
                                    className="px-2 py-1 w-full bg-white border border-slate-200 rounded-lg text-xs focus:outline-none"
                                    autoFocus
                                  />
                                </label>
                                <p className="text-[10px] text-slate-500">Ao salvar um novo nome, os cadastros dos colaboradores vinculados serão atualizados automaticamente.</p>
                                <textarea value={editingRoleDescription} onChange={(event) => setEditingRoleDescription(event.target.value)} rows="4" maxLength="2000" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-5 outline-none focus:border-blue-400" placeholder="Descreva as principais atividades, responsabilidades e requisitos do cargo." />
                                <div className="rounded-xl border border-slate-200 bg-white p-2"><span className="mb-1.5 block text-[9px] font-bold uppercase text-slate-400">Setores vinculados</span><div className="flex flex-wrap gap-1.5">{departmentsList.map(dept => <label key={dept.id} className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-bold ${editingRoleDepts.includes(dept.id) ? 'border-blue-300 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-600'}`}><input type="checkbox" checked={editingRoleDepts.includes(dept.id)} onChange={event => setEditingRoleDepts(previous => event.target.checked ? [...new Set([...previous, dept.id])] : previous.filter(id => id !== dept.id))} className="accent-blue-700" />{dept.name}</label>)}</div></div>
                                <div className="flex items-center gap-1.5 w-full justify-end">
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveRole(idx)}
                                      disabled={savingRole}
                                      className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-2.5 py-1 rounded-lg text-[10px] disabled:opacity-50"
                                    >
                                      {savingRole ? 'Salvando…' : 'Salvar'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingRole}
                                      onClick={() => { setEditingRoleId(null); setEditingRoleDepts([]); setEditingRoleDescription(''); }}
                                      className="text-slate-400 hover:text-slate-600 text-[10px]"
                                    >
                                      Sair
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex flex-col">
                                  <span className="font-extrabold text-slate-800">{role.name} <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${isActiveRole(role) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>{role.mergedIntoRoleId ? 'Unificado' : isActiveRole(role) ? 'Ativo' : 'Inativo'}</span></span>
                                  {confidentialPersonnel && <button type="button" className="self-start py-1 text-xs font-semibold text-blue-700 underline"
                                    onClick={() => openTeamSalary(role.id)}>Plano salarial</button>}
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    {roleDepartments.map(deptId => <span key={deptId} className="text-[9px] bg-slate-100 text-slate-600 font-bold px-1.5 py-0.5 rounded border border-slate-200">{departmentsList.find(d => d.id === deptId)?.name || deptId}</span>)}
                                    {duplicates.length > 1 && <span className="text-[10px] font-bold text-amber-800">Nome duplicado</span>}
                                  </div>
                                  <details className="mt-1 text-[10px] text-slate-600">
                                    <summary className="cursor-pointer font-bold">{linkedUsers.length} {linkedUsers.length === 1 ? 'vínculo ativo ou a revisar' : 'vínculos ativos ou a revisar'}</summary>
                                    {linkedUsers.length ? <ul className="mt-1 space-y-1">
                                      {linkedUsers.map(user => (
                                        <li key={user.id}>
                                          <button type="button" onClick={() => handleEditUser(user)} className="text-left font-semibold text-blue-700 hover:underline">{user.name}</button>
                                          <span> · {getUserDepts(user).map(id => departmentsList.find(dept => dept.id === id)?.name || id).join(', ') || 'Sem setor'}</span>
                                        </li>
                                      ))}
                                    </ul> : <p className="mt-1">Nenhum vínculo ativo ou pendente de revisão para este cargo.</p>}
                                  </details>
                                  <p className="mt-2 max-w-2xl whitespace-pre-wrap break-words text-[10px] leading-4 text-slate-500 [overflow-wrap:anywhere]">{role.description || 'Descrição das atividades ainda não cadastrada.'}</p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={savingRole}
                                    onClick={() => handleEditRole(idx)}
                                    className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900 transition-all"
                                    title="Editar Nome do Cargo"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                  {!role.mergedIntoRoleId && <button type="button" disabled={savingRole}
                                     onClick={() => handleRoleActiveChange(role)}
                                     className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                                     {isActiveRole(role) ? 'Inativar' : 'Reativar'}
                                   </button>}
                                   {mergeTarget && <button
                                    type="button"
                                    disabled={savingRole}
                                    onClick={() => handleMergeRole(role, mergeTarget)}
                                    className="rounded-lg px-2 py-1 font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                                  >
                                    Unificar duplicado
                                  </button>}
                                  <button
                                    type="button"
                                    disabled={savingRole}
                                    onClick={() => handleDeleteRole(role)}
                                    className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-rose-600 transition-all"
                                    title="Remover Cargo"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h4 className="font-black text-slate-850 text-sm">Criar Novo Cargo</h4>
                      <p className="text-slate-500 text-xs">Preencha o cargo e selecione todos os setores em que ele poderá ser utilizado.</p>
                    </div>

                    <form onSubmit={handleAddRole} className="flex flex-col gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Título do Cargo</label>
                        <input
                          type="text"
                          required
                          placeholder="Ex: Desenvolvedor Senior"
                          value={newRoleValue}
                          maxLength={120}
                          onChange={(e) => setNewRoleValue(e.target.value)}
                          className="px-3.5 py-2 w-full rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-400/50"
                        />
                      </div>
                      <div><label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Descritivo das atividades</label><textarea value={newRoleDescription} onChange={(event) => setNewRoleDescription(event.target.value)} rows="5" maxLength="2000" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs leading-5 outline-none focus:ring-2 focus:ring-slate-400/50" placeholder="Informe atividades, responsabilidades e requisitos que poderão ser reutilizados nas vagas." /><span className="mt-1 block text-[10px] text-slate-400">Este texto será sugerido automaticamente ao publicar uma vaga vinculada ao cargo.</span></div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Setores vinculados</label>
                        <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">{departmentsList.map(dept => <label key={dept.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${newRoleDepts.includes(dept.id) ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-transparent bg-white text-slate-600 hover:border-slate-200'}`}><input type="checkbox" checked={newRoleDepts.includes(dept.id)} onChange={event => setNewRoleDepts(previous => event.target.checked ? [...new Set([...previous, dept.id])] : previous.filter(id => id !== dept.id))} className="accent-blue-700" />{dept.name}</label>)}</div>
                        <span className="mt-1 block text-[10px] text-slate-400">Selecionados: {newRoleDepts.length}</span>
                      </div>
                      <button
                        type="submit" disabled={savingRole}
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-1 shadow mt-1"
                      >
                        <Plus className="h-4 w-4" /> Adicionar Cargo
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {mgmtSubTab === 'sectors' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in slide-in-from-bottom-2">
                  <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h3 className="font-extrabold text-slate-800 text-base">Setores Cadastrados</h3>
                      <p className="text-slate-500 text-xs">Gerencie os setores ativos, altere as nomenclaturas e a cor institucional dos crachás.</p>
                    </div>

                    <input type="search" aria-label="Buscar setor" placeholder="Buscar setor por nome"
                      value={sectorSearch} onChange={event => setSectorSearch(event.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
                    <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto pr-1">
                      {!departmentsList.some(dept => normalizedText(dept.name).includes(normalizedText(sectorSearch))) && <p className="p-3 text-xs text-slate-500">Nenhum setor encontrado.</p>}
                      {[...departmentsList].filter(dept => normalizedText(dept.name).includes(normalizedText(sectorSearch)))
                        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((dept) => {
                        const isEditing = editingSectorId === dept.id;
                        const connectedUsers = activeSectorCounts.find(sector => sector.id === dept.id)?.count || 0;
                        const connectedRoles = rolesList.filter(r => isActiveRole(r) && getRoleDepts(r).includes(dept.id)).length;

                        return (
                          <div
                            key={dept.id}
                            className="p-3.5 rounded-xl border border-slate-150 flex items-center justify-between bg-slate-50/50 hover:bg-slate-50 transition-all text-xs"
                          >
                            {isEditing ? (
                              <div className="flex flex-col gap-2.5 w-full">
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={editingSectorName}
                                    onChange={(e) => setEditingSectorName(e.target.value)}
                                    className="px-3 py-1.5 flex-1 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none"
                                    autoFocus
                                  />
                                  <select
                                    value={editingSectorColor}
                                    onChange={(e) => setEditingSectorColor(e.target.value)}
                                    className="px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] focus:outline-none"
                                  >
                                    {SECTOR_COLORS.map((col) => (
                                      <option key={col.class} value={col.class}>{col.name}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveSector(dept.id)}
                                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 rounded-lg text-[10px]"
                                  >
                                    Salvar Alterações
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingSectorId(null)}
                                    className="text-slate-500 hover:text-slate-700 text-[10px] px-2 py-1.5"
                                  >
                                    Sair
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-2">
                                    <strong className="text-slate-800 text-sm">{dept.name}</strong>
                                    <span className={`text-[8px] font-bold px-2 py-0.5 rounded border ${dept.color}`}>
                                      Amostra Crachá
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 text-[10px] text-slate-400 font-semibold">
                                    <span>{connectedUsers} colaboradores ativos</span>
                                    <span>👔 {connectedRoles} Cargos</span>
                                  </div>
                                  {confidentialPersonnel && dbUser && activeCompany?.id && <Managers compact db={db} company={activeCompany.id}
                                    departments={[dept]} active={activeEmployees} today={employeeStatusDay} />}
                                  <div className="flex flex-wrap gap-3">
                                    <button type="button" className="text-xs font-semibold text-blue-700 underline"
                                      onClick={() => openEmployeeList({ sector: dept.id, attention: 'active' })}>Ver equipe</button>
                                    <button type="button" className="text-xs font-semibold text-blue-700 underline"
                                      onClick={() => { setMgmtSectorFilter(dept.id); setMgmtSubTab('headcount'); }}>Ver quadro</button>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSectorId(dept.id);
                                      setEditingSectorName(dept.name);
                                      setEditingSectorColor(dept.color);
                                    }}
                                    className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900 transition-all"
                                    title="Editar Nome/Cor do Setor"
                                  >
                                    <Edit2 className="h-4.5 w-4.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSector(dept.id)}
                                    className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-rose-600 transition-all"
                                    title="Excluir Setor"
                                  >
                                    <Trash2 className="h-4.5 w-4.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h4 className="font-black text-slate-850 text-sm">Criar Novo Setor</h4>
                      <p className="text-slate-500 text-xs">Crie novas categorias de departamentos para a sua empresa.</p>
                    </div>

                    <form onSubmit={handleAddSector} className="flex flex-col gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nome do Setor</label>
                        <input
                          type="text"
                          required
                          placeholder="Ex: Recursos Humanos, Financeiro"
                          value={newSectorName}
                          onChange={(e) => setNewSectorName(e.target.value)}
                          className="px-3.5 py-2 w-full rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-400/50"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Visual do Crachá (Paleta)</label>
                        <select
                          value={newSectorColor}
                          onChange={(e) => setNewSectorColor(e.target.value)}
                          className="px-3 py-2.5 w-full rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none bg-white font-semibold text-slate-700"
                        >
                          {SECTOR_COLORS.map((col) => (
                            <option key={col.class} value={col.class}>{col.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60 mt-1">
                        <span className="text-[9px] font-bold text-slate-400 block uppercase mb-1">Prévia do Crachá:</span>
                        <div className="flex justify-center">
                          <span className={`text-[10px] font-bold px-3 py-1 rounded border ${newSectorColor}`}>
                            {newSectorName || 'Nome do Setor'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-1 shadow mt-1"
                      >
                        <Plus className="h-4 w-4" /> Criar Setor Oficial
                      </button>
                    </form>
                  </div>
                </div>
              )}

            </div>
          );
}
