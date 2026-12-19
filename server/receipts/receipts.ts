/**
 * Reçus par e-mail (collection `receipts`, écriture serveur uniquement).
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface ReceiptDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
}

export function createReceiptHelpers(deps: ReceiptDeps) {
  async function isReceiptAutoSendEnabled(): Promise<boolean> {
    const adminDb = deps.getAdminDb();
    if (!adminDb) return false;
    try {
      const snap = await adminDb.collection("appSettings").doc("receipts").get();
      // Actif par défaut tant que le Fondateur ne l'a pas coupé
      return snap.exists ? snap.data()?.autoSend !== false : true;
    } catch {
      return true;
    }
  }

  async function deliverReceiptEmail(receiptId: string): Promise<{ ok: boolean; status: string; error?: string }> {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!adminDb || !adminAuth) return { ok: false, status: "FAILED", error: "Service indisponible." };
    const ref = adminDb.collection("receipts").doc(receiptId);
    const snap = await ref.get();
    if (!snap.exists) return { ok: false, status: "FAILED", error: "Reçu introuvable." };
    const r: any = snap.data();
    const nowIso = new Date().toISOString();
    const attempts = Number(r.attempts || 0) + 1;

    const fail = async (status: string, error: string) => {
      await ref.set({ emailStatus: status, emailError: error.slice(0, 200), attempts, lastAttemptAt: nowIso }, { merge: true });
      return { ok: false, status, error };
    };

    const resendApiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
    if (!resendApiKey) return fail("FAILED", "Service d'envoi d'e-mail non configuré.");

    let email = "";
    try {
      const u = await adminAuth.getUser(r.userId);
      if (u?.email && u.emailVerified) email = String(u.email).trim();
    } catch {
      // utilisateur introuvable
    }
    if (!email) return fail("SKIPPED", "Pas d'e-mail vérifié sur ce compte.");

    const { buildReceiptEmailContent } = await import("../../src/config/receiptEmail");
    const { subject, html, text } = buildReceiptEmailContent({
      receiptNumber: r.receiptNumber,
      kind: r.kind,
      title: r.title,
      amountXof: r.amountXof,
      reference: r.reference || undefined,
      dateIso: r.createdAt,
      detail: r.detail || undefined
    });

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: controller.signal,
        headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "AfriSOS <noreply@afrisos.online>",
          reply_to: "afrisos.app@gmail.com",
          to: email,
          subject,
          html,
          text
        })
      }).finally(() => clearTimeout(timer));
      if (!resp.ok) return fail("FAILED", `Envoi refusé (code ${resp.status}).`);
    } catch (e: any) {
      return fail("FAILED", e?.name === "AbortError" ? "Délai dépassé." : "Erreur réseau.");
    }

    await ref.set({ emailStatus: "SENT", emailSentAt: nowIso, emailError: null, attempts, lastAttemptAt: nowIso }, { merge: true });
    return { ok: true, status: "SENT" };
  }

  /** Crée le reçu puis tente l'envoi. Ne lève JAMAIS d'erreur : un échec de reçu ne doit pas gêner l'achat. */
  async function createReceiptAndSend(params: {
    userId: string;
    kind: "TOPUP" | "SECURITY_PACK" | "TOKEN_PACK" | "MANUAL_CREDIT" | "FAMILY_PLAN" | "OFFER";
    title: string;
    amountXof: number;
    reference?: string;
    detail?: string;
    dedupeKey: string;
    /** Base à utiliser (tests uniquement). Par défaut : la base Admin. */
    db?: any;
  }): Promise<void> {
    const adminDb = deps.getAdminDb();
    try {
      const receiptDb = params.db || adminDb;
      if (!receiptDb) return;
      const { buildReceiptNumber } = await import("../../src/config/receiptEmail");
      const safeKey = params.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
      const receiptId = `rcpt_${safeKey}`;
      const ref = receiptDb.collection("receipts").doc(receiptId);
      const existing = await ref.get();
      if (existing.exists) return; // déjà créé (idempotence)
      const nowIso = new Date().toISOString();
      const autoSend = params.db && params.db !== adminDb ? false : await isReceiptAutoSendEnabled();
      await ref.set({
        id: receiptId,
        receiptNumber: buildReceiptNumber(receiptId, nowIso),
        userId: params.userId,
        kind: params.kind,
        title: params.title,
        amountXof: Math.round(Number(params.amountXof) || 0),
        reference: params.reference || null,
        detail: params.detail || null,
        createdAt: nowIso,
        emailStatus: autoSend ? "PENDING" : "NOT_SENT",
        attempts: 0
      });
      if (autoSend) await deliverReceiptEmail(receiptId);
    } catch (err: any) {
      console.warn("[Receipt] Création/envoi du reçu impossible:", err?.message || err);
    }
  }

  /** Relance automatique des reçus dont l'envoi a échoué (max 5 essais, espacés de 10 min × nombre d'essais). */
  async function retryFailedReceipts(): Promise<void> {
    const adminDb = deps.getAdminDb();
    try {
      if (!adminDb) return;
      if (!(await isReceiptAutoSendEnabled())) return;
      const snap = await adminDb.collection("receipts").where("emailStatus", "in", ["FAILED", "PENDING"]).limit(20).get();
      const now = Date.now();
      for (const d of snap.docs) {
        const r: any = d.data();
        const attempts = Number(r.attempts || 0);
        if (attempts >= 5) continue;
        const last = Date.parse(r.lastAttemptAt || r.createdAt || "") || 0;
        if (now - last < 10 * 60 * 1000 * Math.max(1, attempts)) continue;
        await deliverReceiptEmail(d.id);
      }
    } catch (err: any) {
      console.warn("[Receipt] Relance automatique impossible:", err?.message || err);
    }
  }

  return { isReceiptAutoSendEnabled, deliverReceiptEmail, createReceiptAndSend, retryFailedReceipts };
}
