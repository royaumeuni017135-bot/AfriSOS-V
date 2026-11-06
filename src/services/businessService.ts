import { SubscriptionPlanId, UserPlan, Payment, Transaction } from '../types';
import { BUSINESS_PLANS } from '../config/businessPlans';
import { db, auth } from '../config/firebase';
import { doc, setDoc, collection, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { AuditLogRepository } from '../repositories/AuditLogRepository';

const USER_PLAN_STORAGE_KEY = 'afrisos_user_plan_v1';
const PAYMENTS_STORAGE_KEY = 'afrisos_payments_v1';
const PAYMENT_METHODS_STORAGE_KEY = 'afrisos_payment_methods_v1';

export type PaymentMethodStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'COMING_SOON';
export type PaymentMethodId = 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money' | 'pi_spi';

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  name: string;
  operatorCode: 'WAVE' | 'ORANGE_MONEY' | 'MTN_MOMO' | 'MOOV_MONEY' | 'PI_SPI';
  phoneNumber: string; // Numéro officiel ou alias PI-SPI (vide si non configuré)
  alias?: string; // Alias PI-SPI (miroir de phoneNumber pour pi_spi)
  status: PaymentMethodStatus;
  updatedAt: string;
  updatedBy: string;
}

export const CANONICAL_PAYMENT_METHODS: Record<PaymentMethodId, PaymentMethodConfig> = {
  wave: {
    id: 'wave',
    name: 'Wave',
    operatorCode: 'WAVE',
    phoneNumber: '', // Aucun numéro fictif -> affiche « Non configuré »
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM_BOOTSTRAP'
  },
  orange_money: {
    id: 'orange_money',
    name: 'Orange Money',
    operatorCode: 'ORANGE_MONEY',
    phoneNumber: '',
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM_BOOTSTRAP'
  },
  mtn_momo: {
    id: 'mtn_momo',
    name: 'MTN Mobile Money',
    operatorCode: 'MTN_MOMO',
    phoneNumber: '',
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM_BOOTSTRAP'
  },
  moov_money: {
    id: 'moov_money',
    name: 'Moov Money',
    operatorCode: 'MOOV_MONEY',
    phoneNumber: '',
    status: 'COMING_SOON',
    updatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM_BOOTSTRAP'
  },
  pi_spi: {
    id: 'pi_spi',
    name: 'PI-SPI (tous réseaux)',
    operatorCode: 'PI_SPI',
    phoneNumber: '',
    alias: '',
    status: 'INACTIVE',
    updatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM_BOOTSTRAP'
  }
};

function normalizePiSpiConfig(cfg: PaymentMethodConfig): PaymentMethodConfig {
  const cleanAlias = (cfg.alias ?? cfg.phoneNumber ?? '').trim();
  return {
    ...cfg,
    phoneNumber: cleanAlias,
    alias: cleanAlias,
    // PI-SPI est inactif par défaut tant que le fondateur n'a pas saisi l'alias et activé l'interrupteur
    status: cleanAlias && cfg.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'
  };
}

function loadInitialPaymentMethods(): Record<PaymentMethodId, PaymentMethodConfig> {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(PAYMENT_METHODS_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      const merged: Record<PaymentMethodId, PaymentMethodConfig> = {
        ...CANONICAL_PAYMENT_METHODS,
        ...parsed
      };
      merged.pi_spi = normalizePiSpiConfig({
        ...CANONICAL_PAYMENT_METHODS.pi_spi,
        ...(parsed?.pi_spi || {})
      });
      return merged;
    }
  } catch (e) {
    console.error('Failed to parse payment methods from localStorage', e);
  }
  return { ...CANONICAL_PAYMENT_METHODS };
}

let inMemoryPaymentMethods: Record<PaymentMethodId, PaymentMethodConfig> = loadInitialPaymentMethods();
type PaymentMethodsListener = (configs: Record<PaymentMethodId, PaymentMethodConfig>) => void;
const paymentListeners: Set<PaymentMethodsListener> = new Set();

function notifyPaymentListeners(): void {
  const snapshot = { ...inMemoryPaymentMethods };
  paymentListeners.forEach(cb => {
    try {
      cb(snapshot);
    } catch (err) {
      console.error('Error in payment method listener', err);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afrisos_payment_methods_updated', { detail: snapshot }));
  }
}

import { onAuthStateChanged } from 'firebase/auth';

let remoteUnsubscribe: Unsubscribe | null = null;
let authListenerUnsubscribe: (() => void) | null = null;

function ensureRemotePaymentMethodsSync(): void {
  if (authListenerUnsubscribe || typeof window === 'undefined' || !db || !auth) return;

  authListenerUnsubscribe = onAuthStateChanged(auth, (user) => {
    if (remoteUnsubscribe) {
      remoteUnsubscribe();
      remoteUnsubscribe = null;
    }

    if (user && !user.isAnonymous) {
      try {
        const colRef = collection(db, 'systemPaymentMethods');
        remoteUnsubscribe = onSnapshot(colRef, (snapshot) => {
          let changed = false;
          snapshot.forEach(docSnap => {
            const id = docSnap.id as PaymentMethodId;
            if (CANONICAL_PAYMENT_METHODS[id]) {
              const incoming = {
                ...inMemoryPaymentMethods[id],
                ...(docSnap.data() as Partial<PaymentMethodConfig>)
              };
              inMemoryPaymentMethods[id] = id === 'pi_spi' ? normalizePiSpiConfig(incoming) : incoming;
              changed = true;
            }
          });
          if (changed) {
            try {
              localStorage.setItem(PAYMENT_METHODS_STORAGE_KEY, JSON.stringify(inMemoryPaymentMethods));
            } catch {
              // ignore localstorage errors
            }
            notifyPaymentListeners();
          }
        }, () => {
          // Silencieusement ignorer les erreurs de permission
        });
      } catch {
        // Silencieux
      }
    }
  });
}

export function getPaymentMethodsConfig(): Record<PaymentMethodId, PaymentMethodConfig> {
  return { ...inMemoryPaymentMethods };
}

export function getPaymentMethodById(id: PaymentMethodId): PaymentMethodConfig {
  return inMemoryPaymentMethods[id] || CANONICAL_PAYMENT_METHODS[id];
}

export function resetPaymentMethodsForTests(): void {
  inMemoryPaymentMethods = { ...CANONICAL_PAYMENT_METHODS };
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(PAYMENT_METHODS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  notifyPaymentListeners();
}

export function subscribePaymentMethods(callback: PaymentMethodsListener): () => void {
  ensureRemotePaymentMethodsSync();
  paymentListeners.add(callback);
  callback({ ...inMemoryPaymentMethods });
  return () => {
    paymentListeners.delete(callback);
  };
}

export async function savePaymentMethodConfig(
  id: PaymentMethodId,
  updates: Partial<Pick<PaymentMethodConfig, 'phoneNumber' | 'alias' | 'status'>>,
  founderEmail: string = 'SUPREME_FOUNDER'
): Promise<boolean> {
  const current = inMemoryPaymentMethods[id] || CANONICAL_PAYMENT_METHODS[id];
  const rawUpdated: PaymentMethodConfig = {
    ...current,
    ...updates,
    id,
    updatedAt: new Date().toISOString(),
    updatedBy: founderEmail
  };
  const updated: PaymentMethodConfig = id === 'pi_spi' ? normalizePiSpiConfig(rawUpdated) : rawUpdated;

  inMemoryPaymentMethods = {
    ...inMemoryPaymentMethods,
    [id]: updated
  };

  try {
    localStorage.setItem(PAYMENT_METHODS_STORAGE_KEY, JSON.stringify(inMemoryPaymentMethods));
  } catch (e) {
    console.error('Failed to save payment methods to localStorage', e);
  }

  notifyPaymentListeners();

  const isVitestUnauthenticated =
    typeof process !== 'undefined' && Boolean(process.env?.VITEST) && !auth?.currentUser;

  if (!isVitestUnauthenticated) {
    // Audit trail log for sovereign deployment tracking
    try {
      await AuditLogRepository.logDeploymentAction({
        targetType: 'MODULE',
        targetId: `payment_${id}`,
        targetName: updated.name,
        action: `Mise à jour moyen de paiement (${updated.name}): statut=${updated.status}, numéro=${updated.phoneNumber || 'Non configuré'}`,
        previousValue: { status: current.status, phoneNumber: current.phoneNumber },
        newValue: { status: updated.status, phoneNumber: updated.phoneNumber },
        founderEmail
      });
    } catch (auditErr) {
      console.warn('[BusinessService] Audit logging error:', auditErr);
    }

    // Firestore sync if available
    if (db) {
      try {
        const docRef = doc(db, 'systemPaymentMethods', id);
        await setDoc(docRef, updated, { merge: true });
      } catch (err) {
        console.warn('[BusinessService] Firestore save error:', err);
      }
    }
  }

  return true;
}

import { getCachedUserPlan } from '../hooks/useUserPlan';

/**
 * @deprecated Remplacé par Firestore et le hook useUserPlan() / getCachedUserPlan().
 * Renvoie le plan en cache mémoire mis à jour en temps réel par Firestore.
 */
export function getStoredUserPlan(): UserPlan {
  return getCachedUserPlan();
}

/**
 * @deprecated Neutralisé. La source de vérité est la collection Firestore /subscriptions.
 */
export function saveUserPlan(_plan: UserPlan): void {
  // Neutralisé : pas d'écriture dans localStorage pour le plan d'abonnement.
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

