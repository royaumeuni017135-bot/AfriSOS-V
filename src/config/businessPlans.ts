import { Plan, SubscriptionPlanId } from '../types';

export const BUSINESS_PLANS: Record<SubscriptionPlanId, Plan> = {
  FREE: {
    id: 'FREE',
    name: 'Standard AfriSOS',
    tagline: 'Pour tous les citoyens et sentinelles de base',
    priceMonthlyXof: 0,
    priceYearlyXof: 0,
    currency: 'FCFA',
    features: [
      'Signalements de base',
      'Consultation des alertes en temps réel',
      'Accès au profil sentinelle',
      'SOS d’urgence basique'
    ],
    limits: {
      maxActiveAlertsRadiusKm: 10,
      canAccessAdvancedZones: false,
      canManageFleet: false,
      prioritySupport: false,
      apiAccess: false,
    },
    badgeColor: 'bg-gray-800 text-gray-300 border-gray-700',
  },
  PREMIUM_CHAUFFEUR: {
    id: 'PREMIUM_CHAUFFEUR',
    name: 'Chauffeur Premium',
    tagline: 'Pour les chauffeurs professionnels, taxis et VTC',
    priceMonthlyXof: 3000,
    priceYearlyXof: 30000,
    currency: 'FCFA',
    features: [
      'Alertes avancées en temps réel (routes bloquées, barrages)',
      'Accès prioritaire aux zones à risque et contournements',
      'Historique et statistiques de conduite',
      'Assistance SOS prioritaire chauffeurs',
      'Badge Chauffeur Vérifié'
    ],
    limits: {
      maxActiveAlertsRadiusKm: 50,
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
    name: 'Compte Pro / Indépendant',
    tagline: 'Pour les professionnels de la sécurité et flottes légères',
    priceMonthlyXof: 10000,
    priceYearlyXof: 100000,
    currency: 'FCFA',
    features: [
      'Tous les avantages Chauffeur Premium',
      'Outils professionnels & analytiques avancés',
      'Rapports de sécurité géolocalisés détaillés',
      'Support technique dédié 7j/7',
      'Gestion multi-utilisateurs (jusqu’à 5)'
    ],
    limits: {
      maxActiveAlertsRadiusKm: 150,
      canAccessAdvancedZones: true,
      canManageFleet: true,
      prioritySupport: true,
      apiAccess: true,
    },
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Entreprise & Flotte',
    tagline: 'Pour les compagnies de transport et grandes entreprises',
    priceMonthlyXof: 45000,
    priceYearlyXof: 450000,
    currency: 'FCFA',
    features: [
      'Solution complète entreprise & flottes illimitées',
      'Administration centrale des chauffeurs et véhicules',
      'Tableaux de bord d’intelligence de flotte en direct',
      'API dédiée & intégration SI partenaires',
      'Gestionnaire de compte dédié AfriSOS'
    ],
    limits: {
      maxActiveAlertsRadiusKm: 500,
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
    return BUSINESS_PLANS.FREE.limits.maxActiveAlertsRadiusKm; // 10 km
  }
  return BUSINESS_PLANS[planId as SubscriptionPlanId].limits.maxActiveAlertsRadiusKm;
}

