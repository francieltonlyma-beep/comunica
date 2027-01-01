import { AttendanceCheck } from './RhChecks.jsx';
import { payrollReview } from './reviewModel.js';
import { canEditPublishedSchedule } from './publishedScheduleEdit.js';
import { BankRules, BankSummary } from './BankRules.jsx';
import PointJourney from './PointJourney.jsx';
import PointTeamOverview from './PointTeamOverview.jsx';
import PointTeamClosing from './PointTeamClosing.jsx';
import { pointClosureSignature, pointBlockingIssues as blockingIssues } from './pointTeamClosing.js';
import PurchaseSelect from './PurchaseSelect.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Clock, Download } from 'lucide-react';
import { collection, doc, getDocsFromServer, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import TimeDeviceButton from './TimeDeviceButton.jsx';
import TimePunchConfirmation from './TimePunchConfirmation.jsx';
import { confirmedPunchResult, punchConfirmationTime } from './timePunchConfirmation.js';
import TimePunchAreas from './TimePunchAreas.jsx';
import { getPunchPosition, pointDepartments } from './timePunchLocation.js';
import { brandedCsvRows, reportSignature } from './reportBrand.js';
import TimeBalanceParameters from './TimeBalanceParameters.jsx';
import { accumulatedTimeBank, effectiveTimeBalance, pointTimeBalance, timeBalanceMode, timeBalanceModes } from './timeBalanceTreatment.js';
import TimeRecordParameters from './TimeRecordParameters.jsx';
import { isMissedWork, MEDICAL_ATTENDANCE_LABELS } from './employeeAttendance.js';
import { calendarRecordsForDay, shiftCalendarDate } from './scheduleCalendarModel.js';
import { pointReviewLabels, summarizePointReview } from './pointOperationalReview.js';
import { openPointOperationalReport, pointHours as hours } from './pointOperationalReport.js';
import { buildPointDays, pointIssues, pointLabels as punchTypes, summarizePointDays, pointVerificationLabel } from './timePilotReview.js';

const defaultPolicy = { adjustmentDays: 0, reasonLength: 4, deviceVerification: true, reminderFollowUp: 0, attendanceTolerance: 0 };
const zone = 'America/Sao_Paulo';
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const datetime = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' });
const time = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const day = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });
const states = { pending: 'Aguardando análise', approved: 'Aprovado', rejected: 'Recusado' };
const panel = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6';
const field = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm';
const button = 'min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50';
const primary = 'min-h-11 rounded-xl bg-blue-700 px-4 py-2 font-bold text-white hover:bg-blue-800 disabled:opacity-50';

function monthBounds(month) {
  const [year, number] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 10);
  return [new Date(`${month}-01T00:00:00-03:00`), new Date(`${next}T00:00:00-03:00`)];
}

const clock = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
const summaryLabels = { planned: 'Previstas', worked: 'Trabalhadas', justified: 'Justificadas', balance: 'Saldo do mês' };

function csvCell(value) {
  if (typeof value === 'number') return String(value);
  const content = String(value ?? '');
  return '"' + (/^(?:[\t\r\n]|\s*[=+@-])/.test(content) ? "'" : '') + content.replaceAll('"', '""') + '"';
}

function attendanceLabel(record, medicalKinds) {
  if (isMissedWork(record)) return 'Falta registrada';
  const status = MEDICAL_ATTENDANCE_LABELS[medicalKinds?.get(record.id)] || (record.startTime ? 'Indisponibilidade parcial registrada' : 'Ausência registrada');
  return record.startTime && record.endTime ? `${status} · ${record.startTime}–${record.endTime}` : status;
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob(Array.isArray(content) ? content : [content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PointClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <p className="mt-4 text-5xl font-black tracking-tight tabular-nums sm:text-6xl">{time.format(now)}</p>;
}

function confirmedToday(rows, today) {
  return (rows || []).filter(row => (row.kind === 'punch' || row.kind === 'adjustment') && calendar.format(row.occurredAt.toDate()) === today)
    .sort((a, b) => a.occurredAt.toDate() - b.occurredAt.toDate());
}

function receipt(row) {
  download(`comunica-batida-piloto-${row.id}.txt`,
    `Comunica Gestão — comprovante de teste\nBatida: ${datetime.format(row.occurredAt.toDate())} (Brasília)\nIdentificador: ${row.id}\nVerificação: ${pointVerificationLabel(row) || 'Não indicada'}\nUso exclusivo para validação do piloto.\n${reportSignature}\n`,
    'text/plain;charset=utf-8');
}

export default function TimePilotWorkspace({ guide, bankSchedule, manageBankGroups, onPlanning, journeyReady, journeyBusy, holidays = [], holidaysReady = true, onEditJourney, canEditJourney, onRegisterAttendance, canPlanJourney, publishJourney, functionsClient, db, appId, company, companyName, uid, admin, canReviewCompany, canClose, managerDepartments, employees, settings, absences, absencesReady, medicalKinds, departments, getDepartments, onCalendar, onEmployee, initialEmployee, initialMonth, dailyPresence = [], activeEmployeeIds, onReviewAttendance }) {
  const canReview = canReviewCompany || managerDepartments.length > 0;
  const managedDepartments = canReviewCompany ? departments : departments.filter(item => managerDepartments.includes(item.id));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const now = new Date(nowMs);
  const [view, setView] = useState(canReview && initialEmployee && initialEmployee !== uid ? 'team' : 'self');
  const [settingTab,setSettingTab] = useState('journey');
  const configuring = view === 'settings' && canReviewCompany;
  const [policy, setPolicy] = useState(null);
  const [selfTab, setSelfTab] = useState(guide === 'history' ? 'history' : guide === 'manual' ? 'adjustment' : 'today');
  const punchDialog = useRef(null);
  const contingencyDialog = useRef(null);
  const [contingencyReason, setContingencyReason] = useState('');
  const [online, setOnline] = useState(()=>navigator.onLine);
  const offlineKey = `comunica-point-draft:${company}:${uid}`;
  const [offlineDraft,setOfflineDraft]=useState(()=>{
    try{const stored=localStorage.getItem(offlineKey);return stored&&Number.isFinite(Date.parse(stored))?stored:null;}catch{return null;}
  });
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const [employee, setEmployee] = useState(initialEmployee || '');
  const [filter, setFilter] = useState('all');
  const [month, setMonth] = useState(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth || '') ? initialMonth : calendar.format(new Date()).slice(0, 7));
  const [read, setRead] = useState(null);
  const [scheduleRead, setScheduleRead] = useState(null);
  const [closureRead, setClosureRead] = useState(null);
  const [balanceRead, setBalanceRead] = useState(null);
  const [department, setDepartment] = useState('');
  const [adjustmentType, setAdjustmentType] = useState('');
  const [linkedDay, setLinkedDay] = useState('');
  const [correction, setCorrection] = useState(null);
  const [decision, setDecision] = useState(null);
  const [history, setHistory] = useState(null);
  const [teamQueue, setTeamQueue] = useState(null);
  const [batchSelection, setBatchSelection] = useState([]);
  const [batchReason, setBatchReason] = useState('');
  const [batchStatus, setBatchStatus] = useState('approved');
  const queueRequest = useRef(0);
  const adjustmentForm = useRef(null);
  const decisionDialog = useRef(null);
  const [message, setMessage] = useState('');
  const [punchConfirmation, setPunchConfirmation] = useState(null);
  const dismissPunchConfirmation = useCallback(() => setPunchConfirmation(null), []);
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const pendingPunch = useRef(null);
  const [adjustmentDate, setAdjustmentDate] = useState('');
  const [adjustmentHour, setAdjustmentHour] = useState('');
  const [reason, setReason] = useState('');
  const isTeam = (view === 'team' && canReview) || configuring;
  const target = isTeam ? employee : uid;
  const scope = JSON.stringify([target, month]);
  const rows = read?.scope === scope ? read.rows : null;
  const base = ['artifacts', appId, 'public', 'data', 'companies', company];
  const currentMonth = calendar.format(now).slice(0, 7);
  const enabled = settings?.enabled === true;
  const person = employees.find(item => item.id === target);
  const today = calendar.format(now);
  // Read today's original records by civil date, independent of the workday
  // grouping. The first hours of a month can belong to the previous workday.
  const todayPunches = confirmedToday(rows, today);
  const contingencyReviewOf = id => (rows || []).find(row => row.kind === 'contingencyReview' && row.status === 'reviewed' && row.originalId === id);
  const correctionPending = id => (rows || []).some(row => row.replacesId === id && row.status === 'pending');
  const correctionApproved = id => (rows || []).some(row => row.replacesId === id && row.status === 'approved');
  const requestCorrection = row => startAdjustment(calendar.format(row.occurredAt.toDate()), { type: row.punchType, at: row.occurredAt.toDate() }, false, row);
  const schedules = scheduleRead?.target === target ? scheduleRead.rows : null;
  const scheduleReady = scheduleRead?.target === target && scheduleRead.ready && absencesReady && holidaysReady;
  const operationalStatus = dailyPresence.find(row => row.date === today && row.userId === target)?.status;
  const daily = calendarRecordsForDay(today, { schedules: schedules || [], absences }, { employee: target });
  const configurableEmployees = employees.filter(item => !item.isDeveloper &&
    (canReviewCompany || (item.id !== uid && pointDepartments(item).some(id => managerDepartments.includes(id)))));
  const roster = configurableEmployees.filter(item => item.id !== uid && (!department || pointDepartments(item).includes(department)));
  const queueScope = JSON.stringify([department, month, roster.map(item => item.id).sort()]);
  const queue = teamQueue?.scope === queueScope ? teamQueue : null;
  const batchItems = (queue?.rows || []).filter(item => !item.row.replacesId && batchSelection.includes(item.employee.id+'/'+item.row.id));
  const confirmedMonth = read?.scope === scope && read.confirmed;
  // Hoje and Manual never render the monthly review. Defer its diagnostics and
  // fingerprint until the user opens Espelho or the team view.
  const needsMonthlyReview = isTeam || selfTab === 'history';
  const days = needsMonthlyReview && rows && target && month <= currentMonth ? buildPointDays({
    month, today, now: nowMs, rows, schedules: schedules || [], absences, employee: target, confirmedMonth, scheduleReady, holidays,
  }) : [];
  const totals = summarizePointDays(days);
  const reviewDates = payrollReview(days, isMissedWork);
  const review = summarizePointReview(days);
  const complete = confirmedMonth && scheduleReady;
  const pending = days.reduce((total, date) => total + date.pending + date.contingencyPending, 0);
  const blockers = days.filter(date => date.issues.some(issue => blockingIssues.has(issue))).length;
  const closures = closureRead?.target === target ? closureRead.rows : null;
  const closure = closures?.find(item => item.id === month);
  const closed = closure?.status === 'closed';
  const activeBalanceRead = balanceRead?.target === target ? balanceRead : null;
  const balanceConfig = activeBalanceRead?.config;
  const effectiveBalance = effectiveTimeBalance(balanceConfig, month);
  const treatment = pointTimeBalance(closure, balanceConfig, month, totals.balance);
  const accumulated = needsMonthlyReview && closureRead?.target === target && closureRead.ready ? accumulatedTimeBank(closures, month) : null;
  const visibleDays = days.filter(date => filter === 'all'
    || (filter === 'pending' && (date.pending || date.contingencyPending))
    || (filter === 'registeredMissed' && date.past && date.attendance.some(isMissedWork))
    || (filter === 'holiday' && date.holiday)
    || (filter === 'blockers' && date.issues.some(issue => blockingIssues.has(issue)))
    || (filter === 'differences' && date.issues.length)
    || (filter === 'review' && date.review.flags.some(flag => flag !== 'night'))
    || (filter === 'night' && date.review.night > 0)
    || date.issues.includes(filter));
  const signature = needsMonthlyReview && complete ? pointClosureSignature(days) : '';
  const [fingerprintRead, setFingerprintRead] = useState(null);
  const fingerprint = fingerprintRead?.signature === signature ? fingerprintRead.value : '';
  const changedAfterClose = closed && fingerprint && fingerprint !== closure.fingerprint;
  const readyToClose = complete && Boolean(closureRead?.ready && activeBalanceRead?.ready && fingerprint) && month < currentMonth
    && days.length > 0 && days.every(date => date.past) && !pending && !blockers;
  const activeDecision = decision?.scope === scope;
  useEffect(()=>{
    onPlanning?.(configuring && settingTab==='journey');
    return ()=>onPlanning?.(false);
  },[configuring,settingTab,onPlanning]);
  const selectView = next => { dismissPunchConfirmation(); setView(next); setFilter('all'); setDecision(null); };

  useEffect(() => {
    const dialog = decisionDialog.current;
    if (activeDecision && dialog && !dialog.open) dialog.showModal();
  }, [activeDecision]);

  useEffect(() => {
    if (!signature) return undefined;
    let active = true;
    void crypto.subtle.digest('SHA-256', new TextEncoder().encode(signature)).then(result => {
      if (active) setFingerprintRead({ signature, value: Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, '0')).join('') });
    }).catch(() => {});
    return () => { active = false; };
  }, [signature]);

  useEffect(() => {
    if (!enabled || !target) return undefined;
    const tenant = ['artifacts', appId, 'public', 'data', 'companies', company];
    const scheduleSource = query(collection(db, ...tenant, 'schedules'), where('userId', '==', target));
    const closureSource = collection(db, ...tenant, 'timePilotUsers', target, 'closures');
    const listen = (reference, setSnapshot) => onSnapshot(reference, { includeMetadataChanges: true }, snapshot => setSnapshot({
      target, ready: !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites,
      rows: snapshot.docs.map(item => ({ ...item.data(), id: item.id })),
    }), () => setSnapshot({ target, rows: [], error: true }));
    const stopSchedule = listen(scheduleSource, setScheduleRead);
    const stopClosures = listen(closureSource, setClosureRead);
    const stopBalance = onSnapshot(doc(db, ...tenant, 'timePilotUsers', target, 'balanceSettings', 'treatment'),
      { includeMetadataChanges: true },
      snapshot => setBalanceRead({ target, config: snapshot.data() || null, ready: !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites }),
      () => setBalanceRead({ target, ready: false, error: true }));
    return () => { stopSchedule(); stopClosures(); stopBalance(); };
  }, [db, appId, company, enabled, target]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!enabled || !target || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
    const [start, end] = monthBounds(month);
    const records = collection(db, 'artifacts', appId, 'public', 'data', 'companies', company, 'timePilotUsers', target, 'records');
    return onSnapshot(query(records, where('occurredAt', '>=', new Date(start.getTime() - 86400000)), where('occurredAt', '<', new Date(end.getTime() + 86400000)), orderBy('occurredAt', 'desc')), { includeMetadataChanges: true },
      snapshot => setRead({ scope, confirmed: !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites, rows: snapshot.docs.filter(item => !item.metadata.hasPendingWrites)
        .map(item => ({ id: item.id, ...item.data() })) }),
      () => setRead({ scope, rows: [], error: true }));
  }, [db, appId, company, enabled, month, target, scope]);

  useEffect(() => onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'companies', company, 'timePilot', 'parameters'),
    snap => setPolicy(snap.data() || defaultPolicy), () => setPolicy(null)), [db, appId, company]);

  function savePolicy(next) {
    if (!window.confirm('Aplicar aos novos pedidos de toda a empresa? Prazo: ' + (next.adjustmentDays || 'sem limite') + (next.adjustmentDays ? ' dias' : '') + '. Justificativa mínima: ' + next.reasonLength + ' caracteres. Verificação pelo aparelho: ' + (next.deviceVerification ? 'ativada' : 'desativada') + '.')) return;
    const call = httpsCallable(functionsClient, 'timeDeviceVerification');
    void save(async()=>{await call({company,action:'savePolicy',next,expected:policy});},'Parâmetros salvos.');
  }

  async function saveBankRule(selected, policy, group) {
    if (!configuring || !canReviewCompany || !enabled || month < currentMonth) return 'Selecione o mês atual ou futuro para iniciar uma regra.';
    const failed = [];
    let count = 0;
    const ok = await save(async () => {
      for (const person of selected) {
        if (person.id === uid) continue;
        const ref = doc(db,...base,'timePilotUsers',person.id,'balanceSettings','treatment');
        const close = doc(db,...base,'timePilotUsers',person.id,'closures',month);
        try {
          await runTransaction(db,async tx => {
            const [setting,period] = await Promise.all([tx.get(ref),tx.get(close)]);
            if (period.data()?.status === 'closed') throw new Error('closed');
            const config = setting.data();
            if (group) {
              const latest = (await tx.get(doc(db,...base,'settings','schedule-rules'))).data();
              const source = latest?.ruleGroups?.find(item=>item.id===group.id);
              if (!source?.userIds?.includes(person.id) || (latest.version || 1) !== bankSchedule.version) throw new Error('changed');
            } else if ((config?.revision || 0) !== (balanceConfig?.revision || 0)) throw new Error('changed');
            tx.set(ref,{
              changes:{...config?.changes,[month]:'bank'},effectiveMonth:month,
              policies:{...config?.policies,[month]:policy},
              revision:(config?.revision || 0)+1,updatedBy:uid,updatedAt:serverTimestamp()
            });
          });
          count++;
        } catch (error) {
          failed.push(person.name + (error.message==='closed'?' (mês fechado)':error.message==='changed'?' (dados alterados)':' (falha ao salvar)'));
        }
      }
      return 'Regra aplicada a '+count+' de '+selected.length+' colaboradores.';
    },'Regra salva.');
    return ok ? 'Aplicada a '+count+' de '+selected.length+'. '+(failed.length?'Pendentes — '+failed.join(', '):'') : 'Não foi possível salvar a regra.';
  }

  async function saveBalanceTreatment(mode) {
    if (!isTeam || !canReviewCompany || !target || target === uid || !activeBalanceRead?.ready || !closureRead?.ready || closed || !timeBalanceMode(mode)) return;
    const reference = doc(db, ...base, 'timePilotUsers', target, 'balanceSettings', 'treatment');
    const monthReference = doc(db, ...base, 'timePilotUsers', target, 'closures', month);
    await save(() => runTransaction(db, async transaction => {
      const [setting, closureSnapshot] = await Promise.all([transaction.get(reference), transaction.get(monthReference)]);
      if (closureSnapshot.data()?.status === 'closed') throw new Error('closureChanged');
      const config = setting.data() || null;
      if ((config?.revision || 0) !== (balanceConfig?.revision || 0)) throw new Error('stale');
      transaction.set(reference, { ...(config?.policies ? {policies:config.policies} : {}), changes: { ...config?.changes, [month]: mode }, effectiveMonth: month,
        revision: (config?.revision || 0) + 1, updatedAt: serverTimestamp(), updatedBy: uid });
    }), 'Tratamento do saldo salvo.');
  }

  async function save(action, success) {
    if (locked.current) return false;
    if (!navigator.onLine) {
      setMessage('Sem conexão. Reconecte-se para enviar o registro.');
      return false;
    }
    locked.current = true;
    setSaving(true);
    setMessage('');
    dismissPunchConfirmation();
    try {
      const result = await action();
      setMessage(typeof result === 'string' ? result : success);
      return true;
    } catch (error) {
      if (error.message === 'pointLocation') { setMessage('Localização indisponível. Ative a permissão ou registre por contingência.'); return false; }
      if (error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED') { setMessage('Verificação cancelada ou indisponível. Você pode registrar por contingência.'); return false; }
      if (error.code?.startsWith('functions/')) { setMessage(error.message); return false; }
      if (error.message === 'closureChanged') { setMessage('O fechamento mudou enquanto você estava nesta tela. Confira o estado atual e tente novamente.'); return false; }
      if (error.message === 'stale') { setMessage('Os parâmetros mudaram. Revise os valores atuais.'); return false; }
      setMessage('Não foi possível concluir. Confira sua conexão e tente novamente.');
      return false;
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  const recordsFor = user => collection(db, ...base, 'timePilotUsers', user, 'records');
  async function testPointAlert() {
    try {
      if(Capacitor.isNativePlatform()){
        const permission=await LocalNotifications.requestPermissions();
        if(permission.display!=='granted')throw new Error('permission');
        await LocalNotifications.schedule({notifications:[{id:Math.floor(Math.random()*1000000000),title:'Teste de lembrete de ponto',body:'Alerta local do Comunica. Nenhuma batida foi registrada.',extra:{point:true},schedule:{at:new Date(Date.now()+1000)}}]});
      }else{
        if(!('Notification' in window)||!('serviceWorker' in navigator))throw new Error('unsupported');
        const permission=await Notification.requestPermission();
        if(permission!=='granted')throw new Error('permission');
        const registration=await navigator.serviceWorker.getRegistration();
        if(!registration?.active)throw new Error('unsupported');
        await registration.showNotification('Teste de lembrete de ponto',{body:'Alerta local do Comunica. Nenhuma batida foi registrada.',icon:'/pwa/icon-192.png',tag:'point-local-test'});
      }
      setMessage('Teste local solicitado. Confira se o aparelho exibiu o alerta. Este teste não confirma o recebimento de push pelo servidor.');
    }catch{setMessage('Não foi possível apresentar o alerta local. Verifique a permissão de notificações e a instalação do aplicativo.');}
  }

  function showPunch(result) {
    const confirmed = confirmedPunchResult(result);
    if (!confirmed) return 'Não foi possível confirmar uma nova batida. Consulte o espelho antes de tentar novamente.';
    setMonth(calendar.format(new Date()).slice(0, 7));
    setPunchConfirmation(confirmed);
    return '';
  }

  function clearOfflineDraft(){
    try{localStorage.removeItem(offlineKey);}catch{/* Storage may be unavailable. */}
    setOfflineDraft(null);
  }
  function openOfflineDraft(value){
    const date=new Date(value);
    startAdjustment(calendar.format(date),null,true);
    setAdjustmentHour(clock.format(date));
    setMessage('Horário anotado no dispositivo. Selecione o tipo da batida e envie o pedido após reconectar. Nenhuma batida foi confirmada.');
  }
  function recordOfflineDraft(){
    if(offlineDraft){openOfflineDraft(offlineDraft);return;}
    const value=new Date().toISOString();
    try{localStorage.setItem(offlineKey,value);setOfflineDraft(value);}catch{setMessage('Não foi possível salvar o rascunho no dispositivo. Mantenha o formulário aberto.');}
    openOfflineDraft(value);
  }
  function registerContingency() {
    if(!online){contingencyDialog.current?.close();recordOfflineDraft();return;}
    if (locked.current || !contingencyReason) return;
    contingencyDialog.current?.close();
    void save(async () => {
      pendingPunch.current ??= doc(recordsFor(uid)).id;
      const call = httpsCallable(functionsClient, 'timeDeviceVerification');
      const { data } = await call({ company, action: 'contingency', requestId: pendingPunch.current, reason: contingencyReason });
      pendingPunch.current = null;
      setContingencyReason('');
      return showPunch(data);
    }, '');
  }

  function registerPunch() {
    if(!online){punchDialog.current?.close();recordOfflineDraft();return;}
    if (locked.current) return;
    punchDialog.current?.close();
    void save(async () => {
      pendingPunch.current ??= doc(recordsFor(uid)).id;
      const position = await getPunchPosition();
      const call = httpsCallable(functionsClient, 'timeDeviceVerification');
      const { data } = await call({ company, action: 'record', requestId: pendingPunch.current, position });
      pendingPunch.current = null;
      return showPunch(data);
    }, 'Batida de teste registrada.');
  }

  async function requestAdjustment(event) {
    event.preventDefault();
    const occurrence = new Date(`${adjustmentDate}T${adjustmentHour}:00-03:00`);
    if (!Number.isFinite(occurrence.getTime()) || occurrence > new Date() || reason.trim().length < 4) {
      setMessage('Informe um horário já ocorrido e um motivo com pelo menos quatro caracteres.');
      return;
    }
    const civil = calendar.format(occurrence);
    const workDate = linkedDay || civil;
    if (!adjustmentType || workDate > civil || civil > shiftCalendarDate(workDate, 1)) {
      setMessage('Confira o tipo e o horário da batida. Em uma jornada noturna, use a data real da batida.');
      return;
    }
    if (!policy || reason.trim().length < policy.reasonLength || (policy.adjustmentDays && new Date().getTime() - occurrence.getTime() > policy.adjustmentDays * 86400000)) {
      setMessage('Confira o prazo do ajuste e o tamanho mínimo da justificativa.');
      return;
    }
    if (correction && (civil !== correction.date || adjustmentType !== correction.type)) {
      setMessage('Informe o horário corrigido dentro da mesma data e tipo da batida original.'); return;
    }
    if (correction && rows?.some(row => row.replacesId === correction.id && row.status === 'pending')) {
      setMessage('Já existe uma solicitação de alteração pendente para esta batida.'); return;
    }
    if (!window.confirm('Enviar para aprovação ' + (correction ? 'a alteração de horário para ' : 'a batida manual de ') + datetime.format(occurrence) + '?')) return;
    const ref = doc(recordsFor(uid));
    const sent = await save(() => setDoc(ref, {
      kind: 'adjustment', occurredAt: occurrence, createdAt: serverTimestamp(), reason: reason.trim(), status: 'pending',
      punchType: adjustmentType, workStart: new Date(workDate + 'T00:00:00-03:00'), ...(correction ? { replacesId: correction.id } : {}),
    }), 'Solicitação enviada para aprovação. Acompanhe a decisão em Hoje ou Espelho.');
    if (sent) {
      if(offlineDraft&&calendar.format(new Date(offlineDraft))===adjustmentDate&&clock.format(new Date(offlineDraft))===adjustmentHour)clearOfflineDraft();
      setMonth(workDate.slice(0, 7));
      setSelfTab(workDate === today ? 'today' : 'history');
      setCorrection(null);
      setAdjustmentType('');
      setLinkedDay('');
      setAdjustmentDate('');
      setAdjustmentHour('');
      setReason('');
    }
  }

  function startAdjustment(date, mark, manual = false, original = null) {
    setCorrection(original ? { id: original.id, date: calendar.format(original.occurredAt.toDate()), type: original.punchType } : null);
    setSelfTab('adjustment');
    setLinkedDay(manual ? '' : original ? calendar.format(original.occurredAt.toDate()) : date);
    setAdjustmentType(mark?.type || '');
    setAdjustmentDate(mark ? calendar.format(mark.at) : date);
    setAdjustmentHour(manual ? clock.format(new Date()) : original ? clock.format(original.occurredAt.toDate()) : '');
    setReason('');
    window.requestAnimationFrame(() => {
      adjustmentForm.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      adjustmentForm.current?.querySelector('input[type=time]')?.focus({ preventScroll: true });
    });
  }

  async function submitDecision(event) {
    event.preventDefault();
    if (decision.scope !== scope || decision.reason.trim().length < 4) return;
    const reason = decision.reason.trim();
    let success;
    if (decision.status === 'contingencyReviewed' && decision.row?.verification === 'contingency') {
      const row = decision.row;
      success = await save(() => setDoc(doc(recordsFor(target), 'contingencyReview_' + row.id), {
        kind: 'contingencyReview', originalId: row.id, occurredAt: row.occurredAt,
        status: 'reviewed', reviewedAt: serverTimestamp(), reviewedBy: uid, reviewReason: reason,
      }), 'Contingência conferida. A batida original foi preservada.');
      if (success) setTeamQueue(previous => previous?.rows ? {
        ...previous, rows: previous.rows.filter(item => item.employee.id !== target || item.row.id !== row.id),
      } : previous);
    } else if (decision.row) {
      success = await save(() => updateDoc(doc(recordsFor(target), decision.row.id), {
        status: decision.status, reviewedAt: serverTimestamp(), reviewedBy: uid, reviewReason: reason,
      }), decision.status === 'approved' ? 'Ajuste aprovado.' : 'Ajuste recusado.');
      if (success) setTeamQueue(previous => previous?.rows ? {
        ...previous, rows: previous.rows.filter(item => item.employee.id !== target || item.row.id !== decision.row.id),
      } : previous);
    } else {
      if (!canClose) return;
      const closing = decision.status === 'closed';
      if (closing && !readyToClose) return;
      const reference = doc(db, ...base, 'timePilotUsers', target, 'closures', month);
      success = await save(() => runTransaction(db, async transaction => {
        const latest = (await transaction.get(reference)).data();
        if ((latest?.revision || 0) !== (closure?.revision || 0) || (latest?.status === 'closed') === closing) throw new Error('closureChanged');
        let savedTreatment = latest?.treatment;
        if (closing) {
          const setting = (await transaction.get(doc(db, ...base, 'timePilotUsers', target, 'balanceSettings', 'treatment'))).data();
          const latestTreatment = effectiveTimeBalance(setting, month);
          if (latestTreatment.mode !== effectiveBalance.mode || latestTreatment.month !== effectiveBalance.month) throw new Error('stale');
          savedTreatment = latestTreatment.mode;
        }
        const record = {
          ...(savedTreatment ? { treatment: savedTreatment } : {}),
          status: decision.status, revision: (latest?.revision || 0) + 1, updatedAt: serverTimestamp(), updatedBy: uid,
          reason, totals: closing ? totals : latest.totals, fingerprint: closing ? fingerprint : latest.fingerprint,
        };
        transaction.set(reference, record);
        transaction.set(doc(reference, 'history', String(record.revision)), record);
      }), closing ? 'Mês fechado. O resumo está disponível para exportação.' : 'Mês reaberto para conferência.');
      if (success) setHistory(null);
    }
    if (success) setDecision(null);
  }

  function openDecision(status, row = null) {
    setDecision({ scope, status, row, reason: '' });
  }

  async function loadTeamQueue() {
    const request = ++queueRequest.current;
    setBatchSelection([]);
    setTeamQueue({ scope: queueScope, loading: true });
    const items = [];
    let failures = 0;
    for (let index = 0; index < roster.length && request === queueRequest.current; index += 10) {
      const results = await Promise.allSettled(roster.slice(index, index + 10).map(async item => {
        const [from, to] = monthBounds(month);
        const source = query(recordsFor(item.id), where('occurredAt', '>=', from), where('occurredAt', '<', new Date(to.getTime() + 86400000)));
        const snapshot = await getDocsFromServer(source);
        const events = snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id }));
        const reviewed = new Set(events.filter(row => row.kind === 'contingencyReview' && row.status === 'reviewed').map(row => row.originalId));
        return events.filter(row =>
          (row.kind === 'adjustment' && row.status === 'pending' && calendar.format((row.workStart || row.occurredAt).toDate()).slice(0, 7) === month)
          || (row.kind === 'punch' && row.verification === 'contingency' && !reviewed.has(row.id) && calendar.format(row.occurredAt.toDate()).slice(0, 7) === month),
        ).map(row => ({ employee: item, row }));
      }));
      for (const result of results) {
        if (result.status === 'fulfilled') items.push(...result.value);
        else failures++;
      }
    }
    if (request === queueRequest.current) setTeamQueue({
      scope: queueScope, failures, rows: items.sort((a, b) => a.row.occurredAt.toMillis() - b.row.occurredAt.toMillis()),
    });
  }

  async function submitBatchDecision(event) {
    event.preventDefault();
    const reason=batchReason.trim();
    const selected=batchItems.filter(({row})=>batchStatus==='contingencyReviewed'?row.verification==='contingency':row.kind==='adjustment');
    if(!selected.length||reason.length<4||reason.length>500||!window.confirm(`Confirmar ${selected.length} decisão(ões) com a justificativa informada? As batidas originais serão preservadas.`))return;
    const completed=[];
    const failed=[];
    await save(async()=>{
      for(const {employee:person,row} of selected){
        const key=person.id+'/'+row.id;
        try{
          await runTransaction(db,async tx=>{
            const records=recordsFor(person.id);
            const reference=doc(records,row.id);
            const latest=await tx.get(reference);
            const data=latest.data();
            if(!data||data.replacesId)throw new Error('stale');
            const workMonth=calendar.format((data.workStart||data.occurredAt).toDate()).slice(0,7);
            const civilMonth=calendar.format(data.occurredAt.toDate()).slice(0,7);
            const previousMonth=shiftCalendarDate(calendar.format(data.occurredAt.toDate()),-1).slice(0,7);
            const periods=await Promise.all([...new Set([workMonth,civilMonth,previousMonth])].map(value=>tx.get(doc(db,...base,'timePilotUsers',person.id,'closures',value))));
            if(periods.some(period=>period.data()?.status==='closed'))throw new Error('closed');
            if(batchStatus==='contingencyReviewed'){
              if(data.kind!=='punch'||data.verification!=='contingency')throw new Error('stale');
              const reviewRef=doc(records,'contingencyReview_'+row.id);
              if((await tx.get(reviewRef)).exists())throw new Error('stale');
              tx.set(reviewRef,{kind:'contingencyReview',originalId:row.id,occurredAt:data.occurredAt,status:'reviewed',reviewedAt:serverTimestamp(),reviewedBy:uid,reviewReason:reason});
            }else{
              if(data.kind!=='adjustment'||data.status!=='pending')throw new Error('stale');
              tx.update(reference,{status:batchStatus,reviewedAt:serverTimestamp(),reviewedBy:uid,reviewReason:reason});
            }
          });
          completed.push(key);
        }catch{failed.push(person.name);}
      }
      return `${completed.length} de ${selected.length} decisões registradas.${failed.length?' Confira individualmente: '+failed.join(', '):''}`;
    },'');
    setTeamQueue(previous=>previous?.scope===queueScope&&previous.rows?{...previous,rows:previous.rows.filter(item=>!completed.includes(item.employee.id+'/'+item.row.id))}:previous);
    setBatchSelection(previous=>previous.filter(key=>!completed.includes(key)));
  }

  async function loadClosureHistory() {
    setHistory({ scope, loading: true });
    try {
      const reference = collection(db, ...base, 'timePilotUsers', target, 'closures', month, 'history');
      const snapshot = await getDocsFromServer(query(reference, orderBy('revision', 'desc')));
      setHistory({ scope, rows: snapshot.docs.map(item => item.data()) });
    } catch {
      setHistory({ scope, error: true });
    }
  }

  function printMonth() {
    if (!complete || !days.length || (closed && !fingerprint)) return;
    const status = closed ? changedAfterClose ? 'Dados atuais · fechamento requer nova revisão' : `Mês fechado · revisão ${closure.revision}`
      : 'Mês em aberto · dados sujeitos a conferência';
    const shownTotals = closed && !changedAfterClose ? closure.totals : totals;
    if (!openPointOperationalReport({
      companyName, employeeName: person?.name || (isTeam ? 'Colaborador' : 'Meu ponto'),
      month, status, days, totals: shownTotals, analysis: review,
    })) setMessage('O navegador não abriu o relatório. Permita a abertura da janela para salvar o PDF.');
  }

  function exportMonth() {
    const marks = days.flatMap(date => date.records.filter(row => row.kind === 'punch' || row.status === 'approved')
      .map(row => [date.date, datetime.format(row.occurredAt.toDate()), punchTypes[row.punchType || row.inferredType] || 'A classificar',
        row.kind === 'punch' ? (row.superseded ? 'Batida original (ajustada)' : 'Batida original') : row.replacesId ? (row.superseded ? 'Alteração anterior' : 'Alteração aprovada') : 'Ajuste aprovado', (pointVerificationLabel(row) || '—') + (row.verification === 'contingency' ? (row.contingencyReview ? ' · Conferida pelo RH' : ' · Pendente de conferência') : ''), row.id]));
    const csv = [['Jornada', 'Data e hora (Brasília)', 'Tipo', 'Origem', 'Verificação', 'Identificador'], ...marks];
    download(`comunica-espelho-piloto-${month}.csv`, ['\uFEFF', brandedCsvRows(csv).map(row => row.map(csvCell).join(';')).join('\r\n')], 'text/csv;charset=utf-8');
  }

  function exportPayroll() {
    if (!closed || changedAfterClose || !fingerprint || !closureRead?.ready) return;
    const csv = [
      ['Competência', 'ID do colaborador', 'Colaborador', 'Revisão', 'Minutos previstos', 'Minutos trabalhados', 'Minutos justificados', 'Saldo em minutos'],
      [month, target, person?.name, closure.revision, closure.totals.planned, closure.totals.worked, closure.totals.justified, closure.totals.balance],
    ];
    if (treatment.mode === 'bank' || treatment.mode === 'overtime') {
      csv[0].push('Tratamento do saldo', 'Minutos de banco', 'Minutos extras para conferência', 'Déficit em minutos');
      csv[1].push(timeBalanceModes[treatment.mode], treatment.bank, treatment.overtime, treatment.deficit);
    }
    csv[0].push('Dias com falta registrada', 'Feriados com jornada prevista');
    csv[1].push(reviewDates.absences.join(', '), reviewDates.holidays.join(', '));
    download(`comunica-resumo-ponto-${month}.csv`, ['\uFEFF', brandedCsvRows(csv).map(row => row.map(csvCell).join(';')).join('\r\n')], 'text/csv;charset=utf-8');
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 text-slate-900">
      <header className="rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:px-5">
        <h1 className="text-xl font-extrabold tracking-tight">Ponto e jornada</h1>
        <p className="mt-1 max-w-xl text-xs text-slate-600">Modo piloto · Continue usando o controle oficial da empresa.</p>
      </header>
      {!isTeam && punchConfirmation && <TimePunchConfirmation
        key={punchConfirmation.recordId} confirmation={punchConfirmation}
        recordedAt={punchConfirmationTime(punchConfirmation, rows, confirmedMonth)}
        onDismiss={dismissPunchConfirmation} />}
      {message && <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950" role="status">{message}</p>}
      {settings?.error && <p role="alert">Não foi possível consultar a configuração do piloto.</p>}
      {enabled && canReview && (
          <div className={'grid gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm '+(canReviewCompany?'grid-cols-3':'grid-cols-2')} role="group" aria-label="Visão do ponto">
            <button type="button" className={isTeam ? button : primary} aria-pressed={!isTeam} onClick={() => selectView('self')}>Meu ponto</button>
            <button type="button" className={(isTeam && !configuring ? primary : button)+' !px-1 text-sm'} aria-pressed={isTeam && !configuring} onClick={() => selectView('team')}>Painel da equipe</button>
            {canReviewCompany && <button type="button" className={(configuring ? primary : button)+' !px-1 text-sm'} aria-pressed={configuring} onClick={()=>selectView('settings')}>Parâmetros</button>}
          </div>
        )}
      {admin && (!canReviewCompany || !enabled) && <details className={panel}><summary className="cursor-pointer font-bold">Parâmetros do ponto</summary>
        {policy ? <TimeRecordParameters key={JSON.stringify([policy.adjustmentDays, policy.reasonLength, policy.deviceVerification, policy.reminderFollowUp, policy.attendanceTolerance])} policy={policy} busy={saving} onSave={savePolicy} /> : <p>Parâmetros indisponíveis.</p>}
      </details>}
      {configuring && <section className={panel}>
        <h2 className="mb-3 font-bold">Parâmetros do ponto</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[['journey','Jornada'],['bank','Banco de horas'],['areas','Locais de batida'],...(admin?[['rules','Regras gerais']]:[])].map(([key,label])=>
            <button type="button" key={key} aria-pressed={settingTab===key} className={button+' aria-pressed:bg-blue-50 aria-pressed:border-blue-600 aria-pressed:text-blue-900'} onClick={()=>setSettingTab(key)}>{label}</button>)}
        </div>
      </section>}
      {enabled && <>
        {(!configuring || ['journey','bank'].includes(settingTab)) && (isTeam || selfTab === 'history') && <section aria-label="Filtros da jornada" className={panel}>
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            {isTeam && <>
              <label className="grid min-w-0 gap-1 text-sm font-medium">Loja ou setor
                <select className={field} value={department} onChange={event => { setDepartment(event.target.value); setEmployee(''); setDecision(null); }}>
                  <option value="">Todos</option>
                  {managedDepartments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">Colaborador
                <PurchaseSelect searchPlaceholder="Buscar por nome" label="Colaborador" value={employee} onChange={next => { setEmployee(next); setDecision(null); }} placeholder="Selecione uma pessoa" options={roster.map(person => [person.id, person.name])} />
              </label>
            </>}
            {(!configuring || settingTab==='bank') && <label className="grid min-w-0 gap-1 text-sm font-medium">Mês de referência
              <input className={field} type="month" value={month} max={configuring && settingTab==='bank' ? undefined : currentMonth} onChange={event => { setMonth(event.target.value || currentMonth); setDecision(null); }} />
            </label>}
          </div>
          {isTeam && !target && !(configuring && settingTab==='bank') && <p className="mt-2 text-sm text-slate-600">Selecione um colaborador para continuar.</p>}
        </section>}
        {isTeam && !configuring && <PointTeamOverview db={db} appId={appId} company={company}
          roster={activeEmployeeIds ? roster.filter(item=>activeEmployeeIds.has(item.id)) : roster}
          absences={absences} absencesReady={absencesReady} holidays={holidays} holidaysReady={holidaysReady}
          tolerance={policy?.attendanceTolerance || 0} onEmployee={id=>{setEmployee(id);setMonth(currentMonth);setFilter('all');}}
          onAttendance={onReviewAttendance} />}
        {isTeam && !configuring && onCalendar && <button className={button} onClick={()=>onCalendar(today)}>Ocorrências e ajustes em massa nas Escalas</button>}
        {isTeam && !configuring && canClose && <PointTeamClosing key={queueScope} db={db} appId={appId} company={company} uid={uid} roster={roster} month={month}
          absences={absences} holidays={holidays} ready={absencesReady&&holidaysReady} onEmployee={id=>{setEmployee(id);setFilter('all');}} />}
        {configuring && settingTab==='journey' && manageBankGroups && <button className={button} onClick={manageBankGroups}>Configurar jornadas e turmas nas Escalas</button>}
        {configuring && settingTab==='bank' && canReviewCompany && (month < currentMonth
          ? <p className={panel}>Para criar uma regra, selecione o mês atual ou futuro. O histórico permanece disponível abaixo.</p>
          : <BankRules key={JSON.stringify([target,month,bankSchedule?.version,Boolean(activeBalanceRead?.ready),configurableEmployees.map(item=>item.id)])}
            rules={bankSchedule} people={configurableEmployees} target={target} uid={uid} month={month}
            config={balanceConfig} busy={saving || Boolean(target && !activeBalanceRead?.ready)} save={saveBankRule} manage={manageBankGroups} />)}
        {configuring && settingTab==='areas' && <>{isTeam && <TimePunchAreas
          db={db} appId={appId} company={company} uid={uid} departments={managedDepartments}
          allDepartments={canReviewCompany} employees={configurableEmployees} busy={saving} save={save} />}</>}
        {configuring && settingTab==='rules' && admin && (policy ? <TimeRecordParameters key={JSON.stringify([policy.adjustmentDays, policy.reasonLength, policy.deviceVerification, policy.reminderFollowUp, policy.attendanceTolerance])} policy={policy} busy={saving} onSave={savePolicy} /> : <p>Parâmetros indisponíveis.</p>)}
        {configuring && ['journey','bank'].includes(settingTab) && target && person && roster.some(row=>row.id===target) && (
          settingTab==='journey' ? (
            canPlanJourney?.(target) ? <PointJourney key={target} person={person} today={today} schedules={schedules || []} closures={closures || []}
              holidays={holidays} busy={journeyBusy} publish={publishJourney} ready={journeyReady && scheduleReady && closureRead?.target===target && closureRead.ready} />
              : <p className={panel}>O cadastro requer colaborador ativo e permissão para publicar a escala deste setor.</p>
          ) : <section className={panel}>
            <h2 className="text-lg font-bold">Banco de horas e horas extras · {person.name}</h2>
            {activeBalanceRead?.error || closureRead?.error ? <p role="alert">Não foi possível consultar os saldos.</p>
              : !activeBalanceRead?.ready || closureRead?.target!==target || !closureRead.ready ? <p role="status">Consultando saldos…</p>
              : <>
                <div className="my-3 grid gap-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
                  <p>Regra vigente<strong className="block">{timeBalanceModes[treatment.mode] || 'Sem classificação'}</strong></p>
                  <p>Saldo do mês<strong className="block">{closed ? hours(closure.totals.balance) : complete ? hours(totals.balance) : 'Em apuração'}</strong></p>
                  <p>Saldo bruto · meses fechados<strong className="block">{hours(accumulated)}</strong></p>
                </div>
                <BankSummary closures={closures} config={balanceConfig} month={month} />
            {closed && <p>Mês fechado. Selecione uma competência aberta para mudar a regra.</p>}
                {isTeam && canReviewCompany && activeBalanceRead?.ready && closureRead?.target === target && closureRead.ready && !closed
                && <TimeBalanceParameters key={JSON.stringify([target, month, balanceConfig?.revision])} month={month} treatment={effectiveBalance} busy={saving} onSave={saveBalanceTreatment} />}
                <h3 className="mt-4 font-bold">Extrato dos meses fechados</h3>
                {!closures.some(item=>item.status==='closed' && item.id<=month) && <p className="text-sm">Nenhum fechamento até este mês.</p>}
                {closures.filter(item=>item.status==='closed' && item.id<=month).sort((a,b)=>b.id.localeCompare(a.id)).map(item=>
                  <div className="flex flex-wrap justify-between gap-2 border-b py-3 text-sm" key={item.id}>
                    <span>{item.id.split('-').reverse().join('/')} · {timeBalanceModes[item.treatment] || 'Sem classificação'}</span>
                    <strong>Saldo {hours(item.totals.balance)}</strong>
                  </div>)}
                <button type="button" className={button+' mt-3'} onClick={()=>selectView('team')}>Conferir espelho e fechamento</button>
              </>}
          </section>
        )}
        {!configuring && <>
        {isTeam && !canReviewCompany && <>{isTeam && <TimePunchAreas
          db={db} appId={appId} company={company} uid={uid} departments={managedDepartments}
          allDepartments={canReviewCompany} employees={configurableEmployees} busy={saving} save={save} />}</>}
        {!isTeam&&offlineDraft&&<div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><span className="flex-1">Rascunho local: {datetime.format(new Date(offlineDraft))}. Não é uma batida confirmada.</span><button type="button" className={button} onClick={()=>openOfflineDraft(offlineDraft)}>Abrir pedido</button><button type="button" className={button} onClick={()=>{if(window.confirm('Descartar o horário anotado neste dispositivo?'))clearOfflineDraft();}}>Descartar</button></div>}
        {!isTeam && <nav aria-label="Meu ponto" className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5">{[['today', 'Hoje'], ['history', 'Espelho'], ['adjustment', 'Manual']].map(([id, label]) => <button key={id} type="button" aria-pressed={selfTab === id} onClick={() => { setSelfTab(id); if (id === 'today') setMonth(currentMonth); }} className={`min-h-11 rounded-xl px-2 text-sm font-bold ${selfTab === id ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{label}</button>)}</nav>}
        {person && (isTeam || selfTab === 'today') && <details className="rounded-2xl border border-slate-200 bg-white p-4" open={isTeam || undefined}><summary className="cursor-pointer text-sm font-bold">{isTeam ? 'Jornada e escala' : 'Minha jornada e escala'} · {person.name}</summary><section className="mt-3 space-y-1">
          <h2 className="font-bold">{person.name}</h2>
          <p>{[person.role, ...departments.filter(d => getDepartments(person).includes(d.id)).map(d => d.name)].filter(Boolean).join(' · ')}</p>
          <h3 className="mt-3 font-semibold">Jornada de hoje · {day.format(now)}</h3>
          {daily.schedules.map(row => <p key={row.id}>{[row.status, [row.shiftStart, row.shiftEnd].filter(Boolean).join(' às '), row.breakStart && row.breakEnd && ('Intervalo ' + row.breakStart + ' às ' + row.breakEnd)].filter(Boolean).join(' · ')}</p>)}
          {operationalStatus && <p>Status diário registrado: <strong>{operationalStatus}</strong> <small>(não é batida de ponto)</small></p>}
          {daily.absences.map(row => <p key={row.id}>{attendanceLabel(row, medicalKinds)}</p>)}
          {holidays.includes(today) && <p className="font-semibold">Feriado no calendário</p>}
          {!daily.schedules.length && !daily.absences.length && <p>{scheduleReady ? 'Sem jornada publicada disponível para hoje.' : 'Sincronizando a jornada de hoje…'}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {onCalendar && <button className={button} onClick={() => onCalendar(today)}>Escala de hoje</button>}
            {onReviewAttendance && <button type="button" className={button} onClick={() => onReviewAttendance(today, target)}>Presença e faltas de hoje</button>}
            {onEmployee && <button className={button} onClick={() => onEmployee(person)}>Ficha do colaborador</button>}
          </div>
        </section></details>}
        {!isTeam && (
          <div className="grid gap-4">
            {selfTab === 'today' && <div className="overflow-hidden rounded-3xl border border-blue-200 bg-white p-5 text-center shadow-sm sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-white"><Clock size={27} aria-hidden="true" /></div><h2 className="mt-3 text-sm font-bold uppercase tracking-wider text-slate-600">Registrar batida</h2>
              <PointClock />
              <p className="mt-1 text-sm text-slate-600">{day.format(now)} · Horário de Brasília</p>
              
              {policy && (policy.deviceVerification !== false
                ? <TimeDeviceButton functionsClient={functionsClient} company={company} busy={saving} save={save} onPunch={showPunch}><PointClock /></TimeDeviceButton>
                : <>
                  <button className={`${primary} mx-auto mt-6 block min-h-16 w-full max-w-sm rounded-2xl text-lg shadow-md`} data-guide-punch disabled={saving} onClick={() => punchDialog.current?.showModal()} type="button">{saving ? 'Processando…' : 'Bater ponto'}</button>
                  <dialog ref={punchDialog} aria-labelledby="punch-confirm-title" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-white"><Clock size={28} aria-hidden="true" /></div><h2 id="punch-confirm-title" className="text-xl font-extrabold">Confirmar batida?</h2><PointClock /><p className="my-3 text-sm text-slate-600">O Comunica verificará se você está no local autorizado e registrará o horário do servidor.</p><div className="grid gap-2"><button type="button" className={`${primary} min-h-12`} disabled={saving} onClick={registerPunch}>Confirmar registro</button><button type="button" className={button} onClick={() => punchDialog.current?.close()}>Cancelar</button></div></dialog>
                </>)}
              <p className="mt-2 text-xs text-slate-600">A batida verificada usa a área autorizada. Se não puder verificar o aparelho ou a localização, registre o horário por contingência.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" className={button} disabled={saving || !policy} onClick={() => { setContingencyReason(''); contingencyDialog.current?.showModal(); }}>Registrar por contingência</button>
                <dialog ref={contingencyDialog} aria-labelledby="punch-contingency-title" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-left text-slate-900 shadow-2xl backdrop:bg-slate-950/60">
                  <h2 id="punch-contingency-title" className="text-xl font-bold">Registrar sem verificação</h2>
                  <PointClock />
                  <p className="my-3 text-sm">A batida original será registrada no horário do servidor, sem aprovação prévia. O RH verá a sinalização de contingência. Nenhuma foto ou coordenada será coletada nesta opção.</p>
                  <form className="grid gap-3" onSubmit={event => { event.preventDefault(); registerContingency(); }}>
                    <label className="grid gap-1 text-sm font-medium">Motivo
                      <select required className={field} value={contingencyReason} onChange={event => setContingencyReason(event.target.value)}>
                        <option value="">Selecione</option><option value="device">Biometria ou aparelho indisponível</option><option value="location">Localização indisponível ou fora da área</option><option value="other">Outra dificuldade de verificação</option>
                      </select>
                    </label>
                    <button type="submit" className={primary} disabled={saving || !contingencyReason}>Confirmar registro de contingência</button>
                    <button type="button" className={button} onClick={() => contingencyDialog.current?.close()}>Cancelar</button>
                  </form>
                </dialog>
                <button type="button" className={button} disabled={saving} onClick={() => startAdjustment(calendar.format(new Date()), null, true)}>Solicitar batida manual</button>
                <button type="button" className={button} onClick={() => setSelfTab('history')}>Ver espelho do mês</button>
                <button type="button" className={button} onClick={testPointAlert}>Testar alerta neste aparelho</button>
              </div>
              <div className="mx-auto mt-6 w-full max-w-lg border-t border-slate-200 pt-4 text-left">
                <h3 className="font-bold">Registros de hoje</h3>
                {month !== currentMonth ? <button type="button" className={`${button} mt-2 w-full`} onClick={() => setMonth(currentMonth)}>Ver mês atual</button> : !confirmedMonth ? <p className="mt-2 text-sm text-slate-600">Aguardando confirmação dos registros.</p> : <ol className="mt-3 space-y-2 border-l-2 border-blue-200 pl-4">
                  {todayPunches.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                    <div className="min-w-0"><strong className="mr-2 tabular-nums">{clock.format(row.occurredAt.toDate())}</strong>{punchTypes[row.punchType] || 'Batida registrada'}{pointVerificationLabel(row) && <small className="block">{pointVerificationLabel(row)}</small>}
                      {row.verification === 'contingency' && <small className="block font-semibold">Original registrado · {contingencyReviewOf(row.id) ? 'Conferida pelo RH' : 'Pendente de conferência pelo RH'}</small>}
                      {row.kind === 'adjustment' && <small className="block font-semibold">{row.replacesId ? 'Alteração solicitada' : 'Batida manual'} · {row.status === 'pending' ? 'Pendente de autorização' : states[row.status]}</small>}
                      {row.kind === 'punch' && correctionApproved(row.id) && <small className="block">Original preservado · horário ajustado no espelho</small>}
                    </div>
                    {row.kind === 'punch' && <div className="flex flex-wrap gap-2">
                      <button type="button" className={button} onClick={() => receipt(row)}>Comprovante de teste</button>
                      {row.punchType && !correctionPending(row.id) && <button className={button} type="button" disabled={saving} onClick={() => requestCorrection(row)}>Solicitar alteração</button>}
                      {correctionPending(row.id) && <small className="self-center font-semibold">Alteração pendente</small>}
                    </div>}
                  </li>)}
                  {!todayPunches.length && <li className="text-sm text-slate-600">Nenhuma batida de hoje.</li>}
                </ol>}
              </div>
            </div>}
            {selfTab === 'adjustment' && <form ref={adjustmentForm} className={`${panel} grid scroll-mt-4 content-start gap-3`} onSubmit={requestAdjustment}>
              <h2 className="font-bold">{correction ? 'Solicitar alteração da batida' : 'Solicitar batida manual'}</h2>
              <p className="text-sm text-slate-600">{correction ? 'Corrija o horário mantendo a data e o tipo originais. A marcação original será preservada e o ajuste só será considerado após aprovação.' : 'Informe a data, o horário e a justificativa. A batida entra na jornada após aprovação.'}</p>
              {linkedDay && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Jornada de {day.format(new Date(linkedDay + 'T12:00:00-03:00'))}</span>
                <button type="button" className={button} onClick={() => { setCorrection(null); setLinkedDay(''); setAdjustmentDate(''); setAdjustmentHour(''); setAdjustmentType(''); }}>{correction ? 'Cancelar alteração' : 'Desvincular dia'}</button>
              </div>}
              <label className="grid gap-1 text-sm font-medium">Tipo da batida
                <select className={field} required disabled={Boolean(correction)} value={adjustmentType} onChange={event => setAdjustmentType(event.target.value)}>
                  <option value="">Selecione</option>
                  {Object.entries(punchTypes).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                </select>
              </label>
              {linkedDay && <p className="text-sm text-slate-600">Informe a hora em que você realmente iniciou, saiu ou voltou.</p>}
              <div className="grid grid-cols-2 gap-2">
                <label className="grid min-w-0 gap-1 text-sm font-medium">Data da batida
                  <input className={field} data-guide-manual required disabled={Boolean(correction)} type="date" value={adjustmentDate} min={linkedDay || undefined}
                    max={linkedDay ? [today, shiftCalendarDate(linkedDay, 1)].sort()[0] : today}
                    onChange={event => setAdjustmentDate(event.target.value)} />
                </label>
                <label className="grid min-w-0 gap-1 text-sm font-medium">Hora de Brasília
                  <input className={field} required type="time" value={adjustmentHour} onChange={event => setAdjustmentHour(event.target.value)} />
                </label>
              </div>
              <p className="text-sm">{policy ? `Prazo: ${policy.adjustmentDays ? policy.adjustmentDays + ' dias' : 'sem limite'}. Justificativa de ${policy.reasonLength} a 500 caracteres.` : 'Aguardando parâmetros.'}</p>
              <label className="grid gap-1 text-sm font-medium">Justificativa
                <textarea className={field} required minLength={policy?.reasonLength || 4} maxLength="500" rows="2" value={reason} onChange={event => setReason(event.target.value)} />
              </label>
              {!online&&<p role="status" className="text-sm text-amber-800">Offline: aguarde a conexão. O horário anotado não é um registro de ponto confirmado; justificativas ainda não enviadas não são salvas.</p>}
              <button className={`${button} justify-self-start`} disabled={saving || !policy || !online} type="submit">Enviar para aprovação</button>
            </form>}
          </div>
        )}
        {(isTeam || selfTab === 'history') && <div className={panel}>
          <div className="mb-4 flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-bold"><CalendarDays size={19} aria-hidden="true" /> Conferência mensal</h2>
              <p className="mt-1 text-sm text-slate-600">Compare a escala publicada com as batidas e os pedidos de ajuste.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={`${button} inline-flex items-center gap-2`} disabled={!complete || !days.some(date => date.confirmed)} onClick={exportMonth} type="button">
                <Download size={16} aria-hidden="true" /> CSV de marcações
              </button>
              <button className={button} disabled={!complete || !days.length || (closed && !fingerprint)} onClick={printMonth} type="button">Espelho em PDF</button>
            </div>
          </div>
          
          {isTeam && <details className="mb-4 rounded-xl border border-slate-200 p-3">
            <summary className="cursor-pointer font-semibold">Fila de batidas manuais{queue?.rows ? ` (${queue.rows.length})` : ''}</summary>
            <button className={`${button} mt-3`} type="button" onClick={loadTeamQueue} disabled={queue?.loading || !roster.length}>
              {queue?.loading ? 'Consultando colaboradores…' : queue ? 'Atualizar fila' : 'Consultar pendências do mês'}
            </button>
            {queue?.failures > 0 && <p className="mt-2 text-sm text-amber-800" role="status">Falha ao consultar {queue.failures} colaborador(es). Atualize para tentar novamente.</p>}
            {!!queue?.rows?.length && <form className="my-3 grid gap-2 rounded-xl border p-3" onSubmit={submitBatchDecision}>
              <h3 className="font-semibold">Tratamento em massa</h3>
              <p className="text-xs text-slate-600">Selecione solicitações do mesmo tipo. Alterações de uma batida original exigem revisão individual.</p>
              <select aria-label="Decisão em massa" className={field} value={batchStatus} onChange={event=>{setBatchStatus(event.target.value);setBatchSelection([]);}}><option value="approved">Aprovar batidas manuais</option><option value="rejected">Recusar batidas manuais</option><option value="contingencyReviewed">Conferir contingências</option></select>
              <button type="button" className={button} onClick={()=>setBatchSelection(queue.rows.filter(({row})=>!row.replacesId&&(batchStatus==='contingencyReviewed'?row.verification==='contingency':row.kind==='adjustment')).map(item=>item.employee.id+'/'+item.row.id))}>Selecionar todos do tipo</button>
              <textarea className={field} aria-label="Justificativa comum" placeholder="Justificativa comum da decisão" required minLength={4} maxLength={500} value={batchReason} onChange={event=>setBatchReason(event.target.value)} />
              <button className={primary} disabled={saving||!batchItems.length||batchReason.trim().length<4}>Confirmar {batchItems.length} selecionado(s)</button>
            </form>}
            {queue?.rows && (queue.rows.length ? <ul className="mt-2 divide-y divide-slate-200">{queue.rows.map(({ employee: applicant, row }) => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={applicant.id + '/' + row.id}>
                {!row.replacesId&&(batchStatus==='contingencyReviewed'?row.verification==='contingency':row.kind==='adjustment')&&<input type="checkbox" aria-label={'Selecionar solicitação de '+applicant.name} checked={batchSelection.includes(applicant.id+'/'+row.id)} onChange={event=>{const key=applicant.id+'/'+row.id;setBatchSelection(previous=>event.target.checked?[...previous,key]:previous.filter(item=>item!==key));}} />}
                <span className="text-sm"><strong>{applicant.name}</strong> · {row.verification === 'contingency' ? 'Contingência · ' : ''}{punchTypes[row.punchType] || 'Ajuste de batida'} · {datetime.format(row.occurredAt.toDate())}</span>
                <button className={button} type="button" onClick={() => { setEmployee(applicant.id); setFilter('pending'); setDecision(null); }}>Ver pendências</button>
              </li>
            ))}</ul> : !queue.failures && <p className="mt-2 text-sm text-slate-600">Nenhuma pendência neste mês e setor.</p>)}
          </details>}
          {!target ? <p className="text-sm text-slate-600">Escolha o colaborador para carregar o espelho.</p>
            : read?.scope === scope && read.error ? <p role="alert">Falha ao carregar o espelho mensal.</p>
            : !rows ? <p className="text-sm text-slate-600">Carregando registros…</p>
            : <>
              {scheduleRead?.target === target && scheduleRead.error ? <p role="alert">Não foi possível carregar a escala deste colaborador.</p>
                : !complete && <p role="status" className="mb-3 text-sm text-slate-600">Aguardando a sincronização da escala, das ausências e das batidas.</p>}
              {closureRead?.target === target && closureRead.error && <p role="alert">O fechamento e o saldo acumulado estão indisponíveis.</p>}
              {activeBalanceRead?.error && <p role="alert">Não foi possível consultar o tratamento do saldo de horas.</p>}
              {complete && <div className="mb-4 rounded-xl bg-slate-50 p-4">
{isTeam && <AttendanceCheck labels={pointIssues} days={days} extra={!closed && activeBalanceRead?.ready ? treatment.overtime : null} format={hours} />}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">Fechamento e saldo de horas</h3>
                  <span className="rounded-lg bg-white px-3 py-1 text-sm font-semibold">{closed ? `Mês fechado · revisão ${closure.revision}` : closure ? 'Mês reaberto' : 'Mês em aberto'}</span>
                </div>
                <dl className="my-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Object.entries(summaryLabels).map(([key, label]) => <div key={key}>
                    <dt className="text-sm text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{hours((closed ? closure.totals : totals)[key])}</dd>
                  </div>)}
                </dl>
                {(closed || activeBalanceRead?.ready) && <div className="space-y-1 text-sm">
                  <p>Tratamento: <strong>{timeBalanceModes[treatment.mode] || 'Sem classificação'}</strong></p>
                  {treatment.bank !== null && <p>Banco de horas nesta competência: <strong>{hours(treatment.bank)}</strong></p>}
                  {treatment.overtime !== null && <p>Horas extras para conferência: <strong>{hours(treatment.overtime)}</strong>{treatment.deficit > 0 && <> · Déficit: <strong>{hours(treatment.deficit)}</strong></>}</p>}
                  {accumulated !== null && (treatment.mode === 'bank' || accumulated !== 0) && <>
                    <p>Banco acumulado dos meses fechados e classificados: <strong>{hours(accumulated)}</strong></p>
                    <BankSummary closures={closures} config={balanceConfig} month={month} />
                    <details className="rounded-lg border border-slate-200 px-3 py-2">
                      <summary className="cursor-pointer font-semibold">Extrato do banco por competência</summary>
                      <p className="mt-2 text-xs text-slate-600">Histórico das competências classificadas e fechadas até este mês. Não aplica vencimento ou baixa automática.</p>
                      <ul className="mt-2 divide-y divide-slate-200">
                        {closures.filter(item => item.status === 'closed' && item.treatment === 'bank' && item.id <= month)
                          .sort((a, b) => b.id.localeCompare(a.id)).map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                            <span>{item.id.split('-').reverse().join('/')} · revisão {item.revision}</span><strong>{hours(item.totals.balance, true)}</strong>
                          </li>)}
                      </ul>
                      {!closures.some(item => item.status === 'closed' && item.treatment === 'bank' && item.id <= month) && <p className="mt-2">Ainda não há competência fechada para o banco.</p>}
                    </details>
                  </>}
                </div>}
                <p className="mt-1 text-sm text-slate-600">Classificação operacional do saldo mensal: horas trabalhadas e justificadas menos a escala publicada. Não calcula adicionais, pagamento ou descontos.</p>
                {changedAfterClose && <p className="mt-2 text-sm font-semibold text-amber-800">Há dados novos depois do fechamento. O RH precisa reabrir e conferir o mês antes de exportar.</p>}
                {isTeam && canClose && complete && days.length > 0 && <details className="mt-2 rounded-xl border border-slate-200 p-3 text-sm">
                  <summary className="cursor-pointer font-bold">Conferência para folha · {reviewDates.absences.length} dia(s) com falta · {reviewDates.holidays.length} feriado(s) com escala</summary>
                  <p>Faltas registradas: {reviewDates.absences.join(', ') || 'Nenhuma'}</p>
                  <p>Feriados com jornada prevista: {reviewDates.holidays.join(', ') || 'Nenhum'}</p>
                  <p>Confira as batidas antes de lançar valores. A escala não confirma trabalho realizado.</p>
                </details>}
                {isTeam && canClose && !closed && <p className="mt-2 text-sm text-slate-600">{month >= currentMonth ? 'O fechamento fica disponível após o fim do mês.'
                  : pending || blockers ? `${pending} pedido(s) ou contingência(s) pendente(s) e ${blockers} dia(s) com marcações ou faltas a resolver.`
                    : days.some(date => !date.past) ? 'Aguarde o fim da jornada do último dia.' : !days.length ? 'Sem jornadas, batidas ou ausências para fechar.' : 'Revise as divergências antes de fechar.'}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {isTeam && canClose && (closed
                    ? <button className={button} disabled={saving || !closureRead?.ready} onClick={() => openDecision('open')} type="button">Reabrir mês</button>
                    : <button className={primary} disabled={saving || !readyToClose} onClick={() => openDecision('closed')} type="button">Fechar mês</button>)}
                  {isTeam && canClose && closed && <button className={button} disabled={changedAfterClose || !fingerprint || !closureRead?.ready} onClick={exportPayroll} type="button">Exportar resumo para folha</button>}
                  {closure && <button className={button} onClick={loadClosureHistory} type="button">Histórico do fechamento</button>}
                </div>
                {history?.scope === scope && (history.error ? <p role="alert">Falha ao carregar o histórico.</p> : history.loading ? <p role="status">Carregando histórico…</p> :
                  <ul className="mt-2 space-y-1 text-sm">{history.rows.map(item => <li className="break-words" key={item.revision}>
                    {item.status === 'closed' ? 'Fechado' : 'Reaberto'} · {datetime.format(item.updatedAt.toDate())} · {employees.find(employee => employee.id === item.updatedBy)?.name || item.updatedBy} · {item.reason}
                  </li>)}</ul>)}
              </div>}
              {complete && <div className="mb-4 rounded-xl border border-slate-200 p-4" aria-label="Diagnóstico da jornada">
                <h3 className="font-bold">Diagnóstico da jornada</h3>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Batidas a resolver', blockers, 'blockers'],
                    ['Pendências de autorização ou conferência', pending, 'pending'],
                    ['Dias para revisar', review.attention, 'review'],
                    ['Tempo observado 22h–5h', hours(review.night), 'night'],
                  ].map(([label, value, id]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(filter === id ? 'all' : id)}
                    className={`${button} text-left ${filter === id ? 'border-blue-700 bg-blue-50 text-blue-900' : ''}`}>
                    <span className="block text-xs">{label}</span><strong className="block text-base tabular-nums">{value}</strong>
                  </button>)}
                </div>
                <p className="mt-3 text-sm">Somando apenas os dias apuráveis: <strong>{hours(review.credits)} acima da carga</strong> · <strong>{hours(review.debits)} abaixo da carga</strong>.</p>
                <p className="mt-1 text-xs text-slate-600">Alertas informativos. Revise a escala e a regra coletiva aplicável antes de lançar horas, adicionais ou descontos. <a className="underline" href="https://legis.senado.gov.br/norma/530547/publicacao/37353698" target="_blank" rel="noreferrer">Consultar CLT</a>.</p>
              </div>}
              {activeDecision && <dialog ref={decisionDialog} onCancel={event => { event.preventDefault(); if (!saving) setDecision(null); }} className="fixed inset-0 z-50 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-300 bg-white p-5 text-slate-900 shadow-2xl" aria-labelledby="point-decision-title">
                <form className="grid gap-3" onSubmit={submitDecision}>
                  <h3 id="point-decision-title" className="font-bold">{{ approved: 'Aprovar ajuste', rejected: 'Recusar ajuste', contingencyReviewed: 'Conferir contingência', closed: 'Fechar mês', open: 'Reabrir mês' }[decision.status]}</h3>
                  <p className="text-sm text-slate-600">{person?.name} · {decision.row ? datetime.format(decision.row.occurredAt.toDate()) : month}</p>
                  {decision.status === 'contingencyReviewed' && <p className="text-sm">Confirme que conferiu a exceção. Não altera a hora original nem certifica a identidade ou localização.</p>}
                  {decision.row?.replacesId && <p className="text-sm font-semibold">Alteração do horário original: {(() => { const original = rows?.find(item => item.id === decision.row.replacesId); return original ? datetime.format(original.occurredAt.toDate()) : decision.row.replacesId; })()} · Original preservado.</p>}
                  <label className="grid gap-1 text-sm font-medium">Motivo da decisão
                    <textarea className={field} required minLength={4} maxLength={500} rows={3} value={decision.reason}
                      onChange={event => setDecision({ ...decision, reason: event.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button className={primary} type="submit" disabled={saving || decision.reason.trim().length < 4 || (decision.status === 'closed' && !readyToClose)}>Confirmar</button>
                    <button className={button} type="button" disabled={saving} onClick={() => setDecision(null)}>Cancelar</button>
                  </div>
                </form>
              </dialog>}
              {complete && <details className="mb-4 rounded-xl border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer font-bold">Histórico de faltas e atrasos por dia da semana</summary>
                <p className="my-2">Dias encerrados do colaborador no mês. Uma falta registrada pode coincidir com um dia sem batida. O percentual considera somente minutos de falta registrada sobre a jornada planejada.</p>
                <div className="overflow-auto"><table className="w-full whitespace-nowrap text-left">
                  <thead><tr>{['Dia','Faltas','Tempo','% previsto','Atrasos','Sem batida'].map(label=><th className="p-2" key={label}>{label}</th>)}</tr></thead>
                  <tbody>{['Dom','Seg','Ter','Qua','Qui','Sex','Sáb','Mês'].map((label,index)=>{
                    const group=days.filter(day=>day.past && (index===7 || new Date(day.date+'T12:00:00').getDay()===index));
                    const missed=group.reduce((sum,day)=>sum+day.missedMinutes,0);
                    const planned=group.reduce((sum,day)=>sum+day.plannedMinutes,0);
                    return <tr className="border-t" key={label}><th className="p-2">{label}</th><td>{group.filter(day=>day.missedMinutes>0).length}</td><td>{hours(missed)}</td><td>{planned?(100*missed/planned).toFixed(1)+'%':'—'}</td><td>{group.filter(day=>day.issues.includes('late')).length}</td><td>{group.filter(day=>day.missing).length}</td></tr>
                  })}</tbody>
                </table></div>
                <button type="button" className={button} onClick={()=>setFilter('registeredMissed')}>Consultar faltas registradas</button>
              </details>}
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm font-medium">Mostrar
                  <select className={field} value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="all">Todos os dias</option><option value="holiday">Feriados</option>
                    <option value="pending">Pendências ({pending})</option>
                    <option value="blockers" disabled={!complete}>Batidas a resolver ({blockers})</option>
                    <option value="review" disabled={!complete}>Dias para revisar ({review.attention})</option>
                    <option value="night" disabled={!complete}>Batidas com trabalho entre 22h e 5h</option>
                    <option value="registeredMissed" disabled={!complete}>Faltas registradas em jornada</option>
                    <option value="differences" disabled={!complete}>Todas as divergências ({days.filter(date => date.issues.length).length})</option>
                    {Object.entries(pointIssues).map(([issue, label]) => <option key={issue} value={issue} disabled={!complete}>{label} ({days.filter(date => date.issues.includes(issue)).length})</option>)}
                  </select>
                </label>
              </div>
              {!visibleDays.length && <p className="text-sm text-slate-600">Nenhum dia neste filtro.</p>}
              {visibleDays.map(date => <section key={date.date} className="mb-3 rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold">{day.format(new Date(date.date + 'T12:00:00-03:00'))}</h3>
                    {date.issues.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">
                      {date.issues.map(issue => <li key={issue} className="rounded-lg bg-amber-50 px-2 py-1 text-sm font-semibold text-amber-900">{pointIssues[issue]}</li>)}
                    </ul>}
                    {!!date.review.flags.length && <ul className="mt-2 flex flex-wrap gap-2">
                      {date.review.flags.map(flag => <li key={flag} className="rounded-lg bg-blue-50 px-2 py-1 text-sm font-semibold text-blue-900">
                        {pointReviewLabels[flag]}{flag === 'night' ? ` · ${hours(date.review.night)}` : flag === 'rest'
                          ? ` · ${hours(date.review.rest)}` : flag === 'meal' ? ` · ${hours(date.review.longestPause)} de ${hours(date.review.minimumPause)}`
                            : flag === 'extra' ? ` · ${hours(date.review.abovePlan)} acima` : ''}
                      </li>)}
                    </ul>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onCalendar && <button type="button" className={button} onClick={() => onCalendar(date.date)}>Ver dia na escala</button>}
                    {isTeam && person && onReviewAttendance && <button type="button" className={button} onClick={()=>onReviewAttendance(date.date,target)}>Presença e faltas do dia</button>}
                  </div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <h4 className="mb-2 text-sm font-bold">Previsto</h4>
                    {date.holiday && <p className="mb-2 text-sm font-semibold">{date.planned.length ? 'Feriado com jornada publicada' : 'Feriado'}</p>}
                    {date.planned.length ? <ul className="space-y-1 text-sm">{date.planned.map(mark => <li key={mark.type}>{punchTypes[mark.type]} · {clock.format(mark.at)}{calendar.format(mark.at) !== date.date ? ' (+1 dia)' : ''}</li>)}</ul>
                      : <p className="text-sm text-slate-600">{date.shifts[0]?.status || (date.holiday ? 'Sem carga prevista' : 'Sem jornada publicada')}</p>}
                    {isTeam && !closed && canEditJourney?.(target) && date.shifts.filter(canEditPublishedSchedule).map(shift =>
                      <button key={shift.id} type="button" className={button} onClick={() => onEditJourney(shift, date.date)}>Ajustar jornada publicada</button>)}
                    {isTeam && !closed && canEditJourney?.(target) && onRegisterAttendance && date.date <= today &&
                      <button type="button" className={button} onClick={() => onRegisterAttendance(date.date, target)}>Registrar ocorrência</button>}
                    {date.attendance.map((item, index) => <p key={item.id || index} className="mt-2 text-sm text-slate-600">{attendanceLabel(item, medicalKinds)}</p>)}
                    {date.past && complete && <p className="mt-2 text-sm text-slate-600">{hours(date.worked)} trabalhadas · {hours(date.justified)} justificadas{date.differenceReady && <> · Saldo do dia <strong>{hours(date.balance, true)}</strong></>}</p>}
                    {!isTeam && date.date <= today && complete && <div className="mt-2 flex flex-wrap gap-2">
                      {date.missingMarks.length ? date.missingMarks.map(mark => <button type="button" className={button} key={mark.type}
                        onClick={() => startAdjustment(date.date, mark)}>Ajustar {punchTypes[mark.type].toLocaleLowerCase('pt-BR')}</button>)
                        : <button type="button" className={button} onClick={() => startAdjustment(date.date)}>Pedir ajuste deste dia</button>}
                    </div>}
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3">
                    <h4 className="mb-2 text-sm font-bold">Registrado</h4>
                    {!date.records.length && <p className="text-sm text-slate-600">Sem registros.</p>}
                    <ul className="divide-y divide-slate-200">{date.records.map(row => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{time.format(row.occurredAt.toDate())}{calendar.format(row.at) !== date.date ? ' (+1 dia)' : ''}</p>
                      {pointVerificationLabel(row) && <small>{pointVerificationLabel(row)}</small>}
                      <p className="break-words text-sm text-slate-600">{row.kind === 'punch' ? ((punchTypes[row.punchType || row.inferredType] || 'Batida original') + (row.superseded ? ' · Original preservado, ajustado' : '')) : `${row.replacesId ? 'Alteração' : 'Ajuste'} · ${punchTypes[row.punchType || row.inferredType] || 'Sem tipo informado'} · ${states[row.status]} · ${row.reason}`}</p>
                      {row.replacesId && <p className="break-words text-sm text-slate-600">Original: {(() => { const original = rows?.find(item => item.id === row.replacesId); return original ? datetime.format(original.occurredAt.toDate()) : row.replacesId; })()}{row.superseded ? ' · Alteração anterior' : ''}</p>}
                      {row.verification === 'contingency' && <p className="break-words text-sm font-semibold">{row.contingencyReview ? 'Conferida pelo RH · ' + row.contingencyReview.reviewReason : 'Pendente de conferência pelo RH'}</p>}
                      {row.reviewReason && <p className="break-words text-sm text-slate-600">Motivo da decisão · {row.reviewReason}</p>}
                    </div>
                    {row.kind === 'punch' && !isTeam && <div className="flex flex-wrap gap-2">
                      <button type="button" className={button} onClick={() => receipt(row)}>Comprovante de teste</button>
                      {row.punchType && !correctionPending(row.id) && !closed && <button type="button" className={button} onClick={() => requestCorrection(row)}>Solicitar alteração</button>}
                    </div>}
                    {isTeam && !closed && row.kind === 'punch' && row.verification === 'contingency' && !row.contingencyReview && target !== uid && <button className={primary} type="button" disabled={saving} onClick={() => openDecision('contingencyReviewed', row)}>Conferir contingência</button>}
                    {isTeam && !closed && row.status === 'pending' && <div className="flex gap-2">
                      <button className={primary} type="button" disabled={saving} onClick={() => openDecision('approved', row)}>Aprovar</button>
                      <button className={button} type="button" disabled={saving} onClick={() => openDecision('rejected', row)}>Recusar</button>
                    </div>}
                  </li>
                    ))}</ul>
                  </div>
                </div>
              </section>)}
            </>}
        </div>}
        </>}
      </>}
    </section>
  );
}
