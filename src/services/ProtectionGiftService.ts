import { auth } from '../config/firebase';

/** Cadeau de protection : appels au serveur (le code n'est jamais stocké sur l'appareil). */
export interface GiftSummary {
  id: string;
  kind: 'tokens' | 'family_plan';
  tokens: number | null;
  plan: string | null;
  months: number | null;
  status: 'ACTIVE' | 'REDEEMED' | 'CANCELLED';
  createdAt: string;
  expiresAt: string;
}

async function call(method: 'GET' | 'POST', url: string, body?: unknown): Promise<any> {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: method === 'POST' ? JSON.stringify(body || {}) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || 'Une erreur est survenue. Réessaie.');
  return data;
}

export const ProtectionGiftService = {
  createTokenGift: (tokens: number): Promise<{ code: string; giftId: string; tokens: number; expiresAt: string; balanceAfter: number }> =>
    call('POST', '/api/gifts/tokens/create', { tokens }),
  redeem: (code: string): Promise<{ kind: 'tokens' | 'family_plan'; message: string }> => call('POST', '/api/gifts/redeem', { code }),
  mine: async (): Promise<GiftSummary[]> => (await call('GET', '/api/gifts/mine')).gifts || [],
  cancel: (giftId: string): Promise<{ refunded: number }> => call('POST', '/api/gifts/cancel', { giftId }),
  founderCreateFamily: (plan: string, months: number, note?: string): Promise<{ code: string }> =>
    call('POST', '/api/founder/gifts/family/create', { plan, months, note }),
  founderListFamily: async (): Promise<Array<{ id: string; plan: string; months: number; note: string | null; status: string; createdAt: string; expiresAt: string }>> =>
    (await call('GET', '/api/founder/gifts/family/list')).gifts || []
};

/** Message prêt à partager (WhatsApp, SMS…) */
export function giftShareText(code: string, what: string): string {
  return `🎁 Je t'offre ${what} sur AfriSOS pour ta protection. Ton code cadeau : ${code}\nDans l'application : Boutique → « J'ai un code cadeau ».`;
}
