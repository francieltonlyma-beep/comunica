import {buildPointDays,summarizePointDays} from './timePilotReview.js';
import {summarizePointReview} from './pointOperationalReview.js';
import {effectiveTimeBalance} from './timeBalanceTreatment.js';
export const pointBlockingIssues=new Set(['missing','entry','exit','break','sequence','absence','leave']);
export function pointClosureSignature(days){
  return JSON.stringify(days.map(date=>[date.date,date.planned,date.worked,date.justified,date.issues,
    date.records.map(row=>[row.id,row.at,row.status||'',row.punchType||'',...(row.contingencyReview?[row.contingencyReview.id]:[])]),
    ...(date.holiday?['Feriado']:[])]));
}
export async function pointFingerprint(days){
  const result=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pointClosureSignature(days)));
  return Array.from(new Uint8Array(result),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export async function teamClosingPreview({employee,month,today,now,rows,schedules,absences,holidays,closure,config}){
  const days=buildPointDays({month,today,now,rows,schedules,absences,holidays,employee,confirmedMonth:true,scheduleReady:true});
  const fingerprint=await pointFingerprint(days);
  const totals=summarizePointDays(days);
  const pending=days.reduce((total,date)=>total+date.pending+date.contingencyPending,0);
  const blockers=days.filter(date=>date.issues.some(issue=>pointBlockingIssues.has(issue))).length;
  const closed=closure?.status==='closed';
  const treatment=closed?closure.treatment||'':effectiveTimeBalance(config,month).mode;
  const status=closed?(closure.fingerprint===fingerprint?'closed':'changed'):month>=today.slice(0,7)?'current':!days.length?'empty':pending||blockers||days.some(date=>!date.past)?'blocked':'ready';
  return {fingerprint,totals,pending,blockers,revision:closure?.revision||0,treatment,settingRevision:config?.revision||0,status,
    missed:days.reduce((sum,date)=>sum+date.missedMinutes,0),late:days.filter(date=>date.issues.includes('late')).length,review:summarizePointReview(days)};
}
