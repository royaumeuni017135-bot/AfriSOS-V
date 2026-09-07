import { 
  Wallet, 
  WalletTransaction, 
  DepositRequest, 
  WithdrawalRequest, 
  PaymentMethodType, 
  ServiceCatalogItem, 
  PurchasedService, 
  SubscriptionPlanId,
  AfriSOSCreditAccount,
  CreditLedgerEntry,
  CreditMovementType,
  CreditLedgerStatus,
  CreditTopupRequest
} from '../types';
import { SERVICES_CATALOG } from '../config/servicesCatalog';
import { getStoredUserPlan, upgradePlan } from './businessService';
import { db, isFirestore } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  runTransaction 
} from 'firebase/firestore';

const WALLET_KEY = 'afrisos_wallet_v1';
const TRANSACTIONS_KEY = 'afrisos_transactions_v1';
const DEPOSIT_REQUESTS_KEY = 'afrisos_deposit_requests_v1';
const WITHDRAWAL_REQUESTS_KEY = 'afrisos_withdrawal_requests_v1';

// Système souverain de Crédit Prépayé AfriSOS
const CREDIT_ACCOUNTS_KEY = 'afrisos_credit_accounts_v1';
const CREDIT_LEDGER_KEY = 'afrisos_credit_ledger_v1';
const PROCESSED_OPERATOR_REFS_KEY = 'afrisos_processed_operator_refs_v1';
export const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

// ----------------------------------------------------
// FONCTIONS COMPTABLES DU CRÉDIT PRÉPAYÉ
// ----------------------------------------------------

function getCreditAccountsList(): AfriSOSCreditAccount[] {
  try {
    const raw = localStorage.getItem(CREDIT_ACCOUNTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCreditAccountsList(list: AfriSOSCreditAccount[]): void {
  try {
    localStorage.setItem(CREDIT_ACCOUNTS_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Failed to save credit accounts list', e);
  }
}

function syncCreditAccountAndWallet(userId: string, newAvailable: number, newHeld?: number): AfriSOSCreditAccount {
  const accounts = getCreditAccountsList();
  const accIndex = accounts.findIndex(a => a.userId === userId);
  let acc: AfriSOSCreditAccount;
  const clampedAvailable = Math.max(0, newAvailable);

  if (accIndex === -1) {
    acc = {
      userId,
      availableCredits: clampedAvailable,
      heldCredits: newHeld !== undefined ? Math.max(0, newHeld) : 0,
      currency: 'XOF',
      updatedAt: new Date().toISOString()
    };
    accounts.push(acc);
  } else {
    accounts[accIndex].availableCredits = clampedAvailable;
    if (newHeld !== undefined) {
      accounts[accIndex].heldCredits = Math.max(0, newHeld);
    }
    accounts[accIndex].updatedAt = new Date().toISOString();
    acc = accounts[accIndex];
  }
  saveCreditAccountsList(accounts);

  // Synchronisation du wallet classique sans boucle récursive
  try {
    const walletsRaw = localStorage.getItem(WALLET_KEY);
    const wallets: Wallet[] = walletsRaw ? JSON.parse(walletsRaw) : [];
    const w = wallets.find(item => item.userId === userId);
    if (w) {
      w.balance = acc.availableCredits;
      w.updatedAt = new Date().toISOString();
      localStorage.setItem(WALLET_KEY, JSON.stringify(wallets));
    }
  } catch {}

  return acc;
}

function appendCreditLedgerEntry(entry: CreditLedgerEntry): void {
  try {
    const raw = localStorage.getItem(CREDIT_LEDGER_KEY);
    const entries: CreditLedgerEntry[] = raw ? JSON.parse(raw) : [];
    entries.push(entry);
    localStorage.setItem(CREDIT_LEDGER_KEY, JSON.stringify(entries));
  } catch (e) {
    console.error('Failed to append credit ledger entry', e);
  }
}

export function isOperatorReferenceProcessed(reference?: string): boolean {
  if (!reference || !reference.trim()) return false;
  try {
    const raw = localStorage.getItem(PROCESSED_OPERATOR_REFS_KEY);
    const refs: string[] = raw ? JSON.parse(raw) : [];
    return refs.includes(reference.trim().toUpperCase());
  } catch {
    return false;
  }
}

export function markOperatorReferenceProcessed(reference?: string): void {
  if (!reference || !reference.trim()) return;
  try {
    const raw = localStorage.getItem(PROCESSED_OPERATOR_REFS_KEY);
    const refs: string[] = raw ? JSON.parse(raw) : [];
    const normalized = reference.trim().toUpperCase();
    if (!refs.includes(normalized)) {
      refs.push(normalized);
      localStorage.setItem(PROCESSED_OPERATOR_REFS_KEY, JSON.stringify(refs));
    }
  } catch (e) {
    console.error('Failed to mark operator reference processed', e);
  }
}

export function getOrCreateWallet(userId: string, initialBalance = 15000): Wallet {
  try {
    const raw = localStorage.getItem(WALLET_KEY);
    const wallets: Wallet[] = raw ? JSON.parse(raw) : [];
    let userWallet = wallets.find(w => w.userId === userId);
    
    if (!userWallet) {
      userWallet = {
        id: `wallet_${userId}_${Date.now()}`,
        userId,
        balance: initialBalance,
        currency: 'XOF',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      wallets.push(userWallet);
      localStorage.setItem(WALLET_KEY, JSON.stringify(wallets));

      // Initialiser le compte de crédit prépayé souverain
      syncCreditAccountAndWallet(userId, initialBalance, 0);

      // Create initial welcome deposit transaction if none
      const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
      const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
      txs.push({
        id: `tx_${Date.now()}`,
        walletId: userWallet.id,
        userId,
        type: 'DEPOSIT',
        amount: initialBalance,
        currency: 'XOF',
        status: 'COMPLETED',
        method: 'WAVE',
        reference: 'WELCOME_BONUS_BETA',
        description: 'Bonus de bienvenue AfriSOS Bêta',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        processedAt: new Date().toISOString(),
        processedBy: 'Système AfriSOS'
      });
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
    }
    return userWallet;
  } catch (e) {
    console.error('Failed to get/create wallet', e);
    return {
      id: `wallet_${userId}`,
      userId,
      balance: 15000,
      currency: 'XOF',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

export function updateWalletBalance(userId: string, newBalance: number): Wallet {
  const walletsRaw = localStorage.getItem(WALLET_KEY);
  const wallets: Wallet[] = walletsRaw ? JSON.parse(walletsRaw) : [];
  let wallet = wallets.find(w => w.userId === userId);
  if (!wallet) {
    wallet = getOrCreateWallet(userId, newBalance);
  } else {
    wallet.balance = newBalance;
    wallet.updatedAt = new Date().toISOString();
    localStorage.setItem(WALLET_KEY, JSON.stringify(wallets));
  }
  
  // Synchronisation avec le compte de crédit prépayé
  syncCreditAccountAndWallet(userId, newBalance);
  return wallet;
}

export function getWalletTransactions(userId: string): WalletTransaction[] {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_KEY);
    const txs: WalletTransaction[] = raw ? JSON.parse(raw) : [];
    return txs.filter(t => t.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (e) {
    console.error('Failed to load transactions', e);
    return [];
  }
}

export function getAllTransactions(): WalletTransaction[] {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function createDepositRequest(
  userId: string,
  userName: string,
  amount: number,
  method: PaymentMethodType,
  phoneNumber: string,
  reference?: string,
  proofUrl?: string
): DepositRequest {
  const wallet = getOrCreateWallet(userId);
  const req: DepositRequest = {
    requestId: `dep_${Date.now()}`,
    userId,
    userName,
    walletId: wallet.id,
    amount,
    currency: 'XOF',
    method,
    phoneNumber,
    reference,
    proofUrl,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    const raw = localStorage.getItem(DEPOSIT_REQUESTS_KEY);
    const list: DepositRequest[] = raw ? JSON.parse(raw) : [];
    list.push(req);
    localStorage.setItem(DEPOSIT_REQUESTS_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Failed to save deposit request', e);
  }

  return req;
}

export function getDepositRequests(userId?: string): DepositRequest[] {
  try {
    const raw = localStorage.getItem(DEPOSIT_REQUESTS_KEY);
    const list: DepositRequest[] = raw ? JSON.parse(raw) : [];
    if (userId) {
      return list.filter(r => r.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (e) {
    return [];
  }
}

export function reviewDepositRequest(requestId: string, approved: boolean, founderName: string, rejectionReason?: string): boolean {
  try {
    const raw = localStorage.getItem(DEPOSIT_REQUESTS_KEY);
    const list: DepositRequest[] = raw ? JSON.parse(raw) : [];
    const index = list.findIndex(r => r.requestId === requestId);
    if (index === -1) return false;

    const req = list[index];
    if (req.status !== 'PENDING') return false; // Prevent double validation

    req.status = approved ? 'COMPLETED' : 'REJECTED';
    req.reviewedAt = new Date().toISOString();
    req.reviewedBy = founderName;
    if (rejectionReason) req.rejectionReason = rejectionReason;
    req.updatedAt = new Date().toISOString();

    localStorage.setItem(DEPOSIT_REQUESTS_KEY, JSON.stringify(list));

    if (approved) {
      // Vérification stricte d'idempotence opérateur (prévention de double-crédit)
      if (req.reference && isOperatorReferenceProcessed(req.reference)) {
        console.warn(`[AfriSOS Ledger] Double crédit refusé : référence opérateur ${req.reference} déjà traitée.`);
        return false;
      }
      if (req.reference) {
        markOperatorReferenceProcessed(req.reference);
      }

      // Crediter wallet + create transaction
      const wallet = getOrCreateWallet(req.userId);
      const newBalance = wallet.balance + req.amount;
      updateWalletBalance(req.userId, newBalance);

      // Inscription dans le Grand Livre souverain (TOPUP)
      appendCreditLedgerEntry({
        id: `cld_top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: req.userId,
        type: 'TOPUP',
        amount: req.amount,
        currency: 'XOF',
        relatedEntityId: req.requestId,
        operatorReference: req.reference,
        status: 'VALIDATED',
        validatedBy: founderName,
        createdAt: new Date().toISOString()
      });

      // Mettre à jour la date de dernière recharge sur le compte de crédit
      try {
        const accounts = getCreditAccountsList();
        const acc = accounts.find(a => a.userId === req.userId);
        if (acc) {
          acc.lastRechargeAt = new Date().toISOString();
          saveCreditAccountsList(accounts);
        }
      } catch {}

      const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
      const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
      txs.push({
        id: `tx_${Date.now()}`,
        walletId: wallet.id,
        userId: req.userId,
        type: 'DEPOSIT',
        amount: req.amount,
        currency: 'XOF',
        status: 'COMPLETED',
        method: req.method,
        reference: req.reference || `DEP-${req.requestId.slice(-6)}`,
        description: `Recharge Wallet via ${req.method} validée`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        processedAt: new Date().toISOString(),
        processedBy: founderName
      });
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
    }

    return true;
  } catch (e) {
    console.error('Failed to review deposit request', e);
    return false;
  }
}

export function createWithdrawalRequest(
  userId: string,
  userName: string,
  amount: number,
  method: PaymentMethodType,
  phoneNumber: string
): { success: boolean; error?: string; request?: WithdrawalRequest } {
  const wallet = getOrCreateWallet(userId);
  if (wallet.balance < amount) {
    return { success: false, error: 'Solde insuffisant pour ce retrait.' };
  }

  const req: WithdrawalRequest = {
    requestId: `wth_${Date.now()}`,
    userId,
    userName,
    walletId: wallet.id,
    amount,
    currency: 'XOF',
    method,
    phoneNumber,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    const raw = localStorage.getItem(WITHDRAWAL_REQUESTS_KEY);
    const list: WithdrawalRequest[] = raw ? JSON.parse(raw) : [];
    list.push(req);
    localStorage.setItem(WITHDRAWAL_REQUESTS_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Failed to save withdrawal request', e);
    return { success: false, error: 'Erreur technique lors de la demande.' };
  }

  return { success: true, request: req };
}

export function getWithdrawalRequests(userId?: string): WithdrawalRequest[] {
  try {
    const raw = localStorage.getItem(WITHDRAWAL_REQUESTS_KEY);
    const list: WithdrawalRequest[] = raw ? JSON.parse(raw) : [];
    if (userId) {
      return list.filter(r => r.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (e) {
    return [];
  }
}

export function reviewWithdrawalRequest(requestId: string, approved: boolean, founderName: string, rejectionReason?: string): boolean {
  try {
    const raw = localStorage.getItem(WITHDRAWAL_REQUESTS_KEY);
    const list: WithdrawalRequest[] = raw ? JSON.parse(raw) : [];
    const index = list.findIndex(r => r.requestId === requestId);
    if (index === -1) return false;

    const req = list[index];
    if (req.status !== 'PENDING') return false;

    req.status = approved ? 'COMPLETED' : 'REJECTED';
    req.processedAt = new Date().toISOString();
    req.processedBy = founderName;
    if (rejectionReason) req.rejectionReason = rejectionReason;
    req.updatedAt = new Date().toISOString();

    localStorage.setItem(WITHDRAWAL_REQUESTS_KEY, JSON.stringify(list));

    if (approved) {
      const wallet = getOrCreateWallet(req.userId);
      if (wallet.balance < req.amount) return false; // Double check
      const newBalance = wallet.balance - req.amount;
      updateWalletBalance(req.userId, newBalance);

      const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
      const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
      txs.push({
        id: `tx_${Date.now()}`,
        walletId: wallet.id,
        userId: req.userId,
        type: 'WITHDRAWAL',
        amount: req.amount,
        currency: 'XOF',
        status: 'COMPLETED',
        method: req.method,
        reference: `WTH-${req.requestId.slice(-6)}`,
        description: `Retrait fonds vers ${req.method} (${req.phoneNumber})`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        processedAt: new Date().toISOString(),
        processedBy: founderName
      });
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
    }

    return true;
  } catch (e) {
    console.error('Failed to review withdrawal request', e);
    return false;
  }
}

export function purchaseWithWallet(userId: string, amount: number, description: string, method: PaymentMethodType = 'WAVE'): { success: boolean; error?: string; newBalance?: number } {
  const account = getCreditAccount(userId);
  if (account.availableCredits < amount) {
    return { success: false, error: 'Crédit disponible insuffisant dans votre compte AfriSOS.' };
  }

  const newBalance = account.availableCredits - amount;
  syncCreditAccountAndWallet(userId, newBalance, account.heldCredits);
  updateWalletBalance(userId, newBalance);

  try {
    // Inscription dans le Grand Livre souverain (SERVICE_PAYMENT)
    appendCreditLedgerEntry({
      id: `cld_pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId,
      type: 'SERVICE_PAYMENT',
      amount,
      currency: 'XOF',
      relatedEntityId: `pur_${Date.now()}`,
      status: 'VALIDATED',
      validatedBy: description,
      createdAt: new Date().toISOString()
    });

    const userWallet = getOrCreateWallet(userId);
    const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
    const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
    txs.push({
      id: `tx_${Date.now()}`,
      walletId: userWallet.id,
      userId,
      type: 'PURCHASE',
      amount,
      currency: 'XOF',
      status: 'COMPLETED',
      method,
      reference: `PUR-${Date.now().toString().slice(-6)}`,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      processedAt: new Date().toISOString(),
      processedBy: 'Système AfriSOS'
    });
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
  } catch (e) {
    console.error('Failed to record purchase transaction', e);
  }

  return { success: true, newBalance };
}

export function getCatalogItems(): ServiceCatalogItem[] {
  return Object.values(SERVICES_CATALOG);
}

const PURCHASED_SERVICES_KEY = 'afrisos_purchased_services_v1';
const IDEMPOTENCY_KEYS_KEY = 'afrisos_idempotency_keys_v1';

export function getPurchasedServices(userId: string): PurchasedService[] {
  try {
    const raw = localStorage.getItem(PURCHASED_SERVICES_KEY);
    const all: PurchasedService[] = raw ? JSON.parse(raw) : [];
    return all.filter(s => s.userId === userId);
  } catch (e) {
    console.error('Failed to load purchased services', e);
    return [];
  }
}

export function isServiceActive(userId: string, itemId: string): boolean {
  // 1. If user is subscribed to a premium/pro plan, certain micro-services are automatically active & free
  const currentPlan = getStoredUserPlan();
  if (currentPlan && currentPlan.planId !== 'FREE') {
    // PREMIUM_CHAUFFEUR, PRO, and ENTERPRISE include all advanced services
    if (itemId === 'SERVICE_ADVANCED_ANALYSIS' || itemId === 'SERVICE_ALERT_SMS' || itemId === 'SERVICE_EMERGENCY_ASSIST') {
      return true;
    }
  }

  // 2. Otherwise, check if user has purchased the item and it is not expired
  const purchased = getPurchasedServices(userId);
  const itemPurchase = purchased.find(s => s.itemId === itemId && s.status === 'active');
  if (!itemPurchase) return false;

  if (itemPurchase.expiresAt) {
    const isExpired = new Date(itemPurchase.expiresAt).getTime() < Date.now();
    if (isExpired) {
      // Clean up/update status in storage
      try {
        const raw = localStorage.getItem(PURCHASED_SERVICES_KEY);
        const all: PurchasedService[] = raw ? JSON.parse(raw) : [];
        const updated = all.map(s => s.id === itemPurchase.id ? { ...s, status: 'expired' as const } : s);
        localStorage.setItem(PURCHASED_SERVICES_KEY, JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to expire service', e);
      }
      return false;
    }
  }

  return true;
}

export function purchaseServiceWithWallet(
  userId: string,
  itemId: string,
  idempotencyKey: string
): { success: boolean; error?: string; txId?: string; newBalance?: number; alreadyIncluded?: boolean } {
  // 1. Verify item existence in the official catalog
  const item = SERVICES_CATALOG[itemId];
  if (!item) {
    return { success: false, error: 'Ce produit ou service n\'existe pas dans le catalogue officiel.' };
  }

  // 2. Prevent double billing for items included in active subscription
  const currentPlan = getStoredUserPlan();
  const isMicroService = itemId === 'SERVICE_ADVANCED_ANALYSIS' || itemId === 'SERVICE_ALERT_SMS' || itemId === 'SERVICE_EMERGENCY_ASSIST';
  if (isMicroService && currentPlan && currentPlan.planId !== 'FREE') {
    return { 
      success: false, 
      error: `Ce service est déjà inclus gratuitement et pleinement actif dans votre abonnement ${currentPlan.planId === 'PREMIUM_CHAUFFEUR' ? 'Chauffeur Premium' : 'Compte Pro / Flotte'}.`,
      alreadyIncluded: true
    };
  }

  // If trying to buy a subscription plan that they already have
  if (!isMicroService && currentPlan && currentPlan.planId === itemId) {
    return {
      success: false,
      error: `Vous bénéficiez déjà de l'abonnement ${item.name} actif.`,
      alreadyIncluded: true
    };
  }

  // 3. Idempotency Check to prevent double-clicks
  try {
    const keysRaw = localStorage.getItem(IDEMPOTENCY_KEYS_KEY);
    const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
    if (keys.includes(idempotencyKey)) {
      return { success: false, error: 'Une transaction identique est déjà en cours ou a déjà été traitée.' };
    }
  } catch (e) {
    console.error('Idempotency check failed', e);
  }

  // 4. Server-like balance check (NEVER rely on frontend price)
  const officialPrice = item.price;
  const account = getCreditAccount(userId);

  if (account.availableCredits < officialPrice) {
    const missingAmount = officialPrice - account.availableCredits;
    return { 
      success: false, 
      error: `Crédit disponible insuffisant. Il vous manque ${missingAmount.toLocaleString('fr-FR')} XOF. Veuillez recharger votre compte de crédit AfriSOS.` 
    };
  }

  // 5. Atomic transaction execution
  const newAvailable = account.availableCredits - officialPrice;
  
  try {
    // Déduire le crédit et synchroniser le miroir
    syncCreditAccountAndWallet(userId, newAvailable, account.heldCredits);
    updateWalletBalance(userId, newAvailable);

    // Save transaction to ledger
    const wallet = getOrCreateWallet(userId);
    const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
    const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
    const txId = `tx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newTx: WalletTransaction = {
      id: txId,
      walletId: wallet.id,
      userId,
      type: 'PURCHASE',
      amount: officialPrice,
      currency: 'XOF',
      status: 'COMPLETED',
      method: 'CARD', // Wallet interior checkout
      reference: `PUR-${itemId.slice(0, 5)}-${Date.now().toString().slice(-4)}`,
      description: `Achat service : ${item.name}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      processedAt: new Date().toISOString(),
      processedBy: 'Ledger AfriSOS'
    };
    txs.push(newTx);
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));

    // Inscription dans le Grand Livre souverain (SERVICE_PAYMENT)
    appendCreditLedgerEntry({
      id: `cld_pay_${txId}`,
      userId,
      type: 'SERVICE_PAYMENT',
      amount: officialPrice,
      currency: 'XOF',
      relatedEntityId: itemId,
      status: 'VALIDATED',
      validatedBy: `Achat service : ${item.name}`,
      createdAt: new Date().toISOString()
    });

    // Save idempotency key
    const keysRaw = localStorage.getItem(IDEMPOTENCY_KEYS_KEY);
    const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
    keys.push(idempotencyKey);
    localStorage.setItem(IDEMPOTENCY_KEYS_KEY, JSON.stringify(keys));

    // 6. Service activation / delivery
    if (!isMicroService) {
      // This is an upgrade of plans (PREMIUM_CHAUFFEUR, PRO, ENTERPRISE)
      upgradePlan(itemId as SubscriptionPlanId, 'monthly', 'card'); 
    } else {
      // This is a single micro-service
      const servicesRaw = localStorage.getItem(PURCHASED_SERVICES_KEY);
      const services: PurchasedService[] = servicesRaw ? JSON.parse(servicesRaw) : [];
      
      // Expire any existing ones of same item
      const activeServices = services.map(s => s.itemId === itemId ? { ...s, status: 'expired' as const } : s);

      const newService: PurchasedService = {
        id: `srv_${Date.now()}`,
        userId,
        itemId,
        purchaseTransactionId: txId,
        status: 'active',
        activatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days active
      };
      activeServices.push(newService);
      localStorage.setItem(PURCHASED_SERVICES_KEY, JSON.stringify(activeServices));
    }

    return {
      success: true,
      txId,
      newBalance: newAvailable,
    };
  } catch (e) {
    console.error('Atomic purchase execution failed', e);
    // Rollback balance if crashed before saving
    syncCreditAccountAndWallet(userId, account.availableCredits, account.heldCredits);
    updateWalletBalance(userId, account.availableCredits);
    return { success: false, error: 'Une erreur interne est survenue durant la validation de l\'achat.' };
  }
}

// ====================================================
// NOUVEAU SYSTÈME SOUVERAIN DE CRÉDIT PRÉPAYÉ AFRISOS
// ====================================================

/**
 * Récupère le compte de crédit prépayé d'un utilisateur.
 * Garantit la cohérence : availableCredits (immédiatement utilisable) et heldCredits (réservé en séquestre).
 */
export function getCreditAccount(userId: string): AfriSOSCreditAccount {
  const accounts = getCreditAccountsList();
  let acc = accounts.find(a => a.userId === userId);
  if (!acc) {
    let initialAmount = 15000;
    try {
      const rawW = localStorage.getItem(WALLET_KEY);
      const wallets: Wallet[] = rawW ? JSON.parse(rawW) : [];
      const userW = wallets.find(w => w.userId === userId);
      if (userW) initialAmount = userW.balance;
    } catch {}

    acc = syncCreditAccountAndWallet(userId, initialAmount, 0);
  }
  return acc;
}

/**
 * Consultation directe du crédit immédiatement disponible (en XOF).
 */
export function getAvailableCredits(userId: string): number {
  return getCreditAccount(userId).availableCredits;
}

/**
 * Consultation directe du crédit temporairement réservé en séquestre (en XOF).
 */
export function getHeldCredits(userId: string): number {
  return getCreditAccount(userId).heldCredits;
}

/**
 * Initialise une demande de recharge prépayée via Mobile Money.
 * Statut initial : PENDING.
 * Vérifie l'idempotence de la référence opérateur pour interdire les doublons.
 */
export function requestTopup(
  userId: string,
  amount: number,
  operator: PaymentMethodType,
  phoneNumber: string,
  operatorReference: string,
  userName?: string
): { success: boolean; error?: string; requestId?: string } {
  if (amount <= 0) {
    return { success: false, error: 'Le montant de recharge doit être strictement supérieur à zéro.' };
  }
  if (!operatorReference || !operatorReference.trim()) {
    return { success: false, error: 'Une référence de transaction Mobile Money est obligatoire.' };
  }

  // Vérification d'idempotence préventive
  if (isOperatorReferenceProcessed(operatorReference)) {
    return { success: false, error: 'Cette référence de paiement opérateur a déjà été créditée. Double recharge interdite.' };
  }

  // Création synchrone pour compatibilité immédiate avec les flux existants
  const depReq = createDepositRequest(
    userId,
    userName || 'Citoyen AfriSOS',
    amount,
    operator,
    phoneNumber,
    operatorReference.trim().toUpperCase()
  );

  return { success: true, requestId: depReq.requestId };
}

/**
 * Validation souveraine d'une recharge Mobile Money par le Fondateur ou autorité habilitée.
 * Enregistre le mouvement TOPUP dans le Grand Livre et crédite availableCredits.
 */
export function validateTopup(
  requestId: string,
  validatorEmailOrName: string
): { success: boolean; error?: string; creditAccount?: AfriSOSCreditAccount } {
  const isFounder = validatorEmailOrName === SUPER_FOUNDER_EMAIL || validatorEmailOrName.includes('Fondateur');
  if (!isFounder) {
    return { success: false, error: 'Opération non autorisée. Seul le Fondateur Suprême peut valider les recharges.' };
  }

  const raw = localStorage.getItem(DEPOSIT_REQUESTS_KEY);
  const list: DepositRequest[] = raw ? JSON.parse(raw) : [];
  const req = list.find(r => r.requestId === requestId);
  if (!req) return { success: false, error: 'Demande de recharge introuvable.' };
  if (req.status !== 'PENDING') return { success: false, error: 'Cette recharge a déjà été traitée.' };

  // Double vérification d'idempotence opérateur
  if (req.reference && isOperatorReferenceProcessed(req.reference)) {
    return { success: false, error: 'Cette référence opérateur a déjà été validée. Double crédit refusé.' };
  }

  const success = reviewDepositRequest(requestId, true, validatorEmailOrName);
  if (!success) {
    return { success: false, error: 'Échec de la validation de la recharge.' };
  }

  const updatedAccount = getCreditAccount(req.userId);
  return { success: true, creditAccount: updatedAccount };
}

/**
 * Réservation temporaire d'un montant (HOLD / Séquestre) pour une mission ou intervention en cours.
 * Diminue availableCredits et augmente heldCredits de façon atomique.
 */
export function holdCredits(
  userId: string,
  amount: number,
  relatedEntityId: string,
  description?: string
): { success: boolean; error?: string; entryId?: string; availableCredits?: number; heldCredits?: number } {
  if (amount <= 0) {
    return { success: false, error: 'Le montant de réservation doit être strictement supérieur à zéro.' };
  }
  const account = getCreditAccount(userId);
  if (account.availableCredits < amount) {
    return {
      success: false,
      error: `Crédit disponible insuffisant (${account.availableCredits.toLocaleString('fr-FR')} XOF disponible contre ${amount.toLocaleString('fr-FR')} XOF requis).`
    };
  }

  const newAvailable = account.availableCredits - amount;
  const newHeld = account.heldCredits + amount;
  const updated = syncCreditAccountAndWallet(userId, newAvailable, newHeld);

  const entryId = `cld_hold_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  appendCreditLedgerEntry({
    id: entryId,
    userId,
    type: 'SERVICE_HOLD',
    amount,
    currency: 'XOF',
    relatedEntityId,
    status: 'VALIDATED',
    validatedBy: description || 'Moteur Séquestre AfriSOS',
    createdAt: new Date().toISOString()
  });

  return {
    success: true,
    entryId,
    availableCredits: updated.availableCredits,
    heldCredits: updated.heldCredits
  };
}

/**
 * Libération d'une réservation temporaire (annulation de mission ou dépassement non consommé).
 * Diminue heldCredits et restitue le montant à availableCredits.
 */
export function releaseHeldCredits(
  userId: string,
  amountToRelease: number,
  relatedEntityId: string,
  reason?: string
): { success: boolean; error?: string; availableCredits?: number; heldCredits?: number } {
  if (amountToRelease <= 0) {
    return { success: false, error: 'Montant de libération invalide.' };
  }
  const account = getCreditAccount(userId);
  if (account.heldCredits < amountToRelease) {
    return { success: false, error: 'Le montant à libérer dépasse le crédit actuellement réservé en séquestre.' };
  }

  const newHeld = account.heldCredits - amountToRelease;
  const newAvailable = account.availableCredits + amountToRelease;
  const updated = syncCreditAccountAndWallet(userId, newAvailable, newHeld);

  const entryId = `cld_rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  appendCreditLedgerEntry({
    id: entryId,
    userId,
    type: 'HOLD_RELEASED',
    amount: amountToRelease,
    currency: 'XOF',
    relatedEntityId,
    status: 'VALIDATED',
    validatedBy: reason || 'Moteur Séquestre AfriSOS',
    createdAt: new Date().toISOString()
  });

  return {
    success: true,
    availableCredits: updated.availableCredits,
    heldCredits: updated.heldCredits
  };
}

/**
 * Clôture et finalisation d'une mission après réservation initiale (HOLD).
 * Consomme le crédit réservé et enregistre le paiement final (SERVICE_PAYMENT).
 * Si le montant final est inférieur au hold, le solde non consommé est automatiquement restitué à availableCredits.
 */
export function settleHeldCredits(
  userId: string,
  holdAmount: number,
  finalAmount: number,
  relatedEntityId: string,
  description?: string
): { success: boolean; error?: string; availableCredits?: number; heldCredits?: number } {
  if (finalAmount <= 0) {
    return { success: false, error: 'Montant final de prestation invalide.' };
  }
  const account = getCreditAccount(userId);
  if (account.heldCredits < holdAmount) {
    return { success: false, error: 'Crédit réservé insuffisant ou réservation introuvable.' };
  }

  let newHeld = account.heldCredits - holdAmount;
  let newAvailable = account.availableCredits;

  if (finalAmount < holdAmount) {
    newAvailable += (holdAmount - finalAmount);
  } else if (finalAmount > holdAmount) {
    const extra = finalAmount - holdAmount;
    if (newAvailable < extra) {
      return { success: false, error: 'Crédit disponible insuffisant pour couvrir le supplément de prestation.' };
    }
    newAvailable -= extra;
  }

  const updated = syncCreditAccountAndWallet(userId, newAvailable, newHeld);

  const entryId = `cld_pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  appendCreditLedgerEntry({
    id: entryId,
    userId,
    type: 'SERVICE_PAYMENT',
    amount: finalAmount,
    currency: 'XOF',
    relatedEntityId,
    status: 'VALIDATED',
    validatedBy: description || 'Finalisation Prestation AfriSOS',
    createdAt: new Date().toISOString()
  });

  return {
    success: true,
    availableCredits: updated.availableCredits,
    heldCredits: updated.heldCredits
  };
}

/**
 * Paiement direct et immédiat d'une prestation interne AfriSOS sans réservation préalable.
 * Idempotence garantie si une clé idempotencyKey est fournie.
 */
export function payServiceWithCredit(
  userId: string,
  amount: number,
  relatedEntityId: string,
  description: string,
  idempotencyKey?: string
): { success: boolean; error?: string; entryId?: string; availableCredits?: number } {
  if (amount <= 0) {
    return { success: false, error: 'Le montant de prestation doit être supérieur à zéro.' };
  }

  if (idempotencyKey) {
    try {
      const keysRaw = localStorage.getItem(IDEMPOTENCY_KEYS_KEY);
      const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
      if (keys.includes(idempotencyKey)) {
        return { success: false, error: 'Cette transaction a déjà été validée (clé idempotente active).' };
      }
      keys.push(idempotencyKey);
      localStorage.setItem(IDEMPOTENCY_KEYS_KEY, JSON.stringify(keys));
    } catch {}
  }

  const account = getCreditAccount(userId);
  if (account.availableCredits < amount) {
    return {
      success: false,
      error: `Crédit disponible insuffisant (${account.availableCredits.toLocaleString('fr-FR')} XOF disponible contre ${amount.toLocaleString('fr-FR')} XOF requis).`
    };
  }

  const newAvailable = account.availableCredits - amount;
  const updated = syncCreditAccountAndWallet(userId, newAvailable);

  const entryId = `cld_pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  appendCreditLedgerEntry({
    id: entryId,
    userId,
    type: 'SERVICE_PAYMENT',
    amount,
    currency: 'XOF',
    relatedEntityId,
    status: 'VALIDATED',
    validatedBy: description,
    createdAt: new Date().toISOString()
  });

  return {
    success: true,
    entryId,
    availableCredits: updated.availableCredits
  };
}

/**
 * Remboursement de crédit sur un compte utilisateur, validé exclusivement par le Fondateur Suprême.
 */
export function refundCredits(
  userId: string,
  amount: number,
  relatedEntityId: string,
  reason: string,
  validatorEmailOrName: string
): { success: boolean; error?: string; entryId?: string; availableCredits?: number } {
  const isFounder = validatorEmailOrName === SUPER_FOUNDER_EMAIL || validatorEmailOrName.includes('Fondateur');
  if (!isFounder) {
    return { success: false, error: 'Seul le Fondateur Suprême est habilité à émettre un remboursement de crédit.' };
  }
  if (amount <= 0) {
    return { success: false, error: 'Le montant de remboursement doit être strictement supérieur à zéro.' };
  }

  const account = getCreditAccount(userId);
  const newAvailable = account.availableCredits + amount;
  const updated = syncCreditAccountAndWallet(userId, newAvailable);

  const entryId = `cld_ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  appendCreditLedgerEntry({
    id: entryId,
    userId,
    type: 'REFUND',
    amount,
    currency: 'XOF',
    relatedEntityId,
    status: 'VALIDATED',
    validatedBy: validatorEmailOrName,
    createdAt: new Date().toISOString()
  });

  return {
    success: true,
    entryId,
    availableCredits: updated.availableCredits
  };
}

/**
 * Retourne les écritures comptables du Grand Livre pour un citoyen.
 */
export function getCreditLedger(userId: string): CreditLedgerEntry[] {
  try {
    const raw = localStorage.getItem(CREDIT_LEDGER_KEY);
    const entries: CreditLedgerEntry[] = raw ? JSON.parse(raw) : [];
    return entries.filter(e => e.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (e) {
    console.error('Failed to get credit ledger', e);
    return [];
  }
}

/**
 * Retourne l'ensemble des écritures comptables du Grand Livre pour audit Fondateur (THE THRONE).
 */
export function getAllCreditLedger(): CreditLedgerEntry[] {
  try {
    const raw = localStorage.getItem(CREDIT_LEDGER_KEY);
    const entries: CreditLedgerEntry[] = raw ? JSON.parse(raw) : [];
    return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

// ====================================================
// INTÉGRATION FIRESTORE (SOURCE DE VÉRITÉ SOUVERAINE)
// ====================================================

export const FIRESTORE_COLLECTIONS = {
  CREDIT_ACCOUNTS: 'creditAccounts',
  CREDIT_LEDGER: 'creditLedger',
  CREDIT_TOPUPS: 'creditTopups'
} as const;

/**
 * Récupère le compte de crédit d'un citoyen depuis Firestore (source de vérité).
 * Met à jour le cache local pour l'accès immédiat et la résilience hors-ligne.
 */
export async function getCreditAccountFromFirestore(userId: string): Promise<AfriSOSCreditAccount | null> {
  if (!isFirestore(db)) {
    return getCreditAccount(userId);
  }

  try {
    const accountRef = doc(db, FIRESTORE_COLLECTIONS.CREDIT_ACCOUNTS, userId);
    const snap = await getDoc(accountRef);

    if (snap.exists()) {
      const data = snap.data() as AfriSOSCreditAccount;
      // Synchronisation du cache local avec la source de vérité Firestore
      syncCreditAccountAndWallet(userId, data.availableCredits, data.heldCredits);
      return data;
    }

    // Le compte n'existe pas encore dans Firestore : on retourne null (pas d'injection de crédit arbitraire)
    return null;
  } catch (error) {
    console.warn('[AfriSOS Firestore Credit] Erreur lors de la lecture du compte:', error);
    // Fallback gracieux sur le cache local pour résilience réseau
    return getCreditAccount(userId);
  }
}

/**
 * Récupère l'historique officiel des mouvements depuis le Grand Livre Firestore.
 */
export async function getCreditHistoryFromFirestore(userId: string): Promise<CreditLedgerEntry[]> {
  if (!isFirestore(db)) {
    return getCreditLedger(userId);
  }

  try {
    const ledgerRef = collection(db, FIRESTORE_COLLECTIONS.CREDIT_LEDGER);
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
    console.warn('[AfriSOS Firestore Credit] Erreur lecture Grand Livre Firestore:', error);
    return getCreditLedger(userId);
  }
}

/**
 * Crée une demande officielle de recharge dans Firestore (/creditTopups/{topupId}).
 * Idempotence stricte : vérifie qu'aucun topup n'existe déjà avec cette référence opérateur.
 */
export async function createTopupRequestInFirestore(
  userId: string,
  amount: number,
  method: PaymentMethodType,
  phoneNumber: string,
  operatorReference: string,
  userName?: string
): Promise<{ success: boolean; error?: string; topupId?: string }> {
  if (amount <= 0) {
    return { success: false, error: 'Le montant de recharge doit être strictement supérieur à zéro.' };
  }
  if (!operatorReference || !operatorReference.trim()) {
    return { success: false, error: 'La référence de transaction Mobile Money est obligatoire.' };
  }

  const normalizedRef = operatorReference.trim().toUpperCase();

  // Contrôle d'idempotence local immédiat
  if (isOperatorReferenceProcessed(normalizedRef)) {
    return { success: false, error: 'Cette référence opérateur a déjà été créditée. Double recharge interdite.' };
  }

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
    operatorReference: normalizedRef,
    status: 'PENDING',
    createdAt: now
  };

  // Sauvegarde miroir locale pour continuité immédiate
  createDepositRequest(
    userId,
    newTopup.userName || 'Citoyen AfriSOS',
    amount,
    method,
    phoneNumber,
    normalizedRef
  );

  if (isFirestore(db)) {
    try {
      // Vérification d'idempotence dans Firestore sur la collection creditTopups
      const checkQuery = query(
        collection(db, FIRESTORE_COLLECTIONS.CREDIT_TOPUPS),
        where('operatorReference', '==', normalizedRef)
      );
      const existingSnap = await getDocs(checkQuery);

      if (!existingSnap.empty) {
        return { 
          success: false, 
          error: 'Cette référence Mobile Money a déjà été soumise dans le système. Double recharge interdite.' 
        };
      }

      await setDoc(doc(db, FIRESTORE_COLLECTIONS.CREDIT_TOPUPS, topupId), newTopup);
      return { success: true, topupId };
    } catch (error) {
      console.warn('[AfriSOS Firestore Credit] Écriture Firestore différée (mode local actif):', error);
      return { success: true, topupId };
    }
  }

  return { success: true, topupId };
}

/**
 * Vérifie le statut d'une demande de recharge dans Firestore (/creditTopups/{topupId}).
 */
export async function checkTopupStatusInFirestore(
  topupId: string
): Promise<{ success: boolean; status?: 'PENDING' | 'VALIDATED' | 'REJECTED'; topup?: CreditTopupRequest; error?: string }> {
  if (!isFirestore(db)) {
    const raw = localStorage.getItem(DEPOSIT_REQUESTS_KEY);
    const list: DepositRequest[] = raw ? JSON.parse(raw) : [];
    const found = list.find(r => r.requestId === topupId);
    if (!found) return { success: false, error: 'Demande de recharge introuvable.' };
    return { 
      success: true, 
      status: found.status === 'COMPLETED' ? 'VALIDATED' : found.status === 'REJECTED' ? 'REJECTED' : 'PENDING' 
    };
  }

  try {
    const topupRef = doc(db, FIRESTORE_COLLECTIONS.CREDIT_TOPUPS, topupId);
    const snap = await getDoc(topupRef);

    if (!snap.exists()) {
      return { success: false, error: 'Demande de recharge introuvable dans Firestore.' };
    }

    const data = snap.data() as CreditTopupRequest;
    return { success: true, status: data.status, topup: data };
  } catch (error) {
    return { success: false, error: 'Erreur de connexion à Firestore.' };
  }
}

/**
 * Validation atomique et souveraine d'une recharge dans Firestore via une transaction.
 * Seul le Fondateur (jhs.kmj7@gmail.com) peut exécuter cette transaction.
 * Garantit l'idempotence, l'écriture dans le Grand Livre et l'incrémentation de availableCredits.
 */
export async function validateTopupInFirestore(
  topupId: string,
  validatorEmail: string
): Promise<{ success: boolean; error?: string; creditAccount?: AfriSOSCreditAccount }> {
  const isFounder = validatorEmail === SUPER_FOUNDER_EMAIL || validatorEmail.includes('Fondateur');
  if (!isFounder) {
    return { success: false, error: 'Opération rejetée : Seul le Fondateur Suprême peut valider les recharges.' };
  }

  if (!isFirestore(db)) {
    return validateTopup(topupId, validatorEmail);
  }

  try {
    const result = await runTransaction(db, async (tx) => {
      const topupRef = doc(db, FIRESTORE_COLLECTIONS.CREDIT_TOPUPS, topupId);
      const topupSnap = await tx.get(topupRef);

      if (!topupSnap.exists()) {
        throw new Error('Demande de recharge introuvable.');
      }

      const topup = topupSnap.data() as CreditTopupRequest;
      if (topup.status !== 'PENDING') {
        throw new Error('Cette recharge a déjà été traitée.');
      }

      // Idempotence opérateur
      if (isOperatorReferenceProcessed(topup.operatorReference)) {
        throw new Error('Cette référence opérateur a déjà été validée. Double crédit refusé.');
      }

      const accountRef = doc(db, FIRESTORE_COLLECTIONS.CREDIT_ACCOUNTS, topup.userId);
      const accountSnap = await tx.get(accountRef);

      const now = new Date().toISOString();
      const currentAvailable = accountSnap.exists() ? (accountSnap.data().availableCredits || 0) : 0;
      const currentHeld = accountSnap.exists() ? (accountSnap.data().heldCredits || 0) : 0;
      const newAvailable = currentAvailable + topup.amount;

      const updatedAccount: AfriSOSCreditAccount = {
        userId: topup.userId,
        availableCredits: newAvailable,
        heldCredits: currentHeld,
        currency: 'XOF',
        lastRechargeAt: now,
        updatedAt: now
      };

      const ledgerId = `cld_top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const ledgerEntry: CreditLedgerEntry = {
        id: ledgerId,
        userId: topup.userId,
        type: 'TOPUP',
        amount: topup.amount,
        currency: 'XOF',
        relatedEntityId: topupId,
        operatorReference: topup.operatorReference,
        status: 'VALIDATED',
        validatedBy: validatorEmail,
        createdAt: now
      };

      // 1. Mise à jour statut topup
      tx.update(topupRef, {
        status: 'VALIDATED',
        validatedAt: now,
        validatedBy: validatorEmail
      });

      // 2. Écriture immuable dans le Grand Livre
      tx.set(doc(db, FIRESTORE_COLLECTIONS.CREDIT_LEDGER, ledgerId), ledgerEntry);

      // 3. Mise à jour souveraine du compte de crédit
      tx.set(accountRef, updatedAccount);

      return { updatedAccount, operatorReference: topup.operatorReference };
    });

    // Synchronisation locale miroir
    if (result.operatorReference) {
      markOperatorReferenceProcessed(result.operatorReference);
    }
    syncCreditAccountAndWallet(result.updatedAccount.userId, result.updatedAccount.availableCredits, result.updatedAccount.heldCredits);

    return { success: true, creditAccount: result.updatedAccount };
  } catch (error: any) {
    console.error('[AfriSOS Firestore Credit] Échec de la transaction de validation:', error);
    return { success: false, error: error.message || 'Échec de la validation transactionnelle.' };
  }
}
