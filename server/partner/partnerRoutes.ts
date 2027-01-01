import { proximity } from "../../src/shared/partnerMatching";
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
import { jobPriceXof, parseQuoteInput, quoteBlocksProgress } from "../../src/shared/serviceQuote";
import {
  DOSSIER_DOC_IDS,
  ID_TYPE_IDS,
  LEGAL_FORM_IDS,
  PAYMENT_IDS,
  classifyDossier,
} from "../../src/shared/partnerDossier";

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
  /** Identifiant du Fondateur : reçoit les notifications de modération (signalements, avis). */
  founderUid?: string;
  /** Push temps réel au Fondateur (non bloquant). */
  pushFounder?: (title: string, body: string, data: any) => void;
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

const FOUNDER_NOTIFY_UID = "kdeTDfUnE9PlbxzXAA4o5d4gcVw2";

async function notifyUser(db: any, uid: string, title: string, message: string, metadata?: Record<string, unknown>) {
  if (!uid) return;
  try {
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await db.collection("users").doc(uid).collection("notifications").doc(id).set({
      id,
      title,
      message,
      type: "system",
      read: false,
      createdAt: new Date().toISOString(),
      metadata: metadata || null,
    });
  } catch (err: any) {
    console.warn("[partner] notification", err?.message || err);
  }
}

/**
 * Prélève la commission d'une intervention sur le solde du prestataire.
 * N'est appelé qu'après confirmation du client, ou automatiquement 24 h après la fin sans contestation,
 * ou par décision du Fondateur. Si le solde est insuffisant, le manque est mémorisé (commissionOwedXof).
 */
async function settleCommission(db: any, requestId: string, settledBy: string): Promise<{ ok: boolean; error?: string; charged?: number; shortfall?: number; partnerUid?: string }> {
  const reqRef = db.collection("serviceRequests").doc(requestId);
  const ledgerId = `cld_commission_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return db.runTransaction(async (tx: any) => {
    const rs = await tx.get(reqRef);
    if (!rs.exists) return { ok: false, error: "Demande introuvable." };
    const r: any = rs.data();
    const pc = r.partnerCommission;
    if (!pc || pc.status !== "PENDING_CONFIRMATION") return { ok: false, error: "Aucune commission en attente." };
    const partnerRef = db.collection("partners").doc(r.assignedPartnerId);
    const ps = await tx.get(partnerRef);
    const pd: any = ps.data() || {};
    const accRef = db.collection("creditAccounts").doc(pd.userId);
    const as = await tx.get(accRef);
    const acc: any = as.exists ? as.data() : {};
    const available = Number(acc.availableCredits) || 0;
    const due = Math.max(0, Math.round(Number(pc.commissionXof) || 0));
    const charged = Math.min(available, due);
    const shortfall = due - charged;
    const nowIso = new Date().toISOString();
    if (charged > 0) {
      tx.set(accRef, { userId: pd.userId, availableCredits: available - charged, heldCredits: Number(acc.heldCredits) || 0, currency: "XOF", updatedAt: nowIso }, { merge: true });
      tx.set(db.collection("creditLedger").doc(ledgerId), {
        id: ledgerId,
        userId: pd.userId,
        type: "PARTNER_COMMISSION",
        amount: charged,
        currency: "XOF",
        relatedEntityId: requestId,
        status: "VALIDATED",
        validatedBy: `Commission AfriSOS (${pc.ratePercent} %)`,
        createdAt: nowIso,
      });
    }
    if (shortfall > 0) {
      tx.update(partnerRef, { commissionOwedXof: (Number(pd.commissionOwedXof) || 0) + shortfall, updatedAt: nowIso });
    }
    tx.update(reqRef, {
      partnerCommission: { ...pc, status: shortfall > 0 ? "PARTIAL" : "CHARGED", chargedXof: charged, shortfallXof: shortfall, settledAt: nowIso, settledBy, ledgerId: charged > 0 ? ledgerId : null },
      updatedAt: nowIso,
    });
    return { ok: true, charged, shortfall, partnerUid: pd.userId };
  });
}

/** Récupère d'abord ce que le prestataire doit encore (solde insuffisant lors d'une commission précédente). */
async function collectOwed(db: any, partnerId: string): Promise<{ ok: boolean; owed: number }> {
  const partnerRef = db.collection("partners").doc(partnerId);
  const ledgerId = `cld_commission_owed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return db.runTransaction(async (tx: any) => {
    const ps = await tx.get(partnerRef);
    const pd: any = ps.data() || {};
    const owed = Math.max(0, Math.round(Number(pd.commissionOwedXof) || 0));
    if (owed === 0) return { ok: true, owed: 0 };
    const accRef = db.collection("creditAccounts").doc(pd.userId);
    const as = await tx.get(accRef);
    const acc: any = as.exists ? as.data() : {};
    const available = Number(acc.availableCredits) || 0;
    if (available < owed) return { ok: false, owed };
    const nowIso = new Date().toISOString();
    tx.set(accRef, { userId: pd.userId, availableCredits: available - owed, heldCredits: Number(acc.heldCredits) || 0, currency: "XOF", updatedAt: nowIso }, { merge: true });
    tx.set(db.collection("creditLedger").doc(ledgerId), { id: ledgerId, userId: pd.userId, type: "PARTNER_COMMISSION", amount: owed, currency: "XOF", relatedEntityId: partnerId, status: "VALIDATED", validatedBy: "Commission AfriSOS en retard", createdAt: nowIso });
    tx.update(partnerRef, { commissionOwedXof: 0, updatedAt: nowIso });
    return { ok: true, owed: 0 };
  });
}

async function findPartnerByUid(db: any, uid: string): Promise<{ id: string; data: any } | null> {
  const snap = await db.collection("partners").where("userId", "==", uid).limit(1).get();
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, data: d.data() };
}

/** Vue sûre d'une fiche prestataire pour son propriétaire (jamais de champ interne inutile). */
/** Délai (en heures) pendant lequel un candidat peut encore modifier son dossier après l'envoi. Réglable par le Fondateur. */
const EDIT_WINDOW_DOC = "partnerApplicationSettings";
let editWindowCache: { hours: number; at: number } | null = null;
async function readEditWindowHours(db: any): Promise<number> {
  if (editWindowCache && Date.now() - editWindowCache.at < 20000) return editWindowCache.hours;
  let hours = Number(process.env.PARTNER_EDIT_WINDOW_HOURS);
  if (!Number.isFinite(hours) || hours <= 0) hours = 6;
  try {
    const snap = await db.collection("systemSettings").doc(EDIT_WINDOW_DOC).get();
    const h = Number(snap.exists ? snap.data()?.editWindowHours : NaN);
    if (Number.isFinite(h) && h >= 0) hours = h;
  } catch {
    /* valeur par défaut */
  }
  hours = Math.min(hours, 72);
  editWindowCache = { hours, at: Date.now() };
  return hours;
}
function editableUntilIso(app: any, hours: number): string | null {
  if (!app || app.status !== "PENDING" || !(hours > 0)) return null;
  const t = Date.parse(app.submittedAt || app.createdAt || "");
  if (!Number.isFinite(t)) return null;
  const end = t + hours * 3600 * 1000;
  return end > Date.now() ? new Date(end).toISOString() : null;
}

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
    dossierTier: data.dossierTier || null,
  };
}

function jobView(id: string, r: any, forOpenList: boolean) {
  const base = {
    requestId: id,
    category: r.category,
    urgency: r.urgency,
    status: r.status,
    estimatedPrice: r.estimatedPrice || 0,
    needsQuote: r.needsQuote === true,
    quote: r.quote || null,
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
    // Le numéro du client n'apparaît qu'une fois l'intervention acceptée.
    clientPhone: ["ACCEPTED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS"].includes(String(r.status)) ? cleanText(r.clientPhone, 24) : null,
  };
}

/**
 * Passage automatique (toutes les 15 min, lancé par server.ts) : rappels au client à 2 h / 12 h / 24 h,
 * puis validation automatique à 24 h. Même logique que le déclenchement à l'ouverture de l'espace prestataire
 * (les rappels déjà envoyés sont mémorisés, donc rien n'est envoyé deux fois).
 */
export async function runPartnerCommissionTick(db: any): Promise<{ reminded: number; settled: number }> {
  let reminded = 0;
  let settled = 0;
  const snap = await db.collection("serviceRequests").where("partnerCommission.status", "==", "PENDING_CONFIRMATION").limit(100).get();
  const nowMs = Date.now();
  for (const d of snap.docs) {
    const r: any = d.data();
    const pc = r.partnerCommission;
    if (!pc) continue;
    try {
      if (r.completedAt && r.userId) {
        const age = (nowMs - Date.parse(r.completedAt)) / 3600000;
        const sent: string[] = Array.isArray(pc.remindersSent) ? pc.remindersSent : [];
        const due = [2, 12, 24].filter(h => age >= h && !sent.includes(`h${h}`));
        if (due.length) {
          await d.ref.update({ "partnerCommission.remindersSent": [...sent, ...due.map(h => `h${h}`)] });
          await notifyUser(db, r.userId, "Votre intervention est-elle terminée ?", "Confirmez dans Services : le travail a-t-il été fait ? Sans réponse, elle sera validée automatiquement 24 h après la fin.", { requestId: d.id, reminder: `h${due[due.length - 1]}` });
          reminded += 1;
        }
      }
      if (pc.dueAt && Date.parse(pc.dueAt) <= nowMs) {
        const sr = await settleCommission(db, d.id, "AUTO_24H");
        if (sr.ok) settled += 1;
      }
    } catch (e: any) {
      console.warn("[partner tick]", d.id, e?.message || e);
    }
  }
  return { reminded, settled };
}

export function registerPartnerRoutes(app: express.Express, deps: PartnerRoutesDeps) {
  const {
    getAdminDb,
    authenticateFirebaseRequest,
    rejectIfEmailUnverified,
    assertModuleOperationalForCitizen,
    verifyFounderAuth,
    consumeFirestoreRateLimit,
    founderUid,
    pushFounder,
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
  // Le candidat relit son dossier pour le modifier (seulement pendant le délai autorisé).
  app.get("/api/partner/application", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    try {
      const snap = await db.collection("partnerApplications").doc(authUser.uid).get();
      const a: any = snap.exists ? snap.data() : null;
      const editableUntil = editableUntilIso(a, await readEditWindowHours(db));
      if (!a || !editableUntil) return res.status(409).json({ success: false, error: "Le délai de modification est dépassé." });
      const { verification, duplicateOf, classification, reviewedBy, ...own } = a;
      return res.json({ success: true, editableUntil, application: own });
    } catch (err: any) {
      console.error("[partner/application]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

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
      const editHours = await readEditWindowHours(db);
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
              tier: a.classification?.tier || null,
              editableUntil: editableUntilIso(a, editHours),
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

    // --- Dossier détaillé (tous les champs ajoutés sont facultatifs côté serveur sauf identité + adresse) ---
    const providerType = b.providerType === "COMPANY" ? "COMPANY" : "INDIVIDUAL";
    const legalForm = LEGAL_FORM_IDS.includes(String(b.legalForm)) ? String(b.legalForm) : "INFORMEL";
    const rccmNumber = cleanText(b.rccmNumber, 40).toUpperCase();
    const hasRccm = b.hasRccm === true || rccmNumber.length > 0;
    const rccmDate = cleanText(b.rccmDate, 10);
    const nccNumber = cleanText(b.nccNumber, 30).toUpperCase();
    const fullName = cleanText(b.fullName, 100);
    const birthDate = cleanText(b.birthDate, 10);
    const nationality = cleanText(b.nationality, 40);
    const idType = ID_TYPE_IDS.includes(String(b.idType)) ? String(b.idType) : "";
    const idNumber = cleanText(b.idNumber, 40).toUpperCase();
    const idExpiry = cleanText(b.idExpiry, 10);
    const homeAddress = cleanText(b.homeAddress, 160);
    const whatsapp = b.whatsapp ? normalizePhone(String(b.whatsapp)) || "" : "";
    const proEmail = cleanText(b.proEmail, 100).toLowerCase();
    const emergencyName = cleanText(b.emergencyName, 80);
    const emergencyPhone = b.emergencyPhone ? normalizePhone(String(b.emergencyPhone)) || "" : "";
    const address = cleanText(b.address, 200);
    const commune = cleanText(b.commune, 60);
    const landmark = cleanText(b.landmark, 160);
    const locationType = ["FIXED", "MOBILE", "BOTH"].includes(String(b.locationType)) ? String(b.locationType) : "FIXED";
    const radiusKm = Math.min(200, Math.max(0, Math.round(Number(b.radiusKm) || 0)));
    const gpsAccuracyRaw = Number(b.gpsAccuracy);
    const gpsAccuracy = Number.isFinite(gpsAccuracyRaw) && gpsAccuracyRaw >= 0 ? Math.round(gpsAccuracyRaw) : null;
    const available247 = b.available247 === true;
    const hours = cleanText(b.hours, 120);
    const teamSize = Math.min(500, Math.max(1, Math.round(Number(b.teamSize) || 1)));
    const equipment = cleanText(b.equipment, 300);
    const priceInfo = cleanText(b.priceInfo, 300);
    const certifications = cleanText(b.certifications, 300);
    const social = cleanText(b.social, 160);
    const languages: string[] = Array.isArray(b.languages) ? b.languages.map((x: unknown) => cleanText(x, 20)).filter(Boolean).slice(0, 8) : [];
    const payments: string[] = Array.isArray(b.payments)
      ? Array.from(new Set<string>(b.payments.map((x: unknown) => String(x)).filter((x: string) => PAYMENT_IDS.includes(x))))
      : [];
    const references = (Array.isArray(b.references) ? b.references : [])
      .slice(0, 2)
      .map((r: any) => ({
        name: cleanText(r?.name, 80),
        phone: normalizePhone(String(r?.phone || "")) || "",
        relation: cleanText(r?.relation, 40),
      }))
      .filter((r: any) => r.name && r.phone);
    if (fullName.length < 3) return res.status(400).json({ success: false, error: "Indiquez votre nom complet tel qu'il figure sur la pièce." });
    if (!idType || idNumber.length < 4) return res.status(400).json({ success: false, error: "Indiquez le type et le numéro de votre pièce d'identité." });
    if (address.length < 5 && commune.length < 2) {
      return res.status(400).json({ success: false, error: "Indiquez l'adresse de votre service ou votre commune." });
    }
    if (hasRccm && rccmNumber.length < 4) {
      return res.status(400).json({ success: false, error: "Indiquez votre numéro RCCM (ou cochez « pas encore de RCCM »)." });
    }

    // Pièces justificatives : doivent venir du dossier privé de CET utilisateur.
    const expectedPrefix = `${APPLICATION_FOLDER}/${authUser.uid}/`;
    const docs: Record<string, string> = {};
    const rawDocs = b.docs && typeof b.docs === "object" ? b.docs : {};
    // Compatibilité avec l'ancien formulaire (3 pièces).
    const legacy: Record<string, unknown> = { id_front: b.idDocKey, selfie: b.selfieKey, activity_proof: b.proofKey };
    for (const id of DOSSIER_DOC_IDS) {
      const k = String(rawDocs[id] || legacy[id] || "");
      if (!k) continue;
      if (!k.startsWith(expectedPrefix) || k.includes("..") || k.length > 400) {
        return res.status(400).json({ success: false, error: "Fichier invalide : téléversez à nouveau vos documents." });
      }
      docs[id] = k;
    }
    if (!docs.id_front || !docs.selfie) {
      return res.status(400).json({ success: false, error: "La pièce d'identité et un selfie sont obligatoires." });
    }
    const idDocKey = docs.id_front;
    const selfieKey = docs.selfie;
    const proofKey = docs.activity_proof || docs.rccm || "";

    let lat: number | null = null;
    let lng: number | null = null;
    if (b.lat !== null && b.lat !== undefined && b.lat !== "" && Number.isFinite(Number(b.lat)) && Number.isFinite(Number(b.lng)) && Math.abs(Number(b.lat)) <= 90 && Math.abs(Number(b.lng)) <= 180) {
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
      const prevApp: any = snap.exists ? snap.data() : null;
      if (prevApp?.status === "PENDING" && !editableUntilIso(prevApp, await readEditWindowHours(db))) {
        return res.status(409).json({ success: false, error: "Votre candidature est en cours d'examen : le délai de modification est dépassé." });
      }
      const nowIso = new Date().toISOString();
      // Doublons : même pièce / RCCM / NCC / téléphone dans un autre dossier.
      const duplicateOf = new Set<string>();
      const dupChecks: Array<[string, string]> = [["idNumber", idNumber], ["rccmNumber", rccmNumber], ["nccNumber", nccNumber], ["phone", phone]];
      for (const [field, value] of dupChecks) {
        if (!value) continue;
        try {
          const q = await db.collection("partnerApplications").where(field, "==", value).limit(5).get();
          q.docs.forEach((d: any) => {
            if (d.id !== authUser.uid) duplicateOf.add(d.id);
          });
        } catch {
          /* contrôle facultatif */
        }
      }
      const dossier = {
        providerType, legalForm, hasRccm, rccmNumber, rccmDate, nccNumber, fullName, birthDate, nationality,
        idType, idNumber, idExpiry, homeAddress, whatsapp, proEmail, emergencyName, emergencyPhone,
        address, commune, landmark, locationType, radiusKm, gpsAccuracy, available247, hours, teamSize,
        equipment, priceInfo, certifications, social, languages, payments, references,
      };
      const classification = classifyDossier({ ...dossier, phone, lat, lng, experienceYears, description, docs }, Array.from(duplicateOf));
      await ref.set({
        ...dossier,
        docs,
        duplicateOf: Array.from(duplicateOf),
        classification: { tier: classification.tier, score: classification.score, flags: classification.flags },
        verification: null,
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
        submittedAt: prevApp?.status === "PENDING" ? prevApp.submittedAt || nowIso : nowIso,
        lastEditedAt: prevApp?.status === "PENDING" ? nowIso : null,
      });
      // Notifications en temps réel : le Fondateur est prévenu, le candidat reçoit un accusé de réception.
      const isEdit = prevApp?.status === "PENDING";
      await notifyUser(
        db,
        FOUNDER_NOTIFY_UID,
        isEdit ? "Candidature prestataire modifiée" : "Nouvelle candidature prestataire",
        `${businessName} (${fullName}) — classement ${classification.tier}, ${classification.score}/100.${classification.flags.length ? ` ⚠ ${classification.flags[0]}` : ""}`,
        { kind: "partner_application", applicantUid: authUser.uid, tier: classification.tier }
      );
      if (!isEdit) {
        await notifyUser(db, authUser.uid, "Candidature reçue", "Votre dossier est bien arrivé. Vous serez prévenu dès qu'il aura été examiné.", { kind: "partner_application_received" });
      }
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
        // Demande réservée à un prestataire choisi (payant) : les autres la voient seulement à la fin du délai.
        .filter((r: any) => !(r.chosenPartnerId && r.chosenPartnerId !== partner.id && r.choiceStatus === "PENDING" && String(r.choiceExpiresAt || "") > new Date().toISOString()))
        .map((r: any) => ({ r, px: proximity(partner.data.location, r.location) }))
        // Proximité d'abord : on n'affiche pas une demande située hors de la zone du prestataire.
        .filter(x => x.px.inRange)
        .sort((a: any, b: any) => {
          const da = a.px.distanceKm, db2 = b.px.distanceKm;
          if (da !== null && db2 !== null && da !== db2) return da - db2;
          if ((da === null) !== (db2 === null)) return da === null ? 1 : -1;
          return String(b.r.createdAt).localeCompare(String(a.r.createdAt));
        })
        .slice(0, 20)
        .map((x: any) => ({
          ...jobView(x.r.id, x.r, true),
          distanceKm: x.px.distanceKm,
          chosenForMe: x.r.chosenPartnerId === partner.id && x.r.choiceStatus === "PENDING" && String(x.r.choiceExpiresAt || "") > new Date().toISOString(),
          choiceExpiresAt: x.r.chosenPartnerId === partner.id ? x.r.choiceExpiresAt || null : null,
        }));

      // Règlement automatique : commissions non contestées 24 h après la fin de l'intervention.
      const nowMs = Date.now();
      for (const d of mineSnap.docs) {
        const pc = (d.data() as any).partnerCommission;
        // Rappels au client (2 h, 12 h, 24 h après la fin) tant qu'il n'a pas confirmé.
        if (pc && pc.status === "PENDING_CONFIRMATION" && (d.data() as any).completedAt) {
          try {
            const age = (nowMs - Date.parse((d.data() as any).completedAt)) / 3600000;
            const sent: string[] = Array.isArray(pc.remindersSent) ? pc.remindersSent : [];
            const due = [2, 12, 24].filter(h => age >= h && !sent.includes(`h${h}`));
            const citizen = (d.data() as any).userId;
            if (due.length && citizen) {
              const key = `h${due[due.length - 1]}`;
              await d.ref.update({ "partnerCommission.remindersSent": [...sent, ...due.map(h => `h${h}`)] });
              await notifyUser(db, citizen, "Votre intervention est-elle terminée ?", "Confirmez dans Services : le travail a-t-il été fait ? Sans réponse, elle sera validée automatiquement 24 h après la fin.", { requestId: d.id, reminder: key });
            }
          } catch (e: any) {
            console.warn("[partner] rappel client", e?.message || e);
          }
        }
        if (pc && pc.status === "PENDING_CONFIRMATION" && pc.dueAt && Date.parse(pc.dueAt) <= nowMs) {
          try {
            const sr = await settleCommission(db, d.id, "AUTO_24H");
            if (sr.ok) {
              const fresh = await db.collection("serviceRequests").doc(d.id).get();
              (mineSnap.docs.find((x: any) => x.id === d.id) as any)._override = fresh.data();
            }
          } catch (e: any) {
            console.warn("[partner] auto settle", e?.message || e);
          }
        }
      }

      const mine = mineSnap.docs
        .map((d: any) => ({ id: d.id, ...((d as any)._override || d.data()) }))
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
    // Fiche de devis jointe à l'acceptation (obligatoire si le client a coché la case)
    const quoteIn = action === "ACCEPT" && req.body?.quote ? parseQuoteInput(req.body.quote) : null;
    if (quoteIn && !quoteIn.ok) return res.status(400).json({ success: false, error: quoteIn.error });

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

      if (action === "ACCEPT") {
        // Solde minimum : le prestataire doit pouvoir payer la commission de cette intervention.
        const owedResult = await collectOwed(db, partner.id);
        if (!owedResult.ok) {
          return res.status(402).json({ success: false, error: `Vous devez encore ${owedResult.owed.toLocaleString()} FCFA de commission. Rechargez votre Wallet pour accepter de nouvelles demandes.` });
        }
        const preSnap = await db.collection("serviceRequests").doc(requestId).get();
        if (preSnap.exists && (preSnap.data() as any)?.needsQuote === true && !quoteIn?.ok) {
          return res.status(400).json({ success: false, error: "Le client demande un devis : remplissez la fiche de devis pour accepter." });
        }
        const expected = computePartnerCommission(quoteIn?.ok ? quoteIn.quote.total : Number(preSnap.data()?.estimatedPrice) || 0, plan.commissionRate).commission;
        if (expected > 0) {
          const accSnap = await db.collection("creditAccounts").doc(authUser.uid).get();
          const balance = Number(accSnap.data()?.availableCredits) || 0;
          if (balance < expected) {
            return res.status(402).json({ success: false, error: `Solde insuffisant : gardez au moins ${expected.toLocaleString()} FCFA dans votre Wallet pour couvrir la commission de cette intervention (vous avez ${balance.toLocaleString()} FCFA).` });
          }
        }
      }

      let activeCount = 0;
      if (action === "ACCEPT" && plan.maxActiveJobs !== null) {
        const activeSnap = await db
          .collection("serviceRequests")
          .where("assignedPartnerId", "==", partner.id)
          .where("status", "in", PARTNER_ACTIVE_STATUSES)
          .limit(50)
          .get();
        // Seules les interventions réellement acceptées comptent (pas les demandes simplement envoyées).
        activeCount = activeSnap.docs.filter((d: any) => !['SENT', 'MATCHED'].includes(String(d.data()?.status))).length;
        if (activeCount >= plan.maxActiveJobs) {
          return res.status(409).json({
            success: false,
            error: `Limite atteinte : votre offre ${plan.name} permet ${plan.maxActiveJobs} intervention(s) en même temps. Terminez-en une ou passez à une offre supérieure.`,
          });
        }
      }

      let partnerPhoneForClient = "";
      if (action === "ACCEPT") {
        try {
          const cs = await db.collection("partners").doc(partner.id).collection("private").doc("contact").get();
          partnerPhoneForClient = cs.exists ? String((cs.data() as any)?.contactPhone || "").slice(0, 24) : "";
        } catch { /* sans numéro : le client passera par AfriSOS */ }
      }

      let citizenToNotify: string | null = null;
      let citizenQuoteNotify: string | null = null;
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
          // Garde-fou final, DANS la transaction : le solde doit couvrir la commission de cette
          // intervention + celles déjà acceptées + celles terminées mais pas encore prélevées.
          // Deux clics rapides sur deux demandes ne peuvent donc pas passer ensemble.
          const accRefTx = db.collection("creditAccounts").doc(authUser.uid);
          const activeQ = db.collection("serviceRequests").where("assignedPartnerId", "==", partner.id).where("status", "in", PARTNER_ACTIVE_STATUSES).limit(50);
          const [partnerTx, accTx, activeTx] = await Promise.all([tx.get(partnerRef), tx.get(accRefTx), tx.get(activeQ)]);
          void partnerTx; // lecture volontaire : sert de verrou entre deux acceptations simultanées
          let reserved = 0;
          let acceptedCount = 0;
          for (const d of activeTx.docs) {
            const x: any = d.data();
            if (d.id === requestId || ["SENT", "MATCHED"].includes(String(x.status))) continue;
            acceptedCount += 1;
            reserved += computePartnerCommission(jobPriceXof(x), plan.commissionRate).commission;
          }
          let unconfirmedCount = 0;
          try {
            const pendQ = db.collection("serviceRequests").where("assignedPartnerId", "==", partner.id).where("partnerCommission.status", "in", ["PENDING_CONFIRMATION", "DISPUTED"]).limit(50);
            const pendTx = await tx.get(pendQ);
            for (const d of pendTx.docs) {
              reserved += Number((d.data() as any).partnerCommission?.commissionXof) || 0;
              if ((d.data() as any).partnerCommission?.status === "PENDING_CONFIRMATION") unconfirmedCount += 1;
            }
          } catch (e) {
            console.warn("[partner] lecture commissions en attente impossible:", (e as any)?.message || e);
          }
          if (plan.maxActiveJobs !== null && acceptedCount >= plan.maxActiveJobs) {
            return { status: 409, body: { success: false, error: `Limite atteinte : votre offre ${plan.name} permet ${plan.maxActiveJobs} intervention(s) en même temps. Terminez-en une ou passez à une offre supérieure.` } };
          }
          if (unconfirmedCount >= plan.maxUnconfirmedJobs) {
            return { status: 409, body: { success: false, error: `Vous avez ${unconfirmedCount} intervention(s) terminée(s) en attente de confirmation du client. Votre offre ${plan.name} en permet ${plan.maxUnconfirmedJobs}. Dès qu'un client confirme (ou après 24 h), vous pourrez accepter une nouvelle demande, ou passez à une offre supérieure.` } };
          }
          const thisCommission = computePartnerCommission(quoteIn?.ok ? quoteIn.quote.total : Number(r.estimatedPrice) || 0, plan.commissionRate).commission;
          const needed = reserved + thisCommission;
          const walletNow = Number((accTx.data() as any)?.availableCredits) || 0;
          if (thisCommission > 0 && walletNow < needed) {
            return { status: 402, body: { success: false, error: `Solde insuffisant : gardez au moins ${needed.toLocaleString()} FCFA dans votre Wallet pour couvrir les commissions de vos interventions en cours (vous avez ${walletNow.toLocaleString()} FCFA).` } };
          }
          if (r.needsQuote === true && !quoteIn?.ok) {
            return { status: 400, body: { success: false, error: "Le client demande un devis : remplissez la fiche de devis pour accepter." } };
          }
          tx.update(reqRef, {
            status: t.to, assignedPartnerId: partner.id, acceptedAt: nowIso, updatedAt: nowIso,
            ...(partnerPhoneForClient ? { partnerPhone: partnerPhoneForClient } : {}),
            ...(quoteIn?.ok ? { quote: { ...quoteIn.quote, status: "sent", sentAt: nowIso } } : {}),
          });
          if (quoteIn?.ok && r.userId) citizenQuoteNotify = r.userId;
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
            quote: null,
            updatedAt: nowIso,
          });
          return { status: 200, body: { success: true, status: "SEARCHING" } };
        }

        const t = PARTNER_JOB_TRANSITIONS[action];
        if (!t.from.includes(r.status)) {
          return { status: 409, body: { success: false, error: "Cette étape n'est pas possible maintenant." } };
        }
        if (quoteBlocksProgress(r)) {
          return { status: 409, body: { success: false, error: "Le client doit d'abord accepter votre devis avant de continuer." } };
        }
        const update: any = { status: t.to, updatedAt: nowIso };
        if (action === "COMPLETE") {
          const amount = jobPriceXof(r);
          const { commission, partnerNet } = computePartnerCommission(amount, plan.commissionRate);
          update.completedAt = nowIso;
          // La commission n'est PAS prélevée ici : elle attend la confirmation du client (ou 24 h sans contestation).
          update.partnerCommission = {
            amountXof: amount,
            ratePercent: plan.commissionRate,
            commissionXof: commission,
            partnerNetXof: partnerNet,
            planId,
            status: "PENDING_CONFIRMATION",
            dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          };
          citizenToNotify = r.userId || null;
          tx.update(partnerRef, {
            completedJobsCount: (Number(partner.data.completedJobsCount) || 0) + 1,
            updatedAt: nowIso,
          });
        }
        tx.update(reqRef, update);
        return { status: 200, body: { success: true, status: t.to, ...(update.partnerCommission ? { commission: update.partnerCommission } : {}) } };
      });

      if (citizenQuoteNotify && result.status === 200) {
        await notifyUser(db, citizenQuoteNotify, "Devis reçu", "Un prestataire a accepté votre demande et vous envoie son devis. Ouvrez Services pour l'accepter ou le refuser.", { requestId, kind: "partner_quote" });
      }
      if (citizenToNotify && result.status === 200) {
        await notifyUser(db, citizenToNotify, "Intervention terminée", "Le prestataire indique avoir terminé. Confirmez que le travail a bien été fait.", { requestId, kind: "partner_confirm" });
      }
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[partner/requests/action]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Abonnement à une offre payante (débit des crédits AfriSOS)
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Profil public & portfolio du prestataire
  // ---------------------------------------------------------------------------
  function sanitizeProfile(raw: any) {
    const list = (v: unknown, max: number, len: number) =>
      (Array.isArray(v) ? v : []).map(x => cleanText(x, len)).filter(Boolean).slice(0, max);
    const prices = (Array.isArray(raw?.prices) ? raw.prices : [])
      .map((x: any) => ({ label: cleanText(x?.label, 60), price: Math.max(0, Math.min(10_000_000, Math.round(Number(x?.price) || 0))) }))
      .filter((x: any) => x.label)
      .slice(0, 10);
    const portfolio = (Array.isArray(raw?.portfolio) ? raw.portfolio : [])
      .map((x: any, i: number) => ({
        id: cleanText(x?.id, 40) || `p${Date.now().toString(36)}${i}`,
        url: String(x?.url || "").trim().slice(0, 600),
        caption: cleanText(x?.caption, 120),
      }))
      .filter((x: any) => /^https:\/\//i.test(x.url))
      .slice(0, 12);
    const photo = String(raw?.photo || "").trim().slice(0, 600);
    return {
      photo: /^https:\/\//i.test(photo) ? photo : "",
      tagline: cleanText(raw?.tagline, 80),
      bio: cleanText(raw?.bio, 600),
      specialties: list(raw?.specialties, 8, 40),
      prices,
      hours: cleanText(raw?.hours, 120),
      zones: cleanText(raw?.zones, 120),
      portfolio,
    };
  }

  // Faits issus du dossier (non modifiables par le prestataire) : expérience, langues, paiements acceptés…
  async function loadFacts(db: any, uid: string, partnerData: any) {
    try {
      const a: any = (await db.collection("partnerApplications").doc(uid).get()).data() || {};
      return {
        experienceYears: Math.max(0, Math.round(Number(a.experienceYears) || 0)),
        languages: Array.isArray(a.languages) ? a.languages.map((x: unknown) => cleanText(x, 20)).filter(Boolean).slice(0, 8) : [],
        payments: Array.isArray(a.payments) ? a.payments.map((x: unknown) => cleanText(x, 20)).filter(Boolean).slice(0, 8) : [],
        providerType: cleanText(a.providerType, 20),
        memberSince: String(partnerData?.createdAt || ""),
      };
    } catch {
      return { memberSince: String(partnerData?.createdAt || "") };
    }
  }

  app.get("/api/partner/profile", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      return res.json({ success: true, profile: { ...sanitizeProfile(partner.data.profile || {}), facts: await loadFacts(db, authUser.uid, partner.data) } });
    } catch (err: any) {
      console.error("[partner/profile:get]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/partner/profile", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    if (await rateLimited(res, "partner_profile_user", authUser.uid, 40, 60 * 60 * 1000)) return;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const profile = { ...sanitizeProfile(req.body || {}), facts: await loadFacts(db, authUser.uid, partner.data), updatedAt: new Date().toISOString() };
      await db.collection("partners").doc(partner.id).update({ profile, updatedAt: profile.updatedAt });
      return res.json({ success: true, profile });
    } catch (err: any) {
      console.error("[partner/profile:set]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Statistiques du prestataire (calculées à partir de ses interventions)
  // ---------------------------------------------------------------------------
  app.get("/api/partner/stats", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    try {
      const partner = await findPartnerByUid(db, authUser.uid);
      if (!partner || partner.data.status !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Espace réservé aux prestataires validés." });
      }
      const snap = await db.collection("serviceRequests").where("assignedPartnerId", "==", partner.id).limit(300).get();
      const since30 = Date.now() - 30 * 24 * 3600 * 1000;
      let completed = 0;
      let inProgress = 0;
      let last30 = 0;
      let earnedNet = 0;
      let commissionPaid = 0;
      let commissionPending = 0;
      const reviews: any[] = [];
      for (const d of snap.docs) {
        const r: any = d.data();
        if (PARTNER_ACTIVE_STATUSES.includes(r.status) && !["SENT", "MATCHED"].includes(r.status)) inProgress += 1;
        if (r.status === "COMPLETED") {
          completed += 1;
          if (Date.parse(r.completedAt || "") >= since30) last30 += 1;
          const pc = r.partnerCommission;
          if (pc && !["WAIVED", "REFUNDED"].includes(pc.status)) {
            earnedNet += Number(pc.partnerNetXof) || 0;
            if (pc.status === "CHARGED" || pc.status === "PARTIAL") commissionPaid += Number(pc.chargedXof) || 0;
            if (pc.status === "PENDING_CONFIRMATION" || pc.status === "DISPUTED") commissionPending += Number(pc.commissionXof) || 0;
          }
        }
        if (r.rating?.stars) {
          reviews.push({ stars: Number(r.rating.stars) || 0, comment: cleanText(r.rating.comment, 300), createdAt: r.rating.createdAt || "" });
        }
      }
      reviews.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const sums = partner.data.ratingSums || { n: 0 };
      const n = Number(sums.n) || 0;
      const avg = (k: string) => (n > 0 ? Math.round(((Number(sums[k]) || 0) / n) * 10) / 10 : 0);
      return res.json({
        success: true,
        stats: {
          completed,
          inProgress,
          last30,
          earnedNet,
          commissionPaid,
          commissionPending,
          rating: Number(partner.data.rating) || 0,
          reviewCount: Number(partner.data.reviewCount) || 0,
          criteria: { punctuality: avg("punctuality"), quality: avg("quality"), price: avg("price"), courtesy: avg("courtesy") },
          reviews: reviews.slice(0, 10),
        },
      });
    } catch (err: any) {
      console.error("[partner/stats]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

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
        .map((d: any) => {
          const data = d.data();
          const full = classifyDossier({ ...data, docs: data.docs || { id_front: data.idDocKey, selfie: data.selfieKey, activity_proof: data.proofKey } }, data.duplicateOf || []);
          return { uid: d.id, ...data, dossier: full };
        })
        .sort((a: any, b: any) => String(b.submittedAt || b.createdAt).localeCompare(String(a.submittedAt || a.createdAt)));
      return res.json({ success: true, applications: items });
    } catch (err: any) {
      console.error("[admin/partner/applications]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Réglage du Fondateur : durée (en heures) de modification d'un dossier après l'envoi. 0 = modification impossible.
  app.get("/api/admin/partner/settings", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    return res.json({ success: true, editWindowHours: await readEditWindowHours(f.db) });
  });
  app.post("/api/admin/partner/settings", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const h = Number(req.body?.editWindowHours);
    if (!Number.isFinite(h) || h < 0 || h > 72) return res.status(400).json({ success: false, error: "Indiquez un nombre d'heures entre 0 et 72." });
    await f.db.collection("systemSettings").doc(EDIT_WINDOW_DOC).set({ editWindowHours: h, updatedAt: new Date().toISOString(), updatedBy: f.uid || "founder" }, { merge: true });
    editWindowCache = null;
    return res.json({ success: true, editWindowHours: h });
  });

  // Marques de vérification manuelles du Fondateur (identité / RCCM / lieu contrôlés).
  app.post("/api/admin/partner/verify", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const applicantUid = cleanText(req.body?.applicantUid, 128);
    const m = req.body?.marks || {};
    if (!applicantUid) return res.status(400).json({ success: false, error: "Requête invalide." });
    try {
      const ref = f.db.collection("partnerApplications").doc(applicantUid);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Candidature introuvable." });
      const nowIso = new Date().toISOString();
      const verification = {
        identity: m.identity === true,
        rccm: m.rccm === true,
        location: m.location === true,
        notes: cleanText(m.notes, 400),
        by: f.uid || f.email || "founder",
        at: nowIso,
      };
      const data: any = snap.data();
      const cls = classifyDossier({ ...data, verification, docs: data.docs || { id_front: data.idDocKey, selfie: data.selfieKey, activity_proof: data.proofKey } }, data.duplicateOf || []);
      await ref.update({ verification, classification: { tier: cls.tier, score: cls.score, flags: cls.flags }, updatedAt: nowIso });
      try {
        const ps = await f.db.collection("partners").where("userId", "==", applicantUid).limit(1).get();
        if (!ps.empty) await ps.docs[0].ref.update({ dossierTier: cls.tier, "location.gpsVerified": verification.location === true });
      } catch {
        /* le badge sera resynchronisé à la prochaine vérification */
      }
      return res.json({ success: true, verification, dossier: cls });
    } catch (err: any) {
      console.error("[admin/partner/verify]", err?.message || err);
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
            location: {
              lat: a.lat ?? 5.30966,
              lng: a.lng ?? -4.01266,
              zone: a.zone || "",
              city: a.city || "",
              address: a.address || "",
              locationType: a.locationType || "FIXED",
              radiusKm: a.radiusKm || 0,
              gpsVerified: a.verification?.location === true,
            },
            dossierTier: a.classification?.tier || "BRONZE",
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
      await notifyUser(
        f.db,
        applicantUid,
        decision === "APPROVED" ? "Candidature prestataire validée" : "Candidature prestataire refusée",
        decision === "APPROVED"
          ? "Bienvenue ! Votre espace prestataire est ouvert : Services puis « Vous êtes prestataire ? »."
          : `Motif : ${reason}. Vous pouvez corriger et redéposer une candidature.`,
        { kind: "partner_review", decision }
      );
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

  // ---------------------------------------------------------------------------
  // Client : confirmer ou contester la fin d'une intervention (déclenche ou bloque la commission)
  // ---------------------------------------------------------------------------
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

  app.post("/api/services/request/confirm", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const note = cleanText(req.body?.note, 300);
    // Deux questions au client : le travail a-t-il vraiment été fait ? Y a-t-il eu un accord avec le prestataire ?
    const workDone = typeof req.body?.workDone === "boolean" ? req.body.workDone : req.body?.outcome === "CONFIRMED" ? true : req.body?.outcome === "DISPUTED" ? false : null;
    const agreed = typeof req.body?.agreed === "boolean" ? req.body.agreed : null;
    if (!requestId || workDone === null) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    const outcome = workDone ? "CONFIRMED" : "DISPUTED";
    if (await rateLimited(res, "service_confirm_user", authUser.uid, 30, 60 * 60 * 1000)) return;
    try {
      const reqRef = db.collection("serviceRequests").doc(requestId);
      const snap = await reqRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Demande introuvable." });
      const r: any = snap.data();
      if (r.userId !== authUser.uid) return res.status(403).json({ success: false, error: "Cette demande n'est pas la vôtre." });
      if (r.status !== "COMPLETED" || r.partnerCommission?.status !== "PENDING_CONFIRMATION") {
        return res.status(409).json({ success: false, error: "Il n'y a rien à confirmer pour cette demande." });
      }
      const pSnap = r.assignedPartnerId ? await db.collection("partners").doc(r.assignedPartnerId).get() : null;
      const partnerUid = pSnap?.data()?.userId as string | undefined;

      await reqRef.update({ clientAnswers: { workDone, agreed, answeredAt: new Date().toISOString() } });

      if (outcome === "CONFIRMED") {
        const sr = await settleCommission(db, requestId, "CLIENT_CONFIRMED");
        if (!sr.ok) return res.status(409).json({ success: false, error: sr.error || "Impossible de confirmer." });
        if (partnerUid) await notifyUser(db, partnerUid, "Intervention confirmée", "Le client a confirmé votre intervention. La commission AfriSOS a été prélevée sur votre solde.", { requestId });
        return res.json({ success: true, outcome });
      }

      const nowIso = new Date().toISOString();
      await reqRef.update({
        partnerCommission: { ...r.partnerCommission, status: "DISPUTED", disputedAt: nowIso, disputeNote: note || null },
        updatedAt: nowIso,
      });
      if (partnerUid) await notifyUser(db, partnerUid, "Intervention contestée", "Le client indique que le travail n'a pas été fait. AfriSOS examine la situation ; aucune commission n'est prélevée pour l'instant.", { requestId });
      return res.json({ success: true, outcome, message: "Merci. AfriSOS examine votre signalement. Aucune commission n'est prélevée en attendant." });
    } catch (err: any) {
      console.error("[services/request/confirm]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Client : noter le prestataire (étoiles + critères), une seule fois par intervention
  // ---------------------------------------------------------------------------
  app.post("/api/services/request/rate", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const star = (v: unknown) => {
      const n = Math.round(Number(v));
      return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
    };
    const stars = star(req.body?.stars);
    const c = req.body?.criteria || {};
    const criteria = { punctuality: star(c.punctuality), quality: star(c.quality), price: star(c.price), courtesy: star(c.courtesy) };
    const comment = cleanText(req.body?.comment, 300);
    if (!requestId || stars === null) {
      return res.status(400).json({ success: false, error: "Choisissez une note de 1 à 5 étoiles." });
    }
    if (await rateLimited(res, "service_rate_user", authUser.uid, 30, 60 * 60 * 1000)) return;
    try {
      const reqRef = db.collection("serviceRequests").doc(requestId);
      const out = await db.runTransaction(async (tx: any) => {
        const rs = await tx.get(reqRef);
        if (!rs.exists) return { status: 404, error: "Demande introuvable." };
        const r: any = rs.data();
        if (r.userId !== authUser.uid) return { status: 403, error: "Cette demande n'est pas la vôtre." };
        if (r.status !== "COMPLETED" || !r.assignedPartnerId) return { status: 409, error: "Vous pourrez noter une fois l'intervention terminée." };
        if (r.rating) return { status: 409, error: "Vous avez déjà noté cette intervention." };
        const partnerRef = db.collection("partners").doc(r.assignedPartnerId);
        const ps = await tx.get(partnerRef);
        if (!ps.exists) return { status: 404, error: "Prestataire introuvable." };
        const pd: any = ps.data();
        const count = Number(pd.reviewCount) || 0;
        const avg = Number(pd.rating) || 0;
        const newCount = count + 1;
        const newAvg = Math.round(((avg * count + stars) / newCount) * 100) / 100;
        const sums = pd.ratingSums || { n: 0, punctuality: 0, quality: 0, price: 0, courtesy: 0 };
        const nextSums = { n: (sums.n || 0) + 1 } as any;
        for (const k of ["punctuality", "quality", "price", "courtesy"] as const) {
          nextSums[k] = (sums[k] || 0) + (criteria[k] ?? stars);
        }
        const nowIso = new Date().toISOString();
        tx.update(reqRef, { rating: { stars, criteria, comment: comment || null, createdAt: nowIso }, updatedAt: nowIso });
        tx.update(partnerRef, { rating: newAvg, reviewCount: newCount, ratingSums: nextSums, updatedAt: nowIso });
        return { status: 200, partnerUid: pd.userId as string, newAvg };
      });
      if (out.status !== 200) return res.status(out.status).json({ success: false, error: out.error });
      await notifyUser(db, out.partnerUid, "Nouvelle note reçue", `Un client vous a donné ${stars}/5.${comment ? ` « ${comment} »` : ""}`, { requestId });
      if (founderUid && comment) {
        await notifyUser(db, founderUid, "Nouveau commentaire sur un prestataire", `${stars}/5 : « ${comment.slice(0, 140)} »`, { kind: "partner_review", requestId });
        try { pushFounder?.("⭐ Nouvel avis prestataire", `${stars}/5 : ${comment.slice(0, 100)}`, { type: "PARTNER_REVIEW", route: "founder_partners", tag: `afrisos_review_${requestId}`, url: "/?route=founder_partners" }); } catch {}
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[services/request/rate]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Client : signaler un prestataire (un seul signalement par intervention)
  // ---------------------------------------------------------------------------
  const REPORT_REASONS = ["NO_SHOW", "OVERCHARGE", "BAD_BEHAVIOR", "POOR_WORK", "FRAUD", "OTHER"];
  app.post("/api/services/request/report-partner", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const requestId = cleanText(req.body?.requestId, 80);
    const reason = cleanText(req.body?.reason, 30);
    const details = cleanText(req.body?.details, 500);
    if (!requestId || !REPORT_REASONS.includes(reason)) {
      return res.status(400).json({ success: false, error: "Choisissez le motif du signalement." });
    }
    if (reason === "OTHER" && details.length < 10) {
      return res.status(400).json({ success: false, error: "Expliquez en quelques mots (10 caractères minimum)." });
    }
    if (await rateLimited(res, "partner_report_user", authUser.uid, 10, 24 * 60 * 60 * 1000)) return;
    try {
      const rs = await db.collection("serviceRequests").doc(requestId).get();
      if (!rs.exists) return res.status(404).json({ success: false, error: "Demande introuvable." });
      const r: any = rs.data();
      if (r.userId !== authUser.uid) return res.status(403).json({ success: false, error: "Cette demande n'est pas la vôtre." });
      if (!r.assignedPartnerId) return res.status(409).json({ success: false, error: "Aucun prestataire n'est lié à cette demande." });
      const ref = db.collection("partnerReports").doc(requestId);
      if ((await ref.get()).exists) return res.status(409).json({ success: false, error: "Vous avez déjà signalé ce prestataire pour cette demande." });
      const ps = await db.collection("partners").doc(r.assignedPartnerId).get();
      const pd: any = ps.exists ? ps.data() : {};
      await ref.set({
        requestId,
        partnerId: r.assignedPartnerId,
        partnerUid: pd.userId || null,
        businessName: pd.businessName || pd.displayName || "",
        clientUid: authUser.uid,
        category: r.category || "",
        reason,
        details: details || null,
        status: "OPEN",
        createdAt: new Date().toISOString(),
      });
      if (founderUid) {
        const label = ({ NO_SHOW: "ne s'est pas présenté", OVERCHARGE: "prix abusif", BAD_BEHAVIOR: "comportement irrespectueux", POOR_WORK: "travail mal fait", FRAUD: "arnaque ou fraude", OTHER: "autre motif" } as Record<string, string>)[reason] || reason;
        await notifyUser(db, founderUid, "Signalement d'un prestataire", `${pd.businessName || pd.displayName || "Un prestataire"} : ${label}.${details ? ` « ${details.slice(0, 120)} »` : ""}`, { kind: "partner_report", requestId, partnerId: r.assignedPartnerId });
        try { pushFounder?.("🚩 Prestataire signalé", `${pd.businessName || pd.displayName || "Un prestataire"} : ${label}`, { type: "PARTNER_REPORT", route: "founder_partners", tag: `afrisos_report_${requestId}`, url: "/?route=founder_partners" }); } catch {}
      }
      return res.json({ success: true, message: "Merci. AfriSOS examine votre signalement." });
    } catch (err: any) {
      console.error("[services/request/report-partner]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Avis publics : les 5 derniers commentaires (anonymes, numéros et liens masqués)
  // ---------------------------------------------------------------------------
  const maskContacts = (t: string) =>
    String(t || "")
      .replace(/https?:\/\/\S+|www\.\S+/gi, "[lien masqué]")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[e-mail masqué]")
      .replace(/\+?\d(?:[\s.\-]?\d){5,}/g, "[numéro masqué]");

  app.get("/api/services/partner-reviews", async (req, res) => {
    const g = await guard(req, res);
    if (!g) return;
    const { authUser, db } = g;
    const partnerId = cleanText(req.query?.partnerId, 80);
    if (!partnerId) return res.status(400).json({ success: false, error: "Prestataire manquant." });
    if (await rateLimited(res, "partner_reviews_user", authUser.uid, 120, 60 * 60 * 1000)) return;
    try {
      const snap = await db.collection("serviceRequests").where("assignedPartnerId", "==", partnerId).limit(300).get();
      const reviews: any[] = [];
      for (const d of snap.docs) {
        const r: any = d.data();
        const rt = r.rating;
        if (!rt?.stars || !rt.comment || rt.hidden === true) continue;
        const comment = maskContacts(cleanText(rt.comment, 300));
        if (!comment.trim()) continue;
        reviews.push({ stars: Number(rt.stars) || 0, comment, createdAt: rt.createdAt || "" });
      }
      reviews.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.json({ success: true, reviews: reviews.slice(0, 5) });
    } catch (err: any) {
      console.error("[services/partner-reviews]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/admin/partner/reviews", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const partnerId = cleanText(req.query?.partnerId, 80);
    if (!partnerId) return res.status(400).json({ success: false, error: "Prestataire manquant." });
    try {
      const snap = await f.db.collection("serviceRequests").where("assignedPartnerId", "==", partnerId).limit(300).get();
      const items: any[] = [];
      for (const d of snap.docs) {
        const rt: any = (d.data() as any).rating;
        if (!rt?.stars || !rt.comment) continue;
        items.push({ requestId: d.id, stars: Number(rt.stars) || 0, comment: cleanText(rt.comment, 300), createdAt: rt.createdAt || "", hidden: rt.hidden === true });
      }
      items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.json({ success: true, items: items.slice(0, 30) });
    } catch (err: any) {
      console.error("[admin/partner/reviews]", err?.message || err);
      return res.status(500).json({ success: false, error: "Chargement impossible." });
    }
  });

  app.post("/api/admin/partner/review-hide", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const requestId = cleanText(req.body?.requestId, 80);
    const hidden = req.body?.hidden === true;
    if (!requestId) return res.status(400).json({ success: false, error: "Avis introuvable." });
    try {
      const ref = f.db.collection("serviceRequests").doc(requestId);
      const rs = await ref.get();
      if (!rs.exists || !(rs.data() as any)?.rating) return res.status(404).json({ success: false, error: "Avis introuvable." });
      await ref.update({ "rating.hidden": hidden });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[admin/partner/review-hide]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/admin/partner/reports", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const snap = await f.db.collection("partnerReports").limit(200).get();
      const items = snap.docs.map((d: any) => ({ reportId: d.id, ...d.data() }));
      items.sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const counts: Record<string, number> = {};
      for (const i of items) counts[i.partnerId] = (counts[i.partnerId] || 0) + 1;
      return res.json({ success: true, items: items.map((i: any) => ({ ...i, partnerReportCount: counts[i.partnerId] || 1 })) });
    } catch (err: any) {
      console.error("[admin/partner/reports]", err?.message || err);
      return res.status(500).json({ success: false, error: "Chargement impossible." });
    }
  });

  app.post("/api/admin/partner/reports/resolve", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const reportId = cleanText(req.body?.reportId, 80);
    const decision = cleanText(req.body?.decision, 20);
    if (!reportId || !["RESOLVED", "DISMISSED"].includes(decision)) {
      return res.status(400).json({ success: false, error: "Décision invalide." });
    }
    try {
      const ref = f.db.collection("partnerReports").doc(reportId);
      if (!(await ref.get()).exists) return res.status(404).json({ success: false, error: "Signalement introuvable." });
      await ref.update({ status: decision, resolvedAt: new Date().toISOString(), resolvedBy: f.uid || f.email || "founder" });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[admin/partner/reports/resolve]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---------------------------------------------------------------------------
  // Fondateur : prestataires actifs, offres, commissions
  // ---------------------------------------------------------------------------
  app.get("/api/admin/partner/list", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const config = await loadPlansConfig(f.db);
      const snap = await f.db.collection("partners").limit(300).get();
      const partners = snap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .filter((p: any) => p.isDemo !== true)
        .map((p: any) => ({
          partnerId: p.id,
          userId: p.userId,
          businessName: p.businessName,
          serviceCategories: p.serviceCategories || [],
          status: p.status,
          availability: p.availability,
          completedJobsCount: p.completedJobsCount || 0,
          rating: p.rating || 0,
          planId: resolveEffectivePlanId(p, config),
          planExpiresAt: p.planExpiresAt || null,
          commissionOwedXof: p.commissionOwedXof || 0,
          city: p.location?.city || "",
          profile: p.profile ? { tagline: p.profile.tagline || "", bio: p.profile.bio || "", portfolio: Array.isArray(p.profile.portfolio) ? p.profile.portfolio : [] } : null,
        }));
      return res.json({ success: true, partners });
    } catch (err: any) {
      console.error("[admin/partner/list]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/admin/partner/status", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const partnerId = cleanText(req.body?.partnerId, 128);
    const status = String(req.body?.status || "");
    if (!partnerId || !["ACTIVE", "PAUSED", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    try {
      const ref = f.db.collection("partners").doc(partnerId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Prestataire introuvable." });
      const nowIso = new Date().toISOString();
      await ref.update({ status, ...(status !== "ACTIVE" ? { availability: "OFFLINE" } : {}), updatedAt: nowIso });
      await notifyUser(
        f.db,
        snap.data()?.userId,
        status === "ACTIVE" ? "Compte prestataire réactivé" : "Compte prestataire suspendu",
        status === "ACTIVE" ? "Votre espace prestataire est de nouveau actif." : "Votre espace prestataire est suspendu. Contactez le support AfriSOS pour en savoir plus.",
        { kind: "partner_status", status }
      );
      try {
        await f.db.collection("adminAuditLogs").add({ action: "PARTNER_STATUS_" + status, targetPartnerId: partnerId, by: f.uid || f.email || "founder", at: nowIso });
      } catch {
        /* journal facultatif */
      }
      return res.json({ success: true, status });
    } catch (err: any) {
      console.error("[admin/partner/status]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Modération du portfolio : retirer une photo abusive, ou vider tout le profil public.
  app.post("/api/admin/partner/profile-moderate", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const partnerId = cleanText(req.body?.partnerId, 128);
    const action = String(req.body?.action || "");
    const photoId = cleanText(req.body?.photoId, 60);
    if (!partnerId || !["REMOVE_PHOTO", "CLEAR_PROFILE"].includes(action) || (action === "REMOVE_PHOTO" && !photoId)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    try {
      const ref = f.db.collection("partners").doc(partnerId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Prestataire introuvable." });
      const nowIso = new Date().toISOString();
      const current = snap.data()?.profile || {};
      const next =
        action === "CLEAR_PROFILE"
          ? { photo: "", facts: current.facts || null, tagline: "", bio: "", specialties: [], prices: [], hours: "", zones: "", portfolio: [], updatedAt: nowIso, moderatedAt: nowIso }
          : { ...current, portfolio: (Array.isArray(current.portfolio) ? current.portfolio : []).filter((x: any) => x?.id !== photoId), updatedAt: nowIso, moderatedAt: nowIso };
      await ref.update({ profile: next, updatedAt: nowIso });
      try {
        await f.db.collection("adminAuditLogs").add({ action: `PARTNER_PROFILE_${action}`, targetPartnerId: partnerId, photoId: photoId || null, by: f.uid || f.email || "founder", at: nowIso });
      } catch {
        /* journal facultatif */
      }
      const owner = snap.data()?.userId;
      if (owner) {
        try {
          await notifyUser(f.db, owner, "Votre profil a été modifié", action === "CLEAR_PROFILE" ? "AfriSOS a retiré le contenu de votre profil public car il ne respecte pas les règles." : "AfriSOS a retiré une photo de votre portfolio car elle ne respecte pas les règles.");
        } catch {
          /* notification facultative */
        }
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[admin/partner/profile-moderate]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/admin/partner/set-plan", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const partnerId = cleanText(req.body?.partnerId, 128);
    const planId = String(req.body?.planId || "") as PartnerPlanId;
    const days = Math.min(366, Math.max(0, Math.round(Number(req.body?.days) || 0)));
    if (!partnerId || !PARTNER_PLAN_IDS.includes(planId)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    try {
      const config = await loadPlansConfig(f.db);
      const plan = config.plans[planId];
      const ref = f.db.collection("partners").doc(partnerId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Prestataire introuvable." });
      const nowIso = new Date().toISOString();
      const expiresAt = planId === "BASIC" ? null : new Date(Date.now() + (days || config.periodDays) * 24 * 60 * 60 * 1000).toISOString();
      await ref.update({ planId, planExpiresAt: expiresAt, commissionRate: plan.commissionRate, updatedAt: nowIso });
      try {
        await f.db.collection("adminAuditLogs").add({ action: "PARTNER_PLAN_SET", targetPartnerId: partnerId, planId, by: f.uid || f.email || "founder", at: nowIso });
      } catch {
        /* journal facultatif */
      }
      return res.json({ success: true, planId, planExpiresAt: expiresAt });
    } catch (err: any) {
      console.error("[admin/partner/set-plan]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/admin/partner/commissions", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const status = String(req.query.status || "PENDING_CONFIRMATION");
      const allowed = ["PENDING_CONFIRMATION", "DISPUTED", "CHARGED", "PARTIAL", "WAIVED", "REFUNDED"];
      if (!allowed.includes(status)) return res.status(400).json({ success: false, error: "Statut invalide." });
      const snap = await f.db.collection("serviceRequests").where("partnerCommission.status", "==", status).limit(100).get();
      const items = snap.docs
        .map((d: any) => ({ requestId: d.id, ...d.data() }))
        .sort((a: any, b: any) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((r: any) => ({
          requestId: r.requestId,
          category: r.category,
          assignedPartnerId: r.assignedPartnerId,
          estimatedPrice: r.estimatedPrice || 0,
          completedAt: r.completedAt || null,
          partnerCommission: r.partnerCommission,
        }));
      const owedSnap = await f.db.collection("partners").where("commissionOwedXof", ">", 0).limit(100).get();
      const owed = owedSnap.docs.map((d: any) => ({ partnerId: d.id, businessName: d.data().businessName, commissionOwedXof: d.data().commissionOwedXof }));
      return res.json({ success: true, items, owed });
    } catch (err: any) {
      console.error("[admin/partner/commissions]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/admin/partner/commission/resolve", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const requestId = cleanText(req.body?.requestId, 80);
    const action = String(req.body?.action || "");
    if (!requestId || !["CHARGE", "WAIVE", "REFUND"].includes(action)) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    try {
      const reqRef = f.db.collection("serviceRequests").doc(requestId);
      const snap = await reqRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Demande introuvable." });
      const r: any = snap.data();
      const pc = r.partnerCommission;
      if (!pc) return res.status(409).json({ success: false, error: "Cette demande n'a pas de commission." });
      const nowIso = new Date().toISOString();
      const by = f.uid || f.email || "founder";

      if (action === "CHARGE") {
        if (!["PENDING_CONFIRMATION", "DISPUTED"].includes(pc.status)) return res.status(409).json({ success: false, error: "Commission déjà réglée." });
        if (pc.status === "DISPUTED") await reqRef.update({ partnerCommission: { ...pc, status: "PENDING_CONFIRMATION" } });
        const sr = await settleCommission(f.db, requestId, `FOUNDER:${by}`);
        if (!sr.ok) return res.status(409).json({ success: false, error: sr.error || "Impossible." });
        return res.json({ success: true, action });
      }

      if (action === "WAIVE") {
        if (!["PENDING_CONFIRMATION", "DISPUTED"].includes(pc.status)) return res.status(409).json({ success: false, error: "Commission déjà réglée." });
        await reqRef.update({ partnerCommission: { ...pc, status: "WAIVED", settledAt: nowIso, settledBy: `FOUNDER:${by}` }, updatedAt: nowIso });
        return res.json({ success: true, action });
      }

      // REFUND : rend au prestataire ce qui a été prélevé.
      if (!["CHARGED", "PARTIAL"].includes(pc.status) || !(pc.chargedXof > 0)) {
        return res.status(409).json({ success: false, error: "Rien à rembourser." });
      }
      const pSnap = await f.db.collection("partners").doc(r.assignedPartnerId).get();
      const partnerUid = pSnap.data()?.userId;
      const accRef = f.db.collection("creditAccounts").doc(partnerUid);
      const ledgerId = `cld_commission_refund_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await f.db.runTransaction(async (tx: any) => {
        const as = await tx.get(accRef);
        const acc: any = as.exists ? as.data() : {};
        tx.set(accRef, { userId: partnerUid, availableCredits: (Number(acc.availableCredits) || 0) + pc.chargedXof, heldCredits: Number(acc.heldCredits) || 0, currency: "XOF", updatedAt: nowIso }, { merge: true });
        tx.set(f.db.collection("creditLedger").doc(ledgerId), { id: ledgerId, userId: partnerUid, type: "PARTNER_COMMISSION_REFUND", amount: pc.chargedXof, currency: "XOF", relatedEntityId: requestId, status: "VALIDATED", validatedBy: "Remboursement commission AfriSOS", createdAt: nowIso });
        tx.update(reqRef, { partnerCommission: { ...pc, status: "REFUNDED", refundedAt: nowIso, refundedBy: `FOUNDER:${by}` }, updatedAt: nowIso });
      });
      await notifyUser(f.db, partnerUid, "Commission remboursée", `${pc.chargedXof.toLocaleString()} FCFA de commission ont été rendus à votre solde.`, { requestId });
      return res.json({ success: true, action });
    } catch (err: any) {
      console.error("[admin/partner/commission/resolve]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/admin/partner/commissions/settle-due", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const snap = await f.db.collection("serviceRequests").where("partnerCommission.status", "==", "PENDING_CONFIRMATION").limit(100).get();
      const nowMs = Date.now();
      let settled = 0;
      for (const d of snap.docs) {
        const pc = (d.data() as any).partnerCommission;
        if (pc?.dueAt && Date.parse(pc.dueAt) <= nowMs) {
          const sr = await settleCommission(f.db, d.id, "AUTO_24H");
          if (sr.ok) settled += 1;
        }
      }
      return res.json({ success: true, settled });
    } catch (err: any) {
      console.error("[admin/partner/settle-due]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Lien signé court (5 min) pour voir les pièces d'une candidature : réutilise la route Fondateur existante,
  // qui accepte désormais le préfixe partners/applications/.
}
