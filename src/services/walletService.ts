import { Wallet, WalletTransaction, DepositRequest, WithdrawalRequest, PaymentMethodType, ServiceCatalogItem, PurchasedService, SubscriptionPlanId } from '../types';
import { SERVICES_CATALOG } from '../config/servicesCatalog';
import { getStoredUserPlan, upgradePlan } from './businessService';

const WALLET_KEY = 'afrisos_wallet_v1';
const TRANSACTIONS_KEY = 'afrisos_transactions_v1';
const DEPOSIT_REQUESTS_KEY = 'afrisos_deposit_requests_v1';
const WITHDRAWAL_REQUESTS_KEY = 'afrisos_withdrawal_requests_v1';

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
      // Crediter wallet + create transaction
      const wallet = getOrCreateWallet(req.userId);
      const newBalance = wallet.balance + req.amount;
      updateWalletBalance(req.userId, newBalance);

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
  const wallet = getOrCreateWallet(userId);
  if (wallet.balance < amount) {
    return { success: false, error: 'Solde insuffisant dans votre Wallet AfriSOS.' };
  }

  const newBalance = wallet.balance - amount;
  updateWalletBalance(userId, newBalance);

  try {
    const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
    const txs: WalletTransaction[] = txRaw ? JSON.parse(txRaw) : [];
    txs.push({
      id: `tx_${Date.now()}`,
      walletId: wallet.id,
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
  const wallet = getOrCreateWallet(userId);

  if (wallet.balance < officialPrice) {
    const missingAmount = officialPrice - wallet.balance;
    return { 
      success: false, 
      error: `Solde insuffisant. Il vous manque ${missingAmount.toLocaleString('fr-FR')} FCFA. Veuillez recharger votre Wallet AfriSOS.` 
    };
  }

  // 5. Atomic transaction execution
  const newBalance = wallet.balance - officialPrice;
  
  try {
    // Deduct wallet balance
    updateWalletBalance(userId, newBalance);

    // Save transaction to ledger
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
      newBalance,
    };
  } catch (e) {
    console.error('Atomic purchase execution failed', e);
    // Rollback balance if crashed before saving
    updateWalletBalance(userId, wallet.balance);
    return { success: false, error: 'Une erreur interne est survenue durant la validation de l\'achat.' };
  }
}
