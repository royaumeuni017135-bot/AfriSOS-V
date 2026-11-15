/**
 * Offres d'abonnement des prestataires de services (dépannage, mécanique, etc.).
 * Les valeurs ci-dessous sont les valeurs PAR DÉFAUT : le Fondateur peut les modifier
 * (Firestore partnerPlans/config) sans toucher au code.
 */

export type PartnerPlanId = 'BASIC' | 'PRO' | 'PREMIUM';

export interface PartnerPlan {
  id: PartnerPlanId;
  name: string;
  /** Prix pour 30 jours, en FCFA (XOF). 0 = gratuit. */
  priceXof: number;
  /** Pourcentage prélevé par AfriSOS sur chaque intervention terminée. */
  commissionRate: number;
  /** Nombre maximum d'interventions en cours en même temps. null = illimité. */
  maxActiveJobs: number | null;
  /** Interventions terminées non encore confirmées par le client : au-delà, plus d'acceptation. */
  maxUnconfirmedJobs: number;
  /** Points ajoutés au classement quand un citoyen cherche un prestataire. */
  rankingBoost: number;
  badge: string | null;
  perks: string[];
  enabled: boolean;
}

export interface PartnerPlansConfig {
  plans: Record<PartnerPlanId, PartnerPlan>;
  /** Durée d'un abonnement payé, en jours. */
  periodDays: number;
}

export const PARTNER_PLAN_IDS: PartnerPlanId[] = ['BASIC', 'PRO', 'PREMIUM'];

export const DEFAULT_PARTNER_PLANS: PartnerPlansConfig = {
  periodDays: 30,
  plans: {
    BASIC: {
      id: 'BASIC',
      name: 'Essentiel',
      priceXof: 0,
      commissionRate: 15,
      maxActiveJobs: 2,
      maxUnconfirmedJobs: 1,
      rankingBoost: 0,
      badge: null,
      perks: ['Recevoir des demandes dans vos catégories', '2 interventions en même temps', '1 intervention terminée en attente de confirmation', 'Fiche visible des citoyens'],
      enabled: true,
    },
    PRO: {
      id: 'PRO',
      name: 'Pro',
      priceXof: 5000,
      commissionRate: 10,
      maxActiveJobs: 5,
      maxUnconfirmedJobs: 3,
      rankingBoost: 10,
      badge: 'Pro',
      perks: ['Commission réduite à 10 %', '5 interventions en même temps', 'Jusqu\'à 3 interventions en attente de confirmation', 'Badge Pro sur votre fiche', 'Meilleure place dans les résultats', 'Statistiques détaillées'],
      enabled: true,
    },
    PREMIUM: {
      id: 'PREMIUM',
      name: 'Premium',
      priceXof: 15000,
      commissionRate: 6,
      maxActiveJobs: null,
      maxUnconfirmedJobs: 5,
      rankingBoost: 25,
      badge: 'Premium',
      perks: ['Commission la plus basse : 6 %', 'Interventions illimitées', 'Jusqu\'à 5 interventions en attente de confirmation', 'Badge Premium et mise en avant', 'Toujours en tête des résultats', 'Support prioritaire'],
      enabled: true,
    },
  },
};

export const PARTNER_CATEGORY_LABELS: Record<string, string> = {
  AUTO_ASSISTANCE: 'Assistance auto',
  MOTO_ASSISTANCE: 'Assistance moto',
  TOWING: 'Remorquage',
  MECHANIC: 'Mécanique',
  DRIVER: 'Chauffeur',
  VTC: 'VTC',
  PHARMACY: 'Pharmacie',
  MEDICAL: 'Médical',
  SECURITY: 'Sécurité',
  EMERGENCY_ASSISTANCE: 'Assistance d\'urgence',
  FUEL: 'Carburant',
  TIRE_SERVICE: 'Pneus',
  BATTERY: 'Batterie',
  LOCKSMITH: 'Serrurerie',
  ELECTRICIAN: 'Électricité',
  PLUMBER: 'Plomberie',
};

export const PARTNER_CATEGORY_IDS = Object.keys(PARTNER_CATEGORY_LABELS);

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Valide et complète une configuration venant de la base (ou d'un formulaire Fondateur). */
export function normalizePartnerPlansConfig(raw: any): PartnerPlansConfig {
  const out: PartnerPlansConfig = {
    periodDays: Math.round(clampNumber(raw?.periodDays, 1, 366, DEFAULT_PARTNER_PLANS.periodDays)),
    plans: {} as Record<PartnerPlanId, PartnerPlan>,
  };
  for (const id of PARTNER_PLAN_IDS) {
    const def = DEFAULT_PARTNER_PLANS.plans[id];
    const src = raw?.plans?.[id] || {};
    const maxJobsRaw = src.maxActiveJobs;
    out.plans[id] = {
      id,
      name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 40) : def.name,
      priceXof: id === 'BASIC' ? 0 : Math.round(clampNumber(src.priceXof, 0, 10_000_000, def.priceXof)),
      commissionRate: clampNumber(src.commissionRate, 0, 50, def.commissionRate),
      maxActiveJobs:
        maxJobsRaw === null ? null : maxJobsRaw === undefined ? def.maxActiveJobs : Math.round(clampNumber(maxJobsRaw, 1, 1000, def.maxActiveJobs ?? 1)),
      maxUnconfirmedJobs: Math.round(clampNumber(src.maxUnconfirmedJobs, 1, 50, def.maxUnconfirmedJobs)),
      rankingBoost: clampNumber(src.rankingBoost, 0, 100, def.rankingBoost),
      badge: typeof src.badge === 'string' ? (src.badge.trim().slice(0, 20) || null) : def.badge,
      perks: Array.isArray(src.perks)
        ? src.perks.filter((p: unknown) => typeof p === 'string' && p.trim()).slice(0, 8).map((p: string) => p.trim().slice(0, 120))
        : def.perks,
      enabled: id === 'BASIC' ? true : src.enabled === undefined ? def.enabled : Boolean(src.enabled),
    };
  }
  return out;
}

/** Plan réellement appliqué : un abonnement payé expiré retombe sur l'offre gratuite. */
export function resolveEffectivePlanId(
  partner: { planId?: string; planExpiresAt?: string | null } | null | undefined,
  config: PartnerPlansConfig,
  nowMs: number = Date.now()
): PartnerPlanId {
  const id = (partner?.planId || 'BASIC') as PartnerPlanId;
  if (!PARTNER_PLAN_IDS.includes(id) || id === 'BASIC') return 'BASIC';
  if (!config.plans[id]?.enabled) return 'BASIC';
  const exp = partner?.planExpiresAt ? Date.parse(partner.planExpiresAt) : NaN;
  if (!Number.isFinite(exp) || exp <= nowMs) return 'BASIC';
  return id;
}

/** Commission en FCFA pour une intervention terminée (arrondie à l'unité). */
export function computePartnerCommission(amountXof: number, ratePercent: number): { commission: number; partnerNet: number } {
  const amount = Math.max(0, Math.round(Number(amountXof) || 0));
  const rate = Math.min(100, Math.max(0, Number(ratePercent) || 0));
  const commission = Math.round((amount * rate) / 100);
  return { commission, partnerNet: amount - commission };
}

/** Enchaînement autorisé des statuts d'une intervention, du point de vue du prestataire. */
export const PARTNER_JOB_TRANSITIONS: Record<string, { from: string[]; to: string }> = {
  ACCEPT: { from: ['SEARCHING', 'MATCHED', 'SENT'], to: 'ACCEPTED' },
  EN_ROUTE: { from: ['ACCEPTED'], to: 'EN_ROUTE' },
  ARRIVED: { from: ['EN_ROUTE'], to: 'ARRIVED' },
  START: { from: ['ARRIVED'], to: 'IN_PROGRESS' },
  COMPLETE: { from: ['IN_PROGRESS', 'ARRIVED'], to: 'COMPLETED' },
};

/** Statuts qui comptent comme « intervention en cours » pour la limite simultanée. */
export const PARTNER_ACTIVE_STATUSES = ['SENT', 'MATCHED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'];
