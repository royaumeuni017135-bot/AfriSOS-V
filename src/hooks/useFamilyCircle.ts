import { useState, useEffect, useCallback } from 'react';
import { FamilyCircle, FamilyInvitation, FamilyPermissions, FamilyRole } from '../types';
import { FamilyService, FamilyTrialInfo } from '../services/FamilyService';
import { FamilyRepository } from '../repositories/FamilyRepository';

export function useFamilyCircle(currentUser: { uid?: string; id?: string; name: string; email: string; phone?: string } | null) {
  const [circle, setCircle] = useState<FamilyCircle | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<FamilyInvitation[]>([]);
  const [trialInfo, setTrialInfo] = useState<FamilyTrialInfo>({
    trialEnabled: false,
    trialDays: 7,
    trialCampaignId: '',
    alreadyUsed: false
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const userId = currentUser?.uid || currentUser?.id;

  const loadCircle = useCallback(async () => {
    if (!userId) {
      setCircle(null);
      setPendingInvitations([]);
      setLoading(false);
      return;
    }
    const cached = FamilyRepository.getLocalCircleForUser(userId);
    if (cached) {
      setCircle(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [data, invites, trial] = await Promise.all([
        FamilyService.getUserCircle(userId),
        FamilyService.getMyPendingInvitations(),
        FamilyService.getTrialInfo()
      ]);
      setCircle(data);
      setPendingInvitations(invites);
      setTrialInfo(trial);
    } catch (e: any) {
      if (!cached) {
        setError(e.message || 'Erreur lors du chargement du cercle familial');
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadCircle();
  }, [loadCircle]);

  const createCircle = async (name: string, description: string = '') => {
    if (!userId || !currentUser) throw new Error('Utilisateur non connecté');
    try {
      setError(null);
      const newCircle = await FamilyService.createCircle(userId, name, description, {
        name: currentUser.name,
        email: currentUser.email,
        phone: currentUser.phone
      });
      setCircle(newCircle);
      return newCircle;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const inviteMember = async (email: string) => {
    if (!circle || !userId) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const updated = await FamilyService.inviteMember(circle.id, email, userId);
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const acceptInvitation = async (circleId: string, invitationId: string) => {
    if (!userId || !currentUser) throw new Error('Utilisateur non connecté');
    try {
      setError(null);
      const updated = await FamilyService.acceptInvitation(circleId, invitationId, {
        uid: userId,
        name: currentUser.name,
        email: currentUser.email,
        phone: currentUser.phone
      });
      setCircle(updated);
      setPendingInvitations(prev => prev.filter(i => i.id !== invitationId));
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const joinByCode = async (code: string) => {
    if (!userId || !currentUser) throw new Error('Utilisateur non connecté');
    try {
      setError(null);
      const updated = await FamilyService.joinCircleByCode(code, {
        uid: userId,
        name: currentUser.name,
        email: currentUser.email,
        phone: currentUser.phone
      });
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const removeMember = async (memberUserId: string) => {
    if (!circle) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const updated = await FamilyService.removeMember(circle.id, memberUserId);
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const updatePermissions = async (memberUserId: string, permissions: FamilyPermissions) => {
    if (!circle) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const updated = await FamilyService.updatePermissions(circle.id, memberUserId, permissions);
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const updateRole = async (memberUserId: string, role: FamilyRole) => {
    if (!circle) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const updated = await FamilyService.updateRole(circle.id, memberUserId, role);
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const leaveCircle = async () => {
    if (!circle || !userId) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      await FamilyService.leaveCircle(circle.id, userId);
      setCircle(null);
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const updatePlan = async (plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX') => {
    if (!circle) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const updated = await FamilyService.updatePlan(circle.id, plan);
      setCircle(updated);
      return updated;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const purchasePlanWithWallet = async (
    plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX',
    period: 'monthly' | 'yearly',
    idempotencyKey: string
  ) => {
    if (!circle || !userId) throw new Error('Aucun cercle ou utilisateur actif');
    try {
      setError(null);
      const res = await FamilyService.purchasePlanWithWallet(userId, circle.id, plan, period, idempotencyKey);
      if (res.success && res.updatedCircle) {
        setCircle(res.updatedCircle);
        return res.updatedCircle;
      } else {
        throw new Error(res.error || "Une erreur inconnue s'est produite lors de la transaction.");
      }
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const startFreeTrial = async () => {
    if (!circle || !userId) throw new Error('Aucun cercle actif');
    try {
      setError(null);
      const res = await FamilyService.startFreeTrial(circle.id);
      if (!res.success) {
        throw new Error(res.error || "Impossible d'activer l'essai gratuit.");
      }
      if (res.updatedCircle) {
        setCircle(res.updatedCircle);
      }
      setTrialInfo(prev => ({ ...prev, alreadyUsed: true }));
      return res;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const broadcastSos = async (
    action: 'TRIGGER' | 'RESOLVE',
    payload?: {
      sosId?: string;
      emergencyType?: string;
      location?: { lat?: number; lng?: number; addressName?: string };
      batteryLevel?: number | null;
    }
  ) => {
    if (!circle) return null;
    const updated = await FamilyService.broadcastSos(circle.id, action, payload);
    if (updated) setCircle(updated);
    return updated;
  };

  return {
    circle,
    pendingInvitations,
    trialInfo,
    loading,
    error,
    refreshCircle: loadCircle,
    createCircle,
    inviteMember,
    acceptInvitation,
    joinByCode,
    removeMember,
    updatePermissions,
    updateRole,
    updatePlan,
    purchasePlanWithWallet,
    startFreeTrial,
    broadcastSos,
    leaveCircle
  };
}
