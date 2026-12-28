/**
 * Recherche automatique de la position GPS des pharmacies de garde (OpenStreetMap / Nominatim, gratuit).
 *
 * Règle de prudence : on n'enregistre une position QUE si le résultat est dans Abidjan ET correspond au nom
 * de la pharmacie. Sinon la fiche reste sans position (jamais de position inventée ou douteuse) et le Fondateur
 * est prévenu pour la saisir à la main. Une position trouvée est conservée : on ne la cherche qu'une fois.
 */

import { DIRECTORY_COLLECTION } from "./directoryRoutes";

export interface PharmacyGeocodeDeps {
  getAdminDb: () => any;
  notifyFounder: (title: string, body: string, data?: any) => Promise<any>;
  fetchImpl?: typeof fetch;
}

// Boîte autour d'Abidjan (ouest, nord, est, sud) : tout résultat hors de cette zone est refusé.
const ABIDJAN = { west: -4.30, north: 5.60, east: -3.75, south: 5.15 };
const MAX_PER_RUN = 80;
const DELAY_MS = 1100; // règle de Nominatim : 1 requête par seconde au maximum
const STATUS_COLLECTION = "systemStatus";
const STATUS_DOC_ID = "pharmacyGeocodeStatus";

const STOP_WORDS = new Set(["pharmacie", "pharmacies", "de", "du", "des", "la", "le", "les", "d", "l", "et", "sur", "en", "abidjan"]);

function norm(s: string): string {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** Mots importants du nom (ex. « Pharmacie de la Riviera 2 » → ["riviera", "2"]). */
export function significantTokens(name: string): string[] {
  return norm(name).split(" ").filter((t) => t && !STOP_WORDS.has(t));
}

export function insideAbidjan(lat: number, lng: number): boolean {
  return lat >= ABIDJAN.south && lat <= ABIDJAN.north && lng >= ABIDJAN.west && lng <= ABIDJAN.east;
}

/** Accepte ou refuse un résultat Nominatim pour une pharmacie donnée. */
export function acceptResult(name: string, r: any): { lat: number; lng: number } | null {
  const lat = Number(r?.lat);
  const lng = Number(r?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !insideAbidjan(lat, lng)) return null;
  const tokens = significantTokens(name);
  // Comparaison par mots entiers (« 2 » ne doit pas correspondre à « 12 » ni « Riviera 2 » à « Riviera 3 »).
  const words = new Set(norm(`${r?.name || ""} ${r?.display_name || ""}`).split(" "));
  const allMatch = tokens.length > 0 && tokens.every((t) => words.has(t));
  const isPharmacy = r?.type === "pharmacy" || r?.category === "pharmacy";
  // Tous les mots importants du nom doivent être retrouvés ; hors pharmacie reconnue par OSM, il en faut au moins 2.
  if (isPharmacy && allMatch) return { lat, lng };
  if (tokens.length >= 2 && allMatch) return { lat, lng };
  return null;
}

async function searchNominatim(q: string, fetchImpl: typeof fetch): Promise<any[]> {
  const params = new URLSearchParams({
    format: "jsonv2",
    limit: "5",
    countrycodes: "ci",
    viewbox: `${ABIDJAN.west},${ABIDJAN.north},${ABIDJAN.east},${ABIDJAN.south}`,
    bounded: "1",
    q,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetchImpl(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal: controller.signal,
      headers: { "User-Agent": "AfriSOS-PharmacyGeocoder/1.0 (afrisos.app@gmail.com)", "Accept-Language": "fr" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function geocodePharmacy(name: string, address: string, fetchImpl: typeof fetch, sleep: (ms: number) => Promise<void>): Promise<{ lat: number; lng: number } | null> {
  const queries = [
    `${name}, ${address}, Abidjan, Côte d'Ivoire`,
    `${name}, Abidjan, Côte d'Ivoire`,
  ].filter((q, i) => i === 0 ? Boolean(address) : true);
  for (let i = 0; i < queries.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const results = await searchNominatim(queries[i], fetchImpl);
    for (const r of results) {
      const ok = acceptResult(name, r);
      if (ok) return ok;
    }
  }
  return null;
}

/** Cherche la position des pharmacies de garde qui n'en ont pas encore, puis prévient le Fondateur des échecs. */
let geocodeRunning = false;
const RETRY_AFTER_MS = 7 * 24 * 3600 * 1000;

export async function geocodeDutyPharmacies(deps: PharmacyGeocodeDeps, cityId = "abidjan"): Promise<{ found: number; failed: string[] }> {
  const db = deps.getAdminDb();
  if (!db) return { found: 0, failed: [] };
  // Une seule recherche à la fois (règle de 1 requête par seconde de Nominatim).
  if (geocodeRunning) return { found: 0, failed: [] };
  geocodeRunning = true;
  try {
    return await geocodeDutyPharmaciesInner(deps, db, cityId);
  } finally {
    geocodeRunning = false;
  }
}

async function geocodeDutyPharmaciesInner(deps: PharmacyGeocodeDeps, db: any, cityId: string): Promise<{ found: number; failed: string[] }> {
  const fetchImpl = deps.fetchImpl || fetch;
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const snap = await db.collection(DIRECTORY_COLLECTION).where("cityId", "==", cityId).get();
  const todo = snap.docs
    .filter((d: any) => {
      const e = d.data();
      const triedRecently = e.geoTriedAt && Date.now() - Date.parse(e.geoTriedAt) < RETRY_AFTER_MS;
      return e.category === "pharmacie" && e.active !== false && e.onDuty === true && !(typeof e.lat === "number" && typeof e.lng === "number") && !triedRecently;
    })
    .slice(0, MAX_PER_RUN);

  let found = 0;
  const failed: string[] = [];
  for (const d of todo) {
    const e = d.data();
    try {
      const pos = await geocodePharmacy(String(e.name || ""), String(e.address || ""), fetchImpl, sleep);
      if (pos) {
        await d.ref.set({ lat: pos.lat, lng: pos.lng, geoSource: "osm-auto", updatedAt: new Date().toISOString() }, { merge: true });
        found++;
      } else {
        failed.push(String(e.name || "?"));
        await d.ref.set({ geoTriedAt: new Date().toISOString() }, { merge: true });
      }
    } catch {
      failed.push(String(e.name || "?"));
    }
    await sleep(DELAY_MS);
  }

  await db.collection(STATUS_COLLECTION).doc(STATUS_DOC_ID).set({
    lastRunAt: new Date().toISOString(),
    checked: todo.length,
    found,
    failedCount: failed.length,
    failedNames: failed.slice(0, 40),
  }, { merge: true });

  if (failed.length > 0) {
    await deps.notifyFounder(
      "Pharmacies de garde : positions manquantes",
      `${failed.length} pharmacie(s) de garde n'ont pas pu être placées sur la carte. Elles restent visibles dans la liste. Saisis leur position à la main : Fondateur → Annuaire → Modifier.`,
      { type: "PHARMACY_GEOCODE_PARTIAL", failed: failed.slice(0, 10) }
    );
  }
  return { found, failed };
}
