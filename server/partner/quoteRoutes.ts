import express from "express";
import { parseQuoteInput } from "../../src/shared/serviceQuote";

/**
 * Devis entre prestataire et client (routes à part pour ne pas alourdir partnerRoutes.ts).
 * - POST /api/partner/requests/quote : le prestataire propose ou corrige son devis.
 * - POST /api/services/request/quote-decision : le client accepte ou refuse.
 * L'acceptation avec fiche obligatoire (si le client a coché la case) reste dans l'action ACCEPT de partnerRoutes.ts.
 */
export interface PartnerQuoteHelpers {
  guard: (req: express.Request, res: express.Response) => Promise<{ authUser: any; db: any } | null>;
  rateLimited: (res: express.Response, scope: string, uid: string, max: number, windowMs: number) => Promise<boolean>;
  findPartnerByUid: (db: any, uid: string) => Promise<{ id: string; data: any } | null>;
  notifyUser: (db: any, uid: string, title: string, message: string, metadata?: Record<string, unknown>) => Promise<unknown>;
  cleanText: (val: unknown, maxLen: number) => string;
}

export function registerPartnerQuoteRoutes(app: express.Express, h: PartnerQuoteHelpers) {
  const { guard, rateLimited, findPartnerByUid, notifyUser, cleanText } = h;

  // Prestataire : propose (ou corrige) un devis sur une intervention qui lui est attribuée
  app.post("/api/partner/requests/quote", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const parsed = parseQuoteInput(req.body?.quote);
    if (!requestId) return res.status(400).json({ success: false, error: "Requête invalide." });
    if (!parsed.ok) return res.status(400).json({ success: false, error: parsed.error });
    if (await rateLimited(res, "partner_quote_user", authUser.uid, 30, 60 * 60 * 1000)) return;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const reqRef = db.collection("serviceRequests").doc(requestId);
      let citizen: string | null = null;
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(reqRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Demande introuvable." } };
        const r: any = snap.data();
        if (r.assignedPartnerId !== partner.id) return { status: 403, body: { success: false, error: "Cette intervention ne vous est pas attribuée." } };
        if (!["ACCEPTED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS"].includes(String(r.status))) {
          return { status: 409, body: { success: false, error: "Un devis n'est plus possible à ce stade." } };
        }
        if (r.quote?.status === "accepted") {
          return { status: 409, body: { success: false, error: "Le client a déjà accepté un devis." } };
        }
        const nowIso = new Date().toISOString();
        tx.update(reqRef, { quote: { ...parsed.quote, status: "sent", sentAt: nowIso }, updatedAt: nowIso });
        citizen = r.userId || null;
        return { status: 200, body: { success: true } };
      });
      if (citizen && result.status === 200) {
        await notifyUser(db, citizen, "Devis reçu", "Votre prestataire vous envoie un devis. Ouvrez Services pour l'accepter ou le refuser.", { requestId, kind: "partner_quote" });
      }
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[partner/requests/quote]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Client : accepte ou refuse le devis reçu
  app.post("/api/services/request/quote-decision", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const decision = String(req.body?.decision || "");
    const expectedTotal = Math.round(Number(req.body?.expectedTotal));
    if (!requestId || !["accept", "refuse"].includes(decision) || !Number.isFinite(expectedTotal)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    if (await rateLimited(res, "service_quote_decision_user", authUser.uid, 30, 60 * 60 * 1000)) return;
    try {
      const reqRef = db.collection("serviceRequests").doc(requestId);
      let partnerId: string | null = null;
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(reqRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Demande introuvable." } };
        const r: any = snap.data();
        if (r.userId !== authUser.uid) return { status: 403, body: { success: false, error: "Cette demande n'est pas la vôtre." } };
        if (r.quote?.status !== "sent") return { status: 409, body: { success: false, error: "Il n'y a pas de devis à décider." } };
        if (expectedTotal !== Math.round(Number(r.quote.total))) {
          return { status: 409, body: { success: false, error: "Le devis vient d'être modifié. Relisez-le avant de décider." } };
        }
        partnerId = r.assignedPartnerId || null;
        const nowIso = new Date().toISOString();
        if (decision === "accept") {
          tx.update(reqRef, { "quote.status": "accepted", "quote.decidedAt": nowIso, updatedAt: nowIso });
          return { status: 200, body: { success: true, quote: "accepted" } };
        }
        if (r.status === "ACCEPTED") {
          // Avant le départ : la demande repart vers les autres prestataires.
          const rejected = Array.from(new Set([...(r.rejectedPartnerIds || []), ...(r.assignedPartnerId ? [r.assignedPartnerId] : [])]));
          tx.update(reqRef, { status: "SEARCHING", assignedPartnerId: null, rejectedPartnerIds: rejected, quote: null, partnerPhone: null, updatedAt: nowIso });
          return { status: 200, body: { success: true, quote: "refused", status: "SEARCHING" } };
        }
        if (r.needsQuote === true) {
          // Le devis exigé avait déjà été accepté avant le départ : un devis modifiable ne peut plus être refusé ici.
          return { status: 409, body: { success: false, error: "Cette intervention est déjà en cours." } };
        }
        // Devis facultatif proposé en cours de route : refusé => on l'efface, l'intervention continue au prix du catalogue.
        tx.update(reqRef, { quote: null, updatedAt: nowIso });
        return { status: 200, body: { success: true, quote: "refused" } };
      });
      if (partnerId && result.status === 200) {
        try {
          const pSnap = await db.collection("partners").doc(partnerId).get();
          const partnerUid = pSnap.data()?.userId as string | undefined;
          if (partnerUid) {
            await notifyUser(db, partnerUid, decision === "accept" ? "Devis accepté" : "Devis refusé",
              decision === "accept" ? "Le client a accepté votre devis. Vous pouvez partir." : "Le client a refusé votre devis.", { requestId, kind: "partner_quote_decision" });
          }
        } catch (e: any) { console.warn("[quote-decision] notif", e?.message || e); }
      }
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[services/request/quote-decision]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });
}
