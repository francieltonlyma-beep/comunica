import {Firestore} from 'firebase-admin/firestore';
import {credentialKey} from './privateCredentials';
import {SUPPORT_UID} from './platformSupport';

type Actor = {uid: string; companyId: string; isDeveloper: boolean};
type Data = Record<string, unknown>;
const validId = (value: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(value);
const normalizedName = (value: unknown) => String(value || '').trim().toLocaleLowerCase('pt-BR');
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Sao_Paulo'}).format(new Date());
const safeString = (value: unknown, max = 250) => typeof value === 'string' ? value.slice(0, max) : '';
const safeProfile = (id: string, input: Data) => ({
  ...Object.fromEntries(['name', 'role', 'birthDate', 'hireDate', 'terminationDate', 'email', 'phone', 'registrationNumber', 'employeeNumber',
    'matricula', 'emergencyName', 'emergencyPhone', 'emergencyRelationship', 'prodGroup'].map(key => [key, safeString(input[key])])),
  id,
});
const deptIds = (d: Data): string[] => [...new Set((Array.isArray(d.depts) ? d.depts : [d.dept || d.department]).filter(
  (value): value is string => typeof value === 'string' && validId(value),
))].slice(0, 50);
const tenant = (db: Firestore, appId: string, companyId: string) =>
  db.doc(`artifacts/${appId}/public/data/companies/${companyId}`);
const profileAuthorized = (profile: Data | undefined, manage: boolean) => {
  if (profile?.terminationDate) return false;
  if (profile?.isAdmin === true) return true;
  const permissions = profile?.permissions as Data | undefined;
  return !manage && permissions?.personnel === true && permissions?.personnelPrivate === true;
};
function validScope(appId: string, companyId: string, actor: Actor) {
  return appId === 'comunica-salvador' && [companyId, actor.uid].every(validId)
    && (actor.uid === SUPPORT_UID ? actor.isDeveloper : !actor.isDeveloper && actor.companyId === companyId);
}
function companyOpen(data: Data | undefined) {
  return Boolean(data && data.codeBlocked !== true && (!data.platformDemo || Number(data.demoExpiresAt) > Date.now()));
}

export async function removeEmployeeAccess(database: Firestore, appId: string, companyId: string,
  targetId: string, actor: Actor, effective = '', expectedUpdatedAt?: number) {
  if (!validScope(appId, companyId, actor) || !validId(targetId) ||
      targetId === SUPPORT_UID || targetId === actor.uid) throw new Error('Invalid removal request');

  const company = tenant(database, appId, companyId);
  const users = company.collection('users');
  const presence = company.collection('presence');
  const archive = company.collection('employeeHistory').doc(targetId);
  const historyDirectory = company.collection('employeeHistoryDirectory').doc(targetId);
  const credential = database.collection('_privateCredentials').doc(credentialKey({appId, companyId, userId: targetId}));

  return database.runTransaction(async transaction => {
    const authorizedRef = actor.uid === SUPPORT_UID ? database.doc(`_platformSupport/${SUPPORT_UID}`) : users.doc(actor.uid);
    const [companyDoc, actorDoc, prior] = await transaction.getAll(company, authorizedRef, archive);
    const data = actorDoc.data();
    const allowed = actor.uid === SUPPORT_UID ? data?.enabled === true && data.appId === appId : profileAuthorized(data, true);
    if (!companyOpen(companyDoc.data()) || !allowed) throw new Error('Not authorized');
    if (prior.exists) {
      if ((await transaction.get(users.doc(targetId))).exists) throw new Error('Conflicting identity');
      transaction.delete(company.collection('userDirectory').doc(targetId));
      return {presenceRemoved: 0, managerLinksRemoved: 0, alreadyOffboarded: true};
    }
    const [userSnapshots, presenceSnapshots, departmentSnapshots] = await Promise.all([
      transaction.get(users), transaction.get(presence), transaction.get(company.collection('departments')),
    ]);
    const target = userSnapshots.docs.find(document => document.id === targetId);
    const targetProfile = target?.data();
    if (!target || !targetProfile || targetProfile.isDeveloper === true) throw new Error('Employee not found');
    if (expectedUpdatedAt !== undefined && Number(targetProfile.updatedAt || 0) !== expectedUpdatedAt)
      throw new Error('Profile changed');
    const terminationDate = effective || safeString(targetProfile.terminationDate) || today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(terminationDate) ||
      !Number.isFinite(Date.parse(terminationDate)) ||
      new Date(terminationDate).toISOString().slice(0, 10) !== terminationDate ||
      terminationDate > today() || (targetProfile.hireDate && terminationDate < String(targetProfile.hireDate))) {
      throw new Error('Invalid termination date');
    }
    const employees = userSnapshots.docs.filter(document => document.id !== SUPPORT_UID && document.data().isDeveloper !== true);
    const activeOthers = employees.filter(document => document.id !== targetId && !document.data().terminationDate);
    if (!activeOthers.length) throw new Error('Last employee');
    if (!activeOthers.some(document => document.data().isAdmin === true)) throw new Error('Last administrator');

    const name = normalizedName(targetProfile.name);
    const nameIsUnique = Boolean(name) && employees.filter(document => normalizedName(document.data().name) === name).length === 1;
    const linkedPresence = presenceSnapshots.docs.filter(document => {
      const row = document.data();
      return row.userId === targetId || (!row.userId && nameIsUnique && normalizedName(row.name) === name);
    });
    const reports = employees.filter(document => document.id !== targetId && document.data().managerId === targetId);
    const managedDepartments = departmentSnapshots.docs.filter(document => document.data().managerId === targetId);
    if (5 + linkedPresence.length + reports.length * 2 + managedDepartments.length > 470) throw new Error('Too many linked records');
    const reportDirectories = reports.length > 0 ? await transaction.getAll(...reports.map(document =>
      company.collection('userDirectory').doc(document.id))) : [];
    const departmentNames = deptIds(targetProfile).map(id => safeString(departmentSnapshots.docs.find(doc => doc.id === id)?.data().name) || id);
    const managerName = safeString(employees.find(doc => doc.id === targetProfile.managerId)?.data().name);
    const recordedAt = Date.now();
    transaction.create(archive, {
      profile: safeProfile(targetId, {...targetProfile, terminationDate}),
      departmentNames, managerName, recordedAt, recordedBy: actor.uid,
      formerDirectReportCount: reports.length,
      formerManagedSectorCount: managedDepartments.length,
    });
    transaction.create(historyDirectory, {id: targetId, name: safeString(targetProfile.name), role: safeString(targetProfile.role), terminationDate, recordedAt, archived: false});
    transaction.delete(target.ref);
    transaction.delete(company.collection('userDirectory').doc(targetId));
    transaction.delete(credential);
    linkedPresence.forEach(document => transaction.delete(document.ref));
    reports.forEach(document => transaction.update(document.ref, {managerId: '', updatedAt: recordedAt}));
    reportDirectories.filter(document => document.exists).forEach(document => transaction.update(document.ref, {managerId: ''}));
    managedDepartments.forEach(document => transaction.update(document.ref, {managerId: '', managerSince: ''}));
    return {presenceRemoved: linkedPresence.length, managerLinksRemoved: reports.length + managedDepartments.length, alreadyOffboarded: false};
  });
}

export async function archiveEmployeeCard(database: Firestore, appId: string, companyId: string, targetId: string,
  actor: Actor, exportedFormat: string) {
  if (!validScope(appId, companyId, actor) || actor.isDeveloper || !validId(targetId) ||
    !['pdf', 'xlsx'].includes(exportedFormat)) throw new Error('Invalid request');
  const company = tenant(database, appId, companyId);
  return database.runTransaction(async transaction => {
    const entry = company.collection('employeeHistoryDirectory').doc(targetId);
    const [companyDoc, member, archive, listing] = await transaction.getAll(company, company.collection('users').doc(actor.uid),
      company.collection('employeeHistory').doc(targetId), entry);
    if (!companyOpen(companyDoc.data()) || !profileAuthorized(member.data(), true) || !archive.exists || !listing.exists)
      throw new Error('Not authorized');
    if (listing.data()?.archived !== true) transaction.update(entry, {
      archived: true, archivedAt: Date.now(), archivedBy: actor.uid, exportedFormat,
    });
    return {archived: true};
  });
}

export async function employeeHistoryDossier(database: Firestore, appId: string, companyId: string, targetId: string, actor: Actor) {
  if (!validScope(appId, companyId, actor) || actor.isDeveloper || !validId(targetId) || targetId === SUPPORT_UID)
    throw new Error('Invalid request');
  const company = tenant(database, appId, companyId);
  const users = company.collection('users');
  const [companyDoc, member] = await database.getAll(company, users.doc(actor.uid));
  if (!companyOpen(companyDoc.data()) || !profileAuthorized(member.data(), false)) throw new Error('Not authorized');
  const [saved, current] = await database.getAll(company.collection('employeeHistory').doc(targetId), users.doc(targetId));
  const archived = saved.data();
  const profile = current.data();
  const registered = archived?.profile as Data | undefined;
  if (!registered && (!profile || profile.isDeveloper === true)) throw new Error('Not found');

  const [departments, manager] = profile ? await Promise.all([
    deptIds(profile).length ? database.getAll(...deptIds(profile).map(id => company.collection('departments').doc(id))) : [],
    typeof profile.managerId === 'string' && validId(profile.managerId) ? users.doc(profile.managerId).get() : null,
  ]) : [[], null];
  const employee = safeProfile(targetId, registered ?? profile!);
  const departmentNames = registered ? archived!.departmentNames : departments.map(doc => safeString(doc.data()?.name) || doc.id);
  const managerName = registered ? archived!.managerName : safeString(manager?.data()?.name);
  const [hrCases, closures, goals, adjustments] = await Promise.all([
    company.collection('hrCases').where('employeeId', '==', targetId).limit(201).get(),
    company.collection('timePilotUsers').doc(targetId).collection('closures').orderBy('updatedAt', 'desc').limit(13).get(),
    company.collection('development').doc(targetId).collection('goals').limit(201).get(),
    company.collection('salaryChanges').where('person', '==', targetId).limit(201).get(),
  ]);
  const workHistory = [
    ...hrCases.docs.slice(0, 200).flatMap(doc => {
      const row = doc.data();
      // Avoid medical/disciplinary material and free-form notes in a shareable backup.
      const descriptions: Record<string, string> = {admission: 'Admissão', termination: 'Desligamento', transfer: 'Mudança de vínculo', experience: 'Experiência'};
      return Object.prototype.hasOwnProperty.call(descriptions, row.kind) ? [{date: safeString(row.effective || row.due), type: 'RH', title: descriptions[row.kind], status: safeString(row.status)}] : [];
    }),
    ...adjustments.docs.slice(0, 200).map(doc => ({date: safeString(doc.data().effective), type: 'Remuneração', title: 'Reajuste individual registrado', status: ''})),
  ];
  const indicators = [
    ...(goals.size ? [{label: 'Metas de PDI concluídas', value: goals.docs.slice(0, 200).filter(doc => doc.data().status === 'done').length, period: goals.size > 200 ? 'Até 200 metas consultadas' : 'Histórico disponível'}] : []),
    ...closures.docs.slice(0, 12).flatMap(doc => {
      const {status, totals} = doc.data();
      return status === 'closed' && Number.isFinite(totals?.worked) && Number.isFinite(totals?.balance) ? [
        {label: 'Ponto fechado: horas trabalhadas', value: Math.round(totals.worked * 100 / 60) / 100, period: doc.id},
        {label: 'Ponto fechado: saldo em horas', value: Math.round(totals.balance * 100 / 60) / 100, period: doc.id},
      ] : [];
    }),
  ];
  // Revalidate live membership before returning confidential data in case access changed during reads.
  const [companyNow, actorNow] = await database.getAll(company, users.doc(actor.uid));
  if (!companyOpen(companyNow.data()) || !profileAuthorized(actorNow.data(), false)) throw new Error('Not authorized');
  return {employee, companyName: safeString(companyDoc.data()?.name), departmentNames, managerName, indicators, workHistory,
    generatedAt: Date.now(), scopeNote: 'Ficha cadastral, PDI, até 12 competências do Ponto e até 200 registros de RH/reajuste por fonte. Não inclui anexos, prontuários, credenciais ou a folha contábil.'};
}
