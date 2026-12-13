const minutes = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0,2))*60+Number(value.slice(3)) : NaN;
const dateOk = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
export function previewJourney(form, today, schedules, holidays, closures) {
  const {start,end,days,entry,exit,pause,resume} = form;
  if (!dateOk(start)||!dateOk(end)||start<today||end<start||Date.parse(end)-Date.parse(start)>365*86400000)
    return {error:'Informe um período de até 366 dias a partir de hoje.'};
  if (!days.length) return {error:'Selecione os dias de trabalho.'};
  const from=minutes(entry);
  const elapsed=value=>(minutes(value)-from+1440)%1440;
  const span=elapsed(exit);
  if (!span) return {error:'Confira entrada e saída.'};
  const rest=pause||resume ? elapsed(resume)-elapsed(pause) : 0;
  if ((pause||resume) && !(elapsed(pause)>0 && rest>0 && elapsed(resume)<span))
    return {error:'Confira o início e o fim do intervalo dentro da jornada.'};
  const periods=[], skipped=[];
  for(let time=Date.parse(start);time<=Date.parse(end);time+=86400000){
    const dt=new Date(time), date=dt.toISOString().slice(0,10);
    if(!days.includes(dt.getUTCDay())) continue;
    const reason=closures.some(row=>row.id===date.slice(0,7)&&row.status==='closed')?'Mês fechado':
      holidays.includes(date)?'Feriado':
      schedules.some(row=>(row.startDate||row.date)<=date && (row.endDate||row.date||row.startDate)>=date)?'Escala existente':'';
    if(reason) skipped.push({date,reason});
    else periods.push({startDate:date,endDate:date});
  }
  return {periods,skipped,daily:span-rest,weekly:(span-rest)*days.length,overnight:minutes(exit)<from};
}
