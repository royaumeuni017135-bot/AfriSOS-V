import { auth } from '../config/firebase';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';
import {
  SecurityPackConfig,
  SecuritySettingsConfig,
  SecurityPackEntitlement,
  DEFAULT_SECURITY_PACKS,
  DEFAULT_SECURITY_SETTINGS,
  getSecurityPackEffectivePriceXof
} from '../config/securityPacks';

export { getSecurityPackEffectivePriceXof };

export interface SecurityPacksResponse {
  packs: SecurityPackConfig[];
  settings: SecuritySettingsConfig;
}

export interface MySecurityPlanResponse {
  entitlement: SecurityPackEntitlement | null;
  effective: {
    plan: 'free' | 'pack';
    dailySosSmsLimit: number;
    maxAutoContacts: number;
  };
  usedToday: number;
  trial?: {
    available: boolean;
    enabled: boolean;
    days: number;
    alreadyUsed: boolean;
    isActive: boolean;
  };
}

export type SecurityPackPurchaseStatus =
  | 'SUCCESS'
  | 'PRICE_CHANGED'
  | 'INSUFFICIENT_BALANCE'
  | 'ERROR';

export interface SecurityPackPurchaseResult {
  status: SecurityPackPurchaseStatus;
  success: boolean;
  message?: string;
  error?: string;
  serverPriceXof?: number;
  newXofBalance?: number;
  entitlement?: SecurityPackEntitlement;
  idempotencyKey: string;
}

let pendingPurchaseAttempt: {
  packId: string;
  expectedPriceXof: number;
  idempotencyKey: string;
  customKey?: string;
} | null = null;

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `secpack_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function resetSecurityPackPurchaseAttempt(): void {
  pendingPurchaseAttempt = null;
}

async function getFirebaseIdToken(): Promise<string> {
  const currentUser = auth?.currentUser;
  if (!currentUser || typeof currentUser.getIdToken !== 'function') {
    throw new Error('Veuillez vous connecter pour accéder au Pack Sécurité.');
  }
  return currentUser.getIdToken();
}

export async function getPacks(): Promise<SecurityPacksResponse> {
  const res = await fetch('/api/security-packs');
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Impossible de charger les Packs Sécurité.');
  }
  const packs: SecurityPackConfig[] = Array.isArray(data.packs)
    ? data.packs
    : DEFAULT_SECURITY_PACKS;
  const settings: SecuritySettingsConfig = data.settings
    ? {
        freeDailySosSmsLimit: Number(
          data.settings.freeDailySosSmsLimit ?? DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit
        ),
        freeMaxAutoContacts: Number(
          data.settings.freeMaxAutoContacts ?? DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts
        ),
        trialEnabled: data.settings.trialEnabled === true,
        trialDays: Number(data.settings.trialDays) || undefined,
        trialCampaignId: data.settings.trialCampaignId,
        updatedAt: data.settings.updatedAt,
        updatedBy: data.settings.updatedBy
      }
    : DEFAULT_SECURITY_SETTINGS;

  return { packs, settings };
}

export async function getMyPlan(): Promise<MySecurityPlanResponse> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/security-packs/me', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${idToken}`
    }
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Impossible de récupérer votre offre de sécurité actuelle.');
  }
  return {
    entitlement: data.entitlement || null,
    effective: data.effective || {
      plan: 'free',
      dailySosSmsLimit: DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
      maxAutoContacts: DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts
    },
    usedToday: Number(data.usedToday || 0),
    trial: data.trial || undefined
  };
}

export interface StartTrialResult {
  success: boolean;
  message?: string;
  error?: string;
  entitlement?: SecurityPackEntitlement;
}

/** Démarre l'essai gratuit (une seule fois par utilisateur et par campagne). */
export async function startFreeTrial(): Promise<StartTrialResult> {
  if (!assertEmailVerifiedForAction()) {
    return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }
  try {
    const idToken = await getFirebaseIdToken();
    const res = await fetch('/api/security-packs/trial/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || "Impossible d'activer l'essai gratuit." };
    }
    return { success: true, message: data.message, entitlement: data.entitlement };
  } catch (err: any) {
    return { success: false, error: err?.message || "Erreur réseau lors de l'activation de l'essai." };
  }
}

export async function purchasePack(
  packId: string,
  expectedPriceXof: number,
  customSms?: { smsCount: number; days: number }
): Promise<SecurityPackPurchaseResult> {
  if (!assertEmailVerifiedForAction()) {
    return {
      status: 'ERROR',
      success: false,
      error: UNVERIFIED_EMAIL_ACTION_MESSAGE,
      idempotencyKey: generateIdempotencyKey()
    };
  }
  if (
    !pendingPurchaseAttempt ||
    pendingPurchaseAttempt.packId !== packId ||
    pendingPurchaseAttempt.expectedPriceXof !== expectedPriceXof ||
    pendingPurchaseAttempt.customKey !== (customSms ? `${customSms.smsCount}/${customSms.days}` : undefined)
  ) {
    pendingPurchaseAttempt = {
      packId,
      expectedPriceXof,
      idempotencyKey: generateIdempotencyKey(),
      customKey: customSms ? `${customSms.smsCount}/${customSms.days}` : undefined
    };
  }

  const idempotencyKey = pendingPurchaseAttempt.idempotencyKey;

  try {
    const idToken = await getFirebaseIdToken();
    const res = await fetch('/api/security-packs/purchase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({
        packId,
        expectedPriceXof,
        idempotencyKey,
        ...(customSms ? { customSms } : {})
      })
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 409) {
      pendingPurchaseAttempt = null;
      return {
        status: 'PRICE_CHANGED',
        success: false,
        error: data?.error || 'Le tarif de ce pack a été modifié. Veuillez vérifier le nouveau prix.',
        serverPriceXof: typeof data?.serverPriceXof === 'number' ? data.serverPriceXof : undefined,
        idempotencyKey
      };
    }

    if (res.status === 400 && /insuffisant/i.test(String(data?.error || ''))) {
      pendingPurchaseAttempt = null;
      return {
        status: 'INSUFFICIENT_BALANCE',
        success: false,
        error: data?.error || 'Solde XOF insuffisant dans votre portefeuille AfriSOS.',
        idempotencyKey
      };
    }

    if (!res.ok || !data?.success) {
      if (res.status >= 400 && res.status < 500) {
        pendingPurchaseAttempt = null;
      }
      return {
        status: 'ERROR',
        success: false,
        error: data?.error || 'Échec de l\'activation du Pack Sécurité.',
        idempotencyKey
      };
    }

    pendingPurchaseAttempt = null;
    return {
      status: 'SUCCESS',
      success: true,
      message: data.message || 'Pack Sécurité activé avec succès !',
      newXofBalance: typeof data.newXofBalance === 'number' ? data.newXofBalance : undefined,
      entitlement: data.entitlement,
      idempotencyKey
    };
  } catch (err: any) {
    // En cas d'erreur réseau, on conserve pendingPurchaseAttempt pour réutiliser la même idempotencyKey si l'utilisateur retente
    return {
      status: 'ERROR',
      success: false,
      error: err?.message || 'Erreur réseau lors de l\'achat du Pack Sécurité.',
      idempotencyKey
    };
  }
}

export interface PackCheckoutResult {
  ok: boolean;
  orderId?: string;
  checkoutUrl?: string;
  amountXof?: number;
  error?: string;
  priceChanged?: boolean;
}

/** Démarre le paiement direct (Mobile Money via SasPay) d'un Pack Sécurité. Le prix final est recalculé par le serveur. */
export async function startPackCheckout(
  packId: string,
  expectedPriceXof: number,
  customSms?: { smsCount: number; days: number },
  giftToEmail?: string
): Promise<PackCheckoutResult> {
  try {
    const idToken = await getFirebaseIdToken();
    const res = await fetch('/api/saspay/pack-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ packId, expectedPriceXof, customSms, giftToEmail: giftToEmail || undefined })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.checkoutUrl) {
      return { ok: true, orderId: String(data.orderId), checkoutUrl: String(data.checkoutUrl), amountXof: Number(data.amountXof) || undefined };
    }
    return { ok: false, error: data?.error || data?.message || "Le paiement n'a pas pu démarrer.", priceChanged: res.status === 409 };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Erreur réseau.' };
  }
}

/** Demande au serveur si la commande SasPay est payée (le pack s'active alors tout seul). */
export async function confirmPackPayment(orderId: string): Promise<'PAID' | 'PENDING' | 'UNKNOWN'> {
  try {
    const idToken = await getFirebaseIdToken();
    const res = await fetch('/api/saspay/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ orderId })
    });
    const data = await res.json().catch(() => ({}));
    return data?.state === 'PAID' ? 'PAID' : data?.state === 'PENDING' ? 'PENDING' : 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}
