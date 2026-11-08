import { FamilyCircle, FamilyMember, FamilyInvitation, FamilyPermissions, FamilyRole } from '../types';
import { db, isFirestore } from '../config/firebase';
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { FAMILY_PLANS } from '../config/familyPlans';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

const FAMILY_STORAGE_KEY = 'afrisos_family_circle_v1';

const DEFAULT_PERMISSIONS: FamilyPermissions = {
  locationOnSos: true,
  locationOnActiveRoute: true,
  emergencyAlerts: true,
  routeAlerts: true
};

export class FamilyRepository {
  public static getLocalCircle(): FamilyCircle | null {
    try {
      const raw = localStorage.getItem(FAMILY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  public static getLocalCircleForUser(userId: string): FamilyCircle | null {
    const local = this.getLocalCircle();
    return (local && local.memberIds?.includes(userId)) ? local : null;
  }

  private static saveLocalCircle(circle: FamilyCircle | null): void {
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
    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data() as FamilyCircle;
          this.saveLocalCircle(data);
          return data;
        }
      }
      const local = this.getLocalCircle();
      return local?.id === circleId ? local : null;
    } catch (e) {
      console.warn('[FamilyRepository] Error fetching circle, using local cache:', e);
      return this.getLocalCircle();
    }
  }

  static async getCircleByUser(userId: string): Promise<FamilyCircle | null> {
    try {
      if (isFirestore(db)) {
        const q = query(collection(db, 'familyCircles'), where('memberIds', 'array-contains', userId));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const data = snapshot.docs[0].data() as FamilyCircle;
          this.saveLocalCircle(data);
          return data;
        }
      }
      const local = this.getLocalCircle();
      if (local && local.memberIds?.includes(userId)) {
        return local;
      }
      return null;
    } catch (e) {
      console.warn('[FamilyRepository] Error fetching circle by user, using local cache:', e);
      const local = this.getLocalCircle();
      return local?.memberIds?.includes(userId) ? local : null;
    }
  }

  static async createCircle(ownerId: string, name: string, description: string = '', ownerName: string = '', ownerEmail: string = '', ownerPhone: string = ''): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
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
      joinedAt: new Date().toISOString()
    };

    const newCircle: FamilyCircle = {
      id: circleId,
      code: randomCode,
      ownerId,
      name: name.trim() || "Cercle de Famille",
      description: description.trim(),
      plan: 'FREE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      members: [ownerMember],
      invitations: [],
      memberIds: [ownerId]
    };

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await setDoc(docRef, newCircle);
      }
      this.saveLocalCircle(newCircle);
      return newCircle;
    } catch (e) {
      console.error('[FamilyRepository] Error creating circle in Firestore, saved locally:', e);
      this.saveLocalCircle(newCircle);
      return newCircle;
    }
  }

  static async inviteMember(circleId: string, invitedEmail: string, invitedBy: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    const maxLimit = FAMILY_PLANS[circle.plan].maxMembers;
    const currentActivePlusPendingCount = circle.members.length + circle.invitations.filter(i => i.status === 'PENDING').length;
    
    if (currentActivePlusPendingCount >= maxLimit) {
      throw new Error(`Limite de membres atteinte pour votre abonnement ${FAMILY_PLANS[circle.plan].name} (${maxLimit} membres max). Veuillez passer à un niveau supérieur.`);
    }

    const invitation: FamilyInvitation = {
      id: `inv_${Date.now()}`,
      circleId,
      circleName: circle.name,
      invitedEmail: invitedEmail.toLowerCase().trim(),
      invitedBy,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    };

    circle.invitations = [...(circle.invitations || []), invitation];
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          invitations: circle.invitations,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error sending invitation:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async acceptInvitation(circleId: string, invitationId: string, user: { uid: string; name: string; email: string; phone?: string }): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    const maxLimit = FAMILY_PLANS[circle.plan].maxMembers;
    if (circle.members.length >= maxLimit) {
      throw new Error(`Ce cercle a atteint sa limite maximale de ${maxLimit} membres. Le propriétaire doit mettre à niveau son plan.`);
    }

    const invIndex = circle.invitations.findIndex(i => i.id === invitationId);
    if (invIndex === -1) throw new Error('Invitation introuvable');

    circle.invitations[invIndex].status = 'ACCEPTED';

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
      joinedAt: new Date().toISOString()
    };

    circle.members = [...circle.members, newMember];
    circle.memberIds = [...(circle.memberIds || []), user.uid];
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          members: circle.members,
          invitations: circle.invitations,
          memberIds: circle.memberIds,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error accepting invitation:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async refuseInvitation(circleId: string, invitationId: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    circle.invitations = circle.invitations.map(i => i.id === invitationId ? { ...i, status: 'REFUSED' } : i);
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          invitations: circle.invitations,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error refusing invitation:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async removeMember(circleId: string, memberUserId: string): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    circle.members = circle.members.filter(m => m.userId !== memberUserId);
    circle.memberIds = circle.memberIds.filter(id => id !== memberUserId);
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          members: circle.members,
          memberIds: circle.memberIds,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error removing member:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async updateMemberPermissions(circleId: string, memberUserId: string, permissions: FamilyPermissions): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    circle.members = circle.members.map(m => m.userId === memberUserId ? { ...m, permissions } : m);
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          members: circle.members,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error updating permissions:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async updateMemberRole(circleId: string, memberUserId: string, role: FamilyRole): Promise<FamilyCircle> {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const circle = await this.getCircle(circleId);
    if (!circle) throw new Error('Cercle introuvable');

    circle.members = circle.members.map(m => m.userId === memberUserId ? { ...m, role } : m);
    circle.updatedAt = new Date().toISOString();

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        await updateDoc(docRef, {
          members: circle.members,
          updatedAt: circle.updatedAt
        });
      }
      this.saveLocalCircle(circle);
      return circle;
    } catch (e) {
      console.error('[FamilyRepository] Error updating role:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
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

    circle.plan = plan;
    circle.updatedAt = new Date().toISOString();

    if (subscriptionDetails) {
      circle.active = subscriptionDetails.active;
      circle.startDate = subscriptionDetails.startDate;
      circle.expiryDate = subscriptionDetails.expiryDate;
      circle.billingPeriod = subscriptionDetails.billingPeriod;
      circle.transactionId = subscriptionDetails.transactionId;
    } else {
      // Clear active subscription details if downgrade to free
      if (plan === 'FREE') {
        circle.active = false;
        delete circle.startDate;
        delete circle.expiryDate;
        delete circle.billingPeriod;
        delete circle.transactionId;
      }
    }

    try {
      if (isFirestore(db)) {
        const docRef = doc(db, 'familyCircles', circleId);
        const updatePayload: any = {
          plan: circle.plan,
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
    } catch (e) {
      console.error('[FamilyRepository] Error updating plan:', e);
      this.saveLocalCircle(circle);
      return circle;
    }
  }

  static async leaveCircle(circleId: string, userId: string): Promise<void> {
    const circle = await this.getCircle(circleId);
    if (!circle) return;

    if (circle.ownerId === userId) {
      try {
        this.saveLocalCircle(null);
      } catch (e) {
        console.error('[FamilyRepository] Error leaving circle:', e);
      }
      return;
    }

    await this.removeMember(circleId, userId);
  }
}
