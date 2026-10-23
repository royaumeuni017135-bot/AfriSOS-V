import { ThemeMode, saveTheme } from './storage';

/**
 * Technique standard anti-flash de basculement de thème :
 * 1. Ajoute immédiatement la classe 'theme-switching' sur <html> pour couper net
 *    toutes les transitions et animations (*, *::before, *::after { transition: none !important }).
 * 2. Applique le thème de façon synchrone par la seule classe 'dark' / 'light' sur <html>.
 * 3. Met à jour la balise meta[name="theme-color"].
 * 4. Persiste le choix dans localStorage.
 * 5. Retire la classe 'theme-switching' après deux requestAnimationFrame successifs
 *    (double rAF) pour laisser le navigateur peindre la nouvelle palette sans interpolation.
 */
export function applyThemeSynchronously(theme: ThemeMode, persist = true): boolean {
  if (typeof document === 'undefined') return false;

  const root = document.documentElement;

  // 1. Désactive immédiatement toutes les transitions et animations
  root.classList.add('theme-switching');

  // 2. Résolution du thème (dark vs light)
  let isDark = false;
  if (theme === 'system') {
    isDark = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  } else {
    isDark = theme === 'dark';
  }

  // 3. Application synchrone par la seule classe sur <html>
  if (isDark) {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.add('light');
    root.classList.remove('dark');
  }

  // Synchronisation de meta theme-color pour la barre système du navigateur / PWA
  try {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#050505' : '#FBF9F4');
    }
  } catch {}

  // Sauvegarde persistée si demandée
  if (persist) {
    saveTheme(theme);
  }

  // 4. Retire 'theme-switching' après exactement deux requestAnimationFrame (double rAF)
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  } else {
    root.classList.remove('theme-switching');
  }

  return isDark;
}

/**
 * Bascule le thème actuel (dark <-> light) de façon synchrone sans flash
 */
export function toggleThemeSynchronously(currentTheme: ThemeMode, persist = true): ThemeMode {
  const nextTheme: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
  applyThemeSynchronously(nextTheme, persist);
  return nextTheme;
}
