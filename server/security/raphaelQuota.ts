/**
 * Quota quotidien de Raphaël : 15 questions gratuites par jour (les urgences ne comptent JAMAIS, elles sont traitées avant).
 * Les « requêtes bonus » (achetées ou gagnées en mission) servent seulement après les 15 gratuites et ne s'effacent pas à minuit.
 * Tout est compté côté serveur : le client ne peut pas tricher. En cas de panne technique, on laisse passer (jamais de blocage injuste).
 */
export const RAPHAEL_FREE_DAILY_LIMIT = 15;

export interface RaphaelQuotaResult {
  allowed: boolean;
  /** Questions gratuites restantes aujourd'hui (après cette question) */
  freeLeft: number;
  /** Requêtes bonus restantes */
  bonus: number;
}

/** Jour courant (UTC = heure d'Abidjan) */
export function quotaDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export async function consumeRaphaelQuota(db: any, key: string, now: Date = new Date()): Promise<RaphaelQuotaResult> {
  const ref = db.collection('raphaelQuota').doc(key);
  const today = quotaDay(now);
  try {
    return await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(ref);
      const d: any = snap.exists ? snap.data() : {};
      let used = d.day === today ? Number(d.used) || 0 : 0;
      let bonus = Math.max(0, Number(d.bonus) || 0);
      let allowed = true;
      if (used < RAPHAEL_FREE_DAILY_LIMIT) used += 1;
      else if (bonus > 0) bonus -= 1;
      else allowed = false;
      if (allowed) tx.set(ref, { day: today, used, bonus, updatedAt: now.toISOString() }, { merge: true });
      return { allowed, freeLeft: Math.max(0, RAPHAEL_FREE_DAILY_LIMIT - used), bonus };
    });
  } catch {
    return { allowed: true, freeLeft: RAPHAEL_FREE_DAILY_LIMIT, bonus: 0 };
  }
}

/** Ajoute des requêtes bonus (achat en boutique, récompense de mission) */
export async function addRaphaelBonusRequests(db: any, key: string, amount: number): Promise<number> {
  const n = Math.max(0, Math.floor(amount));
  if (!n) return 0;
  const ref = db.collection('raphaelQuota').doc(key);
  return db.runTransaction(async (tx: any) => {
    const snap = await tx.get(ref);
    const d: any = snap.exists ? snap.data() : {};
    const bonus = Math.max(0, Number(d.bonus) || 0) + n;
    tx.set(ref, { bonus, updatedAt: new Date().toISOString() }, { merge: true });
    return bonus;
  });
}
