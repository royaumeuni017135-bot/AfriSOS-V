import React, { useEffect, useState } from 'react';
import { auth } from '../config/firebase';

// Écran de sécurité unique après la connexion : AfriSOS est réservé aux 16 ans et plus.
// On ne garde que l'année de naissance (écrite par le serveur). Si la lecture échoue, on laisse passer.
interface AgeGateProps {
  isGuest: boolean;
  user: any;
  firebaseUser: any;
  isFounder: boolean;
}

type Step = 'checking' | 'ask' | 'parent' | 'refused' | 'done';

export const AgeGate: React.FC<AgeGateProps> = ({ isGuest, user, firebaseUser, isFounder }) => {
  const [step, setStep] = useState<Step>('checking');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uid: string | undefined = firebaseUser?.uid;
  const active = !isGuest && !!user && !!firebaseUser && !isFounder;

  useEffect(() => {
    let alive = true;
    if (!active || !uid) { setStep('done'); return; }
    try { if (localStorage.getItem(`afrisos_age_ok_${uid}`) === '1') { setStep('done'); return; } } catch {}
    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/age/status', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) { if (alive) setStep('done'); return; }
        const data = await res.json();
        if (!alive) return;
        if (data.confirmed) {
          try { localStorage.setItem(`afrisos_age_ok_${uid}`, '1'); } catch {}
          setStep('done');
        } else if (data.refused) {
          setStep('refused');
        } else {
          setStep('ask');
        }
      } catch {
        if (alive) setStep('done');
      }
    })();
    return () => { alive = false; };
  }, [active, uid]);

  if (!active || step === 'checking' || step === 'done') return null;

  const thisYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = thisYear; y >= thisYear - 100; y--) years.push(y);

  const leave = async () => {
    try { await auth?.signOut(); } catch {}
    setStep('done');
    try { window.location.reload(); } catch {}
  };

  const submit = async () => {
    const y = Number(year);
    if (!y) { setError('Choisis ton année de naissance.'); return; }
    setBusy(true);
    setError('');
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/age/confirm', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ birthYear: y })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Une erreur est survenue. Réessaie.'); setBusy(false); return; }
      if (!data.allowed) { setStep('refused'); setBusy(false); return; }
      try { localStorage.setItem(`afrisos_age_ok_${uid}`, '1'); } catch {}
      setStep(data.needsParent ? 'parent' : 'done');
    } catch {
      setError('Connexion impossible. Réessaie.');
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-3xl p-5 text-center space-y-4 bg-[var(--card-bg,#fff)] text-[var(--text-primary,#111)] border border-[var(--card-border,#ddd)] shadow-2xl">
        {step === 'ask' && (
          <>
            <h2 className="text-base font-black">Un dernier point de sécurité</h2>
            <p className="text-xs leading-snug">AfriSOS est réservé aux personnes de 16 ans et plus. Quelle est ton année de naissance ?</p>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl px-3 text-sm font-bold bg-black/5 dark:bg-white/10 border border-[var(--card-border,#ddd)]"
            >
              <option value="">Année de naissance</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            {error && <p className="text-xs text-red-500 font-bold">{error}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={submit}
              className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black font-black text-sm active:scale-[0.98] cursor-pointer"
            >
              {busy ? 'Vérification…' : 'Continuer'}
            </button>
          </>
        )}
        {step === 'parent' && (
          <>
            <h2 className="text-base font-black">Merci !</h2>
            <p className="text-xs leading-snug">Tu as moins de 18 ans : utilise l'application avec l'accord d'un parent.</p>
            <button type="button" onClick={() => setStep('done')} className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black font-black text-sm cursor-pointer">
              J'ai compris
            </button>
          </>
        )}
        {step === 'refused' && (
          <>
            <h2 className="text-base font-black">Désolé</h2>
            <p className="text-xs leading-snug">AfriSOS est réservé aux personnes de 16 ans et plus. Tu pourras revenir quand tu auras l'âge.</p>
            <button type="button" onClick={leave} className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black font-black text-sm cursor-pointer">
              Fermer
            </button>
          </>
        )}
      </div>
    </div>
  );
};
