/**
 * Image de l'affiche « Tendance » en fond de la fenêtre qu'elle ouvre.
 * On pose une classe + une variable CSS sur <html> (les styles sont dans index.css) et on les retire
 * dès qu'il n'y a plus de fenêtre ouverte. Sans effet si l'image est vide ou refusée.
 */
import { safeImageUrl } from '../config/boutiqueShowcase';

let timer: number | null = null;

export function clearPosterBackdrop(): void {
  try {
    const root = document.documentElement;
    root.classList.remove('poster-bg-active');
    root.style.removeProperty('--poster-img');
  } catch { /* sans effet */ }
  if (timer !== null) { window.clearInterval(timer); timer = null; }
}

export function applyPosterBackdrop(url: string): void {
  const safe = safeImageUrl(url);
  if (!safe || typeof document === 'undefined') return;
  clearPosterBackdrop();
  try {
    const root = document.documentElement;
    root.style.setProperty('--poster-img', `url("${safe.replace(/"/g, '%22')}")`);
    root.classList.add('poster-bg-active');
    const startedAt = Date.now();
    timer = window.setInterval(() => {
      const open = !!document.querySelector('.fixed.inset-0 > div');
      // 1,5 s de grâce pour laisser la fenêtre s'ouvrir ; ensuite on nettoie dès qu'elle est fermée (ou après 10 min)
      if ((Date.now() - startedAt > 1500 && !open) || Date.now() - startedAt > 600000) clearPosterBackdrop();
    }, 400);
  } catch { /* sans effet */ }
}
