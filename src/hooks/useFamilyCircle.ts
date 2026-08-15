import { useState, useEffect, useCallback } from 'react';
import { FamilyCircle, FamilyPermissions, FamilyRole } from '../types';
import { FamilyService } from '../services/FamilyService';
import { FamilyRepository } from '../repositories/FamilyRepository';

export function useFamilyCircle(currentUser: { uid?: string; id?: string; name: string; email: string; phone?: string } | null) {
  const [circle, setCircle] = useState<FamilyCircle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const userId = currentUser?.uid || currentUser?.id;

  const loadCircle = useCallback(async () => {
    if (!userId) {
      setCircle(null);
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
      const data = await FamilyService.getUserCircle(userId);
      setCircle(data);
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
    if (!userId) throw new Error('Utilisateur non connecté');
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
    if (!userId) throw new Error('Utilisateur non connecté');
    try {
      setError(null);
      const updated = await FamilyService.acceptInvitation(circleId, invitationId, {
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

  const purchasePlanWithWallet = async (plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX', period: 'monthly' | 'yearly', idempotencyKey: string) => {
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

  return {
    circle,
    loading,
    error,
    refreshCircle: loadCircle,
    createCircle,
    inviteMember,
    acceptInvitation,
    removeMember,
    updatePermissions,
    updateRole,
    updatePlan,
    purchasePlanWithWallet,
    leaveCircle
  };
}
