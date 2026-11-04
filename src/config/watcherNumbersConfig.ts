import { getEffectivePrice } from './avatarShop';

export type WatcherNumberCategory =
  | 'prestige'
  | 'suites'
  | 'deux_blocs'
  | 'cote_divoire'
  | 'miroirs'
  | 'ronds'
  | 'doublons';

export type WatcherNumberStatus = 'AVAILABLE' | 'RESERVED' | 'SOLD' | 'BLOCKED';

export interface WatcherNumberCategoryMeta {
  id: WatcherNumberCategory;
  label: string;
  emoji: string;
  description: string;
  defaultPriceXof: number;
}

export const WATCHER_NUMBER_CATEGORIES: Record<WatcherNumberCategory, WatcherNumberCategoryMeta> = {
  prestige: {
    id: 'prestige',
    label: 'Prestige Absolu',
    emoji: '👑',
    description: 'Chiffres répétés ou combinaisons d\'exception (ex. 777-777, 007-007).',
    defaultPriceXof: 5000
  },
  suites: {
    id: 'suites',
    label: 'Suites Arithmétiques',
    emoji: '📈',
    description: 'Chiffres consécutifs montants ou descendants (ex. 123-456, 987-654).',
    defaultPriceXof: 3000
  },
  deux_blocs: {
    id: 'deux_blocs',
    label: 'Deux Blocs Répétés',
    emoji: '💎',
    description: 'Deux triplets distincts harmonieux (ex. 111-222, 777-888).',
    defaultPriceXof: 2500
  },
  cote_divoire: {
    id: 'cote_divoire',
    label: 'Côte d\'Ivoire (225)',
    emoji: '🇨🇮',
    description: 'Indicatifs et hommages territoriaux ivoiriens (ex. 225-225, 225-001).',
    defaultPriceXof: 2500
  },
  miroirs: {
    id: 'miroirs',
    label: 'Miroirs & Symétries',
    emoji: '🪞',
    description: 'Lecture en palindrome ou symétrie visuelle (ex. 123-321, 147-741).',
    defaultPriceXof: 1500
  },
  ronds: {
    id: 'ronds',
    label: 'Numéros Ronds',
    emoji: '🎯',
    description: 'Terminaisons nettes en zéros (ex. 100-000, 500-000).',
    defaultPriceXof: 1500
  },
  doublons: {
    id: 'doublons',
    label: 'Doublons Parfaits',
    emoji: '👥',
    description: 'Répétition identique du premier bloc (ex. 123-123, 100-100).',
    defaultPriceXof: 1000
  }
};

export const DEFAULT_WATCHER_CATEGORY_PRICES: Record<WatcherNumberCategory, number> = {
  prestige: 5000,
  suites: 3000,
  deux_blocs: 2500,
  cote_divoire: 2500,
  miroirs: 1500,
  ronds: 1500,
  doublons: 1000
};

export interface WatcherNumberConfig {
  number: string; // format "XXX-XXX"
  formattedPseudo: string; // format "Veilleur-XXX-XXX"
  category: WatcherNumberCategory;
  priceXof: number;
  originalPriceXof?: number | null;
  offerPriceXof?: number | null;
  offerEndsAt?: string | null;
  status: WatcherNumberStatus;
  isSpecialOffer?: boolean;
  specialOfferLabel?: string | null;
  badge?: string | null;
  currentOwnerUid?: string | null;
  currentOwnerPseudo?: string | null;
  reservedForUid?: string | null;
  reservationDate?: string | null;
  reservationExpiresAt?: string | null;
  soldAt?: string | null;
  pricePaidXof?: number | null;
  pricePaidTokens?: number | null;
  isSellable?: boolean;
  blockedReason?: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Modèle de données préparé pour les futures demandes personnalisées de numéros citoyens.
 */
export type WatcherNumberRequestStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'PAID';

export interface WatcherNumberRequest {
  id: string;
  applicantUid: string;
  applicantName?: string;
  applicantEmail?: string;
  requestedNumber: string; // format "XXX-XXX"
  message?: string;
  status: WatcherNumberRequestStatus;
  proposedPriceXof?: number;
  reservationDate?: string;
  expirationDate?: string;
  createdAt: string;
  updatedAt: string;
  processedBy?: string;
  rejectReason?: string;
}

/**
 * Nettoie une saisie utilisateur pour extraire les 6 chiffres au format "XXX-XXX".
 */
export function normalizeWatcherNumber(raw: string): string {
  if (!raw) return '';
  const clean = raw
    .trim()
    .replace(/^(Veilleur|Sentinelle)[\s\-_]*/i, '')
    .replace(/[^\d]/g, '');
  if (clean.length !== 6) return '';
  return `${clean.slice(0, 3)}-${clean.slice(3, 6)}`;
}

/**
 * Formate un numéro en pseudonyme complet "Veilleur-XXX-XXX".
 */
export function formatFullWatcherPseudo(num: string): string {
  const norm = normalizeWatcherNumber(num);
  return norm ? `Veilleur-${norm}` : '';
}

/**
 * Numéros strictement interdits et jamais vendables (même si le fondateur essaie de les forcer).
 */
export const PERMANENT_EXCLUDED_EXACT_NUMBERS: readonly string[] = [
  '110-110', // Urgence Police Secours
  '170-170', // Urgence Police / Gendarmerie
  '180-180', // Sapeurs-Pompiers
  '185-185', // SAMU Urgences Médicales
  '112-112', // Urgence Européenne / Universelle
  '911-911', // Urgence Internationale
  '444-444', // Connotation funeste / morbide
  '666-666'  // Connotation diabolique / sectaire
];

/**
 * Transcriptions ou motifs de claviers alphanumériques imitant des comptes système ou officiels.
 */
export const SYSTEM_IMPERSONATION_NUMBERS: readonly string[] = [
  '236-460', // "ADMIN" approx (2=A, 3=D, 6=M, 4=I, 6=N)
  '663-370', // "MODER" approx
  '727-423'  // "RAPHAEL" approx
];

/**
 * Motifs offensants ou haineux (ex: 14-88, 666, 069...).
 */
export const OFFENSIVE_NUMERIC_PATTERNS: readonly RegExp[] = [
  /148-?8/i, // Symbole néonazi notoire 1488
  /881-?4/i,
  /666/,     // Marque sectaire
  /069-?069/ // Connotation pornographique grossière
];

/**
 * Vérifie de manière fail-closed si un numéro est strictement interdit à la vente.
 */
export function isForbiddenWatcherNumber(input: string): { forbidden: boolean; reason?: string } {
  if (!input) {
    return { forbidden: true, reason: 'Numéro invalide ou vide.' };
  }

  const normalized = normalizeWatcherNumber(input);
  if (!normalized || !/^\d{3}-\d{3}$/.test(normalized)) {
    return { forbidden: true, reason: 'Le numéro doit comporter exactement 6 chiffres au format XXX-XXX.' };
  }

  const [p1, p2] = normalized.split('-');
  const compact = `${p1}${p2}`;

  // 1. Plage Fondateur Suprême : 000-xxx interdite intégralement
  if (p1 === '000') {
    return {
      forbidden: true,
      reason: 'La plage 000-xxx est réservée exclusivement au Fondateur Suprême et aux systèmes centraux.'
    };
  }

  // 2. Numéros d'urgence officiels
  if (PERMANENT_EXCLUDED_EXACT_NUMBERS.includes(normalized)) {
    return {
      forbidden: true,
      reason: `Le numéro ${normalized} est réservé aux services publics d'urgence ou prohibé par la charte éthique.`
    };
  }

  // 3. Imitation de comptes système / administratifs
  if (SYSTEM_IMPERSONATION_NUMBERS.includes(normalized)) {
    return {
      forbidden: true,
      reason: 'Ce numéro imite un identifiant système réservé (ADMIN, MODER, RAPHAEL).'
    };
  }

  // 4. Motifs haineux, sectaires ou offensants
  for (const pattern of OFFENSIVE_NUMERIC_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(compact)) {
      return {
        forbidden: true,
        reason: 'Ce numéro contient un motif interdit par la politique de sécurité et de décence communautaire.'
      };
    }
  }

  return { forbidden: false };
}

/**
 * Calcul du prix effectif d'un numéro de Veilleur (prend en compte les remises temporaires actives).
 */
export function getEffectiveWatcherNumberPrice(
  item: {
    priceXof: number;
    originalPriceXof?: number | null;
    offerPriceXof?: number | null;
    offerEndsAt?: string | null;
  },
  now: number | string | Date = Date.now()
): number {
  return getEffectivePrice({
    basePrice: item.originalPriceXof ?? item.priceXof,
    offerPrice: item.offerPriceXof ?? (item.originalPriceXof ? item.priceXof : null),
    offerEndsAt: item.offerEndsAt
  }, now);
}

/**
 * Taux unique de conversion : 1 jeton cosmétique = 5 XOF.
 */
export const WATCHER_TOKEN_RATE_XOF = 5;

/**
 * Convertit un prix effectif en XOF (ou un objet numéro de Veilleur via getEffectiveWatcherNumberPrice)
 * en prix en jetons : Math.ceil(priceXofEffectif / WATCHER_TOKEN_RATE_XOF).
 */
export function watcherPriceInTokens(
  priceXofEffectifOrItem:
    | number
    | {
        priceXof: number;
        originalPriceXof?: number | null;
        offerPriceXof?: number | null;
        offerEndsAt?: string | null;
      },
  now: number | string | Date = Date.now()
): number {
  const effectiveXof =
    typeof priceXofEffectifOrItem === 'number'
      ? priceXofEffectifOrItem
      : getEffectiveWatcherNumberPrice(priceXofEffectifOrItem, now);
  if (!Number.isFinite(effectiveXof) || effectiveXof <= 0) return 0;
  return Math.ceil(effectiveXof / WATCHER_TOKEN_RATE_XOF);
}

/**
 * Construit la liste initiale vendable des numéros de Veilleur demandée par le Fondateur.
 */
function buildInitialSellableList(): WatcherNumberConfig[] {
  const items: Array<{ num: string; cat: WatcherNumberCategory; badge?: string; special?: boolean; specialLabel?: string }> = [
    // Prestige (5000 XOF)
    { num: '111-111', cat: 'prestige', badge: 'Prestige', special: true, specialLabel: '👑 Collection Pure' },
    { num: '222-222', cat: 'prestige', badge: 'Prestige' },
    { num: '333-333', cat: 'prestige', badge: 'Prestige' },
    { num: '555-555', cat: 'prestige', badge: 'Prestige' },
    { num: '777-777', cat: 'prestige', badge: 'Légende', special: true, specialLabel: '🌟 Porte-Bonheur' },
    { num: '888-888', cat: 'prestige', badge: 'Prospérité' },
    { num: '999-999', cat: 'prestige', badge: 'Sommet' },
    { num: '007-007', cat: 'prestige', badge: 'Secret', special: true, specialLabel: '🕶️ Agent 007' },

    // Suites (3000 XOF)
    { num: '012-345', cat: 'suites', badge: 'Suite' },
    { num: '123-456', cat: 'suites', badge: 'Top Suite', special: true, specialLabel: '🔥 Très Demandé' },
    { num: '234-567', cat: 'suites', badge: 'Suite' },
    { num: '345-678', cat: 'suites', badge: 'Suite' },
    { num: '456-789', cat: 'suites', badge: 'Suite' },
    { num: '987-654', cat: 'suites', badge: 'Décroissant', special: true },
    { num: '876-543', cat: 'suites', badge: 'Décroissant' },
    { num: '765-432', cat: 'suites', badge: 'Décroissant' },
    { num: '654-321', cat: 'suites', badge: 'Décroissant' },
    { num: '543-210', cat: 'suites', badge: 'Décroissant' },

    // Deux blocs (2500 XOF)
    { num: '111-222', cat: 'deux_blocs', badge: 'Harmonie' },
    { num: '222-333', cat: 'deux_blocs', badge: 'Harmonie' },
    { num: '333-444', cat: 'deux_blocs', badge: 'Harmonie' },
    { num: '777-888', cat: 'deux_blocs', badge: 'Top Blocs', special: true },
    { num: '888-999', cat: 'deux_blocs', badge: 'Harmonie' },
    { num: '111-999', cat: 'deux_blocs', badge: 'Extrêmes' },

    // Miroirs (1500 XOF)
    { num: '123-321', cat: 'miroirs', badge: 'Miroir' },
    { num: '456-654', cat: 'miroirs', badge: 'Miroir' },
    { num: '789-987', cat: 'miroirs', badge: 'Miroir' },
    { num: '147-741', cat: 'miroirs', badge: 'Miroir' },
    { num: '258-852', cat: 'miroirs', badge: 'Miroir' },
    { num: '369-963', cat: 'miroirs', badge: 'Miroir' },
    { num: '135-531', cat: 'miroirs', badge: 'Miroir' },
    { num: '246-642', cat: 'miroirs', badge: 'Miroir' },

    // Doublons (1000 XOF)
    { num: '123-123', cat: 'doublons', badge: 'Doublon' },
    { num: '456-456', cat: 'doublons', badge: 'Doublon' },
    { num: '789-789', cat: 'doublons', badge: 'Doublon' },
    { num: '100-100', cat: 'doublons', badge: 'Doublon' },
    { num: '101-101', cat: 'doublons', badge: 'Doublon' },

    // Côte d'Ivoire (2500 XOF)
    { num: '225-225', cat: 'cote_divoire', badge: 'Abidjan 225', special: true, specialLabel: '🇨🇮 Symbole National' },
    { num: '225-001', cat: 'cote_divoire', badge: 'CI Pionnier' },
    { num: '225-100', cat: 'cote_divoire', badge: 'CI Cent' },

    // Ronds (1500 XOF)
    { num: '100-000', cat: 'ronds', badge: 'Cent Mille' },
    { num: '200-000', cat: 'ronds', badge: 'Deux Cent Mille' },
    { num: '500-000', cat: 'ronds', badge: 'Demi-Million', special: true },
    { num: '999-000', cat: 'ronds', badge: 'Grand Rond' }
  ];

  return items.map(({ num, cat, badge, special, specialLabel }) => {
    const basePrice = DEFAULT_WATCHER_CATEGORY_PRICES[cat];
    return {
      number: num,
      formattedPseudo: `Veilleur-${num}`,
      category: cat,
      priceXof: basePrice,
      originalPriceXof: null,
      offerPriceXof: null,
      offerEndsAt: null,
      status: 'AVAILABLE' as WatcherNumberStatus,
      isSpecialOffer: special ?? false,
      specialOfferLabel: specialLabel ?? null,
      badge: badge ?? null,
      currentOwnerUid: null,
      currentOwnerPseudo: null,
      soldAt: null,
      pricePaidXof: null,
      blockedReason: null,
      updatedAt: '2026-11-01T00:00:00.000Z',
      updatedBy: 'SYSTEM_BOOTSTRAP'
    };
  });
}

export const DEFAULT_SELLABLE_WATCHER_NUMBERS: WatcherNumberConfig[] = buildInitialSellableList();

/**
 * Ensemble optimisé des numéros de la liste vendable officielle.
 */
export const DEFAULT_SELLABLE_NUMBERS_SET: Set<string> = new Set(
  DEFAULT_SELLABLE_WATCHER_NUMBERS.map(item => item.number)
);

/**
 * Vérifie si une réservation de numéro accordée par le Fondateur est actuellement active (durée 48 heures).
 */
export function isRequestReservationActive(
  req: Pick<WatcherNumberRequest, 'status' | 'expirationDate'>,
  now: number | Date = Date.now()
): boolean {
  if (req.status !== 'ACCEPTED' || !req.expirationDate) return false;
  const expTime = new Date(req.expirationDate).getTime();
  const currentTime = typeof now === 'number' ? now : now.getTime();
  return expTime > currentTime;
}

/**
 * Vérifie si un numéro est éligible à la personnalisation (liste vendable ou motif d'exception protégé).
 * Les numéros « normaux / ordinaires » (ex: 855-709, 438-576) sont strictement refusés car attribués aléatoirement et gratuitement.
 */
export function isEligibleWatcherNumber(
  input: string,
  extraSellableNumbers?: Set<string> | string[]
): { eligible: boolean; category?: WatcherNumberCategory; reason?: string } {
  if (!input) {
    return { eligible: false, reason: 'Numéro requis.' };
  }

  const normalized = normalizeWatcherNumber(input);
  if (!normalized || !/^\d{3}-\d{3}$/.test(normalized)) {
    return {
      eligible: false,
      reason: 'Le numéro doit comporter exactement 6 chiffres au format XXX-XXX.'
    };
  }

  // 1. Vérification stricte des exclusions absolues (000-xxx, urgences, ADMIN, haine...)
  const forbiddenCheck = isForbiddenWatcherNumber(normalized);
  if (forbiddenCheck.forbidden) {
    return { eligible: false, reason: forbiddenCheck.reason };
  }

  // 2. Présence directe dans la liste vendable configurée
  if (DEFAULT_SELLABLE_NUMBERS_SET.has(normalized)) {
    const sellableItem = DEFAULT_SELLABLE_WATCHER_NUMBERS.find(n => n.number === normalized);
    return { eligible: true, category: sellableItem?.category || 'prestige' };
  }

  if (extraSellableNumbers) {
    const extraSet = extraSellableNumbers instanceof Set ? extraSellableNumbers : new Set(extraSellableNumbers);
    if (extraSet.has(normalized)) {
      return { eligible: true, category: 'prestige' };
    }
  }

  const [p1, p2] = normalized.split('-');
  const full = `${p1}${p2}`;
  const digits = full.split('').map(Number);

  // 3. Détection des familles de motifs spéciaux protégés :
  // A. Prestige : 6 chiffres répétés (ex: 777-777) ou 007-007
  if (/^(\d)\1{5}$/.test(full) || normalized === '007-007') {
    return { eligible: true, category: 'prestige' };
  }

  // B. Côte d'Ivoire (225) : tout numéro commençant par 225
  if (p1 === '225') {
    return { eligible: true, category: 'cote_divoire' };
  }

  // C. Suites arithmétiques complètes ou par triplets (ex: 123-456, 987-654, 345-678)
  let isAscending = true;
  let isDescending = true;
  for (let i = 0; i < digits.length - 1; i++) {
    if (digits[i + 1] !== (digits[i] + 1) % 10) isAscending = false;
    if (digits[i + 1] !== (digits[i] - 1 + 10) % 10) isDescending = false;
  }
  const isP1Asc = digits[1] === digits[0] + 1 && digits[2] === digits[1] + 1;
  const isP2Asc = digits[4] === digits[3] + 1 && digits[5] === digits[4] + 1;
  const isP1Desc = digits[1] === digits[0] - 1 && digits[2] === digits[1] - 1;
  const isP2Desc = digits[4] === digits[3] - 1 && digits[5] === digits[4] - 1;
  if (isAscending || isDescending || (isP1Asc && isP2Asc) || (isP1Desc && isP2Desc)) {
    return { eligible: true, category: 'suites' };
  }

  // D. Deux blocs répétés (ex: 111-222, 777-888)
  if (p1[0] === p1[1] && p1[1] === p1[2] && p2[0] === p2[1] && p2[1] === p2[2] && p1 !== p2) {
    return { eligible: true, category: 'deux_blocs' };
  }

  // E. Miroirs & Symétries (ex: 123-321, 147-741)
  const isMirror = p1 === p2.split('').reverse().join('');
  const keyboardMirrors = ['147-741', '258-852', '369-963', '135-531', '246-642'];
  if (isMirror || keyboardMirrors.includes(normalized)) {
    return { eligible: true, category: 'miroirs' };
  }

  // F. Numéros Ronds (ex: 100-000, 200-000, 500-000, terminaisons en 000)
  if (p2 === '000' || (p1.endsWith('00') && p2 === '000')) {
    return { eligible: true, category: 'ronds' };
  }

  // G. Doublons parfaits (ex: 123-123, 100-100, 101-101)
  if (p1 === p2) {
    return { eligible: true, category: 'doublons' };
  }

  // 4. Numéro ordinaire / standard : refus catégorique
  return {
    eligible: false,
    reason: 'Ce numéro est un numéro standard. Seuls les numéros d\'exception (prestige, suites, deux blocs, miroirs, Côte d\'Ivoire 225, ronds, doublons) ou figurant dans le catalogue officiel sont personnalisables.'
  };
}

/**
 * Assainit le catalogue de numéros pour les citoyens non-fondateurs en masquant strictement tout identifiant utilisateur
 * et en calculant le statut public (AVAILABLE, SOLD, RESERVED, BLOCKED).
 */
export function sanitizeCatalogForPublic(
  items: WatcherNumberConfig[],
  nowMs: number = Date.now()
) {
  return items.map(item => {
    let publicStatus: WatcherNumberStatus = item.status || 'AVAILABLE';
    if (
      item.status !== 'SOLD' &&
      item.status !== 'BLOCKED' &&
      item.reservedForUid &&
      item.reservationExpiresAt &&
      new Date(item.reservationExpiresAt).getTime() > nowMs
    ) {
      publicStatus = 'RESERVED';
    } else if (
      item.status !== 'SOLD' &&
      item.status !== 'BLOCKED' &&
      item.reservationExpiresAt &&
      new Date(item.reservationExpiresAt).getTime() <= nowMs
    ) {
      publicStatus = 'AVAILABLE';
    }

    return {
      number: item.number,
      formattedPseudo: item.formattedPseudo || `Veilleur-${item.number}`,
      category: item.category,
      priceXof: item.priceXof,
      originalPriceXof: item.originalPriceXof ?? null,
      offerPriceXof: item.offerPriceXof ?? null,
      offerEndsAt: item.offerEndsAt ?? null,
      specialOfferLabel: item.specialOfferLabel ?? null,
      badge: item.badge ?? null,
      status: publicStatus
    };
  });
}
