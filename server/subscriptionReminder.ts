// Rappel de renouvellement : prévient le titulaire 7 jours avant la fin de son abonnement (une seule fois par échéance).
export const REMINDER_DAYS = 7;

export function renewalReminderDue(sub: any, nowMs: number): boolean {
  if (!sub || sub.status !== "active" || !sub.planId || sub.planId === "FREE" || !sub.expiresAt) return false;
  const exp = Date.parse(String(sub.expiresAt));
  if (!Number.isFinite(exp) || exp <= nowMs) return false;
  if (exp - nowMs > REMINDER_DAYS * 24 * 3600_000) return false;
  return sub.reminderForExpiry !== sub.expiresAt;
}

export function renewalReminderText(daysLeft: number): { title: string; body: string } {
  const d = Math.max(1, daysLeft);
  return {
    title: "Ton abonnement AfriSOS se termine bientôt",
    body: `Il reste ${d} jour${d > 1 ? "s" : ""}. Pour ne rien perdre, renouvelle-le dans Offres & abonnements.`
  };
}
