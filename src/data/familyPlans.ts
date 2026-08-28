export interface FamilyPlanConfig {
  id: 'free' | 'plus' | 'pro' | 'max';
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  memberLimit: number;
  maxMembersDisplay: string;
  features: string[];
  active: boolean;
  order: number;
}

export const FAMILY_PLANS: Record<'free' | 'plus' | 'pro' | 'max', FamilyPlanConfig> = {
  free: {
    id: 'free',
    name: 'Family Free',
    monthlyPrice: 0,
    yearlyPrice: 0,
    memberLimit: 2,
    maxMembersDisplay: '2 membres',
    features: [
      'Expérience Family de base',
      'Jusqu’à 2 membres',
      'Localisation sécurisée en temps réel',
      'Alertes SOS d’urgence'
    ],
    active: true,
    order: 1
  },
  plus: {
    id: 'plus',
    name: 'Family Plus',
    monthlyPrice: 1500,
    yearlyPrice: 15000,
    memberLimit: 5,
    maxMembersDisplay: '5 membres',
    features: [
      'Jusqu’à 5 membres',
      'Fonctionnalités Family premium',
      'Historique étendu des alertes',
      'Zones de sécurité partagées'
    ],
    active: true,
    order: 2
  },
  pro: {
    id: 'pro',
    name: 'Family Pro',
    monthlyPrice: 3000,
    yearlyPrice: 30000,
    memberLimit: 10,
    maxMembersDisplay: '10 membres',
    features: [
      'Jusqu’à 10 membres',
      'Fonctionnalités avancées',
      'Statistiques de sécurité détaillées',
      'Support dédié prioritaire'
    ],
    active: true,
    order: 3
  },
  max: {
    id: 'max',
    name: 'Family Max',
    monthlyPrice: 5000,
    yearlyPrice: 50000,
    memberLimit: 15,
    maxMembersDisplay: '15+ membres',
    features: [
      '15+ membres illimités',
      'Toutes les fonctionnalités avancées',
      'Gestion multi-cercle et administration pro',
      'Protection maximale famille élargie'
    ],
    active: true,
    order: 4
  }
};

export function getFamilyPlanConfig(planId: string): FamilyPlanConfig {
  const normalized = (planId || 'free').toLowerCase();
  if (normalized.includes('plus')) return FAMILY_PLANS.plus;
  if (normalized.includes('pro')) return FAMILY_PLANS.pro;
  if (normalized.includes('max')) return FAMILY_PLANS.max;
  return FAMILY_PLANS.free;
}
