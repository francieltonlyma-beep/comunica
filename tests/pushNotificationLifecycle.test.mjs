import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('o toque no sino conclui o token antes de liberar a restauração automática', () => {
  const handler = source.slice(
    source.indexOf('const handleEnablePushNotifications'),
    source.indexOf('// 1. Pede permissão'),
  );
  assert.ok(handler.indexOf('const token = await webPushTokenRequestRef.current') < handler.indexOf('setBrowserPushGranted(true)'));
});

test('a restauração recupera inscrições perdidas no Android com permissão concedida', () => {
  const refresh = source.slice(
    source.indexOf('const refreshWebPushToken'),
    source.indexOf('const configureWebMessaging'),
  );
  assert.match(refresh, /Notification.permission !== 'granted'/);
  assert.match(refresh, /document.visibilityState !== 'visible'/);
  assert.match(refresh, /const canRestoreSubscription = \/Android\/i.test\(navigator.userAgent\)/);
  assert.match(refresh, /!subscriptionIsComplete && !canRestoreSubscription/);
  assert.doesNotMatch(refresh, /requestPermission\(/);
  assert.match(source, /addEventListener\('visibilitychange', refreshWebPushToken\)/);
  assert.match(source, /removeEventListener\('visibilitychange', refreshWebPushToken\)/);
  assert.match(source, /addEventListener\('pageshow', refreshWebPushToken\)/);
  assert.match(source, /removeEventListener\('pageshow', refreshWebPushToken\)/);
});

test('falhas explícitas exibem um código curto para diagnóstico', () => {
  assert.match(source, /Código: \$\{getPushActivationDiagnosticCode\(error\)\}/);
});
