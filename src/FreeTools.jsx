import {useState} from 'react'
import {dimension, rotation} from './workforce.js'

const tools=[
  ['Gerador de escalas',['Pessoas','Dias de trabalho','Dias de folga','Dias na grade','Mínimo diário'],[6,5,2,14,4]],
  ['Banco de horas',['Saldo anterior (min)','Horas trabalhadas','Horas previstas','Minutos compensados'],[0,44,40,60]],
  ['Custo de funcionário',['Salário mensal (R$)','Benefícios (R$)','Encargos sobre salário (%)','Provisões mensais (R$)'],[2800,450,25,300]],
  ['Dimensionar equipe',['Atendimentos na faixa','Minutos por atendimento','Duração da faixa (min)','Tempo produtivo (%)'],[120,4,120,80]],
  ['Descrição de cargo',['Cargo','Setor','Objetivo','Atividades (uma por linha)','Requisitos'],['Operador de caixa','Frente de loja','Garantir um atendimento ágil e preciso','Registrar compras\nConferir pagamentos','Organização e atenção']],
  ['Absenteísmo e turnover',['Horas previstas','Horas ausentes','Admissões','Desligamentos','Equipe média'],[1600,48,2,1,10]]
]
const money=value=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
function Result({type,values}) {
  if(values.some(x=>!String(x).trim())) return <p>Preencha todos os campos.</p>
  if(type===4) return <div className="whitespace-pre-wrap break-words">{values[0]} · {values[1]}{'\n\n'}Missão do cargo{'\n'}{values[2]}{'\n\n'}Responsabilidades{'\n'}{values[3].split('\n').filter(Boolean).map(x=>'• '+x).join('\n')}{'\n\n'}Requisitos{'\n'}{values[4]}</div>
  const nums=values.map(Number)
  const [a,b,c,d,e]=nums
  if(nums.some((n,i)=>!Number.isFinite(n)||Math.abs(n)>1e8||(n<0&&!(type===1&&i===0)))) return <p>Confira os valores informados.</p>
  if(type===0){
    if(nums.some(n=>!Number.isInteger(n)||n<1)||a>100||d>31||b+c>90) return <p>Use inteiros positivos, até 100 pessoas, 31 dias e ciclos de até 90 dias.</p>
    const grid=rotation(a,b,c,d)
    const counts=grid[0].map((_,i)=>grid.filter(person=>person[i]).length)
    return <><p>Ciclo {b}×{c} · {counts.filter(n=>n<e).length} dia(s) abaixo do mínimo. T = trabalho, F = folga.</p>
      <div className="mt-4 max-h-96 overflow-auto"><table className="text-center text-xs"><thead><tr><th>Pessoa</th>{counts.map((_,i)=><th className="p-2" key={i}>{i+1}</th>)}</tr></thead>
      <tbody>{grid.map((row,i)=><tr key={i}><th>{i+1}</th>{row.map((work,j)=><td key={j} className={work?'bg-teal-100 p-2 text-teal-950':'bg-slate-100 p-2 text-slate-500'}>{work?'T':'F'}</td>)}</tr>)}
      <tr><th>Total</th>{counts.map((n,i)=><td className={n<e?'bg-red-200 text-red-900':'font-bold'} key={i}>{n}</td>)}</tr></tbody></table></div></>
  }
  if(type===1){
    const min=Math.round(a+(b-c)*60-d)
    return <p>Saldo {min<0?'−':'+'}{Math.floor(Math.abs(min)/60)}h {Math.abs(min)%60}min · Informe horas decimais e desconte apenas compensações ainda não contabilizadas.</p>
  }
  if(type===2) return <p>{money(a+b+a*c/100+d)} por mês, incluindo {money(a*c/100)} de encargos estimados. Ajuste os percentuais e provisões à empresa.</p>
  if(type===3) return b&&c&&d&&d<=100 ? <p>{dimension(a,b,c,d)} pessoa(s) na faixa · {a*b} minutos de demanda para {Number((c*d/100).toFixed(2))} minutos úteis por pessoa. Pressupõe demanda uniforme.</p> : <p>Informe tempos positivos e produtividade entre 1 e 100%.</p>
  return a&&e&&b<=a&&Number.isInteger(c)&&Number.isInteger(d) ? <p>Absenteísmo {(100*b/a).toFixed(2)}% das horas previstas · Turnover {(50*(c+d)/e).toFixed(2)}% pela média de admissões e desligamentos dividida pela equipe média.</p> : <p>Confira as horas, movimentações e equipe média. Use o mesmo período.</p>
}

export default function FreeTools(){
  const initial=Number(new URLSearchParams(window.location.search).get('tipo'))
  const [type,setType]=useState(tools[initial]?initial:0)
  const [data,setData]=useState(()=>tools.map(tool=>tool[2]))
  return <main id="main-content" className="min-h-screen bg-slate-100 pb-16 text-slate-900">
    <header className="bg-slate-950 px-5 py-10 text-white"><div className="mx-auto max-w-5xl"><a href="/" className="font-bold text-cyan-300">Comunica · Entrar</a>
    <h1 className="mt-5 text-3xl font-bold">Ferramentas gratuitas de RH</h1><p className="mt-2 text-slate-300">Simulações locais com exemplos editáveis. Os dados ficam nesta tela.</p></div></header>
    <div className="mx-auto grid max-w-5xl gap-5 p-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav className="flex flex-col gap-1 print:hidden">{tools.map(([name],i)=><button key={name} aria-pressed={type===i} className={type===i?'rounded-xl bg-blue-800 p-3 text-left text-white':'rounded-xl bg-white p-3 text-left hover:bg-blue-50'} onClick={()=>setType(i)}>{name}</button>)}</nav>
      <section className="min-w-0 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold">{tools[type][0]}</h2>
        <div className="my-5 grid gap-3 sm:grid-cols-2">{tools[type][1].map((name,i)=>{
          const Input=type===4?'textarea':'input'
          return <label className="grid gap-1 text-sm" key={name}>{name}<Input type={type===4?undefined:'number'} step="any" className="w-full rounded-lg border border-slate-300 p-3" value={data[type][i]} onChange={event=>setData(data.map((row,k)=>k!==type?row:row.map((v,j)=>i===j?event.target.value:v)))}/></label>
        })}</div>
        <div aria-live="polite" className="rounded-xl bg-cyan-50 p-4 text-cyan-950"><Result type={type} values={data[type]}/></div>
        <div className="mt-5 flex flex-wrap gap-4 print:hidden"><button className="font-bold text-blue-800" onClick={()=>window.print()}>Imprimir ou salvar PDF</button><a href="https://ig.me/m/comunica.info.web" target="_blank" rel="noopener noreferrer" className="rounded-lg bg-blue-800 px-4 py-2 text-white">Solicitar demonstração pelo Instagram</a><a href="/#fale-conosco" className="self-center text-sm font-bold text-blue-800 underline">Outras formas de contato</a></div>
      </section>
    </div>
  </main>
}
