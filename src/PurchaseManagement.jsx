import {area} from './purchaseGuide.js';
import {FrequentItems,QuickEntry,PriceHistory,DuplicateCheck} from './PurchaseGuide.jsx';
import './purchaseGuide.css';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useDialogFocus } from './useDialogFocus.js';
import PurchaseOrderExport from './PurchaseOrderExport.jsx';
import { addDoc, collection, doc, onSnapshot, query, runTransaction, setDoc, where, writeBatch } from 'firebase/firestore';
import { ArrowRight, Box, CheckCircle2, ClipboardList, Copy, Download, FileText, MapPin, PackageCheck, Plus, Search, Truck, X } from 'lucide-react';
import { PURCHASE_CATEGORIES, PURCHASE_FILTERS, filterPurchases, pendingPurchaseRole, purchaseOverdue, purchaseHandoff, purchaseSaveError, purchaseDataPatch, purchaseTransitionPatch, purchaseInvoiceMatch, purchaseInsights, purchasePendingDays, PURCHASE_NEXT, PURCHASE_STAGES, purchaseFields, purchaseQuoteNumber, purchaseQuoteTotal, validatePurchase } from './purchaseFlow.js';
import './PurchaseManagement.css';
import PurchaseSelect from './PurchaseSelect.jsx';
import PurchaseAutocomplete from './PurchaseAutocomplete.jsx';
import PurchasePeoplePicker from './PurchasePeoplePicker.jsx';
import { purchaseDisplayReference } from './purchaseFlow.js';
import SupplierRegistry from './SupplierRegistry.jsx';
import PurchaseWorkspace from './PurchaseWorkspace.jsx';
import PurchaseProducts from './PurchaseProducts.jsx';
import { availablePurchaseAssignment, defaultPurchaseBuyer, purchaseApprover, purchaseStageCandidates, PURCHASE_STAGE_ASSIGNMENTS } from '../functions/src/purchaseRouting.mjs';
import { findCatalogProduct, catalogProductSelection } from '../functions/src/purchaseProductCatalog.mjs';

const INITIAL = { category: 'Outros', item: '', specification: '', quantity: 1, unit: 'un', department: '', destination: '', neededBy: '', reason: '', priority: 'normal', buyerId: '' };
const INITIAL_POLICY = {
  enabled: false, threshold: 1000, lowerApproverId: '', upperApproverId: '', preventSelfApproval: false,
  requireRequesterReview: true, defaultBuyerId: '', requesterIds: [], buyerIds: [], receiverIds: [], recipientIds: [], financeIds: [],
};
const money = value => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateBR = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR') : '—';
const stageColor = status => ['exception','finance_dispute','rejected'].includes(status) ? 'pm-danger' : status === 'closed' ? 'pm-done' : ['received', 'stored', 'delivered'].includes(status) ? 'pm-success' : 'pm-neutral';
const PRIORITIES = { normal: 'Normal', high: 'Alta', urgent: 'Urgente' };
const TRACK_STAGES = ['requested','quotation','approved','ordered','in_transit','received','stored','delivered','closed'];
const stagePosition = status => status === 'exception' ? TRACK_STAGES.indexOf('received') : status === 'finance_dispute' ? TRACK_STAGES.indexOf('delivered') : TRACK_STAGES.indexOf(status);
const currentTimestamp = () => Date.now();
const PURCHASE_PAGE_SIZE = 20;
const purchaseDetailDraft = item => ({
  ...purchaseFields(item),
  ...(item.status === 'delivered' && item.financeResolutionAt > item.financeIssueAt ? { financeIssue: '' } : {}),
});

export default function PurchaseManagement({ db, appId, companyId, companyCode, companyName, user, departments = [], users = [], online = true, active = true, initialPurchaseId, uploadAttachment, downloadAttachment, approveQuote }) {
  const manager = Boolean(user?.isAdmin || user?.isDeveloper);
  const scope = JSON.stringify([appId, companyId, user?.id, manager]);
  const [snapshotState, setSnapshotState] = useState({ scope: '', records: [] });
  const records = snapshotState.scope === scope ? snapshotState.records : [];
  const loading = Boolean(db && companyId && user?.id) && snapshotState.scope !== scope;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formAttempted, setFormAttempted] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [duplicateSource, setDuplicateSource] = useState('');
  const formRef = useDialogFocus(active && formOpen, () => { if (!busy) setFormOpen(false); });
  const [form, setForm] = useState(INITIAL);
  const [extraItems, setExtraItems] = useState([]);
  const [page,setPage]=useState('Visão geral');
  const [step,setStep]=useState(1);
  const draftKey='purchaseDraft:'+scope;
  const [draftWarning,setDraftWarning]=useState('');
  useEffect(()=>{
    if(!formOpen||(!form.item&&!extraItems.length&&!form.destination&&!form.reason))return;
    try{sessionStorage.setItem(draftKey,JSON.stringify({form,extraItems}))}
    catch{queueMicrotask(()=>setDraftWarning('Rascunho indisponível neste navegador.'))}
  },[formOpen,form,extraItems,draftKey]);
  function resume(){
    try{
      const saved=JSON.parse(sessionStorage.getItem(draftKey));
      if(!saved)return setError('Nenhum rascunho nesta aba.');
      setForm({...saved.form,buyerId:manager?saved.form.buyerId:defaultBuyerId});
      setExtraItems(saved.extraItems);setDuplicateSource('');setRequestError('');setStep(1);setFormAttempted(false);setFormOpen(true);setError('');
    }catch{setError('Não foi possível abrir o rascunho.')}
  }
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState(null);
  const [quoteDraft, setQuoteDraft] = useState(null);
  const sending = useRef(false);
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState(PURCHASE_FILTERS);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [purchasePage, setPurchasePage] = useState({ filterKey: '', size: PURCHASE_PAGE_SIZE });
  const [policy, setPolicy] = useState(null);
  const [policyDraft, setPolicyDraft] = useState(INITIAL_POLICY);
  const [policyLoaded, setPolicyLoaded] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const navigationHandled = useRef('');
  const queueStages = Object.keys(PURCHASE_STAGE_ASSIGNMENTS)
    .filter(stage => purchaseStageCandidates(policy, stage).includes(user?.id)).join(',');


  useEffect(() => {
    if (!active || !db || !companyId || !user?.id) return undefined;
    const ref = collection(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests');
    const publish = (items) => {
      setSnapshotState({ scope, records: items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)) });
      const focused = items.find(item => item.id === initialPurchaseId);
      if (focused && navigationHandled.current !== initialPurchaseId) {
        navigationHandled.current = initialPurchaseId;
        setPage('Solicitações');
        setSelectedId(initialPurchaseId);
        setDraft(purchaseDetailDraft(focused));
        setQuoteDraft(null);
        setAcknowledged(false);
      }
    };
    if (manager) return onSnapshot(ref, snapshot => { publish(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))); setError(''); },
      () => { publish([]); setError('Não foi possível carregar as compras.'); });
    const sources = { own: null, assigned: null };
    const refresh = () => {
      if (!sources.own || !sources.assigned) return;
      const latest = new Map();
      for (const item of Object.values(sources).flat()) {
        if (!latest.has(item.id) || latest.get(item.id).updatedAt <= item.updatedAt) latest.set(item.id, item);
      }
      publish([...latest.values()]);
    };
    const onError = () => { setSnapshotState({ scope, records: [] }); setError('Não foi possível carregar as compras. Verifique as permissões.'); };
    const stopOwn = onSnapshot(query(ref, where('requesterId', '==', user.id)), snapshot => {
      sources.own = snapshot.docs.map(item => ({ id: item.id, ...item.data() })); refresh(); setError('');
    }, onError);
    const stopAssigned = onSnapshot(query(ref, where('participantIds', 'array-contains', user.id)), snapshot => {
      sources.assigned = snapshot.docs.map(item => ({ id: item.id, ...item.data() })); refresh(); setError('');
    }, onError);
    const stopQueue = queueStages.split(',').filter(Boolean).map(stage => {
      const role = PURCHASE_STAGE_ASSIGNMENTS[stage].role;
      const pending = query(ref, where('workflowVersion', '==', 2), where('status', '==', stage), where(role, '==', ''));
      return onSnapshot(pending, snapshot => {
        sources[stage] = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
        refresh();
      }, () => setError('Não foi possível carregar as etapas disponíveis para você.'));
    });
    return () => { stopOwn(); stopAssigned(); stopQueue.forEach(stop => stop()); };
  }, [active, appId, companyId, db, manager, scope, user?.id, initialPurchaseId, queueStages]);

  useEffect(() => {
    if (!active || !db || !companyId || !user?.id) return undefined;
    return onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'settings', 'purchase-approval'), snapshot => {
      const config = snapshot.exists() ? snapshot.data() : null;
      setPolicy(config);
      setPolicyDraft({ ...INITIAL_POLICY, ...config });
      setPolicyLoaded(true);
    }, () => setError('Não foi possível consultar as alçadas de aprovação.'));
  }, [active, appId, companyId, db, user?.id]);

  const selected = records.find(item => item.id === selectedId);
  const canReadDetails = Boolean(selected && (manager || selected.requesterId === user?.id || selected.participantIds?.includes(user?.id)));

  useEffect(() => {
    if (!active || !db || !companyId || !selectedId || !canReadDetails) return undefined;
    return onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests', selectedId, 'files'),
      snapshot => setFiles(snapshot.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))),
      () => setError('Não foi possível carregar os anexos desta compra.'));
  }, [active,appId,companyId,db,selectedId,canReadDetails]);

  useEffect(() => {
    if (!active || !db || !companyId || !user?.id) return undefined;
    const base = ['artifacts', appId, 'public', 'data', 'companies', companyId];
    const stopSuppliers = onSnapshot(collection(db,...base,'purchaseSuppliers'), snapshot => setSuppliers(snapshot.docs.map(d=>({id:d.id,...d.data()}))), () => setError('Não foi possível carregar os fornecedores.'));
    const stopProducts = onSnapshot(collection(db,...base,'purchaseProducts'), snapshot => setProducts(snapshot.docs.map(d=>({id:d.id,...d.data()}))), () => setError('Não foi possível carregar os produtos.'));
    return () => { stopSuppliers(); stopProducts(); };
  }, [active,db,appId,companyId,user?.id]);

  if (!active) return null;

  const quoteItems = selected?.bundleId ? records.filter(item => item.bundleId === selected.bundleId).sort((a,b) => a.bundleIndex - b.bundleIndex) : [];
  const quoteValues = quoteDraft || Object.fromEntries(quoteItems.map(item => [item.id, { included: item.quotedPrice > 0, supplier: item.supplier || '', quotedPrice: item.quotedPrice || '', expectedDate: item.expectedDate || '' }]));
  const groupQuoteTotal = purchaseQuoteTotal(quoteItems.filter(item => quoteValues[item.id]?.included).map(item => ({ ...item, quotedPrice: quoteValues[item.id]?.quotedPrice })));
  const latestRejection = (selected?.history || []).filter(entry => entry.stage === 'rejected').at(-1);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const setField = (setter, name, value) => setter(previous => ({ ...previous, [name]: value }));
  const setQuoteLine = (id, field, value) => setQuoteDraft(previous => ({ ...(previous || quoteValues), [id]: { ...((previous || quoteValues)[id] || {}), [field]: value } }));
  const chooseProduct = (value, setter) => { const product = findCatalogProduct(products,value); setter(previous => ({...previous,...(product ? catalogProductSelection(product) : {item:value})})); };
  const chooseExtraProduct = (value,index) => { const product=findCatalogProduct(products,value); setExtraItems(previous=>previous.map((entry,position)=>position===index ? {...entry,...(product ? catalogProductSelection(product) : {item:value})} : entry)); };
  const duplicateRequest = () => {
    if (!selected || !canRequest) return;
    const group = (selected.bundleId ? records.filter(p => p.bundleId === selected.bundleId) : [selected]).sort((a,b) => (a.bundleIndex || 1) - (b.bundleIndex || 1));
    const first = group[0];
    if (first.bundleSize > group.length) return setError('Abra a solicitação com acesso a todos os itens antes de duplicar.');
    setForm({...INITIAL,...Object.fromEntries(Object.keys(INITIAL).map(k => [k, first[k] ?? INITIAL[k]])),buyerId:defaultBuyerId || (manager && buyerOptions.some(person => person.id === first.buyerId) ? first.buyerId : ''),neededBy:''});
    setExtraItems(group.slice(1).map(p => ({category:p.category || 'Outros',item:p.item,specification:p.specification ?? '',quantity:p.quantity ?? 1,unit:p.unit ?? 'un'})));
    setDuplicateSource(selected.quoteNumber || selected.id);
    setError(''); setRequestError(''); setNotice(''); setFormAttempted(false); setStep(1); setFormOpen(true);
  };
  const beginDetail = item => { setSelectedId(item.id); setDraft(purchaseDetailDraft(item)); setQuoteDraft(null); setAcknowledged(false); setError(''); };
  const displayUser = id => users.find(person => person.id === id)?.name || (id ? 'Usuário não encontrado' : 'Pendente');
  const adminIds = users.filter(person => person.isAdmin).map(person => person.id);
  if (user?.isAdmin && !adminIds.includes(user.id)) adminIds.push(user.id);
  const quotedGroups = new Map();
  for (const item of records) {
    if (item.status !== 'quotation' || !(item.quotedPrice > 0) || !item.supplier || !item.expectedDate) continue;
    const key = item.bundleId || item.id;
    const group = quotedGroups.get(key) || [];
    group.push(item);
    quotedGroups.set(key, group);
  }
  const quotedItemsFor = item => quotedGroups.get(item.bundleId || item.id) || [];
  const approvers = new Map();
  for (const [key, items] of quotedGroups) {
    approvers.set(key, purchaseApprover(policy, Math.round(purchaseQuoteTotal(items) * 100) / 100, items, adminIds));
  }
  const approverFor = item => approvers.get(item.bundleId || item.id) || '';
  const awaitingApproval = item => ['requested', 'quotation'].includes(item.status) && quotedItemsFor(item).some(quoted => quoted.id === item.id);
  const resolvePending = item => {
    if (awaitingApproval(item)) return approverFor(item);
    if (['quotation','rejected'].includes(item.status)) return item.buyerId;
    return item[pendingPurchaseRole(item)];
  };
  const assignmentFor = item => availablePurchaseAssignment(policy, item);
  const canClaim = item => assignmentFor(item)?.candidates.includes(user?.id) ?? false;
  const selectedAssignment = selected ? assignmentFor(selected) : null;
  const describeHandoff = item => {
    const pending = purchaseHandoff(item, awaitingApproval(item));
    if (!pending) return null;
    const [role, missing, next] = pending;
    const id = item.status === 'rejected' ? item.buyerId : resolvePending(item);
    const queue = assignmentFor(item);
    const owner = id ? displayUser(id) : queue ? `Fila: ${role}` : role === 'Administração' ? role : `Sem responsável · ${role}`;
    return { owner, missing: role === 'Aprovação' && !id ? 'Aprovador da alçada não definido' : missing, next };
  };
  const selectedHandoff = selected && describeHandoff(selected);
  const filterResponsible = filters.view === 'mine' && !filters.responsible
    ? item => canClaim(item) ? user.id : resolvePending(item)
    : resolvePending;
  const categoriesById=new Map(records.map(p=>[p.id,area(p,awaitingApproval(p))]));
  const mine=records.filter(p=>!['closed','cancelled'].includes(p.status)&&(canClaim(p)||resolvePending(p)===user?.id));
  const sections=['Visão geral','Solicitações','Cotações','Aprovações','Pedidos','Recebimento','Financeiro','Cadastros'];
  const metricsFilter={
    'Em andamento':p=>!['closed','rejected','cancelled'].includes(p.status),
    'Em transporte':p=>p.status==='in_transit',
    'Divergências':p=>['exception','finance_dispute'].includes(p.status),
    'Concluídas':p=>p.status==='closed'
  };
  const subset=page==='Minhas pendências'?mine:metricsFilter[page]?records.filter(metricsFilter[page]):sections.slice(2,7).includes(page)?records.filter(p=>categoriesById.get(p.id)===page):records;
  const navigate=label=>{if(busy)return;setPage(label);resetFilters();setSelectedId('');setDraft(null);setQuoteDraft(null);setError('');setNotice('')};
  const visible = filterPurchases(subset, filters, search, stageFilter, users, user?.id, today, filterResponsible);
  const needsMyAction = item => Boolean(user?.id && (canClaim(item) || resolvePending(item) === user.id));
  const visibleGroupMap = new Map();
  for (const item of visible) {
    const key = item.bundleId || item.id;
    const current = visibleGroupMap.get(key);
    if (!current || (needsMyAction(item) && !needsMyAction(current))) {
      visibleGroupMap.set(key, item);
    }
  }
  const visibleGroups = [...visibleGroupMap.values()];
  const purchaseFilterKey = JSON.stringify([page,scope, filters, search, stageFilter]);
  const visibleLimit = purchasePage.filterKey === purchaseFilterKey ? purchasePage.size : PURCHASE_PAGE_SIZE;
  const orderBundles = new Map();
  for (const record of records) {
    if (!record.bundleId) continue;
    if (!orderBundles.has(record.bundleId)) orderBundles.set(record.bundleId, []);
    orderBundles.get(record.bundleId).push(record);
  }
  const showMorePurchases = () => setPurchasePage({ filterKey: purchaseFilterKey, size: visibleLimit + PURCHASE_PAGE_SIZE });
  const categories = [...new Set([...PURCHASE_CATEGORIES, ...records.map(item => item.category || 'Sem categoria')])].sort();
  const requesters = [...new Map(records.map(item => [item.requesterId, item.requesterName])).entries()];
  const responsibleIds = new Set(records.flatMap(item => [item.buyerId, item.approverId, item.receiverId, item.recipientId, item.financeId]).filter(Boolean));
  const resetFilters = () => { setFilters(PURCHASE_FILTERS); setSearch(''); setStageFilter('all'); };
  const metrics = { active: records.filter(item => !['closed', 'rejected', 'cancelled'].includes(item.status)).length,
    transit: records.filter(item => item.status === 'in_transit').length,
    exceptions: records.filter(item => ['exception','finance_dispute'].includes(item.status)).length,
    closed: records.filter(item => item.status === 'closed').length };
  const insights = purchaseInsights(visible,today);
  const approvalItems = selected ? quotedItemsFor(selected) : [];
  const approvalTotal = purchaseQuoteTotal(approvalItems);
  const approvalId = selected && approverFor(selected);
  const hasPendingApproval = selected?.workflowVersion === 2 && awaitingApproval(selected);
  const quoteOpen = selected?.workflowVersion === 2 && ['requested','quotation','rejected'].includes(selected.status);
  const roleFor = item => { const role = pendingPurchaseRole(item); return resolvePending(item) === user?.id ? ({buyerId:'comprador',approverId:item.quotedPrice > 0 ? 'aprovação' : 'cotação',receiverId:'recebimento e NF',recipientId:'destinatário',financeId:'financeiro'}[role] || '') : ''; };
  const editBuyer = manager || selected?.buyerId === user?.id;
  const canQuote = !policy?.buyerIds?.length || policy.buyerIds.includes(user?.id);
  const menu=sections.filter(label=>manager||['Visão geral','Solicitações'].includes(label)||(canQuote&&['Cotações','Pedidos','Cadastros'].includes(label))||records.some(p=>categoriesById.get(p.id)===label));
  const canRequest = !policy?.requesterIds?.length || policy.requesterIds.includes(user?.id);
  const buyerOptions = users.filter(person => !policy?.buyerIds?.length || policy.buyerIds.includes(person.id));
  const companyBuyerId = defaultPurchaseBuyer(policy);
  const defaultBuyerId = companyBuyerId || (canQuote && (manager || policy?.buyerIds?.includes(user?.id)) ? user.id : '');
  const requestReady = canRequest && policyLoaded;
  const canEditQuote = quoteOpen && canQuote && selected.buyerId === user?.id;
  const quoteModified = Boolean(quoteDraft || (selected && draft && !selected.bundleId && !selected.procurement
    && ['supplier','quotedPrice','expectedDate'].some(key => String(draft[key] || '') !== String(selected[key] || ''))));
  const canRefreshApproval = hasPendingApproval && !quoteModified && approvalItems.every(item => item.buyerId === user?.id)
    && approvalItems.some(item => item.approverId !== approvalId);
  const productOptions = products.map(product => ({ id: product.id, label: product.name, detail: `${product.code || ''} · ${product.brand || 'Marca não informada'} · ${product.unit} · ${product.specification || ''}` }));
  const supplierOptions = suppliers.map(supplier => ({ id: supplier.id, label: supplier.name, detail: `${supplier.taxId || ''} · ${supplier.activity || ''} · ${supplier.products || ''}` }));
  const editReceiver = manager || selected?.receiverId === user?.id;

  async function attachFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selected || !uploadAttachment || uploading) return;
    if (file.size > 50 * 1024 * 1024) return setError('O anexo deve ter até 50 MB.');
    setUploading(true); setError('');
    try {
      const uploaded = await uploadAttachment(file,selected.id);
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests', selected.id, 'files'), {
        name:file.name.slice(0,160),contentType:file.type || 'application/octet-stream',size:file.size,
        storagePath:uploaded.storagePath,stage:selected.status,createdAt:currentTimestamp(),createdBy:user.id,
      });
      setNotice('Documento anexado à compra.');
    } catch (problem) { setError(problem?.message || 'Não foi possível anexar o documento.'); }
    finally { setUploading(false); }
  }

  async function savePolicy() {
    if (!manager || !db || !companyId || busy) return;
    const threshold = Number(policyDraft.threshold);
    const validThreshold = Number.isFinite(threshold) && threshold > 0;
    if (policyDraft.enabled && (!validThreshold || !policyDraft.lowerApproverId || !policyDraft.upperApproverId)) {
      return setError('Informe um limite válido e os dois aprovadores da alçada.');
    }
    if (policyDraft.defaultBuyerId && policyDraft.buyerIds.length && !policyDraft.buyerIds.includes(policyDraft.defaultBuyerId)) {
      return setError('Inclua o comprador padrão na lista de compradores autorizados.');
    }
    setBusy(true); setError('');
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'settings', 'purchase-approval'), {
        enabled: Boolean(policyDraft.enabled), threshold: validThreshold ? threshold : INITIAL_POLICY.threshold,
        lowerApproverId: policyDraft.lowerApproverId, upperApproverId: policyDraft.upperApproverId,
        preventSelfApproval:Boolean(policyDraft.preventSelfApproval),
        requireRequesterReview: policyDraft.requireRequesterReview !== false, defaultBuyerId: policyDraft.defaultBuyerId,
        requesterIds: policyDraft.requesterIds, buyerIds: policyDraft.buyerIds,
        receiverIds: policyDraft.receiverIds, recipientIds: policyDraft.recipientIds, financeIds: policyDraft.financeIds,
        updatedAt: Date.now(), updatedBy: user.id,
      });
      setPolicyOpen(false);
    } catch { setError('Não foi possível salvar as alçadas.'); }
    finally { setBusy(false); }
  }

  async function createRequest(event) {
    event.preventDefault();
    if (sending.current) return;
    if(step===1){
      const bad=[form,...extraItems].findIndex(row=>!row.item.trim()||!String(row.specification).trim()||!String(row.unit).trim()||!(Number(row.quantity)>0&&Number(row.quantity)<=1000000));
      if(bad>=0)return setRequestError('Item '+(bad+1)+' · informe produto, especificação, quantidade positiva e unidade.');
      setRequestError('');setStep(2);formRef.current?.scrollTo?.(0,0);return;
    }
    setFormAttempted(true);
    const items = [form,...extraItems.map(item => ({...form,...item}))].map(purchaseFields);
    for (const [index,fields] of items.entries()) {
      const issue = validatePurchase(fields);
      if (issue) {
        const invalid = formRef.current?.querySelector('input:invalid,textarea:invalid');
        const focus = invalid?.closest('.purchase-select')?.querySelector('button') || invalid;
        focus?.focus(); focus?.scrollIntoView({block:'center',behavior:'smooth'});
        return setRequestError(`Item ${index + 1}: ${issue}`);
      }
    }
    if(step===2){setRequestError('');setStep(3);formRef.current?.scrollTo?.(0,0);return;}
    if (policy?.requesterIds?.length && !policy.requesterIds.includes(user?.id)) return setRequestError('Você não está autorizado a solicitar compras nesta empresa.');
    if (form.buyerId && (!buyerOptions.some(person => person.id === form.buyerId) || (!manager && form.buyerId !== user.id && form.buyerId !== defaultPurchaseBuyer(policy)))) return setRequestError('Escolha um comprador autorizado.');
    if (!online || !db || !companyId || !user?.id) return setRequestError('Conecte-se à empresa para enviar a solicitação.');
    sending.current = true;
    setBusy(true); setRequestError(''); setNotice('');
    try {
      const now = currentTimestamp();
      const requests = collection(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests');
      const references = items.map(() => doc(requests));
      const { data: numbering } = await httpsCallable(getFunctions(db.app, 'us-central1'), 'purchaseWorkspace')({action:'reserveQuoteNumber', companyId, requestId:references[0].id});
      const quoteNumber = numbering.quoteNumber;
      const batch = writeBatch(db);
      items.forEach((fields,index) => batch.set(references[index],{
        ...fields,quoteNumber,orderNumber:quoteNumber,...(items.length > 1 ? {bundleId:references[0].id,bundleSize:items.length,bundleIndex:index + 1} : {}),
        status:'requested',requesterId:user.id,requesterName:user.name || 'Solicitante',
        createdAt:now,updatedAt:now,updatedBy:user.id,workflowVersion:2,participantIds:[...new Set([user.id,fields.buyerId].filter(Boolean))],
        history:[{stage:'requested',by:user.id,byName:user.name || 'Solicitante',at:now}],
      }));
      await batch.commit();
      try{sessionStorage.removeItem(draftKey)}catch{/* storage disabled */}
      setPage('Solicitações');
      resetFilters(); setSelectedId('');
      setNotice(`${items.length} item(ns) enviado(s) com sucesso. Cotação: ${purchaseDisplayReference({createdAt:now,quoteNumber,id:references[0].id})}`);
      setForm(INITIAL); setExtraItems([]); setDuplicateSource(''); setFormOpen(false);
    } catch (problem) { setRequestError(purchaseSaveError(problem)); }
    finally { sending.current = false; setBusy(false); }
  }

  async function submitQuote() {
    if (!selected || busy || !online || !canQuote) return;
    const items = selected.bundleId ? quoteItems : [selected];
    const lines = items.map(item => {
      const value = selected.bundleId ? quoteValues[item.id] : { ...draft, included: true };
      return {
        id: item.id, updatedAt: item.updatedAt, included: Boolean(value?.included),
        supplier: value?.supplier || '', quotedPrice: value?.quotedPrice || 0, expectedDate: value?.expectedDate || '',
      };
    });
    setBusy(true); setError('');
    try {
      const { data } = await httpsCallable(getFunctions(db.app, 'us-central1'), 'purchaseWorkspace')({
        action: 'sendQuoteForApproval', companyId, requestId: selected.id, items: lines,
      });
      setQuoteDraft(null);
      setSelectedId('');
      setDraft(null);
      setNotice(`Cotação enviada para aprovação de ${displayUser(data.approverId)}.`);
    } catch (problem) { setError(problem?.message || 'Não foi possível enviar a cotação para aprovação.'); }
    finally { setBusy(false); }
  }

  async function approveSelectedQuote() {
    if (!selected || busy || !online || !approveQuote || approvalId !== user?.id) return;
    setBusy(true); setError('');
    try {
      await approveQuote({
        ...(selected.bundleId ? { bundleId: selected.bundleId } : { requestId: selected.id }),
        expectedItems: approvalItems.map(item => ({ id: item.id, updatedAt: item.updatedAt })),
      });
      setSelectedId(''); setDraft(null); setQuoteDraft(null);
      setNotice('Cotação aprovada. O comprador pode emitir o pedido.');
    } catch (problem) { setError(problem?.message || 'Não foi possível aprovar a cotação.'); }
    finally { setBusy(false); }
  }

  async function claimStage() {
    if (!selected || !canClaim(selected) || busy || !online) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data } = await httpsCallable(getFunctions(db.app, 'us-central1'), 'purchaseWorkspace')({
        action: 'claimStage', companyId, requestId: selected.id,
        expectedStage: selected.status, expectedUpdatedAt: selected.updatedAt,
      });
      setDraft(previous => previous ? { ...previous, [data.role]: user.id } : previous);
      setNotice(`Etapa assumida por ${displayUser(user.id)}.`);
    } catch (problem) { setError(problem?.message || 'Não foi possível assumir a etapa.'); }
    finally { setBusy(false); }
  }

  async function applyRolesToGroup() {
    if (!manager || !selected?.bundleId || !draft || busy || !online) return;
    if (draft.buyerId && policy?.buyerIds?.length && !policy.buyerIds.includes(draft.buyerId)) return setError('O comprador escolhido não está autorizado nas configurações de compras.');
    setBusy(true); setError('');
    try {
      await runTransaction(db, async transaction => {
        const refs = quoteItems.map(item => doc(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests', item.id));
        const snapshots = await Promise.all(refs.map(ref => transaction.get(ref)));
        snapshots.forEach((snapshot, index) => {
          if (!snapshot.exists() || snapshot.data().updatedAt !== quoteItems[index].updatedAt) throw new Error('A solicitação mudou. Reabra os itens para conferir.');
        });
        snapshots.forEach((snapshot, index) => {
          const current = snapshot.data();
          const fields = purchaseFields({ ...current, buyerId: draft.buyerId,
            receiverId: draft.receiverId, recipientId: draft.recipientId, financeId: draft.financeId });
          const patch = purchaseDataPatch(current, fields, true, user, Math.max(Date.now(), current.updatedAt + 1));
          if (patch) transaction.update(refs[index], patch);
        });
      });
      setNotice('Responsáveis aplicados a todos os itens desta cotação.');
    } catch (problem) { setError(problem?.message || 'Não foi possível aplicar os responsáveis.'); }
    finally { setBusy(false); }
  }

  async function commit(next = '') {
    if (!selected || !draft || busy) return;
    if (!manager && ![selected.buyerId, selected.receiverId, selected.recipientId, selected.financeId, selected.approverId].includes(user?.id)) return;
    if (['ordered', 'received', 'delivered', 'closed'].includes(next) && !acknowledged) return setError('Marque a confirmação desta etapa antes de continuar.');
    if (next === 'closed' && draft.financeIssue?.trim() && draft.financeIssue !== (selected.financeIssue || '')) return setError('Há uma não conformidade descrita. Devolva a NF para correção antes de concluir.');
    if (next === 'closed' && selected.procurement && selected.paymentReview?.version !== selected.procurement.version) return setError('Confira as condições de pagamento negociadas antes de concluir.');
    if (next === 'closed') {
      const match = purchaseInvoiceMatch(draft);
      if (!match.matches || !match.quantityMatches) return setError('Valor ou quantidade da NF não confere com o pedido. Informe a divergência e devolva para correção.');
    }
    if (!online) return setError('Conecte-se para registrar esta etapa.');
    setBusy(true); setError('');
    try {
      const ref = doc(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests', selected.id);
      const nextDraft = purchaseFields(draft);
      if (!next && quoteOpen) {
        for (const key of ['supplier','quotedPrice','quoteTotal','expectedDate']) nextDraft[key] = purchaseFields(selected)[key];
      }
      if (!next && !quoteOpen && nextDraft.quotedPrice > 0 && !selected.bundleId) nextDraft.quoteTotal = nextDraft.quotedPrice * nextDraft.quantity;
      if (next === 'delivered' && selected.status !== 'finance_dispute') nextDraft.destinationRecipient = user.name || 'Destinatário';
      const saved = await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error('Esta solicitação não existe mais.');
        const current = snapshot.data();
        if (current.status !== selected.status || current.updatedAt !== selected.updatedAt) throw new Error('A solicitação mudou. Reabra o registro para ver os dados atuais.');
        const now = Math.max(Date.now(), Number(current.updatedAt || 0) + 1);
        const change = next ? purchaseTransitionPatch(current, next, nextDraft, user, now)
          : purchaseDataPatch(current, nextDraft, manager, user, now);
        if (!change) return false;
        transaction.update(ref, change);
        return true;
      });
      if (!saved) { setNotice('Nenhuma alteração para salvar.'); return; }
      setNotice(next ? 'Etapa registrada com sucesso.' : 'Dados atualizados com sucesso.');
      setSelectedId(''); setDraft(null); setAcknowledged(false);
    } catch (problem) { setError(problem?.code ? purchaseSaveError(problem, next ? 'a mudança de etapa' : 'a atualização dos dados') : problem.message || 'Não foi possível salvar. Tente novamente.'); }
    finally { setBusy(false); }
  }

  async function migrateLegacy() {
    if (!manager || !selected || selected.workflowVersion === 2 || busy) return;
    setBusy(true); setError('');
    try {
      const ref = doc(db, 'artifacts', appId, 'public', 'data', 'companies', companyId, 'purchaseRequests', selected.id);
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists() || snapshot.data().updatedAt !== selected.updatedAt) throw new Error('Reabra a solicitação para ver as alterações.');
        const current = snapshot.data();
        if (['closed','rejected','cancelled'].includes(current.status)) throw new Error('Um registro encerrado permanece no histórico anterior.');
        const now = Math.max(Date.now(), Number(current.updatedAt || 0) + 1);
        transaction.update(ref, { workflowVersion: 2, status: 'requested', participantIds: [current.requesterId],
          buyerId: '', approverId: '', receiverId: '', recipientId: '', financeId: '',
          updatedAt: now, updatedBy: user.id,
          history: [...(current.history || []), { stage: 'requested', by: user.id, byName: user.name || 'Administrador', at: now, detail: 'Fluxo anterior reaberto para definição dos responsáveis e novos atestes' }].slice(-50) });
      });
      setSelectedId(''); setDraft(null);
    } catch (problem) { setError(problem.message || 'Não foi possível atualizar o fluxo anterior.'); }
    finally { setBusy(false); }
  }

  const field = (name, label, options = {}) => <label className={`pm-field ${options.wide ? 'pm-wide' : ''}`} key={name}>
    <span>{label}</span>
    {name === 'supplier' ? <PurchaseAutocomplete label={label} value={draft?.[name] || ''} options={supplierOptions} disabled={options.disabled} onChange={value => setField(setDraft,name,value)} /> : options.type === 'select' ? <PurchaseSelect label={label} disabled={options.disabled} value={draft?.[name] ?? ''} options={options.options} sort={false} onChange={value => setField(setDraft, name, value)} /> : options.type === 'textarea' ? <textarea disabled={options.disabled} rows="3" maxLength={options.maxLength || 1000} value={draft?.[name] ?? ''} onChange={event => setField(setDraft, name, event.target.value)} />
      : <><input disabled={options.disabled} type={options.type || 'text'} list={name === 'supplier' ? 'pm-supplier-options' : undefined} min={options.min} step={options.step} maxLength={options.maxLength || 160} value={draft?.[name] ?? ''} onChange={event => setField(setDraft, name, event.target.value)} />{name === 'supplier' && <datalist id="pm-supplier-options">{suppliers.map(item => <option key={item.id} value={item.name} />)}</datalist>}</>}
  </label>;

  return <section className="pm" aria-label="Comunica Integra — gestão de compras">
    <header className="pm-hero"><div><span>COMUNICA INTEGRA · COMPRAS</span><h2>Gestão de compras</h2><p>Do pedido ao destino: acompanhe cada etapa, responsável, entrega e localização.</p></div><button type="button" disabled={!requestReady} onClick={() => { setDuplicateSource(''); setRequestError(''); setFormAttempted(false); setForm({...INITIAL,department:departments.find(d=>d.id===user?.departmentId)?.name || (departments.length===1?departments[0].name:''),buyerId:defaultBuyerId}); setExtraItems([]); setStep(1); setFormOpen(true); setSelectedId(''); setError(''); }}><Plus size={18} /> Nova solicitação</button></header>
    <nav className="pg-tabs" aria-label="Compras">{menu.map(label=><button type="button" key={label} aria-pressed={page===label||(label==='Solicitações'&&Boolean(metricsFilter[page]))} onClick={()=>navigate(label)}>{label}{sections.slice(2,7).includes(label)&&<small> {records.filter(p=>categoriesById.get(p.id)===label).length}</small>}</button>)}
      {requestReady&&<button type="button" onClick={resume}>Retomar rascunho</button>}
    </nav>
    {page==='Cadastros'&&<>
    {(manager||canQuote)&&<DuplicateCheck suppliers={suppliers} products={products}/>}
    {manager && <div className="pm-setup"><button type="button" className="pm-secondary" aria-expanded={policyOpen} onClick={() => setPolicyOpen(value => !value)}>Configurações de compras · {policy?.enabled ? 'alçada por valor' : policy?.preventSelfApproval ? 'aprovação independente' : policy?.requireRequesterReview === false ? 'aprovação pelo comprador' : 'aprovação pelo solicitante'}</button>
      {policyOpen && <div className="pm-setup-fields"><p>Cadastre os responsáveis por etapa. Quem estiver na equipe pode abrir a compra em Minha ação e assumir a etapa com a própria conta.</p>
        {[['requesterIds','Solicitantes'],['buyerIds','Compradores']].map(([key,title]) => <PurchasePeoplePicker key={key} title={title} users={users} value={policyDraft[key] || []} onChange={value => setPolicyDraft(previous => ({...previous,[key]:value}))} />)}
        <label className="pm-field"><span>Comprador padrão</span><PurchaseSelect label="Comprador padrão" value={policyDraft.defaultBuyerId} options={users.filter(person => !policyDraft.buyerIds.length || policyDraft.buyerIds.includes(person.id)).map(person => [person.id, person.name])} placeholder="Usar o único comprador autorizado, se houver" onChange={value => setField(setPolicyDraft, 'defaultBuyerId', value)} /></label>
        {Object.values(PURCHASE_STAGE_ASSIGNMENTS).filter(({ role }) => role !== 'buyerId').map(({ policyKey, label }) => <PurchasePeoplePicker key={policyKey} title={label} users={users} value={policyDraft[policyKey]} availableToAll={false} onChange={value => setField(setPolicyDraft, policyKey, value)} />)}
        <label><input type="checkbox" checked={Boolean(policyDraft.enabled)} onChange={event => setPolicyDraft(prev => ({ ...prev, enabled: event.target.checked }))} /> Usar alçada por valor</label>
        {policyDraft.enabled && <div className="pm-fields"><label className="pm-field"><span>Limite em R$ (valor total)</span><input type="number" min="0.01" step="0.01" value={policyDraft.threshold} onChange={event => setPolicyDraft(prev => ({ ...prev, threshold: event.target.value }))} /></label>
          {[['lowerApproverId','Aprovador até o limite'],['upperApproverId','Aprovador acima do limite']].map(([key,label]) => <label key={key} className="pm-field"><span>{label}</span><PurchaseSelect label={label} value={policyDraft[key] || ''} options={users.map(person => [person.id, person.name])} onChange={value => setPolicyDraft(prev => ({ ...prev, [key]: value }))} /></label>)}</div>}
        <label><input type="checkbox" checked={Boolean(policyDraft.preventSelfApproval)} onChange={event => setPolicyDraft(prev => ({...prev,preventSelfApproval:event.target.checked}))} /> Exigir aprovador diferente do solicitante e comprador</label>
        {!policyDraft.enabled && !policyDraft.preventSelfApproval && <label><input type="checkbox" checked={policyDraft.requireRequesterReview} onChange={event => setField(setPolicyDraft, 'requireRequesterReview', event.target.checked)} /> Exigir aprovação do solicitante</label>}
        <p className="pm-hint">{policyDraft.enabled ? 'O total determina o aprovador de cada cotação.' : policyDraft.preventSelfApproval ? 'A aprovação fica com um administrador fora da solicitação.' : policyDraft.requireRequesterReview ? 'O solicitante aprova a cotação enviada pelo comprador.' : 'O comprador aprova a cotação antes de emitir o pedido.'}</p>
        <button type="button" disabled={busy || !online || !policyLoaded} onClick={savePolicy}>Salvar configurações</button></div>}</div>}
    <div className="pm-supplier-toggle"><button type="button" onClick={() => setSuppliersOpen(value => !value)} aria-expanded={suppliersOpen}>{suppliersOpen ? 'Fechar fornecedores' : 'Abrir cadastro de fornecedores'}</button></div>
    {suppliersOpen && <SupplierRegistry key={companyId} db={db} appId={appId} companyId={companyId} companyCode={companyCode} companyName={companyName} user={user} online={online} onSuppliers={setSuppliers} />}
    {db && (manager || canQuote) && <PurchaseProducts db={db} companyId={companyId} products={products} suppliers={suppliers} manager={manager} online={online} onError={setError} onNotice={setNotice}/>}
    </>}
    <datalist id="pm-product-options">{products.map(p=><option key={p.id} value={p.name}>{p.code} · {p.unit} · {p.specification}</option>)}</datalist>
    {page==='Pedidos'&&<PurchaseOrderExport records={records} companyName={companyName} onError={setError} />}
    {page==='Visão geral'&&<>
    <div className="pm-metrics" aria-label="Resumo de compras">
      {[[ClipboardList,'Em andamento',metrics.active], [Truck,'Em transporte',metrics.transit], [Box,'Divergências',metrics.exceptions], [CheckCircle2,'Concluídas',metrics.closed]].map(([Icon,label,value]) => <div key={label}><button type="button" className="pg-metric" onClick={()=>{navigate(label)}}><Icon size={18}/><span>{label}</span><strong>{value}</strong></button></div>)}
    </div>
    {manager && <div className="pm-insights"><button type="button" onClick={() => setInsightsOpen(value => !value)} aria-expanded={insightsOpen}>Indicadores de compras {insightsOpen ? '−' : '+'}</button>{insightsOpen && <div className="pm-insights-content"><div className="pm-insights-stats"><span>Total cotado <strong>{insights.total.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong></span><span>Em aberto <strong>{insights.open}</strong></span><span>Atrasadas <strong>{insights.overdue}</strong></span><span>Divergências <strong>{insights.discrepancies}</strong></span><span>Aprovação média <strong>{insights.approvalDays.toFixed(1)} dia(s)</strong></span><span>Entrega média <strong>{insights.deliveryDays.toFixed(1)} dia(s)</strong></span></div><div className="pm-insights-groups">{[['Categorias',insights.byCategory],['Setores',insights.byDepartment],['Fornecedores',insights.bySupplier]].map(([title,rows]) => <div key={title}><h4>{title}</h4>{rows.map(([label,value]) => <p key={label}><span>{label}</span><strong>{value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong></p>)}{!rows.length && <p>Sem cotações no período.</p>}</div>)}</div></div>}</div>}
    <section className="pg-box"><h3>Minhas pendências · {mine.length}</h3>
      {!mine.length&&<p>{loading?'Carregando…':'Nenhuma ação pendente.'}</p>}
      {mine.slice(0,5).map(item=><button type="button" className="pg-row" key={item.id} onClick={()=>{navigate('Solicitações');beginDetail(item)}}>
      <strong>{item.item}</strong><span>{canClaim(item)?'Fila da equipe':'Com você'} · {describeHandoff(item)?.next||PURCHASE_STAGES[item.status]}</span>
      <span>{purchaseOverdue(item,today)?'Atrasada · ':''}{item.neededBy?.split('-').reverse().join('/')}</span></button>)}
      {mine.length>5&&<button type="button" onClick={()=>{navigate('Solicitações');setPage('Minhas pendências')}}>Ver todas</button>}
    </section></>}
    {notice && <p className="pm-notice" role="status">{notice}</p>}
    {error && <p className="pm-error" role="alert">{error}</p>}
    {page!=='Cadastros'&&<div className={`pm-workspace ${selected ? 'pm-has-selection' : ''}`}>
      <div className="pm-list"><div className="pm-list-header"><h3>{page==='Visão geral'?'Solicitações':page}</h3><span>{visibleGroups.length} cotações</span></div>
        <div className="pm-filters"><label><Search size={16}/><input aria-label="Pesquisar compras" placeholder="Item, pessoa, pedido ou fornecedor" value={search} onChange={event => setSearch(event.target.value)} /></label><PurchaseSelect label="Etapa" value={stageFilter === 'all' ? '' : stageFilter} options={Object.entries(PURCHASE_STAGES)} placeholder="Todas as etapas" sort={false} onChange={value => setStageFilter(value || 'all')} />
          <div className="pm-quick-views" aria-label="Visualizar solicitações">{[['','Todas'],['mine','Minha ação'],['overdue','Atrasadas']].map(([value,label]) => <button key={value} type="button" aria-pressed={filters.view === value} onClick={() => setFilters(previous => ({...previous,view:value}))}>{label}</button>)}</div>
          <details className="pm-filter-more"><summary>Filtros avançados</summary><div className="pm-filter-grid">{[
            ['requester', 'Solicitante', requesters],
            ['responsible', 'Responsável', [...responsibleIds].map(id => [id, displayUser(id)])],
            ['category', 'Categoria', categories.map(value => [value, value])],
            ['supplier','Fornecedor',[...new Set(records.map(p=>p.supplier).filter(Boolean))].map(value=>[value,value])],
            ['department', 'Setor', [...new Set(records.map(item => item.department))].filter(Boolean).sort().map(value => [value, value])],
            ['priority', 'Prioridade', Object.entries(PRIORITIES)],
            ['view', 'Pendências', [['mine','Aguardando minha ação'],['overdue','Atrasadas'],['unassigned','Sem responsável pela próxima etapa']]],
            ['sort', 'Ordenar', [['recent','Mais recentes'],['deadline','Prazo mais próximo'],['value','Maior valor cotado']]],
          ].map(([key, label, options]) => <label className="pm-filter-field" key={key}><span>{label}</span><PurchaseSelect label={label} value={filters[key]} options={options} placeholder="Todos" sort={!['priority','sort'].includes(key)} required={key === 'sort'} onChange={value => setField(setFilters,key,value)} /></label>)}
          {['minValue','maxValue'].map(key=><label className="pm-filter-field" key={key}><span>{key==='minValue' ? 'Valor mínimo (R$)' : 'Valor máximo (R$)'}</span><input type="number" min="0" step="0.01" value={filters[key] || ''} onChange={e=>setField(setFilters,key,e.target.value)}/></label>)}
          {['from','to'].map(key => <label className="pm-filter-field" key={key}><span>{key === 'from' ? 'Necessário de' : 'Necessário até'}</span><input aria-label={key === 'from' ? 'Necessário de' : 'Necessário até'} type="date" value={filters[key]} onChange={event => setField(setFilters,key,event.target.value)} /></label>)}
          <button type="button" className="pm-clear" onClick={resetFilters}>Limpar filtros</button></div></details>
        </div>
        <p className="pm-hint pm-list-summary">{visibleGroups.length} cotações · {visible.length} itens de {records.length} · Total cotado: {visible.reduce((sum,item) => sum + Number(item.quotedPrice || 0) * Number(item.quantity || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
        {loading ? <p className="pm-empty">Carregando compras...</p> : visible.length === 0 ? <p className="pm-empty">Nenhuma solicitação com esses filtros.</p> : <div className="pm-cards">{visibleGroups.slice(0, visibleLimit).map(item => { const group = orderBundles.get(item.bundleId) || [item]; const cardStatus = item.status; const groupTotal = purchaseQuoteTotal(group); const responsible = resolvePending(item); const progress = Math.max(0,stagePosition(item.status)); const handoff = describeHandoff(item); const mixedHandoffs = group.some(entry => entry.status !== cardStatus || resolvePending(entry) !== responsible); const available = canClaim(item); const attention = (responsible === user?.id || available) && !['closed','cancelled','rejected'].includes(item.status); return <button key={item.id} type="button" onClick={() => beginDetail(item)} aria-current={(selectedId === item.id || (item.bundleId && selected?.bundleId === item.bundleId)) ? 'true' : undefined} className={`pm-card ${(selectedId === item.id || (item.bundleId && selected?.bundleId === item.bundleId)) ? 'pm-selected' : ''} ${attention ? 'pm-attention' : ''}`}><div className="pm-card-top"><span className={`pm-chip ${stageColor(cardStatus)}`}>{PURCHASE_STAGES[cardStatus] || cardStatus}</span>{attention && <span className="pm-attention-label">{available ? 'Disponível para você' : 'Aguardando você'}</span>}</div><strong className="pm-card-title">{item.bundleId ? group.map(entry => entry.item).slice(0,2).join(' + ') : item.item}</strong><span className="pm-reference">{purchaseDisplayReference(item)} · {group.length} {group.length === 1 ? 'item' : 'itens'}</span><span className="pm-card-requester">{item.requesterName} · {item.department}</span><div className="pm-card-meta"><span>{item.category || 'Sem categoria'}</span><span>{item.quantity} {item.unit}</span><span>{PRIORITIES[item.priority] || 'Normal'}</span>{item.bundleId && <span>{group.map(entry => entry.item).join(', ')}</span>}</div><div className="pm-card-progress" aria-label={`Progresso: ${progress + 1} de ${TRACK_STAGES.length} etapas`}><span style={{width:`${((progress + 1) / TRACK_STAGES.length) * 100}%`}} /></div><div className="pm-card-bottom"><span>Necessário em <strong>{dateBR(item.neededBy)}</strong></span>{groupTotal > 0 && <span>{groupTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</span>}</div>{mixedHandoffs ? <p className="pm-next-action">Andamento <strong>Varia por item</strong></p> : handoff && <div className="pm-card-handoff"><p className="pm-next-action">Com quem está <strong>{handoff.owner}</strong></p><p><b>Falta:</b> {handoff.missing}</p><p><b>Próxima ação:</b> {handoff.next}</p></div>}{purchaseOverdue(item, today) && <b className="pm-flag">Prazo vencido</b>}{attention && purchasePendingDays(item) >= 2 && <b className="pm-flag">Parado há {purchasePendingDays(item)} dias</b>}{item.status === 'exception' && <b className="pm-flag">Conferir divergência</b>}{item.status === 'finance_dispute' && <b className="pm-flag">NF devolvida pelo Financeiro</b>}{item.status === 'rejected' && <b className="pm-flag">Pode ser reaberta para revisão</b>}</button>; })}</div>}
        {visibleGroups.length > visibleLimit && <button type="button" className="pm-secondary" onClick={showMorePurchases}>Mostrar mais solicitações ({visibleLimit} de {visibleGroups.length})</button>}
      </div>
      <div className="pm-detail">
        {!selected ? <div className="pm-prompt"><PackageCheck size={34}/><h3>Fluxo de ponta a ponta</h3><p>Selecione uma compra para acompanhar responsáveis, aprovação, recebimento, nota fiscal e aceite no destino. Cada pessoa confirma sua etapa; o Financeiro encerra após conferir os atestes.</p></div> : <>
          <div className="pg-tabs" aria-label="Fases da compra">{['Solicitação','Cotação','Aprovação','Entrega','Financeiro'].map((label,index)=><span key={label} aria-current={index===(awaitingApproval(selected)?2:[0,1,2,3,3,3,3,4,4][stagePosition(selected)])?'step':undefined}>{index+1} · {label}</span>)}</div>
          <PriceHistory item={selected} records={records} products={products}/>
          <div className="pm-detail-head"><div><span className={`pm-chip ${stageColor(selected.status)}`}>{PURCHASE_STAGES[selected.status]}</span><h3>{selected.item}</h3><p className="pm-quote-code">{purchaseDisplayReference(selected)}</p><details className="pm-reference-full"><summary>Ver referência completa</summary><code>{selected.quoteNumber || purchaseQuoteNumber(selected.createdAt, selected.bundleId || selected.id)}</code></details><button type="button" className="pm-duplicate" disabled={!requestReady || !canReadDetails} onClick={duplicateRequest}><Copy size={16} aria-hidden="true" /> Duplicar solicitação</button><p>Solicitado por {selected.requesterName} · {selected.department}</p>{selected.bundleId && <p>Solicitação conjunta · item {selected.bundleIndex} de {selected.bundleSize}</p>}{roleFor(selected) && <p>Sua responsabilidade: {roleFor(selected)}</p>}</div><button type="button" aria-label="Fechar detalhes" onClick={() => { setSelectedId(''); setDraft(null); setError(''); }}><X size={18}/><span className="pm-back-label">Voltar às solicitações</span></button></div>
          {selectedHandoff && <dl className="pm-handoff" aria-label="Andamento atual">
            <div><dt>Com quem está</dt><dd>{selectedHandoff.owner}</dd></div>
            <div><dt>O que falta</dt><dd>{selectedHandoff.missing}</dd></div>
            <div><dt>Próxima ação</dt><dd>{selectedHandoff.next}</dd></div>
          </dl>}
          {hasPendingApproval ? <div className="pm-next-step">
            <div><span>Aprovação da cotação</span><strong>{approvalId ? displayUser(approvalId) : 'Configuração de aprovação pendente'}</strong><p>{money(approvalTotal)} · {policy?.enabled ? 'Alçada por valor' : policy?.preventSelfApproval ? 'Aprovação independente' : policy?.requireRequesterReview === false ? 'Comprador responsável' : 'Solicitante'}</p></div>
            {approvalId === user?.id && <button type="button" disabled={busy || !online || quoteModified} onClick={approveSelectedQuote}>Aprovar cotação <CheckCircle2 size={16} /></button>}
            {canRefreshApproval && approvalId && <button type="button" disabled={busy || !online} onClick={submitQuote}>Atualizar responsável</button>}
          </div> : pendingPurchaseRole(selected) && <div className="pm-next-step">
            <div><span>{quoteOpen ? 'Comprador responsável' : 'Próxima ação'}</span><strong>{selectedAssignment ? selectedAssignment.label : displayUser(resolvePending(selected))}</strong><p>{purchaseOverdue(selected,today) ? 'Prazo da solicitação vencido' : `Necessário em ${dateBR(selected.neededBy)}`}</p></div>
            {selectedAssignment && canClaim(selected) && <button type="button" disabled={busy || !online} onClick={claimStage}>Assumir etapa <ArrowRight size={15}/></button>}
            {selectedAssignment && !canClaim(selected) && <p>Aguardando {selectedAssignment.candidates.map(displayUser).join(', ')}.</p>}
            {!quoteOpen && resolvePending(selected) === user?.id && <button type="button" onClick={() => document.querySelector('.pm-actions')?.scrollIntoView({behavior:'smooth',block:'center'})}>Ir para minhas ações <ArrowRight size={15}/></button>}
          </div>}
          {canReadDetails && <>
          {hasPendingApproval && !selected.bundleId && <div className="pm-section"><h4>Resumo da cotação</h4><div className="pm-readonly">
            <div><span>Fornecedor</span><p>{selected.supplier}</p></div><div><span>Valor unitário</span><p>{money(selected.quotedPrice)}</p></div><div><span>Previsão de entrega</span><p>{dateBR(selected.expectedDate)}</p></div>
          </div></div>}
          {canEditQuote && draft && !selected.bundleId && !selected.procurement && <details className="pm-section pm-manual-quote"><summary>Cotação manual e envio para aprovação</summary><div className="pm-fields">
            {field('supplier','Fornecedor')}{field('quotedPrice','Preço unitário (R$)',{type:'number',min:'0.01',step:'0.01'})}{field('expectedDate','Previsão de entrega',{type:'date'})}
          </div><button type="button" disabled={busy || !online} onClick={submitQuote}>Enviar cotação para aprovação</button></details>}
          <details className="pm-section pm-responsibilities" open={!selected.buyerId}><summary>Responsáveis e atribuições</summary><div className="pm-readonly">
            {[['Solicitante',selected.requesterId,selected.requesterName],['Comprador',selected.buyerId],['Aprovador',selected.approvedBy || approvalId],['Recebimento e NF',selected.receiverId],['Destinatário',selected.recipientId],['Financeiro',selected.financeId]].map(([label,id,name]) => <div key={label}><span>{label}</span><p>{name || displayUser(id)}</p></div>)}
          </div>{manager && draft && selected.status !== 'finance_dispute' && <><div className="pm-fields pm-roles">
            {[['buyerId','Comprador'],['receiverId','Responsável pelo recebimento'],['recipientId','Destinatário'],['financeId','Responsável Financeiro']].map(([key,label]) => <label key={key} className="pm-field"><span>{label}</span><PurchaseSelect label={label} value={draft[key] || ''} options={(key === 'buyerId' ? buyerOptions : users).map(person => [person.id, person.name])} onChange={value => setField(setDraft,key,value)} /></label>)}</div>
            {selected.bundleId && <button type="button" className="pm-secondary" disabled={busy || !online} onClick={applyRolesToGroup}>Aplicar responsáveis a todos os itens</button>}
            <button type="button" className="pm-secondary" disabled={busy || !online} onClick={() => commit()}>Salvar responsáveis deste item</button>
          </>}</details>
          {db && (editBuyer || selected.procurement) && <PurchaseWorkspace key={`${companyId}-${selected.id}-${selected.procurement?.version || 0}`} db={db} appId={appId} companyId={companyId} selected={selected} records={records} products={products} suppliers={suppliers} user={user} online={online} onError={setError} onNotice={setNotice} onAward={() => setQuoteDraft(null)}/>}
          {selected.bundleId && <div className="pm-bundle"><strong>Itens desta solicitação</strong><div>{quoteItems.map(item => {
            const handoff = describeHandoff(item);
            return <button key={item.id} type="button" className={item.id === selected.id ? 'active' : ''} onClick={() => beginDetail(item)}>{item.bundleIndex}. {item.item} · {PURCHASE_STAGES[item.status]}{handoff && ` · ${handoff.owner}`}</button>;
          })}</div></div>}
          {selected.bundleId && (canEditQuote || approvalItems.length > 0) && <details key={selected.id}><summary>Preenchimento manual e aprovação por item</summary><div className="pm-quote"><div className="pm-quote-head"><div><h4>Cotação por item</h4>{canEditQuote && <p>Marque os itens que deseja enviar para aprovação.</p>}</div><strong>{money(groupQuoteTotal)}</strong></div>
            <div className="pm-quote-lines">{quoteItems.map(item => { const value = quoteValues[item.id] || {}; const editable = !item.procurement && canQuote && item.buyerId === user?.id && ['requested','quotation'].includes(item.status) && !item.approvedAt; return <div key={item.id} className="pm-quote-line"><label><input type="checkbox" checked={Boolean(value.included)} disabled={!editable} onChange={event => setQuoteLine(item.id, 'included', event.target.checked)} /> <strong>{item.bundleIndex}. {item.item}</strong> · {item.quantity} {item.unit}</label><span>{PURCHASE_STAGES[item.status]}</span><div className="pm-quote-fields"><label>Fornecedor<PurchaseAutocomplete label={`Fornecedor do item ${item.bundleIndex}`} value={value.supplier || ''} options={supplierOptions} disabled={!editable || !value.included} onChange={value => setQuoteLine(item.id, 'supplier', value)} /></label><label>Valor unitário (R$)<input type="number" min="0.01" step="0.01" value={value.quotedPrice || ''} disabled={!editable || !value.included} onChange={event => setQuoteLine(item.id, 'quotedPrice', event.target.value)} /></label><label>Previsão<input type="date" value={value.expectedDate || ''} disabled={!editable || !value.included} onChange={event => setQuoteLine(item.id, 'expectedDate', event.target.value)} /></label></div></div>; })}</div>
            <div className="pm-quote-actions">{canEditQuote && !quoteItems.every(item => item.procurement) && <button type="button" disabled={busy || !online} onClick={submitQuote}>Enviar cotação para aprovação</button>}</div>
          </div></details>}
          <details><summary>Ver as nove etapas do processo</summary><div className="pm-journey"><div className="pm-journey-head"><strong>Andamento da compra</strong><span>{['rejected','cancelled'].includes(selected.status) ? PURCHASE_STAGES[selected.status] : `Etapa ${Math.max(0,stagePosition(selected.status)) + 1} de ${TRACK_STAGES.length}`}</span></div><ol className="pm-progress">{TRACK_STAGES.map((id,index) => { const completed = (selected.history || []).some(entry => entry.stage === id) && id !== selected.status; const active = id === selected.status || (selected.status === 'exception' && id === 'received'); return <li key={id} className={active ? 'current' : completed ? 'visited' : ''}><span className="pm-step-index">{completed ? '✓' : index + 1}</span><span>{PURCHASE_STAGES[id]}</span></li>; })}</ol>{selected.status === 'exception' && <p className="pm-journey-alert">Divergência aberta: confira a mercadoria e a nota fiscal antes de seguir.</p>}{selected.status === 'finance_dispute' && <p className="pm-journey-alert">Nota fiscal devolvida para correção. O Financeiro fará uma nova conferência após a resposta do recebimento.</p>}</div></details>
          <div className="pm-section"><h4>Solicitação e destino</h4><div className="pm-readonly"><div><span>Categoria</span><p>{selected.category || 'Sem categoria'}</p></div><div><span>Especificação</span><p>{selected.specification}</p></div><div><span>Justificativa</span><p>{selected.reason}</p></div><div><span>Quantidade e unidade</span><p>{selected.quantity} {selected.unit}</p></div><div><span>Destino solicitado</span><p>{selected.destination}</p></div><div><span>Data necessária</span><p>{dateBR(selected.neededBy)}</p></div><div><span>Prioridade</span><p>{PRIORITIES[selected.priority] || 'Normal'}</p></div></div></div>
          {editBuyer && draft && !quoteOpen && selected.status !== 'finance_dispute' && <div className="pm-section"><h4>Pedido e rastreamento</h4><div className="pm-fields">{field('orderNumber','Número do pedido',{disabled:Boolean(selected.buyerConfirmedAt)})}{field('carrier','Transportadora ou retirada')}{field('trackingCode','Código ou referência de rastreamento')}</div></div>}
          {editReceiver && draft && selected.status !== 'finance_dispute' && <div className="pm-section"><h4>Recebimento e armazenagem</h4><div className="pm-fields">{field('invoiceNumber','Número da nota fiscal',{disabled:Boolean(selected.invoiceReceivedAt)})}{field('invoiceTotal','Valor total da NF (R$)',{type:'number',min:'0',step:'0.01',disabled:Boolean(selected.invoiceReceivedAt)})}{field('receivedQuantity','Quantidade conferida',{type:'number',min:'0',step:'any'})}{field('condition','Condição',{type:'select',options:[['pending','Não conferida'],['ok','Conforme'],['damaged','Avaria ou não conforme']]})}{field('lot','Lote / identificação')}{field('expiresAt','Validade, se aplicável',{type:'date'})}{field('storageAddress','Endereço físico / posição',{wide:true})}{field('destinationRecipient','Recebido no destino por',{wide:true})}{field('note','Observações e divergências',{type:'textarea',wide:true})}</div><p className="pm-hint">Informe divergência de quantidade ou avaria antes de encaminhar ao estoque. A localização física é obrigatória para armazenar.</p></div>}
          {selected.status === 'rejected' && <div className="pm-review-panel"><strong>Solicitação recusada</strong><p>{(selected.history || []).filter(entry => entry.stage === 'rejected').at(-1)?.detail || selected.note || 'Consulte o aprovador para revisar a solicitação.'}</p><small>{selected.buyerId ? 'O comprador pode revisar e reenviar para aprovação.' : 'A administração pode reabrir a solicitação e designar um comprador.'}</small></div>}
          {latestRejection && selected.status === 'quotation' && <div className="pm-review-panel"><strong>Revisão para nova aprovação</strong><p>Motivo: {latestRejection.detail || 'Não informado'}</p><small>{[['Fornecedor','supplier'],['Preço unitário','quotedPrice'],['Previsão','expectedDate']].filter(([,key]) => latestRejection[key] !== undefined && String(latestRejection[key]) !== String(selected[key] || '')).map(([label]) => label).join(', ') || 'Nenhum dado da cotação alterado'} desde a recusa.</small></div>}
          {selected.financeIssueAt > 0 && <div className="pm-review-panel"><strong>Conferência financeira da NF</strong><p><b>Não conformidade:</b> {selected.financeIssue}</p>{selected.financeResolutionAt > selected.financeIssueAt ? <p><b>Correção informada:</b> {selected.financeResolution}</p> : <small>Aguardando correção de {displayUser(selected.receiverId)}.</small>}</div>}
          {selected.status === 'delivered' && selected.financeId === user?.id && draft && <div className="pm-section pm-finance-check"><h4>Conferência da nota fiscal</h4><p>Confira a NF {selected.invoiceNumber}, os dados do pedido e os atestes. O valor cotado é {(Number(selected.quotedPrice || 0) * Number(selected.quantity || 0)).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}.</p>{field('invoiceTotal','Valor total informado na NF (R$)',{type:'number',min:'0.01',step:'0.01'})}{draft.invoiceTotal > 0 && <p className={purchaseInvoiceMatch(draft).matches ? 'pm-match-ok' : 'pm-roles-alert'}>{purchaseInvoiceMatch(draft).matches ? 'Valor da NF confere com a cotação.' : 'Valor divergente da cotação. Descreva a divergência e devolva para correção.'}</p>}{field('financeIssue','Motivo da não conformidade',{type:'textarea',wide:true,maxLength:1000})}</div>}
          {selected.status === 'finance_dispute' && selected.receiverId === user?.id && draft && <div className="pm-section pm-finance-check"><h4>Corrigir nota fiscal</h4><p>Descreva a correção e atualize o número e valor da NF, se necessário. A cotação, a aprovação e o aceite da entrega são mantidos. Só o ateste do recebimento é renovado antes da nova conferência financeira.</p>{field('invoiceNumber','Número da NF corrigida',{maxLength:80})}{field('invoiceTotal','Valor total da NF corrigida (R$)',{type:'number',min:'0.01',step:'0.01'})}{field('financeResolution','Correção realizada',{type:'textarea',wide:true,maxLength:1000})}</div>}
          {selected.invoiceTotal > 0 && selected.status !== 'delivered' && <div className="pm-invoice-summary">NF {selected.invoiceNumber}: {Number(selected.invoiceTotal).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} · {purchaseInvoiceMatch(selected).matches ? 'valor confere' : 'valor divergente'}</div>}
          <div className="pm-section"><h4>Documentos da compra</h4><p className="pm-hint">Cotação, pedido, nota fiscal e comprovantes ficam vinculados a este item e à etapa do envio.</p>{uploadAttachment && selected.status !== 'closed' && <label className="pm-upload"><FileText size={16}/>{uploading ? 'Enviando arquivo...' : selected.status === 'finance_dispute' ? 'Anexar NF corrigida' : 'Adicionar documento'}<input type="file" disabled={uploading || !online} accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={attachFile} /></label>}<div className="pm-file-list">{files.map(file => <button type="button" key={file.id} onClick={async () => {try {setError('');await downloadAttachment?.(file,selected.id);} catch (problem) {setError(problem?.message || 'Não foi possível baixar o documento.');}}}><Download size={15}/><span>{file.name}<small>{PURCHASE_STAGES[file.stage] || file.stage} · {displayUser(file.createdBy)} · {new Date(file.createdAt).toLocaleDateString('pt-BR')}</small></span></button>)}{files.length === 0 && <span>Nenhum documento anexado.</span>}</div></div>
          <div className="pm-section"><h4>Atestes do processo</h4><div className="pm-readonly">
            {[['Aprovação da cotação','approvedBy','approvedAt'],['Comprador confirmou o pedido','buyerConfirmedBy','buyerConfirmedAt'],['Mercadoria conferida','receiverConfirmedBy','receiverConfirmedAt'],['Nota fiscal recebida','invoiceReceivedBy','invoiceReceivedAt'],['Destinatário deu o aceite','recipientConfirmedBy','recipientConfirmedAt'],['Financeiro conferiu','financeConfirmedBy','financeConfirmedAt']].map(([label,by,at]) => <div key={label}><span>{label}</span><p>{selected[at] ? `${displayUser(selected[by])} · ${new Date(selected[at]).toLocaleString('pt-BR')}` : 'Pendente'}</p></div>)}
          </div></div>
          {selected.workflowVersion !== 2 && <div className="pm-legacy">Registro feito antes dos atestes por responsável. {manager && !['closed','rejected','cancelled'].includes(selected.status) && <button type="button" disabled={busy || !online} onClick={migrateLegacy}>Reabrir no novo fluxo</button>}</div>}
          {draft && selected.workflowVersion === 2 && <div className="pm-actions">
            {(manager || editBuyer || editReceiver) && selected.status !== 'finance_dispute' && <button type="button" disabled={busy || !online} onClick={() => commit()} className="pm-secondary">Salvar dados</button>}
            {(PURCHASE_NEXT[selected.status] || []).filter(stage => !['quotation','approved'].includes(stage) && (['rejected','cancelled'].includes(stage) ? manager :
              ({ requested: manager ? user?.id : '', ordered: selected.buyerId,
                in_transit: selected.buyerId, received: selected.receiverId, exception: selected.receiverId,
                stored: selected.receiverId, delivered: selected.status === 'finance_dispute' ? selected.receiverId : selected.recipientId,
                finance_dispute: selected.financeId, closed: selected.financeId })[stage] === user?.id)
            ).map(stage => <button key={stage} type="button" disabled={busy || !online} onClick={() => commit(stage)} className={['rejected','cancelled','finance_dispute'].includes(stage) ? 'pm-secondary' : 'pm-primary'}>{stage === 'closed' ? 'NF conforme · concluir' : stage === 'rejected' ? 'Recusar com motivo' : stage === 'finance_dispute' ? 'NF não conforme · devolver' : stage === 'delivered' && selected.status === 'finance_dispute' ? 'Reenviar ao Financeiro' : stage === 'quotation' && selected.status === 'rejected' ? 'Rever cotação' : stage === 'requested' ? 'Reabrir solicitação' : PURCHASE_STAGES[stage]} <ArrowRight size={15}/></button>)}
            {(['approved','ordered','received','delivered','closed'].includes(selected.status) || (PURCHASE_NEXT[selected.status] || []).some(stage => ['ordered','received','delivered','closed'].includes(stage))) && <label className="pm-ack"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} /> {(PURCHASE_NEXT[selected.status] || []).includes('closed') && selected.financeId === user?.id ? `Conferi a nota fiscal ${selected.invoiceNumber || 'pendente'}, a confirmação do comprador, o recebimento da mercadoria e o aceite do destinatário.` : selected.status === 'finance_dispute' ? 'Conferi a nota fiscal corrigida antes de reenviar ao Financeiro.' : 'Confirmo pessoalmente as informações e documentos desta etapa.'}</label>}
          </div>}
          <div className="pm-section"><h4>Linha do tempo</h4><ol className="pm-history">{[...(selected.history || [])].reverse().map((entry,index) => <li key={`${entry.at}-${index}`}><span className={`pm-chip ${stageColor(entry.stage)}`}>{PURCHASE_STAGES[entry.stage] || entry.stage}</span><strong>{entry.byName || 'Responsável'}</strong><small>{new Date(entry.at).toLocaleString('pt-BR')}</small>{entry.detail && <p>{entry.detail}</p>}</li>)}</ol></div>
          </>}
        </>}
      </div>
    </div>}
    {formOpen && createPortal(<div className="pm pm-overlay" role="presentation"><form ref={formRef} role="dialog" aria-modal="true" className="pm-modal" data-attempted={formAttempted} noValidate onSubmit={createRequest} aria-label="Nova solicitação de compra"><header><div><span>COMUNICA INTEGRA</span><h3>{duplicateSource ? 'Duplicar solicitação' : 'Nova solicitação'}</h3>{duplicateSource && <p>Origem: {duplicateSource}. Confira os itens copiados e preencha o novo prazo.</p>}</div><button type="button" aria-label="Fechar formulário" disabled={busy} onClick={() => setFormOpen(false)}><X size={20}/></button></header><div className="pg-tabs">{['Produtos','Destino e prazo','Revisão'].map((label,index)=><span key={label} aria-current={step===index+1?'step':undefined}>{index+1} · {label}</span>)}</div>
      {step===1&&<><QuickEntry products={products} today={today} generate={args=>httpsCallable(getFunctions(db.app,'us-central1'),'generateAiText')(args)} apply={({items,fields})=>{setForm(prev=>({...prev,...items[0],...fields}));setExtraItems(items.slice(1));setRequestError('')}}/>
      <FrequentItems key={scope} scope={scope} records={records} products={products} form={form} choose={id=>chooseProduct(id,setForm)}/>
      <PriceHistory item={form} records={records} products={products}/></>}
      {step===3&&<section className="pg-box"><h3>Confira antes de enviar</h3>{[form,...extraItems].map((p,i)=><p key={i}><strong>{p.quantity} {p.unit} · {p.item}</strong> — {p.specification}</p>)}<p>{form.department} → {form.destination} · {form.neededBy.split('-').reverse().join('/')} · {PRIORITIES[form.priority]}</p><p>{form.reason}</p><p>Comprador · {form.buyerId?displayUser(form.buyerId):'A definir'}</p></section>}
      <div className="pm-form-grid">
      {step===2&&<div className="pm-wide pm-request-buyer">
        {manager ? <label><span>Comprador responsável</span><PurchaseSelect label="Comprador responsável" value={form.buyerId} options={buyerOptions.map(person => [person.id,person.name])} placeholder="Selecionar comprador" onChange={value => setField(setForm,'buyerId',value)} /></label>
          : <div><span>Comprador responsável</span><strong>{form.buyerId ? displayUser(form.buyerId) : 'Aguardando atribuição'}</strong></div>}
      </div>}
      {[['category','Categoria','category'],['item','Item / produto','text'],['specification','Especificação','textarea'],['quantity','Quantidade','number'],['unit','Unidade','text'],['department','Setor solicitante','select'],['destination','Destino / local de uso','text'],['neededBy','Data necessária','date'],['reason','Justificativa','textarea'],['priority','Prioridade','priority']].filter((_,i)=>step===(i<5?1:2)).map(([name,label,type]) => <label key={name} className={type === 'textarea' ? 'pm-wide' : ''}><span>{label}</span>{name === 'item' ? <PurchaseAutocomplete label={label} value={form.item} options={productOptions} required onChange={value => chooseProduct(value,setForm)} onSelect={option => chooseProduct(option.id,setForm)} /> : type === 'textarea' ? <textarea required rows="3" maxLength="1000" value={form[name]} onChange={event => setField(setForm,name,event.target.value)} /> : ['select','category','priority'].includes(type) ? <PurchaseSelect label={label} required value={form[name]} options={type === 'select' ? [...new Set([...departments.map(dept => dept.name), 'Outro setor', form.department].filter(Boolean))].map(value => [value,value]) : type === 'category' ? [...new Set([...PURCHASE_CATEGORIES, form.category])].map(value => [value,value]) : Object.entries(PRIORITIES)} sort={type !== 'priority'} onChange={value => setField(setForm,name,value)} /> : <input required list={name==='item' ? 'pm-product-options' : undefined} type={type} min={type === 'number' ? '0.01' : undefined} step={type === 'number' ? 'any' : undefined} maxLength={type === 'text' ? 160 : undefined} value={form[name]} onChange={event => name==='item' ? chooseProduct(event.target.value,setForm) : setField(setForm,name,event.target.value)} />}</label>)}
    </div>{step===1&&<div className="pm-extra-items"><strong>Itens adicionais</strong><p>Usam o mesmo setor, destino, prazo e justificativa.</p>{extraItems.map((item,index) => <div className="pm-extra-item" key={index}><div><strong>Item {index + 2}</strong><button type="button" onClick={() => setExtraItems(previous => previous.filter((_,position) => position !== index))}>Remover</button></div><div className="pm-form-grid"><label><span>Categoria</span><PurchaseSelect label={`Categoria do item ${index + 2}`} value={item.category} options={[...new Set([...PURCHASE_CATEGORIES, item.category])].map(value => [value,value])} onChange={value => setExtraItems(previous => previous.map((entry,position) => position === index ? {...entry,category:value} : entry))} /></label>{[['item','Produto'],['specification','Especificação'],['quantity','Quantidade'],['unit','Unidade']].map(([name,label]) => <label key={name}><span>{label}</span>{name === 'item' ? <PurchaseAutocomplete label={`Produto do item ${index + 2}`} value={item.item} options={productOptions} required onChange={value => chooseExtraProduct(value,index)} onSelect={option => chooseExtraProduct(option.id,index)} /> : <input required value={item[name]} type={name === 'quantity' ? 'number' : 'text'} min={name === 'quantity' ? '0.01' : undefined} step={name === 'quantity' ? 'any' : undefined} onChange={event => { setExtraItems(previous => previous.map((entry,position) => position === index ? {...entry,[name]:event.target.value} : entry)); }} />}</label>)}</div></div>)}<button type="button" disabled={extraItems.length >= 9} onClick={() => setExtraItems(previous => [...previous,{category:'Outros',item:'',specification:'',quantity:1,unit:'un'}])}><Plus size={15}/> Adicionar item</button></div>}
    <footer>
      {requestError && <p className="pm-error pm-request-error" role="alert">{requestError}</p>}
      {step>1&&<button type="button" disabled={busy} onClick={()=>{setStep(step-1);setRequestError('')}}>Voltar</button>}
      <span><MapPin size={15}/>{draftWarning||'Um rascunho por aba · substituir ao editar'}</span>
      <button type="submit" disabled={busy || (step===3&&!online)}>{busy ? 'Salvando...' : step===3?'Enviar solicitação':step===2?'Revisar':'Continuar'}</button>
    </footer></form></div>, document.body)}
  </section>;
}
