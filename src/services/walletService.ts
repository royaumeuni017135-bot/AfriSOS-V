import { 
  Wallet, 
  WalletTransaction, 
  DepositRequest, 
  WithdrawalRequest, 
  PaymentMethodType, 
  ServiceCatalogItem, 
  PurchasedService, 
  AfriSOSCreditAccount,
  CreditLedgerEntry,
  CreditTopupRequest
} from '../types';
import { SERVICES_CATALOG } from '../config/servicesCatalog';
import { getStoredUserPlan } from './businessService';
import { db, auth } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc,
  query, 
  where, 
  orderBy,
  onSnapshot
} from 'firebase/firestore';

export const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

// ----------------------------------------------------
// FONCTIONS DE LECTURE (SOURCE DE VÉRITÉ : FIRESTORE)
// ----------------------------------------------------

/**
 * Récupère le compte de crédit d'un citoyen depuis Firestore.
 */
export async function getCreditAccountFromFirestore(userId: string): Promise<AfriSOSCreditAccount> {
  if (!userId) return { userId: '', availableCredits: 0, heldCredits: 0, currency: 'XOF', updatedAt: new Date().toISOString() };
  
  try {
    const accountRef = doc(db, 'creditAccounts', userId);
    const snap = await getDoc(accountRef);

    if (snap.exists()) {
      return snap.data() as AfriSOSCreditAccount;
    }
  } catch (error) {
    console.error('[AfriSOS Credit] Erreur lors de la lecture du compte:', error);
  }

  return {
    userId,
    availableCredits: 0,
    heldCredits: 0,
    currency: 'XOF',
    updatedAt: new Date().toISOString()
  };
}

/**
 * Écoute en temps réel les changements du solde utilisateur.
 */
export function subscribeToCreditAccount(userId: string, callback: (account: AfriSOSCreditAccount) => void) {
  if (!userId) return () => {};
  
  const accountRef = doc(db, 'creditAccounts', userId);
  return onSnapshot(accountRef, (doc) => {
    if (doc.exists()) {
      callback(doc.data() as AfriSOSCreditAccount);
    } else {
      callback({
        userId,
        availableCredits: 0,
        heldCredits: 0,
        currency: 'XOF',
        updatedAt: new Date().toISOString()
      });
    }
  }, (error) => {
    console.error('[AfriSOS Credit] Subscription error:', error);
  });
}

/**
 * Récupère l'historique officiel des mouvements depuis le Grand Livre Firestore.
 */
export async function getCreditHistoryFromFirestore(userId: string): Promise<CreditLedgerEntry[]> {
  if (!userId) return [];

  try {
    const ledgerRef = collection(db, 'creditLedger');
    const q = query(
      ledgerRef,
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );

    const snap = await getDocs(q);
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => {
      entries.push(d.data() as CreditLedgerEntry);
    });

    return entries;
  } catch (error) {
    console.error('[AfriSOS Credit] Erreur lecture Grand Livre Firestore:', error);
    return [];
  }
}

/**
 * Écoute en temps réel l'historique du Grand Livre.
 */
export function subscribeToCreditHistory(userId: string, callback: (entries: CreditLedgerEntry[]) => void) {
  if (!userId) return () => {};

  const ledgerRef = collection(db, 'creditLedger');
  const q = query(
    ledgerRef,
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snap) => {
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => {
      entries.push(d.data() as CreditLedgerEntry);
    });
    callback(entries);
  }, (error) => {
    console.error('[AfriSOS Credit] History subscription error:', error);
  });
}

/**
 * Récupère les services achetés par l'utilisateur.
 */
export async function getPurchasedServicesFromFirestore(userId: string): Promise<PurchasedService[]> {
  if (!userId) return [];

  try {
    const servicesRef = collection(db, 'users', userId, 'purchasedServices');
    const snap = await getDocs(servicesRef);
    const services: PurchasedService[] = [];
    snap.forEach(d => {
      services.push(d.data() as PurchasedService);
    });
    return services;
  } catch (error) {
    console.error('[AfriSOS Services] Erreur lecture services achetés:', error);
    return [];
  }
}

/**
 * Écoute les services achetés en temps réel.
 */
export function subscribeToPurchasedServices(userId: string, callback: (services: PurchasedService[]) => void) {
  if (!userId) return () => {};
  
  const servicesRef = collection(db, 'users', userId, 'purchasedServices');
  return onSnapshot(servicesRef, (snap) => {
    const services: PurchasedService[] = [];
    snap.forEach(d => {
      services.push(d.data() as PurchasedService);
    });
    callback(services);
  }, (error) => {
    console.error('[AfriSOS Services] Subscription error:', error);
  });
}

/**
 * Vérifie si un service est actif pour l'utilisateur.
 */
export function isServiceActive(userId: string, itemId: string, purchasedServices: PurchasedService[]): boolean {
  // 1. Les plans premium incluent certains services
  const currentPlan = getStoredUserPlan();
  if (currentPlan && currentPlan.planId !== 'FREE') {
    if (['SERVICE_ADVANCED_ANALYSIS', 'SERVICE_ALERT_SMS', 'SERVICE_EMERGENCY_ASSIST'].includes(itemId)) {
      return true;
    }
  }

  // 2. Vérifier les achats
  const itemPurchase = purchasedServices.find(s => s.itemId === itemId && s.status === 'active');
  if (!itemPurchase) return false;

  if (itemPurchase.expiresAt) {
    return new Date(itemPurchase.expiresAt).getTime() > Date.now();
  }

  return true;
}

// ----------------------------------------------------
// FONCTIONS DE DÉPENSE (VIA ENDPOINT SERVEUR)
// ----------------------------------------------------

/**
 * Achat d'un service de la boutique via le Wallet AfriSOS.
 */
export async function purchaseServiceWithWallet(
  userId: string,
  itemId: string,
  idempotencyKey: string
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  if (!userId) return { success: false, error: 'Utilisateur non authentifié' };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/wallet/spend', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'SHOP_SERVICE',
        itemId,
        idempotencyKey
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || "Échec de l'achat sécurisé." };
    }

    return { success: true, newBalance: data.newBalance };
  } catch (error: any) {
    console.error('[WalletService] Purchase error:', error);
    return { success: false, error: `Erreur réseau : ${error.message}` };
  }
}

/**
 * Achat du Pass Sentinelle.
 */
export async function purchaseSentinelPassWithWallet(
  userId: string,
  idempotencyKey: string
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  if (!userId) return { success: false, error: 'Utilisateur non authentifié' };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/wallet/spend', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'SENTINEL_PASS',
        idempotencyKey
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || "Échec de l'achat du Pass." };
    }

    return { success: true, newBalance: data.newBalance };
  } catch (error: any) {
    console.error('[WalletService] Pass purchase error:', error);
    return { success: false, error: `Erreur réseau : ${error.message}` };
  }
}

/**
 * Achat d'un abonnement Business (Chauffeur, Pro, Enterprise) via le Wallet.
 */
export async function purchasePlanWithWallet(
  userId: string,
  planId: string,
  period: 'monthly' | 'yearly',
  idempotencyKey: string
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  if (!userId) return { success: false, error: 'Utilisateur non authentifié' };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/wallet/spend', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'PLAN_SUBSCRIPTION',
        itemId: planId,
        period,
        idempotencyKey
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || "Échec de l'abonnement sécurisé." };
    }

    return { success: true, newBalance: data.newBalance };
  } catch (error: any) {
    console.error('[WalletService] Plan purchase error:', error);
    return { success: false, error: `Erreur réseau : ${error.message}` };
  }
}

// ----------------------------------------------------
// RECHARGE ET TOPUP (FIRESTORE)
// ----------------------------------------------------

/**
 * Crée une demande officielle de recharge dans Firestore.
 */
export async function createTopupRequestInFirestore(
  userId: string,
  amount: number,
  method: PaymentMethodType,
  phoneNumber: string,
  operatorReference: string,
  userName?: string
): Promise<{ success: boolean; error?: string; topupId?: string }> {
  if (amount <= 0) return { success: false, error: 'Montant invalide.' };
  if (!operatorReference.trim()) return { success: false, error: 'Référence requise.' };

  const topupId = `top_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();

  const newTopup: CreditTopupRequest = {
    id: topupId,
    userId,
    userName: userName || 'Citoyen AfriSOS',
    userPhone: phoneNumber,
    amount,
    currency: 'XOF',
    method,
    operatorReference: operatorReference.trim().toUpperCase(),
    status: 'PENDING',
    createdAt: now
  };

  try {
    // Vérification d'idempotence simple via une query Firestore (préventif)
    const q = query(collection(db, 'creditTopups'), where('operatorReference', '==', newTopup.operatorReference));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return { success: false, error: 'Cette référence de paiement a déjà été soumise.' };
    }

    await setDoc(doc(db, 'creditTopups', topupId), newTopup);
    return { success: true, topupId };
  } catch (error: any) {
    console.error('[WalletService] Topup error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Écoute les demandes de recharge.
 */
export function subscribeToTopupRequests(userId: string, callback: (requests: CreditTopupRequest[]) => void) {
  if (!userId) return () => {};
  
  const q = query(
    collection(db, 'creditTopups'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snap) => {
    const reqs: CreditTopupRequest[] = [];
    snap.forEach(d => reqs.push(d.data() as CreditTopupRequest));
    callback(reqs);
  });
}

/**
 * Écoute TOUTES les demandes de recharge (pour le Fondateur).
 */
export function subscribeToAllTopupRequests(callback: (requests: CreditTopupRequest[]) => void) {
  const q = query(
    collection(db, 'creditTopups'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snap) => {
    const reqs: CreditTopupRequest[] = [];
    snap.forEach(d => reqs.push(d.data() as CreditTopupRequest));
    callback(reqs);
  });
}

/**
 * Écoute TOUT l'historique du Grand Livre (pour le Fondateur).
 */
export function subscribeToGlobalLedger(callback: (entries: CreditLedgerEntry[]) => void) {
  const q = query(
    collection(db, 'creditLedger'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snap) => {
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => entries.push(d.data() as CreditLedgerEntry));
    callback(entries);
  });
}

/**
 * Validation officielle d'une recharge par le Fondateur.
 * Appelle l'endpoint admin sécurisé.
 */
export async function validateTopup(
  requestId: string,
  approved: boolean,
  rejectionReason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Non authentifié.' };

    const res = await fetch('/api/admin/wallet/validate-topup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        requestId,
        approved,
        rejectionReason
      })
    });

    const data = await res.json();
    return { success: data.success, error: data.error };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ----------------------------------------------------
// COMPATIBILITÉ (STUBS)
// ----------------------------------------------------

export function getCatalogItems(): ServiceCatalogItem[] { return Object.values(SERVICES_CATALOG); }
export function getOrCreateWallet(userId: string): Wallet { return { id: `wallet_${userId}`, userId, balance: 0, currency: 'XOF', status: 'active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; }
export function getCreditAccount(userId: string): AfriSOSCreditAccount { return { userId, availableCredits: 0, heldCredits: 0, currency: 'XOF', updatedAt: new Date().toISOString() }; }
export function getAvailableCredits(userId: string): number { return 0; }
export function getHeldCredits(userId: string): number { return 0; }
export function getWalletTransactions(userId: string): WalletTransaction[] { return []; }
export function getDepositRequests(userId?: string): DepositRequest[] { return []; }
export function getWithdrawalRequests(userId?: string): WithdrawalRequest[] { return []; }
export function getCreditLedger(userId: string): CreditLedgerEntry[] { return []; }

// Désactivation des écritures locales
export function syncCreditAccountAndWallet() {}
export function updateWalletBalance() {}
export function appendCreditLedgerEntry() {}
export function createDepositRequest() {}
export function reviewDepositRequest() { return false; }
export function createWithdrawalRequest() { return { success: false, error: 'Indisponible' }; }
export function reviewWithdrawalRequest() { return false; }
export function purchaseWithWallet(_userId?: string, _amount?: number, _reason?: string) { return { success: false, error: 'Indisponible' }; }
export function requestTopup() { return { success: false, error: 'Indisponible' }; }
export function holdCredits() { return { success: false, error: 'Indisponible' }; }
export function releaseHeldCredits() { return { success: false, error: 'Indisponible' }; }
export function settleHeldCredits() { return { success: false, error: 'Indisponible' }; }
export function payServiceWithCredit() { return { success: false, error: 'Indisponible' }; }
export function refundCredits() { return { success: false, error: 'Indisponible' }; }
