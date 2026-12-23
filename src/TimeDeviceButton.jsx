import { useEffect, useRef, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { Fingerprint, ScanFace } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { getPunchPosition } from './timePunchLocation.js';

const primary = 'min-h-12 rounded-xl bg-blue-700 px-4 py-2 font-bold text-white hover:bg-blue-800 disabled:opacity-50';

export default function TimeDeviceButton({ functionsClient, company, busy, save, onPunch, children }) {
  const [available, setAvailable] = useState(null);
  const [preparation, setPreparation] = useState(null);
  const [locationGranted, setLocationGranted] = useState(false);
  const [stage, setStage] = useState('');
  const dialog = useRef(null);
  const call = httpsCallable(functionsClient, 'timeDeviceVerification');

  useEffect(() => {
    let active = true;
    const check = window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.();
    void Promise.resolve(check).then(
      result => { if (active) setAvailable(Boolean(result)); },
      () => { if (active) setAvailable(false); },
    );
    let permission;
    const updatePermission = () => { if (active) setLocationGranted(permission?.state === 'granted'); };
    void navigator.permissions?.query({ name: 'geolocation' }).then(result => {
      if (!active) return;
      permission = result;
      updatePermission();
      permission.addEventListener('change', updatePermission);
    }).catch(() => {});
    return () => { active = false; permission?.removeEventListener('change', updatePermission); };
  }, []);

  async function prepare() {
    setPreparation(null);
    dialog.current?.showModal();
    const ready = await save(async () => {
      const { data } = await call({ company, action: 'begin' });
      setPreparation(data);
    }, '');
    if (!ready) dialog.current?.close();
  }

  function verify() {
    if (!preparation) return;
    dialog.current?.close();
    void save(async () => {
      const registration = preparation.mode === 'register';
      const optionsJSON = preparation.options;
      // Safari needs the credential request to start directly from the confirmation click.
      setStage('Confirme no aparelho…');
      const controller = new AbortController();
      try {
        const verification = registration ? startRegistration({ optionsJSON }) : startAuthentication({ optionsJSON });
        // Start GPS only for the confirmed action, and only in parallel when the OS
        // already grants permission so a second permission dialog cannot compete.
        // Handle rejection immediately while waiting for the authenticator.
        const acquire = () => getPunchPosition(navigator.geolocation, undefined, controller.signal)
          .then(position => ({ position }), error => ({ error }));
        const startedAt = Date.now();
        const early = locationGranted ? acquire() : null;
        const response = await verification;
        setStage('Verificando localização…');
        // Do not reuse a position collected during a lengthy unlock.
        const result = early && Date.now() - startedAt <= 12000 ? await early : await acquire();
        const { position, error } = result;
        if (error && !registration) throw error;
        setStage('Registrando no servidor…');
        const { data } = await call({ company, action: 'finish', response,
          ...(position && { position }), ...(registration && { recordRegistration: true }) });
        return data.locationError || (data.recordId ? onPunch(data) : 'Chave cadastrada, sem nova batida.');
      } finally {
        controller.abort();
        setStage('');
      }
    }, '');
  }

  return <div className="mt-6 space-y-2">
    <button type="button" className={`${primary} mx-auto block min-h-16 w-full max-w-sm rounded-2xl text-lg shadow-md`}
      disabled={busy || !available} onClick={prepare}>{busy ? stage || 'Processando…' : 'Bater ponto'}</button>
    {available === false && <p className="text-xs text-slate-600">O desbloqueio do aparelho está indisponível neste navegador. Use um navegador compatível ou registre por contingência.</p>}
    {available && <div className="flex items-center justify-center gap-2 text-xs text-slate-600">
      <ScanFace size={18} aria-hidden="true" className="shrink-0 text-blue-600" />
      <p>Rosto, digital ou código do aparelho, conforme sua configuração. Nenhuma foto é enviada.</p>
    </div>}
    {available && <details className="mx-auto max-w-sm rounded-xl border border-slate-200 p-2 text-left text-xs text-slate-600">
      <summary className="cursor-pointer font-semibold">Como usar o reconhecimento facial do aparelho?</summary>
      <p className="mt-2">Nas configurações de segurança ou biometria do celular, cadastre o rosto. Toque em Bater ponto e confirme no dispositivo. Nem todo desbloqueio facial é compatível com autenticação segura; o aparelho pode solicitar digital ou código. A câmera do próprio Comunica ainda não está disponível.</p>
    </details>}
    {available && <button type="button" className="text-xs underline" disabled={busy} onClick={() => {
      if (!window.confirm('Desvincular sua chave de ponto neste endereço? No próximo registro, você vai cadastrar outra.')) return;
      void save(() => call({ company, action: 'revoke' }), 'Chave desvinculada do ponto.');
    }}>Desvincular minha chave</button>}
    <dialog ref={dialog} aria-labelledby="punch-device-title" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/60">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-white"><Fingerprint size={28} aria-hidden="true" /></div>
      <h2 id="punch-device-title" className="text-xl font-extrabold">Confirmar batida?</h2>
      {children}
      <p className="my-3 text-sm text-slate-600">{preparation?.mode === 'register'
        ? 'No primeiro uso, cadastre a chave de ponto apenas em seu aparelho pessoal, usando o desbloqueio do próprio dispositivo.'
        : 'Se o aparelho oferecer reconhecimento facial para autenticação, use seu rosto. Ele também pode solicitar digital ou código de desbloqueio.'} O Comunica recebe a confirmação do aparelho, não sua imagem facial ou digital. A batida também verifica sua localização.</p>
      <div className="grid gap-2">
        <button type="button" className={primary} disabled={busy || !preparation} onClick={verify}>{preparation ? 'Confirmar no aparelho' : 'Preparando verificação…'}</button>
        <button type="button" className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold" onClick={() => dialog.current?.close()}>Cancelar</button>
      </div>
    </dialog>
  </div>;
}
