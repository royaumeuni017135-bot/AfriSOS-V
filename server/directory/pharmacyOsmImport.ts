/**
 * Import de TOUTES les pharmacies d'Abidjan depuis OpenStreetMap (Overpass API, gratuit), à la demande du Fondateur.
 *
 * Règles de prudence :
 *  - on ne touche jamais à la garde (onDuty) ni aux données saisies par le Fondateur : une fiche déjà présente
 *    (même nom) ne reçoit que sa position et son téléphone s'ils lui manquent ;
 *  - une pharmacie sans nom dans OpenStreetMap est ignorée (jamais de nom inventé) ;
 *  - seules les positions situées dans Abidjan sont acceptées.
 */
import express from "express";
import { sanitizeDirectoryInput, normName, ABIDJAN_COMMUNES } from "../../src/shared/directory";
import { DIRECTORY_COLLECTION, clearDirectoryCache } from "./directoryRoutes";
import { insideAbidjan } from "./pharmacyGeocode";

export interface PharmacyOsmDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
  fetchImpl?: typeof fetch;
}

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const QUERY = '[out:json][timeout:50];(node["amenity"="pharmacy"](5.15,-4.30,5.60,-3.75);way["amenity"="pharmacy"](5.15,-4.30,5.60,-3.75););out center tags;';
const MAX_ITEMS = 900;

export interface OsmPharmacy { osmId: string; name: string; phone: string; address: string; lat: number; lng: number }

/** Transforme la réponse Overpass en liste propre (sans nom ou hors Abidjan : ignoré). */
export function parseOverpass(json: any): { items: OsmPharmacy[]; skippedNoName: number } {
  const items: OsmPharmacy[] = [];
  let skippedNoName = 0;
  const seen = new Set<string>();
  for (const el of Array.isArray(json?.elements) ? json.elements : []) {
    const t = el?.tags || {};
    const name = String(t.name || t["name:fr"] || "").replace(/\s+/g, " ").trim();
    const lat = Number(el?.lat ?? el?.center?.lat);
    const lng = Number(el?.lon ?? el?.center?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !insideAbidjan(lat, lng)) continue;
    if (name.length < 3) { skippedNoName++; continue; }
    const id = `${el.type}${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    const address = [street, t["addr:suburb"] || t["addr:neighbourhood"], t["addr:city"]].filter(Boolean).join(", ").slice(0, 160);
    const phone = String(t.phone || t["contact:phone"] || "").split(/[;,]/)[0].trim().slice(0, 40);
    items.push({ osmId: id, name: name.slice(0, 100), phone, address, lat, lng });
  }
  return { items, skippedNoName };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Interroge chaque serveur Overpass (2 essais chacun) : ils sont souvent surchargés (erreurs 429, 502, 504). */
async function fetchOverpass(fetchImpl: typeof fetch): Promise<any> {
  const errors: string[] = [];
  const t0 = Date.now();
  for (const url of ENDPOINTS) {
    const host = url.split("/")[2];
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (Date.now() - t0 > 55000) break; // reste sous la limite de temps d'une requête web
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 28000);
        const r = await fetchImpl(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "AfriSOS/1.0 (annuaire pharmacies; contact: afrisos.online)", Accept: "application/json" },
          body: "data=" + encodeURIComponent(QUERY),
          signal: ctrl.signal,
        } as any);
        clearTimeout(timer);
        if (r.ok) return await r.json();
        errors.push(`${host} : HTTP ${r.status}`);
        if (![429, 502, 503, 504].includes(r.status)) break; // erreur définitive pour ce serveur
      } catch (e: any) {
        errors.push(`${host} : ${e?.name === "AbortError" ? "trop lent" : String(e?.message || e).slice(0, 40)}`);
      }
      await sleep(2500);
    }
  }
  throw new Error(errors.slice(-3).join(" ; ") || "source indisponible");
}

export async function importAllPharmacies(db: any, fetchImpl: typeof fetch, updatedBy: string) {
  const json = await fetchOverpass(fetchImpl);
  const { items, skippedNoName } = parseOverpass(json);
  if (!items.length) return { success: false as const, error: "Aucune pharmacie trouvée dans la source." };
  const list = items.slice(0, MAX_ITEMS);
  // Toutes les pharmacies déjà saisies à Abidjan ou dans une de ses communes (évite les doublons).
  const cityOk = new Set<string>(["abidjan", ...ABIDJAN_COMMUNES.map((c) => c.id)]);
  const snap = await db.collection(DIRECTORY_COLLECTION).where("category", "==", "pharmacie").limit(4000).get();
  const existing = new Map<string, any[]>();
  snap.docs.forEach((d: any) => { const e = d.data(); if (cityOk.has(e.cityId)) { const k = normName(e.name); existing.set(k, [...(existing.get(k) || []), d]); } });
  const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const dLat = (bLat - aLat) * Math.PI / 180, dLon = (bLng - aLng) * Math.PI / 180;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };
  const nowIso = new Date().toISOString();
  let created = 0, updated = 0, unchanged = 0, invalid = 0;
  let batch = db.batch(); let ops = 0;
  const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; } };
  for (const it of list) {
    const key = normName(it.name);
    // Même nom : c'est la même pharmacie si la fiche n'a pas de position ou si elle est à moins de 300 m.
    const doc = (existing.get(key) || []).find((d: any) => {
      const e = d.data();
      return !(typeof e.lat === "number" && typeof e.lng === "number") || km(e.lat, e.lng, it.lat, it.lng) <= 0.3;
    });
    if (doc) {
      const e = doc.data();
      const patch: any = {};
      if (!(typeof e.lat === "number" && typeof e.lng === "number")) { patch.lat = it.lat; patch.lng = it.lng; }
      if (!e.phone && it.phone) patch.phone = it.phone;
      if (!e.address && it.address) patch.address = it.address;
      if (!Object.keys(patch).length) { unchanged++; continue; }
      batch.set(doc.ref, { ...patch, updatedAt: nowIso }, { merge: true }); ops++; updated++;
    } else {
      const p = sanitizeDirectoryInput({ cityId: "abidjan", category: "pharmacie", name: it.name, phone: it.phone, address: it.address, onDuty: false, active: true, lat: it.lat, lng: it.lng });
      if (!p.ok) { invalid++; continue; }
      const ref = db.collection(DIRECTORY_COLLECTION).doc();
      batch.set(ref, { ...p.value, source: "osm", osmId: it.osmId, createdAt: nowIso, updatedAt: nowIso, updatedBy }); ops++; created++;
      existing.set(key, [...(existing.get(key) || []), { ref, data: () => ({ lat: it.lat, lng: it.lng, phone: it.phone, address: it.address }) }]);
    }
    if (ops >= 400) await flush();
  }
  await flush();
  clearDirectoryCache();
  return { success: true as const, found: items.length, created, updated, unchanged, invalid, skippedNoName };
}

let running = false;
let lastRunAt = 0;

export function registerPharmacyOsmRoutes(app: express.Express, deps: PharmacyOsmDeps) {
  app.post("/api/admin/directory/pharmacy-osm-import", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    if (running) return res.status(409).json({ success: false, error: "Un import est déjà en cours, patiente." });
    if (Date.now() - lastRunAt < 60_000) return res.status(429).json({ success: false, error: "Attends une minute avant de relancer." });
    running = true;
    try {
      const r = await importAllPharmacies(db, deps.fetchImpl || fetch, f.uid || "");
      if (!r.success) return res.status(502).json(r);
      lastRunAt = Date.now();
      return res.json(r);
    } catch (e: any) {
      console.warn("[Import pharmacies OSM] échec :", e?.message || e);
      return res.status(502).json({ success: false, error: `Source OpenStreetMap saturée ou injoignable (${String(e?.message || "erreur").slice(0, 160)}). Réessaie dans quelques minutes.` });
    } finally {
      running = false;
    }
  });
}
