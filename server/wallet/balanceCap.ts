/**
 * Plafond de solde de jetons, appliqué côté serveur uniquement.
 * Cette valeur n'est volontairement jamais envoyée au navigateur, ni affichée, ni écrite dans un message d'erreur.
 */
const MAX_TOKEN_BALANCE = 10_000_000_000;

/** Ramène un solde calculé dans les limites autorisées (silencieusement). */
export const capBalance = (n: number): number => {
  const v = Math.floor(Number.isFinite(n) ? n : 0);
  return Math.min(Math.max(0, v), MAX_TOKEN_BALANCE);
};

/** Vrai si ce solde dépasserait la limite (pour refuser une opération sans révéler la limite). */
export const exceedsBalanceCap = (n: number): boolean => Math.floor(Number.isFinite(n) ? n : 0) > MAX_TOKEN_BALANCE;
