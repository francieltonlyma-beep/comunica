import {initializeApp} from 'firebase/app'
import {getFirestore,doc,getDocFromServer,setDoc,serverTimestamp} from 'firebase/firestore'
import {useState,useEffect,useMemo,useSyncExternalStore} from 'react'
import {download,root} from './peopleKit.js'
import {pdf,useTask} from './peopleData.js'
import './peopleKit.css'
const db=getFirestore(initializeApp({apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID,appId:import.meta.env.VITE_FIREBASE_APP_ID},'delivery'))
function subscribe(listener){
  window.addEventListener('hashchange',listener)
  return ()=>window.removeEventListener('hashchange',listener)
}
function currentInvite(){return location.hash}
export default function Delivery(){
  const hash=useSyncExternalStore(subscribe,currentInvite)
  return <Invitation key={hash} hash={hash}/>
}
function Invitation({hash}){
  const ref=useMemo(()=>{
    const [company,id]=hash.slice(1).split('/')
    return /^[a-zA-Z0-9_-]+$/.test(company)&&/^[a-f0-9-]{72}$/.test(id)?doc(db,...root(company),'peopleShares',id):null
  },[hash])
  const [row,set]=useState(null)
  const task=useTask()
  useEffect(()=>{
    if(ref)getDocFromServer(ref).then(s=>set(s.data()||false)).catch(()=>set(false))
  },[ref])
  return <main id="main-content" className="mx-auto max-w-2xl p-4"><div className="pk">
    <h3>Comunica · Entrega individual</h3>
    {!ref||row===false?<p>Link inválido, revogado, expirado ou indisponível.</p>:!row?<p>Consultando convite…</p>:task.message?<p role="status">{task.message}</p>:<>
      <h3>{row.title}</h3><p className="whitespace-pre-wrap">{row.body}</p>
      {row.file&&<button onClick={()=>download(row.file,'conferencia.pdf')}>Baixar PDF da empresa</button>}
      <p>Confira a origem deste pedido. Só envie o conteúdo combinado com a empresa. Não informe senhas. É permitida uma única resposta.</p>
      <form className="stack" onSubmit={e=>{
        e.preventDefault()
        const form=e.currentTarget
        task.run(async()=>{
          const body=form.elements.body.value.trim()
          const file=row.kind==='Entrevista'?null:await pdf(form.elements.pdf.files[0])
          if(!body||(!file&&row.kind!=='Entrevista'))throw Error('Complete os campos antes de enviar.')
          await setDoc(doc(ref,'returns','single'),{body,file,at:serverTimestamp()})
          return 'Resposta registrada. Você pode fechar esta janela.'
        })
      }}>
        <label>{row.kind==='Entrevista'?'Respostas numeradas':'Identificação e observações'}<textarea required name="body" maxLength={6000} rows={7}/></label>
        {row.kind!=='Entrevista'&&<label>PDF único de até 700 KB<input name="pdf" type="file" required accept="application/pdf"/></label>}
        <button className="cta" disabled={task.busy}>Enviar resposta</button>
        {task.error&&<p role="alert">Confira o PDF e a conexão. Links expirados, revogados ou já respondidos não permitem envio.</p>}
      </form>
    </>}
  </div></main>
}