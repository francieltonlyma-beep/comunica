import { useEffect, useRef, useState } from 'react';
import { initializeApp } from 'firebase/app';
import { browserSessionPersistence, initializeAuth, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}, 'conversation-guest');
const auth = initializeAuth(app, { persistence: browserSessionPersistence });
const manage = httpsCallable(getFunctions(app), 'manageConversationGuests');
const inputStyle = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900';
const buttonStyle = 'rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60';

function getInvitation() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const companyId = params.get('companyId') || '';
  const threadId = params.get('threadId') || '';
  const inviteId = params.get('inviteId') || '';
  return /^[a-zA-Z0-9_-]{1,160}$/.test(companyId) && /^[a-zA-Z0-9_-]{1,160}$/.test(threadId) &&
    /^[a-f0-9]{48}$/.test(inviteId) ? { companyId, threadId, inviteId } : null;
}

function errorMessage(error) {
  if (error.code === 'auth/invalid-verification-code') return 'O código está incorreto. Confira o SMS.';
  if (error.code === 'auth/code-expired') return 'O código expirou. Solicite outro.';
  if (error.code === 'auth/invalid-phone-number') return 'Confira o telefone e o código do país.';
  if (error.code === 'auth/too-many-requests') return 'Houve muitas tentativas. Aguarde e tente novamente.';
  if (error.code?.startsWith('functions/') && error.code !== 'functions/internal') return error.message;
  return 'A operação está indisponível agora. Tente novamente em instantes.';
}

export default function GuestConversation() {
  const [invitation] = useState(getInvitation);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [conversation, setConversation] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const captcha = useRef(null);
  const verifier = useRef(null);
  const verified = useRef(false);
  const sendAttempt = useRef(null);
  const timeline = useRef(null);
  const inConversation = Boolean(conversation);

  useEffect(() => () => verifier.current?.clear(), []);

  useEffect(() => {
    if (!inConversation) return;
    let active = true;
    let running = false;
    const update = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const { data } = await manage({ ...invitation, action: 'read' });
        if (active) setConversation(data);
      } catch (error) {
        if (!active) return;
        if (error.code === 'functions/permission-denied' || error.code === 'functions/unauthenticated') {
          setConversation(null);
        }
        setStatus(errorMessage(error));
      } finally {
        running = false;
      }
    };
    const timer = window.setInterval(update, 12000);
    document.addEventListener('visibilitychange', update);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [inConversation, invitation]);

  const latestMessageId = conversation?.messages.at(-1)?.id;
  useEffect(() => {
    if (timeline.current) timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [latestMessageId]);

  const begin = async event => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    const normalized = phone.trim().startsWith('+') ? `+${digits}` : `+55${digits}`;
    if (!/^\+[1-9]\d{7,14}$/.test(normalized) || (!phone.trim().startsWith('+') && !/^[1-9]\d{9,10}$/.test(digits))) {
      setStatus('Informe um número com DDD. Para outro país, use + e o código do país.');
      return;
    }
    if (!/\p{L}/u.test(name) || name.trim().length < 2) {
      setStatus('Informe seu nome para participar.');
      return;
    }
    setBusy(true);
    setStatus('');
    try {
      await manage({ ...invitation, action: 'inspect' });
      verifier.current?.clear();
      verifier.current = new RecaptchaVerifier(auth, captcha.current, { size: 'invisible' });
      const result = await signInWithPhoneNumber(auth, normalized, verifier.current);
      verified.current = false;
      setConfirmation(result);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const join = async event => {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      if (!verified.current) await confirmation.confirm(code);
      verified.current = true;
      const { data } = await manage({ ...invitation, action: 'join', name });
      setConversation(data);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const send = async event => {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    if (sendAttempt.current?.text !== message) {
      sendAttempt.current = { text: message, clientId: crypto.randomUUID() };
    }
    setBusy(true);
    setStatus('');
    try {
      await manage({ ...invitation, action: 'send', ...sendAttempt.current });
      setText('');
      sendAttempt.current = null;
      const { data } = await manage({ ...invitation, action: 'read' });
      setConversation(data);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (conversation) return <main id="main-content" className="mx-auto flex h-dvh max-w-3xl flex-col bg-slate-50 shadow-sm">
    <header className="shrink-0 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(.75rem,env(safe-area-inset-top))]">
      <p className="text-xs font-semibold text-blue-800">Comunica · Convite externo</p>
      <h1 className="break-words text-lg font-bold text-slate-900">{conversation.subject}</h1>
    </header>
    <section ref={timeline} aria-label="Histórico da conversa" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
      {!conversation.messages.length && <p className="text-center text-sm text-slate-500">As mensagens deste convite aparecem aqui.</p>}
      {conversation.messages.map(message => <article key={message.id} className={`w-fit max-w-[88%] rounded-2xl border px-3 py-2 ${message.mine ? 'ml-auto border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}>
        <p className="font-semibold text-slate-700">{message.sender}</p>
        <p className="whitespace-pre-wrap break-words text-sm text-slate-900 [overflow-wrap:anywhere]">{message.text}</p>
        <time className="text-xs text-slate-500">{new Date(message.timestamp).toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'})}</time>
      </article>)}
    </section>
    <footer className="shrink-0 border-t border-slate-200 bg-white p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
      {status && <p role="status" className="mb-2 text-sm text-rose-700">{status}</p>}
      {conversation.closed ? <p className="text-sm text-slate-600">Conversa concluída.</p> :
        <form onSubmit={send} className="flex items-end gap-2">
          <textarea aria-label="Escreva sua mensagem" rows="1" maxLength="4000" placeholder="Escreva sua mensagem" value={text} disabled={busy} onChange={event => setText(event.target.value)} className={inputStyle} />
          <button type="submit" disabled={busy || !text.trim()} className={buttonStyle}>Enviar</button>
        </form>}
    </footer>
  </main>;

  return <main id="main-content" className="grid min-h-dvh place-items-center bg-slate-50 px-4 py-10">
    <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <img src="/pwa/icon-192.png" alt="Comunica" className="mb-4 h-10 w-10 rounded-lg" />
      <h1 className="mb-3 text-xl font-bold text-slate-900">Entrar na conversa</h1>
      {!invitation ? <p className="text-sm text-rose-700">Este link de convite é inválido.</p> : <>
        {confirmation ? <form onSubmit={join} className="space-y-4">
          <label className="block text-sm font-semibold">Código enviado por SMS
            <input className={inputStyle} value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className={buttonStyle}>Confirmar e entrar</button>
            <button type="button" disabled={busy} onClick={() => { setConfirmation(null); setCode(''); setStatus(''); }} className="text-sm font-semibold text-blue-800">Trocar número ou reenviar</button>
          </div>
        </form> : <form onSubmit={begin} className="space-y-4">
          <label className="block text-sm font-semibold">Seu nome
            <input className={inputStyle} autoComplete="name" value={name} onChange={event => setName(event.target.value)} minLength="2" maxLength="100" required />
          </label>
          <label className="block text-sm font-semibold">Telefone com DDD
            <input className={inputStyle} type="tel" autoComplete="tel" placeholder="(45) 99999-0000" value={phone} onChange={event => setPhone(event.target.value)} maxLength="24" required />
          </label>
          <p className="text-sm text-slate-600">Ao pedir o código, você autoriza o Firebase a processar seu número para verificar seu acesso por SMS.</p>
          <button type="submit" disabled={busy} className={buttonStyle}>{busy ? 'Enviando…' : 'Enviar código por SMS'}</button>
        </form>}
        <div ref={captcha} />
        {status && <p role="status" className="mt-3 text-sm text-rose-700">{status}</p>}
      </>}
    </section>
  </main>;
}
