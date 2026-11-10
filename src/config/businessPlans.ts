import { Plan, SubscriptionPlanId } from '../types';
import { PLAN_DISPLAY_NAMES, PLAN_LIMITS } from '../shared/proLimits';
import { PLAN_PRICING } from '../shared/pricing';

export const BUSINESS_PLANS: Record<SubscriptionPlanId, Plan> = {
  FREE: {
    id: 'FREE',
    name: PLAN_DISPLAY_NAMES.FREE,
    tagline: 'Pour découvrir l\'espace flotte en petite équipe',
    priceMonthlyXof: PLAN_PRICING.FREE.monthly,
    priceYearlyXof: PLAN_PRICING.FREE.yearly,
    currency: 'FCFA',
    features: [
      `Jusqu'à ${PLAN_LIMITS.FREE.maxMembers} membres inclus`,
      `Jusqu'à ${PLAN_LIMITS.FREE.maxVehicles} véhicules (${PLAN_LIMITS.FREE.maxFleets} flotte)`,
      'Attribution véhicule ↔ chauffeur',
      'Statut En service / Hors service et carte des agents actifs',
      `Alertes SOS de la flotte (rayon : ${PLAN_LIMITS.FREE.alertRadiusKm} km)`
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.FREE.alertRadiusKm,
      canAccessAdvancedZones: false,
      canManageFleet: true,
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
      `${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxMembers} membre (vous)`,
      `Jusqu'à ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxVehicles} véhicules enregistrés`,
      `Rayon d'alerte : ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm} km`,
      'Statut En service / Hors service et SOS Flotte',
      'Accès à la demande de badge Chauffeur Vérifié'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: false,
      prioritySupport: false,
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
      `Jusqu'à ${PLAN_LIMITS.PRO.maxMembers} membres inclus`,
      `${PLAN_LIMITS.PRO.maxFleets} flottes et jusqu'à ${PLAN_LIMITS.PRO.maxVehicles} véhicules`,
      'Attribution des véhicules aux chauffeurs',
      'Carte en direct des agents en service',
      'Gestion des alertes SOS de la flotte (Ouverte, Prise en charge, Clôturée)',
      `Rayon d'alerte : ${PLAN_LIMITS.PRO.alertRadiusKm} km`,
      'Accès à la demande de badge Pro Vérifié'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.PRO.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: true,
      prioritySupport: false,
      apiAccess: false,
    },
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: PLAN_DISPLAY_NAMES.ENTERPRISE,
    tagline: 'Supervision complète pour sociétés de transport, écoles, gardiennage et livraison',
    priceMonthlyXof: PLAN_PRICING.ENTERPRISE.monthly,
    priceYearlyXof: PLAN_PRICING.ENTERPRISE.yearly,
    currency: 'FCFA',
    features: [
      `Jusqu'à ${PLAN_LIMITS.ENTERPRISE.maxMembers} membres inclus`,
      `${PLAN_LIMITS.ENTERPRISE.maxFleets} flottes et jusqu'à ${PLAN_LIMITS.ENTERPRISE.maxVehicles} véhicules`,
      'Carte en direct des agents en service et attribution des véhicules',
      'Gestion complète des alertes SOS de la flotte (prise en charge et clôture)',
      `Rayon d'alerte : ${PLAN_LIMITS.ENTERPRISE.alertRadiusKm} km`,
      'Accès à la demande de badge Entreprise Certifiée',
      'Export complet des données de la flotte (CSV)'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.ENTERPRISE.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: true,
      prioritySupport: false,
      apiAccess: false,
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
