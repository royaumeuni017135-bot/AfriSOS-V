import { FamilyCircle, FamilyMember, FamilyInvitation, FamilyPermissions, FamilyRole } from '../types';
import { db, isFirestore } from '../config/firebase';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { FAMILY_PLANS, isFamilySubscriptionExpired } from '../config/familyPlans';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

const FAMILY_STORAGE_KEY = 'afrisos_family_circle_v1';

const DEFAULT_PERMISSIONS: FamilyPermissions = {
  locationOnSos: true,
  locationOnActiveRoute: true,
  emergencyAlerts: true,
  routeAlerts: true
};

export class FamilyRepository {
  public static normalizeCircleExpiration(circle: FamilyCircle | null, nowMs: number = Date.now()): FamilyCircle | null {
    if (!circle) return null;
    if (isFamilySubscriptionExpired(circle, nowMs)) {
      return {
        ...circle,
        plan: 'FREE',
        maxMembers: 2,
        active: false,
        isTrial: false,
        expiryDate: null
      };
    }
    if (!circle.maxMembers) {
      const planInfo = FAMILY_PLANS[circle.plan || 'FREE'] || FAMILY_PLANS.FREE;
      return {
        ...circle,
        maxMembers: planInfo.maxMembers
      };
    }
    return circle;
  }

  public static getLocalCircle(): FamilyCircle | null {
    try {
      const raw = localStorage.getItem(FAMILY_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as FamilyCircle) : null;
      return this.normalizeCircleExpiration(parsed);
    } catch {
      return null;
    }
  }

  public static getLocalCircleForUser(userId: string): FamilyCircle | null {
    const local = this.getLocalCircle();
    return (local && local.memberIds?.includes(userId)) ? local : null;
  }

  public static saveLocalCircle(circle: FamilyCircle | null): void {
    try {
      if (!circle) {
        localStorage.removeItem(FAMILY_STORAGE_KEY);
      } else {
        localStorage.setItem(FAMILY_STORAGE_KEY, JSON.stringify(circle));
      }
    } catch (e) {
      console.error('[FamilyRepository] Failed to save local circle:', e);
    }
  }

  static async getCircle(circleId: string): Promise<FamilyCircle | null> {
    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const raw = { id: snap.id, ...(snap.data() as FamilyCircle) };
        const normalized = this.normalizeCircleExpiration(raw)!;
        this.saveLocalCircle(normalized);
        return normalized;
      }
      return null;
    }
    const local = this.getLocalCircle();
    return local?.id === circleId ? local : null;
  }

  static async getCircleByUser(userId: string): Promise<FamilyCircle | null> {
    if (isFirestore(db)) {
      const q = query(collection(db, 'familyCircles'), where('memberIds', 'array-contains', userId));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const docSnap = snapshot.docs[0];
        const raw = { id: docSnap.id, ...(docSnap.data() as FamilyCircle) };
        const normalized = this.normalizeCircleExpiration(raw)!;
        this.saveLocalCircle(normalized);
        return normalized;
      }
      this.saveLocalCircle(null);
      return null;
    }
    const local = this.getLocalCircle();
    if (local && local.memberIds?.includes(userId)) {
      return local;
    }
    return null;
  }

  static async createCircle(
    ownerId: string,
    name: string,
    description: string = '',
    ownerName: string = '',
    ownerEmail: string = '',
    ownerPhone: string = ''
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const nowIso = new Date().toISOString();
    const randomCode = `AFS-FAM-${Math.floor(100000 + Math.random() * 900000)}`;
    const circleId = `circle_${Date.now()}`;
    const ownerMember: FamilyMember = {
      id: `mem_${Date.now()}_owner`,
      userId: ownerId,
      circleId,
      name: ownerName || 'Responsable de Famille',
      email: ownerEmail,
      phone: ownerPhone,
      role: 'OWNER',
      status: 'ACTIVE',
      permissions: { locationOnSos: true, locationOnActiveRoute: true, emergencyAlerts: true, routeAlerts: true },
      joinedAt: nowIso
    };

    const newCircle: FamilyCircle = {
      id: circleId,
      code: randomCode,
      ownerId,
      name: name.trim() || 'Cercle de Famille',
      description: description.trim(),
      plan: 'FREE',
      maxMembers: 2,
      active: false,
      expiryDate: null,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
      members: [ownerMember],
      invitations: [],
      memberIds: [ownerId],
      activityLog: [
        {
          id: `act_init_${Date.now()}`,
          type: 'system',
          text: `Cercle familial "${name.trim() || 'Cercle de Famille'}" créé.`,
          createdAt: nowIso,
          actorId: ownerId,
          actorName: ownerMember.name
        }
      ]
    };

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await setDoc(docRef, newCircle);
    }
    this.saveLocalCircle(newCircle);
    return newCircle;
  }

  static async inviteMember(circleId: string, invitedEmail: string, invitedBy: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const rawCircle = await this.getCircle(circleId);
    const circle = this.normalizeCircleExpiration(rawCircle);
    if (!circle) throw new Error('Cercle introuvable');
    if (circle.status === 'BLOCKED') {
      throw new Error('Ce cercle familial est suspendu par la Direction.');
    }

    const maxLimit = circle.maxMembers || FAMILY_PLANS[circle.plan]?.maxMembers || 2;
    const currentActivePlusPendingCount =
      circle.members.length + (circle.invitations || []).filter(i => i.status === 'PENDING').length;

    if (currentActivePlusPendingCount >= maxLimit) {
      throw new Error(
        `Limite de membres atteinte pour votre abonnement ${FAMILY_PLANS[circle.plan].name} (${maxLimit} membres max). Veuillez passer à un niveau supérieur.`
      );
    }

    const cleanEmail = invitedEmail.toLowerCase().trim();
    if (circle.members.some(m => (m.email || '').toLowerCase().trim() === cleanEmail)) {
      throw new Error('Cette personne est déjà membre de votre cercle familial.');
    }
    if ((circle.invitations || []).some(i => i.status === 'PENDING' && (i.invitedEmail || '').toLowerCase().trim() === cleanEmail)) {
      throw new Error('Une invitation est déjà en attente pour cette adresse e-mail.');
    }

    const nowIso = new Date().toISOString();
    const invitation: FamilyInvitation = {
      id: `inv_${Date.now()}`,
      circleId,
      circleName: circle.name,
      invitedEmail: cleanEmail,
      invitedBy,
      status: 'PENDING',
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    };

    const logEntry = {
      id: `act_inv_${Date.now()}`,
      type: 'system' as const,
      text: `Invitation envoyée à ${cleanEmail}.`,
      createdAt: nowIso,
      actorId: invitedBy
    };

    circle.invitations = [...(circle.invitations || []), invitation];
    circle.activityLog = [logEntry, ...(circle.activityLog || [])].slice(0, 30);
    circle.updatedAt = nowIso;

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        invitations: circle.invitations,
        activityLog: circle.activityLog,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async acceptInvitation(
    circleId: string,
    invitationId: string,
    user: { uid: string; name: string; email: string; phone?: string }
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const rawCircle = await this.getCircle(circleId);
    const circle = this.normalizeCircleExpiration(rawCircle);
    if (!circle) throw new Error('Cercle introuvable');
    if (circle.status === 'BLOCKED') {
      throw new Error('Ce cercle familial est suspendu par la Direction.');
    }

    const maxLimit = circle.maxMembers || FAMILY_PLANS[circle.plan]?.maxMembers || 2;
    if (circle.members.length >= maxLimit) {
      throw new Error(
        `Ce cercle a atteint sa limite maximale de ${maxLimit} membres. Le propriétaire doit mettre à niveau son plan.`
      );
    }

    const invIndex = (circle.invitations || []).findIndex(i => i.id === invitationId);
    if (invIndex === -1) throw new Error('Invitation introuvable');

    circle.invitations[invIndex].status = 'ACCEPTED';

    const nowIso = new Date().toISOString();
    const newMember: FamilyMember = {
      id: `mem_${Date.now()}_${user.uid}`,
      userId: user.uid,
      circleId,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: 'MEMBER',
      status: 'ACTIVE',
      permissions: DEFAULT_PERMISSIONS,
      joinedAt: nowIso
    };

    circle.members = [...circle.members, newMember];
    circle.memberIds = [...(circle.memberIds || []), user.uid];
    circle.activityLog = [
      {
        id: `act_join_${Date.now()}`,
        type: 'system' as const,
        text: `${user.name} a rejoint le cercle familial.`,
        createdAt: nowIso,
        actorId: user.uid,
        actorName: user.name
      },
      ...(circle.activityLog || [])
    ].slice(0, 30);
    circle.updatedAt = nowIso;

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        members: circle.members,
        invitations: circle.invitations,
        memberIds: circle.memberIds,
        activityLog: circle.activityLog,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async refuseInvitation(circleId: string, invitationId: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    circle.invitations = (circle.invitations || []).map(i => (i.id === invitationId ? { ...i, status: 'REFUSED' } : i));
    circle.updatedAt = new Date().toISOString();

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        invitations: circle.invitations,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async removeMember(circleId: string, memberUserId: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');
    if (circle.status === 'BLOCKED') {
      throw new Error('Ce cercle familial est suspendu par la Direction.');
    }

    const removed = circle.members.find(m => m.userId === memberUserId);
    const nowIso = new Date().toISOString();
    circle.members = circle.members.filter(m => m.userId !== memberUserId);
    circle.memberIds = circle.memberIds.filter(id => id !== memberUserId);
    if (removed) {
      circle.activityLog = [
        {
          id: `act_rem_${Date.now()}`,
          type: 'system' as const,
          text: `${removed.name} a quitté ou a été retiré du cercle.`,
          createdAt: nowIso
        },
        ...(circle.activityLog || [])
      ].slice(0, 30);
    }
    circle.updatedAt = nowIso;

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        members: circle.members,
        memberIds: circle.memberIds,
        activityLog: circle.activityLog,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async updateMemberPermissions(
    circleId: string,
    memberUserId: string,
    permissions: FamilyPermissions
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');
    if (circle.status === 'BLOCKED') {
      throw new Error('Ce cercle familial est suspendu par la Direction.');
    }

    circle.members = circle.members.map(m => (m.userId === memberUserId ? { ...m, permissions } : m));
    circle.updatedAt = new Date().toISOString();

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        members: circle.members,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async updateMemberRole(circleId: string, memberUserId: string, role: FamilyRole): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');
    if (circle.status === 'BLOCKED') {
      throw new Error('Ce cercle familial est suspendu par la Direction.');
    }

    circle.members = circle.members.map(m => (m.userId === memberUserId ? { ...m, role } : m));
    circle.updatedAt = new Date().toISOString();

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      await updateDoc(docRef, {
        members: circle.members,
        updatedAt: circle.updatedAt
      });
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async updateCirclePlan(
    circleId: string,
    plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX',
    subscriptionDetails?: {
      active: boolean;
      startDate: string;
      expiryDate: string;
      billingPeriod: 'monthly' | 'yearly';
      transactionId: string;
    }
  ): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    const planInfo = FAMILY_PLANS[plan] || FAMILY_PLANS.FREE;
    if (circle.members.length > planInfo.maxMembers) {
      throw new Error(
        `Impossible de passer au plan ${planInfo.name} (${planInfo.maxMembers} membres max) tant que le cercle compte ${circle.members.length} membres.`
      );
    }

    circle.plan = plan;
    circle.maxMembers = planInfo.maxMembers;
    circle.updatedAt = new Date().toISOString();

    if (subscriptionDetails) {
      circle.active = subscriptionDetails.active;
      circle.startDate = subscriptionDetails.startDate;
      circle.expiryDate = subscriptionDetails.expiryDate;
      circle.billingPeriod = subscriptionDetails.billingPeriod;
      circle.transactionId = subscriptionDetails.transactionId;
    } else if (plan === 'FREE') {
      circle.active = false;
      circle.isTrial = false;
      circle.expiryDate = null;
      delete circle.startDate;
      delete circle.billingPeriod;
      delete circle.transactionId;
    }

    if (isFirestore(db)) {
      const docRef = doc(db, 'familyCircles', circleId);
      const updatePayload: any = {
        plan: circle.plan,
        maxMembers: circle.maxMembers,
        updatedAt: circle.updatedAt
      };
      if (circle.active !== undefined) updatePayload.active = circle.active;
      if (circle.startDate !== undefined) updatePayload.startDate = circle.startDate;
      if (circle.expiryDate !== undefined) updatePayload.expiryDate = circle.expiryDate;
      if (circle.billingPeriod !== undefined) updatePayload.billingPeriod = circle.billingPeriod;
      if (circle.transactionId !== undefined) updatePayload.transactionId = circle.transactionId;

      await updateDoc(docRef, updatePayload);
    }
    this.saveLocalCircle(circle);
    return circle;
  }

  static async leaveCircle(circleId: string, userId: string): Promise<void> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) return;

    if (circle.ownerId === userId) {
      if (circle.members.length > 1) {
        throw new Error(
          'En tant que propriétaire, retirez d’abord les autres membres avant de dissoudre le cercle familial.'
        );
      }
      if (isFirestore(db)) {
        await deleteDoc(doc(db, 'familyCircles', circleId));
      }
      this.saveLocalCircle(null);
      return;
    }

    await this.removeMember(circleId, userId);
    this.saveLocalCircle(null);
  }
}
