import { GPS_CONSENT_VERSION, GPS_ALERT_TYPES_WITHOUT_CONSENT } from "../../src/shared/proGpsConsent";
import express from "express";
import { PLAN_LIMITS } from "../../src/shared/proLimits";
import { ALL_PRO_SECTORS, isNewProSector, cleanSectorLabel, cleanExtraSectors } from "../../src/shared/businessSectors";

export const LIVE_POSITION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours maximum
const ALLOWED_PRO_SECTORS = ALL_PRO_SECTORS;
const ALLOWED_MEMBER_ROLES = ["ADMIN", "FIELD_ORGANIZER", "MEMBER", "LECTEUR"];
// LECTEUR = lecture seule : ne peut ni se mettre en service, ni partager sa position, ni déclencher d'alerte
const READ_ONLY_ROLE = "LECTEUR";
const READ_ONLY_ERROR = "Votre rôle (Lecteur) est en lecture seule.";
const ALLOWED_ALERT_TYPES = ["SOS", "ACCIDENT", "PANNE", "DANGER"];
const FORBIDDEN_NAME_KEYWORDS = ["afrisos", "police", "gendarmerie", "samu", "pompiers", "ministere"];

export interface ProFleetRoutesDeps {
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
  /** Limitation anti-abus (optionnelle : absente = pas de limite, utile pour les tests). */
  consumeFirestoreRateLimit?: (options: any, db?: any) => Promise<{ allowed: boolean }>;
  /** Prévient les responsables quand un membre déclenche une alerte (optionnel, jamais bloquant). */
  notifyTeam?: (req: express.Request, db: any, businessId: string, payload: { title: string; body: string; excludeUid: string; kind: string }) => Promise<void>;
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function computeNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function generateProInviteCode(seed?: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const base = (seed || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  for (let i = 0; i < 6; i++) {
    const idx = base.length > i
      ? (base.charCodeAt(i) + i * 7 + Math.floor(Math.random() * chars.length)) % chars.length
      : Math.floor(Math.random() * chars.length);
    suffix += chars[idx];
  }
  return `AFS-PRO-${suffix}`;
}

function getPlanLimitsFor(plan: string) {
  const validPlan = (PLAN_LIMITS as any)[plan] ? plan : "FREE";
  return (PLAN_LIMITS as any)[validPlan];
}

async function getOwnerEffectivePlan(db: any, ownerUid: string, transaction?: any): Promise<string> {
  if (!db || !ownerUid) return "FREE";
  try {
    const docRef = db.collection("subscriptions").doc(ownerUid);
    const subSnap = transaction ? await transaction.get(docRef) : await docRef.get();
    if (!subSnap.exists) return "FREE";
    const data = subSnap.data() || {};
    if (data.status !== "active" || !data.expiresAt) return "FREE";
    const expMs = new Date(data.expiresAt).getTime();
    if (isNaN(expMs) || expMs <= Date.now()) return "FREE";
    const plan = data.planId || data.plan;
    return plan && (PLAN_LIMITS as any)[plan] ? plan : "FREE";
  } catch {
    return "FREE";
  }
}

export async function resolveBusinessMemberAccess(
  db: any,
  businessId: string,
  uid: string,
  email?: string | null
): Promise<{
  bizRef: any;
  biz: any;
  role: "OWNER" | "ADMIN" | "FIELD_ORGANIZER" | "MEMBER" | "LECTEUR" | null;
  memberDocId: string | null;
  memberData: any | null;
} | null> {
  if (!db || !businessId || !uid) return null;
  const bizRef = db.collection("businesses").doc(businessId);
  const bizSnap = await bizRef.get();
  if (!bizSnap.exists) return null;
  const biz = { id: bizSnap.id, ...(bizSnap.data() || {}) };

  if (biz.ownerUserId === uid) {
    const ownerMemSnap = await bizRef.collection("members").doc(uid).get();
    return {
      bizRef,
      biz,
      role: "OWNER",
      memberDocId: ownerMemSnap.exists ? ownerMemSnap.id : uid,
      memberData: ownerMemSnap.exists ? ownerMemSnap.data() : null
    };
  }

  // 1. Direct lookup by UID
  const directSnap = await bizRef.collection("members").doc(uid).get();
  if (directSnap.exists) {
    const d = directSnap.data() || {};
    if (d.status === "active") {
      return {
        bizRef,
        biz,
        role: d.role || "MEMBER",
        memberDocId: directSnap.id,
        memberData: d
      };
    }
  }

  // 2. Fallback query in members collection by userId == uid or email
  const allMembersSnap = await bizRef.collection("members").get();
  const emailLower = (email || "").trim().toLowerCase();
  for (const docSnap of allMembersSnap.docs) {
    const d = docSnap.data() || {};
    if (d.userId === uid && d.status === "active") {
      return {
        bizRef,
        biz,
        role: d.role || "MEMBER",
        memberDocId: docSnap.id,
        memberData: d
      };
    }
    if (emailLower && (d.email || "").trim().toLowerCase() === emailLower && d.status === "active") {
      return {
        bizRef,
        biz,
        role: d.role || "MEMBER",
        memberDocId: docSnap.id,
        memberData: d
      };
    }
  }

  return { bizRef, biz, role: null, memberDocId: null, memberData: null };
}

export function computeTeamUidArrays(ownerUserId: string, memberDocs: any[], existingMemberUids: string[] = []): {
  memberUids: string[];
  managerUids: string[];
} {
  const memberSet = new Set<string>();
  const managerSet = new Set<string>();

  if (ownerUserId) {
    memberSet.add(ownerUserId);
    managerSet.add(ownerUserId);
  }
  for (const existingUid of existingMemberUids) {
    if (typeof existingUid === "string" && existingUid.trim() && !existingUid.startsWith("usr_invited_")) {
      memberSet.add(existingUid.trim());
    }
  }
  for (const m of memberDocs) {
    if (!m || m.status !== "active") continue;
    const uid = typeof m.userId === "string" ? m.userId.trim() : "";
    if (!uid || uid.startsWith("usr_invited_")) continue;
    memberSet.add(uid);
    if (m.role === "OWNER" || m.role === "ADMIN" || m.role === "FIELD_ORGANIZER") {
      managerSet.add(uid);
    }
  }

  return {
    memberUids: Array.from(memberSet),
    managerUids: Array.from(managerSet)
  };
}

export function registerProFleetRoutes(app: express.Express, deps: ProFleetRoutesDeps) {
  async function proGate(req: any, res: express.Response): Promise<{ authUser: any; db: any } | null> {
    const authUser = req._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Non autorisé" });
      return null;
    }
    if (deps.rejectIfEmailUnverified(res, authUser)) return null;
    const db = req._testDb || deps.getAdminDb();
    if (!db) {
      res.status(500).json({ success: false, error: "Base de données non disponible" });
      return null;
    }
    if (!req._skipModuleCheck) {
      const modCheck = await deps.assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", {
        defaultStatus: "HIDDEN"
      });
      if (!modCheck.allowed) {
        res.status(modCheck.status || 403).json({
          success: false,
          error: modCheck.error || "L'Espace Flotte Pro n'est pas disponible actuellement."
        });
        return null;
      }
    }
    return { authUser, db };
  }

  /** Anti-abus : renvoie false (et répond 429) si l'utilisateur dépasse la limite. */
  async function proRateLimit(res: express.Response, db: any, uid: string, scope: string, max: number, windowMs: number): Promise<boolean> {
    if (!deps.consumeFirestoreRateLimit) return true;
    try {
      const rl = await deps.consumeFirestoreRateLimit({ scope, subject: uid, max, windowMs }, db);
      if (!rl.allowed) {
        res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie un peu plus tard." });
        return false;
      }
    } catch {
      // Un incident de limitation ne doit pas bloquer l'espace Pro.
    }
    return true;
  }

  // 1. GET /api/pro/workspace : charge l'entreprise de l'utilisateur (patron ou employé), véhicules, membres, alertes et positions autorisées
  app.get("/api/pro/workspace", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const uid = authUser.uid;
      const requestedBizId = typeof req.query.businessId === "string" ? req.query.businessId.trim() : "";

      let targetBizDoc: any = null;
      if (requestedBizId) {
        const snap = await db.collection("businesses").doc(requestedBizId).get();
        if (snap.exists) targetBizDoc = snap;
      } else {
        // 1. Owned business
        const ownerSnap = await db.collection("businesses").where("ownerUserId", "==", uid).limit(1).get();
        if (!ownerSnap.empty) {
          targetBizDoc = ownerSnap.docs[0];
        } else {
          // 2. Member business via memberUids
          const memberSnap = await db.collection("businesses").where("memberUids", "array-contains", uid).limit(1).get();
          if (!memberSnap.empty) {
            targetBizDoc = memberSnap.docs[0];
          }
        }
      }

      if (!targetBizDoc) {
        return res.json({ success: true, business: null, myRole: null, fleets: [], vehicles: [], members: [], alerts: [], livePositions: [] });
      }

      const access = await resolveBusinessMemberAccess(db, targetBizDoc.id, uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Accès refusé à cette entreprise." });
      }

      const { bizRef, biz, role } = access;
      let inviteCode = biz.inviteCode;
      if (!inviteCode) {
        inviteCode = generateProInviteCode(biz.id);
        await bizRef.update({ inviteCode });
        biz.inviteCode = inviteCode;
      }

      const [fleetsSnap, vehiclesSnap, membersSnap, alertsSnap, posSnap] = await Promise.all([
        bizRef.collection("fleets").get(),
        bizRef.collection("vehicles").get(),
        bizRef.collection("members").get(),
        bizRef.collection("alerts").get(),
        bizRef.collection("livePositions").get()
      ]);

      const fleets = fleetsSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      const vehicles = vehiclesSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      const members = membersSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      const alerts = alertsSnap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 50);

      // Règle VIE PRIVÉE :
      // - Aucune position conservée plus de 30 jours
      // - Patron / Admin / Chef de terrain voient les agents en service
      // - Un simple chauffeur (MEMBER) ne voit que LUI-MÊME
      const nowMs = Date.now();
      const canSeeAllPositions = role === "OWNER" || role === "ADMIN" || role === "FIELD_ORGANIZER";
      const livePositions: any[] = [];
      const consentedIds = new Set<string>(
        members.filter((m: any) => m.gpsConsent?.given === true).flatMap((m: any) => [m.id, m.userId].filter(Boolean))
      );
      for (const pDoc of posSnap.docs) {
        const pData = pDoc.data() || {};
        const expMs = pData.expiresAt ? Date.parse(pData.expiresAt) : 0;
        const updMs = pData.updatedAt ? Date.parse(pData.updatedAt) : 0;
        const isExpired = (expMs > 0 && expMs <= nowMs) || (updMs > 0 && nowMs - updMs > LIVE_POSITION_MAX_AGE_MS);
        if (isExpired) {
          await pDoc.ref.delete().catch(() => {});
          continue;
        }
        // Position visible seulement si l'employé a donné son accord GPS
        if (!consentedIds.has(pDoc.id) && !consentedIds.has(pData.userId)) continue;
        if (canSeeAllPositions || pDoc.id === uid || pData.userId === uid) {
          livePositions.push({ userId: pDoc.id, ...pData });
        }
      }

      return res.json({
        success: true,
        business: biz,
        myRole: role,
        fleets,
        vehicles,
        members,
        alerts,
        livePositions
      });
    } catch (err) {
      console.error("[Pro Workspace Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement de l'espace flotte." });
    }
  });

  // 2. POST /api/pro/business/update : mise à jour des informations de l'entreprise (OWNER ou ADMIN)
  app.post("/api/pro/business/update", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, companyName, sector, description, rccm } = req.body || {};
      if (!businessId || typeof businessId !== "string") {
        return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || (access.role !== "OWNER" && access.role !== "ADMIN")) {
        return res.status(403).json({ success: false, error: "Seuls le propriétaire et l'administrateur peuvent modifier l'entreprise." });
      }

      const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
      if (companyName !== undefined) {
        const trimmedName = cleanText(companyName, 80);
        if (trimmedName.length < 2) {
          return res.status(400).json({ success: false, error: "Le nom doit comporter entre 2 et 80 caractères." });
        }
        const nameKey = computeNameKey(trimmedName);
        if (!nameKey || FORBIDDEN_NAME_KEYWORDS.some((kw) => nameKey.includes(kw))) {
          return res.status(400).json({ success: false, error: "Ce nom d'équipe n'est pas autorisé." });
        }
        if (nameKey !== access.biz.nameKey) {
          const dupSnap = await db.collection("businesses").where("nameKey", "==", nameKey).limit(1).get();
          if (!dupSnap.empty && dupSnap.docs[0].id !== businessId) {
            return res.status(409).json({ success: false, error: "Ce nom d'équipe est déjà pris." });
          }
        }
        updates.companyName = trimmedName;
        updates.nameKey = nameKey;
      }

      const extraBody = Array.isArray(req.body?.extraSectors) ? req.body.extraSectors : undefined;
      if (sector !== undefined || extraBody !== undefined) {
        const newPrimary = sector !== undefined ? sector : access.biz.sector;
        if (typeof newPrimary !== "string" || !ALLOWED_PRO_SECTORS.includes(newPrimary)) {
          return res.status(400).json({ success: false, error: "Secteur d'activité non valide." });
        }
        const newExtras = cleanExtraSectors(
          extraBody !== undefined ? extraBody : access.biz.extraSectors,
          newPrimary
        );
        if (access.biz.accountType === "CHAUFFEUR" && newExtras.length > 0) {
          return res.status(400).json({ success: false, error: "Un chauffeur indépendant n'a qu'un seul secteur." });
        }
        const alreadyHad = new Set<string>([access.biz.sector, ...(Array.isArray(access.biz.extraSectors) ? access.biz.extraSectors : [])]);
        if ([newPrimary, ...newExtras].some((s) => isNewProSector(s) && !alreadyHad.has(s))) {
          const sectorGate = await deps.assertModuleOperationalForCitizen(req, "business_sectors", "Secteurs entreprise", { defaultStatus: "HIDDEN" });
          if (!sectorGate.allowed) {
            return res.status(sectorGate.status || 403).json({ success: false, error: sectorGate.error || "Ce secteur n'est pas encore disponible." });
          }
        }
        const hasAutre = newPrimary === "Autre" || newExtras.includes("Autre");
        const rawLabel = req.body?.sectorLabel !== undefined ? req.body.sectorLabel : access.biz.sectorLabel;
        const labelCheck = cleanSectorLabel(hasAutre ? rawLabel : null);
        if (!labelCheck.ok) {
          return res.status(400).json({ success: false, error: (labelCheck as any).error });
        }
        updates.sector = newPrimary;
        updates.extraSectors = newExtras;
        updates.sectorLabel = labelCheck.value;
        if (!labelCheck.value) {
          updates.sectorLabelStatus = null;
        } else if (labelCheck.value !== access.biz.sectorLabel || !access.biz.sectorLabelStatus) {
          // Nouveau nom de secteur : il doit être validé par le Fondateur.
          updates.sectorLabelStatus = "pending";
        }
      }

      if (description !== undefined) {
        updates.description = cleanText(description, 400);
      }

      if (rccm !== undefined) {
        const trimmedRccm = cleanText(rccm, 40);
        updates.rccm = trimmedRccm || null;
      }

      await access.bizRef.update(updates);
      return res.json({ success: true, business: { ...access.biz, ...updates } });
    } catch (err) {
      console.error("[Pro Update Business Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour de l'entreprise." });
    }
  });

  // 3. POST /api/pro/member/join : rejoindre une équipe par code d'invitation (AFS-PRO-...) ou accepter une invitation e-mail
  app.post("/api/pro/member/join", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const uid = authUser.uid;
      if (!(await proRateLimit(res, db, uid, "pro_member_join", 10, 60 * 60 * 1000))) return;
      const userEmail = String(authUser.email || "").trim().toLowerCase();
      const rawCode = cleanText(req.body?.inviteCode || req.body?.code, 32).toUpperCase();
      const requestedBizId = cleanText(req.body?.businessId, 128);
      const displayName = cleanText(req.body?.name, 80) || (userEmail ? userEmail.split("@")[0] : "Membre");

      let bizRef: any = null;
      if (requestedBizId) {
        bizRef = db.collection("businesses").doc(requestedBizId);
      } else if (rawCode) {
        const snap = await db.collection("businesses").where("inviteCode", "==", rawCode).limit(1).get();
        if (snap.empty) {
          return res.status(404).json({ success: false, error: "Code d'équipe introuvable." });
        }
        bizRef = snap.docs[0].ref;
      } else {
        return res.status(400).json({ success: false, error: "Code d'invitation ou identifiant d'équipe requis." });
      }

      const result = await db.runTransaction(async (tx: any) => {
        const bizSnap = await tx.get(bizRef);
        if (!bizSnap.exists) {
          throw new Error("BIZ_NOT_FOUND");
        }
        const biz = bizSnap.data() || {};
        if (biz.ownerUserId === uid) {
          return { alreadyMember: true, businessId: bizSnap.id, role: "OWNER" };
        }

        if (biz.accountType === "CHAUFFEUR") {
          throw new Error("SOLO_ACCOUNT");
        }

        const ownerPlan = await getOwnerEffectivePlan(db, biz.ownerUserId, tx);
        const limits = getPlanLimitsFor(ownerPlan);
        const maxMembers = limits.maxMembers;

        const membersSnap = await tx.get(bizRef.collection("members"));
        const memberDocs = membersSnap.docs.map((d: any) => ({ _id: d.id, _ref: d.ref, ...(d.data() || {}) }));

        // Vérifier si déjà membre actif
        const existingActive = memberDocs.find((m: any) => m.userId === uid && m.status === "active");
        if (existingActive) {
          return { alreadyMember: true, businessId: bizSnap.id, role: existingActive.role || "MEMBER" };
        }

        // Chercher si une invitation par e-mail existe déjà pour cet utilisateur
        const invitedMatch = userEmail
          ? memberDocs.find((m: any) => String(m.email || "").trim().toLowerCase() === userEmail && m.status === "invited")
          : null;

        // Si pas d'invitation nominative par e-mail, le code d'équipe doit correspondre
        if (!invitedMatch) {
          if (!rawCode || String(biz.inviteCode || "").toUpperCase() !== rawCode) {
            throw new Error("INVALID_INVITE_CODE");
          }
          const activeOrInvitedCount = memberDocs.filter((m: any) => m.status === "active" || m.status === "invited").length;
          if (activeOrInvitedCount >= maxMembers) {
            throw new Error("LIMIT_REACHED");
          }
        }

        const nowIso = new Date().toISOString();
        const assignedRole = invitedMatch ? (invitedMatch.role || "MEMBER") : "MEMBER";
        const newMemberDoc = {
          id: uid,
          businessId: bizSnap.id,
          userId: uid,
          name: invitedMatch?.name || displayName,
          email: userEmail || invitedMatch?.email || "",
          role: assignedRole,
          status: "active",
          onDuty: false,
          joinedAt: nowIso,
          createdAt: invitedMatch?.createdAt || nowIso
        };

        if (invitedMatch && invitedMatch._id !== uid) {
          tx.delete(invitedMatch._ref);
        }
        tx.set(bizRef.collection("members").doc(uid), newMemberDoc);

        const updatedMembersList = [
          ...memberDocs.filter((m: any) => (!invitedMatch || m._id !== invitedMatch._id) && m._id !== uid),
          newMemberDoc
        ];
        const { memberUids, managerUids } = computeTeamUidArrays(biz.ownerUserId, updatedMembersList, biz.memberUids);
        tx.update(bizRef, {
          memberUids,
          managerUids,
          updatedAt: nowIso
        });

        return { alreadyMember: false, businessId: bizSnap.id, role: assignedRole, member: newMemberDoc };
      });

      return res.json({ success: true, ...result });
    } catch (err: any) {
      if (err.message === "SOLO_ACCOUNT") {
        return res.status(403).json({ success: false, error: "Ce compte est un chauffeur indépendant : il n'accepte pas de membres." });
      }
      if (err.message === "BIZ_NOT_FOUND") {
        return res.status(404).json({ success: false, error: "Équipe introuvable." });
      }
      if (err.message === "INVALID_INVITE_CODE") {
        return res.status(403).json({ success: false, error: "Code d'équipe invalide ou invitation requise." });
      }
      if (err.message === "LIMIT_REACHED") {
        return res.status(403).json({ success: false, error: "Limite de membres atteinte pour le forfait de cette équipe." });
      }
      console.error("[Pro Join Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'adhésion à l'équipe." });
    }
  });

  // 4. POST /api/pro/member/role : changement de rôle par le propriétaire (OWNER uniquement)
  app.post("/api/pro/member/role", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, memberId, role } = req.body || {};
      if (!businessId || !memberId || !ALLOWED_MEMBER_ROLES.includes(role)) {
        return res.status(400).json({ success: false, error: "Paramètres invalides (rôle ADMIN, FIELD_ORGANIZER, MEMBER ou LECTEUR requis)." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || access.role !== "OWNER") {
        return res.status(403).json({ success: false, error: "Seul le propriétaire peut modifier les rôles." });
      }

      const memRef = access.bizRef.collection("members").doc(memberId);
      const memSnap = await memRef.get();
      if (!memSnap.exists) {
        return res.status(404).json({ success: false, error: "Membre introuvable." });
      }
      const memData = memSnap.data() || {};
      if (memData.role === "OWNER" || memData.userId === access.biz.ownerUserId) {
        return res.status(400).json({ success: false, error: "Impossible de modifier le rôle du propriétaire." });
      }

      const nowIso = new Date().toISOString();
      await memRef.update({ role, updatedAt: nowIso });

      // Recalculer memberUids / managerUids
      const allMembersSnap = await access.bizRef.collection("members").get();
      const memberDocs = allMembersSnap.docs.map((d: any) => d.data());
      const { memberUids, managerUids } = computeTeamUidArrays(access.biz.ownerUserId, memberDocs, access.biz.memberUids);
      await access.bizRef.update({ memberUids, managerUids, updatedAt: nowIso });

      return res.json({ success: true, memberId, role });
    } catch (err) {
      console.error("[Pro Change Role Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du changement de rôle." });
    }
  });

  // 5. POST /api/pro/member/remove : retirer un membre de l'équipe (OWNER ou ADMIN)
  app.post("/api/pro/member/remove", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, memberId } = req.body || {};
      if (!businessId || !memberId) {
        return res.status(400).json({ success: false, error: "Paramètres manquants." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || (access.role !== "OWNER" && access.role !== "ADMIN")) {
        return res.status(403).json({ success: false, error: "Action réservée au propriétaire ou à l'administrateur." });
      }

      const memRef = access.bizRef.collection("members").doc(memberId);
      const memSnap = await memRef.get();
      if (!memSnap.exists) {
        return res.status(404).json({ success: false, error: "Membre introuvable." });
      }
      const target = memSnap.data() || {};
      if (target.role === "OWNER" || target.userId === access.biz.ownerUserId) {
        return res.status(403).json({ success: false, error: "Impossible de retirer le propriétaire de l'équipe." });
      }
      if (access.role === "ADMIN" && target.role === "ADMIN") {
        return res.status(403).json({ success: false, error: "Seul le propriétaire peut retirer un administrateur." });
      }

      await memRef.delete();
      const targetUid = target.userId || memberId;
      await access.bizRef.collection("livePositions").doc(targetUid).delete().catch(() => {});

      // Désattribuer tout véhicule lié à ce membre
      const vehSnap = await access.bizRef.collection("vehicles").get();
      for (const vDoc of vehSnap.docs) {
        const vData = vDoc.data() || {};
        if (vData.assignedDriverId === targetUid || vData.assignedDriverId === memberId) {
          await vDoc.ref.update({ assignedDriverId: null, assignedDriverName: null });
        }
      }

      const remainingSnap = await access.bizRef.collection("members").get();
      const remainingDocs = remainingSnap.docs.map((d: any) => d.data());
      const filteredExisting = (access.biz.memberUids || []).filter((u: string) => u !== targetUid && u !== memberId);
      const { memberUids, managerUids } = computeTeamUidArrays(access.biz.ownerUserId, remainingDocs, filteredExisting);
      await access.bizRef.update({ memberUids, managerUids, updatedAt: new Date().toISOString() });

      return res.json({ success: true });
    } catch (err) {
      console.error("[Pro Remove Member Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du retrait du membre." });
    }
  });

  // 6. POST /api/pro/member/leave : un employé quitte l'équipe
  app.post("/api/pro/member/leave", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId } = req.body || {};
      if (!businessId) {
        return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !access.role) {
        return res.status(404).json({ success: false, error: "Vous ne faites pas partie de cette équipe." });
      }
      if (access.role === "OWNER") {
        return res.status(400).json({ success: false, error: "Le propriétaire ne peut pas quitter l'équipe sans la supprimer." });
      }

      if (access.memberDocId) {
        await access.bizRef.collection("members").doc(access.memberDocId).delete();
      }
      await access.bizRef.collection("livePositions").doc(authUser.uid).delete().catch(() => {});

      const vehSnap = await access.bizRef.collection("vehicles").get();
      for (const vDoc of vehSnap.docs) {
        const vData = vDoc.data() || {};
        if (vData.assignedDriverId === authUser.uid || vData.assignedDriverId === access.memberDocId) {
          await vDoc.ref.update({ assignedDriverId: null, assignedDriverName: null });
        }
      }

      const remainingSnap = await access.bizRef.collection("members").get();
      const remainingDocs = remainingSnap.docs.map((d: any) => d.data());
      const filteredExisting = (access.biz.memberUids || []).filter((u: string) => u !== authUser.uid);
      const { memberUids, managerUids } = computeTeamUidArrays(access.biz.ownerUserId, remainingDocs, filteredExisting);
      await access.bizRef.update({ memberUids, managerUids, updatedAt: new Date().toISOString() });

      return res.json({ success: true });
    } catch (err) {
      console.error("[Pro Leave Team Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du départ de l'équipe." });
    }
  });

  // 7. POST /api/pro/vehicle/status : activer / désactiver un véhicule
  app.post("/api/pro/vehicle/status", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, vehicleId, status } = req.body || {};
      if (!businessId || !vehicleId || (status !== "ACTIF" && status !== "INACTIF")) {
        return res.status(400).json({ success: false, error: "Paramètres invalides." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !["OWNER", "ADMIN", "FIELD_ORGANIZER"].includes(access.role || "")) {
        return res.status(403).json({ success: false, error: "Action réservée aux gestionnaires de l'équipe." });
      }

      const vehRef = access.bizRef.collection("vehicles").doc(vehicleId);
      const vehSnap = await vehRef.get();
      if (!vehSnap.exists) {
        return res.status(404).json({ success: false, error: "Véhicule introuvable." });
      }

      const updatedAt = new Date().toISOString();
      await vehRef.update({ status, updatedAt });
      return res.json({ success: true, vehicleId, status });
    } catch (err) {
      console.error("[Pro Toggle Vehicle Status Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du changement de statut du véhicule." });
    }
  });

  // 8. POST /api/pro/vehicle/assign : attribuer (ou retirer) un véhicule à un chauffeur
  app.post("/api/pro/vehicle/assign", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, vehicleId, driverMemberId } = req.body || {};
      if (!businessId || !vehicleId) {
        return res.status(400).json({ success: false, error: "Identifiant d'équipe et de véhicule requis." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !["OWNER", "ADMIN", "FIELD_ORGANIZER"].includes(access.role || "")) {
        return res.status(403).json({ success: false, error: "Seuls le propriétaire, l'administrateur ou le chef de terrain peuvent attribuer un véhicule." });
      }

      const vehRef = access.bizRef.collection("vehicles").doc(vehicleId);
      const vehSnap = await vehRef.get();
      if (!vehSnap.exists) {
        return res.status(404).json({ success: false, error: "Véhicule introuvable." });
      }
      const vehData = vehSnap.data() || {};

      let assignedDriverId: string | null = null;
      let assignedDriverName: string | null = null;

      if (driverMemberId) {
        const memRef = access.bizRef.collection("members").doc(driverMemberId);
        const memSnap = await memRef.get();
        if (!memSnap.exists) {
          return res.status(404).json({ success: false, error: "Chauffeur / membre introuvable dans cette équipe." });
        }
        const memData = memSnap.data() || {};
        assignedDriverId = memData.userId || memSnap.id;
        assignedDriverName = memData.name || "Chauffeur";
        await memRef.update({
          assignedVehicleId: vehicleId,
          assignedVehicleName: vehData.name || "Véhicule"
        });
      }

      // Si le véhicule était déjà attribué à un autre membre, nettoyer son ancien lien
      if (vehData.assignedDriverId && vehData.assignedDriverId !== assignedDriverId) {
        const prevMemSnap = await access.bizRef.collection("members").doc(vehData.assignedDriverId).get();
        if (prevMemSnap.exists) {
          await prevMemSnap.ref.update({ assignedVehicleId: null, assignedVehicleName: null });
        }
      }

      const nowIso = new Date().toISOString();
      await vehRef.update({
        assignedDriverId,
        assignedDriverName,
        updatedAt: nowIso
      });

      return res.json({
        success: true,
        vehicleId,
        assignedDriverId,
        assignedDriverName
      });
    } catch (err) {
      console.error("[Pro Assign Vehicle Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'attribution du véhicule." });
    }
  });

  // 9. POST /api/pro/vehicle/delete : supprimer un véhicule
  app.post("/api/pro/vehicle/delete", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, vehicleId } = req.body || {};
      if (!businessId || !vehicleId) {
        return res.status(400).json({ success: false, error: "Paramètres manquants." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !["OWNER", "ADMIN", "FIELD_ORGANIZER"].includes(access.role || "")) {
        return res.status(403).json({ success: false, error: "Action réservée aux gestionnaires de l'équipe." });
      }

      const vehRef = access.bizRef.collection("vehicles").doc(vehicleId);
      const vehSnap = await vehRef.get();
      if (!vehSnap.exists) {
        return res.status(404).json({ success: false, error: "Véhicule introuvable." });
      }
      const vehData = vehSnap.data() || {};
      await vehRef.delete();

      if (vehData.fleetId) {
        const fleetRef = access.bizRef.collection("fleets").doc(vehData.fleetId);
        const fleetSnap = await fleetRef.get();
        if (fleetSnap.exists) {
          const currentCount = Number(fleetSnap.data()?.vehiclesCount || 0);
          await fleetRef.update({ vehiclesCount: Math.max(0, currentCount - 1) });
        }
      }

      return res.json({ success: true });
    } catch (err) {
      console.error("[Pro Delete Vehicle Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la suppression du véhicule." });
    }
  });

  // 10. POST /api/pro/duty/toggle : basculer « En service / Hors service »
  // VIE PRIVÉE :
  // - Position écrite uniquement dans businesses/{id}/livePositions/{uid} quand onDuty = true
  // - Supprimée immédiatement dès que l'agent passe « Hors service » (onDuty = false)
  // - Jamais conservée plus de 30 jours (expiresAt = now + 30j)
  app.post("/api/pro/duty/toggle", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const uid = authUser.uid;
      if (!(await proRateLimit(res, db, uid, "pro_duty_toggle", 120, 60 * 60 * 1000))) return;
      const { businessId, onDuty, location } = req.body || {};
      if (!businessId || typeof onDuty !== "boolean") {
        return res.status(400).json({ success: false, error: "Paramètres invalides (businessId et onDuty requis)." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Vous ne faites pas partie de cette équipe." });
      }
      if (access.role === READ_ONLY_ROLE) {
        return res.status(403).json({ success: false, error: READ_ONLY_ERROR });
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const memDocId = access.memberDocId || uid;
      const memRef = access.bizRef.collection("members").doc(memDocId);
      const posRef = access.bizRef.collection("livePositions").doc(uid);
      // Consentement GPS : sans accord explicite de l'employé, aucune position n'est enregistrée.
      const gpsConsentGiven = access.memberData?.gpsConsent?.given === true;

      await memRef.set(
        {
          onDuty,
          dutyUpdatedAt: nowIso
        },
        { merge: true }
      );

      if (!onDuty) {
        // Hors service : suppression immédiate de la position en direct
        await posRef.delete().catch(() => {});
        return res.json({
          success: true,
          onDuty: false,
          livePosition: null,
          message: "Vous êtes maintenant hors service. Votre position n'est plus partagée."
        });
      }

      // En service : si une position GPS valide est fournie, on l'enregistre dans la sous-collection protégée livePositions/{uid}
      let livePosition: any = null;
      let needsConsent = false;
      if (location && typeof location === "object" && !gpsConsentGiven) {
        needsConsent = true;
        await posRef.delete().catch(() => {});
      } else if (location && typeof location === "object") {
        const lat = Number(location.lat);
        const lng = Number(location.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          const accuracy = Number.isFinite(Number(location.accuracy)) ? Math.round(Number(location.accuracy)) : null;
          const addressName = cleanText(location.addressName, 120);

          // Chercher si un véhicule est attribué à cet agent
          let vehicleId = access.memberData?.assignedVehicleId || null;
          let vehicleName = access.memberData?.assignedVehicleName || null;
          if (!vehicleId) {
            const vehSnap = await access.bizRef.collection("vehicles").get();
            const assignedVeh = vehSnap.docs.find((d: any) => d.data()?.assignedDriverId === uid || d.data()?.assignedDriverId === memDocId);
            if (assignedVeh) {
              vehicleId = assignedVeh.id;
              vehicleName = assignedVeh.data()?.name || null;
            }
          }

          livePosition = {
            userId: uid,
            businessId,
            memberName: access.memberData?.name || authUser.email?.split("@")[0] || "Agent",
            role: access.role,
            vehicleId,
            vehicleName,
            lat,
            lng,
            accuracy,
            addressName,
            updatedAt: nowIso,
            expiresAt: new Date(nowMs + LIVE_POSITION_MAX_AGE_MS).toISOString()
          };
          await posRef.set(livePosition);
        }
      }

      return res.json({
        success: true,
        onDuty: true,
        livePosition,
        needsConsent,
        message: needsConsent
          ? "Vous êtes en service. Votre position n'est pas partagée tant que vous n'avez pas donné votre accord."
          : "Vous êtes maintenant en service."
      });
    } catch (err) {
      console.error("[Pro Duty Toggle Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du changement de statut de service." });
    }
  });

  // 10b. POST /api/pro/consent : l'employé donne ou retire son accord de partage GPS
  app.post("/api/pro/consent", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const uid = authUser.uid;
      if (!(await proRateLimit(res, db, uid, "pro_gps_consent", 60, 60 * 60 * 1000))) return;
      const { businessId, accept } = req.body || {};
      if (!businessId || typeof accept !== "boolean") {
        return res.status(400).json({ success: false, error: "Paramètres invalides (businessId et accept requis)." });
      }
      const access = await resolveBusinessMemberAccess(db, businessId, uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Vous ne faites pas partie de cette équipe." });
      }
      if (access.role === READ_ONLY_ROLE) {
        return res.status(403).json({ success: false, error: READ_ONLY_ERROR });
      }
      const nowIso = new Date().toISOString();
      const memRef = access.bizRef.collection("members").doc(access.memberDocId || uid);
      await memRef.set({ gpsConsent: { given: accept, at: nowIso, version: GPS_CONSENT_VERSION } }, { merge: true });
      if (!accept) {
        // Retrait de l'accord : la position en direct est supprimée immédiatement
        await access.bizRef.collection("livePositions").doc(uid).delete().catch(() => {});
      }
      return res.json({
        success: true,
        gpsConsent: { given: accept, at: nowIso, version: GPS_CONSENT_VERSION },
        message: accept ? "Merci, votre accord est enregistré." : "Accord retiré. Votre position n'est plus partagée."
      });
    } catch (err) {
      console.error("[Pro GPS Consent Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement de votre choix." });
    }
  });

  // 11. GET /api/pro/live-positions : lecture protégée des positions des agents en service
  // - Patron, Administrateur et Chef de terrain voient tous les agents en service
  // - Un simple chauffeur (MEMBER) ne voit que lui-même
  // - Toute position > 30 jours est supprimée et ignorée
  app.get("/api/pro/live-positions", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const businessId = typeof req.query.businessId === "string" ? req.query.businessId.trim() : "";
      if (!businessId) {
        return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Accès refusé." });
      }

      const canSeeAll = access.role === "OWNER" || access.role === "ADMIN" || access.role === "FIELD_ORGANIZER";
      const posSnap = await access.bizRef.collection("livePositions").get();
      const memSnapAll = await access.bizRef.collection("members").get();
      const consentedIds = new Set<string>(
        memSnapAll.docs
          .map((d: any) => ({ id: d.id, ...(d.data() || {}) }))
          .filter((m: any) => m.gpsConsent?.given === true)
          .flatMap((m: any) => [m.id, m.userId].filter(Boolean))
      );
      const nowMs = Date.now();
      const positions: any[] = [];

      for (const pDoc of posSnap.docs) {
        const p = pDoc.data() || {};
        const expMs = p.expiresAt ? Date.parse(p.expiresAt) : 0;
        const updMs = p.updatedAt ? Date.parse(p.updatedAt) : 0;
        if ((expMs > 0 && expMs <= nowMs) || (updMs > 0 && nowMs - updMs > LIVE_POSITION_MAX_AGE_MS)) {
          await pDoc.ref.delete().catch(() => {});
          continue;
        }
        if (!consentedIds.has(pDoc.id) && !consentedIds.has(p.userId)) continue;
        if (canSeeAll || pDoc.id === authUser.uid || p.userId === authUser.uid) {
          positions.push({ userId: pDoc.id, ...p });
        }
      }

      return res.json({ success: true, role: access.role, positions });
    } catch (err) {
      console.error("[Pro Live Positions Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la lecture des positions." });
    }
  });

  // 12. POST /api/pro/alerts/trigger : déclencher un SOS ou une alerte de flotte
  app.post("/api/pro/alerts/trigger", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const uid = authUser.uid;
      if (!(await proRateLimit(res, db, uid, "pro_alert_trigger", 20, 60 * 60 * 1000))) return;
      const { businessId, type, message, location } = req.body || {};
      if (!businessId) {
        return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Vous ne faites pas partie de cette équipe." });
      }
      if (access.role === READ_ONLY_ROLE) {
        return res.status(403).json({ success: false, error: READ_ONLY_ERROR });
      }

      const alertType = ALLOWED_ALERT_TYPES.includes(type) ? type : "SOS";
      const cleanMessage = cleanText(message, 300) || `Alerte ${alertType} déclenchée par un membre de la flotte`;

      let lat: number | null = null;
      let lng: number | null = null;
      let addressName = "";
      if (location && typeof location === "object") {
        const la = Number(location.lat);
        const ln = Number(location.lng);
        if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
          lat = la;
          lng = ln;
        }
        addressName = cleanText(location.addressName, 120);
      }
      // Position jointe seulement avec l'accord de l'agent, sauf SOS et accident déclenchés par lui-même (secours).
      // L'alerte elle-même part toujours : seul le positionnement est retiré.
      if ((lat !== null || lng !== null) && access.memberData?.gpsConsent?.given !== true && !GPS_ALERT_TYPES_WITHOUT_CONSENT.includes(alertType)) {
        lat = null;
        lng = null;
        addressName = "";
      }

      const memDocId = access.memberDocId || uid;
      let vehicleId = access.memberData?.assignedVehicleId || null;
      let vehicleName = access.memberData?.assignedVehicleName || null;
      if (!vehicleId) {
        const vehSnap = await access.bizRef.collection("vehicles").get();
        const assignedVeh = vehSnap.docs.find((d: any) => d.data()?.assignedDriverId === uid || d.data()?.assignedDriverId === memDocId);
        if (assignedVeh) {
          vehicleId = assignedVeh.id;
          vehicleName = assignedVeh.data()?.name || null;
        }
      }

      const nowIso = new Date().toISOString();
      const alertRef = access.bizRef.collection("alerts").doc();
      const newAlert = {
        id: alertRef.id,
        businessId,
        triggeredByUid: uid,
        triggeredByName: access.memberData?.name || authUser.email?.split("@")[0] || "Agent",
        vehicleId,
        vehicleName,
        type: alertType,
        message: cleanMessage,
        lat,
        lng,
        addressName,
        status: "OPEN",
        acknowledgedByUid: null,
        acknowledgedByName: null,
        acknowledgedAt: null,
        closedByUid: null,
        closedByName: null,
        closedAt: null,
        closingNote: null,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await alertRef.set(newAlert);
      if (deps.notifyTeam) {
        deps.notifyTeam(req, db, businessId, {
          title: `🚨 Alerte ${alertType} — ${newAlert.triggeredByName}`,
          body: vehicleName ? `${cleanMessage} (${vehicleName})` : cleanMessage,
          excludeUid: uid,
          kind: "sos"
        }).catch(() => {});
      }
      return res.status(201).json({ success: true, alert: newAlert });
    } catch (err) {
      console.error("[Pro Trigger Alert Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'envoi de l'alerte de flotte." });
    }
  });

  // 13. POST /api/pro/alerts/acknowledge : prise en charge d'une alerte (OWNER, ADMIN, FIELD_ORGANIZER)
  app.post("/api/pro/alerts/acknowledge", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, alertId } = req.body || {};
      if (!businessId || !alertId) {
        return res.status(400).json({ success: false, error: "Paramètres manquants." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !["OWNER", "ADMIN", "FIELD_ORGANIZER"].includes(access.role || "")) {
        return res.status(403).json({ success: false, error: "Seuls le propriétaire, l'administrateur ou le chef de terrain peuvent prendre en charge une alerte." });
      }

      const alertRef = access.bizRef.collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte introuvable." });
      }
      const alertData = alertSnap.data() || {};
      if (alertData.status === "CLOSED") {
        return res.status(400).json({ success: false, error: "Cette alerte est déjà clôturée." });
      }

      const nowIso = new Date().toISOString();
      const actorName = access.memberData?.name || authUser.email?.split("@")[0] || "Responsable";
      const patch = {
        status: "ACKNOWLEDGED",
        acknowledgedByUid: authUser.uid,
        acknowledgedByName: actorName,
        acknowledgedAt: nowIso,
        updatedAt: nowIso
      };
      await alertRef.update(patch);
      return res.json({ success: true, alert: { id: alertId, ...alertData, ...patch } });
    } catch (err) {
      console.error("[Pro Acknowledge Alert Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la prise en charge de l'alerte." });
    }
  });

  // 14. POST /api/pro/alerts/close : clôturer une alerte avec une note
  app.post("/api/pro/alerts/close", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const { businessId, alertId, closingNote } = req.body || {};
      if (!businessId || !alertId) {
        return res.status(400).json({ success: false, error: "Paramètres manquants." });
      }

      const access = await resolveBusinessMemberAccess(db, businessId, authUser.uid, authUser.email);
      if (!access || !access.role) {
        return res.status(403).json({ success: false, error: "Accès refusé." });
      }

      const alertRef = access.bizRef.collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte introuvable." });
      }
      const alertData = alertSnap.data() || {};
      const isManager = ["OWNER", "ADMIN", "FIELD_ORGANIZER"].includes(access.role);
      if (!isManager && alertData.triggeredByUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Seul un responsable ou l'auteur de l'alerte peut la clôturer." });
      }

      const nowIso = new Date().toISOString();
      const actorName = access.memberData?.name || authUser.email?.split("@")[0] || "Responsable";
      const patch = {
        status: "CLOSED",
        closedByUid: authUser.uid,
        closedByName: actorName,
        closedAt: nowIso,
        closingNote: cleanText(closingNote, 300) || "Incident résolu.",
        updatedAt: nowIso
      };
      await alertRef.update(patch);
      return res.json({ success: true, alert: { id: alertId, ...alertData, ...patch } });
    } catch (err) {
      console.error("[Pro Close Alert Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la clôture de l'alerte." });
    }
  });

  // 15. POST /api/pro/admin/migrate-member-uids : Route réservée au Fondateur
  // Ajoute memberUids, managerUids et inviteCode aux entreprises existantes à partir de leurs membres actuels, sans rien supprimer.
  app.post("/api/pro/admin/migrate-member-uids", async (req, res) => {
    try {
      const founderCheck = await deps.verifyFounderAuth(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur." });
      }
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) {
        return res.status(500).json({ success: false, error: "Base de données non disponible." });
      }

      const bizSnap = await db.collection("businesses").get();
      let migratedCount = 0;
      const businessesUpdated: string[] = [];

      for (const bDoc of bizSnap.docs) {
        const bData = bDoc.data() || {};
        const membersSnap = await bDoc.ref.collection("members").get();
        const memberDocs = membersSnap.docs.map((d: any) => d.data());

        const { memberUids, managerUids } = computeTeamUidArrays(
          bData.ownerUserId,
          memberDocs,
          Array.isArray(bData.memberUids) ? bData.memberUids : []
        );

        const patch: Record<string, any> = {
          memberUids,
          managerUids
        };
        if (!bData.inviteCode) {
          patch.inviteCode = generateProInviteCode(bDoc.id);
        }

        await bDoc.ref.update(patch);
        migratedCount++;
        businessesUpdated.push(bDoc.id);
      }

      return res.json({
        success: true,
        migratedCount,
        businessesUpdated
      });
    } catch (err) {
      console.error("[Pro Migrate memberUids Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la migration des équipes Pro." });
    }
  });

  // 16. POST /api/pro/admin/verification-status : Route réservée au Fondateur pour modifier le statut de vérification d'une entreprise
  app.post("/api/pro/admin/verification-status", async (req, res) => {
    try {
      const founderCheck = await deps.verifyFounderAuth(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur." });
      }
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) {
        return res.status(500).json({ success: false, error: "Base de données non disponible." });
      }

      const { businessId, status, sectorLabelStatus } = req.body || {};
      const sectorDecision = ["approved", "rejected"].includes(sectorLabelStatus) ? sectorLabelStatus : null;
      const statusOk = ["none", "pending", "verified", "rejected"].includes(status);
      if (!businessId || typeof businessId !== "string" || (!statusOk && !sectorDecision)) {
        return res.status(400).json({ success: false, error: "Paramètres invalides." });
      }

      const bizRef = db.collection("businesses").doc(businessId);
      const bizSnap = await bizRef.get();
      if (!bizSnap.exists) {
        return res.status(404).json({ success: false, error: "Entreprise introuvable." });
      }
      if (sectorDecision && !(bizSnap.data() || {}).sectorLabel) {
        return res.status(400).json({ success: false, error: "Cette entreprise n'a pas de nom d'activité à valider." });
      }

      const adminUpdates: Record<string, any> = { updatedAt: new Date().toISOString() };
      if (statusOk) adminUpdates.verificationStatus = status;
      if (sectorDecision) adminUpdates.sectorLabelStatus = sectorDecision;
      await bizRef.update(adminUpdates);

      return res.json({ success: true, businessId, verificationStatus: statusOk ? status : undefined, sectorLabelStatus: sectorDecision || undefined });
    } catch (err) {
      console.error("[Pro Admin Verification Status Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour du statut de vérification." });
    }
  });

  // 17. POST /api/pro/quote-request : une entreprise demande une offre sur mesure à AfriSOS (propriétaire ou administrateur seulement)
  app.post("/api/pro/quote-request", async (req, res) => {
    try {
      const gate = await proGate(req, res);
      if (!gate) return;
      const { authUser, db } = gate;
      const b = (req.body || {}) as Record<string, any>;
      const businessId = typeof b.businessId === "string" ? b.businessId.trim() : "";
      if (!businessId || businessId.length > 128 || businessId.includes("/")) {
        return res.status(400).json({ success: false, error: "Entreprise invalide." });
      }
      const need = typeof b.need === "string" ? b.need.trim().slice(0, 1500) : "";
      const contact = typeof b.contact === "string" ? b.contact.trim().slice(0, 120) : "";
      const toCount = (v: unknown) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0; };
      const vehicles = toCount(b.vehicles);
      const people = toCount(b.people);
      if (need.length < 10) {
        return res.status(400).json({ success: false, error: "Décris ton besoin en quelques mots (10 caractères minimum)." });
      }
      if (contact.length < 5) {
        return res.status(400).json({ success: false, error: "Indique un téléphone ou un e-mail pour te répondre." });
      }
      const bizSnap = await db.collection("businesses").doc(businessId).get();
      if (!bizSnap.exists) {
        return res.status(404).json({ success: false, error: "Entreprise introuvable." });
      }
      const biz = bizSnap.data() || {};
      const uid = authUser.uid;
      const isManager = biz.ownerUserId === uid || (Array.isArray(biz.managerUids) && biz.managerUids.includes(uid));
      if (!isManager) {
        return res.status(403).json({ success: false, error: "Seul le propriétaire ou un administrateur peut demander un devis." });
      }
      if (!(await proRateLimit(res, db, uid, "pro_quote_request", 3, 24 * 60 * 60 * 1000))) return;
      const ref = db.collection("proQuoteRequests").doc();
      await ref.set({
        businessId,
        businessName: typeof biz.name === "string" ? biz.name.slice(0, 120) : "",
        requesterUid: uid,
        requesterEmail: typeof authUser.email === "string" ? authUser.email.slice(0, 120) : "",
        vehicles,
        people,
        need,
        contact,
        status: "new",
        createdAt: new Date().toISOString()
      });
      return res.json({ success: true, id: ref.id });
    } catch (err) {
      console.error("[Pro Quote Request Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'envoi de la demande." });
    }
  });

  // 18. GET /api/pro/admin/quote-requests : liste des demandes de devis (Fondateur seulement)
  app.get("/api/pro/admin/quote-requests", async (req, res) => {
    try {
      const founderCheck = await deps.verifyFounderAuth(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur." });
      }
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ success: false, error: "Base de données non disponible." });
      const snap = await db.collection("proQuoteRequests").orderBy("createdAt", "desc").limit(100).get();
      return res.json({ success: true, requests: snap.docs.map((d: any) => ({ id: d.id, ...d.data() })) });
    } catch (err) {
      console.error("[Pro Quote List Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement des demandes." });
    }
  });

  // 19. POST /api/pro/admin/quote-status : le Fondateur marque une demande « traitée » ou « nouvelle »
  app.post("/api/pro/admin/quote-status", async (req, res) => {
    try {
      const founderCheck = await deps.verifyFounderAuth(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur." });
      }
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ success: false, error: "Base de données non disponible." });
      const { id, status } = req.body || {};
      if (typeof id !== "string" || !id || id.includes("/") || !["new", "done"].includes(status)) {
        return res.status(400).json({ success: false, error: "Paramètres invalides." });
      }
      const ref = db.collection("proQuoteRequests").doc(id);
      if (!(await ref.get()).exists) return res.status(404).json({ success: false, error: "Demande introuvable." });
      await ref.update({ status, updatedAt: new Date().toISOString() });
      return res.json({ success: true });
    } catch (err) {
      console.error("[Pro Quote Status Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour." });
    }
  });
}
