import {offerTotal,moneyCents} from '../functions/src/procurement.mjs';
export function quoteCents(offer,quantity){
  try {return offerTotal(offer,quantity)} catch {return 0}
}
export function splitPlan(total,count,interval,entry,first,basis,today){
  const n=Number(count), gap=Number(interval), upfront=moneyCents(entry);
  const balance=total-upfront;
  if(!Number.isInteger(n)||n<1||n+Number(upfront>0)>36||balance<n)
    throw Error('Confira o total, a entrada e a quantidade de parcelas (até 36 pagamentos).');
  if(!Number.isInteger(gap)||gap<0||gap>365) throw Error('Intervalo de 0 a 365 dias.');
  const fixed=basis==='datas';
  const date=new Date(first.dueDate+'T12:00:00Z');
  if(fixed&&(!Number.isFinite(+date)||(upfront&&first.dueDate<today))) throw Error('Informe o primeiro vencimento do saldo após a entrada ou no mesmo dia.');
  const rows=upfront?[{amount:upfront/100,days:0,dueDate:fixed?today:''}]:[];
  for(let i=0;i<n;i++){
    const days=fixed?0:Number(first.days||0)+gap*i;
    if(!Number.isInteger(days)||days<0||days>3650) throw Error('O prazo deve ficar entre 0 e 3650 dias.');
    rows.push({amount:(Math.floor(balance/n)+Number(i<balance%n))/100,days,dueDate:fixed?date.toISOString().slice(0,10):''});
    date.setUTCDate(date.getUTCDate()+gap);
  }
  return rows;
}
