import { SubscriptionPlanId, UserPlan, Payment, Transaction } from '../types';
import { BUSINESS_PLANS } from '../config/businessPlans';

const USER_PLAN_STORAGE_KEY = 'afrisos_user_plan_v1';
const PAYMENTS_STORAGE_KEY = 'afrisos_payments_v1';

export function getStoredUserPlan(): UserPlan {
  try {
    const raw = localStorage.getItem(USER_PLAN_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load user plan', e);
  }
  // Default free plan
  return {
    planId: 'FREE',
    status: 'active',
    billingPeriod: 'monthly',
    startedAt: new Date().toISOString(),
    autoRenew: true,
  };
}

export function saveUserPlan(plan: UserPlan): void {
  try {
    localStorage.setItem(USER_PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch (e) {
    console.error('Failed to save user plan', e);
  }
}

export function upgradePlan(planId: SubscriptionPlanId, period: 'monthly' | 'yearly', paymentMethod: Payment['paymentMethod']): { userPlan: UserPlan; payment: Payment } {
  const price = period === 'monthly' ? BUSINESS_PLANS[planId].priceMonthlyXof : BUSINESS_PLANS[planId].priceYearlyXof;
  
  const userPlan: UserPlan = {
    planId,
    status: 'active',
    billingPeriod: period,
    startedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + (period === 'monthly' ? 30 : 365) * 24 * 60 * 60 * 1000).toISOString(),
    autoRenew: true,
  };
  saveUserPlan(userPlan);

  const payment: Payment = {
    id: `pay_${Date.now()}`,
    userId: 'current_user',
    planId,
    amountXof: price,
    currency: 'FCFA',
    status: 'completed',
    paymentMethod,
    createdAt: new Date().toISOString(),
    referenceId: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
  };

  try {
    const payments = getPayments();
    localStorage.setItem(PAYMENTS_STORAGE_KEY, JSON.stringify([payment, ...payments]));
  } catch (e) {
    console.error('Failed to save payment record', e);
  }

  return { userPlan, payment };
}

export function getPayments(): Payment[] {
  try {
    const raw = localStorage.getItem(PAYMENTS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load payments', e);
  }
  return [];
}

export function logAnalyticsEvent(eventName: string, data?: Record<string, any>): void {
  try {
    const logs = JSON.parse(localStorage.getItem('afrisos_analytics_v1') || '[]');
    logs.push({
      eventName,
      timestamp: new Date().toISOString(),
      data: data || {}
    });
    // Keep last 100 events
    if (logs.length > 100) logs.shift();
    localStorage.setItem('afrisos_analytics_v1', JSON.stringify(logs));
  } catch (e) {
    console.error('Failed to log analytics', e);
  }
}

