import { Activity, Edit2, Lock, Plus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';

// Render helpers preserve the parent workspace state, guards and element keys.
export function renderProductivity({
  TextoComEmojis,
  canAccessProductivity,
  canManageAllProductivity,
  currentUser,
  formatDate,
  handleDeleteProductivity,
  handleEditProductivity,
  prodFilterAuthor,
  prodFilterDescription,
  prodFilterEnd,
  prodFilterGroup,
  prodFilterStart,
  productivityAuthors,
  productivityLogs,
  setNewProdLog,
  setProdFilterAuthor,
  setProdFilterDescription,
  setProdFilterEnd,
  setProdFilterGroup,
  setProdFilterStart,
  setShowProdModal,
  visibleProductivityLogs
}) {
  return (canAccessProductivity ? (
            <div data-tour="productivity" className="flex flex-col gap-6 animate-in fade-in duration-300">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                    <Activity className="h-5 w-5 text-slate-700" /> Controle de Produtividade (Produção)
                  </h3>
                  <p className="text-slate-500 text-xs mt-1">Acompanhe e registre a quantidade de itens produzidos por grupo.</p>
                </div>
                <button
                  onClick={() => {
                    setNewProdLog(prev => ({ ...prev, group: currentUser.prodGroup || 'Máquina 1' }));
                    setShowProdModal(true);
                  }}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center gap-1.5 shadow transition-all whitespace-nowrap"
                  type="button"
                >
                  <Plus className="h-4 w-4" /> Registrar Produção
                </button>
              </div>

              {canAccessProductivity && (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-end gap-4">
                  <div className="w-full sm:w-auto">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Data Inicial</label>
                    <input
                      type="date"
                      lang="pt-BR"
                      value={prodFilterStart}
                      onChange={(e) => setProdFilterStart(e.target.value)}
                      className="px-3 py-2 w-full rounded-xl border border-slate-200 text-xs focus:outline-none"
                    />
                    <span className="mt-1 block text-[9px] font-semibold text-slate-400">{formatDate(prodFilterStart)}</span>
                  </div>
                  <div className="w-full sm:w-auto">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Data Final</label>
                    <input
                      type="date"
                      lang="pt-BR"
                      value={prodFilterEnd}
                      onChange={(e) => setProdFilterEnd(e.target.value)}
                      className="px-3 py-2 w-full rounded-xl border border-slate-200 text-xs focus:outline-none"
                    />
                    <span className="mt-1 block text-[9px] font-semibold text-slate-400">{formatDate(prodFilterEnd)}</span>
                  </div>
                  <div className="w-full sm:w-auto">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Grupo de Produção</label>
                    <select
                      value={prodFilterGroup}
                      onChange={(e) => setProdFilterGroup(e.target.value)}
                      className="px-3 py-2 w-full rounded-xl border border-slate-200 text-xs focus:outline-none"
                    >
                      <option value="Todos">Todos os Grupos</option>
                      <option value="Máquina 1">Máquina 1</option>
                      <option value="Máquina 2">Máquina 2</option>
                      <option value="Laje">Laje</option>
                      <option value="Mourão">Mourão</option>
                    </select>
                  </div>
                  <div className="w-full sm:flex-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Descrição do produto</label>
                    <input
                      type="search"
                      value={prodFilterDescription}
                      onChange={(e) => setProdFilterDescription(e.target.value)}
                      placeholder="Buscar produto ou observação..."
                      className="px-3 py-2 w-full rounded-xl border border-slate-200 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="w-full sm:w-auto">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Colaborador</label>
                    <select value={prodFilterAuthor} onChange={(e) => setProdFilterAuthor(e.target.value)} className="px-3 py-2 w-full rounded-xl border border-slate-200 text-xs focus:outline-none">
                      <option value="Todos">Todos</option>
                      {productivityAuthors.map(author => <option key={author} value={author}>{author}</option>)}
                    </select>
                  </div>
                  {(() => {
                    const filteredLogs = visibleProductivityLogs;
                    const totalProduced = filteredLogs.reduce((acc, log) => acc + log.quantity, 0);
                    const totalDefects = filteredLogs.reduce((acc, log) => acc + (log.defects || 0), 0);
                    const qualityIndex = totalProduced > 0 ? Number((((totalProduced - totalDefects) / totalProduced) * 100).toFixed(1)) : null;

                    // Cálculo de Tendência (Comparando com período anterior)
                    const startD = new Date(prodFilterStart);
                    const endD = new Date(prodFilterEnd);
                    const diffDays = Math.ceil(Math.abs(endD - startD) / (1000 * 60 * 60 * 24)) + 1;

                    const prevEndD = new Date(startD);
                    prevEndD.setDate(prevEndD.getDate() - 1);
                    const prevStartD = new Date(prevEndD);
                    prevStartD.setDate(prevStartD.getDate() - diffDays + 1);

                    const prevStartStr = prevStartD.toISOString().split('T')[0];
                    const prevEndStr = prevEndD.toISOString().split('T')[0];

                    const prevLogs = productivityLogs.filter(log => log.date >= prevStartStr && log.date <= prevEndStr && (prodFilterGroup === 'Todos' || log.group === prodFilterGroup));
                    const prevTotal = prevLogs.reduce((acc, log) => acc + log.quantity, 0);

                    let trendPct = 0;
                    if (prevTotal > 0) trendPct = (((totalProduced - prevTotal) / prevTotal) * 100).toFixed(1);
                    else if (totalProduced > 0) trendPct = 100;

                    return (

                      <div className="bg-blue-900 text-white p-3 rounded-xl flex-1 flex flex-col justify-center shadow-inner gap-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider">Total Produzido:</span>
                          <div className="flex items-center gap-2">
                            <span className="text-2xl font-black">{totalProduced}</span>
                            {trendPct !== 0 && (
                              <span className={`flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded ${trendPct > 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`} title={`Comparado aos ${diffDays} dias anteriores (${prevTotal} un)`}>
                                {trendPct > 0 ? <TrendingUp className="w-3 h-3 mr-0.5"/> : <TrendingDown className="w-3 h-3 mr-0.5"/>}
                                {trendPct > 0 ? '+' : ''}{trendPct}%
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-blue-800 pt-1 mt-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200">Qualidade:</span>
                          <span className={`text-sm font-black ${qualityIndex === null ? 'text-blue-100' : qualityIndex >= 95 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {qualityIndex === null ? '—' : `${qualityIndex}%`} <span className="text-[9px] font-normal text-blue-300">{qualityIndex === null ? '(sem produção no período)' : `(${totalDefects} perdas)`}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleProductivityLogs.map(log => (
                  <div key={log.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-4 flex flex-col gap-2 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="bg-slate-100 text-slate-800 text-[10px] font-extrabold px-2 py-0.5 rounded border border-slate-250">
                          {log.group}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">{log.displayDate}</span>
                      </div>

                      <div className="flex items-end gap-2 my-2">
                        <span className="text-3xl font-black text-slate-800 leading-none">{log.quantity}</span>
                        <span className="text-xs font-bold text-slate-500 mb-1">itens</span>
                        {log.defects > 0 && (
                          <span className="ml-auto text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-100 px-2 py-1 rounded-lg">
                            -{log.defects} refugo
                          </span>
                        )}
                      </div>

                      {log.notes && (
                        <p className="text-slate-600 text-xs italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                          "<TextoComEmojis texto={log.notes} />"
                        </p>
                      )}

                      {log.productDescription && (
                        <p className="text-slate-700 text-xs font-bold">Produto: <span className="font-medium">{log.productDescription}</span></p>
                      )}

                      {log.image && (
                        <div className="mt-2 rounded-xl overflow-hidden h-32 bg-slate-50 border border-slate-200">
                          <img src={log.image} alt="Produção" className="w-full h-full object-cover hover:scale-105 transition-transform" />
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Por: <strong className="text-slate-700">{log.authorName}</strong></span>
                      {canManageAllProductivity && (
                        <div className="flex gap-2">
                          <button onClick={() => handleEditProductivity(log)} className="text-slate-400 hover:text-blue-600 p-1 transition-colors" title="Editar Registro">
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDeleteProductivity(log.id)} className="text-rose-500 hover:text-rose-700 p-1 transition-colors" title="Excluir Registro">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {visibleProductivityLogs.length === 0 && (
                  <div className="col-span-full bg-white p-12 text-center rounded-2xl border border-slate-200 text-slate-400 italic text-xs">
                    Nenhum registro de produtividade encontrado para os filtros atuais.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
              <Lock className="mx-auto h-8 w-8 text-slate-300" />
              <h3 className="mt-3 text-sm font-extrabold text-slate-800">Acesso restrito à Produção</h3>
              <p className="mt-1 text-xs text-slate-500">Esta área está disponível para colaboradores vinculados a grupos de produção, Encarregado de Produção e administradores.</p>
            </div>
          ));
}
