import { CheckCircle2, LoaderCircle } from 'lucide-react';

type Notification = { message: string; type: string };
type CloudActivity = { count: number; label?: string };

export const NotificationToast = ({ notification }: { notification: Notification | null }) => {
  if (!notification) return null;
  const isError = notification.type === 'error';
  return (
    <div role="status" aria-live="polite" className={`fixed top-4 right-4 z-[10001] max-w-sm rounded-xl border px-4 py-3 shadow-xl flex items-center gap-2 text-xs font-semibold animate-in slide-in-from-top-3 duration-300 ${isError ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-900 border-slate-700 text-white'}`}>
      <CheckCircle2 className={`h-4 w-4 flex-shrink-0 ${isError ? 'text-rose-500' : 'text-emerald-400'}`} />
      <span>{notification.message}</span>
    </div>
  );
};
export const CloudActivityIndicator = ({ activity }: { activity: CloudActivity | null }) => {
  if (!activity?.count) return null;
  return (
    <div role="status" aria-live="polite" className="fixed left-1/2 top-3 z-[10002] -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-full border border-blue-200 bg-white/95 px-4 py-2 text-[11px] font-bold text-slate-700 shadow-xl backdrop-blur">
        <LoaderCircle className="h-4 w-4 animate-spin text-blue-600" />
        <span>{activity.label || 'Processando na nuvem...'}</span>
      </div>
      <span className="absolute -bottom-0.5 left-3 right-3 h-0.5 overflow-hidden rounded-full bg-blue-100"><span className="block h-full w-1/2 animate-pulse rounded-full bg-blue-600" /></span>
    </div>
  );
};
export const EnvironmentBadge = ({ isStaging }: { isStaging: boolean }) => isStaging ? (
  <div className="fixed left-1/2 top-[max(.5rem,env(safe-area-inset-top))] z-[10050] -translate-x-1/2 rounded-full border border-amber-200 bg-amber-300 px-3 py-1 text-[9px] font-black uppercase tracking-[.16em] text-amber-950 shadow-lg">
    Ambiente de homologação
  </div>
) : null;
export const ModuleLoading = ({ label }: { label: string }) => <section className="grid min-h-52 place-items-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm" role="status" aria-live="polite"><div><LoaderCircle className="mx-auto h-6 w-6 animate-spin text-blue-700" /><strong className="mt-3 block text-sm text-slate-800">Carregando {label}</strong><span className="mt-1 block text-xs text-slate-500">Você pode continuar usando o menu normalmente.</span></div></section>;
