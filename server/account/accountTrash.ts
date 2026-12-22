import type { Express } from "express";
import crypto from "crypto";
import { publicErrorMessage } from "../security/publicError";

/**
 * Compte : demande de suppression (corbeille 30 jours) et panneau Fondateur de la corbeille,
 * plus la migration des contacts partenaires.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface AccountTrashDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  verifySupremeFounder: (req: any) => Promise<any>;
  isFounderEmailHash: (email: string) => boolean;
  permanentlyDeleteUserAccount: (uid: string) => Promise<{ success: boolean; error?: string }>;
  purgeExpiredAccounts: () => Promise<any>;
}

export function registerAccountTrashRoutes(app: Express, deps: AccountTrashDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const isFounderEmailHash = (email: string): boolean => deps.isFounderEmailHash(email);
  const permanentlyDeleteUserAccount = (uid: string) => deps.permanentlyDeleteUserAccount(uid);
  const purgeExpiredAccounts = () => deps.purgeExpiredAccounts();

  app.post("/api/account/delete-request", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!deps.getAdminDb() || !deps.getAdminAuth()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // Interdiction pour le Fondateur
      const userDoc = await deps.getAdminDb().collection("users").doc(authUser.uid).get();
      const userData = userDoc.data() || {};
      if (
        authUser.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' ||
        authUser.supremeFounder ||
        userData.isFounder === true ||
        userData.role === 'SUPER_FOUNDER' ||
        userData.role === 'FOUNDER' ||
        (authUser.email && isFounderEmailHash(authUser.email))
      ) {
        return res.status(403).json({ success: false, error: "Le compte Fondateur ne peut pas être mis en corbeille ni supprimé." });
      }

      const nowIso = new Date().toISOString();
      const scheduledFor = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      // 1. Mettre à jour le statut du compte dans Firestore (bloque immédiatement l'accès)
      await deps.getAdminDb().collection("users").doc(authUser.uid).set({
        accountStatus: 'PENDING_DELETION',
        isDeleted: true,
        deletionRequestedAt: nowIso,
        deletionScheduledFor: scheduledFor,
        updatedAt: nowIso
      }, { merge: true });

      // 2. Créer l'entrée dans la corbeille (accountTrash)
      const email = authUser.email || userData.email || req.body?.email || '';
      const pseudo = userData.displayName || userData.name || userData.pseudo || req.body?.pseudo || (email ? email.split('@')[0] : 'Citoyen');
      await deps.getAdminDb().collection("accountTrash").doc(authUser.uid).set({
        uid: authUser.uid,
        email,
        pseudo,
        requestedAt: nowIso,
        scheduledFor
      });

      // 3. Journaliser dans deploymentAuditLogs pour visibilité dans le Centre de Déploiement
      try {
        await deps.getAdminDb().collection("deploymentAuditLogs").add({
          targetType: 'MODULE',
          targetId: 'account_trash',
          targetName: `Corbeille Compte (${pseudo})`,
          action: `Compte citoyen (${email || authUser.uid}) désactivé et placé en corbeille (30j)`,
          founderEmail: email || authUser.uid,
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Account Delete Request] Audit log warning:", auditErr);
      }

      // 4. Désactiver l'utilisateur dans Auth et révoquer les sessions
      try {
        await deps.getAdminAuth().updateUser(authUser.uid, { disabled: true });
        await deps.getAdminAuth().revokeRefreshTokens(authUser.uid);
      } catch (authDisableErr: any) {
        console.warn(`[Account Delete Request] Remarque désactivation Auth pour ${authUser.uid}:`, authDisableErr?.message || authDisableErr);
      }

      // 5. Le code de parrainage disparaît immédiatement (il sera recréé si le compte est restauré)
      try {
        const ownerRef = deps.getAdminDb().collection("referralOwners").doc(authUser.uid);
        const ownerSnap = await ownerRef.get();
        const refCode = ownerSnap.exists ? String(ownerSnap.data()?.code || "") : "";
        if (refCode) {
          const codeRef = deps.getAdminDb().collection("referralCodes").doc(refCode);
          const codeSnap = await codeRef.get();
          await deps.getAdminDb().collection("accountTrash").doc(authUser.uid).set(
            { referralCode: refCode, referralCount: Number(codeSnap.data()?.count || 0) },
            { merge: true }
          );
          await codeRef.delete();
          await ownerRef.delete();
        }
      } catch (refErr) {
        console.warn("[Account Delete Request] Retrait du code de parrainage:", refErr);
      }

      console.log(`[Account Delete Request] Compte ${authUser.uid} mis en corbeille jusqu'au ${scheduledFor}`);
      return res.json({
        success: true,
        message: "Votre demande de suppression a été enregistrée. Votre compte est désactivé et placé dans la corbeille. Vous disposez de 30 jours pour contacter le support et annuler."
      });
    } catch (err: any) {
      console.error("[Account Delete Request Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la demande de suppression.") });
    }
  });

  // E. Panneau Fondateur: Liste des comptes en corbeille
  app.get("/api/founder/trash", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const snap = await deps.getAdminDb().collection("accountTrash").get();
      const now = Date.now();
      const items = snap.docs.map(d => {
        const data = d.data();
        const schedTime = new Date(data.scheduledFor).getTime();
        const daysRemaining = Math.ceil((schedTime - now) / (1000 * 3600 * 24));
        return {
          uid: d.id,
          email: data.email || '',
          pseudo: data.pseudo || 'Citoyen',
          requestedAt: data.requestedAt,
          scheduledFor: data.scheduledFor,
          daysRemaining
        };
      });

      return res.json({ success: true, items });
    } catch (err: any) {
      console.error("[Founder Trash List Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement de la corbeille." });
    }
  });

  // E. Panneau Fondateur: Restaurer un compte
  app.post("/api/founder/trash/restore", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      if (!deps.getAdminDb() || !deps.getAdminAuth()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { uid } = req.body || {};
      if (!uid || typeof uid !== 'string') {
        return res.status(400).json({ success: false, error: "Identifiant uid obligatoire." });
      }

      // 1. Réactiver le compte dans Auth (si cela échoue, on le dit : sinon le citoyen ne pourrait pas se reconnecter)
      try {
        await deps.getAdminAuth().updateUser(uid, { disabled: false });
        const verif = await deps.getAdminAuth().getUser(uid);
        if (verif.disabled) throw new Error("Le compte est toujours désactivé.");
      } catch (authEnableErr: any) {
        console.error(`[Founder Trash Restore] Échec réactivation Auth pour ${uid}:`, authEnableErr?.message || authEnableErr);
        return res.status(500).json({
          success: false,
          error: authEnableErr?.code === 'auth/user-not-found'
            ? "Ce compte n'existe plus dans le système de connexion : la restauration est impossible."
            : "Impossible de réactiver la connexion de ce compte. Réessaie dans un instant."
        });
      }

      // 2. Réinitialiser la fiche utilisateur
      await deps.getAdminDb().collection("users").doc(uid).set({
        accountStatus: 'ACTIVE',
        isDeleted: false,
        deletionRequestedAt: null,
        deletionScheduledFor: null,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // 2 bis. Rendre son code de parrainage (s'il n'a pas été repris entre-temps)
      try {
        const trashSnap = await deps.getAdminDb().collection("accountTrash").doc(uid).get();
        const savedCode = String(trashSnap.data()?.referralCode || "");
        if (savedCode) {
          const codeRef = deps.getAdminDb().collection("referralCodes").doc(savedCode);
          if (!(await codeRef.get()).exists) {
            const nowIso = new Date().toISOString();
            await codeRef.set({ ownerUid: uid, count: Number(trashSnap.data()?.referralCount || 0), createdAt: nowIso });
            await deps.getAdminDb().collection("referralOwners").doc(uid).set({ code: savedCode, createdAt: nowIso });
          }
        }
      } catch (refErr) {
        console.warn("[Founder Trash Restore] Code de parrainage:", refErr);
      }

      // 3. Supprimer de la corbeille
      await deps.getAdminDb().collection("accountTrash").doc(uid).delete();

      console.log(`[Founder Trash Restore] Compte ${uid} restauré par le Fondateur.`);
      return res.json({ success: true, message: "Compte réactivé et restauré avec succès." });
    } catch (err: any) {
      console.error("[Founder Trash Restore Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la restauration du compte.") });
    }
  });

  // E. Panneau Fondateur: Suppression définitive d'un compte
  app.post("/api/founder/trash/permanently-delete", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      const { uid } = req.body || {};
      if (!uid || typeof uid !== 'string') {
        return res.status(400).json({ success: false, error: "Identifiant uid obligatoire." });
      }

      const result = await permanentlyDeleteUserAccount(uid);
      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      return res.json({ success: true, message: "Compte supprimé définitivement." });
    } catch (err: any) {
      console.error("[Founder Permanent Delete Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la suppression définitive.") });
    }
  });

  // E. Panneau Fondateur: Vider la corbeille
  app.post("/api/founder/trash/empty", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      const { confirmationWord } = req.body || {};
      if (typeof confirmationWord !== 'string' || confirmationWord.trim().toUpperCase() !== 'VIDER') {
        return res.status(400).json({ success: false, error: "Saisie du mot VIDER obligatoire." });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const snap = await deps.getAdminDb().collection("accountTrash").get();
      let deletedCount = 0;
      for (const docSnap of snap.docs) {
        const targetUid = docSnap.id;
        const resDel = await permanentlyDeleteUserAccount(targetUid);
        if (resDel.success) deletedCount++;
      }

      return res.json({ success: true, message: `${deletedCount} compte(s) supprimé(s) définitivement.` });
    } catch (err: any) {
      console.error("[Founder Empty Trash Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la vidange de la corbeille." });
    }
  });

  // E. Panneau Fondateur: Purger les comptes échus
  app.post("/api/founder/trash/purge-expired", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      await purgeExpiredAccounts();
      return res.json({ success: true, message: "Purge des comptes échus exécutée avec succès." });
    } catch (err: any) {
      console.error("[Founder Purge Expired Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la purge des comptes échus." });
    }
  });

  // Migration souveraine exécutable par le Fondateur : isolation de contactPhone dans /partners/{id}/private/contact
  app.post("/api/founder/migrate-partners-contact", async (req, res) => {
    try {
      // 1. Double canal d'autorisation : Bearer token Fondateur OU Secret interne sécurisé
      let isAuthorized = false;
      const b64Header = req.headers["x-founder-secret-b64"] as string | undefined;
      const rawHeader = req.headers["x-founder-secret"] as string | undefined;
      const bodySecret = req.body?.founderSecret as string | undefined;
      const providedSecret = bodySecret || (b64Header ? Buffer.from(b64Header, "base64").toString("utf8") : rawHeader);
      const expectedSecret = process.env.ENGINE_ENCRYPTION_SECRET; // le secret SMS (partagé avec un prestataire) n'est plus accepté ici

      if (providedSecret && expectedSecret) {
        try {
          const secretBuffer = Buffer.from(providedSecret, "utf8");
          const expectedBuffer = Buffer.from(expectedSecret, "utf8");
          if (secretBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(secretBuffer, expectedBuffer)) {
            isAuthorized = true;
          }
        } catch {
          // Échec timing-safe
        }
      }

      if (!isAuthorized) {
        const authUser = await authenticateFirebaseRequest(req);
        if (authUser && authUser.uid) {
          const founderCheck = await verifyFounderAuth(req);
          if (founderCheck.authorized) {
            isAuthorized = true;
          }
        }
      }

      if (!isAuthorized) {
        return res.status(403).json({ success: false, error: "Accès strictement réservé au Fondateur." });
      }

      if (!deps.getAdminDb()) {
        return res.status(500).json({ success: false, error: "Base de données non initialisée." });
      }

      const partnersSnap = await deps.getAdminDb().collection("partners").get();
      let migratedCount = 0;
      let alreadyCleanCount = 0;
      const details: Array<{ id: string; status: string }> = [];

      for (const docSnap of partnersSnap.docs) {
        const data = docSnap.data();
        const partnerId = docSnap.id;
        const phone = data?.contactPhone;

        if (phone && typeof phone === 'string' && phone.trim()) {
          const privateContactRef = deps.getAdminDb().collection("partners").doc(partnerId).collection("private").doc("contact");
          await privateContactRef.set({
            partnerId,
            contactPhone: phone.trim(),
            migratedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }, { merge: true });

          const FieldValue = (await import("firebase-admin/firestore")).FieldValue;
          await deps.getAdminDb().collection("partners").doc(partnerId).update({
            contactPhone: FieldValue.delete(),
            updatedAt: new Date().toISOString()
          });

          migratedCount++;
          details.push({ id: partnerId, status: "MIGRATED_TO_PRIVATE" });
        } else {
          alreadyCleanCount++;
          details.push({ id: partnerId, status: "ALREADY_CLEAN" });
        }
      }

      return res.json({
        success: true,
        message: `Migration terminée : ${migratedCount} partenaire(s) migré(s), ${alreadyCleanCount} déjà isolés.`,
        migratedCount,
        alreadyCleanCount,
        totalChecked: partnersSnap.size,
        details
      });
    } catch (err: any) {
      console.error("[Founder Migrate Partners Contact Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la migration des partenaires.") });
    }
  });
}
