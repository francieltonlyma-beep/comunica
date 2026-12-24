// Keep public entry-point selection independent from React and Firebase.
// The order, exact matches and prefix matches preserve the existing URLs.
export type EntryRoute =
  | 'delivery'
  | 'freeTools'
  | 'survey'
  | 'conversation'
  | 'purchaseQuote'
  | 'privacy'
  | 'careers'
  | 'whistleblowing'
  | 'app';

export function resolveEntryRoute(pathname: string, search: string): EntryRoute {
  const withoutTrailingSlash = pathname.replace(/\/$/, '');
  const query = new URLSearchParams(search);
  if (withoutTrailingSlash === '/entrega') return 'delivery';
  if (withoutTrailingSlash === '/ferramentas') return 'freeTools';
  if (pathname.startsWith('/pesquisa') || (query.has('pesquisa') && !query.has('entrar'))) return 'survey';
  if (pathname === '/conversa') return 'conversation';
  if (pathname.startsWith('/cotacao')) return 'purchaseQuote';
  if (pathname.startsWith('/privacidade')) return 'privacy';
  if (pathname.startsWith('/carreiras')) return 'careers';
  if (pathname.startsWith('/denuncias')) return 'whistleblowing';
  return 'app';
}
