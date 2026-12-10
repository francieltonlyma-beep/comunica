import { useEffect, useState } from 'react';
import { AppLoadingScreen } from './AppRuntime.jsx';

function DemoSession({ token, authorize, signIn, endSession, children }) {
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) return;
    let active = true;
    let expiry;
    let opened = false;
    let pending = false;

    async function validate() {
      if (pending || (opened && document.hidden)) return;
      pending = true;
      try {
        const { data } = await authorize({ action: opened ? 'visit' : 'open', token });
        if (!active) return;
        if (!opened) await signIn(data.sessionToken);
        if (!active) return;
        opened = true;
        window.clearTimeout(expiry);
        expiry = window.setTimeout(() => {
          setStatus('invalid');
          void endSession();
        }, data.remainingMs);
        setStatus('ready');
      } catch (error) {
        if (!active) return;
        if (['functions/permission-denied', 'functions/invalid-argument'].includes(error.code)) {
          window.clearTimeout(expiry);
          setStatus('invalid');
          void endSession();
        } else if (!opened) {
          setStatus('error');
        }
      } finally {
        pending = false;
      }
    }

    void validate();
    const timer = window.setInterval(validate, 60000);
    document.addEventListener('visibilitychange', validate);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(expiry);
      document.removeEventListener('visibilitychange', validate);
    };
  }, [attempt, authorize, endSession, signIn, token]);

  if (status === 'ready') return children;
  const valid = /^[a-f0-9]{64}$/.test(token);
  if (valid && status === 'loading') return <AppLoadingScreen />;
  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-slate-950 p-5 text-white">
      <section className="w-full max-w-md rounded-2xl bg-slate-800 p-6" aria-live="polite">
        <h1 className="text-xl font-bold">Laboratório do Comunica</h1>
        <p className="mt-3 text-slate-200">{!valid || status === 'invalid'
          ? 'Este link é inválido, expirou ou foi revogado. Solicite um novo acesso.'
          : 'Não foi possível abrir a empresa de demonstração agora.'}</p>
        {valid && status === 'error' && <button className="mt-4 rounded-lg bg-blue-700 px-4 py-2 font-bold" type="button" onClick={() => { setStatus('loading'); setAttempt(value => value + 1); }}>Tentar novamente</button>}
        <a className="mt-4 block text-sm font-semibold text-blue-200 underline" href="/#fale-conosco">Falar com o Comunica</a>
      </section>
    </main>
  );
}

export default function PlatformDemoSession(props) {
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const readInvitation = () => setToken(window.location.hash.slice(1));
    window.addEventListener('hashchange', readInvitation);
    return () => window.removeEventListener('hashchange', readInvitation);
  }, []);
  return <DemoSession key={token} token={token} {...props} />;
}
