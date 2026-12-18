import { useState } from 'react';
import { payrollLabelKey } from './payrollImport.js';
import { payrollDisplayLabel } from './payrollModel.js';

export default function PayrollComparisonPicker({ fields, excluded, change }) {
  const [search, setSearch] = useState('');
  const visible = fields.filter(([key, name, group]) =>
    payrollLabelKey(payrollDisplayLabel(key, name, group)).includes(payrollLabelKey(search)));
  const count = fields.filter(([key]) => !excluded.has(key)).length;
  function toggle(keys, include) {
    const next = new Set(excluded);
    for (const key of keys) {
      if (include) next.delete(key);
      else next.add(key);
    }
    change(next);
  }
  const button = 'rounded-lg border px-3 py-2 font-semibold';
  return <details className="my-3 rounded-xl border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Selecionar rubricas para comparar · {count} de {fields.length}</summary>
    <p className="my-2">A seleção vale para a equipe e o PDF individual nesta competência enquanto a tela estiver aberta. Desmarcar retira a rubrica dos dois lados da comparação e dos totais comparados. A apuração original não muda.</p>
    <label>Pesquisar rubrica<input type="search" className="my-2 w-full rounded-lg border bg-transparent p-2" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={() => toggle(visible.map(([key]) => key), true)}>Marcar visíveis</button>
      <button type="button" className={button} onClick={() => toggle(visible.map(([key]) => key), false)}>Desmarcar visíveis</button>
      <button type="button" className={button} onClick={() => { change(null); setSearch(''); }}>Restaurar padrão</button>
    </div>
    <div className="mt-2 grid max-h-64 gap-2 overflow-auto sm:grid-cols-2">
      {!visible.length && <p>Nenhuma rubrica encontrada.</p>}
      {visible.map(([key, name, group]) => <label className="flex items-center gap-2 p-1" key={key}>
        <input type="checkbox" checked={!excluded.has(key)} onChange={e => toggle([key], e.target.checked)} />
        {payrollDisplayLabel(key, name, group)}</label>)}
    </div>
    {!count && <p role="status">Marque pelo menos uma rubrica para comparar.</p>}
  </details>;
}
