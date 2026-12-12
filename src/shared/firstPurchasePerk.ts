/**
 * Réduction de bienvenue : les 3 premiers achats en jetons (boutique de style ou d'avatars,
 * peu importe lesquels) sont à prix réduit. Ensuite, les prix redeviennent normaux.
 * Le serveur est seul juge : le compteur est dans users/{uid}/shopPerks/firstPurchases.
 */
export const PERK_PURCHASES = 3;
export const PERK_PERCENT = 20;

export const perkRemaining = (used: number): number => Math.max(0, PERK_PURCHASES - Math.max(0, Math.floor(Number(used) || 0)));

/** Prix à payer pour un achat, selon le nombre d'achats réduits déjà faits. Un article gratuit reste gratuit. */
export const perkPrice = (price: number, used: number): number => {
  const p = Math.floor(Number(price) || 0);
  if (p <= 0 || perkRemaining(used) <= 0) return p;
  return Math.max(1, Math.round((p * (100 - PERK_PERCENT)) / 100));
};
