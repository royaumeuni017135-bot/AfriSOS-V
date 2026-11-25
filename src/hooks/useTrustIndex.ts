import { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';

/**
 * Indice de fiabilité réel (calculé par le serveur dans userTrust/{uid}).
 * Renvoie null tant qu'il n'est pas calculé (ou pour un invité) : on n'affiche alors jamais un faux chiffre.
 */
export function useTrustIndex(uid: string | undefined, enabled: boolean = true): number | null {
  const [score, setScore] = useState<number | null>(null);
  useEffect(() => {
    if (!uid || !enabled) { setScore(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const cu = getAuth().currentUser;
        const token = cu ? await cu.getIdToken() : null;
        if (!token) return;
        const res = await fetch('/api/trust/me', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setScore(typeof data?.score === 'number' ? data.score : null);
      } catch {
        /* silencieux : on garde « en calcul » */
      }
    })();
    return () => { cancelled = true; };
  }, [uid, enabled]);
  return score;
}
