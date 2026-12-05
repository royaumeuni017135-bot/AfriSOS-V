// Logique pure du Pack Aînés (sans dépendance, testable seule).
/** Nombre maximum de parents suivis par un abonné. */
export const MAX_ELDERS = 3;
/** Délai de grâce après l'heure choisie par le parent avant de prévenir la famille. */
export const ELDER_GRACE_MS = 2 * 3600_000;

const DAY_MS = 24 * 3600_000;
export const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const startOfDay = (ms: number) => Date.parse(`${dayKey(ms)}T00:00:00.000Z`);

/** Décision pure : faut-il prévenir la famille maintenant ? */
export function elderAlertDecision(doc: any, buyerPackActive: boolean, nowMs: number): boolean {
  if (!doc || doc.active !== true || doc.consent !== true || !buyerPackActive) return false;
  if (doc.deadlineHour === null || doc.deadlineHour === undefined) return false;
  const hour = Number(doc.deadlineHour);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return false;
  const today = dayKey(nowMs);
  if (doc.alertedDay === today) return false;
  const deadline = startOfDay(nowMs) + hour * 3600_000 + ELDER_GRACE_MS;
  // Heure limite (+ délai de grâce) tombée sur un jour précédent : l'alerte aura lieu à la prochaine journée.
  if (nowMs < deadline || nowMs - deadline > DAY_MS) return false;
  const last = Date.parse(String(doc.lastCheckinAt || ""));
  // Un « Je vais bien » reçu depuis le début de la journée compte.
  if (Number.isFinite(last) && last >= startOfDay(nowMs)) return false;
  // Le consentement doit dater d'avant l'heure limite du jour (pas d'alerte le jour même de l'activation après l'heure).
  const accepted = Date.parse(String(doc.acceptedAt || ""));
  if (Number.isFinite(accepted) && accepted > deadline - ELDER_GRACE_MS) return false;
  return true;
}

