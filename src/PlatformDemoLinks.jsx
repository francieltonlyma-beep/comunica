import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';

const button = 'rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-50';

export default function PlatformDemoLinks({ functionsClient }) {
  const [expiresAt, setExpiresAt] = useState(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (!functionsClient) return;
    httpsCallable(functionsClient, 'platformDemo')({ action: 'status' })
      .then(({ data }) => {
        if (!active) return;
        setExpiresAt(data.expiresAt);
        setLoaded(true);
      })
      .catch(() => { if (active) setFeedback('Não foi possível consultar o link.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [functionsClient]);

  async function update(action) {
    setBusy(true);
    setFeedback('');
    try {
      const { data } = await httpsCallable(functionsClient, 'platformDemo')({ action });
      setExpiresAt(data.expiresAt);
      setLoaded(true);
      setLink(data.token ? new URL(`/demo#${data.token}`, window.location.origin).href : '');
      if (action === 'revoke') setFeedback('Link revogado.');
    } catch {
      setFeedback('Não foi possível atualizar a demonstração. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback('Link copiado.');
    } catch {
      setFeedback('Selecione e copie o endereço exibido.');
    }
  }

  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(() => {
      setExpiresAt(null);
      setLink('');
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  const active = Boolean(expiresAt);
  return (
    <section className="rounded-[1.5rem] border border-blue-200 bg-white p-5 text-slate-900 shadow-sm">
      <h3 className="text-base font-extrabold">Demonstração para interessados</h3>
      <p className="mt-2 text-sm text-slate-600">Compartilhe o próprio Comunica, com Gestão e Integra e dados fictícios. O link vale por 72 horas. Quem usar o mesmo link verá as alterações feitas nessa empresa de demonstração. Gerar outro link encerra a anterior.</p>
      {active && <p className="mt-2 text-sm font-semibold text-slate-700">Válido até {new Date(expiresAt).toLocaleString('pt-BR')}.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${button} border-blue-700 bg-blue-700 text-white`} disabled={busy || !functionsClient} onClick={() => update('create')}>
          {active ? 'Substituir link' : 'Gerar link de demonstração'}
        </button>
        {(active || !loaded) && <button type="button" className={button} disabled={busy || !functionsClient} onClick={() => update('revoke')}>Revogar link</button>}
      </div>
      {active && link && <div className="mt-3 flex flex-wrap gap-2">
        <input aria-label="Link da demonstração" readOnly value={link} onFocus={event => event.target.select()} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <button type="button" className={button} onClick={copyLink}>Copiar link</button>
      </div>}
      <p role="status" className="mt-2 text-sm text-slate-600">{!functionsClient ? 'Serviço de demonstração indisponível.' : busy ? 'Consultando a demonstração…' : feedback}</p>
    </section>
  );
}
