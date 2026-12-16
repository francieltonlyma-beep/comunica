import {findCatalogProduct,catalogProductSelection} from '../functions/src/purchaseProductCatalog.mjs';
export function area(p,approval){
  if(approval) return 'Aprovações';
  if(['requested','quotation','rejected'].includes(p.status)) return 'Cotações';
  if(['approved','ordered'].includes(p.status)) return 'Pedidos';
  if(['received','exception','stored','in_transit'].includes(p.status)) return 'Recebimento';
  if(['delivered','finance_dispute','closed'].includes(p.status)) return 'Financeiro';
  return 'Encerradas';
}
export function readItems(rows,products){
  if(!Array.isArray(rows)||!rows.length||rows.length>10) throw Error('Informe de 1 a 10 produtos.');
  return rows.map(({item,quantity,unit},i)=>{
    const name=String(item||'').trim(), qty=Number(String(quantity).replace(',','.'));
    if(!name||!(qty>0&&qty<=1000000)) throw Error('Confira o produto e a quantidade na linha '+(i+1));
    const product=findCatalogProduct(products,name);
    const data=product?catalogProductSelection(product):{item:name,specification:name,category:'Outros',unit:'un'};
    return {...data,quantity:qty,unit:String(unit||'').trim()||data.unit};
  });
}
export function duplicates(list){
  const seen=new Set(), repeated=new Set();
  for(const p of list){
    const key=p.name?.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
    if(!key) continue;
    if(seen.has(key)) repeated.add(p.name);
    seen.add(key);
  }
  return [...repeated];
}
