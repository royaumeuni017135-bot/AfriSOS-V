/**
 * Réglage « Réduire les animations » (désactivé par défaut).
 * Coupe les animations décoratives (bandeaux, décors, fonds d'écran) pour les téléphones lents.
 */
const KEY = 'afrisos_reduce_motion';

export function getReduceMotion(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function applyReduceMotion(on: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('afri-reduce-motion', on);
}

export function setReduceMotion(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  applyReduceMotion(on);
}

export function initReduceMotion(): void {
  applyReduceMotion(getReduceMotion());
}
