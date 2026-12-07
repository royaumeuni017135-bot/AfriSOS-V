import { SubscriptionPlanId } from '../types';

export const PLAN_DISPLAY_NAMES: Record<SubscriptionPlanId, string> = {
  FREE: 'Découverte',
  PREMIUM_CHAUFFEUR: 'Chauffeur Premium',
  COMMUNAUTE: 'Communauté',
  PRO: 'Pro',
  ENTERPRISE: 'Ultra',
};

export interface PlanLimits {
  maxMembers: number;
  maxFleets: number;
  maxVehicles: number;
  alertRadiusKm: number;
}

export const PLAN_LIMITS: Record<SubscriptionPlanId, PlanLimits> = {
  FREE: {
    maxMembers: 3,
    maxFleets: 1,
    maxVehicles: 3,
    alertRadiusKm: 10,
  },
  PREMIUM_CHAUFFEUR: {
    maxMembers: 1,
    maxFleets: 1,
    maxVehicles: 3,
    alertRadiusKm: 50,
  },
  COMMUNAUTE: {
    maxMembers: 15,
    maxFleets: 1,
    maxVehicles: 5,
    alertRadiusKm: 50,
  },
  PRO: {
    maxMembers: 35,
    maxFleets: 3,
    maxVehicles: 15,
    alertRadiusKm: 150,
  },
  ENTERPRISE: {
    maxMembers: 100,
    maxFleets: 10,
    maxVehicles: 60,
    alertRadiusKm: 500,
  },
};
