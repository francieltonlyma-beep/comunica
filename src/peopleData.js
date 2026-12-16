import {useState,useEffect} from 'react'
import {collection,onSnapshot,query,where,serverTimestamp,addDoc,updateDoc,doc,Bytes} from 'firebase/firestore'
import {root,readPDF} from './peopleKit.js'
export function useRows({db,company},path,field='',value=''){
  const [state,set]=useState({})
  const key=JSON.stringify([company,path,field,value])
  useEffect(()=>{
    if(!path)return
    const ref=collection(db,...root(company),path)
    return onSnapshot(field?query(ref,where(field,'==',value)):ref,s=>set({key,rows:s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(b.at?.seconds||0)-(a.at?.seconds||0))}),()=>set({key,error:'Sem acesso ou conexão. Confira as permissões.'}))
  },[db,company,path,field,value,key])
  return state.key===key?state:{}
}
export function useTask(){
  const [state,set]=useState({})
  async function run(job){
    if(state.busy)return
    set({busy:true})
    try{set({message:await job()||'Registro salvo.'})}catch(e){set({error:e.code?'Não foi possível salvar. Confira permissões e conexão.':e.message})}
  }
  return {...state,run}
}
export const create=(ctx,path,data)=>addDoc(collection(ctx.db,...root(ctx.company),path),{...data,at:serverTimestamp(),author:ctx.uid})
export const change=(ctx,path,id,data)=>updateDoc(doc(ctx.db,...root(ctx.company),path,id),data)
export async function pdf(file){
  const bytes=await readPDF(file)
  return bytes?Bytes.fromUint8Array(bytes):null
}