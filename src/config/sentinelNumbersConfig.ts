import { DEFAULT_WATCHER_CATEGORY_PRICES, WATCHER_NUMBER_CATEGORIES, WATCHER_TOKEN_RATE_XOF, type WatcherNumberCategory } from './watcherNumbersConfig';

/**
 * Numéros de Sentinelle : 3 chiffres (000–999). Nom public : S-<nom>-<NNN> (ex. S-awa-042).
 * Les numéros « ordinaires » sont attribués au hasard, gratuitement.
 * Les numéros « favoris » (prestige, suites, miroirs…) sont payants : prix Veilleur de la même catégorie + 30 %.
 */
export const SENTINEL_PRICE_MARKUP = 1.3;

export const SENTINEL_FORBIDDEN_NUMBERS: readonly string[] = [
  '000', '001', '002', '003', '004', '005', '006', '007', '008', '009', // 001 = Fondateur ; 000–009 jamais vendus ni attribués
  '110', '170', '180', '185', '112', '911', // urgences
  '444', '666', '069' // connotations interdites
];

export const SENTINEL_FORBIDDEN_NAMES: readonly string[] = [
  'admin', 'administrateur', 'fondateur', 'founder', 'afrisos', 'raphael', 'moderateur', 'moderator',
  'support', 'officiel', 'official', 'police', 'gendarmerie', 'pompier', 'samu', 'sos', 'sentinelle', 'sentinel', 'veilleur'
];

export function normalizeSentinelNumber(raw: unknown): string {
  const s = String(raw ?? '').trim().replace(/^S[\s\-_]*/i, '').replace(/[^\d]/g, '');
  if (s.length === 0 || s.length > 3) return '';
  return s.padStart(3, '0');
}

export function isForbiddenSentinelNumber(n: string): boolean {
  return !/^\d{3}$/.test(n) || SENTINEL_FORBIDDEN_NUMBERS.includes(n);
}

/** Catégorie « favori » du numéro, ou null si numéro ordinaire (gratuit, aléatoire). */
export function classifySentinelNumber(n: string): WatcherNumberCategory | null {
  if (!/^\d{3}$/.test(n)) return null;
  const [a, b, c] = n.split('').map(Number);
  if (n === '007') return 'prestige';
  if (a === b && b === c) return 'prestige';
  if (n === '225') return 'cote_divoire';
  if ((b === a + 1 && c === b + 1) || (b === a - 1 && c === b - 1)) return 'suites';
  if (b === 0 && c === 0) return 'ronds';
  if (a === c) return 'miroirs';
  if (a === b || b === c) return 'doublons';
  return null;
}

export function sentinelPriceXof(category: WatcherNumberCategory, categoryPrices?: Partial<Record<WatcherNumberCategory, number>> | null): number {
  const base = Number(categoryPrices?.[category] ?? DEFAULT_WATCHER_CATEGORY_PRICES[category]);
  return Math.round((base * SENTINEL_PRICE_MARKUP) / 10) * 10;
}

export function sentinelPriceTokens(priceXof: number): number {
  return priceXof > 0 ? Math.ceil(priceXof / WATCHER_TOKEN_RATE_XOF) : 0;
}

/** Tous les numéros favoris (payants) avec leur catégorie. */
export function allFavoriteSentinelNumbers(): { number: string; category: WatcherNumberCategory }[] {
  const out: { number: string; category: WatcherNumberCategory }[] = [];
  for (let i = 0; i < 1000; i++) {
    const n = String(i).padStart(3, '0');
    if (isForbiddenSentinelNumber(n)) continue;
    const category = classifySentinelNumber(n);
    if (category) out.push({ number: n, category });
  }
  return out;
}

export function sentinelCategoryLabel(c: WatcherNumberCategory): string {
  return WATCHER_NUMBER_CATEGORIES[c].emoji + ' ' + WATCHER_NUMBER_CATEGORIES[c].label;
}

/** Nom choisi → minuscules sans accents, lettres/chiffres, 2 à 14 caractères. */
export function normalizeSentinelName(raw: unknown, isFounder = false): { ok: true; name: string } | { ok: false; error: string } {
  if (isFounder) {
    // Fondateur : tous les caractères sont permis (chiffres, tirets, arobase, espaces, accents…), sauf les caractères de contrôle et < >
    const free = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (free.length < 2 || free.length > 30 || /[\u0000-\u001f\u007f<>]/.test(free)) {
      return { ok: false, error: 'Le nom doit avoir 2 à 30 caractères (sans < ni >).' };
    }
    return { ok: true, name: free };
  }
  const name = String(raw ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!/^[A-Za-z]{2,14}$/.test(name)) return { ok: false, error: 'Le nom doit avoir 2 à 14 lettres, sans chiffre, espace ni tiret.' };
  // Seul le Fondateur peut porter un nom réservé (afrisos, fondateur, admin…)
  if (!isFounder && SENTINEL_FORBIDDEN_NAMES.some(w => { const l = name.toLowerCase(); return l === w || l.includes('admin') || l.includes('afrisos') || l.includes('fondateur'); })) {
    return { ok: false, error: 'Ce nom est réservé. Choisis-en un autre.' };
  }
  return { ok: true, name };
}

export function formatSentinelPublicName(name: string, number: string): string {
  return `S-${name}-${number}`;
}
