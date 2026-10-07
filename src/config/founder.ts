/**
 * Source unique de vérité pour le compte Fondateur Suprême
 */
export const FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';
export const SUPER_FOUNDER_EMAIL = FOUNDER_EMAIL;
export const SUPREME_FOUNDER_EMAILS: readonly string[] = [
  FOUNDER_EMAIL
];

/**
 * Vérifie si un email correspond au Fondateur Suprême unique.
 * Seul l'email vérifié fait foi (aucun contournement par identifiant/ID).
 */
export function isSupremeFounder(email?: string | null): boolean {
  if (!email) return false;
  const cleanEmail = email.toLowerCase().trim();
  return SUPREME_FOUNDER_EMAILS.includes(cleanEmail);
}

export const isFounderEmail = isSupremeFounder;
