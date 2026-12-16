import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligibleItems,buildLines} from '../src/supplierQuote.js';
const a={id:'a',item:'Arroz',quantity:2,buyerId:'u',bundleId:'b',status:'requested'};
const b={...a,id:'b',item:'Banana',quantity:1.5};
const terms={expectedDate:'2027-01-20',basis:'nota',count:3,days:15,interval:30,method:'boleto'};
test('somente produtos livres do mesmo pedido e comprador',()=>{
 const rows=[a,b,...[{buyerId:'x'},{approvedAt:1},{procurement:{}},{status:'closed'},{bundleId:'x'}].map(p=>({...a,...p}))];
 assert.deepEqual(eligibleItems(rows,a,'u'),[a,b]);
});
test('preço por produto e condições compartilhadas com centavos exatos',()=>{
 const lines=buildLines([a,b],{a:{price:10,freight:2},b:{price:2.31,discount:1}},terms);
 assert.deepEqual(lines.map(l=>l.offer.totalCents),[2200,247]);
 for(const {offer} of lines){
  assert.deepEqual(offer.paymentPlan.installments.map(p=>p.days),[15,45,75]);
  assert.equal(offer.paymentPlan.installments.reduce((n,p)=>n+Math.round(p.amount*100),0),offer.totalCents);
 }
});
test('não prepara envio parcial se falta o segundo preço',()=>{
 assert.throws(()=>buildLines([a,b],{a:{price:1}},terms),/Banana/);
});
