/**
 * Économie de données : réglage de l'utilisateur + signaux du téléphone.
 * Sert au préchargement en arrière-plan (écrans et débuts de vidéos).
 * Rien n'est téléchargé en avance si l'économie de données est active ou si la connexion est très lente.
 */
const KEY = 'afrisos_data_saver';

export function isDataSaverSetting(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setDataSaverSetting(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event('afrisos-data-saver-changed'));
  } catch { /* stockage indisponible : sans effet */ }
}

/** true = on a le droit de précharger en arrière-plan. */
export function canPrefetchInBackground(): boolean {
  if (isDataSaverSetting()) return false;
  try {
    const c: any = (navigator as any).connection;
    if (c) {
      if (c.saveData) return false;
      if (c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return false;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  } catch { /* on autorise par défaut */ }
  return true;
}
