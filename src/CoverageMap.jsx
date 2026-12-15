import {useState} from 'react'
import {coverageRows,missingHours} from './workforce.js'

export default function CoverageMap({days,departments,onChoose}) {
  const [open,setOpen]=useState(false)
  const [extra,setExtra]=useState(0)
  const [critical,setCritical]=useState(false)
  const rows=open ? coverageRows(days,extra) : []
  const visible=rows.filter(row=>!critical || row.uncertain || row.difference<0)
  return <details className="my-3 rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-900" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold">Mapa de cobertura e simulação por horário</summary>
    {open && <>
      <p className="my-3">Demanda do setor por faixa. Simule mudanças no mínimo sem alterar a escala. Saldo positivo indica pessoas acima do mínimo.</p>
      <div className="flex flex-wrap items-center gap-4">
        <label>Variação por faixa <select className="rounded border p-2" value={extra} onChange={e=>setExtra(Number(e.target.value))}>{Array.from({length:21},(_,i)=><option key={i} value={i-10}>{i-10}</option>)}</select></label>
        <label><input type="checkbox" checked={critical} onChange={e=>setCritical(e.target.checked)}/> Apenas déficits e incertezas</label>
        <a className="text-blue-800 underline" href="/ferramentas?tipo=3" target="_blank" rel="noreferrer">Dimensionar equipe</a>
      </div>
      {!rows.length ? <p>Sem faixas para comparar. Confira os horários e mínimos de cobertura.</p> : <>
        <p role="status" className="my-3 font-bold">Horas-pessoa descobertas nas faixas conhecidas · Atual {missingHours(coverageRows(days)).toFixed(1)} h · Simulação {missingHours(rows).toFixed(1)} h</p>
        <div className="max-h-72 overflow-auto"><table className="w-full whitespace-nowrap text-left text-xs">
          <thead className="sticky top-0 bg-slate-100"><tr>{['Dia','Setor','Faixa','Mínimo simulado','Disponíveis','Saldo'].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead>
          <tbody>{visible.map((row,i)=><tr key={i} className="border-b">
            <td className="p-2"><button type="button" className="font-bold text-blue-800 underline" onClick={()=>onChoose(row.date)}>{row.date.split('-').reverse().join('/')}</button></td>
            <td>{departments.find(d=>d.id===row.department)?.name || row.department}</td>
            <td>{row.start} – {row.end}</td><td>{row.target}</td><td>{row.available}</td>
            <td className={row.uncertain?'text-amber-800':row.difference<0?'text-red-700':row.difference?'text-blue-700':'text-green-700'}>{row.uncertain?'Conferir':row.difference>0?'+'+row.difference:row.difference||'Atendido'}</td>
          </tr>)}</tbody>
        </table>{!visible.length && <p>Sem pendências neste cenário.</p>}</div>
      </>}
    </>}
  </details>
}
