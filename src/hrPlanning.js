export const vacation = row => row.kind==='leave' && /^férias(?:\s|$|·)/iu.test(row.title.trim());
export function addDays(date,days){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(days))return '';
  const result=new Date(date+'T12:00:00Z');
  result.setUTCDate(result.getUTCDate()+days);
  return Number.isFinite(+result)?result.toISOString().slice(0,10):'';
}
export function leavePlan(row,rows) {
  const start=row.effective||row.planned;
  const end=row.nextDate;
  const duration=Math.round((Date.parse(end)-Date.parse(start))/86400000);
  const overlaps=duration>0?rows.filter(other=>other.kind==='leave' && (!row.id||row.id!==other.id)
    && other.status!=='Cancelado' && (other.effective||other.planned) && other.nextDate
    && (other.effective||other.planned)<end && other.nextDate>start):[];
  return {duration,overlaps,duplicate:overlaps.some(other=>other.employeeId===row.employeeId)};
}
