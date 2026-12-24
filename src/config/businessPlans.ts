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
      'Alertes SOS de la flotte pour toute votre équipe'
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
    tagline: 'Pour les chauffeurs professionnels, taxis, VTC et livreurs indépendants',
    priceMonthlyXof: PLAN_PRICING.PREMIUM_CHAUFFEUR.monthly,
    priceYearlyXof: PLAN_PRICING.PREMIUM_CHAUFFEUR.yearly,
    currency: 'FCFA',
    features: [
      `${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxMembers} membre dédié (conducteur / indépendant)`,
      `Jusqu'à ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxVehicles} véhicules enregistrés et suivi Actif / Inactif`,
      `Rayon d'alerte de ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm} km : incidents citoyens graves autour de vous sur la carte`,
      'Statut En service / Hors service et bouton SOS Flotte en 1 geste',
      'Carte en direct et suivi des alertes autour de vos trajets',
      'Zones à risque avancées : signalements citoyens élevés ou critiques des dernières 48 h',
      'Éligibilité à la demande de badge officiel « Chauffeur Vérifié »'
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
  COMMUNAUTE: {
    id: 'COMMUNAUTE',
    name: PLAN_DISPLAY_NAMES.COMMUNAUTE,
    tagline: 'Pour un quartier, une école ou une association : une alerte pour tout le groupe',
    priceMonthlyXof: PLAN_PRICING.COMMUNAUTE.monthly,
    priceYearlyXof: PLAN_PRICING.COMMUNAUTE.yearly,
    currency: 'FCFA',
    features: [
      `Jusqu'à ${PLAN_LIMITS.COMMUNAUTE.maxMembers} membres (habitants, élèves ou adhérents) avec gestion des rôles`,
      `${PLAN_LIMITS.COMMUNAUTE.maxFleets} groupe et jusqu'à ${PLAN_LIMITS.COMMUNAUTE.maxVehicles} véhicules / unités (bus, poste…)`,
      'Alerte SOS partagée avec tout le groupe (prise en charge et clôture)',
      'Code d\'invitation du groupe et messagerie interne d\'annonces',
      `Rayon d'alerte de ${PLAN_LIMITS.COMMUNAUTE.alertRadiusKm} km : incidents citoyens graves autour de vos membres sur la carte`,
      'Rapport mensuel d\'activité du groupe',
      'Éligibilité à la demande de badge officiel de vérification'
    ],
    limits: {
      maxActiveAlertsRadiusKm: PLAN_LIMITS.COMMUNAUTE.alertRadiusKm,
      canAccessAdvancedZones: true,
      canManageFleet: false,
      prioritySupport: false,
      apiAccess: false,
    },
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  PRO: {
    id: 'PRO',
    name: PLAN_DISPLAY_NAMES.PRO,
    tagline: 'Pilotage d\'équipe complet pour indépendants, TPE et petites flottes',
    priceMonthlyXof: PLAN_PRICING.PRO.monthly,
    priceYearlyXof: PLAN_PRICING.PRO.yearly,
    currency: 'FCFA',
    features: [
      `Jusqu'à ${PLAN_LIMITS.PRO.maxMembers} membres inclus avec gestion des rôles (Admin, Terrain, Membre)`,
      `${PLAN_LIMITS.PRO.maxFleets} flottes d'intervention et jusqu'à ${PLAN_LIMITS.PRO.maxVehicles} véhicules / unités`,
      'Attribution véhicule ↔ chauffeur et suivi de disponibilité en temps réel',
      'Carte en direct des agents en service et positions GPS de l\'équipe',
      'Gestion complète des alertes SOS de la flotte (Ouverte, Prise en charge, Clôturée)',
      `Rayon d'alerte de ${PLAN_LIMITS.PRO.alertRadiusKm} km : incidents citoyens graves autour de vos équipes sur la carte`,
      'Code d\'invitation d\'équipe (AFS-PRO) et messagerie interne d\'annonces',
      'Tableau de bord 6 onglets (Accueil, Équipe, Véhicules, Carte, Alertes, Réglages)',
      'Accès aux zones à risque avancées et alertes de zone',
      'Éligibilité à la demande de badge officiel « Pro Vérifié »'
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
      `Jusqu'à ${PLAN_LIMITS.ENTERPRISE.maxMembers} membres inclus avec gouvernance complète des rôles`,
      `${PLAN_LIMITS.ENTERPRISE.maxFleets} flottes et jusqu'à ${PLAN_LIMITS.ENTERPRISE.maxVehicles} véhicules / unités supervisés`,
      'Attribution véhicule ↔ chauffeur et suivi de disponibilité en temps réel',
      'Carte en direct des agents en service et supervision multi-flottes',
      'Gestion complète des alertes SOS de la flotte (prise en charge et clôture)',
      `Rayon d'alerte maximal de ${PLAN_LIMITS.ENTERPRISE.alertRadiusKm} km : incidents citoyens graves autour de vos équipes (couverture nationale)`,
      "Code d'invitation d'équipe (AFS-PRO) et messagerie interne d'annonces",
      'Accès aux zones à risque avancées et alertes de zone',
      'Export complet des données de la flotte en CSV (exclusif Ultra)',
      'Éligibilité à la demande de badge officiel « Entreprise Certifiée »'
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
