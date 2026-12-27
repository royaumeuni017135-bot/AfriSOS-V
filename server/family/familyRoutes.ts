import type { Express } from "express";
import type express from "express";

export interface FamilyRoutesDeps {
  getAdminDb: () => any;
  cleanFamilyText: (value: unknown, max: number) => string;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  consumeFirestoreRateLimit: (args: any, db: any) => Promise<{ allowed: boolean }>;
  isSupremeFounderUid: (uid?: string | null) => boolean;
  verifySupremeFounder: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  resolveFamilyPlan: (
    planKey: any,
    config: any
  ) => { id: string; name: string; priceMonthlyXof: number; priceYearlyXof: number; maxMembers: number };
}

export function registerFamilyRoutes(app: Express, deps: FamilyRoutesDeps) {
  const cleanFamilyText = (...a: any[]): any => (deps.cleanFamilyText as any)(...a);
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const consumeFirestoreRateLimit = (...a: any[]): any => (deps.consumeFirestoreRateLimit as any)(...a);
  const isSupremeFounderUid = (...a: any[]): any => (deps.isSupremeFounderUid as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const resolveFamilyPlan = (...a: any[]): any => (deps.resolveFamilyPlan as any)(...a);

  const FAMILY_TRIAL_MIN_DAYS = 1;
  const FAMILY_TRIAL_MAX_DAYS = 30;
  const FAMILY_TRIAL_DEFAULT_DAYS = 7;
  const FAMILY_TRIAL_PLAN_ID = "PLUS" as const;
  const FAMILY_INVITATION_TTL_DAYS = 7;
  const FAMILY_MAX_ACTIVITY_LOG = 50;
  const FAMILY_CODE_REGEX = /^AFS-FAM-[A-Z0-9]{4,12}$/;

  const FAMILY_EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

  function familyIsoNow(): string {
    return new Date().toISOString();
  }

  function isFamilyPlanExpired(circle: any, nowMs: number = Date.now()): boolean {
    if (!circle || !circle.plan || circle.plan === "FREE" || !circle.expiryDate) return false;
    const exp = Date.parse(circle.expiryDate);
    return Number.isFinite(exp) && exp <= nowMs;
  }

  /** Si l'abonnement est terminé : le cercle repasse en Gratuit (2 membres). Personne n'est supprimé. */
  async function syncFamilyCircleExpiry(circleRef: any, circle: any): Promise<any> {
    if (!isFamilyPlanExpired(circle)) return circle;
    const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
    await circleRef.update(patch);
    return { ...circle, ...patch };
  }

  async function familyEntry(
    req: any,
    res: express.Response,
    options?: { rateScope?: string; rateMax?: number; rateWindowMs?: number }
  ): Promise<{ authUser: any; db: any } | null> {
    const authUser = req._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return null;
    }
    if (rejectIfEmailUnverified(res, authUser)) return null;
    const db = req._testDb || deps.getAdminDb();
    if (!db) {
      res.status(503).json({ success: false, error: "Base de données non disponible." });
      return null;
    }
    if (!req._skipModuleCheck) {
      const gate = await assertModuleOperationalForCitizen(req, "family", "Cercle familial", { defaultStatus: "HIDDEN" });
      if (!gate.allowed) {
        res.status(gate.status || 403).json({ success: false, error: gate.error });
        return null;
      }
    }
    if (options?.rateScope) {
      const rl = await consumeFirestoreRateLimit(
        {
          scope: options.rateScope,
          subject: authUser.uid,
          max: options.rateMax ?? 30,
          windowMs: options.rateWindowMs ?? 60 * 60 * 1000
        } as any,
        db
      );
      if (!rl.allowed) {
        res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie un peu plus tard." });
        return null;
      }
    }
    return { authUser, db };
  }

  function familyAddLog(circle: any, entry: { type: "sos" | "trip" | "system"; text: string; actorId?: string; actorName?: string }) {
    const log = Array.isArray(circle.activityLog) ? circle.activityLog : [];
    const item = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: entry.type,
      text: cleanFamilyText(entry.text, 200),
      createdAt: familyIsoNow(),
      actorId: entry.actorId || "",
      actorName: entry.actorName || ""
    };
    return [item, ...log].slice(0, FAMILY_MAX_ACTIVITY_LOG);
  }

  function familyInvitedEmails(invitations: any[]): string[] {
    const now = Date.now();
    return Array.from(
      new Set(
        (invitations || [])
          .filter((i: any) => i && i.status === "PENDING" && Date.parse(i.expiresAt || "") > now)
          .map((i: any) => String(i.invitedEmail || "").toLowerCase())
          .filter(Boolean)
      )
    );
  }

  async function handleFamilyAdminTrialSettings(req: express.Request, res: express.Response) {
    try {
      const anyReq: any = req;
      let founderUid: string | null = null;
      if (anyReq._testAuthUser) {
        if (isSupremeFounderUid(anyReq._testAuthUser.uid)) founderUid = anyReq._testAuthUser.uid;
      } else {
        const auth = await verifySupremeFounder(req);
        if (auth.authorized) founderUid = auth.uid || "SUPREME_FOUNDER";
      }
      if (!founderUid) {
        return res.status(403).json({ success: false, error: "Accès refusé : seul le Fondateur Suprême est autorisé." });
      }
      const db = anyReq._testDb || deps.getAdminDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const { trialEnabled, trialDays, newCampaign } = req.body || {};
      const days = Number(trialDays);
      if (typeof trialEnabled !== "boolean") {
        return res.status(400).json({ success: false, error: "trialEnabled doit être vrai ou faux." });
      }
      if (!Number.isInteger(days) || days < FAMILY_TRIAL_MIN_DAYS || days > FAMILY_TRIAL_MAX_DAYS) {
        return res.status(400).json({
          success: false,
          error: `La durée de l'essai doit être un entier entre ${FAMILY_TRIAL_MIN_DAYS} et ${FAMILY_TRIAL_MAX_DAYS} jours.`
        });
      }

      const nowIso = familyIsoNow();
      const currentSnap = await db.collection("familySettings").doc("main").get();
      const current: any = currentSnap.exists ? currentSnap.data() : {};
      let campaignId = typeof current?.trialCampaignId === "string" ? current.trialCampaignId : "";
      if (newCampaign === true || !campaignId) campaignId = `fam_camp_${Date.now()}`;

      const settings = {
        trialEnabled,
        trialDays: days,
        trialCampaignId: campaignId,
        trialPlanId: FAMILY_TRIAL_PLAN_ID,
        updatedAt: nowIso,
        updatedBy: founderUid
      };
      await db.collection("familySettings").doc("main").set(settings, { merge: true });

      const auditRef = db.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_FAMILY_TRIAL",
        targetId: "main",
        details: `Essai gratuit Cercle familial ${trialEnabled ? "activé" : "désactivé"} : ${days} jour(s)${newCampaign === true ? " (nouvelle campagne)" : ""}`,
        performedBy: founderUid,
        performedByUid: founderUid,
        timestamp: nowIso
      });

      return res.status(200).json({ success: true, settings, message: "Réglages de l'essai gratuit enregistrés." });
    } catch (err: any) {
      console.error("[Family Trial Settings Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour de l'essai gratuit." });
    }
  }

  /** GET /api/family/trial-info */
  async function handleFamilyGetTrialInfo(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res);
      if (!entry) return;
      const { authUser, db } = entry;
      const [settingsSnap, trialSnap] = await Promise.all([
        db.collection("familySettings").doc("main").get(),
        db.collection("users").doc(authUser.uid).collection("entitlements").doc("familyTrial").get()
      ]);
      const s: any = settingsSnap.exists ? settingsSnap.data() : {};
      const campaignId = typeof s?.trialCampaignId === "string" ? s.trialCampaignId : "";
      const days = Number(s?.trialDays);
      return res.status(200).json({
        success: true,
        trialEnabled: s?.trialEnabled === true,
        trialDays: Number.isInteger(days) && days >= FAMILY_TRIAL_MIN_DAYS && days <= FAMILY_TRIAL_MAX_DAYS ? days : FAMILY_TRIAL_DEFAULT_DAYS,
        trialCampaignId: campaignId,
        alreadyUsed: trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId
      });
    } catch (err: any) {
      console.error("[Family Trial Info Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la lecture de l'essai gratuit." });
    }
  }

  /** POST /api/family/trial/start : une seule fois par utilisateur et par campagne. */
  async function handleFamilyTrialStart(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_trial_start", rateMax: 10 });
      if (!entry) return;
      const { authUser, db } = entry;
      const circleId = cleanFamilyText(req.body?.circleId, 128);
      if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });

      const uid = authUser.uid;
      const settingsRef = db.collection("familySettings").doc("main");
      const trialRef = db.collection("users").doc(uid).collection("entitlements").doc("familyTrial");
      const circleRef = db.collection("familyCircles").doc(circleId);
      const pricingRef = db.collection("pricing_config").doc("family_plans");

      const result = await db.runTransaction(async (tx: any) => {
        const settingsSnap = await tx.get(settingsRef);
        const trialSnap = await tx.get(trialRef);
        const circleSnap = await tx.get(circleRef);
        const pricingSnap = await tx.get(pricingRef);

        const s: any = settingsSnap.exists ? settingsSnap.data() : {};
        if (s?.trialEnabled !== true) {
          return { status: 403, body: { success: false, error: "L'essai gratuit n'est pas disponible actuellement." } };
        }
        const days = Number(s?.trialDays);
        if (!Number.isInteger(days) || days < FAMILY_TRIAL_MIN_DAYS || days > FAMILY_TRIAL_MAX_DAYS) {
          return { status: 500, body: { success: false, error: "Configuration de l'essai invalide." } };
        }
        const campaignId = typeof s?.trialCampaignId === "string" ? s.trialCampaignId : "";
        if (trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId) {
          return { status: 409, body: { success: false, error: "Tu as déjà utilisé ton essai gratuit." } };
        }
        if (!circleSnap.exists) {
          return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
        }
        const c: any = circleSnap.data();
        if (c.ownerId !== uid) {
          return { status: 403, body: { success: false, error: "Seul le propriétaire du cercle peut démarrer l'essai." } };
        }
        if (c.status === "BLOCKED") {
          return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
        }
        if (c.plan && c.plan !== "FREE" && !isFamilyPlanExpired(c)) {
          return { status: 409, body: { success: false, error: "Ton cercle a déjà un abonnement actif." } };
        }
        const plan = resolveFamilyPlan(FAMILY_TRIAL_PLAN_ID, pricingSnap.exists ? pricingSnap.data() : null);
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const expiryDate = new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
        tx.update(circleRef, {
          plan: FAMILY_TRIAL_PLAN_ID,
          maxMembers: plan.maxMembers,
          active: true,
          isTrial: true,
          startDate: nowIso,
          expiryDate,
          updatedAt: nowIso
        });
        tx.set(trialRef, { campaignId, startedAt: nowIso, expiresAt: expiryDate, days, circleId });
        return {
          status: 200,
          body: {
            success: true,
            plan: FAMILY_TRIAL_PLAN_ID,
            maxMembers: plan.maxMembers,
            expiryDate,
            message: `Essai gratuit activé jusqu'au ${new Date(expiryDate).toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" })}.`
          }
        };
      });

      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Family Trial Start Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'activation de l'essai gratuit." });
    }
  }

  /** POST /api/family/invite : le propriétaire (ou un administrateur du cercle) invite une adresse e-mail. */
  async function handleFamilyInviteMember(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_invite", rateMax: 20 });
      if (!entry) return;
      const { authUser, db } = entry;
      const circleId = cleanFamilyText(req.body?.circleId, 128);
      const email = String(req.body?.email || "").trim().toLowerCase();
      if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });
      if (email.length > 254 || !FAMILY_EMAIL_REGEX.test(email)) {
        return res.status(400).json({ success: false, error: "Adresse e-mail invalide." });
      }

      const circleRef = db.collection("familyCircles").doc(circleId);
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(circleRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
        let c: any = snap.data();
        const me = (c.members || []).find((m: any) => m.userId === authUser.uid && m.status === "ACTIVE");
        const canInvite = c.ownerId === authUser.uid || (me && me.role === "ADMIN");
        if (!canInvite) {
          return { status: 403, body: { success: false, error: "Seuls le propriétaire et les administrateurs peuvent inviter." } };
        }
        if (c.status === "BLOCKED") {
          return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
        }
        if (isFamilyPlanExpired(c)) {
          const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
          tx.update(circleRef, patch);
          c = { ...c, ...patch };
        }
        const maxMembers = Number.isInteger(c.maxMembers) && c.maxMembers >= 1 ? c.maxMembers : 2;
        const memberCount = Array.isArray(c.memberIds) ? c.memberIds.length : 0;
        const pending = (c.invitations || []).filter(
          (i: any) => i && i.status === "PENDING" && Date.parse(i.expiresAt || "") > Date.now()
        );
        if (memberCount + pending.length >= maxMembers) {
          return {
            status: 403,
            body: {
              success: false,
              error: `Le cercle est complet (${maxMembers} membres maximum avec la formule actuelle). Renouvelle ou améliore l'abonnement pour inviter d'autres proches.`
            }
          };
        }
        if ((c.members || []).some((m: any) => String(m.email || "").toLowerCase() === email)) {
          return { status: 409, body: { success: false, error: "Cette personne est déjà membre du cercle." } };
        }
        if (pending.some((i: any) => String(i.invitedEmail || "").toLowerCase() === email)) {
          return { status: 409, body: { success: false, error: "Une invitation est déjà en attente pour cette adresse." } };
        }
        const nowIso = familyIsoNow();
        const invitation = {
          id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          circleId,
          circleName: cleanFamilyText(c.name, 80),
          invitedEmail: email,
          invitedBy: authUser.uid,
          status: "PENDING",
          createdAt: nowIso,
          expiresAt: new Date(Date.now() + FAMILY_INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
        };
        const invitations = [...(c.invitations || []).filter((i: any) => i && i.status === "PENDING"), invitation].slice(-30);
        const patch = { invitations, invitedEmails: familyInvitedEmails(invitations), updatedAt: nowIso };
        tx.update(circleRef, patch);
        return { status: 200, body: { success: true, invitation, circle: { ...c, ...patch, id: circleId } } };
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Family Invite Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'envoi de l'invitation." });
    }
  }

  /** GET /api/family/my-invitations : invitations en attente adressées à l'e-mail vérifié de l'utilisateur. */
  async function handleFamilyGetMyInvitations(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_my_invitations", rateMax: 60 });
      if (!entry) return;
      const { authUser, db } = entry;
      const email = String(authUser.email || "").trim().toLowerCase();
      if (!email) return res.status(200).json({ success: true, invitations: [] });
      const snap = await db.collection("familyCircles").where("invitedEmails", "array-contains", email).limit(20).get();
      const now = Date.now();
      const invitations: any[] = [];
      snap.docs.forEach((d: any) => {
        const c: any = d.data();
        if (c.status === "BLOCKED") return;
        (c.invitations || []).forEach((i: any) => {
          if (
            i &&
            i.status === "PENDING" &&
            String(i.invitedEmail || "").toLowerCase() === email &&
            Date.parse(i.expiresAt || "") > now
          ) {
            invitations.push({
              id: i.id,
              circleId: d.id,
              circleName: cleanFamilyText(c.name, 80),
              invitedEmail: email,
              invitedBy: i.invitedBy,
              status: "PENDING",
              createdAt: i.createdAt,
              expiresAt: i.expiresAt
            });
          }
        });
      });
      return res.status(200).json({ success: true, invitations });
    } catch (err: any) {
      console.error("[Family My Invitations Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la lecture des invitations." });
    }
  }

  /** POST /api/family/join : accepter une invitation (circleId + invitationId) ou rejoindre avec le code du cercle. */
  async function handleFamilyJoinCircle(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_join", rateMax: 10 });
      if (!entry) return;
      const { authUser, db } = entry;
      const uid = authUser.uid;
      const email = String(authUser.email || "").trim().toLowerCase();
      const invitationId = cleanFamilyText(req.body?.invitationId, 128);
      const code = String(req.body?.code || "").trim().toUpperCase();
      let circleId = cleanFamilyText(req.body?.circleId, 128);

      if (!invitationId && code) {
        if (!FAMILY_CODE_REGEX.test(code)) {
          return res.status(400).json({ success: false, error: "Code de cercle invalide." });
        }
        const found = await db.collection("familyCircles").where("code", "==", code).limit(1).get();
        if (found.empty) {
          return res.status(404).json({ success: false, error: "Code de cercle introuvable." });
        }
        circleId = found.docs[0].id;
      }
      if (!circleId) return res.status(400).json({ success: false, error: "Cercle ou code manquant." });
      if (invitationId && !email) {
        return res.status(403).json({ success: false, error: "Une adresse e-mail vérifiée est nécessaire." });
      }

      const circleRef = db.collection("familyCircles").doc(circleId);
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(circleRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
        let c: any = snap.data();
        if (c.status === "BLOCKED") {
          return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
        }
        if ((c.memberIds || []).includes(uid)) {
          return { status: 200, body: { success: true, circle: { ...c, id: circleId } } };
        }
        if (isFamilyPlanExpired(c)) {
          const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
          tx.update(circleRef, patch);
          c = { ...c, ...patch };
        }
        const maxMembers = Number.isInteger(c.maxMembers) && c.maxMembers >= 1 ? c.maxMembers : 2;
        if ((c.memberIds || []).length >= maxMembers) {
          return { status: 403, body: { success: false, error: "Ce cercle est complet." } };
        }
        let invitations: any[] = Array.isArray(c.invitations) ? c.invitations : [];
        if (invitationId) {
          const inv = invitations.find((i: any) => i && i.id === invitationId);
          if (
            !inv ||
            inv.status !== "PENDING" ||
            String(inv.invitedEmail || "").toLowerCase() !== email ||
            !(Date.parse(inv.expiresAt || "") > Date.now())
          ) {
            return { status: 403, body: { success: false, error: "Invitation introuvable, expirée ou destinée à un autre compte." } };
          }
          invitations = invitations.map((i: any) => (i.id === invitationId ? { ...i, status: "ACCEPTED" } : i));
        }
        const nowIso = familyIsoNow();
        const displayName = cleanFamilyText(req.body?.name, 60) || (email ? email.split("@")[0] : "Membre");
        const member = {
          id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          userId: uid,
          circleId,
          name: displayName,
          email,
          phone: cleanFamilyText(req.body?.phone, 20),
          role: "MEMBER",
          status: "ACTIVE",
          permissions: { locationOnSos: true, locationOnActiveRoute: true, emergencyAlerts: true, routeAlerts: true },
          joinedAt: nowIso
        };
        const members = [...(c.members || []), member];
        const memberIds = [...(c.memberIds || []), uid];
        const activityLog = familyAddLog(c, { type: "system", text: `${displayName} a rejoint le cercle.`, actorId: uid, actorName: displayName });
        const patch = {
          members,
          memberIds,
          invitations,
          invitedEmails: familyInvitedEmails(invitations),
          activityLog,
          updatedAt: nowIso
        };
        tx.update(circleRef, patch);
        return { status: 200, body: { success: true, circle: { ...c, ...patch, id: circleId } } };
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Family Join Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'adhésion au cercle." });
    }
  }

  /** POST /api/family/downgrade-free : le propriétaire repasse son cercle en Gratuit. Personne n'est supprimé. */
  async function handleFamilyDowngradeFree(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_downgrade", rateMax: 10 });
      if (!entry) return;
      const { authUser, db } = entry;
      const circleId = cleanFamilyText(req.body?.circleId, 128);
      if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });
      const circleRef = db.collection("familyCircles").doc(circleId);
      const snap = await circleRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Cercle familial introuvable." });
      const c: any = snap.data();
      if (c.ownerId !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Seul le propriétaire du cercle peut changer la formule." });
      }
      if (c.plan && c.plan !== "FREE" && c.isTrial !== true && !isFamilyPlanExpired(c)) {
        return res.status(409).json({
          success: false,
          error: "Ton abonnement payant est encore actif : il ne peut pas être coupé ici (il se terminera à sa date de fin)."
        });
      }
      const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
      await circleRef.update(patch);
      return res.status(200).json({ success: true, circle: { ...c, ...patch, id: circleId } });
    } catch (err: any) {
      console.error("[Family Downgrade Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du changement de formule." });
    }
  }

  /** POST /api/family/sos-broadcast : partage (ou clôture) du SOS d'un membre avec son cercle. Jamais bloqué par l'abonnement. */
  async function handleFamilySosBroadcast(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_sos_broadcast", rateMax: 30 });
      if (!entry) return;
      const { authUser, db } = entry;
      const uid = authUser.uid;
      const circleId = cleanFamilyText(req.body?.circleId, 128);
      const action = req.body?.action;
      if (!circleId || (action !== "TRIGGER" && action !== "RESOLVE")) {
        return res.status(400).json({ success: false, error: "Requête invalide." });
      }

      let lat: number | null = null;
      let lng: number | null = null;
      const loc = req.body?.location;
      if (loc && typeof loc === "object") {
        const la = Number(loc.lat);
        const ln = Number(loc.lng);
        if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
          lat = la;
          lng = ln;
        }
      }
      let battery: number | null = null;
      const rawBattery = req.body?.batteryLevel;
      if (typeof rawBattery === "number" && Number.isFinite(rawBattery) && rawBattery >= 0) {
        battery = rawBattery <= 1 ? Math.round(rawBattery * 100) : Math.min(100, Math.round(rawBattery));
      }
      const addressName = cleanFamilyText(loc?.addressName, 120);
      const emergencyType = cleanFamilyText(req.body?.emergencyType, 30) || "SOS";
      const sosId = cleanFamilyText(req.body?.sosId, 64) || `sos_${Date.now()}`;

      const circleRef = db.collection("familyCircles").doc(circleId);
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(circleRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
        const c: any = snap.data();
        if (!(c.memberIds || []).includes(uid)) {
          return { status: 403, body: { success: false, error: "Tu n'es pas membre de ce cercle." } };
        }
        if (c.status === "BLOCKED") {
          return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
        }
        const nowIso = familyIsoNow();
        let actorName = "Un membre";
        const members = (c.members || []).map((m: any) => {
          if (m.userId !== uid) return m;
          actorName = m.name || actorName;
          if (action === "RESOLVE") return { ...m, activeSos: null };
          const next: any = {
            ...m,
            activeSos: { id: sosId, emergencyType, addressName, startedAt: nowIso }
          };
          // Respect du choix du membre : pas de position partagée s'il l'a désactivée.
          if (lat !== null && lng !== null && m.permissions?.locationOnSos !== false) {
            next.lastKnownLocation = { lat, lng, addressName, batteryLevel: battery, updatedAt: nowIso };
          }
          return next;
        });
        const activityLog = familyAddLog(c, {
          type: "sos",
          text: action === "TRIGGER" ? `${actorName} a déclenché un SOS (${emergencyType}).` : `${actorName} a clôturé son SOS.`,
          actorId: uid,
          actorName
        });
        const patch = { members, activityLog, updatedAt: nowIso };
        tx.update(circleRef, patch);
        return { status: 200, body: { success: true, circle: { ...c, ...patch, id: circleId } } };
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Family SOS Broadcast Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du partage du SOS." });
    }
  }

  /** POST /api/family/my-permissions : un membre règle SES propres autorisations de partage (position, alertes). */
  async function handleFamilyUpdateMyPermissions(req: express.Request, res: express.Response) {
    try {
      const entry = await familyEntry(req, res, { rateScope: "family_my_permissions", rateMax: 60 });
      if (!entry) return;
      const { authUser, db } = entry;
      const circleId = cleanFamilyText(req.body?.circleId, 128);
      const p = req.body?.permissions;
      if (!circleId || !p || typeof p !== "object") {
        return res.status(400).json({ success: false, error: "Requête invalide." });
      }
      const keys = ["locationOnSos", "locationOnActiveRoute", "emergencyAlerts", "routeAlerts"] as const;
      for (const k of keys) {
        if (typeof p[k] !== "boolean") return res.status(400).json({ success: false, error: "Autorisations invalides." });
      }
      const permissions = { locationOnSos: p.locationOnSos, locationOnActiveRoute: p.locationOnActiveRoute, emergencyAlerts: p.emergencyAlerts, routeAlerts: p.routeAlerts };
      const circleRef = db.collection("familyCircles").doc(circleId);
      const result = await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(circleRef);
        if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
        const c: any = snap.data();
        if (!(c.memberIds || []).includes(authUser.uid)) {
          return { status: 403, body: { success: false, error: "Tu n'es pas membre de ce cercle." } };
        }
        if (c.status === "BLOCKED") {
          return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
        }
        const nowIso = familyIsoNow();
        const members = (c.members || []).map((m: any) => (m.userId === authUser.uid ? { ...m, permissions } : m));
        tx.update(circleRef, { members, updatedAt: nowIso });
        return { status: 200, body: { success: true, circle: { ...c, members, updatedAt: nowIso, id: circleId } } };
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Family My Permissions Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour des autorisations." });
    }
  }

  app.post("/api/admin/family/trial-settings", handleFamilyAdminTrialSettings);
  app.post("/api/family/my-permissions", handleFamilyUpdateMyPermissions);
  app.get("/api/family/trial-info", handleFamilyGetTrialInfo);
  app.post("/api/family/trial/start", handleFamilyTrialStart);
  app.post("/api/family/invite", handleFamilyInviteMember);
  app.get("/api/family/my-invitations", handleFamilyGetMyInvitations);
  app.post("/api/family/join", handleFamilyJoinCircle);
  app.post("/api/family/downgrade-free", handleFamilyDowngradeFree);
  app.post("/api/family/sos-broadcast", handleFamilySosBroadcast);

  // Exposés aussi individuellement : certains tests appellent ces handlers
  // directement (sans passer par app.post), comme dans server.ts d'origine.
  return {
    handleFamilyAdminTrialSettings,
    handleFamilyGetTrialInfo,
    handleFamilyTrialStart,
    handleFamilyInviteMember,
    handleFamilyGetMyInvitations,
    handleFamilyJoinCircle,
    handleFamilyDowngradeFree,
    handleFamilySosBroadcast,
    handleFamilyUpdateMyPermissions
  };
}
