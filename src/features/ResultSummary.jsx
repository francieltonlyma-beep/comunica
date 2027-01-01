export default function ResultSummary({ children, onReset }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
    <span role="status">{children}</span>
    <button type="button" className="min-h-10 rounded-lg px-3 text-blue-800 hover:underline dark:text-blue-300" onClick={onReset}>Limpar filtros</button>
  </div>;
}
