/**
 * Ouvrir un lien AfriSOS collé à la main (Fondateur) : invitation « contact proche »,
 * position partagée, etc. Accepte un lien complet ou seulement le chemin (/c/…).
 * Renvoie le chemin à ouvrir sur le site actuel, ou une raison de refus.
 */
const ALLOWED_PATHS: RegExp[] = [
  /^\/c\/[A-Za-z0-9_-]{8,128}\/?$/i,
  /^\/s\/[A-Za-z0-9_-]{4,128}\/?$/i,
  /^\/position-partagee(\/[A-Za-z0-9_-]*)?\/?$/i,
  /^\/verify-pass(\/[A-Za-z0-9_-]*)?\/?$/i,
  /^\/auth\/action\/?$/i,
];

const KNOWN_HOSTS = new Set(['afrisos.online', 'www.afrisos.online']);

export type AppLinkResult =
  | { ok: true; target: string }
  | { ok: false; reason: 'EMPTY' | 'NOT_AFRISOS' | 'NOT_SUPPORTED' };

export function parseAppLink(input: string, currentHost: string = ''): AppLinkResult {
  const raw = String(input || '').trim();
  if (!raw) return { ok: false, reason: 'EMPTY' };

  let pathname = '';
  let search = '';
  if (raw.startsWith('/')) {
    try {
      const u = new URL(raw, 'https://afrisos.online');
      pathname = u.pathname; search = u.search;
    } catch { return { ok: false, reason: 'NOT_SUPPORTED' }; }
  } else {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    let u: URL;
    try { u = new URL(withScheme); } catch { return { ok: false, reason: 'NOT_AFRISOS' }; }
    const host = u.hostname.toLowerCase();
    const sameHost = !!currentHost && host === currentHost.toLowerCase();
    if (!KNOWN_HOSTS.has(host) && !sameHost && !host.endsWith('.onrender.com')) {
      return { ok: false, reason: 'NOT_AFRISOS' };
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, reason: 'NOT_AFRISOS' };
    pathname = u.pathname; search = u.search;
  }

  if (!ALLOWED_PATHS.some((re) => re.test(pathname))) return { ok: false, reason: 'NOT_SUPPORTED' };
  return { ok: true, target: pathname + search };
}

export const APP_LINK_ERRORS: Record<'EMPTY' | 'NOT_AFRISOS' | 'NOT_SUPPORTED', string> = {
  EMPTY: 'Colle d\'abord un lien.',
  NOT_AFRISOS: 'Ce lien n\'est pas un lien AfriSOS.',
  NOT_SUPPORTED: 'Ce type de lien ne peut pas être ouvert ici.',
};
