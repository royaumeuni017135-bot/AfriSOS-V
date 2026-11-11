import { getAuth } from 'firebase/auth';

async function api<T = any>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: any): Promise<T> {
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
  redeemReferral: (code: string) => api('POST', '/api/referral/redeem', { code }),
  groups: () => api<{ groups: Array<{ id: string; name: string; city: string; memberCount: number; joinCode?: string; isOwner: boolean }> }>('GET', '/api/neighborhood/groups'),
  createGroup: (name: string, city: string) => api<{ id: string; joinCode: string }>('POST', '/api/neighborhood/groups', { name, city }),
  joinGroup: (code: string) => api<{ id: string }>('POST', '/api/neighborhood/join', { code }),
  leaveGroup: (id: string) => api('POST', `/api/neighborhood/${id}/leave`),
  messages: (id: string) => api<{ messages: Array<{ id: string; pseudo: string; text: string; createdAt: string; mine: boolean }> }>('GET', `/api/neighborhood/${id}/messages`),
  reportMessage: (id: string, msgId: string, reason?: string) => api('POST', `/api/neighborhood/${id}/messages/${msgId}/report`, { reason }),
  deleteMessage: (id: string, msgId: string) => api('DELETE', `/api/neighborhood/${id}/messages/${msgId}`),
  postMessage: (id: string, text: string) => api('POST', `/api/neighborhood/${id}/messages`, { text }),
  transparency: () => api<{ generatedAt: string; totals: { incidents: number; resolved: number; publications: number }; resolved: Array<{ id: string; title: string; type: string; zone: string; resolvedAt: string }> }>('GET', '/api/transparency/summary'),
  referralSettings: () => api<{ tokensReferrer: number; tokensReferee: number }>('GET', '/api/founder/referral/settings'),
  saveReferralSettings: (tokensReferrer: number, tokensReferee: number) => api<{ tokensReferrer: number; tokensReferee: number }>('POST', '/api/founder/referral/settings', { tokensReferrer, tokensReferee }),
  referralPending: () => api<{ settings: { tokensReferrer: number; tokensReferee: number }; items: Array<{ refereeUid: string; refereeName: string; referrerName: string; code: string; redeemedAt: string | null; emailVerified: boolean; hasAction: boolean; eligible: boolean }> }>('GET', '/api/founder/referral/pending'),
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
