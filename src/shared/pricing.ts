import { SubscriptionPlanId } from '../types';

export interface PlanPricing {
  monthly: number;
  yearly: number;
}

export const PLAN_PRICING: Record<SubscriptionPlanId, PlanPricing> = {
  FREE: { monthly: 0, yearly: 0 },
  PREMIUM_CHAUFFEUR: { monthly: 3000, yearly: 30000 },
  PRO: { monthly: 10000, yearly: 100000 },
  ENTERPRISE: { monthly: 45000, yearly: 450000 },
};
