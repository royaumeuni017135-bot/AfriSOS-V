import { useState, useEffect } from 'react';
import { SubscriptionPlanId, SubscriptionStatus, UserPlan } from '../types';
import { SubscriptionService } from '../services/SubscriptionService';
import { useAuth } from '../context/AuthContext';

let memoryUserPlanCache: UserPlan = {
  planId: 'FREE',
  status: 'active',
  billingPeriod: 'monthly',
  startedAt: new Date().toISOString(),
  autoRenew: false
};

const cacheListeners = new Set<() => void>();

function notifyCacheListeners() {
  cacheListeners.forEach((cb) => {
    try {
      cb();
    } catch (e) {
      console.warn('[useUserPlan] Listener notification error:', e);
    }
  });
}

/**
 * Source de vérité synchrone en cache mémoire (sans localStorage)
 * mise à jour en temps réel par Firestore.
 */
export function getCachedUserPlan(): UserPlan {
  if (memoryUserPlanCache.expiresAt && memoryUserPlanCache.planId !== 'FREE') {
    const expTime = new Date(memoryUserPlanCache.expiresAt).getTime();
    if (expTime <= Date.now()) {
      return {
        planId: 'FREE',
        status: 'expired',
        billingPeriod: 'monthly',
        startedAt: memoryUserPlanCache.startedAt,
        autoRenew: false
      };
    }
  }
  return memoryUserPlanCache;
}

export function updateCachedUserPlan(plan: UserPlan) {
  memoryUserPlanCache = plan;
  notifyCacheListeners();
}

export interface UseUserPlanResult {
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  expiresAt?: string;
  isActive: boolean;
  loading: boolean;
  userPlan: UserPlan;
}

/**
 * Hook React principal consommant l'état temps réel de l'abonnement Firestore /subscriptions/{userId}.
 */
export function useUserPlan(): UseUserPlanResult {
  const { firebaseUser, isGuest, loading: authLoading } = useAuth();
  const [currentPlan, setCurrentPlan] = useState<UserPlan>(getCachedUserPlan);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const listener = () => setCurrentPlan(getCachedUserPlan());
    cacheListeners.add(listener);
    return () => {
      cacheListeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!firebaseUser?.uid || isGuest) {
      updateCachedUserPlan({
        planId: 'FREE',
        status: 'active',
        billingPeriod: 'monthly',
        startedAt: new Date().toISOString(),
        autoRenew: false
      });
      setLoading(false);
      return;
    }

    const unsub = SubscriptionService.subscribeMySubscription(firebaseUser.uid, (sub) => {
      if (sub) {
        const isUnexpired = sub.status === 'active' && new Date(sub.expiresAt).getTime() > Date.now();
        const updated: UserPlan = {
          planId: isUnexpired ? sub.planId : 'FREE',
          status: isUnexpired ? 'active' : 'expired',
          expiresAt: sub.expiresAt,
          billingPeriod: sub.billingPeriod,
          startedAt: sub.startedAt,
          autoRenew: false
        };
        updateCachedUserPlan(updated);
      } else {
        updateCachedUserPlan({
          planId: 'FREE',
          status: 'active',
          billingPeriod: 'monthly',
          startedAt: new Date().toISOString(),
          autoRenew: false
        });
      }
      setLoading(false);
    });

    return () => unsub();
  }, [firebaseUser?.uid, isGuest, authLoading]);

  const effectivePlan = getCachedUserPlan();
  const isUnexpired =
    effectivePlan.planId !== 'FREE' &&
    effectivePlan.status === 'active' &&
    !!effectivePlan.expiresAt &&
    new Date(effectivePlan.expiresAt).getTime() > Date.now();

  return {
    planId: effectivePlan.planId,
    status: effectivePlan.status,
    expiresAt: effectivePlan.expiresAt,
    isActive: isUnexpired,
    loading: authLoading || loading,
    userPlan: effectivePlan
  };
}
