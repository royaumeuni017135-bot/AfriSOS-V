import { auth } from '../config/firebase';

export interface PublicTrust {
  exists: boolean;
  founder?: boolean;
  /** Indice de fiabilité /100 (calculé sur les signalements des 90 derniers jours). */
  reliability: number | null;
  /** Part (en %) des signalements confirmés par d'autres citoyens. */
  communityPct: number | null;
  confirmedCount: number | null;
  contestedCount: number | null;
  reportsCount: number | null;
}

/** Lit les indicateurs de confiance d'un auteur (chiffres agrégés uniquement). Retourne null si indisponible. */
export async function fetchPublicTrust(uid: string): Promise<PublicTrust | null> {
  try {
    if (!uid) return null;
    const token = await (auth?.currentUser as any)?.getIdToken?.();
    if (!token) return null;
    const res = await fetch(`/api/trust/public/${encodeURIComponent(uid)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const d = await res.json();
    return {
      exists: d?.exists === true,
      founder: d?.founder === true,
      reliability: typeof d?.reliability === 'number' ? d.reliability : null,
      communityPct: typeof d?.communityPct === 'number' ? d.communityPct : null,
      confirmedCount: typeof d?.confirmedCount === 'number' ? d.confirmedCount : null,
      contestedCount: typeof d?.contestedCount === 'number' ? d.contestedCount : null,
      reportsCount: typeof d?.reportsCount === 'number' ? d.reportsCount : null,
    };
  } catch {
    return null;
  }
}
