import { Plan, SubscriptionPlanId } from '../types';
import { PLAN_DISPLAY_NAMES, PLAN_LIMITS } from '../shared/proLimits';
import { PLAN_PRICING } from '../shared/pricing';

export const BUSINESS_PLANS: Record<SubscriptionPlanId, Plan> = {
  FREE: {
    id: 'FREE',
    name: PLAN_DISPLAY_NAMES.FREE,
    tagline: 'Pour tous les citoyens et sentinelles de base',
    priceMonthlyXof: PLAN_PRICING.FREE.monthly,
    priceYearlyXof: PLAN_PRICING.FREE.yearly,
    currency: 'FCFA',
    features: [
      'Signalements de base',
      'Consultation des alertes en temps réel',
      'SOS d’urgence basique',
      `${PLAN_LIMITS.FREE.maxMembers} membres inclus`,
      `${PLAN_LIMITS.FREE.maxVehicles} véhicules`,
      `Rayon d'alerte : ${PLAN_LIMITS.FREE.alertRadiusKm} km`
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.FREE.alertRadiusKm,
      canAccessAdvancedZones: false,
      canManageFleet: false,
      prioritySupport: false,
      apiAccess: false,
    },
    badgeColor: 'bg-gray-800 text-gray-300 border-gray-700',
  },
  PREMIUM_CHAUFFEUR: {
    id: 'PREMIUM_CHAUFFEUR',
    name: PLAN_DISPLAY_NAMES.PREMIUM_CHAUFFEUR,
    tagline: 'Pour les chauffeurs professionnels, taxis et VTC',
    priceMonthlyXof: PLAN_PRICING.PREMIUM_CHAUFFEUR.monthly,
    priceYearlyXof: PLAN_PRICING.PREMIUM_CHAUFFEUR.yearly,
    currency: 'FCFA',
    features: [
      'Badge Chauffeur Vérifié',
      'Alertes avancées (routes bloquées, barrages)',
      `${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxMembers} membre (vous)`,
      `${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxVehicles} véhicules`,
      `Rayon d'alerte : ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm} km`,
      'Assistance SOS prioritaire chauffeurs'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: false,
      prioritySupport: true,
      apiAccess: false,
    },
    badgeColor: 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40',
    popular: true,
  },
  PRO: {
    id: 'PRO',
    name: PLAN_DISPLAY_NAMES.PRO,
    tagline: 'Pour les professionnels et petites flottes',
    priceMonthlyXof: PLAN_PRICING.PRO.monthly,
    priceYearlyXof: PLAN_PRICING.PRO.yearly,
    currency: 'FCFA',
    features: [
      'Tous les avantages Chauffeur Premium',
      `${PLAN_LIMITS.PRO.maxMembers} membres inclus`,
      `${PLAN_LIMITS.PRO.maxFleets} flottes et ${PLAN_LIMITS.PRO.maxVehicles} véhicules`,
      `Rayon d'alerte : ${PLAN_LIMITS.PRO.alertRadiusKm} km`,
      'Badge Pro Vérifié',
      'Support prioritaire (Bientôt)',
      'Rapports détaillés (Bientôt)'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.PRO.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: true,
      prioritySupport: true,
      apiAccess: true,
    },
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: PLAN_DISPLAY_NAMES.ENTERPRISE,
    tagline: 'La puissance absolue pour les grandes flottes',
    priceMonthlyXof: PLAN_PRICING.ENTERPRISE.monthly,
    priceYearlyXof: PLAN_PRICING.ENTERPRISE.yearly,
    currency: 'FCFA',
    features: [
      'Solution complète Ultra',
      `${PLAN_LIMITS.ENTERPRISE.maxMembers} membres inclus`,
      `${PLAN_LIMITS.ENTERPRISE.maxFleets} flottes et ${PLAN_LIMITS.ENTERPRISE.maxVehicles} véhicules`,
      `Rayon d'alerte : ${PLAN_LIMITS.ENTERPRISE.alertRadiusKm} km`,
      'Badge Entreprise Certifié',
      'Export CSV illimité',
      'Support prioritaire dédié',
      'API & Intégration SI (Bientôt)'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.ENTERPRISE.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: true,
      prioritySupport: true,
      apiAccess: true,
    },
    badgeColor: 'bg-amber-500/25 text-amber-300 border-amber-500/50',
  }
};

export function formatXof(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

export function hasFeature(planId: SubscriptionPlanId, featureKey: keyof Plan['limits']): boolean {
  const plan = BUSINESS_PLANS[planId] || BUSINESS_PLANS.FREE;
  return !!plan.limits[featureKey];
}

export function getAlertRadiusKm(planId?: SubscriptionPlanId | string | null): number {
  if (!planId || !(planId in BUSINESS_PLANS)) {
    return PLAN_LIMITS.FREE.alertRadiusKm;
  }
  return PLAN_LIMITS[planId as SubscriptionPlanId].alertRadiusKm;
}
