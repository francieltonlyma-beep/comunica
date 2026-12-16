import {useMemo,useState} from 'react';
import PurchaseAutocomplete from './PurchaseAutocomplete.jsx';
import {eligibleItems,buildLines} from './supplierQuote.js';
import {PAYMENT_METHODS,PAYMENT_BASES} from './purchasePaymentOptions.js';
import {quoteCents} from './purchasePlan.js';
import {catalogProductForRequest} from '../functions/src/purchaseProductCatalog.mjs';
import './supplierQuote.css';
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const initial={method:'boleto',basis:'nota',count:1,days:0,interval:30,date:'',expectedDate:''};
export default function SupplierQuote({records,selected,user,products,suppliers,companyId,callable,online,busy,setBusy,compare}){
  const items=useMemo(()=>eligibleItems(records,selected,user.id),[records,selected,user.id]);
  const options=useMemo(()=>suppliers.map(s=>({id:s.id,label:s.name,detail:[s.taxId,s.products].filter(Boolean).join(' · ')})),[suppliers]);
  const [supplier,pick]=useState(null),[query,search]=useState('');
  const [drafts,setDrafts]=useState({});
  const [error,report]=useState('');
  const draft=drafts[supplier?.id]||{};
  const {rows={},terms=initial,ids=[],link='',saved=false}=draft;
  const chosen=items.filter(p=>ids.includes(p.id));
  const update=patch=>{report('');setDrafts(prev=>({...prev,[supplier.id]:{...prev[supplier.id],...patch}}))};
  const select=ids=>update({ids,link:'',saved:false});
  const field=k=>({value:terms[k],onChange:e=>update({terms:{...terms,[k]:e.target.value}})});
  const cost=p=>quoteCents({unitPrice:rows[p.id]?.price,freight:rows[p.id]?.freight,discount:rows[p.id]?.discount},p.quantity);
  function input(p,key,label){
    return <label>{label}<input type="number" min="0" step="0.01" inputMode="decimal" aria-label={label+' · '+p.item} value={rows[p.id]?.[key]??''}
      onChange={e=>update({rows:{...rows,[p.id]:{...rows[p.id],[key]:e.target.value}}})}/></label>
  }
  async function submit(invite){
    if(!chosen.length||busy||!online)return;
    setBusy(true);report('');
    try{
      const payload=invite?{action:'createInvitation',requestIds:chosen.map(p=>p.id)}:
        {action:'saveSupplierOffers',requestId:chosen[0].id,items:buildLines(chosen,rows,terms)};
      const {data}=await callable({...payload,companyId,supplierId:supplier.id});
      if(invite)update({link:window.location.origin+'/cotacao#'+data.token});
      else update({ids:[],rows:{},saved:true,link:''});
    }catch(e){report(e.message)}finally{setBusy(false)}
  }
  if(!items.length)return null;
  return <fieldset className="sq" disabled={busy}>
    <legend>Nova cotação por fornecedor</legend>
    <label>1 · Fornecedor<PurchaseAutocomplete label="Buscar fornecedor" options={options} value={query} placeholder="Nome, documento ou produto"
      onChange={v=>{search(v);pick(null);report('')}} onSelect={o=>{pick(o);search(o.label);report('');
      if(!drafts[o.id])setDrafts(prev=>({...prev,[o.id]:{ids:items.filter(p=>items.length===1||catalogProductForRequest(products,p)?.suggestedSupplierIds?.includes(o.id)).map(p=>p.id)}}))}}/></label>
    {supplier&&<>
      <div className="sq-line"><strong>2 · Produtos de {supplier.label}</strong>
      <button type="button" onClick={()=>select(chosen.length===items.length?[]:items.map(p=>p.id))}>{chosen.length===items.length?'Desmarcar todos':'Selecionar todos'}</button></div>
      {items.map(p=><div className="sq-item" key={p.id}>
        <label><input type="checkbox" checked={ids.includes(p.id)} onChange={e=>select(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/> {p.item} · {p.quantity} {p.unit}</label>
        {ids.includes(p.id)&&<>{input(p,'price','Preço unitário (R$)')}<strong>{money(cost(p))}</strong>
          <details><summary>Frete e desconto</summary>{input(p,'freight','Frete do item')}{input(p,'discount','Desconto do item')}</details></>}
      </div>)}
      <div className="sq-line"><strong>{chosen.length} selecionado(s) · {money(chosen.reduce((n,p)=>n+cost(p),0))}</strong>
      <button type="button" disabled={!online||!chosen.length} onClick={()=>submit(true)}>Gerar link só para os selecionados</button></div>
      {link&&<label>Link para compartilhar<input readOnly onFocus={e=>e.target.select()} value={link}/></label>}
      {!!chosen.length&&<>
        <strong>3 · Entrega e pagamento para todos os selecionados</strong>
        <div className="pm-fields">
        <label>Entrega prevista<input type="date" {...field('expectedDate')}/></label>
        <label>Pagamento<select {...field('method')}>{Object.entries(PAYMENT_METHODS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Vencimento<select {...field('basis')}>{Object.entries(PAYMENT_BASES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        {terms.basis==='datas'?<label>Primeira data<input type="date" {...field('date')}/></label>:<label>Primeiro prazo (dias)<input type="number" min="0" {...field('days')}/></label>}
        <label>Parcelas<input type="number" min="1" max="36" {...field('count')}/></label>
        {terms.count>1&&<label>Intervalo (dias)<input type="number" min="0" {...field('interval')}/></label>}
        </div>
        <p>Para entrada, quantidade parcial ou alteração de proposta existente, use a edição individual.</p>
        <button className="sq-save" type="button" disabled={!online} onClick={()=>submit(false)}>{busy?'Aguarde…':'Salvar propostas de '+supplier.label}</button>
      </>}
      {saved&&<p role="status">Propostas salvas. <button type="button" onClick={compare}>Ver comparativos</button></p>}
      {error&&<p role="alert" className="pm-error">{error}</p>}
    </>}
  </fieldset>
}
