import { useState, useEffect } from 'react';
import { SubscriptionPlanId, SubscriptionStatus, UserPlan } from '../types';
import { useUserPlan } from './useUserPlan';
import { useAuth } from '../context/AuthContext';
import { FounderSandboxService, SimulatedPlanId } from '../utils/founderSandbox';

export interface UseEffectivePlanResult {
  planId: SubscriptionPlanId;
  isSimulated: boolean;
  realPlanId: SubscriptionPlanId;
  status: SubscriptionStatus;
  expiresAt?: string;
  isActive: boolean;
  loading: boolean;
  userPlan: UserPlan;
  isFounder: boolean;
  setSimulatedPlan: (planId: SimulatedPlanId | null) => void;
  clearSimulatedPlan: () => void;
}

/**
 * Hook Central de Décision pour le Plan Utilisateur / Simulation Fondateur
 * - Ne modifie JAMAIS useUserPlan.ts ni les abonnements Firestore réels.
 * - Si l'utilisateur est le Fondateur ET qu'une simulation est active, retourne le plan simulé.
 * - Pour tous les autres citoyens, retourne exclusivement le plan réel Firestore.
 */
export function useEffectivePlan(): UseEffectivePlanResult {
  const { userPlan, planId: realPlanId, status, expiresAt, isActive, loading } = useUserPlan();
  const { user, firebaseUser } = useAuth();

  const isFounder = FounderSandboxService.isFounder(user, firebaseUser);

  const [simulatedPlan, setSimulatedPlanState] = useState<SimulatedPlanId | null>(() => 
    FounderSandboxService.getSimulatedPlan(user, firebaseUser)
  );

  useEffect(() => {
    const handleSimChange = () => {
      const currentSim = FounderSandboxService.getSimulatedPlan(user, firebaseUser);
      setSimulatedPlanState(currentSim);
    };

    window.addEventListener('afrisos_plan_sim_changed', handleSimChange);
    window.addEventListener('storage', handleSimChange);
    return () => {
      window.removeEventListener('afrisos_plan_sim_changed', handleSimChange);
      window.removeEventListener('storage', handleSimChange);
    };
  }, [user, firebaseUser]);

  const effectiveSimulatedPlan = isFounder ? simulatedPlan : null;
  const isSimulated = Boolean(effectiveSimulatedPlan);
  const effectivePlanId = (effectiveSimulatedPlan || realPlanId) as SubscriptionPlanId;

  const handleSetSimulatedPlan = (planId: SimulatedPlanId | null) => {
    if (!isFounder) return;
    FounderSandboxService.setSimulatedPlan(planId, user, firebaseUser);
    setSimulatedPlanState(planId);
  };

  const handleClearSimulatedPlan = () => {
    FounderSandboxService.clearSimulatedPlan();
    setSimulatedPlanState(null);
  };

  return {
    planId: effectivePlanId,
    isSimulated,
    realPlanId,
    status: isSimulated ? 'active' : status,
    expiresAt,
    isActive: isSimulated ? true : isActive,
    loading,
    userPlan: isSimulated ? { ...userPlan, planId: effectivePlanId } : userPlan,
    isFounder,
    setSimulatedPlan: handleSetSimulatedPlan,
    clearSimulatedPlan: handleClearSimulatedPlan
  };
}
