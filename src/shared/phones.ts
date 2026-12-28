/**
 * Sépare un champ « téléphone » qui contient parfois plusieurs numéros
 * (ex. « 05 44 29 29 69 / 07 08 09 10 11 », « 27 21 00 00 00, 01 02 03 04 05 »).
 * Garde seulement les numéros plausibles (3 à 15 chiffres, pour garder aussi les numéros courts : 110, 185…), sans doublon.
 */
export function splitPhones(raw: string | null | undefined): string[] {
  const parts = String(raw || '')
    .split(/\s*(?:\/|,|;|\n|\bou\b|\bet\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const digits = p.replace(/\D/g, '');
    if (digits.length < 3 || digits.length > 15) continue;
    if (seen.has(digits)) continue;
    seen.add(digits);
    out.push(p);
  }
  return out;
}

/** Numéro prêt pour un lien tel: (chiffres et + seulement). */
export function toTelHref(phone: string): string {
  return `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
}
