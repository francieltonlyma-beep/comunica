import React from 'react';

const formatBytes = value => {
  const bytes = Number(value || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};

export default function PlatformStorageUsage({inventory, companies}) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <h3 className="text-base font-extrabold text-slate-900">Armazenamento de arquivos</h3>
    <p className="mt-1 text-xs text-slate-500">Inventário diário do bucket do Firebase Storage, incluindo todos os módulos. Não inclui Firestore, tráfego, versões antigas ou exclusão reversível; não é uma estimativa de cobrança.</p>
    {!inventory?.generatedAt ? <p className="mt-4 text-xs text-slate-500">Aguardando o primeiro inventário diário.</p> : <>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <div><span className="block text-xs text-slate-500">Total de arquivos ativos</span><strong className="text-2xl text-slate-900">{formatBytes(inventory.total?.bytes)}</strong></div>
        <div><span className="block text-xs text-slate-500">Quantidade</span><strong>{Number(inventory.total?.files || 0).toLocaleString('pt-BR')}</strong></div>
        <div><span className="block text-xs text-slate-500">Anexos expirados removidos na última rotina</span><strong>{inventory.removed || 0}</strong></div>
      </div>
      {inventory.removalFailures > 0 && <p role="alert" className="mt-3 text-xs text-amber-700">{inventory.removalFailures} exclusões pendentes de nova tentativa.</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[[ 'Por empresa', inventory.companies || [], entry => companies.find(company => company.id === entry.companyId)?.name || (entry.companyId === 'sem-empresa' ? 'Sem empresa identificada' : entry.companyId)], ['Por módulo', inventory.modules || [], entry => entry.module]].map(([title, entries, getLabel]) => <div key={title}>
          <h4 className="mb-2 font-bold text-sm">{title}</h4>
          {[...entries].sort((a, b) => b.bytes - a.bytes).map(entry => <div key={entry.companyId || entry.module} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-xs"><span>{getLabel(entry)}</span><strong>{formatBytes(entry.bytes)}</strong>{entry.modules?.length > 0 && <details className="basis-full text-slate-500"><summary className="cursor-pointer">Detalhar módulos</summary>{entry.modules.map(module => <div key={module.module} className="flex justify-between py-1"><span>{module.module}</span><span>{formatBytes(module.bytes)}</span></div>)}</details>}</div>)}
        </div>)}
      </div>
      <p className="mt-3 text-xs text-slate-500">Atualizado em {new Date(inventory.generatedAt).toLocaleString('pt-BR')} · sem teto por empresa.</p>
    </>}
  </section>;
}
