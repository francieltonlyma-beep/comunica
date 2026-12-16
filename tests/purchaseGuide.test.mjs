import test from 'node:test';
import assert from 'node:assert/strict';
import {validateOffer} from '../functions/src/procurement.mjs';
import {splitPlan,quoteCents} from '../src/purchasePlan.js';
import {readItems,area,duplicates} from '../src/purchaseGuide.js';
const offer={unitPrice:32.51,freight:5,discount:2,expectedDate:'2027-01-02'};
test('parcelas aceitas pela validação real da proposta com entrada, frete e desconto',()=>{
 const total=quoteCents(offer,3);
 assert.equal(total,10053);
 const installments=splitPlan(total,3,30,10,{dueDate:'2026-12-31'},'datas','2026-12-16');
 assert.deepEqual(installments.map(p=>p.amount),[10,30.18,30.18,30.17]);
 assert.equal(installments[2].dueDate,'2027-01-30');
 assert.equal(validateOffer({...offer,paymentPlan:{method:'pix',basis:'datas',installments}},3).totalCents,total);
});
test('prazos relativos, limites e soma em centavos',()=>{
 for(let n=1;n<=36;n++){
 const parts=splitPlan(12345,n,30,0,{days:10},'nota','');
 assert.equal(parts.reduce((sum,p)=>sum+Math.round(p.amount*100),0),12345);
 assert.equal(parts.at(-1).days,10+(n-1)*30);
 }
 for(const args of [[2,3,30,0],[100,36,30,0.1],[500,1,30,5],[200,2,30,-1]])assert.throws(()=>splitPlan(...args,{days:0},'pedido',''));
});
test('prévia com catálogo, quantidade fracionada e etapas',()=>{
 const items=readItems([{item:'23',quantity:'1,5'}],[{id:'a',code:'23',name:'Maçã',unit:'kg'}]);
 assert.equal(items[0].item,'Maçã');assert.equal(items[0].quantity,1.5);
 assert.equal(area({status:'quotation'},true),'Aprovações');
 assert.equal(area({status:'finance_dispute'},false),'Financeiro');
 assert.deepEqual(duplicates([{name:'João'},{name:'joao'}]),['joao']);
 assert.throws(()=>readItems(Array(11).fill({}),[]));
});
