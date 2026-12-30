import { ChevronDown, ChevronRight, Truck } from 'lucide-react';

// Display only: the parent filters permitted entries and validates every selected id.
export default function NavigationMenu({
  primarySections, fleetNavigationSections, activeTab, sidebarCollapsed,
  fleetSelected, fleetMenuOpen, onToggleFleet, onSelect,
}) {
  const renderNavigationSection = section => <section key={section.label}>{!sidebarCollapsed && <span className="mb-1 block px-3 text-[8px] font-extrabold uppercase tracking-[0.18em] text-slate-400">{section.label}</span>}<div className="space-y-1">{section.items.map(item => { const Icon = item.icon; const active = activeTab === item.id; return <button key={item.id} type="button" data-navigation-item aria-label={item.label} aria-current={active ? 'page' : undefined} title={sidebarCollapsed ? item.label : undefined} onClick={() => { onSelect(item.id); }} className={`group relative flex w-full items-center rounded-2xl transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5 text-left'} ${active ? `bg-gradient-to-r ${item.activeClass} text-white shadow-md` : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><span className={`grid shrink-0 place-items-center rounded-xl transition h-8 w-8 ${active ? 'bg-white/15 text-white' : `bg-slate-100 ${item.accent} group-hover:bg-white group-hover:shadow-sm`}`}><Icon className="h-4.5 w-4.5" /></span>{!sidebarCollapsed && <span className="min-w-0 flex-1"><strong className="block truncate text-[11px] font-extrabold">{item.label}</strong><span className={`mt-0.5 block truncate text-[8px] font-medium ${active ? 'text-white/65' : 'text-slate-400'}`}>{item.description}</span></span>}{item.badge ? <span className={`${sidebarCollapsed ? 'absolute right-1 top-1' : ''} grid min-h-5 min-w-5 place-items-center rounded-full px-1 text-[8px] font-extrabold ${active ? 'bg-white text-slate-900' : 'bg-rose-100 text-rose-700'}`}>{item.badge > 99 ? '99+' : item.badge}</span> : null}{active && !sidebarCollapsed && <ChevronRight className="h-3.5 w-3.5 text-white/70" />}</button>; })}</div></section>;
  return (
            <div className="space-y-3">
              {primarySections.map(renderNavigationSection)}
              {fleetNavigationSections.length > 0 && (
                <section>
                  <button type="button" data-navigation-item aria-label="Frotas" aria-expanded={fleetMenuOpen}
                    title={sidebarCollapsed ? 'Frotas' : undefined}
                    onClick={() => onToggleFleet()}
                    className={`group relative flex w-full items-center rounded-2xl transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5 text-left'} ${fleetSelected ? 'bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-200' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-100 text-teal-800 dark:text-teal-300"><Truck className="h-4.5 w-4.5" /></span>
                    {!sidebarCollapsed && <><span className="min-w-0 flex-1"><strong className="block truncate text-[11px] font-extrabold">Frotas</strong><span className="mt-0.5 block truncate text-[8px] font-medium text-slate-500">Operação e gestão da frota</span></span>{fleetMenuOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</>}
                  </button>
                  {fleetMenuOpen && <div className={`mt-2 space-y-3 ${sidebarCollapsed ? '' : 'ml-3 border-l border-slate-200 pl-2'}`}>{fleetNavigationSections.map(renderNavigationSection)}</div>}
                </section>
              )}
            </div>
  );
}
