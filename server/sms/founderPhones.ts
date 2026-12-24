// FOUNDER_ALERT_PHONE : 1 à 3 numéros séparés par des virgules, par exemple "+2250710472070,+2250171358894".
// Chaque numéro doit être +225 suivi de 10 chiffres. Un numéro invalide est ignoré (jamais d'échec pour les autres).

export const MAX_FOUNDER_ALERT_PHONES = 3;
const PHONE_RE = /^\+225\d{10}$/;

export interface ParsedFounderPhones {
  valid: string[];
  invalidCount: number;
  ignoredExtra: number;
}

export function parseFounderAlertPhones(raw: string | undefined | null): ParsedFounderPhones {
  const parts = String(raw ?? "").split(/[,;]/);
  const seen = new Set<string>();
  const valid: string[] = [];
  let invalidCount = 0;
  let ignoredExtra = 0;
  for (const part of parts) {
    let n = part.replace(/[\s.\-()]/g, "");
    if (!n) continue;
    if (n.startsWith("00")) n = "+" + n.slice(2);
    if (!PHONE_RE.test(n)) { invalidCount++; continue; }
    if (seen.has(n)) continue;
    seen.add(n);
    if (valid.length >= MAX_FOUNDER_ALERT_PHONES) { ignoredExtra++; continue; }
    valid.push(n);
  }
  return { valid, invalidCount, ignoredExtra };
}
