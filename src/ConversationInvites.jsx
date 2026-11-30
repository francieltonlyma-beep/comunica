import { useState } from 'react';
import { httpsCallable } from 'firebase/functions';

export default function ConversationInvites({ functionsClient, companyId, threadId, completed }) {
  const [invites, setInvites] = useState([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const request = async (action, inviteId) => {
    setBusy(true);
    setFeedback('');
    try {
      const { data } = await httpsCallable(functionsClient, 'manageConversationGuests')({
        action, companyId, threadId, inviteId,
      });
      if (action === 'list') setInvites(data.invites);
      if (action === 'create') setInvites(items => [...items, data.invite]);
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

  return <details className="w-full rounded-xl border border-blue-200 bg-white p-3" onToggle={event => {
    if (event.currentTarget.open) void request('list');
  }}>
    <summary className="cursor-pointer text-xs font-bold text-blue-800">Convidar pessoa externa</summary>
    <div className="mt-2 space-y-3">
      <p className="text-xs leading-5 text-slate-600">Cada link dura 24 horas e fica vinculado à primeira pessoa que confirmar o telefone por SMS. O convidado vê as mensagens de texto enviadas após a criação do link.</p>
      {!completed && <button type="button" disabled={busy} onClick={() => request('create')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Criar link de convite</button>}
      {feedback && <p role="status" className="text-xs text-rose-700">{feedback}</p>}
      {invites.map(invite => <div key={invite.id} className="space-y-2 rounded-lg border border-slate-200 p-2">
        <p className="text-xs font-semibold text-slate-700">{invite.name || 'Aguardando confirmação'} · vence {new Date(invite.expiresAt).toLocaleString('pt-BR')}</p>
        {!invite.name && <input aria-label="Link de convite" readOnly value={inviteUrl(invite.id)} onFocus={event => event.target.select()} className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />}
        <div className="flex flex-wrap gap-2">
          {!invite.name && <button type="button" onClick={() => copy(invite.id)} className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">{copiedId === invite.id ? 'Copiado' : 'Copiar link'}</button>}
          <button type="button" disabled={busy} onClick={() => {
            if (window.confirm('Revogar o acesso deste convidado à conversa?')) void request('revoke', invite.id);
          }} className="rounded bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">Revogar acesso</button>
        </div>
      </div>)}
    </div>
  </details>;
}
