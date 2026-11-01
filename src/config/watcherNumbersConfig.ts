import { getEffectivePrice } from './avatarShop';

export type WatcherNumberCategory =
  | 'prestige'
  | 'suites'
  | 'deux_blocs'
  | 'cote_divoire'
  | 'miroirs'
  | 'ronds'
  | 'doublons';

export type WatcherNumberStatus = 'AVAILABLE' | 'SOLD' | 'BLOCKED';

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
  soldAt?: string | null;
  pricePaidXof?: number | null;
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
