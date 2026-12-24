import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { auth } from '../../config/firebase';

async function callLockdown(method: 'GET' | 'POST', body?: unknown): Promise<any> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch('/api/founder/lockdown', {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
  return data;
}

/** Verrouillage total : maintenance + refus de tout appel non-Fondateur + déconnexion des autres. Aucun message envoyé à personne. */
export const FounderLockdownButton: React.FC = () => {
  const [active, setActive] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  React.useEffect(() => {
    let alive = true;
    callLockdown('GET').then(d => { if (alive) setActive(Boolean(d.active)); }).catch(() => { /* ignoré */ });
    return () => { alive = false; };
  }, []);

  const run = async (next: boolean) => {
    setBusy(true); setMsg('');
    try {
      const d = await callLockdown('POST', { active: next });
      setActive(Boolean(d.active));
      setConfirm(false);
      setMsg(next ? 'Verrouillage actif. Personne n\'a été prévenu.' : 'Verrouillage levé.');
    } catch (e: any) {
      setMsg(e?.message || 'Erreur');
    } finally { setBusy(false); }
  };

  return (
    <div data-testid="founder-lockdown" className="relative">
      <button
        type="button"
        data-testid="founder-lockdown-btn"
        onClick={() => { setMsg(''); setConfirm(true); }}
        className="w-9 h-10 min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg border"
        aria-label={active ? 'Verrou activé' : 'Verrou'}
        title={active ? 'Verrou activé' : 'Verrou'}
        style={{ background: active ? '#b91c1c' : 'rgba(185,28,28,0.12)', color: active ? '#ffffff' : '#b91c1c', borderColor: '#b91c1c' }}
      >
        {active ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
      </button>
      {(confirm || msg) && (
        <div
          className="fixed left-3 right-3 top-20 z-[300] rounded-2xl p-4 shadow-2xl border"
          style={{ background: '#1a0f0f', color: '#ffffff', borderColor: '#b91c1c' }}
        >
          {confirm ? (
            <>
              <p style={{ fontSize: 14, fontWeight: 700 }}>
                {active ? 'Lever le verrouillage ?' : 'Verrouillage total ?'}
              </p>
              <p style={{ fontSize: 13, opacity: 0.9, marginTop: 6 }}>
                {active
                  ? 'L\'application redevient normale pour tout le monde.'
                  : 'L\'application passe en maintenance, tous les autres appareils sont déconnectés, seul toi peux entrer. Aucun message n\'est envoyé à personne.'}
              </p>
              <div className="flex gap-2 mt-3">
                <button type="button" disabled={busy} onClick={() => run(!active)}
                  className="flex-1 min-h-[44px] rounded-xl font-bold"
                  style={{ background: '#b91c1c', color: '#ffffff', fontSize: 14 }}>
                  {busy ? '...' : (active ? 'Oui, lever' : 'Oui, verrouiller')}
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirm(false)}
                  className="flex-1 min-h-[44px] rounded-xl font-bold"
                  style={{ background: '#374151', color: '#ffffff', fontSize: 14 }}>
                  Annuler
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p style={{ fontSize: 13 }}>{msg}</p>
              <button type="button" onClick={() => setMsg('')} className="min-h-[44px] px-3 rounded-xl"
                style={{ background: '#374151', color: '#ffffff', fontSize: 13 }}>OK</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
