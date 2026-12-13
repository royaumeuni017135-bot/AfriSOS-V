/**
 * Mode PC (affichage large bureau) est normalement détecté tout seul selon
 * la taille de l'écran (voir isPcMode() dans App.tsx). Le Fondateur peut
 * forcer ce choix depuis Paramètres → Console Souveraine, par exemple pour
 * tester le Mode PC sur un petit écran, ou le couper même sur grand écran.
 *
 * Ce fichier ne change RIEN à la détection automatique : par défaut
 * (aucune préférence enregistrée), le comportement reste exactement celui
 * d'avant (taille d'écran uniquement).
 */
export type PcModeOverride = 'auto' | 'on' | 'off';

const KEY = 'afrisos_force_pc_mode';

export function getPcModeOverride(): PcModeOverride {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'on' || v === 'off') return v;
  } catch { /* stockage indisponible : on reste en auto */ }
  return 'auto';
}

export function setPcModeOverride(value: PcModeOverride): void {
  try {
    if (value === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch { /* ignoré */ }
  applyPcViewport();
}

/**
 * Sur un téléphone, l'écran fait ~400 px de large : le Mode PC (menu à gauche, carte à droite…) ne peut pas
 * s'afficher, quel que soit le réglage. Quand le Fondateur force « Activé », on demande donc au navigateur
 * d'afficher la page comme sur un écran de 1024 px (comme « Version pour ordinateur »), zoomable avec les doigts.
 * Dans tous les autres cas, la balise d'origine est remise telle quelle.
 */
const PC_VIEWPORT = 'width=1024, user-scalable=yes, minimum-scale=0.1, maximum-scale=3, viewport-fit=cover';

export function applyPcViewport(): void {
  try {
    if (typeof document === 'undefined') return;
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    if (!meta.hasAttribute('data-afrisos-original')) {
      meta.setAttribute('data-afrisos-original', meta.getAttribute('content') || '');
    }
    const original = meta.getAttribute('data-afrisos-original') || '';
    meta.setAttribute('content', getPcModeOverride() === 'on' ? PC_VIEWPORT : original);
    // L'application recalcule l'affichage quand la taille change
    setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch { /* ignoré */ } }, 200);
  } catch { /* ignoré : on reste sur l'affichage normal */ }
}

/**
 * Au démarrage : applique le réglage enregistré. Secours : ouvrir l'application avec « ?pc=auto » (ou on / off)
 * remet le réglage, au cas où l'écran serait devenu inutilisable.
 */
export function initPcModeOverride(): void {
  try {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search).get('pc');
    if (q === 'auto') localStorage.removeItem(KEY);
    else if (q === 'on' || q === 'off') localStorage.setItem(KEY, q);
  } catch { /* ignoré */ }
  applyPcViewport();
}

if (typeof window !== 'undefined') initPcModeOverride();
