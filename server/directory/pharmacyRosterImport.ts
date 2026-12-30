/**
 * Import de la liste officielle des pharmacies d'Abidjan (UNPPCI, janvier 2026) et pose manuelle d'une position.
 *
 * Règles de prudence :
 *  - jamais de statut de garde (la liste est un annuaire, pas un tour de garde) : onDuty n'est jamais modifié ;
 *  - une fiche déjà présente (même nom) ne reçoit que sa commune, son téléphone et son repère s'ils manquent ;
 *  - si le même nom existe dans plusieurs communes, on départage par la position (commune la plus proche) ;
 *  - les nouvelles fiches n'ont PAS de position : elles apparaissent dans la liste « à placer » du Fondateur.
 */
import express from "express";
import { sanitizeDirectoryInput, normName, ABIDJAN_COMMUNES, COMMUNE_CENTERS } from "../../src/shared/directory";
import { UNPPCI_ROSTER } from "../../src/shared/unppciRoster";
import { DIRECTORY_COLLECTION, clearDirectoryCache } from "./directoryRoutes";

export interface PharmacyRosterDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
}

/** Clé de rapprochement : sans accents, sans « (nouvelle) », « (gde) », « sarl »… pour ne pas créer de doublon. */
const matchKey = (name: string) => normName(String(name || "").replace(/\([^)]*\)/g, " ").replace(/\b(sarlu?|s\.a\.r\.l\.?|grande?|gde|nouvelle|nvlle|nlle)\b/gi, " "));

const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const dLat = (bLat - aLat) * Math.PI / 180, dLon = (bLng - aLng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

export async function importPharmacyRoster(db: any, updatedBy: string) {
  const cityOk = new Set<string>(["abidjan", ...ABIDJAN_COMMUNES.map((c) => c.id)]);
  const snap = await db.collection(DIRECTORY_COLLECTION).where("category", "==", "pharmacie").limit(4000).get();
  const existing = new Map<string, any[]>();
  snap.docs.forEach((d: any) => { const e = d.data(); if (cityOk.has(e.cityId)) { const k = matchKey(e.name); existing.set(k, [...(existing.get(k) || []), d]); } });
  // Communes où chaque nom apparaît dans la liste officielle (pour départager).
  const communesOfName = new Map<string, string[]>();
  for (const [name, commune] of UNPPCI_ROSTER) { const k = matchKey(name); communesOfName.set(k, [...(communesOfName.get(k) || []), commune]); }
  const nowIso = new Date().toISOString();
  let created = 0, updated = 0, unchanged = 0, invalid = 0;
  let batch = db.batch(); let ops = 0;
  const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; } };
  const used = new Set<string>();
  for (const [name, commune, phone, hint] of UNPPCI_ROSTER) {
    const key = matchKey(name);
    const rivals = communesOfName.get(key) || [commune];
    // Une fiche existante correspond si : même commune déjà connue, ou (sans commune connue) position plus proche de cette commune que des autres du même nom.
    const doc = (existing.get(key) || []).find((d: any) => {
      if (used.has(d.id)) return false;
      const e = d.data();
      if (e.commune) return e.commune === commune;
      const hasPos = typeof e.lat === "number" && typeof e.lng === "number";
      // Même nom mais position loin de la commune : c'est une autre pharmacie (ou une erreur), on ne l'étiquette pas.
      if (hasPos && COMMUNE_CENTERS[commune] && km(e.lat, e.lng, COMMUNE_CENTERS[commune][0], COMMUNE_CENTERS[commune][1]) > 15) return false;
      if (rivals.length <= 1) return true;
      if (hasPos) {
        const best = rivals.map((c) => ({ c, d: COMMUNE_CENTERS[c] ? km(e.lat, e.lng, COMMUNE_CENTERS[c][0], COMMUNE_CENTERS[c][1]) : 999 })).sort((a, b) => a.d - b.d)[0];
        return best?.c === commune;
      }
      return false; // nom ambigu et aucune position : on ne devine pas
    });
    if (doc) {
      used.add(doc.id);
      const e = doc.data();
      const patch: any = {};
      if (!e.commune) patch.commune = commune;
      if (!e.phone && phone) patch.phone = phone;
      if (!e.address && hint) patch.address = hint;
      if (!Object.keys(patch).length) { unchanged++; continue; }
      batch.set(doc.ref, { ...patch, updatedAt: nowIso }, { merge: true }); ops++; updated++;
    } else {
      const p = sanitizeDirectoryInput({ cityId: "abidjan", category: "pharmacie", name, phone, address: hint, onDuty: false, active: true });
      if (!p.ok) { invalid++; continue; }
      const ref = db.collection(DIRECTORY_COLLECTION).doc();
      batch.set(ref, { ...p.value, commune, source: "unppci-2026-01", createdAt: nowIso, updatedAt: nowIso, updatedBy }); ops++; created++;
    }
    if (ops >= 400) await flush();
  }
  await flush();
  clearDirectoryCache();
  return { success: true as const, total: UNPPCI_ROSTER.length, created, updated, unchanged, invalid };
}

let running = false;

export function registerPharmacyRosterRoutes(app: express.Express, deps: PharmacyRosterDeps) {
  app.post("/api/admin/directory/pharmacy-roster-import", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    if (running) return res.status(409).json({ success: false, error: "Un import est déjà en cours, patiente." });
    running = true;
    try {
      return res.json(await importPharmacyRoster(db, f.uid || ""));
    } catch (e: any) {
      console.warn("[Import liste officielle pharmacies] échec :", e?.message || e);
      return res.status(502).json({ success: false, error: "Échec de l'enregistrement. Rien de dangereux n'a été modifié, réessaie." });
    } finally {
      running = false;
    }
  });

  // Le Fondateur pose une pharmacie sur la carte (la seule méthode vraiment précise).
  app.post("/api/admin/directory/:id/position", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
    if (!id || !Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ success: false, error: "Position invalide." });
    // Zone du District d'Abidjan et alentours (Bingerville, Anyama, Songon).
    if (lat < 5.1 || lat > 5.65 || lng < -4.4 || lng > -3.7) return res.status(400).json({ success: false, error: "Cette position est en dehors d'Abidjan." });
    try {
      const ref = db.collection(DIRECTORY_COLLECTION).doc(id);
      const doc = await ref.get();
      if (!doc.exists) return res.status(404).json({ success: false, error: "Fiche introuvable." });
      await ref.set({ lat, lng, geoSource: "manual", updatedAt: new Date().toISOString() }, { merge: true });
      clearDirectoryCache();
      return res.json({ success: true });
    } catch (e: any) {
      console.warn("[Position pharmacie] échec :", e?.message || e);
      return res.status(502).json({ success: false, error: "Échec de l'enregistrement, réessaie." });
    }
  });
}
