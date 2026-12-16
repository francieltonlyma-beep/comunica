import {validateOffer,offerTotal} from '../functions/src/procurement.mjs';
import {splitPlan} from './purchasePlan.js';

export function eligibleItems(records,selected,uid){
  return records.filter(p=>uid && p.buyerId===uid && !p.approvedAt && !p.procurement &&
    ['requested','quotation'].includes(p.status) &&
    (selected.bundleId ? p.bundleId===selected.bundleId : p.id===selected.id))
    .sort((a,b)=>a.bundleIndex-b.bundleIndex);
}
export function buildLines(items,rows,terms){
  if(!items.length)throw Error('Selecione os produtos.');
  if(!terms.expectedDate)throw Error('Informe a previsão de entrega.');
  return items.map(p=>{
    try{
      const row=rows[p.id]||{};
      const offer={unitPrice:row.price,availableQuantity:p.quantity,expectedDate:terms.expectedDate,freight:row.freight||0,discount:row.discount||0};
      if(!(Number(row.price)>0))throw Error('Informe o preço unitário.');
      const installments=splitPlan(offerTotal(offer,p.quantity),terms.count,terms.interval,0,{days:terms.days,dueDate:terms.date},terms.basis,'');
      offer.paymentPlan={method:terms.method,basis:terms.basis,installments};
      return {id:p.id,quantity:p.quantity,offer:validateOffer(offer,p.quantity)};
    }catch(e){throw Error(p.item+' · '+e.message,{cause:e})}
  });
}
