import type { Express } from "express";
import type express from "express";
import crypto from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { VERIFICATION_FEE_XOF, VERIFICATION_RENEWAL_XOF } from "../../shared/pricing";
import { publicErrorMessage } from "../security/publicError";

export interface VerificationRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  getR2Client: () => any;
  isSupremeFounderUid: (uid?: string | null) => boolean;
  normalizeTransactionReference: (rawRef: any) => string;
  getBusinessAccess: (businessId: string, uid: string) => Promise<any>;
}

export function registerVerificationRoutes(app: Express, deps: VerificationRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const getR2Client = (...a: any[]): any => (deps.getR2Client as any)(...a);
  const isSupremeFounderUid = (...a: any[]): any => (deps.isSupremeFounderUid as any)(...a);
  const normalizeTransactionReference = (...a: any[]): any => (deps.normalizeTransactionReference as any)(...a);
  const getBusinessAccess = (...a: any[]): any => (deps.getBusinessAccess as any)(...a);

  // =========================================================================
  // VÉRIFICATION D'IDENTITÉ & D'ENTREPRISE PRO (verificationRequests)
  // =========================================================================

  // 1. Soumission / Création d'une demande de vérification
  app.post("/api/verification/request", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // 1. Vérification de l'interrupteur systemModules 'pro_verification' (503 si non ACTIVE, sauf si Fondateur)
      try {
        const modSnap = await deps.getAdminDb().collection("systemModules").doc("pro_verification").get();
        let isModuleActive = false;
        if (modSnap.exists) {
          const modData = modSnap.data();
          if (modData && modData.status === "ACTIVE") {
            isModuleActive = true;
          }
        }
        if (!isModuleActive) {
          const founderCheck = await verifyFounderAuth(req);
          if (!founderCheck.authorized) {
            return res.status(503).json({
              success: false,
              error: "Vérification bientôt disponible"
            });
          }
        }
      } catch (modErr) {
        console.error("[Verification API] Error checking systemModules/pro_verification:", modErr);
        return res.status(503).json({
          success: false,
          error: "Vérification bientôt disponible"
        });
      }

      const { businessId, level, payment, identity, company } = req.body || {};

      if (!businessId || !level || !payment || !identity) {
        return res.status(400).json({ success: false, error: "Paramètres obligatoires manquants (businessId, level, payment, identity)." });
      }

      if (level !== 'IDENTITY' && level !== 'COMPANY') {
        return res.status(400).json({ success: false, error: "Niveau de vérification invalide ('IDENTITY' ou 'COMPANY')." });
      }

      // (e) method dans wave, orange_money, mtn_momo, moov_money
      const ALLOWED_METHODS = new Set(['wave', 'orange_money', 'mtn_momo', 'moov_money']);
      const cleanMethod = String(payment.method || '').trim().toLowerCase();
      if (!ALLOWED_METHODS.has(cleanMethod)) {
        return res.status(400).json({ success: false, error: "Mode de règlement invalide ('wave', 'orange_money', 'mtn_momo', 'moov_money')." });
      }

      // (c) transactionRef normalisé via fonction unique
      const cleanRef = normalizeTransactionReference(payment.transactionRef);
      if (!cleanRef || !payment.proofKey || !payment.payerPhone) {
        return res.status(400).json({ success: false, error: "Détails du paiement incomplets." });
      }

      // (d) transferTimestamp obligatoire, non futur (5 minutes de tolérance) et < 72 h
      if (!payment.transferTimestamp) {
        return res.status(400).json({ success: false, error: "Horodatage du transfert (transferTimestamp) requis." });
      }
      const transferTime = new Date(payment.transferTimestamp).getTime();
      if (isNaN(transferTime)) {
        return res.status(400).json({ success: false, error: "Horodatage du transfert invalide." });
      }
      const nowMs = Date.now();
      const fiveMinMs = 5 * 60 * 1000;
      const seventyTwoHoursMs = 72 * 60 * 60 * 1000;

      if (transferTime > nowMs + fiveMinMs) {
        return res.status(400).json({ success: false, error: "La date du transfert ne peut pas être dans le futur." });
      }
      if (nowMs - transferTime > seventyTwoHoursMs) {
        return res.status(400).json({ success: false, error: "Le reçu de transfert date de plus de 72 heures." });
      }

      // (f) payerPhone, payerName et legalName limités en longueur (120 caractères)
      const cleanPayerPhone = String(payment.payerPhone || '').trim();
      const cleanPayerName = String(payment.payerName || authUser.email || '').trim();
      const cleanLegalName = String(identity.legalName || '').trim();

      if (cleanPayerPhone.length > 120) {
        return res.status(400).json({ success: false, error: "Numéro de téléphone de l'émetteur trop long (max 120 caractères)." });
      }
      if (cleanPayerName.length > 120) {
        return res.status(400).json({ success: false, error: "Nom de l'émetteur trop long (max 120 caractères)." });
      }
      if (!cleanLegalName || !identity.idFrontKey || !identity.idBackKey || !identity.selfieKey) {
        return res.status(400).json({ success: false, error: "Informations d'identité incomplètes (Nom légal, Recto, Verso, Selfie requis)." });
      }
      if (cleanLegalName.length > 120) {
        return res.status(400).json({ success: false, error: "Nom légal du responsable trop long (max 120 caractères)." });
      }

      // (g) rccmNumber 40 caractères maximum
      if (level === 'COMPANY') {
        if (!company || !company.rccmNumber || !company.rccmDocKey) {
          return res.status(400).json({ success: false, error: "Pour la vérification entreprise, le numéro et le document RCCM sont requis." });
        }
        if (String(company.rccmNumber).trim().length > 40) {
          return res.status(400).json({ success: false, error: "Le numéro RCCM ne doit pas dépasser 40 caractères." });
        }
      }

      // Clés de fichiers obligatoire préfixe
      const expectedPrefix = `verifications/${businessId}/${authUser.uid}/`;
      if (
        !String(payment.proofKey).startsWith(expectedPrefix) ||
        !String(identity.idFrontKey).startsWith(expectedPrefix) ||
        !String(identity.idBackKey).startsWith(expectedPrefix) ||
        !String(identity.selfieKey).startsWith(expectedPrefix) ||
        (level === 'COMPANY' && !String(company.rccmDocKey).startsWith(expectedPrefix))
      ) {
        return res.status(400).json({
          success: false,
          error: `Clés de fichiers invalides. Tous les fichiers de vérification doivent commencer par '${expectedPrefix}'.`
        });
      }

      // (a) Accès par getBusinessAccess, rôle OWNER seulement
      const access = await getBusinessAccess(businessId, authUser.uid);
      if (!access || access.role !== "OWNER") {
        return res.status(403).json({ success: false, error: "Accès refusé : réservé uniquement au propriétaire (OWNER) de l'équipe." });
      }

      // Calcul rccmHash si COMPANY
      let rccmHash: string | null = null;
      if (level === 'COMPANY' && company?.rccmNumber) {
        const cleanRccm = String(company.rccmNumber).trim().toUpperCase();
        rccmHash = crypto.createHash('sha256').update(cleanRccm).digest('hex');
      }

      // Règle isRenewal
      const bizData = access.biz || {};
      const currentStatus = bizData.verification?.status || (bizData.verificationStatus === 'verified' ? 'APPROVED' : bizData.verificationStatus);
      const untilDateStr = bizData.verification?.until || bizData.verificationExpiresAt;

      let isRenewal = false;
      const now = new Date();

      if (currentStatus === 'APPROVED' && untilDateStr) {
        const untilTime = new Date(untilDateStr).getTime();
        const diffMs = untilTime - now.getTime();
        const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
        const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;

        if (diffMs > sixtyDaysMs) {
          return res.status(409).json({
            success: false,
            error: "Votre vérification est encore valable."
          });
        }

        if (diffMs <= sixtyDaysMs && diffMs >= -ninetyDaysMs) {
          isRenewal = true;
        }
      }

      const feeXof = isRenewal ? VERIFICATION_RENEWAL_XOF : VERIFICATION_FEE_XOF;

      // Identifiant Firestore généré pour la nouvelle demande
      const newReqRef = deps.getAdminDb().collection("verificationRequests").doc();
      const requestId = newReqRef.id;
      const nowIso = now.toISOString();

      const verificationDoc = {
        id: requestId,
        businessId,
        ownerUid: authUser.uid,
        level,
        status: 'SUBMITTED',
        isRenewal,
        feeXof,
        payment: {
          method: cleanMethod,
          payerPhone: cleanPayerPhone,
          payerName: cleanPayerName,
          transactionRef: cleanRef,
          transferTimestamp: new Date(payment.transferTimestamp).toISOString(),
          proofKey: String(payment.proofKey).trim()
        },
        identity: {
          legalName: cleanLegalName,
          idFrontKey: String(identity.idFrontKey).trim(),
          idBackKey: String(identity.idBackKey).trim(),
          selfieKey: String(identity.selfieKey).trim()
        },
        company: level === 'COMPANY' ? {
          rccmNumber: String(company.rccmNumber).trim().toUpperCase(),
          rccmDocKey: String(company.rccmDocKey).trim(),
          nif: company.nif ? String(company.nif).trim() : '',
          vehicleDocKeys: Array.isArray(company.vehicleDocKeys) ? company.vehicleDocKeys : []
        } : null,
        rccmHash,
        checklist: {
          legalNameMatches: false,
          idDocumentValid: false,
          selfieMatchesId: false,
          rccmValidIfCompany: false,
          paymentVerified: false,
          businessInfoConsistent: false,
          noDuplicateRccm: false,
          termsAccepted: false
        },
        review: null,
        timestamps: {
          submittedAt: nowIso,
          updatedAt: nowIso,
          expiresAt: null
        }
      };

      // Transaction Firestore ATOMIQUE : vérifications et enregistrement
      const bizRef = deps.getAdminDb().collection("businesses").doc(businessId);
      await deps.getAdminDb().runTransaction(async (transaction) => {
        // 1. Contrôle business existant
        const txBizSnap = await transaction.get(bizRef);
        if (!txBizSnap.exists) {
          throw new Error("BUSINESS_NOT_FOUND");
        }

        // 2. Refuse (409) si une demande SUBMITTED ou NEEDS_INFO existe déjà pour cette équipe
        const pendingQuery = deps.getAdminDb().collection("verificationRequests")
          .where("businessId", "==", businessId)
          .where("status", "in", ["SUBMITTED", "NEEDS_INFO"]);
        const pendingSnap = await transaction.get(pendingQuery);
        if (!pendingSnap.empty) {
          throw new Error("ALREADY_PENDING");
        }

        // 3. Unicité référence de paiement dans verificationRequests, subscriptionRequests ET creditTopups pour le même opérateur
        const verifRefQuery = deps.getAdminDb().collection("verificationRequests")
          .where("payment.transactionRef", "==", cleanRef)
          .where("payment.method", "==", cleanMethod);
        const subRefQuery = deps.getAdminDb().collection("subscriptionRequests")
          .where("transactionRef", "==", cleanRef)
          .where("paymentMethod", "==", cleanMethod);
        const creditRefQuery = deps.getAdminDb().collection("creditTopups")
          .where("operatorReference", "==", cleanRef)
          .where("method", "in", [cleanMethod, cleanMethod.toUpperCase()]);

        const [verifRefSnap, subRefSnap, creditRefSnap] = await Promise.all([
          transaction.get(verifRefQuery),
          transaction.get(subRefQuery),
          transaction.get(creditRefQuery)
        ]);

        if (!verifRefSnap.empty || !subRefSnap.empty || !creditRefSnap.empty) {
          throw new Error("REFERENCE_ALREADY_USED");
        }

        // 4. Refuse (409) si rccmHash existe déjà sur une autre équipe vérifiée ou en cours
        if (level === 'COMPANY' && rccmHash) {
          const existingRccmQuery = deps.getAdminDb().collection("verificationRequests")
            .where("rccmHash", "==", rccmHash)
            .where("status", "in", ["SUBMITTED", "NEEDS_INFO", "APPROVED"]);
          const existingRccmSnap = await transaction.get(existingRccmQuery);

          for (const docSnap of existingRccmSnap.docs) {
            const docData = docSnap.data();
            if (docData.businessId !== businessId) {
              throw new Error("RCCM_ALREADY_USED");
            }
          }
        }

        // 5. Création de la demande et mise à jour du statut de l'équipe
        transaction.set(newReqRef, verificationDoc);
        transaction.update(bizRef, {
          verificationStatus: 'pending',
          updatedAt: nowIso
        });
      });

      return res.json({
        success: true,
        requestId,
        feeXof,
        message: "Demande de vérification soumise avec succès."
      });
    } catch (err: any) {
      if (err.message === "BUSINESS_NOT_FOUND") {
        return res.status(404).json({ success: false, error: "Équipe introuvable." });
      }
      if (err.message === "ALREADY_PENDING") {
        return res.status(409).json({ success: false, error: "Une demande de vérification est déjà en cours de traitement pour cette équipe." });
      }
      if (err.message === "REFERENCE_ALREADY_USED") {
        return res.status(409).json({ success: false, error: "Cette référence de transaction a déjà été utilisée." });
      }
      if (err.message === "RCCM_ALREADY_USED") {
        return res.status(409).json({
          success: false,
          error: "Ce numéro RCCM est déjà enregistré ou en cours de validation pour une autre entreprise."
        });
      }
      console.error("[Verification API Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne.") });
    }
  });

  // 2. Consultation de la demande active de l'utilisateur
  app.get("/api/verification/my-request", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!(req as any)._skipModuleCheck) {
        const vGate = await assertModuleOperationalForCitizen(req, "pro_verification", "Vérification Pro", { defaultStatus: "HIDDEN" });
        if (!vGate.allowed) return res.status(vGate.status || 403).json({ success: false, error: vGate.error });
      }

      const businessId = String(req.query.businessId || "").trim();
      if (!businessId) {
        return res.status(400).json({ success: false, error: "businessId requis." });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // Sécurité : seuls le propriétaire et les administrateurs de CETTE entreprise (ou le Fondateur) peuvent lire le dossier.
      if (!isSupremeFounderUid(authUser.uid)) {
        const access = await getBusinessAccess(businessId, authUser.uid);
        if (!access || (access.role !== "OWNER" && access.role !== "ADMIN")) {
          return res.status(403).json({ success: false, error: "Accès refusé à ce dossier." });
        }
      }

      const snap = await deps.getAdminDb().collection("verificationRequests")
        .where("businessId", "==", businessId)
        .get();

      if (snap.empty) {
        return res.json({ success: true, request: null });
      }

      const requests = snap.docs.map(doc => doc.data() as any);
      requests.sort((a, b) => new Date(b.timestamps.submittedAt).getTime() - new Date(a.timestamps.submittedAt).getTime());

      return res.json({ success: true, request: requests[0] });
    } catch (err: any) {
      console.error("[Verification My Request Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne.") });
    }
  });

  // 2b. Compléter une demande en attente d'informations (NEEDS_INFO)
  app.post("/api/verification/supplement", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!(req as any)._skipModuleCheck) {
        const vGate = await assertModuleOperationalForCitizen(req, "pro_verification", "Vérification Pro", { defaultStatus: "HIDDEN" });
        if (!vGate.allowed) return res.status(vGate.status || 403).json({ success: false, error: vGate.error });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { requestId, message, files, identity, company } = req.body || {};

      if (!requestId || typeof requestId !== "string") {
        return res.status(400).json({ success: false, error: "Identifiant de la demande (requestId) requis." });
      }

      const reqRef = deps.getAdminDb().collection("verificationRequests").doc(requestId);
      const reqSnap = await reqRef.get();

      if (!reqSnap.exists) {
        return res.status(404).json({ success: false, error: "Demande de vérification introuvable." });
      }

      const reqData = reqSnap.data() as any;
      const businessId = reqData.businessId;

      // Contrôle d'accès : OWNER seulement
      const access = await getBusinessAccess(businessId, authUser.uid);
      if (!access || access.role !== "OWNER") {
        return res.status(403).json({ success: false, error: "Accès refusé : réservé uniquement au propriétaire (OWNER) de l'équipe." });
      }

      // La demande doit être impérativement en statut NEEDS_INFO
      if (reqData.status !== "NEEDS_INFO") {
        return res.status(409).json({
          success: false,
          error: "Cette demande n'est pas en attente de complément d'informations (statut actuel non NEEDS_INFO)."
        });
      }

      // Message (500 caractères maximum)
      const cleanMessage = String(message || "").trim();
      if (cleanMessage.length > 500) {
        return res.status(400).json({
          success: false,
          error: "Le message d'explication ne doit pas dépasser 500 caractères."
        });
      }

      const expectedPrefix = `verifications/${businessId}/${authUser.uid}/`;

      // Nouvelles clés de fichiers (même préfixe verifications/<businessId>/<uid>/ exigé)
      const fileUpdates: Record<string, string> = {};

      const checkAndAddKey = (fieldPath: string, keyVal: any) => {
        if (keyVal && typeof keyVal === "string") {
          const cleanKey = keyVal.trim();
          if (!cleanKey.startsWith(expectedPrefix)) {
            throw new Error(`Clé de fichier invalide pour ${fieldPath}. Doit commencer par '${expectedPrefix}'.`);
          }
          fileUpdates[fieldPath] = cleanKey;
        }
      };

      try {
        if (identity) {
          if (identity.idFrontKey) checkAndAddKey("identity.idFrontKey", identity.idFrontKey);
          if (identity.idBackKey) checkAndAddKey("identity.idBackKey", identity.idBackKey);
          if (identity.selfieKey) checkAndAddKey("identity.selfieKey", identity.selfieKey);
        }
        if (company) {
          if (company.rccmDocKey) checkAndAddKey("company.rccmDocKey", company.rccmDocKey);
        }
        if (files) {
          if (files.idFrontKey) checkAndAddKey("identity.idFrontKey", files.idFrontKey);
          if (files.idBackKey) checkAndAddKey("identity.idBackKey", files.idBackKey);
          if (files.selfieKey) checkAndAddKey("identity.selfieKey", files.selfieKey);
          if (files.rccmDocKey) checkAndAddKey("company.rccmDocKey", files.rccmDocKey);
        }
      } catch (prefixErr: any) {
        return res.status(400).json({ success: false, error: prefixErr.message });
      }

      const nowIso = new Date().toISOString();
      const updatePayload: Record<string, any> = {
        status: "SUBMITTED",
        "review.userReply": cleanMessage,
        "review.userRepliedAt": nowIso,
        "timestamps.updatedAt": nowIso,
        ...fileUpdates
      };

      await reqRef.update(updatePayload);

      // Audit log
      try {
        await deps.getAdminDb().collection("adminAuditLogs").add({
          action: "VERIFICATION_SUPPLEMENT_SUBMITTED",
          actorUid: authUser.uid,
          actorEmail: authUser.email || "unknown",
          requestId,
          businessId,
          message: cleanMessage,
          updatedFiles: Object.keys(fileUpdates),
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Verification Supplement] Audit log error:", auditErr);
      }

      return res.json({
        success: true,
        message: "Complément de dossier enregistré avec succès. Votre demande est de nouveau en cours d'examen."
      });
    } catch (err: any) {
      console.error("[Verification Supplement Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne.") });
    }
  });

  // 3. Admin / Founder: Liste de toutes les demandes de vérification
  app.get("/api/admin/verification/requests", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const statusFilter = req.query.status ? String(req.query.status).trim() : null;
      let queryRef: any = deps.getAdminDb().collection("verificationRequests");

      if (statusFilter) {
        queryRef = queryRef.where("status", "==", statusFilter);
      }

      const snap = await queryRef.get();
      const requests: any[] = [];
      snap.forEach((docSnap: any) => {
        requests.push(docSnap.data());
      });

      requests.sort((a, b) => new Date(b.timestamps.submittedAt).getTime() - new Date(a.timestamps.submittedAt).getTime());

      return res.json({ success: true, requests });
    } catch (err: any) {
      console.error("[Admin Verification List Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne.") });
    }
  });

  // 4. Admin / Founder: Traitement (Review) d'une demande de vérification
  app.post("/api/admin/verification/review", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      const { requestId, status, decisionReason, noteToUser, checklist } = req.body || {};

      if (!requestId || !status) {
        return res.status(400).json({ success: false, error: "requestId et status requis." });
      }

      if (status !== 'APPROVED' && status !== 'REJECTED' && status !== 'NEEDS_INFO') {
        return res.status(400).json({ success: false, error: "Statut invalide (APPROVED, REJECTED, NEEDS_INFO)." });
      }

      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const reqRef = deps.getAdminDb().collection("verificationRequests").doc(requestId);
      const reqSnap = await reqRef.get();
      if (!reqSnap.exists) {
        return res.status(404).json({ success: false, error: "Demande introuvable." });
      }

      const reqData = reqSnap.data() as any;

      // 1. Refuse (409) si la demande n'est pas en SUBMITTED ou NEEDS_INFO
      if (reqData.status !== 'SUBMITTED' && reqData.status !== 'NEEDS_INFO') {
        return res.status(409).json({
          success: false,
          error: `La demande est déjà traitée avec le statut '${reqData.status}'. Seules les demandes 'SUBMITTED' ou 'NEEDS_INFO' peuvent être traitées.`
        });
      }

      const now = new Date();
      const nowIso = now.toISOString();

      // Récupération de l'équipe associée
      const bizRef = deps.getAdminDb().collection("businesses").doc(reqData.businessId);
      const bizSnap = await bizRef.get();
      const bizData = bizSnap.exists ? (bizSnap.data() || {}) : {};

      // 2. Contrôles stricts selon la décision
      const mergedChecklist = {
        legalNameMatches: false,
        idDocumentValid: false,
        selfieMatchesId: false,
        rccmValidIfCompany: false,
        paymentVerified: false,
        businessInfoConsistent: false,
        noDuplicateRccm: false,
        termsAccepted: false,
        ...(reqData.checklist || {}),
        ...(checklist || {})
      };

      if (status === 'APPROVED') {
        const all8True = 
          Boolean(mergedChecklist.legalNameMatches) &&
          Boolean(mergedChecklist.idDocumentValid) &&
          Boolean(mergedChecklist.selfieMatchesId) &&
          Boolean(mergedChecklist.rccmValidIfCompany) &&
          Boolean(mergedChecklist.paymentVerified) &&
          Boolean(mergedChecklist.businessInfoConsistent) &&
          Boolean(mergedChecklist.noDuplicateRccm) &&
          Boolean(mergedChecklist.termsAccepted);

        if (!all8True) {
          return res.status(400).json({
            success: false,
            error: "Toutes les 8 cases de la checklist doivent être validées à true pour approuver la demande."
          });
        }
      }

      if (status === 'REJECTED') {
        if (!decisionReason || String(decisionReason).trim().length < 3) {
          return res.status(400).json({
            success: false,
            error: "Un motif de décision (decisionReason) de 3 caractères minimum est obligatoire pour rejeter la demande."
          });
        }
      }

      if (status === 'NEEDS_INFO') {
        if (!noteToUser || String(noteToUser).trim().length < 3) {
          return res.status(400).json({
            success: false,
            error: "Une note à l'attention de l'utilisateur (noteToUser) de 3 caractères minimum est obligatoire pour ce statut."
          });
        }
      }

      // Calcul date d'expiration pour APPROVED : until = max(maintenant, until actuel) + 365 jours
      let expiresAtIso: string | null = null;
      if (status === 'APPROVED') {
        let baseMs = now.getTime();
        const currentUntil = bizData.verification?.until || bizData.verificationExpiresAt;
        if (currentUntil) {
          const currentUntilMs = new Date(currentUntil).getTime();
          if (!isNaN(currentUntilMs) && currentUntilMs > baseMs) {
            baseMs = currentUntilMs;
          }
        }
        const expDate = new Date(baseMs + 365 * 24 * 60 * 60 * 1000);
        expiresAtIso = expDate.toISOString();
      }

      // purgeAt : seulement pour APPROVED et REJECTED (décision + 30 jours). Pour NEEDS_INFO, supprime-le s'il existe.
      let purgeAtUpdate: string | FieldValue = FieldValue.delete();
      let purgeAtIsoForResp: string | null = null;
      if (status === 'APPROVED' || status === 'REJECTED') {
        const purgeDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        purgeAtIsoForResp = purgeDate.toISOString();
        purgeAtUpdate = purgeAtIsoForResp;
      }

      await reqRef.update({
        status,
        checklist: mergedChecklist,
        review: {
          reviewedBy: auth.email || "Fondateur",
          reviewedAt: nowIso,
          decisionReason: decisionReason ? String(decisionReason).trim() : "",
          noteToUser: noteToUser ? String(noteToUser).trim() : ""
        },
        purgeAt: purgeAtUpdate,
        "timestamps.updatedAt": nowIso,
        "timestamps.expiresAt": expiresAtIso
      });

      // Écriture dans adminAuditLogs (qui, demande, décision)
      try {
        await deps.getAdminDb().collection("adminAuditLogs").add({
          action: "VERIFICATION_REVIEW",
          actorUid: auth.uid || "unknown",
          actorEmail: auth.email || "unknown",
          requestId,
          businessId: reqData.businessId,
          decision: status,
          decisionReason: decisionReason || "",
          noteToUser: noteToUser || "",
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Admin Verification Review] Audit log warning:", auditErr);
      }

      // Vérification si l'équipe possède actuellement une vérification approuvée encore valable
      let hasActiveApprovedVerification = false;
      const activeUntil = bizData.verificationExpiresAt || bizData.verification?.until;
      if (bizData.verification?.status === 'APPROVED' && activeUntil) {
        if (new Date(activeUntil).getTime() > now.getTime()) {
          hasActiveApprovedVerification = true;
        }
      }

      let newBizStatus = bizData.verificationStatus || 'none';
      let newVerifiedLevel = bizData.verifiedLevel || null;
      let newVerificationExpiresAt = bizData.verificationExpiresAt || null;
      let newVerificationObj = bizData.verification || null;
      let newNameReserved = bizData.nameReserved ?? false;

      if (status === 'APPROVED') {
        newBizStatus = 'verified';
        newVerifiedLevel = reqData.level;
        newVerificationExpiresAt = expiresAtIso;
        newVerificationObj = {
          status: 'APPROVED',
          level: reqData.level,
          until: expiresAtIso
        };
        newNameReserved = true;
      } else if (status === 'REJECTED') {
        if (!hasActiveApprovedVerification) {
          newBizStatus = 'rejected';
          newVerifiedLevel = null;
          newVerificationExpiresAt = null;
          newVerificationObj = null;
        }
      } else if (status === 'NEEDS_INFO') {
        newBizStatus = 'pending';
      }

      await bizRef.update({
        verificationStatus: newBizStatus,
        verifiedLevel: newVerifiedLevel,
        verificationExpiresAt: newVerificationExpiresAt,
        verification: newVerificationObj,
        nameReserved: newNameReserved,
        updatedAt: nowIso
      });

      return res.json({
        success: true,
        requestId,
        status,
        expiresAt: expiresAtIso,
        purgeAt: purgeAtIsoForResp,
        message: `Demande de vérification mise à jour en statut : ${status}`
      });
    } catch (err: any) {
      console.error("[Admin Verification Review Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne.") });
    }
  });

  // (La purge des fichiers de vérification expirés est automatique : tous les jours à 03h00.)

  // 6. Admin / Founder: Lien signé pour visualiser les pièces d'identité / RCCM dans le bucket privé
  app.get("/api/admin/verification/signed-url", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      const key = String(req.query.key || "").trim();
      if (!key) {
        return res.status(400).json({ success: false, error: "Clé 'key' requise." });
      }
      // Sécurité : uniquement les pièces de vérification, jamais un autre fichier du bucket privé.
      if (!(key.startsWith("verifications/") || key.startsWith("partners/applications/")) || key.includes("..")) {
        return res.status(400).json({ success: false, error: "Clé invalide." });
      }

      const s3 = getR2Client();
      if (!s3) {
        return res.status(503).json({ success: false, error: "Client de stockage non disponible." });
      }

      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME;
      if (!privateBucket || !privateBucket.trim()) {
        return res.status(503).json({ success: false, error: "Stockage privé non configuré" });
      }

      const command = new GetObjectCommand({ Bucket: privateBucket, Key: key });
      const expiresIn = 300; // 300 secondes exactement
      const signedUrl = await getSignedUrl(s3, command, { expiresIn });

      // Journalisation dans adminAuditLogs (qui, quel document/dossier)
      if (deps.getAdminDb()) {
        try {
          await deps.getAdminDb().collection("adminAuditLogs").add({
            action: "VERIFICATION_DOC_VIEWED",
            actorUid: auth.uid || "unknown",
            actorEmail: auth.email || "unknown",
            objectKey: key,
            folder: "verifications",
            timestamp: new Date().toISOString()
          });
        } catch (auditErr) {
          console.warn("[Admin Verification Signed URL] Audit log error:", auditErr);
        }
      }

      return res.json({ success: true, signedUrl, expiresIn });
    } catch (err: any) {
      console.error("[Admin Verification Signed URL Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur de génération d'URL signée.") });
    }
  });

  function ensurePremiumMarker(rawUrlOrSvg: string, avatarId: string): string {
    if (!rawUrlOrSvg) return rawUrlOrSvg;
    let svgContent = rawUrlOrSvg;
    if (rawUrlOrSvg.startsWith('data:image/svg+xml;utf8,')) {
      try {
        svgContent = decodeURIComponent(rawUrlOrSvg.replace('data:image/svg+xml;utf8,', ''));
      } catch (e) {
        svgContent = rawUrlOrSvg.replace('data:image/svg+xml;utf8,', '');
      }
    }
    if (!svgContent.includes('<svg')) return rawUrlOrSvg;
    if (svgContent.includes('afrisos-premium:')) return svgContent;
    const marker = `<desc>afrisos-premium:${avatarId}</desc>`;
    return svgContent.replace(/<svg[^>]*>/, `$&${marker}`);
  }

  function createWatermarkedPreviewUrl(rawUrlOrSvg: string): string {
    if (!rawUrlOrSvg) return rawUrlOrSvg;
    let svgContent = rawUrlOrSvg;
    if (rawUrlOrSvg.startsWith('data:image/svg+xml;utf8,')) {
      try {
        svgContent = decodeURIComponent(rawUrlOrSvg.replace('data:image/svg+xml;utf8,', ''));
      } catch (e) {
        svgContent = rawUrlOrSvg.replace('data:image/svg+xml;utf8,', '');
      }
    }
    if (!svgContent.includes('<svg')) return rawUrlOrSvg;

    const watermarkPattern = `<defs><pattern id="afrisosWatermark" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><text x="0" y="45" fill="#D4AF37" fill-opacity="0.28" font-size="8.5" font-family="sans-serif" font-weight="bold">AFRISOS APERCU</text></pattern></defs><rect width="100%" height="100%" fill="url(#afrisosWatermark)" pointer-events="none"/>`;
    const watermarkedSvg = svgContent.replace('</svg>', `${watermarkPattern}</svg>`);
    return `data:image/svg+xml;utf8,${encodeURIComponent(watermarkedSvg)}`;
  }

}
