/**
 * Garde central des SMS (Orange / HTTP).
 *
 * Règles :
 *  - Aucun SMS réel ne part sans SMS_LIVE=true (sinon : envoi SIMULÉ, jamais présenté comme envoyé).
 *  - SMS_TEST_ONLY_PHONE : seuls les SMS vers ce numéro partent (sauf alerte d'intrusion fondateur).
 *  - Plafond mondial par jour (SMS_DAILY_GLOBAL_MAX, 200 par défaut), compté dans Firestore.
 *  - « Solde insuffisant » chez le fournisseur : pause d'une heure, sans réessayer en boucle.
 *  - Aucun numéro complet ni texte de SMS dans les journaux.
 */

export type SmsKind = "OTP" | "SOS" | "INVITE" | "FOUNDER_ALERT" | "TEST";
export type SmsGuardStatus = "envoyé" | "simulé" | "ignoré" | "plafond" | "pause" | "échec";
export type SmsGuardReason = "NOT_LIVE" | "TEST_ONLY" | "DAILY_CAP" | "NO_CREDIT" | "RATE" | "BAD_NUMBER" | "FAILED";

export interface SmsGuardResult {
  sent: boolean;
  status: SmsGuardStatus;
  reason?: SmsGuardReason;
  id?: string;
  /** Code d'erreur du fournisseur (ex. POL1009), jamais de texte ni de numéro. */
  providerCode?: string;
  /** Phrase honnête à montrer à l'utilisateur (français simple). */
  userMessage: string;
}

export interface ProviderOutcome {
  id: string;
  status: string; // 'envoyé' | 'livré' | 'échec' | ...
  reason?: "NO_CREDIT" | "RATE" | "BAD_NUMBER" | "OTHER";
  code?: string;
}

export interface SmsGuardDeps {
  db: any;
  env?: Record<string, string | undefined>;
  now?: () => Date;
}

export const DEFAULT_DAILY_GLOBAL_MAX = 200;
const PAUSE_MS = 60 * 60 * 1000;

export function digitsOf(v: string | undefined | null): string {
  return String(v ?? "").replace(/\D/g, "");
}

/** Compare deux numéros sur leurs 10 derniers chiffres (avec ou sans indicatif 225). */
export function sameLocalNumber(a: string | undefined | null, b: string | undefined | null): boolean {
  const x = digitsOf(a).slice(-10), y = digitsOf(b).slice(-10);
  return x.length >= 8 && x === y;
}

export function readSmsMode(env: Record<string, string | undefined> = process.env) {
  const live = String(env.SMS_LIVE || "").trim().toLowerCase() === "true";
  const testOnly = digitsOf(env.SMS_TEST_ONLY_PHONE);
  const capRaw = Number(env.SMS_DAILY_GLOBAL_MAX);
  const dailyMax = Number.isFinite(capRaw) && capRaw >= 0 ? Math.floor(capRaw) : DEFAULT_DAILY_GLOBAL_MAX;
  const testOnlyList = String(env.SMS_TEST_ONLY_PHONE || "").split(/[,;]+/).map(digitsOf).filter((n) => n.length >= 8).slice(0, 5);
  return { live, testOnly: testOnlyList[0] || testOnly || null, testOnlyList, dailyMax };
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function userMessageFor(status: SmsGuardStatus, reason?: SmsGuardReason): string {
  switch (reason) {
    case "NOT_LIVE": return "L'envoi de SMS n'est pas encore activé. Aucun SMS n'a été envoyé.";
    case "TEST_ONLY": return "Le SMS n'a pas été envoyé (mode test : seul le numéro de test reçoit les SMS).";
    case "DAILY_CAP": return "Le SMS n'a pas été envoyé : la limite quotidienne de SMS du service est atteinte.";
    case "NO_CREDIT": return "Le SMS n'a pas été envoyé : le service SMS est momentanément indisponible.";
    case "RATE": return "Le SMS n'a pas été envoyé : trop de demandes en même temps. Réessaie dans un instant.";
    case "BAD_NUMBER": return "Le SMS n'a pas été envoyé : le numéro est refusé par l'opérateur. Vérifie le numéro.";
    case "FAILED": return "Le SMS n'a pas pu être envoyé.";
    default: return status === "envoyé" ? "SMS envoyé." : "Le SMS n'a pas été envoyé.";
  }
}

/** État qui bloque TOUS les SMS (sert à choisir tôt le chemin « notification dans l'application seulement »). */
export async function smsBlockedReason(
  deps: SmsGuardDeps,
  kind: SmsKind
): Promise<SmsGuardReason | null> {
  const env = deps.env ?? process.env;
  const now = (deps.now ?? (() => new Date()))();
  const mode = readSmsMode(env);
  if (!mode.live) return "NOT_LIVE";
  if (kind === "FOUNDER_ALERT") return null;
  try {
    const st = await deps.db.collection("smsUsage").doc("state").get();
    const until = st.exists ? Date.parse(String(st.data()?.pausedUntil || "")) : NaN;
    if (Number.isFinite(until) && until > now.getTime()) return "NO_CREDIT";
    const day = await deps.db.collection("smsUsage").doc(dayKey(now)).get();
    const count = day.exists ? Number(day.data()?.count || 0) : 0;
    if (count >= mode.dailyMax) return "DAILY_CAP";
  } catch {
    /* lecture impossible : on laisse le contrôle précis se faire à l'envoi */
  }
  return null;
}

async function reserveSlot(deps: SmsGuardDeps, now: Date, max: number): Promise<boolean> {
  const ref = deps.db.collection("smsUsage").doc(dayKey(now));
  return deps.db.runTransaction(async (tx: any) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? Number(snap.data()?.count || 0) : 0;
    if (count >= max) return false;
    tx.set(ref, { count: count + 1, day: dayKey(now), updatedAt: now.toISOString() }, { merge: true });
    return true;
  });
}

async function releaseSlot(deps: SmsGuardDeps, now: Date): Promise<void> {
  const ref = deps.db.collection("smsUsage").doc(dayKey(now));
  try {
    await deps.db.runTransaction(async (tx: any) => {
      const snap = await tx.get(ref);
      const count = snap.exists ? Number(snap.data()?.count || 0) : 0;
      tx.set(ref, { count: Math.max(0, count - 1) }, { merge: true });
    });
  } catch { /* sans gravité */ }
}

async function guardedSmsSendInner(
  deps: SmsGuardDeps,
  input: { kind: SmsKind; to: string; send: () => Promise<ProviderOutcome> }
): Promise<SmsGuardResult> {
  const env = deps.env ?? process.env;
  const now = (deps.now ?? (() => new Date()))();
  const mode = readSmsMode(env);
  const kind = input.kind;
  const masked = String(input.to).replace(/.(?=.{2})/g, "*");
  const mk = (status: SmsGuardStatus, reason?: SmsGuardReason, id?: string): SmsGuardResult => ({
    sent: status === "envoyé", status, reason, id, userMessage: userMessageFor(status, reason)
  });

  // 1. Pas d'envoi réel sans SMS_LIVE=true (même l'alerte d'intrusion : tout est simulé tant qu'il n'y a pas d'unités)
  if (!mode.live) {
    console.log(`[SMS] simulé (${kind}) vers ${masked} : SMS_LIVE n'est pas activé`);
    return mk("simulé", "NOT_LIVE", `simulated_${now.getTime()}`);
  }

  // 2. Mode test : seul le numéro de test reçoit (l'alerte d'intrusion fondateur est exemptée)
  if (kind !== "FOUNDER_ALERT" && mode.testOnly && !(mode.testOnlyList.length ? mode.testOnlyList : [mode.testOnly]).some((n) => sameLocalNumber(input.to, n))) {
    console.log(`[SMS] ignoré (${kind}) vers ${masked} : mode test`);
    return mk("ignoré", "TEST_ONLY");
  }

  let reserved = false;
  if (kind !== "FOUNDER_ALERT") {
    // 3. Pause « solde insuffisant »
    try {
      const st = await deps.db.collection("smsUsage").doc("state").get();
      const until = st.exists ? Date.parse(String(st.data()?.pausedUntil || "")) : NaN;
      if (Number.isFinite(until) && until > now.getTime()) {
        console.log(`[SMS] pause (${kind}) : solde insuffisant signalé récemment`);
        return mk("pause", "NO_CREDIT");
      }
    } catch { /* on continue : le plafond reste vérifié ci-dessous */ }

    // 4. Plafond mondial journalier (réservé AVANT l'envoi)
    try {
      reserved = await reserveSlot(deps, now, mode.dailyMax);
    } catch (e: any) {
      console.warn("[SMS] compteur journalier illisible, envoi refusé par prudence:", e?.message || e);
      return mk("plafond", "DAILY_CAP");
    }
    if (!reserved) {
      console.log(`[SMS] plafond journalier atteint (${kind})`);
      return mk("plafond", "DAILY_CAP");
    }
  }

  // 5. Envoi réel
  let out: ProviderOutcome;
  try {
    out = await input.send();
  } catch (e: any) {
    console.warn(`[SMS] erreur fournisseur (${kind}) vers ${masked}:`, e?.message || e);
    out = { id: "", status: "échec", reason: "OTHER" };
  }
  if (out.status === "envoyé" || out.status === "livré") {
    return mk("envoyé", undefined, out.id);
  }
  if (reserved) await releaseSlot(deps, now);
  if (out.reason === "NO_CREDIT") {
    try {
      const ref = deps.db.collection("smsUsage").doc("state");
      const prev = await ref.get();
      const lastDay = prev.exists ? String(prev.data()?.lastNoCreditDay || "") : "";
      await ref.set({
        pausedUntil: new Date(now.getTime() + PAUSE_MS).toISOString(),
        lastNoCreditAt: now.toISOString(),
        lastNoCreditDay: dayKey(now),
      }, { merge: true });
      if (lastDay !== dayKey(now)) {
        console.error("[SMS] SOLDE ORANGE INSUFFISANT : achète des unités SMS (envois en pause 1 h).");
      }
    } catch { /* sans gravité */ }
    return { ...mk("échec", "NO_CREDIT"), providerCode: out.code };
  }
  if (out.reason === "RATE" || out.reason === "BAD_NUMBER") {
    return { ...mk("échec", out.reason), providerCode: out.code };
  }
  return { ...mk("échec", "FAILED"), providerCode: out.code };
}

/** Journal des envois (Fondateur) : jamais de numéro complet ni de texte. Sans effet si la base est indisponible. */
export async function recordSmsLog(deps: SmsGuardDeps, entry: { kind: SmsKind; to: string; result: SmsGuardResult; at?: Date }): Promise<void> {
  try {
    const masked = String(entry.to).replace(/.(?=.{2})/g, "*");
    await deps.db.collection("smsLog").add({
      at: (entry.at ?? new Date()).toISOString(),
      kind: entry.kind,
      status: entry.result.status,
      reason: entry.result.reason ?? null,
      code: entry.result.providerCode ?? null,
      to: masked,
    });
  } catch { /* sans gravité */ }
}

export async function guardedSmsSend(
  deps: SmsGuardDeps,
  input: { kind: SmsKind; to: string; send: () => Promise<ProviderOutcome> }
): Promise<SmsGuardResult> {
  const result = await guardedSmsSendInner(deps, input);
  await recordSmsLog(deps, { kind: input.kind, to: input.to, result, at: (deps.now ?? (() => new Date()))() });
  return result;
}
