import ExternalDesk from './ExternalDesk.jsx';
import {useEffect,useState} from 'react';
import {collection,doc,onSnapshot,orderBy,query,runTransaction,serverTimestamp} from 'firebase/firestore';

const transitions={
  'Preparação':['Enviada'],
  'Enviada':['Devolvida'],
  'Devolvida':['Correção solicitada','Aprovada'],
  'Correção solicitada':['Enviada'],
  'Aprovada':['Reaberta'],
  'Reaberta':['Enviada']
};

export default function AccountingDesk({db,company,uid,month,savedCount,records}){
  const [rows,setRows]=useState(null);
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const path=['artifacts','comunica-salvador','public','data','companies',company,'accountingRounds',month];
  useEffect(()=>{
    const entries=collection(db,'artifacts','comunica-salvador','public','data','companies',company,'accountingRounds',month,'history');
    return onSnapshot(query(entries,orderBy('revision','desc')),snapshot=>setRows(snapshot.docs.map(d=>d.data())),()=>{setRows(null);setError('Histórico indisponível. Confira o acesso à folha.');});
  },[db,company,month]);
  const current=rows?.[0];
  const stage=current?.stage||'Preparação';
  const signature=JSON.stringify(Object.values(records).filter(r=>r.month===month&&!r.removed).map(r=>[r.person,r.revision]).sort());
  const changed=current && current.signature!==signature;
  async function advance(next){
    setError('');
    if(!note.trim())return setError('Informe o protocolo, a conferência ou o motivo da mudança.');
    if(next==='Enviada'&&!savedCount)return setError('Salve ao menos uma apuração antes de registrar o envio.');
    if(next==='Aprovada'&&changed)return setError('Apurações alteradas. Registre a correção e faça um novo envio.');
    setBusy(true);
    try{
      const ref=doc(db,...path);
      await runTransaction(db,async tx=>{
        const previous=await tx.get(ref);
        if((previous.data()?.revision||0)!==(current?.revision||0))throw Error('stale');
        const revision=(current?.revision||0)+1;
        const data={stage:next,revision,note:note.trim(),updatedBy:uid,updatedAt:serverTimestamp(),count:savedCount,signature:next==='Enviada'?signature:current.signature};
        tx.set(ref,data);
        tx.set(doc(ref,'history',String(revision)),data);
      });
      setNote('');
    }catch(err){setError(err.message==='stale'?'Histórico atualizado por outra pessoa. Revise antes de continuar.':'Não foi possível registrar a etapa. Verifique a conexão e as permissões.');}
    finally{setBusy(false);}
  }
  return <details className="rounded-2xl border border-blue-200 bg-white p-4 text-sm text-slate-900">
    <summary className="cursor-pointer font-bold">Central da Contabilidade · {month.split('-').reverse().join('/')} · {rows?stage:'Consultando…'}</summary>
    <p className="my-3">{savedCount} apurações salvas. Exporte a planilha acima e registre o envio feito pelo canal da empresa. Na devolução, confira as rubricas antes de aprovar. O registro é interno e não dispara mensagens nem bloqueia edições.</p>
    {changed&&<p role="alert" className="mb-3 font-bold text-amber-800">A folha mudou desde o envio. A versão atual precisa de nova conferência.</p>}
    {rows&&<><label className="block font-semibold">Protocolo ou observação
      <input className="my-2 block w-full rounded-lg border p-2" disabled={busy} value={note} maxLength={700} onChange={e=>setNote(e.target.value)} placeholder="Ex. Protocolo do envio ou rubricas para corrigir"/>
    </label>
    <div className="flex flex-wrap gap-2">{transitions[stage].map(next=><button type="button" key={next} disabled={busy} className="rounded-lg bg-blue-900 px-3 py-2 font-bold text-white" onClick={()=>advance(next)}>{({'Enviada':'Registrar envio','Devolvida':'Registrar devolução','Correção solicitada':'Solicitar correção interna','Aprovada':'Aprovar conferência','Reaberta':'Reabrir conferência'})[next]}</button>)}</div></>}
    {error&&<p role="alert" className="mt-2 text-red-700">{error}</p>}
    <ExternalDesk db={db} company={company} uid={uid} kind="Contabilidade" scope={month}/>
    <ol className="mt-3 max-h-60 overflow-auto">{rows?.map(item=><li key={item.revision} className="break-words border-t py-2"><strong>#{item.revision} · {item.stage}</strong> · {item.updatedAt?.toDate().toLocaleString('pt-BR')} · {item.count} apurações<p>{item.note}</p></li>)}</ol>
  </details>;
}
