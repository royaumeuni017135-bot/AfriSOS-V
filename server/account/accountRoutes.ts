import type { Express } from "express";
import { publicErrorMessage } from "../security/publicError";
import { CITY_PRESETS as OUTAGE_CITY_PRESETS } from "../../src/data/locations";

/**
 * Compte citoyen : consentement légal, confirmation d'âge (16+), quartier enregistré et fin d'accueil.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface AccountDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  consumeFirestoreRateLimit: (...args: any[]) => Promise<any>;
}

export function registerAccountRoutes(app: Express, deps: AccountDeps) {
  const { authenticateFirebaseRequest, consumeFirestoreRateLimit } = deps;

  // Enregistrement du consentement légal (Confidentialité et Conditions)
  app.post("/api/consent", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) {
        return res.status(401).json({ error: "Non autorisé" });
      }
      const uid = authUser.uid;

      if (!adminDb) {
        return res.status(500).json({ error: "Base de données non initialisée" });
      }

      const privacySnap = await adminDb.collection("legalDocuments").doc("privacy").get();
      const termsSnap = await adminDb.collection("legalDocuments").doc("terms").get();

      if (!privacySnap.exists || !termsSnap.exists || privacySnap.data()?.published !== true || termsSnap.data()?.published !== true) {
        return res.status(409).json({ error: "Textes légaux non publiés" });
      }

      const privacyVersion = privacySnap.data()?.version;
      const termsVersion = termsSnap.data()?.version;
      const acceptedAt = new Date().toISOString();

      await adminDb.collection("users").doc(uid).set({
        privacyVersion,
        termsVersion,
        acceptedAt,
        updatedAt: acceptedAt
      }, { merge: true });

      return res.json({
        success: true,
        privacyVersion,
        termsVersion,
        acceptedAt
      });
    } catch (err: any) {
      console.error("[POST /api/consent Error]:", err);
      return res.status(500).json({ error: publicErrorMessage(err, "Erreur interne") });
    }
  });

  // Confirmation d'âge (16 ans minimum) : on ne garde que l'année de naissance, écrite par le serveur
  app.get("/api/age/status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (!adminDb) return res.status(500).json({ error: "Base de données non initialisée" });
      const snap = await adminDb.collection("users").doc(authUser.uid).get();
      const d: any = snap.exists ? snap.data() : {};
      const createdMs = Date.parse(String(d?.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d?.createdAt || ""));
      return res.json({
        confirmed: typeof d?.birthYear === "number" && !!d?.ageConfirmedAt,
        refused: !!d?.ageRefusedAt && !d?.ageConfirmedAt,
        // Carte de bienvenue : seulement pour un compte récent (30 jours) qui ne l'a pas encore terminée
        welcomePending: !d?.welcomeDoneAt && Number.isFinite(createdMs) && Date.now() - createdMs < 30 * 24 * 3600 * 1000,
        homeZoneId: typeof d?.homeZoneId === "string" ? d.homeZoneId : ""
      });
    } catch (err: any) {
      return res.status(500).json({ error: "Erreur interne" });
    }
  });

  app.post("/api/age/confirm", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (!adminDb) return res.status(500).json({ error: "Base de données non initialisée" });
      const year = Number(req.body?.birthYear);
      const nowYear = new Date().getUTCFullYear();
      if (!Number.isInteger(year) || year < nowYear - 110 || year > nowYear) {
        return res.status(400).json({ error: "Année de naissance invalide" });
      }
      const age = nowYear - year;
      const nowIso = new Date().toISOString();
      const ref = adminDb.collection("users").doc(authUser.uid);
      const prev: any = (await ref.get()).data() || {};
      if (prev.ageRefusedAt && !prev.ageConfirmedAt) {
        return res.json({ success: true, allowed: false });
      }
      if (age < 16) {
        await ref.set({ ageRefusedAt: nowIso, updatedAt: nowIso }, { merge: true });
        return res.json({ success: true, allowed: false });
      }
      await ref.set({
        birthYear: year,
        ageConfirmedAt: nowIso,
        ageRefusedAt: null,
        updatedAt: nowIso
      }, { merge: true });
      return res.json({ success: true, allowed: true, needsParent: age < 18 });
    } catch (err: any) {
      console.error("[POST /api/age/confirm Error]:", err?.message || err);
      return res.status(500).json({ error: "Erreur interne" });
    }
  });

  // Quartier choisi par la personne (enregistré sur le compte, visible du Fondateur dans le dossier).
  app.post("/api/profile/home-zone", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (!adminDb) return res.status(500).json({ error: "Base de données non initialisée" });
      const cityId = String(req.body?.cityId || "").trim();
      const preset: any = (OUTAGE_CITY_PRESETS as any[]).find((c) => c && c.id === cityId);
      if (!preset) return res.status(400).json({ error: "Zone inconnue." });
      const allowed = (await consumeFirestoreRateLimit({ scope: "home-zone", subject: authUser.uid, max: 30, windowMs: 3600_000 } as any)).allowed;
      if (!allowed) return res.status(429).json({ error: "Trop de changements. Réessaie plus tard." });
      const rawDistrict = String(req.body?.district || "").trim().slice(0, 60);
      const district = rawDistrict && Array.isArray(preset.districts) && preset.districts.includes(rawDistrict) ? rawDistrict : "";
      await adminDb.collection("users").doc(authUser.uid).set({
        homeZoneId: preset.id,
        homeZoneName: String(preset.name || "").slice(0, 60),
        homeZoneDistrict: district,
        homeZoneAt: new Date().toISOString()
      }, { merge: true });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[POST /api/profile/home-zone Error]:", err?.message || err);
      return res.status(500).json({ error: "Erreur interne" });
    }
  });

  // La carte de bienvenue a été terminée ou passée : on ne la remontre plus (sur aucun appareil).
  app.post("/api/profile/welcome-done", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (!adminDb) return res.status(500).json({ error: "Base de données non initialisée" });
      await adminDb.collection("users").doc(authUser.uid).set({ welcomeDoneAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Erreur interne" });
    }
  });
}
