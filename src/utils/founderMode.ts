/**
 * Mode Fondateur global.
 * Par défaut l'application se comporte comme pour un citoyen (même pour le Fondateur).
 * Le Fondateur l'active depuis le bas des Paramètres, avec son code ; il se désactive tout seul après 12 h.
 * Ce module ne contient AUCUNE vérification d'identité : il ne dit que « le mode d'affichage Fondateur est-il activé ? ».
 */
const KEY = 'afrisos_founder_mode_until_v1';
export const FOUNDER_MODE_DURATION_MS = 12 * 60 * 60 * 1000;
const EVT = 'afrisos-founder-mode-change';

function readUntil(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Les tests existants simulent un Fondateur « actif » : voir src/test/setup.ts */
function testForcedOn(): boolean {
  return (globalThis as { __AFRISOS_FOUNDER_MODE_TEST__?: boolean }).__AFRISOS_FOUNDER_MODE_TEST__ === true;
}

export function isFounderModeActive(now: number = Date.now()): boolean {
  if (testForcedOn()) return true;
  return readUntil() > now;
}

/** Heure de fin (ms) du mode Fondateur, 0 s'il est désactivé. */
export function founderModeExpiresAt(now: number = Date.now()): number {
  const u = readUntil();
  return u > now ? u : 0;
}

function notify(): void {
  try { window.dispatchEvent(new Event(EVT)); } catch { /* ignoré */ }
}

export function activateFounderMode(now: number = Date.now(), durationMs: number = FOUNDER_MODE_DURATION_MS): number {
  const until = now + durationMs;
  try { localStorage.setItem(KEY, String(until)); } catch { /* ignoré */ }
  notify();
  return until;
}

export function deactivateFounderMode(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignoré */ }
  notify();
}

export function subscribeFounderMode(cb: () => void): () => void {
  window.addEventListener(EVT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener('storage', cb);
  };
}
