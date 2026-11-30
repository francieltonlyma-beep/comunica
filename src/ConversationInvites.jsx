import { useId, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';

export default function ConversationInvites({ functionsClient, companyId, threadId, completed }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [invites, setInvites] = useState([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [whatsappPhone, setWhatsAppPhone] = useState('');
  const [approvalId, setApprovalId] = useState('');

  const request = async (action, inviteId, fields = {}) => {
    setBusy(true);
    setFeedback('');
    try {
      const { data } = await httpsCallable(functionsClient, 'manageConversationGuests')({
        action, companyId, threadId, inviteId, ...fields,
      });
      if (action === 'list') setInvites(data.invites);
      if (action === 'create') setInvites(items => [...items, data.invite]);
      if (action === 'approve' || action === 'reject') {
        setApprovalId('');
        setInvites(items => items.map(item => item.id === inviteId
          ? { ...item, name: data.name || item.name, pendingName: '' } : item));
        setFeedback(action === 'approve' ? 'Acesso liberado.' : 'Pedido recusado.');
      }
      if (action === 'revoke') setInvites(items => items.filter(item => item.id !== inviteId));
    } catch (error) {
      setFeedback(error.code === 'functions/internal' ? 'Não foi possível carregar os convites.' : error.message);
    } finally {
      setBusy(false);
    }
  };

  const inviteUrl = id => {
    const url = new URL('/conversa', 'https://comunica-info.web.app');
    url.hash = new URLSearchParams({ companyId, threadId, inviteId: id }).toString();
    return url.href;
  };

  const copy = async id => {
    try {
      await navigator.clipboard.writeText(inviteUrl(id));
      setCopiedId(id);
      setFeedback('');
    } catch {
      setFeedback('Selecione e copie o endereço exibido.');
    }
  };

  return <>
    <button type="button" aria-haspopup="dialog"
      onClick={() => {
        dialogRef.current.showModal();
        void request('list');
      }}
      className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-left text-xs font-bold text-blue-800 hover:bg-blue-50">
      Convidar pessoa externa
    </button>
    <dialog ref={dialogRef} aria-labelledby={titleId}
      className="m-auto max-h-[calc(var(--inbox-viewport-height,100dvh)-2rem)] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-blue-200 bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/55 open:flex">
      <div className="shrink-0 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-sm font-bold">Convidar pessoa externa</h2>
          <button type="button" onClick={() => dialogRef.current.close()}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">Fechar</button>
        </div>
        {feedback && <p role="status" className="mt-2 break-words text-xs text-slate-700">{feedback}</p>}
      </div>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        <p className="text-xs leading-5 text-slate-600">Cada link vale 24 horas. O convidado envia um código ao WhatsApp indicado e só entra após sua aprovação. Ele vê as mensagens de texto enviadas após a criação do link.</p>
        {!completed && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          void request('create', undefined, { whatsappPhone });
        }}>
          <label className="min-w-40 flex-1 text-xs font-semibold text-slate-700">WhatsApp que receberá o código
            <input type="tel" value={whatsappPhone} onChange={event => setWhatsAppPhone(event.target.value)} placeholder="Número com DDD" maxLength="32" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Criar link de convite</button>
        </form>}
        <button type="button" disabled={busy} onClick={() => request('list')} className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">Atualizar pedidos</button>
        {invites.map(invite => <div key={invite.id} className="space-y-2 rounded-lg border border-slate-200 p-2">
          <p className="text-xs font-semibold text-slate-700">{invite.name || (invite.pendingName ? `${invite.pendingName} · aguardando aprovação` : 'Aguardando confirmação')} · vence {new Date(invite.expiresAt).toLocaleString('pt-BR')}</p>
          {!invite.whatsapp && <p className="text-xs text-slate-600">Link antigo. Crie um novo convite para confirmar pelo WhatsApp.</p>}
          {invite.whatsapp && !invite.name && <input aria-label="Link de convite" readOnly value={inviteUrl(invite.id)} onFocus={event => event.target.select()} className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />}
          <div className="flex flex-wrap gap-2">
            {invite.whatsapp && !invite.name && <button type="button" onClick={() => copy(invite.id)} className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">{copiedId === invite.id ? 'Copiado' : 'Copiar link'}</button>}
            {invite.pendingName && <button type="button" disabled={busy} onClick={() => setApprovalId(invite.id)}
              className="rounded bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Conferir código</button>}
            <button type="button" disabled={busy} onClick={() => {
              if (window.confirm('Revogar o acesso deste convidado à conversa?')) void request('revoke', invite.id);
            }} className="rounded bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">Revogar acesso</button>
          </div>
          {invite.pendingName && approvalId === invite.id && <form className="space-y-2" onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void request('approve', invite.id, { phone: fields.get('phone'), code: fields.get('code') });
          }}>
            <p className="text-xs text-slate-600">Use o número que aparece como remetente no WhatsApp e o código que a pessoa enviou.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Número do remetente
                <input name="phone" type="tel" autoFocus required maxLength="32" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Código recebido
                <input name="code" inputMode="numeric" pattern="[0-9]{8}" maxLength="8" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Liberar entrada</button>
              <button type="button" disabled={busy} onClick={() => request('reject', invite.id)} className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">Recusar pedido</button>
            </div>
          </form>}
        </div>)}
      </div>
    </dialog>
  </>;
}
