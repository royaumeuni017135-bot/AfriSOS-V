/**
 * Rappel de connexion pour les invités (désactivé à la demande du fondateur).
 * Pour l'arrêter : mettre ENABLED à false.
 */
export const GUEST_LOGIN_PROMPT = {
  ENABLED: false,
  /** Délai (ms) avant que le pop-up réapparaisse après fermeture. */
  REAPPEAR_DELAY_MS: 3000,
  REASON: 'Connectez-vous pour profiter de toutes les fonctions d\'AfriSOS.'
} as const;
