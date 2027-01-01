import type { Express } from "express";
import type express from "express";
import { ALL_PRO_SECTORS, ALL_VEHICLE_TYPES, isNewProSector, isNewVehicleType, cleanSectorLabel, cleanExtraSectors } from "../../src/shared/businessSectors";
import { PLAN_LIMITS as SERVER_PLAN_LIMITS } from "../../src/shared/proLimits";
import { generateProInviteCode } from "./fleetRoutes";

export interface ProBusinessRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
}

export function registerProBusinessRoutes(app: Express, deps: ProBusinessRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);

  // ==================== PRO BUSINESS API ====================

  const ALLOWED_PRO_SECTORS = ALL_PRO_SECTORS;

  const ALLOWED_VEHICLE_TYPES = ALL_VEHICLE_TYPES;

  const ALLOWED_MEMBER_ROLES = ["ADMIN", "FIELD_ORGANIZER", "MEMBER", "LECTEUR"];

  const FORBIDDEN_NAME_KEYWORDS = [
    "afrisos",
    "police",
    "gendarmerie",
    "samu",
    "pompiers",
    "ministere"
  ];

  function computeNameKey(name: string): string {
    return name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  function isValidEmail(email: unknown): email is string {
    if (typeof email !== "string") return false;
    const trimmed = email.trim();
    if (trimmed.length === 0 || trimmed.length > 120) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  }

  function getPlanLimits(plan: string) {
    const validPlan = (SERVER_PLAN_LIMITS as any)[plan] ? plan : "FREE";
    return (SERVER_PLAN_LIMITS as any)[validPlan];
  }

  async function getBusinessAccess(
    businessId: string,
    uid: string,
    dbOverride?: any
  ): Promise<{ biz: FirebaseFirestore.DocumentData; role: string | null } | null> {
    const db = dbOverride || deps.getAdminDb();
    if (!db || !businessId) return null;
    const bizRef = db.collection("businesses").doc(businessId);
    const bizSnap = await bizRef.get();
    if (!bizSnap.exists) {
      return null;
    }
    const biz = bizSnap.data()!;
    if (biz.ownerUserId === uid) {
      return { biz, role: "OWNER" };
    }
    const memSnap = await bizRef.collection("members").doc(uid).get();
    if (memSnap.exists) {
      const memData = memSnap.data()!;
      if (memData.status === "active") {
        return { biz, role: memData.role || null };
      }
    }
    return { biz, role: null };
  }

  async function getOwnerPlan(
    ownerUid: string,
    transaction?: FirebaseFirestore.Transaction,
    dbOverride?: any
  ): Promise<string> {
    const db = dbOverride || deps.getAdminDb();
    if (!db || !ownerUid) return "FREE";
    try {
      const docRef = db.collection("subscriptions").doc(ownerUid);
      const subSnap = transaction ? await transaction.get(docRef) : await docRef.get();
      if (!subSnap.exists) return "FREE";
      const data = subSnap.data()!;
      if (data.status !== "active") return "FREE";
      if (!data.expiresAt) return "FREE";
      const expiresAtMs = new Date(data.expiresAt).getTime();
      if (isNaN(expiresAtMs) || expiresAtMs <= Date.now()) return "FREE";
      const plan = data.planId || data.plan;
      if (plan && (SERVER_PLAN_LIMITS as any)[plan]) {
        return plan;
      }
      return "FREE";
    } catch {
      return "FREE";
    }
  }

  app.post("/api/pro/business/create", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { name, sector, rccm, contactEmail } = req.body;
      // Type de compte : chauffeur indépendant (1 personne) ou entreprise
      const accountType = req.body?.accountType === "CHAUFFEUR" ? "CHAUFFEUR" : "ENTREPRISE";
      if (accountType === "CHAUFFEUR" && !["Taxi", "VTC", "Livraison", "Transport"].includes(String(sector))) {
        return res.status(400).json({ error: "Secteur non valide pour un chauffeur indépendant." });
      }
      const extraSectors = cleanExtraSectors(req.body?.extraSectors, typeof sector === "string" ? sector : null);
      const hasAutre = sector === "Autre" || extraSectors.includes("Autre");
      const sectorLabelCheck = cleanSectorLabel(hasAutre ? req.body?.sectorLabel : null);
      if (!sectorLabelCheck.ok) {
        return res.status(400).json({ error: (sectorLabelCheck as any).error });
      }

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom de l'équipe est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom doit comporter entre 2 et 80 caractères." });
      }

      if (typeof sector !== "string" || !ALLOWED_PRO_SECTORS.includes(sector)) {
        return res.status(400).json({ error: "Secteur d'activité non valide." });
      }
      if (isNewProSector(sector)) {
        const sectorGate = await assertModuleOperationalForCitizen(req, "business_sectors", "Secteurs entreprise", { defaultStatus: "HIDDEN" });
        if (!sectorGate.allowed) {
          return res.status(sectorGate.status || 403).json({ error: sectorGate.error || "Ce secteur n'est pas encore disponible." });
        }
      }

      if (accountType === "CHAUFFEUR" && extraSectors.length > 0) {
        return res.status(400).json({ error: "Un chauffeur indépendant n'a qu'un seul secteur." });
      }
      if (extraSectors.some((s) => isNewProSector(s))) {
        const extraGate = await assertModuleOperationalForCitizen(req, "business_sectors", "Secteurs entreprise", { defaultStatus: "HIDDEN" });
        if (!extraGate.allowed) {
          return res.status(extraGate.status || 403).json({ error: extraGate.error || "Ce secteur n'est pas encore disponible." });
        }
      }

      let trimmedRccm: string | null = null;
      if (rccm !== undefined && rccm !== null && typeof rccm === "string") {
        const t = rccm.trim();
        if (t.length > 0) {
          if (t.length > 40) {
            return res.status(400).json({ error: "Le RCCM ne doit pas dépasser 40 caractères." });
          }
          trimmedRccm = t;
        }
      }

      if (!isValidEmail(contactEmail)) {
        return res.status(400).json({ error: "Format d'email de contact non valide (max 120 caractères)." });
      }
      const trimmedEmail = contactEmail.trim();

      const nameKey = computeNameKey(trimmedName);
      if (!nameKey) {
        return res.status(400).json({ error: "Nom d'équipe invalide." });
      }

      if (FORBIDDEN_NAME_KEYWORDS.some((kw) => nameKey.includes(kw))) {
        return res.status(400).json({ error: "Ce nom d'équipe n'est pas autorisé." });
      }

      const uid = authUser.uid;
      const bizRef = db.collection("businesses").doc();
      const bizId = bizRef.id;
      const now = new Date().toISOString();
      const inviteCode = generateProInviteCode(bizId);

      await db.runTransaction(async (transaction: any) => {
        // Single business per account check in transaction
        const existingOwnerSnap = await transaction.get(
          db.collection("businesses").where("ownerUserId", "==", uid).limit(1)
        );
        if (!existingOwnerSnap.empty) {
          throw new Error("ALREADY_HAS_BUSINESS");
        }

        // Unique nameKey & nameReserved check in transaction
        const existingNameSnap = await transaction.get(
          db.collection("businesses").where("nameKey", "==", nameKey).limit(1)
        );
        if (!existingNameSnap.empty) {
          const matchedBiz = existingNameSnap.docs[0].data() || {};
          if (matchedBiz.nameReserved === true) {
            throw new Error("NAME_RESERVED");
          }
          throw new Error("NAME_TAKEN");
        }

        const memberRef = bizRef.collection("members").doc(uid);
        const fleetRef = bizRef.collection("fleets").doc();

        transaction.set(bizRef, {
          id: bizId,
          companyName: trimmedName,
          nameKey,
          accountType,
          sector,
          sectorLabel: sectorLabelCheck.value,
          sectorLabelStatus: sectorLabelCheck.value ? "pending" : null,
          extraSectors,
          rccm: trimmedRccm,
          ownerUserId: uid,
          contactEmail: trimmedEmail,
          verificationStatus: "none",
          status: "active",
          inviteCode,
          createdAt: now,
          updatedAt: now,
          memberUids: [uid],
          managerUids: [uid]
        });

        transaction.set(memberRef, {
          id: uid,
          businessId: bizId,
          userId: uid,
          name: authUser.email?.split("@")[0] || "Propriétaire",
          email: trimmedEmail,
          role: "OWNER",
          status: "active",
          onDuty: false,
          joinedAt: now,
          createdAt: now
        });

        transaction.set(fleetRef, {
          id: fleetRef.id,
          businessId: bizId,
          name: "Flotte Principale",
          vehiclesCount: 0,
          driversCount: 1,
          adminUserId: uid,
          activeZone: "Non définie",
          createdAt: now
        });
      });

      res.status(201).json({ success: true, businessId: bizId });
    } catch (err: any) {
      if (err.message === "ALREADY_HAS_BUSINESS") {
        return res.status(409).json({ error: "Vous avez déjà une équipe." });
      }
      if (err.message === "NAME_RESERVED") {
        return res.status(409).json({ error: "Ce nom d'équipe est réservé par une entreprise certifiée." });
      }
      if (err.message === "NAME_TAKEN") {
        return res.status(409).json({ error: "Ce nom est déjà pris." });
      }
      console.error("[Pro API] Error creating business:", err);
      res.status(500).json({ error: "Erreur lors de la création de l'équipe." });
    }
  });

  app.post("/api/pro/business/delete", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, confirmName } = req.body;
      if (!businessId || typeof businessId !== "string" || !confirmName || typeof confirmName !== "string") {
        return res.status(400).json({ error: "Données manquantes ou invalides." });
      }

      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      if (access.role !== "OWNER") {
        return res.status(403).json({ error: "Seul le propriétaire peut supprimer l'équipe." });
      }

      const bizData = access.biz;
      if ((bizData.companyName || "").trim() !== confirmName.trim()) {
        return res.status(400).json({ error: "Le nom de confirmation est incorrect." });
      }

      const bizRef = db.collection("businesses").doc(businessId);

      // Cascade deletion in batches of maximum 400 documents
      const subCollections = ["members", "fleets", "vehicles", "invites", "alerts", "livePositions"];
      for (const coll of subCollections) {
        const snap = await bizRef.collection(coll).get();
        for (let i = 0; i < snap.docs.length; i += 400) {
          const chunk = snap.docs.slice(i, i + 400);
          const batch = db.batch();
          chunk.forEach((d: any) => batch.delete(d.ref));
          await batch.commit();
        }
      }

      await bizRef.delete();

      // Audit Log with owner user ID
      await db.collection("adminAuditLogs").add({
        actor: authUser.email || authUser.uid,
        action: "DELETE_BUSINESS",
        businessId,
        ownerUserId: bizData.ownerUserId,
        companyName: bizData.companyName,
        details: `Suppression de l'équipe ${bizData.companyName} (${businessId}) par le propriétaire (${bizData.ownerUserId}).`,
        timestamp: new Date().toISOString()
      });

      res.json({ success: true });
    } catch (err: any) {
      console.error("[Pro API] Error deleting business:", err);
      res.status(500).json({ error: "Erreur lors de la suppression de l'équipe." });
    }
  });

  app.post("/api/pro/member/add", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, name, email, role } = req.body;
      if (!businessId || typeof businessId !== "string") {
        return res.status(400).json({ error: "Identifiant d'équipe requis." });
      }

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom du membre est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom du membre doit comporter entre 1 et 80 caractères." });
      }

      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Format d'email non valide (max 120 caractères)." });
      }
      const trimmedEmail = email.trim();

      if (typeof role !== "string" || !ALLOWED_MEMBER_ROLES.includes(role)) {
        return res.status(400).json({ error: "Rôle non autorisé (ADMIN, FIELD_ORGANIZER, MEMBER ou LECTEUR)." });
      }

      // Access verification
      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      if (access.role !== "OWNER" && access.role !== "ADMIN") {
        return res.status(403).json({ error: "Action réservée au propriétaire ou à l'administrateur." });
      }

      if (access.biz?.accountType === "CHAUFFEUR") {
        return res.status(403).json({ error: "Un compte chauffeur indépendant n'a pas d'équipe. Créez un compte Entreprise pour inviter des membres." });
      }

      if (role === "ADMIN" && access.role !== "OWNER") {
        return res.status(403).json({ error: "Seul le propriétaire peut désigner un administrateur." });
      }

      // Read owner plan and limits
      const ownerPlan = await getOwnerPlan(access.biz.ownerUserId, undefined, db);
      const limits = getPlanLimits(ownerPlan);
      const maxMembers = limits.maxMembers;

      const bizRef = db.collection("businesses").doc(businessId);
      const memRef = bizRef.collection("members").doc();
      const now = new Date().toISOString();

      const newMember = {
        id: memRef.id,
        businessId,
        userId: `usr_invited_${Date.now().toString(36)}`,
        name: trimmedName,
        email: trimmedEmail,
        role,
        status: "invited",
        onDuty: false,
        createdAt: now
      };

      await db.runTransaction(async (transaction: any) => {
        const membersSnap = await transaction.get(bizRef.collection("members"));

        // Refuse email already present in team
        const emailLower = trimmedEmail.toLowerCase();
        const emailExists = membersSnap.docs.some(
          (d: any) => (d.data().email || "").trim().toLowerCase() === emailLower
        );
        if (emailExists) {
          throw new Error("EMAIL_ALREADY_EXISTS");
        }

        // Count active and invited members
        const activeOrInvitedCount = membersSnap.docs.filter((d: any) => {
          const s = d.data().status;
          return s === "active" || s === "invited";
        }).length;

        if (activeOrInvitedCount >= maxMembers) {
          throw new Error("LIMIT_REACHED");
        }

        transaction.set(memRef, newMember);
      });

      res.json({ success: true, member: newMember });
    } catch (err: any) {
      if (err.message === "EMAIL_ALREADY_EXISTS") {
        return res.status(409).json({ error: "Cet email fait déjà partie de l'équipe." });
      }
      if (err.message === "LIMIT_REACHED") {
        return res.status(403).json({ error: "Limite de membres atteinte pour ce forfait." });
      }
      console.error("[Pro API] Error adding member:", err);
      res.status(500).json({ error: "Erreur lors de l'ajout du membre." });
    }
  });

  app.post("/api/pro/vehicle/add", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || deps.getAdminDb();
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, fleetId, name, type, registration } = req.body;
      if (!businessId || typeof businessId !== "string") {
        return res.status(400).json({ error: "Identifiant d'équipe requis." });
      }
      if (!fleetId || typeof fleetId !== "string") {
        return res.status(400).json({ error: "Identifiant de flotte requis." });
      }

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom du véhicule est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom du véhicule doit comporter entre 1 et 80 caractères." });
      }

      if (typeof type !== "string" || !ALLOWED_VEHICLE_TYPES.includes(type)) {
        return res.status(400).json({ error: "Type de véhicule non valide." });
      }

      let trimmedRegistration: string | null = null;
      if (registration !== undefined && registration !== null && typeof registration === "string") {
        const t = registration.trim();
        if (t.length > 0) {
          if (t.length > 20 || !/^[A-Za-z0-9\- ]+$/.test(t)) {
            return res.status(400).json({
              error: "Immatriculation non valide (lettres, chiffres, tiret et espace, max 20 caractères)."
            });
          }
          trimmedRegistration = t;
        }
      }

      // Access verification (OWNER, ADMIN, or FIELD_ORGANIZER)
      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      const allowedRoles = ["OWNER", "ADMIN", "FIELD_ORGANIZER"];
      if (!allowedRoles.includes(access.role || "")) {
        return res.status(403).json({ error: "Action réservée aux gestionnaires de l'équipe." });
      }

      if (isNewVehicleType(type) && !isNewProSector(access.biz.sector)) {
        return res.status(400).json({ error: "Ce type d'unité n'est pas disponible pour le secteur de votre entreprise." });
      }

      const bizRef = db.collection("businesses").doc(businessId);
      const fleetRef = bizRef.collection("fleets").doc(fleetId);
      const vehRef = bizRef.collection("vehicles").doc();
      const now = new Date().toISOString();

      const newVehicle = {
        id: vehRef.id,
        businessId,
        fleetId,
        name: trimmedName,
        type,
        registration: trimmedRegistration,
        status: "ACTIF",
        assignedDriverId: null,
        assignedDriverName: null,
        createdAt: now,
        updatedAt: now
      };

      await db.runTransaction(async (transaction: any) => {
        // 1. Verify that fleet belongs to this business
        const fleetSnap = await transaction.get(fleetRef);
        if (!fleetSnap.exists) {
          throw new Error("FLEET_NOT_FOUND");
        }

        // 2. Read owner plan and limits inside transaction
        const ownerPlan = await getOwnerPlan(access.biz.ownerUserId, transaction, db);
        const limits = getPlanLimits(ownerPlan);
        const maxVehicles = limits.maxVehicles;

        // 3. Count vehicles inside transaction
        const vehiclesSnap = await transaction.get(bizRef.collection("vehicles"));
        if (vehiclesSnap.size >= maxVehicles) {
          throw new Error("LIMIT_REACHED");
        }

        transaction.set(vehRef, newVehicle);
        transaction.update(fleetRef, {
          vehiclesCount: (fleetSnap.data()?.vehiclesCount || 0) + 1
        });
      });

      res.json({ success: true, vehicle: newVehicle });
    } catch (err: any) {
      if (err.message === "FLEET_NOT_FOUND") {
        return res.status(404).json({ error: "Flotte introuvable dans cette équipe." });
      }
      if (err.message === "LIMIT_REACHED") {
        return res.status(403).json({ error: "Limite de véhicules atteinte pour ce forfait." });
      }
      console.error("[Pro API] Error adding vehicle:", err);
      res.status(500).json({ error: "Erreur lors de l'ajout du véhicule." });
    }
  });

  return { getBusinessAccess };
}
