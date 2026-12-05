import { getEffectivePrice } from './avatarShop';

export interface SecurityPackConfig {
  id: string;
  label: string;
  description?: string | null;
  priceXof: number;
  originalPriceXof?: number | null;
  basePrice?: number;
  offerPrice?: number | null;
  offerEndsAt?: string | null;
  durationDays: number;
  dailySosSmsLimit: number;
  maxAutoContacts: number;
  /** Plafond TOTAL de SMS serveur inclus dans le pack (0 ou absent = pas de plafond, ancien comportement). */
  totalSmsCap?: number;
  badge?: string | null;
  popular?: boolean;
  isSpecialOffer?: boolean;
  specialOfferLabel?: string | null;
  active: boolean;
  sortOrder: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SecuritySettingsConfig {
  freeDailySosSmsLimit: number;
  freeMaxAutoContacts: number;
  /** Prix de vente d'un SMS en F (réglable par le Fondateur ; les totaux des packs suivent). */
  smsUnitPriceXof?: number;
  // Essai gratuit (piloté par le Fondateur ; désactivé tant que trialEnabled n'est pas vrai)
  trialEnabled?: boolean;
  trialDays?: number;
  trialCampaignId?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SecurityPackEntitlement {
  packId: string;
  label: string;
  dailySosSmsLimit: number;
  maxAutoContacts: number;
  startsAt: string;
  expiresAt: string;
  updatedAt: string;
  /** Total de SMS serveur autorisés par les packs achetés (absent/0 = sans plafond). */
  smsCapTotal?: number;
  /** SMS serveur déjà consommés sur ce total. */
  smsUsed?: number;
}

export const TRIAL_PACK_ID = 'trial';
export const TRIAL_PACK_LABEL = 'Essai gratuit';
export const TRIAL_DAILY_SOS_SMS_LIMIT = 6;
export const TRIAL_MAX_AUTO_CONTACTS = 5;
export const TRIAL_MIN_DAYS = 1;
export const TRIAL_MAX_DAYS = 30;
export const DEFAULT_TRIAL_DAYS = 7;

export const DEFAULT_SECURITY_SETTINGS: SecuritySettingsConfig = {
  freeDailySosSmsLimit: 2,
  freeMaxAutoContacts: 3,
  smsUnitPriceXof: 15
};

// ── Prix du SMS et totaux des packs ──────────────────────────────────────────
/** Prix de référence : les totaux de SMS ci-dessous sont calculés à ce prix. */
export const SMS_REF_UNIT_PRICE_XOF = 15;
/** Totaux de SMS (plafond sur la durée) à 15 F le SMS ; ils sont recalculés si le prix du SMS change. */
export const PACK_REF_SMS_TOTALS: Record<string, number> = {
  sec_starter: 30,
  sec_monthly: 60,
  sec_quarterly: 160,
  sec_yearly: 560
};
/** Limites par jour (SOS) des packs par défaut : gratuit 2, puis +3 / +6 / +8 / +10. */
export const PACK_DEFAULT_DAILY_LIMITS: Record<string, number> = {
  sec_starter: 5,
  sec_monthly: 8,
  sec_quarterly: 10,
  sec_yearly: 12
};

/** Recalcule un total de SMS quand le prix du SMS change (plus cher = moins de SMS, moins cher = plus). Arrondi à la dizaine inférieure. */
export function scaleSmsTotal(refTotal: number, unitPriceXof: number): number {
  const unit = Number(unitPriceXof);
  if (!Number.isFinite(unit) || unit <= 0) return refTotal;
  return Math.max(10, Math.floor((refTotal * SMS_REF_UNIT_PRICE_XOF) / unit / 10) * 10);
}

/** Total de SMS d'un pack : référence connue si le pack est un pack par défaut, sinon 90 % du prix divisé par le prix du SMS. */
export function smsTotalForPack(packId: string, priceXof: number, unitPriceXof: number): number {
  const ref = PACK_REF_SMS_TOTALS[packId];
  if (ref) return scaleSmsTotal(ref, unitPriceXof);
  const unit = Number(unitPriceXof) > 0 ? Number(unitPriceXof) : SMS_REF_UNIT_PRICE_XOF;
  return Math.max(10, Math.floor((priceXof * 0.9) / unit / 10) * 10);
}

// ── Pack SMS sur mesure (tout le monde, entreprises comprises) ───────────────
export const CUSTOM_SMS_PACK_ID = 'custom_sms';
export const CUSTOM_SMS_MIN = 10;
export const CUSTOM_SMS_MAX = 10000;
export const CUSTOM_SMS_MIN_DAYS = 1;
export const CUSTOM_SMS_MAX_DAYS = 365;
/** À partir de ce montant (au prix normal) : -20 %. */
export const CUSTOM_SMS_TIER1_XOF = 5000;
/** À partir de ce montant (au prix normal) : -33 %. */
export const CUSTOM_SMS_TIER2_XOF = 10000;

/** Devis d'un pack SMS sur mesure. Prix normal 15 F ; 12 F dès 5 000 F ; 10 F dès 10 000 F (proportionnel si le prix du SMS change). */
export function quoteCustomSmsPack(
  smsCount: number,
  unitPriceXof: number = SMS_REF_UNIT_PRICE_XOF,
  days: number = CUSTOM_SMS_MIN_DAYS
): { unitXof: number; priceXof: number; fullPriceXof: number; durationFactor: number } {
  const base = Number(unitPriceXof) > 0 ? Number(unitPriceXof) : SMS_REF_UNIT_PRICE_XOF;
  const n = Math.floor(Number(smsCount));
  const fullPriceXof = Math.ceil(n * base);
  const unitXof = fullPriceXof >= CUSTOM_SMS_TIER2_XOF ? Math.round(base * 2 / 3) : fullPriceXof >= CUSTOM_SMS_TIER1_XOF ? Math.round(base * 0.8) : base;
  const durationFactor = customSmsDurationFactor(days);
  // Prix arrondi à 5 F au-dessus. Une durée plus longue coûte plus cher ; raccourcir ne descend jamais sous le prix de base.
  const priceXof = Math.ceil((n * unitXof * durationFactor) / 5) * 5;
  return { unitXof, priceXof, fullPriceXof, durationFactor };
}

/** Majoration selon la durée : 1-7 j = prix de base, 8-30 j +15 %, 31-90 j +30 %, 91-365 j +50 %. */
export function customSmsDurationFactor(days: number): number {
  const d = Math.floor(Number(days));
  if (!Number.isFinite(d) || d <= 7) return 1;
  if (d <= 30) return 1.15;
  if (d <= 90) return 1.3;
  return 1.5;
}

/** Limite de SOS par jour d'un pack sur mesure (le total de SMS reste le vrai plafond). */
export function customSmsDailyLimit(smsCount: number, days: number): number {
  return Math.min(50, Math.max(5, Math.ceil(smsCount / 5 / Math.max(1, days)) + 2));
}

export const DEFAULT_SECURITY_PACKS: SecurityPackConfig[] = [
  {
    // Pack d'entrée : 7 jours, 500 F. Inactif par défaut : le Fondateur l'active dans « Packs de sécurité ».
    id: 'sec_starter',
    label: 'Pack Essentiel',
    description: 'Jusqu\'à 5 SOS par jour avec SMS automatiques à 5 contacts de confiance pendant 7 jours.',
    priceXof: 500,
    originalPriceXof: null,
    durationDays: 7,
    dailySosSmsLimit: 5,
    totalSmsCap: 30,
    maxAutoContacts: 5,
    badge: 'Pour démarrer',
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    offerEndsAt: null,
    active: false,
    sortOrder: 0
  },
  {
    id: 'sec_monthly',
    label: 'Pack Sécurité Mensuel',
    description: 'Jusqu\'à 8 SOS par jour avec SMS automatiques à 5 contacts de confiance pendant 30 jours.',
    priceXof: 1000,
    originalPriceXof: null,
    durationDays: 30,
    dailySosSmsLimit: 8,
    totalSmsCap: 60,
    maxAutoContacts: 5,
    badge: null,
    popular: false,
    isSpecialOffer: false,
    specialOfferLabel: null,
    offerEndsAt: null,
    active: true,
    sortOrder: 1
  },
  {
    id: 'sec_quarterly',
    label: 'Pack Sécurité Trimestriel',
    description: 'Jusqu\'à 10 SOS par jour avec SMS automatiques à 5 contacts de confiance pendant 90 jours.',
    priceXof: 2500,
    originalPriceXof: 3000,
    durationDays: 90,
    dailySosSmsLimit: 10,
    totalSmsCap: 160,
    maxAutoContacts: 5,
    badge: '-17%',
    popular: false,
    isSpecialOffer: true,
    specialOfferLabel: null,
    offerEndsAt: null,
    active: true,
    sortOrder: 2
  },
  {
    id: 'sec_yearly',
    label: 'Pack Sécurité Annuel',
    description: 'Jusqu\'à 12 SOS par jour avec SMS automatiques à 5 contacts de confiance pendant 365 jours.',
    priceXof: 9000,
    originalPriceXof: 12000,
    durationDays: 365,
    dailySosSmsLimit: 12,
    totalSmsCap: 560,
    maxAutoContacts: 5,
    badge: null,
    popular: true,
    isSpecialOffer: true,
    specialOfferLabel: null,
    offerEndsAt: null,
    active: true,
    sortOrder: 3
  }
];

export function getUtcDateString(now: Date | number | string = new Date()): string {
  const d = now instanceof Date ? now : new Date(now);
  return d.toISOString().slice(0, 10);
}

export function isSecurityPackEntitlementActive(
  entitlement: Partial<SecurityPackEntitlement> | null | undefined,
  now: number | string | Date = Date.now()
): boolean {
  if (!entitlement || !entitlement.expiresAt) return false;
  const nowMs = typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : new Date(now).getTime());
  const expMs = new Date(entitlement.expiresAt).getTime();
  return Number.isFinite(expMs) && expMs > nowMs;
}

export function computeEffectiveSecurityLimits(params: {
  entitlement?: Partial<SecurityPackEntitlement> | null;
  settings?: Partial<SecuritySettingsConfig> | null;
  envDailyLimit?: number | string | null;
  now?: number | string | Date;
}): {
  activeEntitlement: SecurityPackEntitlement | null;
  effective: {
    plan: 'free' | 'pack';
    dailySosSmsLimit: number;
    maxAutoContacts: number;
  };
} {
  const { entitlement, settings, envDailyLimit, now = Date.now() } = params;
  if (entitlement && isSecurityPackEntitlementActive(entitlement, now)) {
    const dailySosSmsLimit = Number.isInteger(Number(entitlement.dailySosSmsLimit)) && Number(entitlement.dailySosSmsLimit) >= 1
      ? Number(entitlement.dailySosSmsLimit)
      : 6;
    const maxAutoContacts = Number.isInteger(Number(entitlement.maxAutoContacts)) && Number(entitlement.maxAutoContacts) >= 1
      ? Math.min(5, Number(entitlement.maxAutoContacts))
      : 5;
    return {
      activeEntitlement: {
        packId: String(entitlement.packId || 'sec_monthly'),
        label: String(entitlement.label || 'Pack Sécurité'),
        dailySosSmsLimit,
        maxAutoContacts,
        startsAt: String(entitlement.startsAt || new Date(now).toISOString()),
        expiresAt: String(entitlement.expiresAt),
        updatedAt: String(entitlement.updatedAt || new Date(now).toISOString()),
        ...(Number(entitlement.smsCapTotal) > 0
          ? { smsCapTotal: Number(entitlement.smsCapTotal), smsUsed: Math.max(0, Number(entitlement.smsUsed) || 0) }
          : {})
      },
      effective: {
        plan: 'pack',
        dailySosSmsLimit,
        maxAutoContacts
      }
    };
  }

  const fallbackDaily = Number(envDailyLimit) || DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit;
  const fallbackContacts = DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts;

  const hasSettings = settings && (settings.freeDailySosSmsLimit !== undefined || settings.freeMaxAutoContacts !== undefined);
  const dailySosSmsLimit = hasSettings && Number.isInteger(Number(settings?.freeDailySosSmsLimit)) && Number(settings?.freeDailySosSmsLimit) >= 0
    ? Number(settings!.freeDailySosSmsLimit)
    : fallbackDaily;
  const maxAutoContacts = hasSettings && Number.isInteger(Number(settings?.freeMaxAutoContacts)) && Number(settings?.freeMaxAutoContacts) >= 0
    ? Math.min(5, Number(settings!.freeMaxAutoContacts))
    : fallbackContacts;

  return {
    activeEntitlement: null,
    effective: {
      plan: 'free',
      dailySosSmsLimit,
      maxAutoContacts
    }
  };
}

export function getSecurityPackEffectivePriceXof(
  pack: Partial<SecurityPackConfig>,
  now: number | string | Date = Date.now()
): number {
  const hasFutureTimedOffer = Boolean(pack.offerEndsAt && Number.isFinite(new Date(pack.offerEndsAt).getTime()));
  if (hasFutureTimedOffer) {
    return getEffectivePrice(pack, now);
  }
  return Number(pack.priceXof ?? pack.basePrice ?? 0);
}

export function evaluateSecurityPackPurchaseTx(params: {
  uid: string;
  packId: string;
  expectedPriceXof: number;
  idempotencyKey: string;
  existingIdempotencyData?: { response?: any } | null;
  packData?: Partial<SecurityPackConfig> | null;
  currentXofBalance: number;
  existingEntitlement?: Partial<SecurityPackEntitlement> | null;
  now?: Date | number | string;
}): {
  alreadyProcessed: boolean;
  response: any;
  writes?: {
    newXofBalance: number;
    priceXofPaid: number;
    entitlement: SecurityPackEntitlement;
    ledgerDescription: string;
    idempotencyDocId: string;
  };
} {
  const {
    uid,
    packId,
    expectedPriceXof,
    idempotencyKey,
    existingIdempotencyData,
    packData,
    currentXofBalance,
    existingEntitlement,
    now = new Date()
  } = params;

  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const idempotencyDocId = `secpack_buy_${uid}_${idempotencyKey}`;

  if (existingIdempotencyData) {
    return {
      alreadyProcessed: true,
      response: existingIdempotencyData.response || {
        success: true,
        message: 'Transaction déjà traitée (idempotence).'
      }
    };
  }

  if (!packData) {
    throw new Error('PACK_NOT_FOUND');
  }
  if (packData.active === false) {
    throw new Error('PACK_INACTIVE');
  }

  const serverPriceXof = getSecurityPackEffectivePriceXof(packData, nowMs);
  const durationDays = Number(packData.durationDays);
  const packDailyLimit = Number(packData.dailySosSmsLimit);
  const packMaxContacts = Number(packData.maxAutoContacts);
  const packLabel = String(packData.label || packId);

  if (
    !Number.isInteger(serverPriceXof) ||
    serverPriceXof <= 0 ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    durationDays > 3650 ||
    !Number.isInteger(packDailyLimit) ||
    packDailyLimit < 1 ||
    packDailyLimit > 50 ||
    !Number.isInteger(packMaxContacts) ||
    packMaxContacts < 1 ||
    packMaxContacts > 5
  ) {
    throw new Error('INVALID_SERVER_PACK_AMOUNTS');
  }

  if (serverPriceXof !== expectedPriceXof) {
    const mismatchErr: any = new Error('PRICE_CHANGED');
    mismatchErr.serverPriceXof = serverPriceXof;
    throw mismatchErr;
  }

  if (!Number.isFinite(currentXofBalance) || currentXofBalance < serverPriceXof) {
    throw new Error('INSUFFICIENT_XOF_BALANCE');
  }

  const newXofBalance = Math.floor(currentXofBalance) - serverPriceXof;

  // Un essai gratuit en cours ne se « cumule » pas : l'achat démarre aujourd'hui et remplace l'essai.
  const isExistingActive =
    isSecurityPackEntitlementActive(existingEntitlement, nowMs) &&
    existingEntitlement?.packId !== TRIAL_PACK_ID;
  const baseExpiryMs = isExistingActive
    ? new Date(existingEntitlement!.expiresAt!).getTime()
    : nowMs;
  const newExpiresAt = new Date(baseExpiryMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const startsAt = isExistingActive && existingEntitlement?.startsAt
    ? String(existingEntitlement.startsAt)
    : nowIso;

  const finalDailyLimit = isExistingActive
    ? Math.max(Number(existingEntitlement?.dailySosSmsLimit || 0), packDailyLimit)
    : packDailyLimit;
  const finalMaxContacts = isExistingActive
    ? Math.max(Number(existingEntitlement?.maxAutoContacts || 0), packMaxContacts)
    : packMaxContacts;

  // Plafond total de SMS : seulement si le pack acheté en définit un (sinon on conserve l'existant tel quel).
  const packSmsCap = Number.isInteger(Number(packData.totalSmsCap)) && Number(packData.totalSmsCap) > 0
    ? Number(packData.totalSmsCap)
    : 0;
  const existingCapped = isExistingActive && Number(existingEntitlement?.smsCapTotal) > 0;
  let smsCapFields: { smsCapTotal?: number; smsUsed?: number } = {};
  if (packSmsCap > 0) {
    smsCapFields = {
      smsCapTotal: (existingCapped ? Number(existingEntitlement!.smsCapTotal) : 0) + packSmsCap,
      smsUsed: existingCapped ? Math.max(0, Number(existingEntitlement!.smsUsed) || 0) : 0
    };
  } else if (existingCapped) {
    smsCapFields = {
      smsCapTotal: Number(existingEntitlement!.smsCapTotal),
      smsUsed: Math.max(0, Number(existingEntitlement!.smsUsed) || 0)
    };
  }

  const newEntitlement: SecurityPackEntitlement = {
    packId,
    label: packLabel,
    dailySosSmsLimit: finalDailyLimit,
    maxAutoContacts: finalMaxContacts,
    startsAt,
    expiresAt: newExpiresAt,
    updatedAt: nowIso,
    ...smsCapFields
  };

  const ledgerDescription = `Achat Pack Sécurité (${packLabel})`;

  const responsePayload = {
    success: true,
    packId,
    priceXofPaid: serverPriceXof,
    newXofBalance,
    entitlement: newEntitlement,
    message: `Pack Sécurité '${packLabel}' activé avec succès jusqu'au ${new Date(newExpiresAt).toLocaleDateString('fr-FR')}.`
  };

  return {
    alreadyProcessed: false,
    response: responsePayload,
    writes: {
      newXofBalance,
      priceXofPaid: serverPriceXof,
      entitlement: newEntitlement,
      ledgerDescription,
      idempotencyDocId
    }
  };
}

/** Frais de paiement Mobile Money ajoutés au prix (en %), arrondis à la centaine supérieure. */
export const PAYMENT_FEE_PERCENT = 5;

/** Prix affiché au client = prix net + 5 %, arrondi à la centaine supérieure (3000 → 3200). */
export function priceWithFees(netXof: number): number {
  const net = Number(netXof);
  if (!Number.isFinite(net) || net <= 0) return 0;
  return Math.ceil((net * (100 + PAYMENT_FEE_PERCENT)) / 100 / 100) * 100;
}

/** Prix à payer par Mobile Money (frais inclus) pour un pack. */
export function getSecurityPackPayablePriceXof(
  pack: Partial<SecurityPackConfig>,
  now: number | string | Date = Date.now()
): number {
  return priceWithFees(getSecurityPackEffectivePriceXof(pack, now));
}
