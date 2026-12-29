import { FamilyCircle, FamilyInvitation, FamilyPermissions, FamilyRole } from '../types';
import { FamilyRepository } from '../repositories/FamilyRepository';
import { NotificationService } from './NotificationService';
import { auth } from '../config/firebase';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export interface FamilyTrialInfo {
  trialEnabled: boolean;
  trialDays: number;
  trialCampaignId: string;
  alreadyUsed: boolean;
}

export class FamilyService {
  static async getUserCircle(userId: string): Promise<FamilyCircle | null> {
    if (!userId) return null;
    return await FamilyRepository.getCircleByUser(userId);
  }

  static async createCircle(
    userId: string,
    name: string,
    description: string = '',
    user: { name: string; email: string; phone?: string }
  ): Promise<FamilyCircle> {
    if (!userId) throw new Error('Utilisateur non authentifié');
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    if (!name || name.trim().length < 2) throw new Error('Le nom de famille doit contenir au moins 2 caractères.');
    const circle = await FamilyRepository.createCircle(userId, name, description, user.name, user.email, user.phone);

    NotificationService.dispatchNotification({
      title: `👨‍👩‍👧‍👦 Cercle créé : ${circle.name}`,
      message: `Votre cercle familial "${circle.name}" a été créé avec succès.`,
      type: 'community',
      severity: 'faible'
    });

    return circle;
  }

  static async inviteMember(circleId: string, email: string, currentUserId: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    if (!email || !email.includes('@')) throw new Error('Adresse email invalide');
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) {
      const res = await fetch('/api/family/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ circleId, email: email.toLowerCase().trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erreur lors de l'envoi de l'invitation.");
      }
      if (data.circle) {
        FamilyRepository.saveLocalCircle(data.circle);
        return data.circle;
      }
    }
    return await FamilyRepository.inviteMember(circleId, email, currentUserId);
  }

  static async getMyPendingInvitations(): Promise<FamilyInvitation[]> {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return [];
      const res = await fetch('/api/family/my-invitations', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.invitations) ? data.invitations : [];
    } catch {
      return [];
    }
  }

  static async acceptInvitation(
    circleId: string,
    invitationId: string,
    user: { uid: string; name: string; email: string; phone?: string }
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) {
      const res = await fetch('/api/family/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          circleId,
          invitationId,
          name: user.name,
          phone: user.phone || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Impossible d'accepter cette invitation.");
      }
      if (data.circle) {
        FamilyRepository.saveLocalCircle(data.circle);
        NotificationService.dispatchNotification({
          title: `🤝 Cercle Rejoint : ${data.circle.name}`,
          message: `Vous êtes maintenant membre du cercle familial "${data.circle.name}".`,
          type: 'community',
          severity: 'faible'
        });
        return data.circle;
      }
    }

    const circle = await FamilyRepository.acceptInvitation(circleId, invitationId, user);
    NotificationService.dispatchNotification({
      title: `🤝 Cercle Rejoint : ${circle.name}`,
      message: `Vous êtes maintenant membre du cercle familial "${circle.name}".`,
      type: 'community',
      severity: 'faible'
    });
    return circle;
  }

  static async joinCircleByCode(
    code: string,
    user: { uid: string; name: string; email: string; phone?: string }
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) throw new Error('Veuillez saisir le code du cercle familial.');

    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) throw new Error('Authentification requise pour rejoindre un cercle.');

    const res = await fetch('/api/family/join', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        code: cleanCode,
        name: user.name,
        phone: user.phone || ''
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.circle) {
      throw new Error(data.error || 'Code de cercle introuvable ou cercle complet.');
    }

    FamilyRepository.saveLocalCircle(data.circle);
    NotificationService.dispatchNotification({
      title: `🤝 Cercle Rejoint : ${data.circle.name}`,
      message: `Vous êtes maintenant membre du cercle familial "${data.circle.name}".`,
      type: 'community',
      severity: 'faible'
    });
    return data.circle;
  }

  static async refuseInvitation(circleId: string, invitationId: string): Promise<FamilyCircle> {
    return await FamilyRepository.refuseInvitation(circleId, invitationId);
  }

  static async removeMember(circleId: string, memberUserId: string): Promise<FamilyCircle> {
    return await FamilyRepository.removeMember(circleId, memberUserId);
  }

  static async updatePermissions(circleId: string, memberUserId: string, permissions: FamilyPermissions): Promise<FamilyCircle> {
    // Un membre règle ses propres autorisations via le serveur (les règles Firestore ne lui permettent que de quitter le cercle).
    if (auth.currentUser?.uid === memberUserId) {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch('/api/family/my-permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ circleId, permissions })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && data.circle) {
          FamilyRepository.saveLocalCircle(data.circle);
          return data.circle;
        }
        if (res.status !== 404) throw new Error(data?.error || 'Erreur lors de la mise à jour des autorisations.');
      }
    }
    return await FamilyRepository.updateMemberPermissions(circleId, memberUserId, permissions);
  }

  static async updateRole(circleId: string, memberUserId: string, role: FamilyRole): Promise<FamilyCircle> {
    return await FamilyRepository.updateMemberRole(circleId, memberUserId, role);
  }

  static async purchasePlanWithWallet(
    userId: string,
    circleId: string,
    plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX',
    period: 'monthly' | 'yearly',
    idempotencyKey: string,
    promoCode?: string
  ): Promise<{ success: boolean; error?: string; updatedCircle?: FamilyCircle }> {
    if (!userId) {
      return { success: false, error: 'Utilisateur non authentifié' };
    }
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }

    if (plan === 'FREE') {
      return { success: false, error: 'Le plan gratuit ne nécessite pas de paiement par la Boutique.' };
    }

    if (!['PLUS', 'PRO', 'MAX'].includes(plan)) {
      return { success: false, error: "Ce plan d'abonnement est invalide ou non disponible." };
    }

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return { success: false, error: 'Authentification requise' };

      const res = await fetch('/api/boutique/spend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          type: 'FAMILY_PLAN',
          targetId: circleId,
          itemId: plan,
          period,
          idempotencyKey,
          promoCode
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Échec de la transaction sécurisée sur le serveur.' };
      }

      const updatedCircle = await FamilyRepository.getCircle(circleId);
      return { success: true, updatedCircle: updatedCircle || undefined };
    } catch (error: any) {
      console.error('Erreur lors de la transaction sécurisée Family plan', error);
      return { success: false, error: `Erreur réseau : ${error.message || error}` };
    }
  }

  static async getTrialInfo(): Promise<FamilyTrialInfo> {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/family/trial-info', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) return { trialEnabled: false, trialDays: 7, trialCampaignId: '', alreadyUsed: false };
      const data = await res.json();
      return {
        trialEnabled: data.trialEnabled === true,
        trialDays: Number(data.trialDays) || 7,
        trialCampaignId: String(data.trialCampaignId || ''),
        alreadyUsed: data.alreadyUsed === true
      };
    } catch {
      return { trialEnabled: false, trialDays: 7, trialCampaignId: '', alreadyUsed: false };
    }
  }

  static async startFreeTrial(circleId: string): Promise<{ success: boolean; error?: string; message?: string; updatedCircle?: FamilyCircle }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return { success: false, error: 'Authentification requise.' };

      const res = await fetch('/api/family/trial/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ circleId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || "Impossible d'activer l'essai gratuit." };
      }
      const updatedCircle = await FamilyRepository.getCircle(circleId);
      return {
        success: true,
        message: data.message,
        updatedCircle: updatedCircle || undefined
      };
    } catch (err: any) {
      return { success: false, error: err.message || "Erreur lors de l'activation de l'essai gratuit." };
    }
  }

  static async broadcastSos(
    circleId: string,
    action: 'TRIGGER' | 'RESOLVE',
    payload?: {
      sosId?: string;
      emergencyType?: string;
      location?: { lat?: number; lng?: number; addressName?: string };
      batteryLevel?: number | null;
    }
  ): Promise<FamilyCircle | null> {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return null;
      const res = await fetch('/api/family/sos-broadcast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          circleId,
          action,
          ...payload
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.circle) {
        FamilyRepository.saveLocalCircle(data.circle);
        return data.circle;
      }
      return null;
    } catch {
      return null;
    }
  }

  static async updatePlan(circleId: string, plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX'): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    if (plan !== 'FREE') {
      throw new Error('Les plans payants doivent être réglés via la Boutique sécurisée.');
    }
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) {
      const res = await fetch('/api/family/downgrade-free', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ circleId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Impossible de passer au plan Gratuit.');
      }
      if (data.circle) {
        FamilyRepository.saveLocalCircle(data.circle);
        return data.circle;
      }
    }
    return await FamilyRepository.updateCirclePlan(circleId, 'FREE');
  }

  static async leaveCircle(circleId: string, userId: string): Promise<void> {
    await FamilyRepository.leaveCircle(circleId, userId);
  }

  static getFamilyMetrics() {
    let freeCount = 0;
    let plusCount = 0;
    let proCount = 0;
    let maxCount = 0;

    try {
      const rawCircle = localStorage.getItem('afrisos_family_circle_v1');
      if (rawCircle) {
        const circle = JSON.parse(rawCircle);
        if (circle.plan === 'FREE') freeCount++;
        else if (circle.plan === 'PLUS') plusCount++;
        else if (circle.plan === 'PRO') proCount++;
        else if (circle.plan === 'MAX') maxCount++;
      }
    } catch (e) {
      console.error('[FamilyService] Failed to parse local circle for metrics:', e);
    }

    const totalCircles = freeCount + plusCount + proCount + maxCount;
    const conversionsRate = totalCircles > 0 ? ((plusCount + proCount + maxCount) / totalCircles) * 100 : 0;

    return {
      freeCount,
      plusCount,
      proCount,
      maxCount,
      totalRevenues: 0,
      activeSubscriptions: plusCount + proCount + maxCount,
      expiredSubscriptions: 0,
      conversionsRate,
      planDistribution: {
        FREE: freeCount,
        PLUS: plusCount,
        PRO: proCount,
        MAX: maxCount
      }
    };
  }
}
