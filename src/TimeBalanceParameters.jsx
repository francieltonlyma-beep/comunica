import { useState } from 'react';
import { timeBalanceModes } from './timeBalanceTreatment.js';

export default function TimeBalanceParameters({ month, treatment, busy, onSave }) {
  const [mode, setMode] = useState(treatment.mode || 'unclassified');
  return <form className="my-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-3" onSubmit={event => {
    event.preventDefault();
    if (mode !== treatment.mode) onSave(mode);
  }}>
    <h4 className="text-sm font-bold">Parâmetros do ponto deste colaborador</h4>
    <p className="text-sm text-slate-600">Defina como ler o saldo a partir de {month.split('-').reverse().join('/')}. Meses fechados não são alterados.</p>
    <label className="text-sm font-semibold">Tratamento do saldo
      <select className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 sm:w-72" disabled={busy} value={mode} onChange={event => setMode(event.target.value)}>
        {Object.entries(timeBalanceModes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <button type="submit" disabled={busy || mode === treatment.mode} className="justify-self-start rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Salvar tratamento</button>
  </form>;
}
