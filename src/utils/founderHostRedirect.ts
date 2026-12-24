/**
 * Adresse Fondateur séparée : si le serveur dit « cette adresse est l'adresse Fondateur »,
 * on renvoie toujours vers la page Fondateur (jamais vers l'application des utilisateurs).
 * Sans effet sur toutes les autres adresses.
 */
const FOUNDER_PATH = '/The_Throne_Of_Sylvester_Founder';
const KEY = 'afrisos_is_founder_host';
const OFF_KEY = 'afrisos_founder_separated_offhost';

function shouldStay(path: string): boolean {
  const p = path.toLowerCase();
  return p === FOUNDER_PATH.toLowerCase() || p.startsWith(FOUNDER_PATH.toLowerCase() + '/') || p.startsWith('/auth/action');
}

/** Vrai seulement sur l'adresse Fondateur (mémorisé après la réponse du serveur). L'identité et l'énigme restent exigées. */
export function isFounderHostKnown(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(KEY) === '1'; } catch { return false; }
}

/** Vrai sur les adresses des utilisateurs quand la séparation est active (Production) : aucun accès Fondateur n'y est affiché. Faux sur le site de test. */
export function isFounderSeparatedOffHost(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(OFF_KEY) === '1'; } catch { return false; }
}

export function initFounderHostRedirect(): void {
  try {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname || '/';
    const onFounderPath = shouldStay(path);
    let known = false;
    try { known = window.localStorage.getItem(KEY) === '1'; } catch { /* ignoré */ }
    if (known && !onFounderPath) { window.location.replace(FOUNDER_PATH); return; }
    fetch('/api/host-mode', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.founderHost === true) {
          try { window.localStorage.setItem(KEY, '1'); } catch { /* ignoré */ }
          if (!onFounderPath) window.location.replace(FOUNDER_PATH);
          else if (!known) window.location.reload();
        } else {
          try { window.localStorage.removeItem(KEY); } catch { /* ignoré */ }
          const off = Boolean(d && d.separated === true && d.founderHost === false);
          const before = isFounderSeparatedOffHost();
          try { if (off) window.localStorage.setItem(OFF_KEY, '1'); else window.localStorage.removeItem(OFF_KEY); } catch { /* ignoré */ }
          if (off !== before) window.location.reload();
        }
      })
      .catch(() => { /* hors ligne : on ne fait rien */ });
  } catch { /* jamais bloquant */ }
}
