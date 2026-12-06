import { getAuth } from 'firebase/auth';

export interface EldersState {
  packActive: boolean;
  asElder: { buyerName: string; consent: boolean; deadlineHour: number | null; lastCheckinAt: string | null } | null;
  asBuyer: Array<{ elderUid: string; elderName: string; consent: boolean; active: boolean; deadlineHour: number | null; lastCheckinAt: string | null }>;
}

async function call(path: string, body?: unknown): Promise<{ ok: boolean; data: any }> {
  const user = getAuth().currentUser;
  if (!user) return { ok: false, data: { error: 'Veuillez vous connecter.' } };
  const idToken = await user.getIdToken();
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && data?.success !== false, data };
}

export const EldersService = {
  async mine(): Promise<EldersState | null> {
    const r = await call('/api/elders/mine');
    return r.ok ? (r.data as EldersState) : null;
  },
  async invite(circleId: string, elderUid: string) { return call('/api/elders/invite', { circleId, elderUid }); },
  async respond(accept: boolean, deadlineHour?: number) { return call('/api/elders/respond', { accept, deadlineHour }); },
  async checkin() { return call('/api/elders/checkin', {}); },
  async stop(elderUid?: string) { return call('/api/elders/stop', { elderUid }); }
};
