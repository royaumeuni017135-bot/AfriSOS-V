export type AvatarStyle = '3D' | 'FLAT_2D' | 'PIXEL' | 'CARTOON' | 'ROBOT' | 'MINIMAL' | 'EMBLEM';
export type AvatarType = 'AVATAR' | 'FRAME' | 'AURA' | 'ACCESSORY';
export type AvatarRarity = 'COMMUN' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE';
export type AvatarTier = 'FREE' | 'PREMIUM';
export type AvatarLicense = 'CC0' | 'CC_BY_4' | 'ORIGINAL' | 'ARTIST_TERMS';

export interface AvatarShopItem {
  id: string;
  name: string;
  category: string; 
  type: AvatarType;
  rarity: AvatarRarity;
  style: AvatarStyle;
  theme: string;
  tier: AvatarTier;
  previewUrl: string;
  basePrice?: number;
  offerPrice?: number | null;
  offerEndsAt?: string | null;
  priceTokens?: number;
  /** Avatar réservé aux Sentinelles (invisible et non achetable pour les autres) */
  sentinelOnly?: boolean;
  originalPriceTokens?: number | null;
  isSpecialOffer?: boolean;
  specialOfferLabel?: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'FROZEN' | 'HIDDEN';
  badge?: 'NOUVEAU' | 'POPULAIRE' | null;
  license: AvatarLicense;
  credit?: string;
  sortOrder: number;
  description?: string;
  edition?: {
    maxQuantity?: number;
    soldCount: number;
    endsAt?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface TokenPackConfig {
  id: string;
  tokens: number;
  originalTokens?: number | null;
  basePrice?: number;
  offerPrice?: number | null;
  offerEndsAt?: string | null;
  priceXof?: number;
  originalPriceXof?: number | null;
  label: string;
  badge?: string | null;
  popular?: boolean;
  isSpecialOffer?: boolean;
  specialOfferLabel?: string | null;
  /** Jetons offerts en plus, en %. Absent = 5 % (pack normal) ou 12 % (promotion). */
  bonusPercent?: number | null;
  active: boolean;
  sortOrder: number;
  updatedAt?: string;
  updatedBy?: string;
}

/** Frais de paiement Mobile Money (en %), source unique : abonnements, offres et jetons. */
export const PAYMENT_FEE_PERCENT = 5;

/** Prix net + 5 %, arrondi à la centaine supérieure (3000 → 3200). */
export function addPaymentFees(netXof: number): number {
  const net = Number(netXof);
  if (!Number.isFinite(net) || net <= 0) return 0;
  return Math.ceil((net * (100 + PAYMENT_FEE_PERCENT)) / 100 / 100) * 100;
}

/** Valeur réelle d'un jeton : 5 F CFA. */
export const TOKEN_VALUE_XOF = 5;

/**
 * Un pack est une « Promotion » si le Fondateur l'a coché « Offre Spéciale », s'il a un prix/jetons barrés
 * ou si le jeton y coûte moins que sa valeur réelle (5 F). Sinon c'est un pack normal.
 */
export function isPromoPack(p: Pick<TokenPackConfig, 'tokens' | 'priceXof' | 'basePrice' | 'offerPrice' | 'originalPriceXof' | 'originalTokens' | 'isSpecialOffer' | 'offerEndsAt'>): boolean {
  if (p.isSpecialOffer) return true;
  if (p.originalPriceXof && p.priceXof && p.originalPriceXof > p.priceXof) return true;
  if (p.originalTokens && p.originalTokens < p.tokens) return true;
  const price = Number(p.offerPrice ?? p.priceXof ?? p.basePrice ?? 0);
  return price > 0 && p.tokens > 0 && price / p.tokens < TOKEN_VALUE_XOF - 0.0001;
}

/** Bonus « surprise » en %, choisi par le Fondateur ; à défaut 5 % (normal) ou 12 % (promotion). */
export function packBonusPercent(p: Parameters<typeof isPromoPack>[0] & { bonusPercent?: number | null }): number {
  const b = Number(p.bonusPercent);
  if (p.bonusPercent !== null && p.bonusPercent !== undefined && Number.isFinite(b) && b >= 0) return Math.min(b, 100);
  return isPromoPack(p) ? 12 : 5;
}
export function packBonusTokens(p: Parameters<typeof packBonusPercent>[0]): number {
  return Math.floor((Number(p.tokens) || 0) * packBonusPercent(p) / 100);
}
/** Jetons réellement crédités : jetons du pack + bonus. */
export function packTotalTokens(p: Parameters<typeof packBonusPercent>[0]): number {
  return (Number(p.tokens) || 0) + packBonusTokens(p);
}

/**
 * Détermine si une offre promotionnelle est active à l'instant `now`.
 * Une offre est active si offerPrice (ou priceXof/priceTokens lorsqu'un prix barré originalPriceXof/originalPriceTokens existe)
 * est strictement inférieur au prix de base ET si offerEndsAt est vide (offre permanente) OU dans le futur (now < offerEndsAt).
 */
export function isOfferActive(
  item: {
    basePrice?: number;
    offerPrice?: number | null;
    offerEndsAt?: string | null;
    priceTokens?: number;
    originalPriceTokens?: number | null;
    priceXof?: number;
    originalPriceXof?: number | null;
  },
  now: number | string | Date = Date.now()
): boolean {
  if (!item) return false;
  const hasCrossedXof = typeof item.originalPriceXof === 'number' && item.originalPriceXof > 0;
  const hasCrossedTokens = typeof item.originalPriceTokens === 'number' && item.originalPriceTokens > 0;

  const base = hasCrossedXof
    ? item.originalPriceXof!
    : hasCrossedTokens
      ? item.originalPriceTokens!
      : (item.basePrice ?? item.priceTokens ?? item.priceXof ?? 0);

  const offer = hasCrossedXof
    ? (item.priceXof ?? item.offerPrice ?? null)
    : hasCrossedTokens
      ? (item.priceTokens ?? item.offerPrice ?? null)
      : (item.offerPrice !== undefined ? item.offerPrice : null);

  if (offer === null || offer === undefined || offer >= base) {
    return false;
  }

  const rawEndsAt = typeof item.offerEndsAt === 'string' ? item.offerEndsAt.trim() : item.offerEndsAt;
  if (!rawEndsAt) {
    return true;
  }

  const nowMs = typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : new Date(now).getTime());
  const endMs = new Date(rawEndsAt).getTime();
  return Number.isFinite(endMs) && nowMs < endMs;
}

/**
 * Fonction unique de calcul du prix effectif (pour avatars et packs de jetons).
 * Renvoie le prix réduit si l'offre est active (offerPrice/priceXof < prix de base ET offerEndsAt vide ou dans le futur),
 * sinon renvoie le prix de base.
 */
export function getEffectivePrice(
  item: {
    basePrice?: number;
    offerPrice?: number | null;
    offerEndsAt?: string | null;
    priceTokens?: number;
    originalPriceTokens?: number | null;
    priceXof?: number;
    originalPriceXof?: number | null;
  },
  now: number | string | Date = Date.now()
): number {
  if (!item) return 0;
  const hasCrossedXof = typeof item.originalPriceXof === 'number' && item.originalPriceXof > 0;
  const hasCrossedTokens = typeof item.originalPriceTokens === 'number' && item.originalPriceTokens > 0;

  const base = hasCrossedXof
    ? item.originalPriceXof!
    : hasCrossedTokens
      ? item.originalPriceTokens!
      : (item.basePrice ?? item.priceTokens ?? item.priceXof ?? 0);

  const offer = hasCrossedXof
    ? (item.priceXof ?? item.offerPrice ?? null)
    : hasCrossedTokens
      ? (item.priceTokens ?? item.offerPrice ?? null)
      : (item.offerPrice !== undefined ? item.offerPrice : null);

  if (offer !== null && offer !== undefined && offer < base) {
    const rawEndsAt = typeof item.offerEndsAt === 'string' ? item.offerEndsAt.trim() : item.offerEndsAt;
    if (!rawEndsAt) {
      return offer;
    }
    const nowMs = typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : new Date(now).getTime());
    const endMs = new Date(rawEndsAt).getTime();
    if (Number.isFinite(endMs) && nowMs < endMs) {
      return offer;
    }
  }
  return base;
}

export const isAvatarOfferActive = isOfferActive;
export const isPackOfferActive = isOfferActive;

export const DEFAULT_TOKEN_PACKS: TokenPackConfig[] = [
  {
    id: 'pack_100',
    tokens: 100,
    originalTokens: null,
    basePrice: 500,
    offerPrice: null,
    offerEndsAt: null,
    priceXof: 500,
    originalPriceXof: null,
    label: 'Sacoche Citoyenne',
    badge: 'Découverte',
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    active: true,
    sortOrder: 1
  },
  {
    id: 'pack_300',
    tokens: 300,
    originalTokens: null,
    basePrice: 1500,
    offerPrice: 1200,
    offerEndsAt: '2026-12-31T23:59:59.000Z',
    priceXof: 1200,
    originalPriceXof: 1500,
    label: 'Sacoche Avancée',
    badge: '-20%',
    popular: true,
    isSpecialOffer: true,
    specialOfferLabel: '🔥 Offre Spéciale',
    active: true,
    sortOrder: 2
  },
  {
    id: 'pack_750',
    tokens: 750,
    originalTokens: null,
    basePrice: 3750,
    offerPrice: 2500,
    offerEndsAt: '2026-12-31T23:59:59.000Z',
    priceXof: 2500,
    originalPriceXof: 3750,
    label: 'Sacoche Épique',
    badge: '-33%',
    popular: false,
    isSpecialOffer: true,
    specialOfferLabel: '⚡ Promo Épique',
    active: true,
    sortOrder: 3
  },
  {
    id: 'pack_2000',
    tokens: 2000,
    originalTokens: null,
    basePrice: 10000,
    offerPrice: 5000,
    offerEndsAt: '2026-12-31T23:59:59.000Z',
    priceXof: 5000,
    originalPriceXof: 10000,
    label: 'Coffre Souverain',
    badge: '-50% Super Prix',
    popular: false,
    isSpecialOffer: true,
    specialOfferLabel: '👑 Offre Souveraine',
    active: true,
    sortOrder: 4
  },
  {
    id: 'normal_300',
    tokens: 300,
    originalTokens: null,
    basePrice: 1500,
    offerPrice: null,
    offerEndsAt: null,
    priceXof: 1500,
    originalPriceXof: null,
    label: 'Sacoche Avancée',
    badge: null,
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    active: true,
    sortOrder: 12
  },
  {
    id: 'normal_750',
    tokens: 750,
    originalTokens: null,
    basePrice: 3750,
    offerPrice: null,
    offerEndsAt: null,
    priceXof: 3750,
    originalPriceXof: null,
    label: 'Sacoche Épique',
    badge: null,
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    active: true,
    sortOrder: 13
  },
  {
    id: 'normal_1000',
    tokens: 1000,
    originalTokens: null,
    basePrice: 5000,
    offerPrice: null,
    offerEndsAt: null,
    priceXof: 5000,
    originalPriceXof: null,
    label: 'Coffre Confort',
    badge: null,
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    active: true,
    sortOrder: 14
  },
  {
    id: 'normal_2000',
    tokens: 2000,
    originalTokens: null,
    basePrice: 10000,
    offerPrice: null,
    offerEndsAt: null,
    priceXof: 10000,
    originalPriceXof: null,
    label: 'Coffre Souverain',
    badge: null,
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    active: true,
    sortOrder: 20
  }

];

export interface AvatarCategory {
  id: string;
  label: string;
  kind: 'style' | 'theme' | 'type';
  emoji: string;
  sortOrder: number;
  active: boolean;
}

export const INITIAL_AVATAR_CATEGORIES: AvatarCategory[] = [
  { id: 'all', label: 'Tous', kind: 'type', emoji: '✨', sortOrder: 0, active: true },
  { id: 'AVATAR', label: 'Profils', kind: 'type', emoji: '👤', sortOrder: 1, active: true },
  { id: 'FRAME', label: 'Cadres', kind: 'type', emoji: '🖼️', sortOrder: 2, active: true },
  { id: 'AURA', label: 'Auras', kind: 'type', emoji: '✨', sortOrder: 3, active: true },
  { id: 'EMBLEM', label: 'Emblèmes', kind: 'style', emoji: '🛡️', sortOrder: 4, active: true },
  { id: '3D', label: 'Style 3D', kind: 'style', emoji: '🧊', sortOrder: 5, active: true },
  { id: 'FLAT_2D', label: 'Style 2D', kind: 'style', emoji: '🎨', sortOrder: 6, active: true },
];

export const sanitizeAvatarSvgUri = (uri?: string): string => {
  if (!uri || !uri.startsWith('data:image/svg+xml')) return uri || '';
  return uri
    .replace(/%3Cpattern%20id%3D%22prevWm_[\s\S]*?%3C%2Fpattern%3E/gi, '')
    .replace(/%3Crect[^%]*prevWm_[\s\S]*?%2F%3E/gi, '')
    .replace(/%20stroke-dasharray%3D%22[^%]*%22/gi, '')
    .replace(/<pattern\s+id="prevWm_[\s\S]*?<\/pattern>/gi, '')
    .replace(/<rect[^>]*prevWm_[^>]*\/>/gi, '')
    .replace(/\s+stroke-dasharray="[^"]*"/gi, '');
};

export const toSvgDataUri = (svgString: string): string => 
  sanitizeAvatarSvgUri('data:image/svg+xml;utf8,' + svgString.replace(/#/g, '%23').trim());

const genFrameSvg = (content: string) =>
  sanitizeAvatarSvgUri('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">' + content + '</svg>');

// Previews des avatars premium (sans filigrane ni hachures)
const RAW_PREMIUM_PREVIEWS: Record<string, string> = {
  "avatar-emblem-lion": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_lion_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%231F1A14%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23120F0C%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23080605%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_lion_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2230%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23543D0C%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_lion_innerGold%22%20x1%3D%220%25%22%20y1%3D%22100%25%22%20x2%3D%22100%25%22%20y2%3D%220%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23AA7A1E%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2250%25%22%20stop-color%3D%22%23F3E5AB%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%238C5E0D%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_lion_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.35%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2240%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.05%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2260%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.3%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Lion%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Lion%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_lion_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.8%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22url(%23prev_lion_innerGold)%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_lion_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Lion)%22%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C14%2043%2C24%2057%2C24%22%20fill%3D%22%23FFE899%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2243%2C24%2035%2C21%2040%2C30%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2257%2C24%2065%2C21%2060%2C30%22%20fill%3D%22%23B3861B%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2235%2C21%2027%2C27%2034%2C34%22%20fill%3D%22%23996D14%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2265%2C21%2073%2C27%2066%2C34%22%20fill%3D%22%237A530B%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2227%2C27%2021%2C36%2030%2C41%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2221%2C36%2018%2C47%2028%2C48%22%20fill%3D%22%23B3861B%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2218%2C47%2019%2C58%2029%2C55%22%20fill%3D%22%238C6212%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2219%2C58%2023%2C68%2032%2C62%22%20fill%3D%22%235E4007%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2223%2C68%2031%2C76%2037%2C68%22%20fill%3D%22%23422D05%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2273%2C27%2079%2C36%2070%2C41%22%20fill%3D%22%23FFE082%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2279%2C36%2082%2C47%2072%2C48%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2282%2C47%2081%2C58%2071%2C55%22%20fill%3D%22%23AA7A18%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2281%2C58%2077%2C68%2068%2C62%22%20fill%3D%22%2375500A%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2277%2C68%2069%2C76%2063%2C68%22%20fill%3D%22%234A3205%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2237%2C68%2044%2C80%2050%2C72%22%20fill%3D%22%238C6212%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2263%2C68%2056%2C80%2050%2C72%22%20fill%3D%22%23B3861B%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2244%2C80%2050%2C86%2056%2C80%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C42%2036%2C46%2038%2C62%2050%2C68%22%20fill%3D%22%232E2316%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C42%2064%2C46%2062%2C62%2050%2C68%22%20fill%3D%22%23221A10%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C26%2041%2C34%2050%2C42%22%20fill%3D%22%23FFE58F%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C26%2059%2C34%2050%2C42%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2241%2C34%2034%2C44%2043%2C44%22%20fill%3D%22%23B88A1E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2259%2C34%2066%2C44%2057%2C44%22%20fill%3D%22%23946C11%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C42%2045%2C55%2050%2C57%22%20fill%3D%22%23E8C86A%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C42%2055%2C55%2050%2C57%22%20fill%3D%22%23B88A1E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2246%2C55%2054%2C55%2050%2C60%22%20fill%3D%22%237A1C16%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2240%2C43%2045%2C46%2041%2C47%22%20fill%3D%22%23FFB703%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2260%2C43%2055%2C46%2059%2C47%22%20fill%3D%22%23FFB703%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2246%2C60%2038%2C64%2045%2C66%2050%2C62%22%20fill%3D%22%23FDFBF7%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2254%2C60%2062%2C64%2055%2C66%2050%2C62%22%20fill%3D%22%23E8DFD1%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C62%2047%2C69%2050%2C71%2053%2C69%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_lion_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Lion)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-elephant": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_elephant_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%231E1914%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23110E0B%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23060504%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_elephant_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_elephant_sapphire%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%233A86C8%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%2314365D%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_elephant_ivory%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%220%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23F2EDE2%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23D9CFBC%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_elephant_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Elephant%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Elephant%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_elephant_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.5%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_elephant_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Elephant)%22%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2240%2C32%2018%2C22%2013%2C38%2022%2C58%2035%2C54%22%20fill%3D%22%232B2117%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2240%2C32%2018%2C22%2025%2C36%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2218%2C22%2013%2C38%2023%2C38%22%20fill%3D%22%23AA7A1E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2213%2C38%2022%2C58%2028%2C48%22%20fill%3D%22%235A3E0C%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2223%2C38%2028%2C48%2035%2C54%22%20fill%3D%22%233D2908%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2220%2C32%2025%2C27%2028%2C34%2023%2C39%22%20fill%3D%22url(%23prev_elephant_sapphire)%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2260%2C32%2082%2C22%2087%2C38%2078%2C58%2065%2C54%22%20fill%3D%22%23221A12%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2260%2C32%2082%2C22%2075%2C36%22%20fill%3D%22%23FFE58F%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2282%2C22%2087%2C38%2077%2C38%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2287%2C38%2078%2C58%2072%2C48%22%20fill%3D%22%238C6212%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2277%2C38%2072%2C48%2065%2C54%22%20fill%3D%22%234A3106%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2280%2C32%2075%2C27%2072%2C34%2077%2C39%22%20fill%3D%22url(%23prev_elephant_sapphire)%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C18%2040%2C26%2050%2C34%22%20fill%3D%22%23FFE58F%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C18%2060%2C26%2050%2C34%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2240%2C26%2034%2C36%2043%2C42%2050%2C34%22%20fill%3D%22%23AA7A1E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2260%2C26%2066%2C36%2057%2C42%2050%2C34%22%20fill%3D%22%237D550C%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C24%2053%2C28%2050%2C32%2047%2C28%22%20fill%3D%22url(%23prev_elephant_sapphire)%22%20stroke%3D%22%23FFE58F%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2236%2C36%2042%2C40%2037%2C42%22%20fill%3D%22%23E9C46A%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2264%2C36%2058%2C40%2063%2C42%22%20fill%3D%22%23E9C46A%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpath%20d%3D%22M38%2C54%20C30%2C62%2026%2C72%2032%2C80%20C34%2C74%2038%2C64%2042%2C57%20Z%22%20fill%3D%22url(%23prev_elephant_ivory)%22%20stroke%3D%22%23AA8232%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M62%2C54%20C70%2C62%2074%2C72%2068%2C80%20C66%2C74%2062%2C64%2058%2C57%20Z%22%20fill%3D%22url(%23prev_elephant_ivory)%22%20stroke%3D%22%23AA8232%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2243%2C42%2057%2C42%2055%2C50%2045%2C50%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2245%2C50%2055%2C50%2054%2C58%2046%2C58%22%20fill%3D%22%23AA7A1E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2246%2C58%2054%2C58%2053%2C66%2047%2C66%22%20fill%3D%22%237D550C%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2247%2C66%2053%2C66%2052%2C74%2048%2C74%22%20fill%3D%22%235A3D08%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2248%2C74%2052%2C74%2050%2C82%22%20fill%3D%22%233D2905%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_elephant_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Elephant)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-leopard": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_leopard_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23231C14%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23120E0A%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23060504%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_leopard_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_leopard_amber%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23B5651D%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%238C4410%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_leopard_emerald%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%2352B788%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%231B4332%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_leopard_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.35%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.05%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Leopard%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Leopard%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_leopard_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.4%22%20stroke-dasharray%3D%222%202%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22%23B5651D%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_leopard_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Leopard)%22%3E%0A%20%20%0A%20%20%3Cpath%20d%3D%22M22%2C30%20C20%2C17%2035%2C15%2039%2C27%20Z%22%20fill%3D%22%23D4AF37%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M25%2C28%20C24%2C20%2033%2C19%2035%2C26%20Z%22%20fill%3D%22%231A120C%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M78%2C30%20C80%2C17%2065%2C15%2061%2C27%20Z%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M75%2C28%20C76%2C20%2067%2C19%2065%2C26%20Z%22%20fill%3D%22%23120E0A%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C21%2035%2C28%2050%2C38%22%20fill%3D%22%23FFE58F%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C21%2065%2C28%2050%2C38%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M35%2C28%20Q18%2C38%2023%2C56%20Q28%2C68%2039%2C64%20L50%2C38%20Z%22%20fill%3D%22%23C18F28%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M65%2C28%20Q82%2C38%2077%2C56%20Q72%2C68%2061%2C64%20L50%2C38%20Z%22%20fill%3D%22%23A3731B%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2236%2C38%2046%2C41%2038%2C45%22%20fill%3D%22url(%23prev_leopard_emerald)%22%20stroke%3D%22%23120E0A%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2264%2C38%2054%2C41%2062%2C45%22%20fill%3D%22url(%23prev_leopard_emerald)%22%20stroke%3D%22%23120E0A%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C38%2044%2C53%2050%2C56%22%20fill%3D%22%23F4A261%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C38%2056%2C53%2050%2C56%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2244%2C53%2056%2C53%2050%2C58%22%20fill%3D%22%23B5651D%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M44%2C58%20Q35%2C62%2043%2C67%20Q50%2C62%2050%2C58%20Z%22%20fill%3D%22%23FDFBF7%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M56%2C58%20Q65%2C62%2057%2C67%20Q50%2C62%2050%2C58%20Z%22%20fill%3D%22%23E8DFD1%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2244%2C67%2056%2C67%2050%2C75%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2247%2C75%2053%2C75%2050%2C79%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_leopard_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Leopard)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-panther": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_panther_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23141118%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%230B090E%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23030205%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_panther_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_panther_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Panther%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Panther%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_panther_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.4%22%20stroke-dasharray%3D%222%202%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_panther_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Panther)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M22%2C33%20C18%2C18%2034%2C16%2039%2C27%20Z%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222.2%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M78%2C33%20C82%2C18%2066%2C16%2061%2C27%20Z%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222.2%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C21%2037%2C28%2050%2C37%22%20fill%3D%22%233A3A48%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C21%2063%2C28%2050%2C37%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2237%2C28%2026%2C34%2036%2C41%2050%2C37%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2263%2C28%2074%2C34%2064%2C41%2050%2C37%22%20fill%3D%22%231C1C24%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2226%2C34%2018%2C46%2032%2C54%2036%2C41%22%20fill%3D%22%233A3A48%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2218%2C46%2025%2C62%2038%2C62%2032%2C54%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2274%2C34%2082%2C46%2068%2C54%2064%2C41%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2282%2C46%2075%2C62%2062%2C62%2068%2C54%22%20fill%3D%22%231C1C24%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C37%2043%2C53%2050%2C56%22%20fill%3D%22%233A3A48%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C37%2057%2C53%2050%2C56%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2243%2C53%2057%2C53%2050%2C59%22%20fill%3D%22%231C1C24%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2243%2C59%2033%2C56%2040%2C68%2050%2C65%22%20fill%3D%22%233A3A48%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2257%2C59%2067%2C56%2060%2C68%2050%2C65%22%20fill%3D%22%232B2B36%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2241%2C68%2059%2C68%2050%2C78%22%20fill%3D%22%233A3A48%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2246%2C78%2054%2C78%2050%2C83%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_panther_sheen)%22%2F%3E%0A%20%20%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Panther)%22%20pointer-events%3D%22none%22%2F%3E%0A%3C%2Fsvg%3E",
  "avatar-emblem-buffalo": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_buffalo_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23241E18%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%2314100C%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23060504%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_buffalo_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_buffalo_copper%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23E28743%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2260%25%22%20stop-color%3D%22%23B87333%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%237A3E1D%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_buffalo_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Buffalo%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Buffalo%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_buffalo_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.5%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22url(%23prev_buffalo_copper)%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_buffalo_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Buffalo)%22%3E%0A%20%20%0A%20%20%3Cpath%20d%3D%22M50%2C22%20C42%2C16%2026%2C17%2018%2C30%20C13%2C38%2015%2C48%2024%2C46%20C28%2C45%2032%2C38%2040%2C32%20C46%2C28%2049%2C27%2050%2C27%20Z%22%20fill%3D%22url(%23prev_buffalo_gold)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M50%2C22%20C58%2C16%2074%2C17%2082%2C30%20C87%2C38%2085%2C48%2076%2C46%20C72%2C45%2068%2C38%2060%2C32%20C54%2C28%2051%2C27%2050%2C27%20Z%22%20fill%3D%22url(%23prev_buffalo_gold)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C22%2041%2C28%2050%2C33%2059%2C28%22%20fill%3D%22%23AA7A1E%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2220%2C44%2014%2C48%2024%2C53%22%20fill%3D%22url(%23prev_buffalo_copper)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2280%2C44%2086%2C48%2076%2C53%22%20fill%3D%22url(%23prev_buffalo_copper)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C33%2037%2C42%2050%2C52%22%20fill%3D%22url(%23prev_buffalo_copper)%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C33%2063%2C42%2050%2C52%22%20fill%3D%22%238C461E%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2237%2C42%2030%2C58%2042%2C62%2050%2C52%22%20fill%3D%22%232E231B%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2263%2C42%2070%2C58%2058%2C62%2050%2C52%22%20fill%3D%22%23231B15%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2235%2C46%2042%2C48%2037%2C51%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2265%2C46%2058%2C48%2063%2C51%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2242%2C62%2058%2C62%2055%2C75%2045%2C75%22%20fill%3D%22url(%23prev_buffalo_copper)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2245%2C75%2055%2C75%2050%2C81%22%20fill%3D%22%23AA7A1E%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_buffalo_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Buffalo)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-crocodile": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_crocodile_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%2314221A%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%230C1610%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23040805%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_crocodile_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_crocodile_emeraldLight%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%2352B788%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%232D6A4F%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_crocodile_emeraldDark%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%232D6A4F%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%231B4332%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_crocodile_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Crocodile%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Crocodile%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_crocodile_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.4%22%20stroke-dasharray%3D%222%202%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22%2352B788%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_crocodile_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Crocodile)%22%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C15%2039%2C24%2050%2C28%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C15%2061%2C24%2050%2C28%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2239%2C24%2028%2C21%2034%2C31%2043%2C29%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2261%2C24%2072%2C21%2066%2C31%2057%2C29%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M28%2C28%20C24%2C35%2034%2C42%2041%2C37%20C39%2C30%2033%2C27%2028%2C28%20Z%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M72%2C28%20C76%2C35%2066%2C42%2059%2C37%20C61%2C30%2067%2C27%2072%2C28%20Z%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C28%2041%2C37%2050%2C47%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C28%2059%2C37%2050%2C47%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2241%2C37%2036%2C44%2043%2C49%2050%2C47%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2259%2C37%2064%2C44%2057%2C49%2050%2C47%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C47%2042%2C57%2050%2C65%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C47%2058%2C57%2050%2C65%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2243%2C49%2036%2C54%2041%2C64%2050%2C65%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2257%2C49%2064%2C54%2059%2C64%2050%2C65%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C65%2042%2C74%2050%2C80%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C65%2058%2C74%2050%2C80%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2241%2C64%2038%2C71%2044%2C79%2050%2C80%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2259%2C64%2062%2C71%2056%2C79%2050%2C80%22%20fill%3D%22url(%23prev_crocodile_emeraldLight)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M43%2C79%20C43%2C84%2057%2C84%2057%2C79%20Z%22%20fill%3D%22url(%23prev_crocodile_emeraldDark)%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%221.8%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_crocodile_sheen)%22%2F%3E%0A%20%20%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Crocodile)%22%20pointer-events%3D%22none%22%2F%3E%0A%3C%2Fsvg%3E",
  "avatar-emblem-giraffe": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_giraffe_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23221B13%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23130F0A%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23060504%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_giraffe_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_giraffe_amber%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23F4A261%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2260%25%22%20stop-color%3D%22%23D48B30%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23A25712%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_giraffe_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Giraffe%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Giraffe%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_giraffe_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.5%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22url(%23prev_giraffe_amber)%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_giraffe_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Giraffe)%22%3E%0A%20%20%0A%20%20%3Cline%20x1%3D%2244%22%20y1%3D%2224%22%20x2%3D%2242%22%20y2%3D%2215%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%0A%20%20%3Cline%20x1%3D%2256%22%20y1%3D%2224%22%20x2%3D%2258%22%20y2%3D%2215%22%20stroke%3D%22%23D4AF37%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2238%2C24%2026%2C22%2036%2C29%22%20fill%3D%22%23F4A261%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2262%2C24%2074%2C22%2064%2C29%22%20fill%3D%22%23D4AF37%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C22%2041%2C30%2050%2C38%2059%2C30%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2245%2C36%2055%2C36%2053%2C46%2047%2C46%22%20fill%3D%22%238C461E%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2244%2C46%2056%2C46%2062%2C82%2038%2C82%22%20fill%3D%22%23F4A261%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2246%2C50%2054%2C49%2052%2C56%2045%2C55%22%20fill%3D%22%23994D18%22%20stroke%3D%22%23FFE58F%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2243%2C59%2050%2C58%2048%2C66%2041%2C65%22%20fill%3D%22%237A380E%22%20stroke%3D%22%23FFE58F%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2253%2C60%2059%2C61%2058%2C68%2051%2C67%22%20fill%3D%22%23B5651D%22%20stroke%3D%22%23FFE58F%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2245%2C70%2054%2C69%2056%2C79%2043%2C78%22%20fill%3D%22%23994D18%22%20stroke%3D%22%23FFE58F%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_giraffe_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Giraffe)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-eagle": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_eagle_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%2316202E%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%230E1622%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%2305080E%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_eagle_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_eagle_nightBlue%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%232B4C7E%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2260%25%22%20stop-color%3D%22%231D3557%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%230F1F38%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_eagle_ivory%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%220%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23F4EFE6%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23DCD4C4%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_eagle_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Eagle%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Eagle%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_eagle_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.5%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22url(%23prev_eagle_nightBlue)%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_eagle_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Eagle)%22%3E%0A%20%20%0A%20%20%3Cpath%20d%3D%22M15%2C44%20Q28%2C24%2045%2C32%20L40%2C54%20Q25%2C56%2015%2C44%20Z%22%20fill%3D%22url(%23prev_eagle_nightBlue)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M85%2C44%20Q72%2C24%2055%2C32%20L60%2C54%20Q75%2C56%2085%2C44%20Z%22%20fill%3D%22url(%23prev_eagle_nightBlue)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2240%2C68%2050%2C82%2060%2C68%2050%2C72%22%20fill%3D%22%23D4AF37%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C18%2036%2C28%2044%2C48%2050%2C44%22%20fill%3D%22url(%23prev_eagle_ivory)%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C18%2064%2C28%2056%2C48%2050%2C44%22%20fill%3D%22%23E8DFD1%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2241%2C32%2047%2C34%2043%2C37%22%20fill%3D%22%23FFD700%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2259%2C32%2053%2C34%2057%2C37%22%20fill%3D%22%23FFD700%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpath%20d%3D%22M44%2C42%20Q50%2C40%2056%2C42%20L53%2C54%20Q50%2C66%2048%2C58%20L44%2C42%20Z%22%20fill%3D%22%23FFC300%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.4%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2248%2C46%2052%2C46%2050%2C56%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_eagle_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Eagle)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-cheetah": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%20width%3D%22100%22%20height%3D%22100%22%3E%0A%20%20%0A%20%20%3Cdefs%3E%0A%20%20%20%20%3CradialGradient%20id%3D%22prev_cheetah_ebony%22%20cx%3D%2250%25%22%20cy%3D%2250%25%22%20r%3D%2250%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23241C12%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2270%25%22%20stop-color%3D%22%23140F09%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23060503%22%2F%3E%0A%20%20%20%20%3C%2FradialGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_cheetah_gold%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFF3B0%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23D4AF37%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2275%25%22%20stop-color%3D%22%23996515%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%234F3608%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_cheetah_saffron%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFB703%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2260%25%22%20stop-color%3D%22%23F4A261%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23E76F51%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%20%20%3ClinearGradient%20id%3D%22prev_cheetah_sheen%22%20x1%3D%220%25%22%20y1%3D%220%25%22%20x2%3D%22100%25%22%20y2%3D%22100%25%22%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.32%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%2235%25%22%20stop-color%3D%22%23FFFFFF%22%20stop-opacity%3D%220.04%22%2F%3E%0A%20%20%20%20%20%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23000000%22%20stop-opacity%3D%220.25%22%2F%3E%0A%20%20%20%20%3C%2FlinearGradient%3E%0A%20%20%0A%20%20%20%20%3Cfilter%20id%3D%22prevBlur_Cheetah%22%3E%3CfeGaussianBlur%20stdDeviation%3D%220.7%22%2F%3E%3C%2Ffilter%3E%0A%20%20%20%20%3Cpattern%20id%3D%22prevWm_Cheetah%22%20width%3D%2270%22%20height%3D%2270%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate(-30)%22%3E%0A%20%20%20%20%20%20%3Ctext%20x%3D%220%22%20y%3D%2235%22%20fill%3D%22%23D4AF37%22%20fill-opacity%3D%220.35%22%20font-size%3D%227.5%22%20font-family%3D%22sans-serif%22%20font-weight%3D%22bold%22%3EAFRISOS%20APERCU%3C%2Ftext%3E%0A%20%20%20%20%3C%2Fpattern%3E%0A%20%20%3C%2Fdefs%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2248%22%20fill%3D%22url(%23prev_cheetah_gold)%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2246%22%20fill%3D%22none%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.3%22%20stroke-dasharray%3D%221.5%202.5%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2244.2%22%20fill%3D%22none%22%20stroke%3D%22url(%23prev_cheetah_saffron)%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2243.5%22%20fill%3D%22url(%23prev_cheetah_ebony)%22%2F%3E%0A%20%20%3Cg%20filter%3D%22url(%23prevBlur_Cheetah)%22%3E%0A%20%20%0A%20%20%3Cpath%20d%3D%22M25%2C28%20C23%2C19%2033%2C18%2037%2C26%20Z%22%20fill%3D%22%23D4AF37%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M27%2C27%20C26%2C22%2031%2C21%2034%2C25%20Z%22%20fill%3D%22%23120E0A%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M75%2C28%20C77%2C19%2067%2C18%2063%2C26%20Z%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M73%2C27%20C74%2C22%2069%2C21%2066%2C25%20Z%22%20fill%3D%22%23120E0A%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C22%2038%2C29%2050%2C38%22%20fill%3D%22%23FFE58F%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C22%2062%2C29%2050%2C38%22%20fill%3D%22url(%23prev_cheetah_saffron)%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2238%2C29%2027%2C42%2038%2C48%2050%2C38%22%20fill%3D%22%23E9C46A%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2262%2C29%2073%2C42%2062%2C48%2050%2C38%22%20fill%3D%22%23C8972E%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2238%2C36%2046%2C39%2040%2C43%22%20fill%3D%22%23FFB703%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2262%2C36%2054%2C39%2060%2C43%22%20fill%3D%22%23FFB703%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%0A%20%20%0A%20%20%0A%20%20%3Cpath%20d%3D%22M43%2C41%20C43%2C47%2045%2C54%2044%2C64%22%20stroke%3D%22%23110E0A%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20fill%3D%22none%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M57%2C41%20C57%2C47%2055%2C54%2056%2C64%22%20stroke%3D%22%23110E0A%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20fill%3D%22none%22%2F%3E%0A%20%20%0A%20%20%3Cpolygon%20points%3D%2250%2C38%2046%2C54%2050%2C57%22%20fill%3D%22%23F4A261%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2250%2C38%2054%2C54%2050%2C57%22%20fill%3D%22%23D4AF37%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2246%2C54%2054%2C54%2050%2C58%22%20fill%3D%22%23110E0A%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M45%2C58%20Q38%2C62%2044%2C66%20Q50%2C62%2050%2C58%20Z%22%20fill%3D%22%23FDFBF7%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M55%2C58%20Q62%2C62%2056%2C66%20Q50%2C62%2050%2C58%20Z%22%20fill%3D%22%23E8DFD1%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3Cpolygon%20points%3D%2245%2C66%2055%2C66%2050%2C75%22%20fill%3D%22%23FFE58F%22%20stroke%3D%22%232B1E09%22%20stroke-width%3D%221.2%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%20%20%3Cpath%20d%3D%22M12%2C24%20Q50%2C-10%2088%2C24%20L78%2C34%20Q50%2C6%2022%2C34%20Z%22%20fill%3D%22url(%23prev_cheetah_sheen)%22%2F%3E%0A%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22url(%23prevWm_Cheetah)%22%20pointer-events%3D%22none%22%2F%3E%3C%2Fsvg%3E",
  "avatar-emblem-gorilla": toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_gorilla_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1C1F26"/>
      <stop offset="70%" stop-color="#0F1117"/>
      <stop offset="100%" stop-color="#050608"/>
    </radialGradient>
    <linearGradient id="prev_gorilla_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_gorilla_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.28"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Gorilla"><feGaussianBlur stdDeviation="0.7"/></filter>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_gorilla_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.6"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#8A8E99" stroke-width="1.6"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_gorilla_ebony)"/>
  <g filter="url(#prevBlur_Gorilla)">
    <path d="M33,24 Q36,12 50,11 L50,21 L33,24 Z" fill="#8A8E99" stroke="#D4AF37" stroke-width="2"/>
    <path d="M67,24 Q64,12 50,11 L50,21 L67,24 Z" fill="#7D818C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="33,24 50,21 50,30 27,32" fill="#4A4F5C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="67,24 50,21 50,30 73,32" fill="#414652" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="27,32 19,40 20,56 28,50 29,37" fill="#4A4F5C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="73,32 81,40 80,56 72,50 71,37" fill="#414652" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="20,56 22,71 33,81 33,67 28,50" fill="#4A4F5C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="80,56 78,71 67,81 67,67 72,50" fill="#3E434F" stroke="#D4AF37" stroke-width="2"/>
    <path d="M50,39 C44,33 34,33 29,37 L28,50 L33,67 L50,74 L67,67 L72,50 L71,37 C66,33 56,33 50,39 Z" fill="#1E2026" stroke="#D4AF37" stroke-width="2.2"/>
    <path d="M25,32 L50,29 L75,32 L72,39 C65,35 56,36 50,40 C44,36 35,35 28,39 Z" fill="#14161B" stroke="#D4AF37" stroke-width="2.2"/>
    <polygon points="31,71 50,73 69,71 65,83 50,86 35,83" fill="#4A4F5C" stroke="#D4AF37" stroke-width="2.2"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_gorilla_sheen)"/>
</svg>`),
  "avatar-emblem-rhino": toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_rhino_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#241D18"/>
      <stop offset="70%" stop-color="#14100D"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="prev_rhino_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_rhino_ivoryGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFDF7"/>
      <stop offset="45%" stop-color="#FFE58F"/>
      <stop offset="100%" stop-color="#C89628"/>
    </linearGradient>
    <linearGradient id="prev_rhino_copper" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E08A4B"/>
      <stop offset="55%" stop-color="#B87333"/>
      <stop offset="100%" stop-color="#78421B"/>
    </linearGradient>
    <linearGradient id="prev_rhino_copperGrey" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#8A796E"/>
      <stop offset="55%" stop-color="#685A52"/>
      <stop offset="100%" stop-color="#463C37"/>
    </linearGradient>
    <linearGradient id="prev_rhino_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Rhino"><feGaussianBlur stdDeviation="0.7"/></filter>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_rhino_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#prev_rhino_copper)" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_rhino_ebony)"/>
  <g filter="url(#prevBlur_Rhino)">
    <polygon points="50,26 45,14 56,22" fill="url(#prev_rhino_copperGrey)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="69,28 79,16 76,33" fill="url(#prev_rhino_copper)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="56,22 76,33 83,52 67,54 52,36" fill="url(#prev_rhino_copperGrey)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="67,54 83,52 78,73 60,72" fill="url(#prev_rhino_copper)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="44,32 56,22 67,54 48,56 36,44" fill="url(#prev_rhino_copper)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="48,56 67,54 60,72 41,74 33,62" fill="url(#prev_rhino_copperGrey)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="20,54 36,44 48,56 33,62 19,68" fill="url(#prev_rhino_copperGrey)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="19,68 33,62 41,74 58,79 39,83 24,78" fill="url(#prev_rhino_copper)" stroke="#D4AF37" stroke-width="2"/>
    <path d="M20,54 C15,39 15,24 19,13 C27,23 32,36 35,48 Z" fill="url(#prev_rhino_ivoryGold)" stroke="#D4AF37" stroke-width="2.4"/>
    <path d="M36,44 C33,33 34,24 37,18 C43,25 46,33 48,41 Z" fill="url(#prev_rhino_ivoryGold)" stroke="#D4AF37" stroke-width="2.2"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_rhino_sheen)"/>
</svg>`),
  "avatar-emblem-hippo": toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_hippo_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#151C28"/>
      <stop offset="70%" stop-color="#0C1018"/>
      <stop offset="100%" stop-color="#04060A"/>
    </radialGradient>
    <linearGradient id="prev_hippo_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_hippo_slate" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#64789E"/>
      <stop offset="50%" stop-color="#4A5A78"/>
      <stop offset="100%" stop-color="#313D54"/>
    </linearGradient>
    <linearGradient id="prev_hippo_ivory" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="65%" stop-color="#F5EFE4"/>
      <stop offset="100%" stop-color="#D9CEB8"/>
    </linearGradient>
    <linearGradient id="prev_hippo_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Hippo"><feGaussianBlur stdDeviation="0.7"/></filter>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_hippo_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#4A5A78" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_hippo_ebony)"/>
  <g filter="url(#prevBlur_Hippo)">
    <polygon points="28,28 34,17 44,20 43,31" fill="#5E7296" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="72,28 66,17 56,20 57,31" fill="#4A5A78" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="43,31 57,31 64,44 50,48 36,44" fill="#5E7296" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="28,28 43,31 36,44 18,49 21,36" fill="#4A5A78" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="72,28 57,31 64,44 82,49 79,36" fill="#39465E" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="18,49 36,44 50,48 64,44 82,49 77,57 50,55 23,57" fill="url(#prev_hippo_slate)" stroke="#D4AF37" stroke-width="2.2"/>
    <polygon points="23,57 50,55 77,57 73,74 50,78 27,74" fill="#3D1722" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="30,74 34,56 41,75" fill="url(#prev_hippo_ivory)" stroke="#D4AF37" stroke-width="2.2"/>
    <polygon points="70,74 66,56 59,75" fill="url(#prev_hippo_ivory)" stroke="#D4AF37" stroke-width="2.2"/>
    <polygon points="25,72 41,75 50,77 59,75 75,72 67,83 50,86 33,83" fill="#4A5A78" stroke="#D4AF37" stroke-width="2.2"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_hippo_sheen)"/>
</svg>`),
  "avatar-emblem-zebra": toSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_zebra_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1E1B16"/>
      <stop offset="70%" stop-color="#100E0B"/>
      <stop offset="100%" stop-color="#050403"/>
    </radialGradient>
    <linearGradient id="prev_zebra_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_zebra_ivory" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="60%" stop-color="#FDFBF7"/>
      <stop offset="100%" stop-color="#E6DEC8"/>
    </linearGradient>
    <linearGradient id="prev_zebra_blackFacet" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#23232B"/>
      <stop offset="100%" stop-color="#121217"/>
    </linearGradient>
    <linearGradient id="prev_zebra_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Zebra"><feGaussianBlur stdDeviation="0.7"/></filter>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_zebra_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#FDFBF7" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_zebra_ebony)"/>
  <g filter="url(#prevBlur_Zebra)">
    <polygon points="50,10 43,19 46,27 50,25" fill="#FFF3B0" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,10 57,19 54,27 50,25" fill="url(#prev_zebra_gold)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="38,27 25,13 28,26 34,32" fill="url(#prev_zebra_ivory)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="62,27 75,13 72,26 66,32" fill="url(#prev_zebra_ivory)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,25 34,32 50,39 66,32" fill="url(#prev_zebra_ivory)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="34,32 29,40 50,47 50,39" fill="url(#prev_zebra_blackFacet)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="66,32 71,40 50,47 50,39" fill="#15151C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="29,40 31,50 50,56 50,47" fill="url(#prev_zebra_ivory)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="71,40 69,50 50,56 50,47" fill="#EFE8DC" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="31,50 34,59 50,64 50,56" fill="url(#prev_zebra_blackFacet)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="69,50 66,59 50,64 50,56" fill="#15151C" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="34,59 37,68 50,72 50,64" fill="url(#prev_zebra_ivory)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="66,59 63,68 50,72 50,64" fill="#EFE8DC" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="37,68 50,72 63,68 59,80 50,85 41,80" fill="url(#prev_zebra_blackFacet)" stroke="#D4AF37" stroke-width="2.2"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_zebra_sheen)"/>
</svg>`)
};

export const DEGRADED_PREMIUM_PREVIEWS: Record<string, string> = Object.fromEntries(
  Object.entries(RAW_PREMIUM_PREVIEWS).map(([k, v]) => [k, sanitizeAvatarSvgUri(v)])
);

const RAW_INITIAL_AVATAR_CATALOG: AvatarShopItem[] = [
  // --- COLLECTION TOTEMS & PRESTIGE D'AFRIQUE (9 AVATARS PREMIUM - DRAFT) ---
  {
    id: 'avatar-emblem-lion',
    name: 'Lion — Roi Majestueux',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'LEGENDAIRE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-lion'],
    priceTokens: 50,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 10,
    description: "Emblème royal du Lion d'Afrique en médaillon d'or ciselé, ivoire et ambre impérial.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-elephant',
    name: 'Éléphant — Gardien Sacré',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-elephant'],
    priceTokens: 30,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 11,
    description: "Emblème noble de l'Éléphant d'Afrique, défenses d'ivoire sculpté et géométrie d'or et saphir.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-leopard',
    name: 'Léopard — Œil de Braise',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-leopard'],
    priceTokens: 30,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 12,
    description: "Emblème félin d'agilité et de prestance, rosettes d'ambre ardent, regard émeraude et or ébène.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-panther',
    name: 'Panthère Noire — Ombre Royale',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'LEGENDAIRE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-panther'],
    priceTokens: 50,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 13,
    description: "Emblème souverain de la Panthère noire, pelage velouté d'ébène aux arêtes d'or ciselé et regard jaune vif étincelant.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-buffalo',
    name: 'Buffle du Cap — Casque Invincible',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-buffalo'],
    priceTokens: 35,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 14,
    description: "Emblème de puissance souveraine, larges cornes courbes en bouclier royal et facettes de cuivre pur.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-crocodile',
    name: 'Crocodile du Nil — Écailles Sacrées',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-crocodile'],
    priceTokens: 35,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 15,
    description: "Emblème protecteur des eaux africaines, museau cuirassé, dents d'ivoire sculpté et écailles d'émeraude profonde.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-giraffe',
    name: 'Girafe — Étoile de la Savane',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'RARE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-giraffe'],
    priceTokens: 25,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 16,
    description: "Emblème d'élégance et de vision haute, ossicônes coiffés d'or et plaques géométriques d'ambre ardent.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-eagle',
    name: 'Aigle Pêcheur — Souverain des Airs',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'LEGENDAIRE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-eagle'],
    priceTokens: 45,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 17,
    description: "Emblème impérial de l'aigle pêcheur africain, tête d'ivoire pur, grand bec d'or étincelant et ailes déployées bleu nuit.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-cheetah',
    name: 'Guépard — Flèche d’Or',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'RARE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-cheetah'],
    priceTokens: 25,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 18,
    description: "Emblème félin de vitesse pure, larmes noires sacrées descendant des yeux ambrés et taches d'ébène sur robe safran.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-gorilla',
    name: 'Gorille à Dos Argenté — Patriarche d’Argent',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'LEGENDAIRE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-gorilla'],
    priceTokens: 50,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 19,
    description: "Emblème souverain du Gorille à dos argenté, crête sagittale haute, sourcils lourds et fourrure anthracite aux reflets d'argent pur.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-rhino',
    name: 'Rhinocéros — Bastion d’Ivoire',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-rhino'],
    priceTokens: 35,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 20,
    description: "Emblème de force indomptable, double corne d'ivoire doré dressée vers le ciel et cuirasse en plis de cuivre et gris.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-hippo',
    name: 'Hippopotame — Colosse du Fleuve',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-hippo'],
    priceTokens: 35,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 21,
    description: "Emblème gardien des grands fleuves d'Afrique, peau bleu-ardoise, regard haut perché et larges canines d'ivoire sculpté.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-zebra',
    name: 'Zèbre — Éclair de la Savane',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'RARE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['avatar-emblem-zebra'],
    priceTokens: 25,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 22,
    description: "Emblème d'harmonie et de liberté, rayures d'ébène et d'ivoire en facettes contrastées couronnées d'une crinière dressée d'or.",
    createdAt: new Date().toISOString()
  },

  // --- AVATARS EXISTANTS (EXTRAIT) ---
  { id: 'avatar-sentinelle-or', name: 'Sentinelle Dorée', category: '3d', type: 'AVATAR', rarity: 'RARE', style: '3D', theme: 'Officiel', tier: 'PREMIUM', previewUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g1" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="%23FFF3B0"/><stop offset="100%" stop-color="%23D4AF37"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(%23g1)" stroke="%23FFF" stroke-width="3"/><circle cx="38" cy="48" r="5" fill="%23000"/><circle cx="62" cy="48" r="5" fill="%23000"/><path d="M38 65 Q50 78 62 65" fill="none" stroke="%23000" stroke-width="4"/></svg>', priceTokens: 20, status: 'ACTIVE', badge: 'POPULAIRE', license: 'ORIGINAL', sortOrder: 1 },
  
  // --- COSMETIQUES : CADRES (FRAMES) ---
  { id: 'frame-royal-gold', name: 'Cadre Royal Doré', category: 'frames', type: 'FRAME', rarity: 'LEGENDAIRE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="46" stroke="%23D4AF37" stroke-width="8" stroke-dasharray="10 5"/><circle cx="50" cy="50" r="49" stroke="%23FFF3B0" stroke-width="2"/>'), priceTokens: 100, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 100, edition: { maxQuantity: 50, soldCount: 0 } },
  { id: 'frame-pagne-modern', name: 'Cadre Motif Pagne', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<rect x="5" y="5" width="90" height="90" rx="45" stroke="%23E67E22" stroke-width="10"/><path d="M10 50 L90 50 M50 10 L50 90" stroke="%23F1C40F" stroke-width="2" stroke-dasharray="4 2"/>'), priceTokens: 50, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 101 },
  { id: 'frame-pearls', name: 'Cercle de Perles', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="44" stroke="%23E8DFD1" stroke-width="6" stroke-dasharray="0.1 8" stroke-linecap="round"/>'), priceTokens: 30, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 102 },
  { id: 'frame-simple-ebony', name: 'Cadre Ébène Pur', category: 'frames', type: 'FRAME', rarity: 'COMMUN', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="47" stroke="%233D2A1D" stroke-width="6"/>'), priceTokens: 10, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 103 },
  { id: 'frame-ivory-aura', name: 'Cadre Aura Ivoire', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="48" stroke="%23FDFBF7" stroke-width="4" opacity="0.8"/><circle cx="50" cy="50" r="45" stroke="%23E8DFD1" stroke-width="1"/>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 104 },
  { id: 'frame-ebony-gold', name: 'Cadre Ébène & Or', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="47" stroke="%231A1A1A" stroke-width="6"/><path d="M20 20 L30 30 M80 20 L70 30 M20 80 L30 70 M80 80 L70 70" stroke="%23D4AF37" stroke-width="4" stroke-linecap="round"/>'), priceTokens: 60, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 105 },

  // --- COSMETIQUES : AURAS ---
  { id: 'aura-golden-breath', name: 'Souffle Doré', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="40" fill="url(%23grad-gold)" opacity="0.6"><animate attributeName="r" values="35;45;35" dur="3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.2;0.6;0.2" dur="3s" repeatCount="indefinite"/></circle><defs><radialGradient id="grad-gold"><stop offset="0%" stop-color="%23D4AF37" stop-opacity="0"/><stop offset="100%" stop-color="%23D4AF37"/></radialGradient></defs>'), priceTokens: 80, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 200 },
  { id: 'aura-fire-embers', name: 'Braises Ardentes', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: '3D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="42" stroke="%23FF4500" stroke-width="4" stroke-dasharray="2 10"><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="10s" repeatCount="indefinite"/></circle>'), priceTokens: 45, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 201 },
  { id: 'aura-night-glow', name: 'Éclat Nocturne', category: 'auras', type: 'AURA', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="45" stroke="%2300008B" stroke-width="10" opacity="0.3"/><circle cx="50" cy="50" r="45" stroke="%2300BFFF" stroke-width="2" stroke-dasharray="1 15" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="360 50 50" to="0 50 50" dur="5s" repeatCount="indefinite"/></circle>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 202 },
  { id: 'aura-solar-halo', name: 'Halo Solaire', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="43" stroke="%23F1C40F" stroke-width="2" stroke-dasharray="4 4" opacity="0.6"><animate attributeName="stroke-width" values="1;4;1" dur="2s" repeatCount="indefinite"/></circle>'), priceTokens: 40, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 203 },
  { id: 'aura-ancestral-prot', name: 'Ancestrale', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M10 50 Q50 10 90 50 Q50 90 10 50" stroke="%23D4AF37" stroke-width="2" fill="none" opacity="0.4"><animate attributeName="opacity" values="0.1;0.5;0.1" dur="4s" repeatCount="indefinite"/></path><circle cx="50" cy="50" r="48" stroke="%23D4AF37" stroke-width="1" stroke-dasharray="2 2"/>'), priceTokens: 95, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 204, edition: { maxQuantity: 20, soldCount: 0 } },
  { id: 'aura-blue-vibe', name: 'Vibration Bleue', category: 'auras', type: 'AURA', rarity: 'COMMUN', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="42" stroke="%233498DB" stroke-width="2" opacity="0.3"/>'), priceTokens: 5, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 205 },
  
  // --- COSMETIQUES : ACCESSOIRES ---
  { id: 'acc-cool-shades', name: 'Lunettes Stylées', category: 'acc', type: 'ACCESSORY', rarity: 'RARE', style: 'FLAT_2D', theme: 'Style', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M25 45 Q35 45 45 45 M55 45 Q65 45 75 45" stroke="black" stroke-width="6" stroke-linecap="round"/><path d="M25 45 L20 40 M75 45 L80 40" stroke="black" stroke-width="2"/>'), priceTokens: 15, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 300 },
  { id: 'acc-crown-small', name: 'Petite Couronne', category: 'acc', type: 'ACCESSORY', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Royal', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M30 40 L35 30 L50 40 L65 30 L70 40 Z" fill="%23D4AF37" stroke="%23B5952F" stroke-width="2"/>'), priceTokens: 40, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 301 },
  { id: 'acc-detective-hat', name: 'Chapeau Détective', category: 'acc', type: 'ACCESSORY', rarity: 'RARE', style: 'MINIMAL', theme: 'Mystère', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M20 40 L80 40 M30 40 L30 25 Q50 20 70 25 L70 40" stroke="%233D2A1D" stroke-width="4" fill="%233D2A1D"/>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 302 },

  // --- AVATARS GRATUITS (CITOYEN & 3D) ---
  { id: '3d-kofi', name: 'Kofi 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kofi&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1001 },
  { id: '3d-amina', name: 'Amina 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Amina&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1002 },
  { id: '3d-bakary', name: 'Bakary 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bakary&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1003 },
  { id: '3d-fatou', name: 'Fatou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Fatou&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1004 },
  { id: '3d-yao', name: 'Yao 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Yao&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1005 },
  { id: '3d-aya', name: 'Aya 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Aya&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1006 },
  { id: '3d-sekou', name: 'Sékou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sekou&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1007 },
  { id: '3d-mariam', name: 'Mariam 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Mariam&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1008 },
  { id: '3d-alpha-bot', name: 'Sentinelle Alpha', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AlphaSentinel&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1009 },
  { id: '3d-raphael-bot', name: 'Garde Raphaël', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=RaphaelGuardian&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1010 },
  { id: '3d-shield-bot', name: 'Bouclier V1', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=ShieldProtector&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1011 },
  { id: '3d-lorelei-ibrahim', name: 'Ibrahim 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Ibrahim&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Lorelei', sortOrder: 1012 },
  { id: '3d-lorelei-salimata', name: 'Salimata 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Salimata&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Lorelei', sortOrder: 1013 },
  { id: '3d-persona-mamadou', name: 'Mamadou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/personas/svg?seed=Mamadou&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Personas', sortOrder: 1014 },
];


/**
 * Grille de prix (en jetons) par type et par rareté : une seule règle pour tout le catalogue payant.
 * Les articles gratuits restent à 0. Aucun prix en F CFA n'est affiché ici : seuls les jetons comptent.
 */
export const AVATAR_PRICE_GRID: Record<AvatarType, Record<AvatarRarity, number>> = {
  AVATAR:    { COMMUN: 60, RARE: 120, EPIQUE: 200, LEGENDAIRE: 350 },
  FRAME:     { COMMUN: 30, RARE: 60,  EPIQUE: 120, LEGENDAIRE: 250 },
  AURA:      { COMMUN: 40, RARE: 80,  EPIQUE: 150, LEGENDAIRE: 300 },
  ACCESSORY: { COMMUN: 30, RARE: 60,  EPIQUE: 120, LEGENDAIRE: 220 }
};
export const gridPriceFor = (type: AvatarType, rarity: AvatarRarity): number => AVATAR_PRICE_GRID[type]?.[rarity] ?? 0;

// --- COLLECTION « MOTIFS & PAGNES D'AFRIQUE » (créations originales, motifs géométriques, sans dasharray) ---
const PAGNE_DIAMONDS = (color: string, r = 44) => [0, 45, 90, 135, 180, 225, 270, 315]
  .map((a) => `<g transform="rotate(${a} 50 50)"><path d="M50 ${50 - r - 4} L54 ${50 - r} L50 ${50 - r + 4} L46 ${50 - r} Z" fill="${color}"/></g>`).join('');
const PAGNE_ITEMS: AvatarShopItem[] = [
  { id: 'frame-wax-soleil', name: 'Cadre Wax Soleil', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="45" stroke="%23E67E22" stroke-width="8"/><circle cx="50" cy="50" r="40" stroke="%23F1C40F" stroke-width="2"/>' + [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => `<path transform="rotate(${a} 50 50)" d="M50 2 L50 9" stroke="%23C0392B" stroke-width="3" stroke-linecap="round"/>`).join('')),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 110, description: 'Un soleil wax orange et rouge autour de ton avatar.' },
  { id: 'frame-bogolan', name: 'Cadre Bogolan', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="45" stroke="%236B4A2B" stroke-width="9"/>' + [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340].map((a) => `<path transform="rotate(${a} 50 50)" d="M48 3 L52 7 M52 3 L48 7" stroke="%23F3E5C8" stroke-width="1.6" stroke-linecap="round"/>`).join('')),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 111, description: 'Terre brune et croix crème, inspirés des tissus de boue du Mali.' },
  { id: 'frame-kente', name: 'Cadre Kenté Royal', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<path d="M50 5 A45 45 0 0 1 95 50" stroke="%23D4AF37" stroke-width="9"/><path d="M95 50 A45 45 0 0 1 50 95" stroke="%23C0392B" stroke-width="9"/><path d="M50 95 A45 45 0 0 1 5 50" stroke="%23239B56" stroke-width="9"/><path d="M5 50 A45 45 0 0 1 50 5" stroke="%23111111" stroke-width="9"/><circle cx="50" cy="50" r="39.5" stroke="%23D4AF37" stroke-width="1.5"/>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 112, description: 'Or, rouge, vert et noir : les couleurs des grands tissages.' },
  { id: 'frame-wax-losanges', name: 'Cadre Wax Losanges', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="44" stroke="%231F618D" stroke-width="6"/>' + PAGNE_DIAMONDS('%23F4D03F')),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 113, description: 'Anneau bleu indigo orné de losanges dorés.' },
  { id: 'frame-pagne-royal', name: 'Cadre Pagne Impérial', category: 'frames', type: 'FRAME', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="47" stroke="%23D4AF37" stroke-width="5"/><circle cx="50" cy="50" r="40" stroke="%23C0392B" stroke-width="5"/>' + PAGNE_DIAMONDS('%23FFF3B0', 43.5)),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 114, edition: { maxQuantity: 100, soldCount: 0 }, description: 'Double anneau or et grenat, losanges impériaux. Édition limitée.' },
  { id: 'aura-pagne-vibrant', name: 'Pagne Vibrant', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<defs><radialGradient id="gpv"><stop offset="55%" stop-color="%23E67E22" stop-opacity="0"/><stop offset="100%" stop-color="%23E67E22"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(%23gpv)"><animate attributeName="opacity" values="0.35;0.9;0.35" dur="2.4s" repeatCount="indefinite"/></circle><circle cx="50" cy="50" r="48" stroke="%23C0392B" stroke-width="2" opacity="0.8"><animate attributeName="r" values="44;49;44" dur="2.4s" repeatCount="indefinite"/></circle>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 210, description: 'Une aura chaude orange et rouge qui bat comme un tambour.' },
  { id: 'aura-savane', name: 'Lueur de Savane', category: 'auras', type: 'AURA', rarity: 'RARE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<defs><radialGradient id="gsv"><stop offset="60%" stop-color="%23F4D03F" stop-opacity="0"/><stop offset="100%" stop-color="%23F5B041"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(%23gsv)"><animate attributeName="opacity" values="0.4;0.8;0.4" dur="3.5s" repeatCount="indefinite"/></circle>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 211, description: 'La lumière dorée de la savane au coucher du soleil.' },
  { id: 'aura-royale-pourpre', name: 'Aura Royale Pourpre', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<defs><radialGradient id="grp"><stop offset="55%" stop-color="%238E44AD" stop-opacity="0"/><stop offset="100%" stop-color="%23D4AF37"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(%23grp)"><animate attributeName="opacity" values="0.3;1;0.3" dur="3s" repeatCount="indefinite"/></circle><circle cx="50" cy="50" r="47" stroke="%23D4AF37" stroke-width="1.5"><animate attributeName="r" values="42;49;42" dur="3s" repeatCount="indefinite"/></circle>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 212, edition: { maxQuantity: 100, soldCount: 0 }, description: 'Pourpre et or, pour les rois et les reines. Édition limitée.' },
  { id: 'acc-bandeau-pagne', name: 'Bandeau Pagne', category: 'acc', type: 'ACCESSORY', rarity: 'RARE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<path d="M18 34 Q50 14 82 34" stroke="%23E67E22" stroke-width="9" stroke-linecap="round"/><path d="M24 31 L28 27 M36 25 L40 21 M48 22 L52 18 M60 24 L64 20 M72 28 L76 24" stroke="%23F4D03F" stroke-width="2.5" stroke-linecap="round"/>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 310, description: 'Un bandeau en tissu wax, orange et or.' },
  { id: 'acc-bandeau-kente', name: 'Bandeau Kenté', category: 'acc', type: 'ACCESSORY', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<path d="M18 34 Q50 14 82 34" stroke="%23C0392B" stroke-width="9" stroke-linecap="round"/><path d="M18 34 Q34 22 50 20" stroke="%23D4AF37" stroke-width="3" stroke-linecap="round"/><path d="M50 20 Q66 22 82 34" stroke="%23239B56" stroke-width="3" stroke-linecap="round"/>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 311, description: 'Rouge profond rayé d\'or et de vert.' },
  { id: 'acc-couronne-royale', name: 'Couronne Royale', category: 'acc', type: 'ACCESSORY', rarity: 'LEGENDAIRE', style: 'MINIMAL', theme: 'Pagnes & motifs', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<path d="M26 36 L30 18 L40 28 L50 12 L60 28 L70 18 L74 36 Z" fill="%23D4AF37" stroke="%23FFF3B0" stroke-width="2"/><circle cx="50" cy="12" r="2.5" fill="%23C0392B"/><circle cx="30" cy="18" r="2" fill="%23C0392B"/><circle cx="70" cy="18" r="2" fill="%23C0392B"/><path d="M26 36 L74 36" stroke="%23996515" stroke-width="3"/>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 312, edition: { maxQuantity: 100, soldCount: 0 }, description: 'Couronne d\'or sertie de rubis. Édition limitée.' }
];

// --- AURAS « ÉNERGIE » (esprit manga, créations originales : flammes, éclairs, cyclone, rayons, pétales, chakra) ---
const ANGLES = (n: number) => Array.from({ length: n }, (_, i) => Math.round((360 / n) * i));
const ENERGY_AURAS: AvatarShopItem[] = [
  { id: 'aura-flamme-combat', name: 'Flamme de Combat', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<defs><radialGradient id="gfc"><stop offset="60%" stop-color="%23FF6B00" stop-opacity="0"/><stop offset="100%" stop-color="%23FF3D00"/></radialGradient></defs><circle cx="50" cy="50" r="47" fill="url(%23gfc)"><animate attributeName="opacity" values="0.5;1;0.5" dur="1.2s" repeatCount="indefinite"/></circle>' + ANGLES(10).map((a, i) => `<g transform="rotate(${a} 50 50)"><path d="M50 3 Q55 14 50 22 Q45 14 50 3 Z" fill="%23FFC107"><animate attributeName="opacity" values="0.2;1;0.2" dur="${(0.9 + (i % 3) * 0.25).toFixed(2)}s" begin="${(i * 0.13).toFixed(2)}s" repeatCount="indefinite"/></path></g>`).join('')),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 220, description: 'Des flammes de combat qui montent autour de toi.' },
  { id: 'aura-eclair-spirituel', name: 'Éclair Spirituel', category: 'auras', type: 'AURA', rarity: 'RARE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="46" stroke="%2300E5FF" stroke-width="1.5" opacity="0.6"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="1.6s" repeatCount="indefinite"/></circle>' + ANGLES(6).map((a, i) => `<g transform="rotate(${a} 50 50)"><path d="M50 2 L44 14 L52 14 L45 26" stroke="%23E0FFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><animate attributeName="opacity" values="0;1;0;0;1;0" dur="1.8s" begin="${(i * 0.3).toFixed(1)}s" repeatCount="indefinite"/></path></g>`).join('')),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 221, description: 'Des éclairs d\'énergie bleue qui crépitent autour de ton avatar.' },
  { id: 'aura-cyclone', name: 'Cyclone d\'Énergie', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<g><path d="M50 4 A46 46 0 0 1 92 36" stroke="%2300C853" stroke-width="3" stroke-linecap="round"/><path d="M96 54 A46 46 0 0 1 60 94" stroke="%2376FF03" stroke-width="3" stroke-linecap="round"/><path d="M38 94 A46 46 0 0 1 6 52" stroke="%2300C853" stroke-width="3" stroke-linecap="round"/><path d="M10 32 A46 46 0 0 1 40 5" stroke="%2376FF03" stroke-width="3" stroke-linecap="round"/><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="3s" repeatCount="indefinite"/></g><circle cx="50" cy="50" r="42" stroke="%2376FF03" stroke-width="1" opacity="0.4"><animate attributeName="r" values="40;45;40" dur="2s" repeatCount="indefinite"/></circle>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 222, description: 'Un tourbillon d\'énergie verte qui tourne sans fin.' },
  { id: 'aura-rayons-divins', name: 'Rayons Divins', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<defs><radialGradient id="grd"><stop offset="55%" stop-color="%23FFF3B0" stop-opacity="0"/><stop offset="100%" stop-color="%23FFD54F"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(%23grd)"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.4s" repeatCount="indefinite"/></circle><g>' + ANGLES(16).map((a, i) => `<path transform="rotate(${a} 50 50)" d="M50 1 L50 ${i % 2 ? 9 : 15}" stroke="%23FFFDE7" stroke-width="${i % 2 ? 2 : 3}" stroke-linecap="round"/>`).join('') + '<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="14s" repeatCount="indefinite"/></g>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 223, edition: { maxQuantity: 100, soldCount: 0 }, description: 'Des rayons dorés qui tournent lentement. Édition limitée.' },
  { id: 'aura-petales-vent', name: 'Pétales au Vent', category: 'auras', type: 'AURA', rarity: 'RARE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<g>' + ANGLES(8).map((a, i) => `<ellipse transform="rotate(${a} 50 50)" cx="50" cy="5" rx="3" ry="5" fill="%23FFB7D5" opacity="0.9"><animate attributeName="opacity" values="0.3;1;0.3" dur="2.2s" begin="${(i * 0.27).toFixed(2)}s" repeatCount="indefinite"/></ellipse>`).join('') + '<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="-360 50 50" dur="9s" repeatCount="indefinite"/></g><circle cx="50" cy="50" r="46" stroke="%23FFB7D5" stroke-width="1" opacity="0.35"/>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 224, description: 'Des pétales roses emportés par le vent autour de toi.' },
  { id: 'aura-chakra', name: 'Éveil du Chakra', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
    previewUrl: genFrameSvg('<circle cx="50" cy="50" r="46" stroke="%232979FF" stroke-width="2"><animate attributeName="r" values="40;48;40" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0.2;1" dur="2s" repeatCount="indefinite"/></circle><circle cx="50" cy="50" r="42" stroke="%2380D8FF" stroke-width="1.5"><animate attributeName="r" values="46;38;46" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.2;1;0.2" dur="2s" repeatCount="indefinite"/></circle><g><path d="M50 3 A47 47 0 0 1 97 50" stroke="%23E3F2FD" stroke-width="3" stroke-linecap="round"/><path d="M50 97 A47 47 0 0 1 3 50" stroke="%23E3F2FD" stroke-width="3" stroke-linecap="round"/><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="4s" repeatCount="indefinite"/></g>'),
    priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 225, edition: { maxQuantity: 100, soldCount: 0 }, description: 'Des anneaux d\'énergie bleue qui pulsent à ton rythme. Édition limitée.' }
];

// --- Plus d'auras « énergie » : générées à partir de 3 modèles (flammes, éclairs, ki = anneaux et gerbes d'énergie) ---
const flameAura = (id: string, name: string, rarity: AvatarRarity, c1: string, c2: string, sortOrder: number, description: string, limited = false): AvatarShopItem => ({
  id, name, category: 'auras', type: 'AURA', rarity, style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
  previewUrl: genFrameSvg(`<defs><radialGradient id="g_${sortOrder}"><stop offset="58%" stop-color="${c1}" stop-opacity="0"/><stop offset="100%" stop-color="${c1}"/></radialGradient></defs><circle cx="50" cy="50" r="47" fill="url(%23g_${sortOrder})"><animate attributeName="opacity" values="0.5;1;0.5" dur="1.3s" repeatCount="indefinite"/></circle>` + ANGLES(12).map((a, i) => `<g transform="rotate(${a} 50 50)"><path d="M50 2 Q56 14 50 24 Q44 14 50 2 Z" fill="${i % 2 ? c1 : c2}"><animate attributeName="opacity" values="0.15;1;0.15" dur="${(0.8 + (i % 3) * 0.3).toFixed(2)}s" begin="${(i * 0.11).toFixed(2)}s" repeatCount="indefinite"/></path></g>`).join('')),
  priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder, description, ...(limited ? { edition: { maxQuantity: 100, soldCount: 0 } } : {})
});
const boltAura = (id: string, name: string, rarity: AvatarRarity, c1: string, c2: string, sortOrder: number, description: string, limited = false): AvatarShopItem => ({
  id, name, category: 'auras', type: 'AURA', rarity, style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
  previewUrl: genFrameSvg(`<circle cx="50" cy="50" r="46" stroke="${c1}" stroke-width="2" opacity="0.5"><animate attributeName="opacity" values="0.15;0.8;0.15" dur="1.4s" repeatCount="indefinite"/></circle>` + ANGLES(8).map((a, i) => `<g transform="rotate(${a} 50 50)"><path d="M50 1 L43 13 L53 13 L45 27" stroke="${i % 2 ? c1 : c2}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><animate attributeName="opacity" values="0;1;0;0;1;0" dur="1.6s" begin="${(i * 0.2).toFixed(1)}s" repeatCount="indefinite"/></path></g>`).join('')),
  priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder, description, ...(limited ? { edition: { maxQuantity: 100, soldCount: 0 } } : {})
});
const kiAura = (id: string, name: string, rarity: AvatarRarity, c1: string, c2: string, sortOrder: number, description: string, limited = false): AvatarShopItem => ({
  id, name, category: 'auras', type: 'AURA', rarity, style: 'FLAT_2D', theme: 'Énergie (style manga)', tier: 'PREMIUM',
  previewUrl: genFrameSvg(`<defs><radialGradient id="k_${sortOrder}"><stop offset="50%" stop-color="${c1}" stop-opacity="0"/><stop offset="100%" stop-color="${c1}"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(%23k_${sortOrder})"><animate attributeName="opacity" values="0.35;1;0.35" dur="1.8s" repeatCount="indefinite"/></circle><circle cx="50" cy="50" r="44" stroke="${c2}" stroke-width="2.5"><animate attributeName="r" values="38;47;38" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0.1;1" dur="1.8s" repeatCount="indefinite"/></circle><g>` + ANGLES(6).map((a) => `<path transform="rotate(${a} 50 50)" d="M50 2 L46 16 L54 16 Z" fill="${c2}" opacity="0.9"/>`).join('') + '<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="6s" repeatCount="indefinite"/></g>'),
  priceTokens: 0, status: 'ACTIVE', license: 'ORIGINAL', sortOrder, description, ...(limited ? { edition: { maxQuantity: 100, soldCount: 0 } } : {})
});
const MORE_ENERGY_AURAS: AvatarShopItem[] = [
  flameAura('aura-feu-sacre', 'Feu Sacré', 'EPIQUE', '%23FF1744', '%23FFAB00', 230, 'Un feu rouge et or qui ne s\'éteint jamais.'),
  flameAura('aura-flamme-bleue', 'Flamme Bleue', 'RARE', '%2300B0FF', '%23E1F5FE', 231, 'Une flamme froide, bleue comme la glace.'),
  flameAura('aura-flamme-noire', 'Flamme Obscure', 'LEGENDAIRE', '%237C4DFF', '%23212121', 232, 'Violet et noir : l\'énergie des ombres. Édition limitée.', true),
  boltAura('aura-foudre-doree', 'Foudre Dorée', 'EPIQUE', '%23FFD600', '%23FFFFFF', 233, 'Des éclairs dorés qui claquent autour de toi.'),
  boltAura('aura-foudre-pourpre', 'Foudre Pourpre', 'LEGENDAIRE', '%23D500F9', '%23FFFFFF', 234, 'Une foudre violette, rare et puissante. Édition limitée.', true),
  kiAura('aura-ki-blanc', 'Ki Blanc', 'RARE', '%23FFFFFF', '%2380D8FF', 235, 'Une énergie pure, blanche et bleutée, qui pulse.'),
  kiAura('aura-ki-ecarlate', 'Ki Écarlate', 'EPIQUE', '%23FF5252', '%23FFD180', 236, 'Un ki rouge qui monte en puissance.'),
  kiAura('aura-ki-supreme', 'Ki Suprême', 'LEGENDAIRE', '%23FFD54F', '%23FFFFFF', 237, 'L\'aura d\'un guerrier d\'élite : dorée et éclatante. Édition limitée.', true)
];

/** Catalogue de départ : les prix payants suivent la grille ci-dessus (les gratuits restent à 0). */
export const INITIAL_AVATAR_CATALOG: AvatarShopItem[] = [...RAW_INITIAL_AVATAR_CATALOG, ...PAGNE_ITEMS, ...ENERGY_AURAS, ...MORE_ENERGY_AURAS].map((item) =>
  item.tier === 'PREMIUM' ? { ...item, priceTokens: gridPriceFor(item.type, item.rarity), basePrice: gridPriceFor(item.type, item.rarity) } : item
);

export const DEFAULT_AVATAR_CATALOG: AvatarShopItem[] = INITIAL_AVATAR_CATALOG.map((item) => ({
  ...item,
  basePrice: item.basePrice ?? item.priceTokens ?? 0,
  offerPrice: item.offerPrice ?? null,
  offerEndsAt: item.offerEndsAt ?? null,
  priceTokens: item.priceTokens ?? item.basePrice ?? 0,
}));


/**
 * Prix d'un pack de jetons tel que payé par Mobile Money (frais inclus), prix barré compris.
 * Le pourcentage de réduction est recalculé à partir des prix payés, jamais saisi à la main.
 */
export function tokenPackPricing(p: TokenPackConfig, nowMs: number = Date.now()): { netXof: number; payableXof: number; crossedPayableXof: number | null; discountPct: number | null } {
  const netXof = getEffectivePrice(p, nowMs);
  const payableXof = addPaymentFees(netXof);
  const baseNet = Number(p.originalPriceXof ?? p.basePrice ?? netXof);
  const crossed = isOfferActive(p, nowMs) && baseNet > netXof ? addPaymentFees(baseNet) : null;
  const crossedPayableXof = crossed && crossed > payableXof ? crossed : null;
  const discountPct = crossedPayableXof ? Math.round((1 - payableXof / crossedPayableXof) * 100) : null;
  return { netXof, payableXof, crossedPayableXof, discountPct };
}
