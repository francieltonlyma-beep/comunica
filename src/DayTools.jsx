import {useState} from 'react'

const button='rounded-lg border px-3 py-2 font-semibold hover:underline'
function Device({registered,enable}) {
  const [result,set]=useState('')
  async function check(){
    set('Verificando…')
    if(!navigator.onLine)return set('Aparelho offline. Reconecte e confira novamente.')
    if(!('Notification' in window)||!navigator.serviceWorker)return set('Este navegador não oferece notificações Web.')
    if(Notification.permission!=='granted')return set(Notification.permission==='denied'?'Permissão bloqueada nas configurações do navegador.':'Ative as notificações para autorizar este aparelho.')
    try{
      const worker=await navigator.serviceWorker.getRegistration()
      const sub=await worker?.pushManager?.getSubscription()
      set(!sub|| (sub.expirationTime && sub.expirationTime<=Date.now())?'Inscrição ausente ou expirada. Reconecte este aparelho.':
        registered?'Inscrição ativa e registro localizado no perfil. A entrega com a tela bloqueada depende do aparelho.':'Inscrição ativa, mas o registro no perfil ainda não foi confirmado. Reconecte e verifique novamente.')
    }catch{set('Falha ao verificar a inscrição. Confira as permissões do navegador.')}
  }
  return <div className="space-y-2"><button className={button} onClick={check}>Verificar notificações</button>{' '}
    <button className={button} onClick={async()=>{set('');await enable()}}>Ativar ou reconectar</button>
    <p role="status">{result}</p></div>
}

export default function DayTools({demo,setup,steps,access,device,tour}){
  const [index,select]=useState(0)
  const step=steps[index]||steps[0]
  return <div className="space-y-2 text-sm">
    {demo && step && <section className="rounded-2xl bg-indigo-950 p-4 text-white">
      <strong>Demonstração guiada · {steps.indexOf(step)+1} de {steps.length}</strong>
      <p className="my-2">{step[1]}</p><div className="flex flex-wrap gap-2">
      <button className={button} onClick={step[2]}>Explorar {step[0]} ↗</button>
      <button className={button} onClick={()=>select((steps.indexOf(step)+1)%steps.length)}>{step===steps.at(-1)?'Recomeçar':'Próximo exemplo'}</button>
      <button className={button} onClick={tour}>Tour da plataforma</button></div></section>}
    {setup.length>0 && !demo && <details className="rounded-xl border p-3">
      <summary className="cursor-pointer font-bold">Implantação · {setup.filter(s=>s[1]).length} de {setup.length} etapas com cadastro</summary>
      <ol className="mt-2 space-y-2">{setup.map(([name,count,go],i)=><li key={name}>
        <button className={button} onClick={go}>{i+1}. {name} · {count||'Começar'} ↗</button></li>)}</ol>
      <p className="mt-2">Confira os vínculos e as regras de cada setor antes de publicar a escala.</p></details>}
    <details className="rounded-xl border p-3"><summary className="cursor-pointer font-semibold">Meus acessos e notificações</summary>
      <ul className="my-3">{access.map(([name,status])=><li key={name}><strong>{name}</strong> · {status}</li>)}</ul>
      {device && <Device {...device}/>}</details>
  </div>
}
