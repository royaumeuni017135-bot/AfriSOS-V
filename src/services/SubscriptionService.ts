/**
 * Service Souverain de Gestion des Abonnements Manuels Bêta AfriSOS
 *
 * STRUCTURE DES COLLECTIONS FIRESTORE :
 *
 * 1) /subscriptionRequests/{requestId}
 *    {
 *      userId: string,
 *      userEmail: string,
 *      planId: 'PREMIUM_CHAUFFEUR' | 'PRO' | 'ENTERPRISE',
 *      billingPeriod: 'monthly' | 'yearly',
 *      amountXof: number,
 *      paymentMethod: 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money',
 *      payerPhone: string,
 *      transactionRef: string,
 *      status: 'PENDING' | 'APPROVED' | 'REJECTED',
 *      createdAt: string (ISO),
 *      reviewedAt?: string (ISO),
 *      reviewedBy?: string (email fondateur),
 *      rejectionReason?: string
 *    }
 *
 * 2) /subscriptions/{userId}
 *    {
 *      userId: string,
 *      planId: 'PREMIUM_CHAUFFEUR' | 'PRO' | 'ENTERPRISE',
 *      billingPeriod: 'monthly' | 'yearly',
 *      status: 'active' | 'expired' | 'cancelled',
 *      startedAt: string (ISO),
 *      expiresAt: string (ISO),
 *      activatedBy: string (email fondateur),
 *      sourceRequestId: string,
 *      updatedAt: string (ISO)
 *    }
 */

import { db, auth } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  writeBatch,
  Unsubscribe
} from 'firebase/firestore';
import {
  SubscriptionPlanId,
  BillingPeriod,
  SubscriptionPaymentMethod,
  SubscriptionRequest,
  UserSubscription,
  SystemPaymentMethod
} from '../types';
import { AuditLogRepository } from '../repositories/AuditLogRepository';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export interface CreateSubscriptionRequestParams {
  userId: string;
  userEmail?: string;
  planId: SubscriptionPlanId;
  billingPeriod: BillingPeriod;
  amountXof?: number;
  paymentMethod: SubscriptionPaymentMethod;
  payerPhone: string;
  payerName?: string;
  transactionRef: string;
  transferTimestamp: string;
  proofMediaUrl: string;
}

export class SubscriptionService {
  /**
   * Crée une nouvelle demande d'abonnement PENDING via l'API serveur sécurisée /api/subscriptions/request.
   * Le montant est calculé exclusivement côté serveur.
   */
  static async createSubscriptionRequest(
    params: CreateSubscriptionRequestParams
  ): Promise<{ success: boolean; requestId?: string; error?: string; message?: string }> {
    if (!assertEmailVerifiedForAction()) {
      return {
        success: false,
        error: UNVERIFIED_EMAIL_ACTION_MESSAGE
      };
    }
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        return {
          success: false,
          error: "Session expirée. Veuillez vous reconnecter."
        };
      }

      const res = await fetch('/api/subscriptions/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          planId: params.planId,
          billingPeriod: params.billingPeriod,
          paymentMethod: params.paymentMethod,
          payerPhone: params.payerPhone,
          payerName: params.payerName || '',
          transactionRef: params.transactionRef,
          transferTimestamp: params.transferTimestamp,
          proofMediaUrl: params.proofMediaUrl
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || data.message || "Échec de l'enregistrement de la demande d'abonnement."
        };
      }

      return {
        success: true,
        requestId: data.requestId,
        message: data.message || "Demande reçue, en attente de validation"
      };
    } catch (err: any) {
      console.error('[SubscriptionService] Erreur création demande:', err);
      return {
        success: false,
        error: err?.message || "Erreur réseau lors de l'envoi de la demande d'abonnement."
      };
    }
  }
  /**
   * Récupère toutes les demandes d'un utilisateur
   */
  static async getMyRequests(userId: string): Promise<SubscriptionRequest[]> {
    if (!db || !userId) return [];
    try {
      const colRef = collection(db, 'subscriptionRequests');
      const q = query(colRef, where('userId', '==', userId));
      const snap = await getDocs(q);
      const list: SubscriptionRequest[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<SubscriptionRequest, 'id'>) });
      });
      return list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (err) {
      console.warn('[SubscriptionService] Erreur getMyRequests:', err);
      return [];
    }
  }

  /**
   * Abonnement temps réel aux demandes d'un utilisateur
   */
  static subscribeMyRequests(
    userId: string,
    callback: (requests: SubscriptionRequest[]) => void
  ): Unsubscribe {
    if (!db || !userId) {
      callback([]);
      return () => {};
    }

    try {
      const colRef = collection(db, 'subscriptionRequests');
      const q = query(colRef, where('userId', '==', userId));

      return onSnapshot(
        q,
        (snapshot) => {
          const list: SubscriptionRequest[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as Omit<SubscriptionRequest, 'id'>) });
          });
          list.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          callback(list);
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener subscribeMyRequests:', err);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Impossible de souscrire aux demandes:', e);
      callback([]);
      return () => {};
    }
  }

  /**
   * Abonnement temps réel au document /subscriptions/{userId}
   */
  static subscribeMySubscription(
    userId: string,
    callback: (subscription: UserSubscription | null) => void
  ): Unsubscribe {
    if (!db || !userId) {
      callback(null);
      return () => {};
    }

    try {
      const subRef = doc(db, 'subscriptions', userId);
      return onSnapshot(
        subRef,
        (snapshot) => {
          if (snapshot.exists()) {
            callback(snapshot.data() as UserSubscription);
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener subscribeMySubscription:', err);
          callback(null);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Erreur attachement listener abonnement:', e);
      callback(null);
      return () => {};
    }
  }

  /**
   * Abonnement temps réel à TOUTES les demandes d'abonnement (Réservé au Fondateur)
   */
  static subscribeAllRequests(
    callback: (requests: SubscriptionRequest[]) => void
  ): Unsubscribe {
    if (!db) {
      callback([]);
      return () => {};
    }

    try {
      const colRef = collection(db, 'subscriptionRequests');
      return onSnapshot(
        colRef,
        (snapshot) => {
          const list: SubscriptionRequest[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as Omit<SubscriptionRequest, 'id'>) });
          });
          list.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          callback(list);
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener subscribeAllRequests:', err);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Erreur attachement listener subscribeAllRequests:', e);
      callback([]);
      return () => {};
    }
  }

  /**
   * Abonnement temps réel à TOUS les abonnements utilisateurs (Réservé au Fondateur)
   */
  static subscribeActiveSubscriptions(
    callback: (subscriptions: UserSubscription[]) => void
  ): Unsubscribe {
    if (!db) {
      callback([]);
      return () => {};
    }

    try {
      const colRef = collection(db, 'subscriptions');
      return onSnapshot(
        colRef,
        (snapshot) => {
          const list: UserSubscription[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as UserSubscription);
          });
          list.sort(
            (a, b) => new Date(b.updatedAt || b.startedAt).getTime() - new Date(a.updatedAt || a.startedAt).getTime()
          );
          callback(list);
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener subscribeActiveSubscriptions:', err);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Erreur attachement listener subscribeActiveSubscriptions:', e);
      callback([]);
      return () => {};
    }
  }

  /**
   * Abonnement temps réel au Pass Sentinelle de l'utilisateur
   */
  static subscribeSentinelPass(
    userId: string,
    callback: (pass: any | null) => void
  ): Unsubscribe {
    if (!db || !userId) {
      callback(null);
      return () => {};
    }

    try {
      const passRef = doc(db, 'users', userId, 'sentinelPass', 'current');
      return onSnapshot(
        passRef,
        (snapshot) => {
          if (snapshot.exists()) {
            callback(snapshot.data());
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener sentinelPass:', err);
          callback(null);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Erreur attachement listener sentinelPass:', e);
      callback(null);
      return () => {};
    }
  }

  /**
   * Récupère de manière ponctuelle le Pass Sentinelle d'un utilisateur
   */
  static async getSentinelPass(userId: string): Promise<any | null> {
    if (!db || !userId) return null;
    try {
      const passRef = doc(db, 'users', userId, 'sentinelPass', 'current');
      const snap = await getDoc(passRef);
      return snap.exists() ? snap.data() : null;
    } catch (e) {
      console.warn('[SubscriptionService] Erreur getSentinelPass:', e);
      return null;
    }
  }

  /**
   * Désactivation / Annulation d'un abonnement actif (Réservé au Fondateur)
   */
  static async cancelSubscription(
    userId: string,
    founderEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!db) {
      return { success: false, error: 'Base de données non disponible.' };
    }

    try {
      const subRef = doc(db, 'subscriptions', userId);
      const subSnap = await getDoc(subRef);

      if (!subSnap.exists()) {
        return { success: false, error: 'Abonnement introuvable.' };
      }

      const current = subSnap.data() as UserSubscription;
      const nowIso = new Date().toISOString();

      await updateDoc(subRef, {
        status: 'cancelled',
        updatedAt: nowIso
      });

      // Journal d'audit
      try {
        await AuditLogRepository.logDeploymentAction({
          targetType: 'MODULE',
          targetId: `sub_cancel_${userId}`,
          targetName: `Abonnement ${current.planId}`,
          action: `Annulation souveraine de l'abonnement ${current.planId} pour l'utilisateur ${userId}`,
          previousValue: { status: current.status },
          newValue: { status: 'cancelled' },
          founderEmail
        });
      } catch (auditErr) {
        console.warn('[SubscriptionService] Erreur journal audit:', auditErr);
      }

      return { success: true };
    } catch (err: any) {
      console.error('[SubscriptionService] Erreur cancelSubscription:', err);
      return {
        success: false,
        error: err?.message || "Échec de l'annulation de l'abonnement."
      };
    }
  }
  static async listPendingRequests(): Promise<SubscriptionRequest[]> {
    if (!db) return [];
    try {
      const colRef = collection(db, 'subscriptionRequests');
      const q = query(colRef, where('status', '==', 'PENDING'));
      const snap = await getDocs(q);
      const list: SubscriptionRequest[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<SubscriptionRequest, 'id'>) });
      });
      return list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (err) {
      console.warn('[SubscriptionService] Erreur listPendingRequests:', err);
      return [];
    }
  }

  /**
   * Approbation souveraine d'une demande d'abonnement (Fondateur)
   * Dans un batch atomique :
   * 1. Passe la demande à APPROVED avec timestamp et email du fondateur.
   * 2. Écrit ou prolonge l'abonnement dans /subscriptions/{userId}.
   * 3. Consigne l'action dans AuditLogRepository.
   */
  static async approveRequest(
    requestId: string,
    founderEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!db) {
      return { success: false, error: 'Base de données non disponible.' };
    }

    try {
      // 1. Lecture de la demande
      const reqRef = doc(db, 'subscriptionRequests', requestId);
      const reqSnap = await getDoc(reqRef);

      if (!reqSnap.exists()) {
        return { success: false, error: 'Demande d\'abonnement introuvable.' };
      }

      const req = { id: reqSnap.id, ...(reqSnap.data() as Omit<SubscriptionRequest, 'id'>) };

      if (req.status !== 'PENDING') {
        return { success: false, error: 'Cette demande a déjà été traitée.' };
      }

      // 2. Lecture de l'abonnement existant pour calculer la date d'expiration
      const subRef = doc(db, 'subscriptions', req.userId);
      const subSnap = await getDoc(subRef);

      const now = new Date();
      const durationDays = req.billingPeriod === 'yearly' ? 365 : 30;
      const durationMs = durationDays * 24 * 60 * 60 * 1000;

      let startedAt = now.toISOString();
      let newExpiresAt = new Date(now.getTime() + durationMs).toISOString();

      if (subSnap.exists()) {
        const existingSub = subSnap.data() as UserSubscription;
        const currentExpTime = new Date(existingSub.expiresAt).getTime();

        // Si l'utilisateur a un abonnement actif non expiré du même plan, on prolonge à partir de l'ancienne expiration
        if (
          existingSub.status === 'active' &&
          existingSub.planId === req.planId &&
          currentExpTime > now.getTime()
        ) {
          startedAt = existingSub.startedAt;
          newExpiresAt = new Date(currentExpTime + durationMs).toISOString();
        }
      }

      // 3. Batch d'écriture atomique
      const batch = writeBatch(db);

      // Mettre à jour la demande
      batch.update(reqRef, {
        status: 'APPROVED',
        reviewedAt: now.toISOString(),
        reviewedBy: founderEmail
      });

      // Écrire / Mettre à jour l'abonnement
      const updatedSub: UserSubscription = {
        userId: req.userId,
        planId: req.planId,
        billingPeriod: req.billingPeriod,
        status: 'active',
        startedAt,
        expiresAt: newExpiresAt,
        activatedBy: founderEmail,
        sourceRequestId: requestId,
        updatedAt: now.toISOString()
      };

      batch.set(subRef, updatedSub, { merge: true });

      await batch.commit();

      // 4. Journal d'audit souverain
      try {
        await AuditLogRepository.logDeploymentAction({
          targetType: 'MODULE',
          targetId: `sub_req_${requestId}`,
          targetName: `Abonnement ${req.planId}`,
          action: `Approbation abonnement ${req.planId} (${req.billingPeriod}) pour ${req.userEmail} (Expiration: ${newExpiresAt})`,
          previousValue: { status: req.status },
          newValue: { status: 'APPROVED', expiresAt: newExpiresAt },
          founderEmail
        });
      } catch (auditErr) {
        console.warn('[SubscriptionService] Erreur journal audit:', auditErr);
      }

      return { success: true };
    } catch (err: any) {
      console.error('[SubscriptionService] Erreur approveRequest:', err);
      return {
        success: false,
        error: err?.message || "Échec de l'approbation de la demande d'abonnement."
      };
    }
  }

  /**
   * Rejet d'une demande d'abonnement (Fondateur)
   */
  static async rejectRequest(
    requestId: string,
    reason: string,
    founderEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!db) {
      return { success: false, error: 'Base de données non disponible.' };
    }

    try {
      const reqRef = doc(db, 'subscriptionRequests', requestId);
      const reqSnap = await getDoc(reqRef);

      if (!reqSnap.exists()) {
        return { success: false, error: 'Demande introuvable.' };
      }

      const req = { id: reqSnap.id, ...(reqSnap.data() as Omit<SubscriptionRequest, 'id'>) };

      if (req.status !== 'PENDING') {
        return { success: false, error: 'Cette demande a déjà été traitée.' };
      }

      const nowIso = new Date().toISOString();
      const rejectionReason = reason.trim() || 'Référence de transaction ou paiement non confirmé.';

      await updateDoc(reqRef, {
        status: 'REJECTED',
        reviewedAt: nowIso,
        reviewedBy: founderEmail,
        rejectionReason
      });

      // Journal d'audit
      try {
        await AuditLogRepository.logDeploymentAction({
          targetType: 'MODULE',
          targetId: `sub_req_${requestId}`,
          targetName: `Abonnement ${req.planId}`,
          action: `Rejet demande abonnement ${req.planId} pour ${req.userEmail}. Motif : ${rejectionReason}`,
          previousValue: { status: req.status },
          newValue: { status: 'REJECTED', rejectionReason },
          founderEmail
        });
      } catch (auditErr) {
        console.warn('[SubscriptionService] Erreur journal audit:', auditErr);
      }

      return { success: true };
    } catch (err: any) {
      console.error('[SubscriptionService] Erreur rejectRequest:', err);
      return {
        success: false,
        error: err?.message || "Échec du rejet de la demande d'abonnement."
      };
    }
  }

  /**
   * Écoute en temps réel les modes de paiement système configurés
   */
  static subscribePaymentMethods(
    callback: (methods: SystemPaymentMethod[]) => void
  ): Unsubscribe {
    if (!db) {
      callback([]);
      return () => {};
    }

    try {
      const colRef = collection(db, 'systemPaymentMethods');
      return onSnapshot(
        colRef,
        (snapshot) => {
          const list: SystemPaymentMethod[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id as SubscriptionPaymentMethod, ...(d.data() as Omit<SystemPaymentMethod, 'id'>) });
          });
          callback(list);
        },
        (err) => {
          console.warn('[SubscriptionService] Erreur listener subscribePaymentMethods:', err);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('[SubscriptionService] Erreur attachement listener paymentMethods:', e);
      callback([]);
      return () => {};
    }
  }

  /**
   * Mettre à jour un numéro de paiement système (Réservé au Fondateur)
   */
  static async updatePaymentMethod(
    methodId: SubscriptionPaymentMethod,
    data: Partial<SystemPaymentMethod>,
    founderEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!db) {
      return { success: false, error: 'Base de données non disponible.' };
    }

    try {
      const docRef = doc(db, 'systemPaymentMethods', methodId);
      const nowIso = new Date().toISOString();

      await setDoc(
        docRef,
        {
          ...data,
          id: methodId,
          updatedAt: nowIso,
          updatedBy: founderEmail
        },
        { merge: true }
      );

      return { success: true };
    } catch (err: any) {
      console.error('[SubscriptionService] Erreur updatePaymentMethod:', err);
      return {
        success: false,
        error: err?.message || 'Échec de la mise à jour du moyen de paiement.'
      };
    }
  }
}
