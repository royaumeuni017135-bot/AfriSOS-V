import { auth } from '../config/firebase';

export interface GateRiddle { id: string; text: string }
export interface GateStatus {
  armed: boolean;
  configured: boolean;
  setupOpen: boolean;
  passed: boolean;
  trapped: boolean;
  chosenId?: string | null;
  riddles: GateRiddle[];
  codeStep?: CodeStep;
}
export interface CodeStep { kind: 'chars8' | 'digits10'; hint?: string }

// Tiré au hasard à chaque ouverture de l'application : fermer puis rouvrir l'application redemande l'énigme.
const LAUNCH_ID: string = (typeof crypto !== 'undefined' && (crypto as any).randomUUID) ? (crypto as any).randomUUID() : `l${Date.now()}${Math.random().toString(36).slice(2)}`;

async function call(path: string, method: 'GET' | 'POST', body?: any): Promise<{ status: number; data: any }> {
  const token = await auth?.currentUser?.getIdToken();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-gate-launch': LAUNCH_ID, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

export const FounderGateService = {
  async status(): Promise<GateStatus | null> {
    try {
      const { status, data } = await call('/api/founder-gate/status', 'GET');
      if (status !== 200) return null;
      return data as GateStatus;
    } catch {
      return null;
    }
  },
  async lock(clearTrap = false): Promise<void> {
    try { await call('/api/founder-gate/lock', 'POST', clearTrap ? { clearTrap: true } : {}); } catch { /* sans gravité */ }
  },
  async choose(riddleId: string): Promise<GateRiddle | null> {
    try {
      const { data } = await call('/api/founder-gate/choose', 'POST', { riddleId });
      return data?.riddle || null;
    } catch {
      return null;
    }
  },
  async attempt(answer: string): Promise<{ ok: boolean; trap?: boolean; error?: string; remaining?: number; next?: 'code'; codeStep?: CodeStep }> {
    try {
      const { data } = await call('/api/founder-gate/attempt', 'POST', { answer });
      return data;
    } catch {
      return { ok: false, error: 'Connexion impossible. Réessaie.' };
    }
  },
  async code(code: string): Promise<{ ok: boolean; trap?: boolean; expired?: boolean; error?: string; remaining?: number }> {
    try {
      const { data } = await call('/api/founder-gate/code', 'POST', { code });
      return data;
    } catch {
      return { ok: false, error: 'Connexion impossible. Réessaie.' };
    }
  },
  async resend(): Promise<{ ok: boolean; error?: string }> {
    try {
      const { data } = await call('/api/founder-gate/code/resend', 'POST', {});
      return data;
    } catch {
      return { ok: false, error: 'Connexion impossible. Réessaie.' };
    }
  },
  async setup(secret: string): Promise<{ ok?: boolean; recoveryCode?: string; error?: string }> {
    try {
      const { data } = await call('/api/founder-gate/setup', 'POST', { secret });
      return data;
    } catch {
      return { error: 'Connexion impossible. Réessaie.' };
    }
  },
  async recover(recoveryCode: string, newSecret: string): Promise<{ ok?: boolean; recoveryCode?: string; error?: string }> {
    try {
      const { data } = await call('/api/founder-gate/recover', 'POST', { recoveryCode, newSecret });
      return data;
    } catch {
      return { error: 'Connexion impossible. Réessaie.' };
    }
  },
};
