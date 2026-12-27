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
  CreditTopupRequest,
  WalletAppConfig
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
  limit,
  onSnapshot
} from 'firebase/firestore';
import { SUPER_FOUNDER_EMAIL } from '../config/founder';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export { SUPER_FOUNDER_EMAIL };

export const DEFAULT_WALLET_CONFIG: WalletAppConfig = {
  minTopupAmount: 500,
  maxTopupAmount: 500000,
  quickTopupAmounts: [1000, 2000, 5000, 10000],
  currency: 'XOF',
  betaInfoText: "AfriSOS est actuellement en phase bêta test. Le rechargement du wallet se fait manuellement.",
  depositDelayText: "La validation par l'équipe AfriSOS est généralement effectuée sous 1 à 2 heures ouvrées.",
  depositWarningText: "N'envoyez jamais d'argent à un autre numéro que celui affiché officiellement dans l'application au moment de la demande."
};

/**
 * Récupère la configuration globale du Wallet depuis Firestore appConfig/wallet.
 */
export async function getWalletConfigFromFirestore(): Promise<WalletAppConfig> {
  try {
    const configRef = doc(db, 'appConfig', 'wallet');
    const snap = await getDoc(configRef);
    if (snap.exists()) {
      return { ...DEFAULT_WALLET_CONFIG, ...snap.data() } as WalletAppConfig;
    }
  } catch (error) {
    console.warn('[WalletService] Erreur lecture appConfig/wallet, utilisation configuration par défaut:', error);
  }
  return DEFAULT_WALLET_CONFIG;
}

/**
 * Écoute en temps réel la configuration globale du Wallet.
 */
export function subscribeToWalletConfig(callback: (config: WalletAppConfig) => void): () => void {
  const configRef = doc(db, 'appConfig', 'wallet');
  return onSnapshot(configRef, (snap) => {
    if (snap.exists()) {
      callback({ ...DEFAULT_WALLET_CONFIG, ...snap.data() } as WalletAppConfig);
    } else {
      callback(DEFAULT_WALLET_CONFIG);
    }
  }, (error) => {
    console.warn('[WalletService] Erreur abonnement appConfig/wallet:', error);
    callback(DEFAULT_WALLET_CONFIG);
  });
}

/**
 * Met à jour la configuration globale du Wallet via l'endpoint sécurisé Fondateur.
 */
export async function saveWalletConfig(
  config: Partial<WalletAppConfig>
): Promise<{ success: boolean; error?: string; config?: WalletAppConfig }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session Fondateur requise.' };

    const res = await fetch('/api/admin/boutique/update-config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(config)
    });

    const data = await res.json();
    return {
      success: data.success,
      error: data.error,
      config: data.config
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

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
      where('userId', '==', userId)
    );

    const snap = await getDocs(q);
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => {
      entries.push(d.data() as CreditLedgerEntry);
    });
    entries.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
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
    where('userId', '==', userId)
  );

  return onSnapshot(q, (snap) => {
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => {
      entries.push(d.data() as CreditLedgerEntry);
    });
    entries.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    callback(entries);
  }, (error) => {
    console.error('[AfriSOS Credit] History subscription error:', error);
    callback([]);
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
    console.warn('[AfriSOS Services] Subscription info/permission:', error?.message || error);
    callback([]);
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
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/boutique/spend', {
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
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/boutique/spend', {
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
 * Achat d'une compétence de Raphaël via le Wallet AfriSOS (déblocage immédiat).
 */
export async function purchaseRaphaelSkillWithWallet(
  userId: string,
  skillId: string,
  idempotencyKey: string
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  if (!userId) return { success: false, error: 'Utilisateur non authentifié' };
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/boutique/spend', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        type: 'RAPHAEL_SKILL',
        itemId: skillId,
        idempotencyKey
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || "Échec de l'achat de la compétence." };
    }

    return { success: true, newBalance: data.newBalance };
  } catch (error: any) {
    console.error('[WalletService] Skill purchase error:', error);
    return { success: false, error: `Erreur réseau : ${error.message}` };
  }
}

/**
 * Achat dans la boutique de Raphaël, payé en JETONS (sacoche) : compétence ou paquet de requêtes.
 */
export async function buyFromRaphaelShop(
  kind: 'skill' | 'requests',
  itemId: string,
  idempotencyKey: string
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };
    const res = await fetch('/api/raphael/shop/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ kind, itemId, idempotencyKey })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) return { success: false, error: data.error || "Échec de l'achat." };
    return { success: true, newBalance: data.newBalance };
  } catch (error: any) {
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
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée.' };

    const res = await fetch('/api/boutique/spend', {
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
 * Crée une demande officielle de recharge via l'endpoint sécurisé /api/boutique/topup-request.
 */
export async function createTopupRequestInFirestore(
  userId: string,
  amount: number,
  method: PaymentMethodType,
  phoneNumber: string,
  operatorReference: string,
  userName?: string,
  accountName?: string,
  transferTimestamp?: string,
  proofMediaUrl?: string
): Promise<{ success: boolean; error?: string; topupId?: string }> {
  if (!assertEmailVerifiedForAction()) return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  if (amount < 500 || amount > 500000) return { success: false, error: 'Le montant doit être compris entre 500 et 500 000 XOF.' };
  if (!operatorReference.trim()) return { success: false, error: 'Référence de transaction requise.' };
  if (!phoneNumber.trim()) return { success: false, error: 'Numéro émetteur requis.' };
  if (!accountName?.trim()) return { success: false, error: 'Nom du compte Mobile Money requis.' };
  if (!transferTimestamp?.trim()) return { success: false, error: 'Date et heure du transfert requises.' };
  if (!proofMediaUrl?.trim()) return { success: false, error: "Capture d'écran du paiement requise." };

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session expirée. Veuillez vous reconnecter.' };

    const res = await fetch('/api/boutique/topup-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        amount,
        method,
        senderPhone: phoneNumber.trim(),
        accountName: accountName.trim(),
        transferTimestamp: transferTimestamp.trim(),
        operatorReference: operatorReference.trim().toUpperCase(),
        proofMediaUrl: proofMediaUrl.trim(),
        userName: userName || 'Citoyen AfriSOS'
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Échec de la soumission de la recharge.' };
    }

    return { success: true, topupId: data.topupId };
  } catch (error: any) {
    console.error('[WalletService] Topup submission error:', error);
    return { success: false, error: error.message || 'Erreur réseau lors de la soumission.' };
  }
}

/**
 * Écoute les demandes de recharge.
 */
export function subscribeToTopupRequests(userId: string, callback: (requests: CreditTopupRequest[]) => void) {
  if (!userId) return () => {};
  
  const q = query(
    collection(db, 'creditTopups'),
    where('userId', '==', userId)
  );

  return onSnapshot(q, (snap) => {
    const reqs: CreditTopupRequest[] = [];
    snap.forEach(d => reqs.push(d.data() as CreditTopupRequest));
    reqs.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    callback(reqs);
  }, (error) => {
    console.error('[AfriSOS Credit] Topup requests subscription error:', error);
    callback([]);
  });
}

/**
 * Écoute TOUTES les demandes de recharge (pour le Fondateur).
 */
export function subscribeToAllTopupRequests(callback: (requests: CreditTopupRequest[]) => void) {
  const q = query(
    collection(db, 'creditTopups'),
    orderBy('createdAt', 'desc'),
    limit(500)
  );

  return onSnapshot(q, (snap) => {
    const reqs: CreditTopupRequest[] = [];
    snap.forEach(d => reqs.push(d.data() as CreditTopupRequest));
    callback(reqs);
  }, (err) => {
    console.warn('[walletService] Topups listener notice:', err?.message || err);
    callback([]);
  });
}

/**
 * Écoute TOUT l'historique du Grand Livre (pour le Fondateur).
 */
export function subscribeToGlobalLedger(callback: (entries: CreditLedgerEntry[]) => void) {
  const q = query(
    collection(db, 'creditLedger'),
    orderBy('createdAt', 'desc'),
    limit(500)
  );

  return onSnapshot(q, (snap) => {
    const entries: CreditLedgerEntry[] = [];
    snap.forEach(d => entries.push(d.data() as CreditLedgerEntry));
    callback(entries);
  }, (err) => {
    console.warn('[walletService] Global ledger listener notice:', err?.message || err);
    callback([]);
  });
}

/**
 * Validation officielle d'une recharge par le Fondateur.
 * Appelle l'endpoint admin sécurisé.
 */
export async function validateTopup(
  requestId: string,
  approved: boolean,
  rejectionReason?: string,
  validatedAmount?: number
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Non authentifié.' };

    const res = await fetch('/api/admin/boutique/validate-topup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        requestId,
        approved,
        rejectionReason,
        validatedAmount
      })
    });

    const data = await res.json();
    return { success: data.success, error: data.error, message: data.message };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Crédit manuel souverain par le Fondateur.
 */
export async function requestManualCredit(
  targetUserId: string,
  amount: number,
  reason: string
): Promise<{ success: boolean; error?: string; newBalance?: number; message?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session Fondateur expirée.' };

    const res = await fetch('/api/admin/boutique/manual-credit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        targetUserId: targetUserId.trim(),
        amount,
        reason: reason.trim()
      })
    });

    const data = await res.json();
    return {
      success: data.success,
      error: data.error,
      newBalance: data.newBalance,
      message: data.message
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ----------------------------------------------------
// JETONS D'AVATARS & INVENTAIRE (SERVEUR = SOURCE UNIQUE)
// ----------------------------------------------------

/**
 * Écoute en temps réel le solde de jetons d'avatars dans Firestore (lecture seule).
 */
export function subscribeToTokenWallet(
  userId: string, 
  callback: (balance: number) => void,
  onError?: (err: any) => void
): () => void {
  if (!userId || userId === 'guest_user_id') {
    callback(0);
    return () => {};
  }
  const walletRef = doc(db, 'users', userId, 'tokenWallet', 'main');
  return onSnapshot(walletRef, (snap) => {
    if (snap.exists()) {
      callback(snap.data()?.balance ?? 0);
    } else {
      callback(0);
    }
  }, (err) => {
    console.warn('[WalletService] Erreur lecture tokenWallet:', err);
    if (onError) onError(err);
  });
}

/**
 * Écoute en temps réel l'inventaire d'avatars débloqués dans Firestore (lecture seule).
 */
export function subscribeToAvatarInventory(
  userId: string,
  callback: (avatarIds: string[]) => void,
  onError?: (err: any) => void
): () => void {
  if (!userId || userId === 'guest_user_id') {
    callback([]);
    return () => {};
  }
  const inventoryRef = collection(db, 'users', userId, 'avatarInventory');
  return onSnapshot(inventoryRef, (snap) => {
    callback(snap.docs.map(d => d.id));
  }, (err) => {
    console.warn('[WalletService] Erreur lecture avatarInventory:', err);
    if (onError) onError(err);
  });
}

/**
 * Achat sécurisé d'un avatar côté serveur.
 */
export async function purchaseAvatarOnServer(
  avatarId: string,
  idempotencyKey?: string
): Promise<{ success: boolean; newBalance?: number; error?: string; missingTokens?: number; avatarId?: string; avatarName?: string }> {
  if (!assertEmailVerifiedForAction()) {
    return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Veuillez vous connecter pour acheter cet avatar.' };

    const effectiveKey = idempotencyKey || `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const res = await fetch('/api/avatars/purchase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        avatarId,
        idempotencyKey: effectiveKey
      })
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        error: data.error || "Échec de l'achat de l'avatar.",
        missingTokens: data.missingTokens
      };
    }

    return {
      success: true,
      newBalance: data.newBalance,
      avatarId: data.avatarId,
      avatarName: data.avatarName
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Erreur de communication avec le serveur." };
  }
}

/**
 * Don souverain de jetons par le Fondateur via l'endpoint admin sécurisé.
 */
export async function grantAvatarTokensOnServer(
  targetUid: string,
  amount: number,
  reason?: string
): Promise<{ success: boolean; newBalance?: number; error?: string; message?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Session Fondateur requise.' };

    const res = await fetch('/api/admin/avatars/grant-tokens', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        targetUid: targetUid.trim(),
        amount,
        reason: reason?.trim() || 'Octroi de jetons Fondateur'
      })
    });

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || "Échec de l'octroi de jetons." };
    }

    return {
      success: true,
      newBalance: data.newBalance,
      message: data.message
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Erreur lors de l'octroi de jetons." };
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

// Désactivation absolue des écritures locales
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



export interface TokenHistoryEntry {
  id: string;
  type: string;
  amount: number;
  balanceAfter?: number;
  note?: string;
  createdAt: string;
}

/** Historique des jetons de la personne (achats, dépenses, Roue, récompenses). Lecture seule, ses propres lignes uniquement. */
export function subscribeToTokenHistory(userId: string, callback: (entries: TokenHistoryEntry[]) => void): () => void {
  if (!userId || userId === 'guest_user_id') { callback([]); return () => {}; }
  const q = query(collection(db, 'tokenLedger'), where('uid', '==', userId), limit(400));
  return onSnapshot(q, (snap) => {
    const entries: TokenHistoryEntry[] = [];
    snap.forEach((d) => {
      const x: any = d.data() || {};
      entries.push({ id: d.id, type: String(x.type || ''), amount: Number(x.amount) || 0, balanceAfter: x.balanceAfter, note: x.note ? String(x.note) : undefined, createdAt: String(x.createdAt || '') });
    });
    entries.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    callback(entries);
  }, () => callback([]));
}
