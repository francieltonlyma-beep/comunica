const PUSH_REGISTRATION_FAILURES = [
  'messaging/token-subscribe-failed',
  'token-subscribe-failed',
  'invalid argument',
  'aborterror',
  'invalidstateerror',
];

export const isAppleMobileDevice = (navigatorLike = {}) => (
  /iPhone|iPad|iPod/i.test(navigatorLike.userAgent || '')
  || (navigatorLike.platform === 'MacIntel' && Number(navigatorLike.maxTouchPoints) > 1)
);

export const getAppleMobileVersion = (navigatorLike = {}) => {
  const match = String(navigatorLike.userAgent || '').match(/OS (\d+)[_.](\d+)/i);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]) };
};

export function showForegroundPushNotification(registration, payload, {soundEnabled, playedSound}) {
  const data = payload.data || {};
  const isMessage = data.type === 'message';
  const eventId = data.eventId || payload.messageId;
  return registration.showNotification(payload.notification?.title || (isMessage ? 'Nova mensagem no Comunica' : 'Atualização no Comunica'), {
    body: payload.notification?.body || (isMessage ? 'Você recebeu uma nova mensagem.' : 'Você recebeu uma nova notificação.'),
    icon: '/pwa/icon-192.png',
    ...(eventId ? {tag: `comunica-${data.type || 'push'}-${eventId}`} : {}),
    ...(isMessage && data.threadId ? {actions: [{action: 'reply', title: 'Responder'}]} : {}),
    data: {comunicaMessage: data},
    silent: !soundEnabled || playedSound ? true : undefined,
  });
}

export const isRecoverablePushRegistrationError = (error) => {
  const details = `${error?.code || ''} ${error?.name || ''} ${error?.message || ''}`.toLowerCase();
  return PUSH_REGISTRATION_FAILURES.some(value => details.includes(value));
};

export const getPushActivationDiagnosticCode = (error) => {
  const rawCode = typeof error?.code === 'string' ? error.code : error?.name || error?.code || 'unknown';
  const code = String(rawCode).toLowerCase();
  return code.replace(/^messaging\//, '').replace(/[^a-z0-9_-]/g, '-').slice(0, 48) || 'unknown';
};

export const getPushActivationErrorMessage = (error, {
  appleMobile = false,
  permission = globalThis.Notification?.permission,
} = {}) => {
  const details = `${error?.code || ''} ${error?.name || ''} ${error?.message || ''}`.toLowerCase();

  if (permission === 'denied' || details.includes('permission-blocked') || details.includes('permission denied')) {
    return appleMobile
      ? 'As notificações estão bloqueadas. Abra Ajustes > Apps > Comunica > Notificações e ative Permitir Notificações.'
      : 'As notificações estão bloqueadas nas configurações deste navegador. Libere a permissão e tente novamente.';
  }
  if (details.includes('ios-version-unsupported')) {
    return 'Este iPhone precisa estar no iOS 16.4 ou mais recente para receber notificações pelo Comunica.';
  }
  if (details.includes('messaging/unsupported-browser') || details.includes('indexeddb') || details.includes('pushmanager')) {
    return appleMobile
      ? 'Este iPhone não disponibilizou o serviço de notificações. Atualize o iOS, feche o Comunica e abra novamente pelo ícone da Tela de Início.'
      : 'Este navegador não disponibilizou o serviço de notificações. Atualize-o e tente novamente.';
  }
  if (details.includes('safari-empty-push-subscription')) {
    return 'O iPhone autorizou as notificações, mas o iOS não criou o registro de envio. Atualize em Ajustes > Geral > Atualização de Software e tente novamente pelo ícone do Comunica.';
  }
  if (details.includes('vapid') || details.includes('missing-push-configuration')) {
    return 'A configuração de notificações do Comunica está incompleta. Avise o suporte para corrigir a chave de envio.';
  }
  if (details.includes('push-token-account-unavailable') || details.includes('push-token-save-failed')) {
    return 'O aparelho recebeu a permissão, mas não foi vinculado à sua conta. Entre novamente no Comunica e repita a ativação.';
  }
  if (error?.code === 11 || details.includes('invalidstateerror')) {
    return appleMobile
      ? 'O Safari manteve um registro antigo de notificações neste iPhone. O Comunica tentou substituí-lo, mas o iOS ainda não o liberou. Reinicie o iPhone e tente novamente.'
      : 'O navegador manteve um registro antigo de notificações. Reinicie o navegador e tente novamente.';
  }
  if (isRecoverablePushRegistrationError(error)) {
    return appleMobile
      ? 'O iPhone não concluiu o registro das notificações. Feche o Comunica, abra novamente pelo ícone da Tela de Início e toque no sino outra vez.'
      : 'O navegador não concluiu o registro das notificações. Feche e abra o Comunica e tente novamente.';
  }
  return appleMobile
    ? 'O iPhone não concluiu a ativação. Confirme que o Comunica foi aberto pelo ícone da Tela de Início e tente novamente.'
    : 'Não foi possível concluir a ativação das notificações neste navegador. Tente novamente.';
};

const base64UrlToUint8Array = (value) => {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const normalized = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const decoded = globalThis.atob(normalized);
  return Uint8Array.from(decoded, character => character.charCodeAt(0));
};

const hasCompletePushSubscription = (subscription) => Boolean(
  subscription?.endpoint
  && subscription?.getKey?.('auth')
  && subscription?.getKey?.('p256dh')
);

const subscriptionUsesVapidKey = (subscription, expectedKey) => {
  const currentKey = subscription?.options?.applicationServerKey;
  if (!currentKey) return null;
  const currentBytes = new Uint8Array(currentKey);
  if (currentBytes.length !== expectedKey.length) return false;
  return currentBytes.every((value, index) => value === expectedKey[index]);
};

const waitForSubscriptionRelease = async (pushManager) => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const remaining = await pushManager.getSubscription();
    if (!remaining) return true;
    await remaining.unsubscribe?.().catch(() => false);
    await new Promise(resolve => setTimeout(resolve, 80 * (attempt + 1)));
  }
  return !(await pushManager.getSubscription());
};

const waitForActiveWorker = async (registration) => {
  if (registration?.active) return registration;
  const worker = registration?.installing || registration?.waiting;
  if (!worker) throw Object.assign(new Error('service-worker-inactive'), { code: 'service-worker-inactive' });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Object.assign(new Error('service-worker-inactive'), { code: 'service-worker-inactive' })), 10000);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated') {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
  return registration;
};

export const repairWebPushServiceWorker = async ({ registration, serviceWorkerContainer = globalThis.navigator?.serviceWorker }) => {
  const subscription = await registration?.pushManager?.getSubscription?.().catch(() => null);
  await subscription?.unsubscribe?.().catch(() => false);
  await registration?.unregister?.().catch(() => false);

  const repaired = await serviceWorkerContainer?.register?.('/firebase-messaging-sw.js', { scope: '/' });
  if (!repaired) throw Object.assign(new Error('service-worker-repair-failed'), { code: 'service-worker-repair-failed' });
  await repaired.update?.().catch(() => undefined);
  return waitForActiveWorker(repaired);
};

export const ensureWebPushSubscription = async ({ registration, vapidKey }) => {
  const expectedKey = base64UrlToUint8Array(vapidKey);
  const current = await registration?.pushManager?.getSubscription?.();
  const keyMatches = subscriptionUsesVapidKey(current, expectedKey);
  if (hasCompletePushSubscription(current) && keyMatches !== false) return current;
  await current?.unsubscribe?.().catch(() => false);
  const released = await waitForSubscriptionRelease(registration.pushManager);
  if (!released) {
    throw new DOMException('O Safari não liberou a inscrição anterior.', 'InvalidStateError');
  }

  const subscription = await registration?.pushManager?.subscribe?.({
    userVisibleOnly: true,
    applicationServerKey: expectedKey,
  });
  if (!hasCompletePushSubscription(subscription)) {
    await subscription?.unsubscribe?.().catch(() => false);
    throw Object.assign(new Error('safari-empty-push-subscription'), {
      code: 'safari-empty-push-subscription',
    });
  }
  return subscription;
};

export const getWebPushTokenWithRecovery = async ({ messaging, registration, vapidKey, getToken, deleteToken }) => {
  if (!vapidKey) throw Object.assign(new Error('missing-push-configuration'), { code: 'missing-push-configuration' });

  let activeRegistration = registration;
  const options = { vapidKey, serviceWorkerRegistration: activeRegistration };
  try {
    await ensureWebPushSubscription({ registration: activeRegistration, vapidKey });
    return await getToken(messaging, options);
  } catch (error) {
    if (error?.code === 'safari-empty-push-subscription') throw error;
    if (!isRecoverablePushRegistrationError(error)) throw error;

    await deleteToken?.(messaging).catch(() => false);
    const existingSubscription = await activeRegistration?.pushManager?.getSubscription?.().catch(() => null);
    await existingSubscription?.unsubscribe?.().catch(() => false);
    await activeRegistration?.update?.().catch(() => undefined);
    try {
      await ensureWebPushSubscription({ registration: activeRegistration, vapidKey });
    } catch (retryError) {
      const retryDetails = `${retryError?.code || ''} ${retryError?.name || ''}`.toLowerCase();
      if (retryError?.code !== 11 && !retryDetails.includes('invalidstate')) throw retryError;
      activeRegistration = await repairWebPushServiceWorker({ registration: activeRegistration });
      options.serviceWorkerRegistration = activeRegistration;
      await ensureWebPushSubscription({ registration: activeRegistration, vapidKey });
    }
    return getToken(messaging, options);
  }
};
