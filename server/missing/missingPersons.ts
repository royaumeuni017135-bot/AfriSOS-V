import type express from "express";
import type { Express } from "express";
import { GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Module Personnes disparues (verrouillé par défaut) : fiches, indices, signalements, modération, rappels.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export const MISSING_PERSON_CATEGORIES = new Set([
  "ENFANT_MINEUR",
  "PERSONNE_AGEE_VULNERABLE",
  "VICTIME_NON_IDENTIFIEE",
]);

export const MISSING_PERSON_GENDERS = new Set(["M", "F", "OTHER", "UNKNOWN"]);
export const MISSING_PERSON_RELATIONSHIPS = new Set(["FAMILLE", "TEMOIN"]);
export const MISSING_PERSON_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "FOUND",
  "ARCHIVED",
]);

export const MISSING_PERSON_PHOTO_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours après RETROUVÉ(E) ou archivage
export const MISSING_PERSON_INACTIVITY_ARCHIVE_MS = 90 * 24 * 60 * 60 * 1000; // 90 jours sans mise à jour

export interface MissingPersonsDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (...a: any[]) => any;
  assertModuleOperationalForCitizen: (...a: any[]) => any;
  consumeFirestoreRateLimit: (...a: any[]) => any;
  getFounderUids: (...a: any[]) => any;
  getR2Client: (...a: any[]) => any;
  isSupremeFounderUid: (...a: any[]) => any;
  proTeamSendPush: (...a: any[]) => any;
  rejectIfEmailUnverified: (...a: any[]) => any;
  verifyFounderAuth: (...a: any[]) => any;
  isBackgroundJobsDisabled: boolean;
}

export function createMissingPersons(app: Express, deps: MissingPersonsDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const consumeFirestoreRateLimit = (...a: any[]): any => (deps.consumeFirestoreRateLimit as any)(...a);
  const getFounderUids = (...a: any[]): any => (deps.getFounderUids as any)(...a);
  const getR2Client = (...a: any[]): any => (deps.getR2Client as any)(...a);
  const isSupremeFounderUid = (...a: any[]): any => (deps.isSupremeFounderUid as any)(...a);
  const proTeamSendPush = (...a: any[]): any => (deps.proTeamSendPush as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const isBackgroundJobsDisabled = deps.isBackgroundJobsDisabled;

  // ============================================================================
  // MODULE : PERSONNES DISPARUES (missing_persons) — VERROUILLÉ PAR DÉFAUT (HIDDEN)
  // ============================================================================

  // Hook injectable pour les tests unitaires de suppression et signature R2 privée
  let customMissingPersonR2Hooks: {
    deleteObject?: (bucket: string, key: string) => Promise<void>;
    getSignedReadUrl?: (bucket: string, key: string, expiresInSec: number) => Promise<string>;
  } | null = null;

  function setMissingPersonR2TestHooks(hooks: typeof customMissingPersonR2Hooks) {
    customMissingPersonR2Hooks = hooks;
  }

  async function deleteMissingPersonPhotosFromR2(photoKeys: string[]): Promise<string[]> {
    const deleted: string[] = [];
    if (!Array.isArray(photoKeys) || photoKeys.length === 0) return deleted;
    const privateBucket =
      process.env.R2_PRIVATE_BUCKET_NAME ||
      process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME ||
      "afrisos-private";

    for (const rawKey of photoKeys) {
      const key = typeof rawKey === "string" ? rawKey.trim() : "";
      if (!key || !key.startsWith("missing-persons/")) continue;
      try {
        if (customMissingPersonR2Hooks?.deleteObject) {
          await customMissingPersonR2Hooks.deleteObject(privateBucket, key);
          deleted.push(key);
          continue;
        }
        const s3 = getR2Client();
        if (s3) {
          await s3.send(
            new DeleteObjectCommand({
              Bucket: privateBucket,
              Key: key,
            })
          );
          deleted.push(key);
        }
      } catch (err: any) {
        console.warn("[MISSING_PERSONS] Échec suppression photo R2:", key, err?.message);
      }
    }
    return deleted;
  }

  /** Supprime les sous-collections d'une fiche (Firestore ne le fait pas tout seul quand on supprime le document). */
  async function deleteMissingPersonSubcollections(docRef: any): Promise<void> {
    for (const name of ["tips", "reports"]) {
      try {
        const snap = await docRef.collection(name).get();
        for (const d of snap.docs) {
          await docRef.collection(name).doc(d.id).delete();
        }
      } catch (err: any) {
        console.warn(`[MISSING_PERSONS] Échec suppression sous-collection ${name}:`, err?.message);
      }
    }
  }

  function sanitizeMissingPersonPublicDoc(id: string, data: Record<string, any>) {
    // Ne renvoie STRICTEMENT que les champs publics autorisés (jamais reporterUid, relationship, policeReportNumber, moderationNotes, rejectionReason)
    return {
      id,
      firstNameOrUnknown: String(data.firstNameOrUnknown || "Inconnu(e)"),
      approxAge: String(data.approxAge || ""),
      gender: String(data.gender || "UNKNOWN"),
      category: String(data.category || "ENFANT_MINEUR"),
      description: String(data.description || ""),
      city: String(data.city || ""),
      district: String(data.district || ""),
      lastSeenDate: String(data.lastSeenDate || ""),
      status: String(data.status || "PENDING"),
      photoKeys: Array.isArray(data.photoKeys)
        ? data.photoKeys.filter((k: any) => typeof k === "string" && k.startsWith("missing-persons/"))
        : [],
      createdAt: data.createdAt || null,
      updatedAt: data.updatedAt || null,
      resolvedAt: data.resolvedAt || null,
      // Indique seulement qu'une plainte existe (jamais le numéro)
      policeReportFiled: data.policeReportFiled === true,
    };
  }

  async function handleListMissingPersons(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Tu dois être connecté pour consulter les avis de personnes disparues.",
      });
    }

    const modCheck = await assertModuleOperationalForCitizen(
      req,
      "missing_persons",
      "Personnes disparues",
      { defaultStatus: "HIDDEN" }
    );
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({
        success: false,
        error: "MODULE_INACTIVE",
        message: modCheck.error || "Module indisponible.",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    try {
      const cityFilter = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
      const includeMine = req.query.mine === "true" || req.query.mine === "1";

      const snap = await db.collection("missingPersons").get();
      const items: any[] = [];
      const myItems: any[] = [];

      for (const docSnap of snap.docs) {
        const raw = docSnap.data() || {};
        const publicDoc = sanitizeMissingPersonPublicDoc(docSnap.id, raw);

        if (publicDoc.status === "APPROVED") {
          if (!cityFilter || publicDoc.city.toLowerCase().includes(cityFilter)) {
            items.push(publicDoc);
          }
        }

        if (includeMine) {
          const privSnap = await db
            .collection("missingPersons")
            .doc(docSnap.id)
            .collection("private")
            .doc("data")
            .get();
          const privData = privSnap.exists ? privSnap.data() || {} : {};
          if (privData.reporterUid === authUser.uid) {
            // Récupérer les informations (tips) transmises au déclarant sans jamais exposer les coordonnées de l'auteur
            let tips: any[] = [];
            try {
              const tipsSnap = await db
                .collection("missingPersons")
                .doc(docSnap.id)
                .collection("tips")
                .get();
              tips = tipsSnap.docs.map((t: any) => {
                const td = t.data() || {};
                return {
                  id: t.id,
                  message: String(td.message || ""),
                  seenDistrict: String(td.seenDistrict || ""),
                  seenAt: String(td.seenAt || ""),
                  createdAt: td.createdAt || null,
                };
              });
            } catch {
              tips = [];
            }

            // Le déclarant ne voit que ses propres champs autorisés (jamais moderationNotes ni policeReportNumber dans le flux public/citoyen)
            myItems.push({
              ...publicDoc,
              myDeclaration: {
                relationship: String(privData.relationship || "FAMILLE"),
                rejectionReason: String(privData.rejectionReason || ""),
              },
              statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory.slice(-20) : [],
              tips,
            });
          }
        }
      }

      items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      myItems.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const followSnap = await db.collection("missingPersonFollows").doc(authUser.uid).get();
      const followedIds = followSnap.exists && Array.isArray((followSnap.data() || {}).followedIds)
        ? (followSnap.data() || {}).followedIds.filter((id: any) => typeof id === "string")
        : [];

      return res.json({
        success: true,
        items,
        followedIds,
        ...(includeMine ? { myItems } : {}),
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] list error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible de charger les fiches de personnes disparues.",
      });
    }
  }

  async function handleGetMissingPersonPhotoUrl(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Connexion obligatoire pour voir cette photo.",
      });
    }

    const modCheck = await assertModuleOperationalForCitizen(
      req,
      "missing_persons",
      "Personnes disparues",
      { defaultStatus: "HIDDEN" }
    );
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({
        success: false,
        error: "MODULE_INACTIVE",
        message: modCheck.error || "Module indisponible.",
      });
    }

    const missingId = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const rawKey = typeof req.query.key === "string" ? req.query.key.trim() : "";

    if (!missingId || !rawKey || !rawKey.startsWith("missing-persons/") || rawKey.includes("..")) {
      return res.status(400).json({
        success: false,
        error: "INVALID_PARAMETERS",
        message: "Identifiant de fiche ou clé de photo invalide.",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    try {
      const docSnap = await db.collection("missingPersons").doc(missingId).get();
      if (!docSnap.exists) {
        return res.status(404).json({
          success: false,
          error: "NOT_FOUND",
          message: "Fiche introuvable.",
        });
      }

      const docData = docSnap.data() || {};
      const photoKeys: string[] = Array.isArray(docData.photoKeys) ? docData.photoKeys : [];
      if (!photoKeys.includes(rawKey)) {
        return res.status(403).json({
          success: false,
          error: "PHOTO_KEY_MISMATCH",
          message: "Cette photo n'appartient pas à cette fiche.",
        });
      }

      const isFounderCaller = isSupremeFounderUid(authUser.uid);
      const isApproved = docData.status === "APPROVED";

      if (!isApproved && !isFounderCaller) {
        const privSnap = await db
          .collection("missingPersons")
          .doc(missingId)
          .collection("private")
          .doc("data")
          .get();
        const privData = privSnap.exists ? privSnap.data() || {} : {};
        const isReporter = privData.reporterUid === authUser.uid;
        if (!isReporter) {
          return res.status(403).json({
            success: false,
            error: "PHOTO_NOT_AUTHORIZED",
            message: "Cette photo n'est pas accessible tant que la fiche n'est pas approuvée.",
          });
        }
      }

      const privateBucket =
        process.env.R2_PRIVATE_BUCKET_NAME ||
        process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME ||
        "afrisos-private";
      const expiresInSec = 300; // Lien signé de courte durée (5 minutes)

      // Mode « inline » : le serveur renvoie lui-même l'image (même contrôle d'accès). Sert à dessiner l'affiche
      // sans blocage CORS du stockage. Taille limitée.
      if (String(req.query.inline || "") === "1" && !customMissingPersonR2Hooks?.getSignedReadUrl) {
        const s3Inline = getR2Client();
        if (!s3Inline) return res.status(503).json({ success: false, error: "STORAGE_UNAVAILABLE", message: "Stockage privé indisponible." });
        const obj: any = await s3Inline.send(new GetObjectCommand({ Bucket: privateBucket, Key: rawKey }));
        const bytes: Uint8Array = await obj.Body.transformToByteArray();
        if (bytes.byteLength > 8 * 1024 * 1024) return res.status(413).json({ success: false, error: "PHOTO_TOO_LARGE", message: "Photo trop lourde." });
        const type = String(obj.ContentType || "image/jpeg");
        res.setHeader("Content-Type", /^image\/(jpeg|png|webp)$/.test(type) ? type : "image/jpeg");
        res.setHeader("Cache-Control", "private, no-store");
        return res.end(Buffer.from(bytes));
      }

      if (customMissingPersonR2Hooks?.getSignedReadUrl) {
        const signedUrl = await customMissingPersonR2Hooks.getSignedReadUrl(
          privateBucket,
          rawKey,
          expiresInSec
        );
        return res.json({ success: true, signedUrl, expiresIn: expiresInSec });
      }

      const s3 = getR2Client();
      if (!s3) {
        return res.status(503).json({
          success: false,
          error: "STORAGE_UNAVAILABLE",
          message: "Stockage privé indisponible.",
        });
      }

      const command = new GetObjectCommand({
        Bucket: privateBucket,
        Key: rawKey,
      });
      const signedUrl = await getSignedUrl(s3, command, { expiresIn: expiresInSec });
      return res.json({ success: true, signedUrl, expiresIn: expiresInSec });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] photo-signed-url error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible de générer le lien sécurisé de la photo.",
      });
    }
  }

  async function handleCreateMissingPerson(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Authentification requise.",
      });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;

    const modCheck = await assertModuleOperationalForCitizen(
      req,
      "missing_persons",
      "Personnes disparues",
      { defaultStatus: "HIDDEN" }
    );
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({
        success: false,
        error: "MODULE_INACTIVE",
        message: modCheck.error || "Module indisponible.",
      });
    }

    const body = req.body || {};

    // Interdiction stricte d'adresse précise ou de coordonnées GPS
    if (
      body.gps !== undefined ||
      body.lat !== undefined ||
      body.lng !== undefined ||
      body.latitude !== undefined ||
      body.longitude !== undefined ||
      body.address !== undefined ||
      body.exactAddress !== undefined ||
      body.locationCoords !== undefined
    ) {
      return res.status(400).json({
        success: false,
        error: "NO_GPS_OR_EXACT_ADDRESS",
        message: "Seuls la commune et le quartier sont autorisés (jamais d'adresse précise ni de GPS).",
      });
    }

    const firstNameOrUnknown = String(body.firstNameOrUnknown || "").trim();
    const approxAge = String(body.approxAge || "").trim();
    const gender = String(body.gender || "UNKNOWN").trim().toUpperCase();
    const category = String(body.category || "").trim().toUpperCase();
    const description = String(body.description || "").trim();
    const city = String(body.city || "").trim();
    const district = String(body.district || "").trim();
    const lastSeenDate = String(body.lastSeenDate || "").trim();
    const relationship = String(body.relationship || "").trim().toUpperCase();
    const policeReportNumber = String(body.policeReportNumber || "").trim();
    // Numéro de contact (facultatif) : jamais affiché au public, vu uniquement par le Fondateur
    const contactDigits = String(body.contactPhone || "").replace(/[^\d]/g, "");
    if (contactDigits && (contactDigits.length < 8 || contactDigits.length > 15)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_CONTACT_PHONE",
        message: "Le numéro de contact doit contenir entre 8 et 15 chiffres.",
      });
    }
    const contactPhone = contactDigits ? (String(body.contactPhone || "").trim().startsWith("+") ? "+" + contactDigits : contactDigits) : "";
    const contactIsWhatsapp = contactPhone ? body.contactIsWhatsapp === true : false;
    const certifiedAccurate = body.certifiedAccurate === true;
    const rawPhotoKeys = Array.isArray(body.photoKeys) ? body.photoKeys : [];

    if (!firstNameOrUnknown || firstNameOrUnknown.length > 80) {
      return res.status(400).json({
        success: false,
        error: "INVALID_FIRST_NAME",
        message: "Indique le prénom de la personne ou « Inconnu(e) » (max 80 caractères).",
      });
    }
    if (!approxAge || approxAge.length > 40) {
      return res.status(400).json({
        success: false,
        error: "INVALID_AGE",
        message: "Indique l'âge approximatif (max 40 caractères).",
      });
    }
    if (!MISSING_PERSON_GENDERS.has(gender)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_GENDER",
        message: "Sexe invalide.",
      });
    }
    if (!MISSING_PERSON_CATEGORIES.has(category)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_CATEGORY",
        message: "Catégorie obligatoire : enfant mineur, personne âgée ou vulnérable, ou victime non identifiée.",
      });
    }
    if (description.length < 10 || description.length > 800) {
      return res.status(400).json({
        success: false,
        error: "INVALID_DESCRIPTION",
        message: "La description (vêtements, signes particuliers) doit contenir entre 10 et 800 caractères.",
      });
    }
    if (city.length < 2 || city.length > 80 || district.length < 2 || district.length > 80) {
      return res.status(400).json({
        success: false,
        error: "INVALID_LOCATION",
        message: "Indique la commune/ville et le quartier (entre 2 et 80 caractères).",
      });
    }
    const ivoryCoastDateParts = new Intl.DateTimeFormat("en", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const ivoryCoastPart = (type: string) =>
      ivoryCoastDateParts.find((part) => part.type === type)?.value || "";
    const todayInIvoryCoast = `${ivoryCoastPart("year")}-${ivoryCoastPart("month")}-${ivoryCoastPart("day")}`;
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lastSeenDate);
    const validIsoDate = Boolean(dateMatch) && (() => {
      const year = Number(dateMatch![1]);
      const month = Number(dateMatch![2]);
      const day = Number(dateMatch![3]);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      return parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day;
    })();
    if (!validIsoDate || lastSeenDate > todayInIvoryCoast) {
      return res.status(400).json({
        success: false,
        error: "INVALID_LAST_SEEN_DATE",
        message: "La date de dernière apparition doit être valide et ne peut pas être dans le futur.",
      });
    }
    if (!MISSING_PERSON_RELATIONSHIPS.has(relationship)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_RELATIONSHIP",
        message: "Indique ton lien avec la personne (Famille ou Témoin).",
      });
    }
    if (policeReportNumber.length > 100) {
      return res.status(400).json({
        success: false,
        error: "INVALID_POLICE_REPORT_NUMBER",
        message: "Le numéro de plainte ou main courante ne doit pas dépasser 100 caractères.",
      });
    }
    if (!certifiedAccurate) {
      return res.status(400).json({
        success: false,
        error: "CERTIFICATION_REQUIRED",
        message: "Tu dois certifier que ces informations sont vraies.",
      });
    }
    if (rawPhotoKeys.length < 1 || rawPhotoKeys.length > 3) {
      return res.status(400).json({
        success: false,
        error: "INVALID_PHOTOS_COUNT",
        message: "Ajoute entre 1 et 3 photos dans le stockage sécurisé.",
      });
    }

    const validPhotoKeys: string[] = [];
    const expectedPrefix = `missing-persons/${authUser.uid}/`;
    for (const k of rawPhotoKeys) {
      const keyStr = typeof k === "string" ? k.trim() : "";
      if (!keyStr.startsWith(expectedPrefix) || keyStr.includes("..")) {
        return res.status(400).json({
          success: false,
          error: "INVALID_PHOTO_KEY",
          message: "Clé de photo invalide ou non rattachée à ton compte.",
        });
      }
      validPhotoKeys.push(keyStr);
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    // Limite anti-abus : 2 déclarations par 24h par UID
    const rateCheck = await consumeFirestoreRateLimit(
      {
        scope: "missing_person_create",
        subject: authUser.uid,
        max: 2,
        windowMs: 24 * 60 * 60 * 1000,
      },
      db
    );
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: "Limite atteinte : maximum 2 déclarations de personnes disparues par 24 heures.",
      });
    }

    const nowIso = new Date().toISOString();

    // 1. Document public missingPersons/{id} : UNIQUEMENT les champs publics
    const publicDocData = {
      firstNameOrUnknown,
      approxAge,
      gender,
      category,
      description,
      city,
      district,
      lastSeenDate,
      status: "PENDING",
      photoKeys: validPhotoKeys,
      createdAt: nowIso,
      updatedAt: nowIso,
      resolvedAt: null,
      policeReportFiled: policeReportNumber.length > 0,
    };

    // 2. Document privé missingPersons/{id}/private/data : uid du déclarant, lien de parenté, numéro de plainte, notes de modération, motif de refus
    const privateDocData = {
      reporterUid: authUser.uid,
      relationship,
      policeReportNumber,
      contactPhone,
      contactIsWhatsapp,
      moderationNotes: "",
      rejectionReason: "",
      certifiedAccurate: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      const docRef = await db.collection("missingPersons").add(publicDocData);
      await db
        .collection("missingPersons")
        .doc(docRef.id)
        .collection("private")
        .doc("data")
        .set(privateDocData);

      // Alerte en temps réel au Fondateur (téléphone + cloche) : une fiche attend sa vérification.
      // Aucune donnée sensible dans la notification (pas de nom, pas de photo). Un échec n'empêche jamais l'enregistrement.
      void (async () => {
        try {
          const founderUids = await getFounderUids();
          const notifId = `missing_pending_${docRef.id}`;
          const nowIso2 = new Date().toISOString();
          await db.collection("founder_notifications").doc(notifId).set({
            id: notifId,
            title: "🔎 Nouvelle fiche à vérifier",
            message: "Une fiche « Personnes disparues » attend ta vérification avant publication.",
            type: "MISSING_PERSON_PENDING",
            read: false,
            createdAt: nowIso2,
            targetRole: "FOUNDER",
            route: "founder_missing",
            metadata: { missingId: docRef.id }
          }, { merge: true });
          for (const fUid of founderUids) {
            await proTeamSendPush(fUid, {
              title: "🔎 Nouvelle fiche à vérifier",
              body: "Une fiche « Personnes disparues » attend ta vérification.",
              tag: `afrisos_missing_pending_${docRef.id}`,
              url: `/?route=founder_missing&missingId=${encodeURIComponent(docRef.id)}`
            }).catch(() => {});
          }
        } catch (notifyErr) {
          console.warn("[MISSING_PERSONS] alerte fondateur non envoyée:", notifyErr);
        }
      })();

      return res.json({
        success: true,
        id: docRef.id,
        status: "PENDING",
        message: "Ta déclaration a été enregistrée et sera vérifiée avant toute publication.",
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] create error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Erreur serveur lors de l'enregistrement de la fiche.",
      });
    }
  }

  async function handleSubmitMissingPersonTip(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Authentification requise.",
      });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;

    const modCheck = await assertModuleOperationalForCitizen(
      req,
      "missing_persons",
      "Personnes disparues",
      { defaultStatus: "HIDDEN" }
    );
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({
        success: false,
        error: "MODULE_INACTIVE",
        message: modCheck.error || "Module indisponible.",
      });
    }

    const missingId = String(req.params.id || "").trim();
    const message = String(req.body?.message || "").trim();
    const seenDistrict = String(req.body?.seenDistrict || "").trim();
    const seenAt = String(req.body?.seenAt || "").trim();

    if (!missingId) {
      return res.status(400).json({
        success: false,
        error: "INVALID_ID",
        message: "Identifiant de fiche manquant.",
      });
    }
    if (message.length < 10 || message.length > 600) {
      return res.status(400).json({
        success: false,
        error: "INVALID_TIP_MESSAGE",
        message: "Ton information doit contenir entre 10 et 600 caractères.",
      });
    }
    if (seenDistrict.length > 100) {
      return res.status(400).json({
        success: false,
        error: "INVALID_SEEN_DISTRICT",
        message: "Le lieu indiqué ne doit pas dépasser 100 caractères.",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    // Limite anti-abus : 10 informations par 24h par UID
    const rateCheck = await consumeFirestoreRateLimit(
      {
        scope: "missing_person_tip",
        subject: authUser.uid,
        max: 10,
        windowMs: 24 * 60 * 60 * 1000,
      },
      db
    );
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: "Limite atteinte : maximum 10 informations transmises par 24 heures.",
      });
    }

    try {
      const docSnap = await db.collection("missingPersons").doc(missingId).get();
      if (!docSnap.exists) {
        return res.status(404).json({
          success: false,
          error: "NOT_FOUND",
          message: "Fiche introuvable.",
        });
      }
      const docData = docSnap.data() || {};
      if (docData.status !== "APPROVED") {
        return res.status(400).json({
          success: false,
          error: "FICHE_NOT_ACTIVE",
          message: "Impossible d'envoyer une information sur une fiche qui n'est pas active.",
        });
      }

      const nowIso = new Date().toISOString();
      const tipRef = await db
        .collection("missingPersons")
        .doc(missingId)
        .collection("tips")
        .add({
          senderUid: authUser.uid,
          message,
          seenDistrict,
          seenAt: seenAt.slice(0, 40),
          createdAt: nowIso,
        });
      void notifyMissingFamily(db, missingId, "Une information a été reçue", "Quelqu'un a transmis une information sur ta fiche. L'équipe AfriSOS la vérifie avant tout contact.");

      return res.json({
        success: true,
        tipId: tipRef.id,
        message: "Ton information a été transmise en privé au déclarant et à la modération.",
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] tip error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible d'envoyer cette information.",
      });
    }
  }

  async function handleReportMissingPerson(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Authentification requise.",
      });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;

    const modCheck = await assertModuleOperationalForCitizen(
      req,
      "missing_persons",
      "Personnes disparues",
      { defaultStatus: "HIDDEN" }
    );
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({
        success: false,
        error: "MODULE_INACTIVE",
        message: modCheck.error || "Module indisponible.",
      });
    }

    const missingId = String(req.params.id || "").trim();
    const reason = String(req.body?.reason || "").trim();

    if (!missingId || reason.length < 5 || reason.length > 400) {
      return res.status(400).json({
        success: false,
        error: "INVALID_REPORT",
        message: "Précise le motif du signalement (entre 5 et 400 caractères).",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    // Limite anti-abus : 10 signalements de fiches par 24h par UID
    const reportRate = await consumeFirestoreRateLimit(
      {
        scope: "missing_person_report",
        subject: authUser.uid,
        max: 10,
        windowMs: 24 * 60 * 60 * 1000,
      },
      db
    );
    if (!reportRate.allowed) {
      return res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: "Limite atteinte : maximum 10 signalements de fiches par 24 heures.",
      });
    }

    try {
      const docSnap = await db.collection("missingPersons").doc(missingId).get();
      if (!docSnap.exists) {
        return res.status(404).json({
          success: false,
          error: "NOT_FOUND",
          message: "Fiche introuvable.",
        });
      }

      await db
        .collection("missingPersons")
        .doc(missingId)
        .collection("reports")
        .add({
          reporterUid: authUser.uid,
          reason,
          createdAt: new Date().toISOString(),
        });

      return res.json({
        success: true,
        message: "Ton signalement a été transmis au Fondateur.",
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible d'enregistrer ce signalement.",
      });
    }
  }

  async function handleWithdrawMissingPerson(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Authentification requise.",
      });
    }

    const missingId = String(req.params.id || "").trim();
    if (!missingId) {
      return res.status(400).json({
        success: false,
        error: "INVALID_ID",
        message: "Identifiant de fiche manquant.",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    try {
      const docRef = db.collection("missingPersons").doc(missingId);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({
          success: false,
          error: "NOT_FOUND",
          message: "Fiche introuvable.",
        });
      }

      const privRef = docRef.collection("private").doc("data");
      const privSnap = await privRef.get();
      const privData = privSnap.exists ? privSnap.data() || {} : {};
      const isFounderCaller = isSupremeFounderUid(authUser.uid);

      if (privData.reporterUid !== authUser.uid && !isFounderCaller) {
        return res.status(403).json({
          success: false,
          error: "FORBIDDEN",
          message: "Seul le déclarant ou le Fondateur peut retirer cette fiche.",
        });
      }

      const pubData = docSnap.data() || {};
      const photoKeys: string[] = Array.isArray(pubData.photoKeys) ? pubData.photoKeys : [];

      // Suppression immédiate des photos dans le stockage R2 privé
      const deletedPhotos = await deleteMissingPersonPhotosFromR2(photoKeys);

      await deleteMissingPersonSubcollections(docRef);
      await privRef.delete();
      await docRef.delete();

      await db.collection("adminAuditLogs").add({
        action: "MISSING_PERSON_WITHDRAWN",
        targetId: missingId,
        actorUid: authUser.uid,
        deletedPhotosCount: deletedPhotos.length,
        createdAt: new Date().toISOString(),
      });

      return res.json({
        success: true,
        deletedPhotos,
        message: "Ta fiche et ses photos ont été supprimées immédiatement.",
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] withdraw error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible de retirer cette fiche.",
      });
    }
  }

  async function purgeExpiredMissingPersonPhotos(dbInstance?: any): Promise<{
    purgedFichesCount: number;
    deletedPhotoKeys: string[];
  }> {
    const db = dbInstance !== undefined ? dbInstance : deps.getAdminDb();
    if (!db) return { purgedFichesCount: 0, deletedPhotoKeys: [] };

    const now = Date.now();
    const snap = await db.collection("missingPersons").get();
    let purgedFichesCount = 0;
    const deletedPhotoKeys: string[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data() || {};
      if (data.status !== "FOUND" && data.status !== "ARCHIVED") continue;
      const photoKeys: string[] = Array.isArray(data.photoKeys) ? data.photoKeys : [];
      if (photoKeys.length === 0) continue;

      const refDateStr = data.resolvedAt || data.updatedAt || data.createdAt;
      const refTime = refDateStr ? new Date(refDateStr).getTime() : 0;
      if (!refTime || Number.isNaN(refTime)) continue;

      if (now - refTime >= MISSING_PERSON_PHOTO_RETENTION_MS) {
        const removed = await deleteMissingPersonPhotosFromR2(photoKeys);
        deletedPhotoKeys.push(...removed);
        purgedFichesCount++;

        await db.collection("missingPersons").doc(docSnap.id).update({
          photoKeys: [],
          photosPurgedAt: new Date(now).toISOString(),
        });

        await db.collection("adminAuditLogs").add({
          action: "MISSING_PERSON_PHOTOS_PURGED_30D",
          targetId: docSnap.id,
          deletedPhotosCount: removed.length,
          createdAt: new Date(now).toISOString(),
        });
      }
    }

    return { purgedFichesCount, deletedPhotoKeys };
  }

  async function handleFounderListMissingPersons(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !isSupremeFounderUid(authUser.uid)) {
      return res.status(403).json({
        success: false,
        error: "FORBIDDEN",
        message: "Accès réservé au Fondateur.",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    try {
      // Purge automatique des photos dont la fiche est RETROUVÉ(E) ou ARCHIVÉE depuis plus de 30 jours
      await purgeExpiredMissingPersonPhotos(db);

      const now = Date.now();
      const snap = await db.collection("missingPersons").get();
      const items: any[] = [];

      for (const docSnap of snap.docs) {
        const pubData = sanitizeMissingPersonPublicDoc(docSnap.id, docSnap.data() || {});
        const privSnap = await db
          .collection("missingPersons")
          .doc(docSnap.id)
          .collection("private")
          .doc("data")
          .get();
        const privData = privSnap.exists ? privSnap.data() || {} : {};

        const tipsSnap = await db
          .collection("missingPersons")
          .doc(docSnap.id)
          .collection("tips")
          .get();
        const tips = tipsSnap.docs.map((t: any) => ({ id: t.id, ...(t.data() || {}) }));

        const reportsSnap = await db
          .collection("missingPersons")
          .doc(docSnap.id)
          .collection("reports")
          .get();
        const reports = reportsSnap.docs.map((r: any) => ({ id: r.id, ...(r.data() || {}) }));

        const lastUpdateMs = pubData.updatedAt ? new Date(pubData.updatedAt).getTime() : 0;
        const needsArchivalReview =
          (pubData.status === "APPROVED" || pubData.status === "PENDING") &&
          lastUpdateMs > 0 &&
          now - lastUpdateMs >= MISSING_PERSON_INACTIVITY_ARCHIVE_MS;

        items.push({
          ...pubData,
          privateData: {
            reporterUid: String(privData.reporterUid || ""),
            relationship: String(privData.relationship || "FAMILLE"),
            policeReportNumber: String(privData.policeReportNumber || ""),
            contactPhone: String(privData.contactPhone || ""),
            contactIsWhatsapp: Boolean(privData.contactIsWhatsapp),
            moderationNotes: String(privData.moderationNotes || ""),
            rejectionReason: String(privData.rejectionReason || ""),
            certifiedAccurate: Boolean(privData.certifiedAccurate),
          },
          tips,
          reports,
          needsArchivalReview,
        });
      }

      items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

      return res.json({
        success: true,
        items,
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] founder list error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Impossible de charger les fiches pour le Fondateur.",
      });
    }
  }

  // Le Fondateur écrit au déclarant d'une fiche : message dans l'application + notification
  async function handleFounderMessageMissingPerson(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !isSupremeFounderUid(authUser.uid)) {
      return res.status(403).json({ success: false, error: "FORBIDDEN", message: "Accès réservé au Fondateur." });
    }
    const missingId = String(req.params.id || "").trim();
    const message = String(req.body?.message || "").trim();
    if (!missingId || message.length < 3 || message.length > 600) {
      return res.status(400).json({ success: false, error: "INVALID_MESSAGE", message: "Le message doit contenir entre 3 et 600 caractères." });
    }
    try {
      const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
      const priv = await db.collection("missingPersons").doc(missingId).collection("private").doc("data").get();
      const uid = priv.exists ? String((priv.data() || {}).reporterUid || "") : "";
      if (!uid) {
        return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Déclarant introuvable pour cette fiche." });
      }
      const notifId = `notif_missing_team_${missingId}_${Date.now()}`.slice(0, 140);
      await db.collection("users").doc(uid).collection("notifications").doc(notifId).set({
        id: notifId,
        title: "Message de l'équipe AfriSOS",
        message,
        type: "missing_person",
        read: false,
        createdAt: new Date().toISOString(),
        metadata: { view: "missing_persons", missingId },
      });
      return res.json({ success: true, message: "Message envoyé au déclarant." });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] founder message error:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible d'envoyer le message." });
    }
  }

  async function handleFounderModerateMissingPerson(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !isSupremeFounderUid(authUser.uid)) {
      return res.status(403).json({
        success: false,
        error: "FORBIDDEN",
        message: "Accès réservé au Fondateur.",
      });
    }

    const missingId = String(req.params.id || "").trim();
    const action = String(req.body?.action || "").trim().toUpperCase();
    const reason = String(req.body?.reason || "").trim();
    const moderationNotes =
      req.body?.moderationNotes !== undefined ? String(req.body.moderationNotes).trim() : undefined;

    if (!missingId || !["APPROVE", "REJECT", "MARK_FOUND", "ARCHIVE", "DELETE"].includes(action)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_ACTION",
        message: "Action de modération invalide.",
      });
    }

    if (action === "REJECT" && reason.length < 3) {
      return res.status(400).json({
        success: false,
        error: "REJECTION_REASON_REQUIRED",
        message: "Indique un motif de refus (minimum 3 caractères).",
      });
    }

    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) {
      return res.status(503).json({
        success: false,
        error: "DB_UNAVAILABLE",
        message: "Base de données indisponible.",
      });
    }

    try {
      const docRef = db.collection("missingPersons").doc(missingId);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({
          success: false,
          error: "NOT_FOUND",
          message: "Fiche introuvable.",
        });
      }

      const pubData = docSnap.data() || {};
      const privRef = docRef.collection("private").doc("data");
      const nowIso = new Date().toISOString();

      if (action === "DELETE") {
        const photoKeys: string[] = Array.isArray(pubData.photoKeys) ? pubData.photoKeys : [];
        const deletedPhotos = await deleteMissingPersonPhotosFromR2(photoKeys);
        await deleteMissingPersonSubcollections(docRef);
        await privRef.delete();
        await docRef.delete();

        await db.collection("adminAuditLogs").add({
          action: "MISSING_PERSON_DELETED_BY_FOUNDER",
          targetId: missingId,
          actorUid: authUser.uid,
          deletedPhotosCount: deletedPhotos.length,
          createdAt: nowIso,
        });

        return res.json({
          success: true,
          status: "DELETED",
          message: "Fiche et photos supprimées définitivement.",
        });
      }

      const nextStatus =
        action === "APPROVE"
          ? "APPROVED"
          : action === "REJECT"
            ? "REJECTED"
            : action === "MARK_FOUND"
              ? "FOUND"
              : "ARCHIVED";

      const resolvedAt =
        nextStatus === "FOUND" || nextStatus === "ARCHIVED" ? nowIso : null;

      const previousStatus = String(pubData.status || "PENDING");
      const previousHistory = Array.isArray(pubData.statusHistory) ? pubData.statusHistory : [];
      const docUpdates: Record<string, any> = {
        status: nextStatus,
        updatedAt: nowIso,
        resolvedAt,
        statusHistory: [...previousHistory, { from: previousStatus, to: nextStatus, at: nowIso, actor: "MODERATION" }].slice(-20),
      };
      // « Retrouvés grâce à la communauté » : uniquement avec l'accord de la famille, décidé par le Fondateur
      if (action === "MARK_FOUND") docUpdates.wallConsent = req.body?.showOnWall === true;
      await docRef.update(docUpdates);

      const privUpdates: Record<string, any> = {
        updatedAt: nowIso,
      };
      if (action === "REJECT") {
        privUpdates.rejectionReason = reason;
      }
      if (moderationNotes !== undefined) {
        privUpdates.moderationNotes = moderationNotes.slice(0, 1000);
      }
      await privRef.set(privUpdates, { merge: true });

      if (action === "APPROVE") {
        void notifyCommuneSubscribersOfMissingPerson(db, missingId, pubData).catch(() => {});
        void notifyMissingFamily(db, missingId, "Ta fiche est publiée", "Ta déclaration a été vérifiée et publiée. Merci de ta confiance : la communauté peut maintenant t'aider.");
      } else if (action === "REJECT") {
        void notifyMissingFamily(db, missingId, "Ta fiche n'a pas été publiée", `Raison : ${String(reason || "non précisée").slice(0, 200)}. Tu peux déclarer à nouveau en corrigeant les éléments.`);
      } else if (action === "MARK_FOUND") {
        void notifyMissingFamily(db, missingId, "Heureuse nouvelle", "Ta fiche est marquée comme retrouvée. Nous sommes heureux pour toi et ta famille.");
      }
      if (previousStatus !== nextStatus) {
        void notifyMissingFollowers(db, missingId, nextStatus).catch(() => {});
      }

      await db.collection("adminAuditLogs").add({
        action: `MISSING_PERSON_${action}`,
        targetId: missingId,
        actorUid: authUser.uid,
        status: nextStatus,
        reason: action === "REJECT" ? reason : "",
        createdAt: nowIso,
      });

      return res.json({
        success: true,
        status: nextStatus,
        message: `Statut mis à jour : ${nextStatus}`,
      });
    } catch (err: any) {
      console.error("[MISSING_PERSONS] moderate error:", err);
      return res.status(500).json({
        success: false,
        error: "SERVER_ERROR",
        message: "Erreur lors de la modération de la fiche.",
      });
    }
  }


  // ───────────────────────── Personnes disparues : options (tout désactivé par défaut) ─────────────────────────
  const MISSING_CONFIG_DEFAULT = {
    guideEnabled: false,
    posterEnabled: false,
    alertsEnabled: false,
    wallEnabled: true,
    remindersEnabled: false,
    familyNotifsEnabled: false,
    guideSteps: [
      "Reste calme et note l'heure et le lieu où la personne a été vue pour la dernière fois.",
      "Appelle ses proches, ses voisins, son école ou son lieu de travail.",
      "Va au commissariat ou à la gendarmerie le plus proche pour déposer une plainte ou une main courante.",
      "Prépare une photo récente et une description (vêtements, signes particuliers).",
      "Déclare l'avis sur AfriSOS : il sera vérifié avant d'être publié.",
    ] as string[],
    guideNumbers: [] as Array<{ label: string; number: string }>,
  };

  async function readMissingPersonsConfig(db: any) {
    try {
      const snap = await db.collection("missingPersonsConfig").doc("main").get();
      const d = snap.exists ? snap.data() || {} : {};
      return {
        guideEnabled: d.guideEnabled === true,
        posterEnabled: d.posterEnabled === true,
        alertsEnabled: d.alertsEnabled === true,
        wallEnabled: d.wallEnabled !== false,
        remindersEnabled: d.remindersEnabled === true,
        familyNotifsEnabled: d.familyNotifsEnabled === true,
        guideSteps: Array.isArray(d.guideSteps) && d.guideSteps.length > 0
          ? d.guideSteps.filter((x: any) => typeof x === "string").slice(0, 12).map((x: string) => x.slice(0, 300))
          : MISSING_CONFIG_DEFAULT.guideSteps,
        guideNumbers: Array.isArray(d.guideNumbers)
          ? d.guideNumbers
              .filter((x: any) => x && typeof x.label === "string" && typeof x.number === "string")
              .slice(0, 8)
              .map((x: any) => ({ label: x.label.slice(0, 60), number: x.number.slice(0, 30) }))
          : [],
      };
    } catch {
      return { ...MISSING_CONFIG_DEFAULT };
    }
  }

  function missingZoneKey(s: string): string {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  }

  async function notifyCommuneSubscribersOfMissingPerson(db: any, missingId: string, pub: Record<string, any>) {
    const cfg = await readMissingPersonsConfig(db);
    if (!cfg.alertsEnabled) return 0;
    const cityKey = missingZoneKey(pub.city);
    if (!cityKey) return 0;
    const priv = await db.collection("missingPersons").doc(missingId).collection("private").doc("data").get();
    const reporterUid = priv.exists ? String((priv.data() || {}).reporterUid || "") : "";
    const subs = await db.collection("missingAlertSubs").where("enabled", "==", true).limit(1000).get();
    let sent = 0;
    const nowIso = new Date().toISOString();
    for (const sub of subs.docs) {
      if (sent >= 300) break;
      const uid = sub.id;
      const ck = String((sub.data() || {}).communeKey || "");
      if (!ck || uid === reporterUid) continue;
      if (!(cityKey === ck || cityKey.includes(ck) || ck.includes(cityKey))) continue;
      const notifId = `notif_missing_${missingId}_${uid}`.slice(0, 140);
      try {
        await db.collection("users").doc(uid).collection("notifications").doc(notifId).set({
          id: notifId,
          title: "Avis de recherche dans ta commune",
          message: `${String(pub.firstNameOrUnknown || "Une personne")} (${String(pub.approxAge || "")}) est recherchée à ${String(pub.city || "")}. Ouvre « Personnes disparues » pour voir la fiche.`,
          type: "missing_person",
          read: false,
          createdAt: nowIso,
          metadata: { view: "missing_persons", missingId },
        });
        sent++;
      } catch {
        /* on continue */
      }
    }
    return sent;
  }


  // Notifie uniquement les citoyens qui suivent explicitement cette fiche.
  async function notifyMissingFollowers(db: any, missingId: string, status: string): Promise<void> {
    try {
      const followers = await db.collection("missingPersonFollows")
        .where("followedIds", "array-contains", missingId).limit(300).get();
      const nowIso = new Date().toISOString();
      const statusLabel = status === "FOUND" ? "marquée comme retrouvée" : status === "ARCHIVED" ? "archivée" : status === "APPROVED" ? "mise à jour et publiée" : "mise à jour";
      for (const follower of followers.docs) {
        const notifId = `notif_missing_follow_${missingId}_${Date.now()}`.slice(0, 140);
        await db.collection("users").doc(follower.id).collection("notifications").doc(notifId).set({
          id: notifId,
          title: "Une fiche que tu suis a changé",
          message: `Cette fiche a été ${statusLabel}. Consulte sa dernière mise à jour.`,
          type: "missing_person",
          read: false,
          createdAt: nowIso,
          metadata: { view: "missing_persons", missingId },
        });
      }
    } catch (err) {
      console.warn("[MISSING_PERSONS] notification abonnés non envoyée:", err);
    }
  }

  // Notification (facultative) à la famille qui a déclaré la fiche : validation, refus, information reçue, retrouvé
  async function notifyMissingFamily(db: any, missingId: string, title: string, message: string): Promise<void> {
    try {
      const cfg = await readMissingPersonsConfig(db);
      if (!cfg.familyNotifsEnabled) return;
      const priv = await db.collection("missingPersons").doc(missingId).collection("private").doc("data").get();
      const uid = priv.exists ? String((priv.data() || {}).reporterUid || "") : "";
      if (!uid) return;
      const notifId = `notif_missing_fam_${missingId}_${Date.now()}`.slice(0, 140);
      await db.collection("users").doc(uid).collection("notifications").doc(notifId).set({
        id: notifId,
        title,
        message,
        type: "missing_person",
        read: false,
        createdAt: new Date().toISOString(),
        metadata: { view: "missing_persons", missingId },
      });
    } catch {
      /* une notification ratée ne doit jamais bloquer l'action */
    }
  }

  async function runMissingPersonsWeeklyReminders(db: any): Promise<number> {
    const cfg = await readMissingPersonsConfig(db);
    if (!cfg.remindersEnabled) return 0;
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const snap = await db.collection("missingPersons").where("status", "==", "APPROVED").limit(300).get();
    let sent = 0;
    for (const doc of snap.docs) {
      const d = doc.data() || {};
      const last = Date.parse(String(d.lastReminderAt || d.updatedAt || d.createdAt || "")) || 0;
      if (last > weekAgo) continue;
      const priv = await doc.ref.collection("private").doc("data").get();
      const uid = priv.exists ? String((priv.data() || {}).reporterUid || "") : "";
      if (!uid) continue;
      const nowIso = new Date().toISOString();
      const notifId = `notif_missing_rem_${doc.id}_${Date.now()}`.slice(0, 140);
      await db.collection("users").doc(uid).collection("notifications").doc(notifId).set({
        id: notifId,
        title: "Ta fiche de recherche est toujours active",
        message: "Est-ce toujours d'actualité ? Si la personne est retrouvée, préviens-nous pour retirer la fiche. Sinon, garde espoir : elle reste visible.",
        type: "missing_person",
        read: false,
        createdAt: nowIso,
        metadata: { view: "missing_persons", missingId: doc.id },
      });
      await doc.ref.update({ lastReminderAt: nowIso });
      sent++;
    }
    return sent;
  }

  if (!isBackgroundJobsDisabled && !process.env.VITEST) {
    setInterval(() => {
      runMissingPersonsWeeklyReminders(deps.getAdminDb()).catch(() => {});
    }, 6 * 60 * 60 * 1000);
  }

  // Suivi individuel des fiches : aucune donnée personnelle du suiveur n'est exposée aux autres citoyens.
  app.post("/api/missing-persons/:id/follow", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (rejectIfEmailUnverified(res, authUser)) return;
    const modCheck = await assertModuleOperationalForCitizen(req, "missing_persons", "Personnes disparues", { defaultStatus: "HIDDEN" });
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: modCheck.error || "Module indisponible." });
    }
    const missingId = String(req.params.id || "").trim();
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!missingId) return res.status(400).json({ success: false, error: "INVALID_ID" });
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    try {
      const target = await db.collection("missingPersons").doc(missingId).get();
      if (!target.exists || (target.data() || {}).status !== "APPROVED") {
        return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Cette fiche n'est plus disponible." });
      }
      const ref = db.collection("missingPersonFollows").doc(authUser.uid);
      const snap = await ref.get();
      const ids: string[] = snap.exists && Array.isArray((snap.data() || {}).followedIds) ? (snap.data() || {}).followedIds : [];
      const following = req.body?.following === true;
      const nextIds = following
        ? Array.from(new Set([...ids, missingId])).slice(-300)
        : ids.filter((id: string) => id !== missingId);
      await ref.set({ followedIds: nextIds, updatedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true, following, followedIds: nextIds });
    } catch (err) {
      console.error("[MISSING_PERSONS] follow error:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de modifier le suivi." });
    }
  });

  // Le déclarant peut clôturer sa fiche lorsqu'il confirme que la personne a été retrouvée.
  app.post("/api/missing-persons/:id/resolve", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (rejectIfEmailUnverified(res, authUser)) return;
    const modCheck = await assertModuleOperationalForCitizen(req, "missing_persons", "Personnes disparues", { defaultStatus: "HIDDEN" });
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: modCheck.error || "Module indisponible." });
    }
    const missingId = String(req.params.id || "").trim();
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!missingId) return res.status(400).json({ success: false, error: "INVALID_ID" });
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    try {
      const docRef = db.collection("missingPersons").doc(missingId);
      const snap = await docRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "NOT_FOUND" });
      const priv = await docRef.collection("private").doc("data").get();
      if (!priv.exists || String((priv.data() || {}).reporterUid || "") !== authUser.uid) {
        return res.status(403).json({ success: false, error: "FORBIDDEN", message: "Seul le déclarant peut clôturer cette fiche." });
      }
      const pub = snap.data() || {};
      if (pub.status !== "APPROVED") {
        return res.status(400).json({ success: false, error: "NOT_ACTIVE", message: "Seule une fiche publiée peut être clôturée." });
      }
      const nowIso = new Date().toISOString();
      const history = Array.isArray(pub.statusHistory) ? pub.statusHistory : [];
      await docRef.update({
        status: "FOUND",
        resolvedAt: nowIso,
        updatedAt: nowIso,
        // Le mur promet « l'accord de la famille » : seul un déclarant de la famille peut le donner.
        wallConsent: req.body?.showOnWall === true && String((priv.data() || {}).relationship || "FAMILLE") === "FAMILLE",
        statusHistory: [...history, { from: "APPROVED", to: "FOUND", at: nowIso, actor: "REPORTER" }].slice(-20),
      });
      void notifyMissingFamily(db, missingId, "Fiche clôturée", "Le déclarant a indiqué que la personne a été retrouvée. Merci pour votre vigilance.");
      void notifyMissingFollowers(db, missingId, "FOUND");
      await db.collection("adminAuditLogs").add({
        action: "MISSING_PERSON_RESOLVED_BY_REPORTER",
        targetId: missingId,
        actorUid: authUser.uid,
        createdAt: nowIso,
      });
      return res.json({ success: true, status: "FOUND", message: "La fiche a été clôturée. Merci de nous avoir informés." });
    } catch (err) {
      console.error("[MISSING_PERSONS] resolve error:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de clôturer cette fiche." });
    }
  });

  app.get("/api/missing-persons/config", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) return res.json({ success: true, config: { ...MISSING_CONFIG_DEFAULT } });
    return res.json({ success: true, config: await readMissingPersonsConfig(db) });
  });

  app.post("/api/admin/missing-persons/config", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !isSupremeFounderUid(authUser.uid)) {
      return res.status(403).json({ success: false, error: "FORBIDDEN", message: "Accès réservé au Fondateur." });
    }
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    const b = req.body || {};
    const update: Record<string, any> = { updatedAt: new Date().toISOString() };
    for (const k of ["guideEnabled", "posterEnabled", "alertsEnabled", "wallEnabled", "remindersEnabled", "familyNotifsEnabled"]) {
      if (typeof b[k] === "boolean") update[k] = b[k];
    }
    if (Array.isArray(b.guideSteps)) {
      update.guideSteps = b.guideSteps.filter((x: any) => typeof x === "string" && x.trim()).slice(0, 12).map((x: string) => x.trim().slice(0, 300));
    }
    if (Array.isArray(b.guideNumbers)) {
      update.guideNumbers = b.guideNumbers
        .filter((x: any) => x && typeof x.label === "string" && typeof x.number === "string" && x.label.trim() && x.number.trim())
        .slice(0, 8)
        .map((x: any) => ({ label: x.label.trim().slice(0, 60), number: x.number.trim().slice(0, 30) }));
    }
    await db.collection("missingPersonsConfig").doc("main").set(update, { merge: true });
    return res.json({ success: true, config: await readMissingPersonsConfig(db) });
  });

  // Abonnement (facultatif) aux avis vérifiés de sa commune — aucune position GPS, juste le nom de la commune choisie
  app.get("/api/missing-persons/alert-subscription", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) return res.json({ success: true, enabled: false, commune: "" });
    const snap = await db.collection("missingAlertSubs").doc(authUser.uid).get();
    const d = snap.exists ? snap.data() || {} : {};
    return res.json({ success: true, enabled: d.enabled === true, commune: String(d.commune || "") });
  });

  app.post("/api/missing-persons/alert-subscription", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (rejectIfEmailUnverified(res, authUser)) return;
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    const cfg = await readMissingPersonsConfig(db);
    if (!cfg.alertsEnabled) {
      return res.status(403).json({ success: false, error: "FEATURE_OFF", message: "Cette option n'est pas encore disponible." });
    }
    const enabled = req.body?.enabled === true;
    const commune = String(req.body?.commune || "").trim().slice(0, 80);
    if (enabled && missingZoneKey(commune).length < 2) {
      return res.status(400).json({ success: false, error: "COMMUNE_REQUIRED", message: "Choisis ta commune." });
    }
    await db.collection("missingAlertSubs").doc(authUser.uid).set(
      { enabled, commune, communeKey: missingZoneKey(commune), updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return res.json({ success: true, enabled, commune });
  });

  // Mur « Retrouvés grâce à la communauté » : seulement les fiches clôturées avec l'accord de la famille, sans photo
  app.get("/api/missing-persons/wall", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    const wallMod = await assertModuleOperationalForCitizen(req, "missing_persons", "Personnes disparues", { defaultStatus: "HIDDEN" });
    if (!wallMod.allowed) return res.json({ success: true, enabled: false, count: 0, items: [] });
    const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();
    if (!db) return res.json({ success: true, enabled: false, count: 0, items: [] });
    const cfg = await readMissingPersonsConfig(db);
    if (!cfg.wallEnabled) return res.json({ success: true, enabled: false, count: 0, items: [] });
    const snap = await db.collection("missingPersons").where("status", "==", "FOUND").limit(500).get();
    const shown = snap.docs
      .map((d: any) => ({ id: d.id, ...(d.data() || {}) }))
      .filter((d: any) => d.wallConsent === true)
      .sort((a: any, b: any) => String(b.resolvedAt || "").localeCompare(String(a.resolvedAt || "")))
      .slice(0, 30)
      .map((d: any) => ({
        id: d.id,
        firstNameOrUnknown: String(d.firstNameOrUnknown || "").slice(0, 40),
        city: String(d.city || ""),
        resolvedAt: d.resolvedAt || null,
      }));
    return res.json({ success: true, enabled: true, count: shown.length, items: shown });
  });

  app.get("/api/missing-persons", handleListMissingPersons);
  app.get("/api/missing-persons/photo-signed-url", handleGetMissingPersonPhotoUrl);
  app.post("/api/missing-persons", handleCreateMissingPerson);
  app.post("/api/missing-persons/:id/tip", handleSubmitMissingPersonTip);
  app.post("/api/missing-persons/:id/report", handleReportMissingPerson);
  app.post("/api/missing-persons/:id/withdraw", handleWithdrawMissingPerson);
  app.get("/api/admin/missing-persons", handleFounderListMissingPersons);
  app.post("/api/admin/missing-persons/:id/moderate", handleFounderModerateMissingPerson);
  app.post("/api/admin/missing-persons/:id/message", handleFounderMessageMissingPerson);

  return { deleteMissingPersonPhotosFromR2, handleCreateMissingPerson, handleFounderListMissingPersons, handleFounderModerateMissingPerson, handleGetMissingPersonPhotoUrl, handleListMissingPersons, handleReportMissingPerson, handleSubmitMissingPersonTip, handleWithdrawMissingPerson, notifyCommuneSubscribersOfMissingPerson, notifyMissingFamily, notifyMissingFollowers, purgeExpiredMissingPersonPhotos, runMissingPersonsWeeklyReminders, sanitizeMissingPersonPublicDoc, setMissingPersonR2TestHooks };
}
