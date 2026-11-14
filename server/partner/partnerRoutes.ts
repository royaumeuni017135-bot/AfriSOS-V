import express from "express";
import {
  DEFAULT_PARTNER_PLANS,
  PARTNER_ACTIVE_STATUSES,
  PARTNER_CATEGORY_IDS,
  PARTNER_JOB_TRANSITIONS,
  PARTNER_PLAN_IDS,
  computePartnerCommission,
  normalizePartnerPlansConfig,
  resolveEffectivePlanId,
  type PartnerPlanId,
  type PartnerPlansConfig,
} from "../../src/shared/partnerPlans";
import { normalizePhone } from "../../src/shared/scamEngine";

export interface PartnerRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; email?: string; error?: string }>;
  consumeFirestoreRateLimit?: (options: any, db?: any) => Promise<{ allowed: boolean }>;
}

const APPLICATION_FOLDER = "partners/applications";
const AVAILABILITIES = ["AVAILABLE", "BUSY", "OFFLINE"];

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function loadPlansConfig(db: any): Promise<PartnerPlansConfig> {
  try {
    const snap = await db.collection("partnerPlans").doc("config").get();
    if (snap.exists) return normalizePartnerPlansConfig(snap.data());
  } catch (err: any) {
    console.error("[partner] plans config", err?.message || err);
  }
  return normalizePartnerPlansConfig(DEFAULT_PARTNER_PLANS);
}

async function findPartnerByUid(db: any, uid: string): Promise<{ id: string; data: any } | null> {
  const snap = await db.collection("partners").where("userId", "==", uid).limit(1).get();
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, data: d.data() };
}

/** Vue sûre d'une fiche prestataire pour son propriétaire (jamais de champ interne inutile). */
function publicPartnerView(id: string, data: any, config: PartnerPlansConfig) {
  const effectivePlanId = resolveEffectivePlanId(data, config);
  const plan = config.plans[effectivePlanId];
  return {
    partnerId: id,
    businessName: data.businessName,
    displayName: data.displayName,
    serviceCategories: data.serviceCategories || [],
    status: data.status,
    verificationStatus: data.verificationStatus,
    availability: data.availability || "OFFLINE",
    rating: data.rating || 0,
    reviewCount: data.reviewCount || 0,
    completedJobsCount: data.completedJobsCount || 0,
    acceptanceRate: data.acceptanceRate || 0,
    location: data.location || null,
    planId: effectivePlanId,
    planExpiresAt: data.planExpiresAt || null,
    commissionRate: plan.commissionRate,
    maxActiveJobs: plan.maxActiveJobs,
    badge: plan.badge,
  };
}

function jobView(id: string, r: any, forOpenList: boolean) {
  const base = {
    requestId: id,
    category: r.category,
    urgency: r.urgency,
    status: r.status,
    estimatedPrice: r.estimatedPrice || 0,
    description: cleanText(r.description, 300),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
  if (forOpenList) {
    // Liste ouverte : pas d'adresse précise ni d'identité du citoyen avant d'avoir accepté.
    return { ...base, area: cleanText(String(r.location?.address || "").split(",").slice(-2).join(","), 80) };
  }
  return {
    ...base,
    address: cleanText(r.location?.address, 200),
    lat: r.location?.lat ?? null,
    lng: r.location?.lng ?? null,
    commission: r.partnerCommission || null,
  };
}

export function registerPartnerRoutes(app: express.Express, deps: PartnerRoutesDeps) {
  const {
    getAdminDb,
    authenticateFirebaseRequest,
    rejectIfEmailUnverified,
    assertModuleOperationalForCitizen,
    verifyFounderAuth,
    consumeFirestoreRateLimit,
  } = deps;

  /** Identification + e-mail vérifié + module « services » actif + base disponible. */
  async function guard(req: express.Request, res: express.Response): Promise<{ authUser: any; db: any } | null> {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser?.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return null;
    }
    if (rejectIfEmailUnverified(res, authUser)) return null;
    const db = getAdminDb();
    if (!db) {
      res.status(503).json({ success: false, error: "Base de données non disponible." });
      return null;
    }
    if (!(req as any)._skipModuleCheck) {
      const mod = await assertModuleOperationalForCitizen(req, "services", "Services Citoyens");
      if (!mod.allowed) {
        res.status(mod.status || 403).json({ success: false, error: mod.error || "Module indisponible." });
        return null;
      }
    }
    return { authUser, db };
  }

  async function rateLimited(res: express.Response, scope: string, uid: string, max: number, windowMs: number): Promise<boolean> {
    if (!consumeFirestoreRateLimit) return false;
    try {
      const rl = await consumeFirestoreRateLimit({ scope, subject: uid, max, windowMs } as any);
      if (!rl.allowed) {
        res.status(429).json({ success: false, error: "Trop de demandes. Réessayez plus tard." });
        return true;
      }
    } catch {
      res.status(503).json({ success: false, error: "Vérification anti-abus indisponible." });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Offres d'abonnement (lecture)
  // ---------------------------------------------------------------------------
  app.get("/api/partner/plans", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const config = await loadPlansConfig(g.db);
    return res.json({
      success: true,
      periodDays: config.periodDays,
      plans: PARTNER_PLAN_IDS.map(id => config.plans[id]).filter(p => p.enabled),
    });
  });

  // ---------------------------------------------------------------------------
  // Mon espace : candidature, fiche prestataire, offre en cours, statistiques
  // ---------------------------------------------------------------------------
  app.get("/api/partner/me", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    try {
      const [config, partner, appSnap] = await Promise.all([
        loadPlansConfig(db),
        findPartnerByUid(db, authUser.uid),
        db.collection("partnerApplications").doc(authUser.uid).get(),
      ]);
      const application = appSnap.exists
        ? (() => {
            const a = appSnap.data();
            return {
              status: a.status,
              businessName: a.businessName,
              categories: a.categories,
              rejectionReason: a.rejectionReason || null,
              createdAt: a.createdAt,
              reviewedAt: a.reviewedAt || null,
            };
          })()
        : null;
      return res.json({
        success: true,
        application,
        partner: partner ? publicPartnerView(partner.id, partner.data, config) : null,
        periodDays: config.periodDays,
        plans: PARTNER_PLAN_IDS.map(id => config.plans[id]).filter(p => p.enabled),
      });
    } catch (err: any) {
      console.error("[partner/me]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Candidature pour devenir prestataire
  // ---------------------------------------------------------------------------
  app.post("/api/partner/apply", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    if (await rateLimited(res, "partner_apply_user", authUser.uid, 5, 24 * 60 * 60 * 1000)) return;

    const b = req.body || {};
    const businessName = cleanText(b.businessName, 80);
    const displayName = cleanText(b.displayName, 80) || businessName;
    const city = cleanText(b.city, 60);
    const zone = cleanText(b.zone, 60);
    const description = cleanText(b.description, 600);
    const experienceYears = Math.min(60, Math.max(0, Math.round(Number(b.experienceYears) || 0)));
    const categories: string[] = Array.isArray(b.categories)
      ? Array.from(new Set<string>(b.categories.map((c: unknown) => String(c)).filter((c: string) => PARTNER_CATEGORY_IDS.includes(c)))).slice(0, 6)
      : [];
    const phone = normalizePhone(String(b.phone || ""));

    if (businessName.length < 2) return res.status(400).json({ success: false, error: "Indiquez le nom de votre activité." });
    if (categories.length === 0) return res.status(400).json({ success: false, error: "Choisissez au moins une catégorie de service." });
    if (city.length < 2) return res.status(400).json({ success: false, error: "Indiquez votre ville." });
    if (!phone) return res.status(400).json({ success: false, error: "Numéro de téléphone invalide." });
    if (description.length < 20) return res.status(400).json({ success: false, error: "Décrivez vos services en quelques phrases (20 caractères minimum)." });
    if (b.acceptTerms !== true) return res.status(400).json({ success: false, error: "Vous devez accepter les conditions prestataires." });

    // Pièces justificatives : doivent venir du dossier privé de CET utilisateur.
    const expectedPrefix = `${APPLICATION_FOLDER}/${authUser.uid}/`;
    const idDocKey = String(b.idDocKey || "");
    const selfieKey = String(b.selfieKey || "");
    const proofKey = b.proofKey ? String(b.proofKey) : "";
    if (!idDocKey || !selfieKey) {
      return res.status(400).json({ success: false, error: "La pièce d'identité et un selfie sont obligatoires." });
    }
    for (const k of [idDocKey, selfieKey, proofKey].filter(Boolean)) {
      if (!k.startsWith(expectedPrefix) || k.includes("..")) {
        return res.status(400).json({ success: false, error: "Fichier invalide : téléversez à nouveau vos documents." });
      }
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (Number.isFinite(Number(b.lat)) && Number.isFinite(Number(b.lng)) && Math.abs(Number(b.lat)) <= 90 && Math.abs(Number(b.lng)) <= 180) {
      lat = Number(b.lat);
      lng = Number(b.lng);
    }

    try {
      const existingPartner = await findPartnerByUid(db, authUser.uid);
      if (existingPartner && ["ACTIVE", "PAUSED", "PENDING"].includes(existingPartner.data.status)) {
        return res.status(409).json({ success: false, error: "Vous êtes déjà prestataire." });
      }
      const ref = db.collection("partnerApplications").doc(authUser.uid);
      const snap = await ref.get();
      if (snap.exists && snap.data()?.status === "PENDING") {
        return res.status(409).json({ success: false, error: "Votre candidature est déjà en cours d'examen." });
      }
      const nowIso = new Date().toISOString();
      await ref.set({
        uid: authUser.uid,
        email: authUser.email || "",
        businessName,
        displayName,
        categories,
        city,
        zone,
        phone,
        description,
        experienceYears,
        lat,
        lng,
        idDocKey,
        selfieKey,
        proofKey: proofKey || null,
        status: "PENDING",
        rejectionReason: null,
        createdAt: snap.exists ? snap.data()?.createdAt || nowIso : nowIso,
        updatedAt: nowIso,
        submittedAt: nowIso,
      });
      return res.json({ success: true, message: "Candidature envoyée. Elle sera examinée par l'équipe AfriSOS." });
    } catch (err: any) {
      console.error("[partner/apply]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur lors de l'envoi de la candidature." });
    }
  });

  // ---------------------------------------------------------------------------
  // Disponibilité
  // ---------------------------------------------------------------------------
  app.post("/api/partner/availability", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const availability = String(req.body?.availability || "");
    if (!AVAILABILITIES.includes(availability)) {
      return res.status(400).json({ success: false, error: "Disponibilité invalide." });
    }
    if (await rateLimited(res, "partner_availability_user", authUser.uid, 60, 60 * 60 * 1000)) return;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      await db.collection("partners").doc(partner.id).update({ availability, updatedAt: new Date().toISOString() });
      return res.json({ success: true, availability });
    } catch (err: any) {
      console.error("[partner/availability]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Demandes : ouvertes dans mes catégories + mes interventions
  // ---------------------------------------------------------------------------
  app.get("/api/partner/requests", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const cats: string[] = (partner.data.serviceCategories || []).slice(0, 10);
      const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      const [openSnap, mineSnap] = await Promise.all([
        cats.length > 0
          ? db.collection("serviceRequests").where("status", "==", "SEARCHING").where("category", "in", cats).limit(60).get()
          : Promise.resolve({ docs: [] as any[] }),
        db.collection("serviceRequests").where("assignedPartnerId", "==", partner.id).limit(60).get(),
      ]);

      const open = openSnap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .filter((r: any) => (r.createdAt || "") >= cutoffIso && !(r.rejectedPartnerIds || []).includes(partner.id))
        .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 20)
        .map((r: any) => jobView(r.id, r, true));

      const mine = mineSnap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .slice(0, 30)
        .map((r: any) => jobView(r.id, r, false));

      return res.json({ success: true, open, mine });
    } catch (err: any) {
      console.error("[partner/requests]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Actions sur une intervention : accepter, en route, arrivé, démarrer, terminer, se désister
  // ---------------------------------------------------------------------------
  app.post("/api/partner/requests/action", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const action = String(req.body?.action || "");
    const validActions = [...Object.keys(PARTNER_JOB_TRANSITIONS), "DECLINE"];
    if (!requestId || !validActions.includes(action)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    if (await rateLimited(res, "partner_job_action_user", authUser.uid, 120, 60 * 60 * 1000)) return;

    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const config = await loadPlansConfig(db);
      const planId = resolveEffectivePlanId(partner.data, config);
      const plan = config.plans[planId];
      const partnerRef = db.collection("partners").doc(partner.id);
      const reqRef = db.collection("serviceRequests").doc(requestId);

      let activeCount = 0;
      if (action === "ACCEPT" && plan.maxActiveJobs !== null) {
        const activeSnap = await db
          .collection("serviceRequests")
          .where("assignedPartnerId", "==", partner.id)
          .where("status", "in", PARTNER_ACTIVE_STATUSES)
          .limit(50)
          .get();
        activeCount = activeSnap.size;
        if (activeCount >= plan.maxActiveJobs) {
          return res.status(409).json({
            success: false,
            error: `Limite atteinte : votre offre ${plan.name} permet ${plan.maxActiveJobs} intervention(s) en même temps. Terminez-en une ou passez à une offre supérieure.`,
          });
        }
      }

      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(reqRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Demande introuvable." } };
        const r: any = snap.data();
        const nowIso = new Date().toISOString();

        if (action === "ACCEPT") {
          if (!(partner.data.serviceCategories || []).includes(r.category)) {
            return { status: 403, body: { success: false, error: "Cette demande n'est pas dans vos catégories." } };
          }
          if ((r.rejectedPartnerIds || []).includes(partner.id)) {
            return { status: 403, body: { success: false, error: "Vous avez déjà décliné cette demande." } };
          }
          const t = PARTNER_JOB_TRANSITIONS.ACCEPT;
          if (!t.from.includes(r.status)) {
            return { status: 409, body: { success: false, error: "Cette demande n'est plus disponible." } };
          }
          if (r.assignedPartnerId && r.assignedPartnerId !== partner.id) {
            return { status: 409, body: { success: false, error: "Un autre prestataire l'a déjà prise." } };
          }
          tx.update(reqRef, { status: t.to, assignedPartnerId: partner.id, acceptedAt: nowIso, updatedAt: nowIso });
          return { status: 200, body: { success: true, status: t.to } };
        }

        // Toutes les autres actions : la demande doit m'être attribuée.
        if (r.assignedPartnerId !== partner.id) {
          return { status: 403, body: { success: false, error: "Cette intervention ne vous est pas attribuée." } };
        }

        if (action === "DECLINE") {
          if (!["SENT", "MATCHED", "ACCEPTED"].includes(r.status)) {
            return { status: 409, body: { success: false, error: "Vous ne pouvez plus vous désister à ce stade." } };
          }
          const rejected = Array.from(new Set([...(r.rejectedPartnerIds || []), partner.id]));
          tx.update(reqRef, {
            status: "SEARCHING",
            assignedPartnerId: null,
            rejectedPartnerIds: rejected,
            updatedAt: nowIso,
          });
          return { status: 200, body: { success: true, status: "SEARCHING" } };
        }

        const t = PARTNER_JOB_TRANSITIONS[action];
        if (!t.from.includes(r.status)) {
          return { status: 409, body: { success: false, error: "Cette étape n'est pas possible maintenant." } };
        }
        const update: any = { status: t.to, updatedAt: nowIso };
        if (action === "COMPLETE") {
          const amount = Math.max(0, Math.round(Number(r.estimatedPrice) || 0));
          const { commission, partnerNet } = computePartnerCommission(amount, plan.commissionRate);
          update.completedAt = nowIso;
          update.partnerCommission = { amountXof: amount, ratePercent: plan.commissionRate, commissionXof: commission, partnerNetXof: partnerNet, planId, status: "DUE" };
          tx.update(partnerRef, {
            completedJobsCount: (Number(partner.data.completedJobsCount) || 0) + 1,
            updatedAt: nowIso,
          });
        }
        tx.update(reqRef, update);
        return { status: 200, body: { success: true, status: t.to, ...(update.partnerCommission ? { commission: update.partnerCommission } : {}) } };
      });

      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[partner/requests/action]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Abonnement à une offre payante (débit des crédits AfriSOS)
  // ---------------------------------------------------------------------------
  app.post("/api/partner/plan/subscribe", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const planId = String(req.body?.planId || "") as PartnerPlanId;
    if (!PARTNER_PLAN_IDS.includes(planId) || planId === "BASIC") {
      return res.status(400).json({ success: false, error: "Offre invalide." });
    }
    if (await rateLimited(res, "partner_plan_subscribe_user", authUser.uid, 10, 60 * 60 * 1000)) return;

    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const config = await loadPlansConfig(db);
      const plan = config.plans[planId];
      if (!plan.enabled) return res.status(400).json({ success: false, error: "Cette offre n'est pas disponible." });

      const accountRef = db.collection("creditAccounts").doc(authUser.uid);
      const partnerRef = db.collection("partners").doc(partner.id);
      const ledgerId = `cld_partner_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const out = await db.runTransaction(async (tx: any) => {
        const [accSnap, pSnap] = await Promise.all([tx.get(accountRef), tx.get(partnerRef)]);
        const acc: any = accSnap.exists ? accSnap.data() : {};
        const available = Number(acc.availableCredits) || 0;
        if (available < plan.priceXof) {
          return { ok: false as const, error: `Crédits insuffisants : il vous faut ${plan.priceXof} FCFA, vous avez ${available} FCFA. Rechargez votre Wallet.` };
        }
        const pd: any = pSnap.data() || {};
        const now = Date.now();
        const curExp = pd.planExpiresAt ? Date.parse(pd.planExpiresAt) : NaN;
        // Renouvellement de la même offre encore active : les jours s'ajoutent.
        const base = pd.planId === planId && Number.isFinite(curExp) && curExp > now ? curExp : now;
        const expiresAt = new Date(base + config.periodDays * 24 * 60 * 60 * 1000).toISOString();
        const nowIso = new Date(now).toISOString();

        tx.set(accountRef, { userId: authUser.uid, availableCredits: available - plan.priceXof, heldCredits: Number(acc.heldCredits) || 0, currency: "XOF", updatedAt: nowIso }, { merge: true });
        tx.set(db.collection("creditLedger").doc(ledgerId), {
          id: ledgerId,
          userId: authUser.uid,
          type: "PARTNER_PLAN_PURCHASE",
          amount: plan.priceXof,
          currency: "XOF",
          relatedEntityId: planId,
          status: "VALIDATED",
          validatedBy: `Abonnement prestataire ${plan.name}`,
          createdAt: nowIso,
        });
        tx.update(partnerRef, { planId, planExpiresAt: expiresAt, commissionRate: plan.commissionRate, updatedAt: nowIso });
        return { ok: true as const, expiresAt };
      });

      if (!out.ok) return res.status(402).json({ success: false, error: out.error });
      return res.json({ success: true, planId, planExpiresAt: out.expiresAt });
    } catch (err: any) {
      console.error("[partner/plan/subscribe]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Fondateur : candidatures, validation, offres
  // ---------------------------------------------------------------------------
  async function founderOnly(req: express.Request, res: express.Response): Promise<{ db: any; uid?: string; email?: string } | null> {
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ success: false, error: auth.error || "Accès réservé au Fondateur." });
      return null;
    }
    const db = getAdminDb();
    if (!db) {
      res.status(503).json({ success: false, error: "Base de données non disponible." });
      return null;
    }
    return { db, uid: auth.uid, email: auth.email };
  }

  app.get("/api/admin/partner/applications", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const status = String(req.query.status || "PENDING");
      let q: any = f.db.collection("partnerApplications");
      if (["PENDING", "APPROVED", "REJECTED"].includes(status)) q = q.where("status", "==", status);
      const snap = await q.limit(100).get();
      const items = snap.docs
        .map((d: any) => ({ uid: d.id, ...d.data() }))
        .sort((a: any, b: any) => String(b.submittedAt || b.createdAt).localeCompare(String(a.submittedAt || a.createdAt)));
      return res.json({ success: true, applications: items });
    } catch (err: any) {
      console.error("[admin/partner/applications]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/admin/partner/review", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const applicantUid = cleanText(req.body?.applicantUid, 128);
    const decision = String(req.body?.decision || "");
    const reason = cleanText(req.body?.reason, 300);
    if (!applicantUid || !["APPROVED", "REJECTED"].includes(decision)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    if (decision === "REJECTED" && reason.length < 3) {
      return res.status(400).json({ success: false, error: "Indiquez le motif du refus." });
    }
    try {
      const appRef = f.db.collection("partnerApplications").doc(applicantUid);
      const snap = await appRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Candidature introuvable." });
      const a: any = snap.data();
      const nowIso = new Date().toISOString();

      if (decision === "APPROVED") {
        const config = await loadPlansConfig(f.db);
        const partnerId = `part_${applicantUid}`;
        const partnerRef = f.db.collection("partners").doc(partnerId);
        await partnerRef.set(
          {
            partnerId,
            userId: applicantUid,
            businessName: a.businessName,
            displayName: a.displayName || a.businessName,
            serviceCategories: a.categories || [],
            status: "ACTIVE",
            verificationStatus: "VERIFIED",
            trustScore: 50,
            rating: 0,
            reviewCount: 0,
            acceptanceRate: 0,
            avgResponseTimeMins: 0,
            completedJobsCount: 0,
            cancellationRate: 0,
            location: { lat: a.lat ?? 5.30966, lng: a.lng ?? -4.01266, zone: a.zone || "", city: a.city || "" },
            availability: "OFFLINE",
            commissionRate: config.plans.BASIC.commissionRate,
            planId: "BASIC",
            planExpiresAt: null,
            isDemo: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await partnerRef.collection("private").doc("contact").set({ partnerId, contactPhone: a.phone, updatedAt: nowIso }, { merge: true });
      }

      await appRef.update({
        status: decision,
        rejectionReason: decision === "REJECTED" ? reason : null,
        reviewedAt: nowIso,
        reviewedBy: f.uid || f.email || "founder",
        updatedAt: nowIso,
      });
      try {
        await f.db.collection("adminAuditLogs").add({
          action: decision === "APPROVED" ? "PARTNER_APPROVED" : "PARTNER_REJECTED",
          targetUid: applicantUid,
          by: f.uid || f.email || "founder",
          at: nowIso,
        });
      } catch {
        /* journal facultatif */
      }
      return res.json({ success: true, decision });
    } catch (err: any) {
      console.error("[admin/partner/review]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/admin/partner/plans", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const config = await loadPlansConfig(f.db);
    return res.json({ success: true, config });
  });

  app.post("/api/admin/partner/plans", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const config = normalizePartnerPlansConfig(req.body?.config);
      await f.db.collection("partnerPlans").doc("config").set({ ...config, updatedAt: new Date().toISOString(), updatedBy: f.uid || f.email || "founder" });
      return res.json({ success: true, config });
    } catch (err: any) {
      console.error("[admin/partner/plans]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Lien signé court (5 min) pour voir les pièces d'une candidature : réutilise la route Fondateur existante,
  // qui accepte désormais le préfixe partners/applications/.
}
