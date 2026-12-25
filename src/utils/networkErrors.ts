/**
 * Messages réseau du navigateur (« Failed to fetch », « Load failed »…) : en anglais et incompréhensibles.
 * On les remplace par une phrase claire en français. Seul le TEXTE change : l'erreur reste la même
 * (même type, même pile), donc aucun code existant n'est modifié dans son comportement.
 */
export const NETWORK_ERROR_FR = 'Pas de connexion pour le moment. Vérifie ta connexion et réessaie.';

const NETWORK_RE = /^(failed to fetch|load failed|network request failed|networkerror when attempting to fetch resource\.?|the network connection was lost\.?|fetch failed)$/i;

export function isBrowserNetworkMessage(message: unknown): boolean {
  return typeof message === 'string' && NETWORK_RE.test(message.trim());
}

/** Rend une erreur réseau lisible (en place). Renvoie la même erreur. */
export function friendlyNetworkError<T>(err: T): T {
  try {
    const e: any = err;
    if (e instanceof TypeError && isBrowserNetworkMessage(e.message)) e.message = NETWORK_ERROR_FR;
  } catch { /* on laisse l'erreur telle quelle */ }
  return err;
}

let installed = false;
/** Branche une seule fois : toute requête qui échoue faute de réseau porte désormais un message en français. */
export function installFriendlyFetchErrors(): void {
  if (installed || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  installed = true;
  const original = window.fetch.bind(window);
  const wrapped = ((...args: Parameters<typeof fetch>) =>
    original(...args).catch((err: unknown) => { throw friendlyNetworkError(err); })) as typeof fetch;
  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch') || Object.getOwnPropertyDescriptor(Window.prototype, 'fetch');
    if (!desc || desc.writable) {
      window.fetch = wrapped;
    } else if (desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: wrapped,
        writable: true,
        configurable: true,
        enumerable: desc.enumerable ?? true
      });
    }
  } catch {
    // Environnement où window.fetch est en lecture seule : on laisse fetch natif intact sans bloquer le démarrage.
  }
}
