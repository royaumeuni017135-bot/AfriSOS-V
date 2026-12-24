import { getAuth } from 'firebase/auth';

export async function api<T = any>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: any): Promise<T> {
  const user = getAuth().currentUser;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || 'Service indisponible pour le moment.');
  return data as T;
}

export const CommunityService = {
  myReferral: () => api<{ code: string; count: number; reward?: { tokensReferrer: number; tokensReferee: number } }>('POST', '/api/referral/my-code'),
  redeemReferral: (code: string) => api<{ success: boolean; welcomeTokens?: number }>('POST', '/api/referral/redeem', { code }),
  referralStatus: () => api<{ success: boolean; redeemed: boolean; welcomeTokens: number; referrerTokens: number }>('GET', '/api/referral/status'),
  groups: () => api<{ groups: Array<{ id: string; name: string; city: string; memberCount: number; joinCode?: string; isOwner: boolean }> }>('GET', '/api/neighborhood/groups'),
  createGroup: (name: string, city: string) => api<{ id: string; joinCode: string }>('POST', '/api/neighborhood/groups', { name, city }),
  joinGroup: (code: string) => api<{ id: string }>('POST', '/api/neighborhood/join', { code }),
  leaveGroup: (id: string) => api('POST', `/api/neighborhood/${id}/leave`),
  messages: (id: string) => api<{ messages: Array<{ id: string; pseudo: string; text: string; createdAt: string; mine: boolean }> }>('GET', `/api/neighborhood/${id}/messages`),
  reportMessage: (id: string, msgId: string, reason?: string) => api('POST', `/api/neighborhood/${id}/messages/${msgId}/report`, { reason }),
  deleteMessage: (id: string, msgId: string) => api('DELETE', `/api/neighborhood/${id}/messages/${msgId}`),
  postMessage: (id: string, text: string) => api('POST', `/api/neighborhood/${id}/messages`, { text }),
  transparency: () => api<{ generatedAt: string; totals: { incidents: number; resolved: number; publications: number }; resolved: Array<{ id: string; title: string; type: string; zone: string; resolvedAt: string }> }>('GET', '/api/transparency/summary'),
  referralSettings: () => api<{ tokensReferrer: number; tokensReferee: number; autoRewards: boolean; maxRewardedPerReferrer: number }>('GET', '/api/founder/referral/settings'),
  saveReferralSettings: (tokensReferrer: number, tokensReferee: number, autoRewards?: boolean, maxRewardedPerReferrer?: number) => api<{ tokensReferrer: number; tokensReferee: number; autoRewards: boolean; maxRewardedPerReferrer: number }>('POST', '/api/founder/referral/settings', { tokensReferrer, tokensReferee, autoRewards, maxRewardedPerReferrer }),
  referralPending: () => api<{ settings: { tokensReferrer: number; tokensReferee: number; autoRewards?: boolean; maxRewardedPerReferrer?: number }; items: Array<{ refereeUid: string; refereeName: string; referrerName: string; code: string; redeemedAt: string | null; emailVerified: boolean; hasAction: boolean; eligible: boolean }> }>('GET', '/api/founder/referral/pending'),
  rewardReferral: (refereeUid: string) => api<{ success: boolean }>('POST', '/api/founder/referral/reward', { refereeUid }),
  founderStats: () => api<{ referrals: number; referralsRewardPending: number; neighborhoodGroups: number; neighborhoodReportsPending: number }>('GET', '/api/founder/community-stats')
};

export interface LiveConnectionRow {
  uid: string; name: string; email: string; phone: string; role: string;
  createdAt: string | null; lastLoginAt: string | null; lastSeenAt: string | null; online: boolean; reason?: string;
}
export interface LiveConnectionsData {
  tracking: boolean; generatedAt: string;
  online: LiveConnectionRow[]; recentSignups: LiveConnectionRow[]; lastLogins: LiveConnectionRow[]; removed: LiveConnectionRow[];
}
export const PresenceService = {
  ping: (start = false) => api<{ tracking: boolean }>('POST', '/api/presence/ping', { start }),
  founderConnections: () => api<LiveConnectionsData>('GET', '/api/founder/connections')
};

export interface CommunicationItem { id: string; category: 'alert' | 'news' | 'service' | 'safety'; title: string; message: string; publishAt: string; personal?: boolean; kind?: string; }
export interface CampaignTier { target: number; tokens: number; }
export interface CampaignInput { name: string; description: string; startsAt: string; endsAt: string; tiers: CampaignTier[]; tokenBudget: number; preAnnounceDays: number; }
export interface CampaignRow extends CampaignInput { id: string; status: 'DRAFT' | 'LAUNCHED' | 'PAUSED' | 'ENDED'; tokensGranted: number; endedReason?: string; }
export interface CurrentCampaign { id: string; name: string; description: string; startsAt: string; endsAt: string; started: boolean; tiers: CampaignTier[]; myCount: number; reached: number[]; }

export const CommunicationsService = {
  list: () => api<{ items: CommunicationItem[]; unread: number; lastSeenAt: string }>('GET', '/api/communications'),
  markSeen: () => api<{ success: boolean }>('POST', '/api/communications/seen'),
  founderList: () => api<{ items: CommunicationItem[] }>('GET', '/api/founder/communications'),
  founderPublish: (title: string, message: string, category: string, publishAt?: string) => api<{ id: string }>('POST', '/api/founder/communications', { title, message, category, publishAt }),
  founderDelete: (id: string) => api<{ success: boolean }>('DELETE', `/api/founder/communications/${id}`)
};

export const SentinelInviteService = {
  status: () => api<{ status: 'none' | 'invited' | 'accepted' | 'declined' }>('GET', '/api/sentinel/invitation'),
  check: () => api<{ created: boolean; status: string }>('POST', '/api/sentinel/invitation/check', {}),
  respond: (answer: 'accept' | 'decline') => api<{ status: string }>('POST', '/api/sentinel/invitation/respond', { answer })
};

export const CampaignService = {
  current: () => api<{ campaign: CurrentCampaign | null }>('GET', '/api/campaigns/current'),
  founderList: () => api<{ moduleActive: boolean; items: CampaignRow[] }>('GET', '/api/founder/campaigns'),
  founderCreate: (input: CampaignInput) => api<{ id: string }>('POST', '/api/founder/campaigns', input),
  founderSetStatus: (id: string, status: string) => api<{ success: boolean }>('POST', `/api/founder/campaigns/${id}/status`, { status }),
  founderDelete: (id: string) => api<{ success: boolean }>('DELETE', `/api/founder/campaigns/${id}`)
};

import type { StyleItem } from '../shared/styleShop';
export const ShopPerkService = {
  get: () => api<{ remaining: number; percent: number }>('GET', '/api/shop/first-purchase-perk')
};
export const StyleService = {
  catalog: () => api<{ items: Array<StyleItem & { edition?: { maxQuantity: number | null; endsAt: string | null; remaining: number | null } | null }>; owned: string[]; equipped: Record<string, string | null>; balance: number }>('GET', '/api/style/catalog'),
  purchase: (itemId: string, expectedPrice: number) => api<{ balance: number }>('POST', '/api/style/purchase', { itemId, expectedPrice }),
  equip: (kind: string, itemId: string | null) => api<{ success: boolean }>('POST', '/api/style/equip', { kind, itemId }),
  founderWallpaper: (itemId: string | null) => api<{ success: boolean }>('POST', '/api/founder/wallpaper', { itemId }),
  founderSettings: () => api<{ priceOverrides: Record<string, number>; disabled: string[]; editions: Record<string, { maxQuantity?: number; endsAt?: string }> }>('GET', '/api/founder/style/settings'),
  founderSaveSettings: (priceOverrides: Record<string, number>, disabled: string[], editions: Record<string, { maxQuantity?: number; endsAt?: string }>) => api<{ success: boolean }>('POST', '/api/founder/style/settings', { priceOverrides, disabled, editions }),
  founderStats: () => api<{ items: Array<{ itemId: string; sold: number; tokensSpent: number; lastSoldAt: string | null }>; totalSold: number; totalTokens: number }>('GET', '/api/founder/style/stats')
};

export const WheelService = {
  state: () => api<{ cost: number; dailyLimit: number; freeDaily: number; usedToday: number; balance: number; tosAccepted: boolean; blocked: boolean; prizes: Array<{ id: string; label: string; emoji: string; type: string }> }>('GET', '/api/wheel/state'),
  acceptTos: () => api<{ success: boolean }>('POST', '/api/wheel/accept-tos', { agree: true }),
  spin: (expectedCost: number, founderForce?: { prizeId: string; code: string }) => api<{ prize: { id: string; label: string; emoji: string }; won: number; styleName: string | null; balance: number; usedToday: number; dailyLimit: number }>('POST', '/api/wheel/spin', founderForce ? { expectedCost, founderForce } : { expectedCost }),
  founderRestore: (code: string, preview: boolean) => api<{ preview: boolean; winTotal: number; stakeTotal: number; styleItems: number; avatars: number; spins: number; newBalance?: number }>('POST', '/api/founder/wheel/restore', { code, preview }),
  founderSettings: () => api<{ cost: number; dailyLimit: number; freeDaily: number; weights: Record<string, number> }>('GET', '/api/founder/wheel/settings'),
  founderSaveSettings: (cost: number, dailyLimit: number, freeDaily: number, weights: Record<string, number>) => api<{ expectedReturn: number }>('POST', '/api/founder/wheel/settings', { cost, dailyLimit, freeDaily, weights }),
  founderStats: () => api<{ spins: number; freeSpins: number; tokensIn: number; tokensOut: number; styleWins: number; byPrize: Record<string, number>; recentWins: Array<{ label: string; tokens: number; createdAt: string }> }>('GET', '/api/founder/wheel/stats')
};

export const FounderTestTokensService = {
  status: () => api<{ codeSet: boolean; max: number }>('GET', '/api/founder/test-tokens/status'),
  setCode: (code: string, oldCode?: string) => api<{ success: boolean }>('POST', '/api/founder/test-tokens/set-code', { code, oldCode }),
  credit: (amount: number, code: string) => api<{ amount: number; newBalance: number }>('POST', '/api/founder/test-tokens/credit', { amount, code }),
  reset: (code: string) => api<{ removed: number; newBalance: number }>('POST', '/api/founder/test-tokens/reset', { code })
};
