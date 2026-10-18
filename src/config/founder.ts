/**
 * Source unique de vérité pour le compte Fondateur Suprême
 */
const _fChars = [106, 104, 115, 46, 107, 109, 106, 55, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109];
export const FOUNDER_EMAIL: string =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_FOUNDER_EMAIL) ||
  _fChars.map((c) => String.fromCharCode(c)).join('');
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
