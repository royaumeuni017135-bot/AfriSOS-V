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
}
