/**
 * Pharmacies d'Abidjan depuis OpenStreetMap (Overpass API) : requête, serveurs et lecture de la réponse.
 * Partagé entre l'appli (qui interroge Overpass depuis le téléphone du Fondateur) et le serveur (qui vérifie et enregistre).
 */
export interface OsmPharmacy { osmId: string; name: string; phone: string; address: string; lat: number; lng: number }

export const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
export const OVERPASS_QUERY = '[out:json][timeout:50];(node["amenity"="pharmacy"](5.15,-4.30,5.60,-3.75);way["amenity"="pharmacy"](5.15,-4.30,5.60,-3.75););out center tags;';
export const OSM_MAX_ITEMS = 900;

export const insideAbidjanBox = (lat: number, lng: number) => lat >= 5.15 && lat <= 5.60 && lng >= -4.30 && lng <= -3.75;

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
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !insideAbidjanBox(lat, lng)) continue;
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

/** Revérifie une liste reçue du téléphone (le serveur ne fait jamais confiance aux données envoyées). */
export function sanitizeOsmItems(raw: any): OsmPharmacy[] {
  const out: OsmPharmacy[] = [];
  const seen = new Set<string>();
  for (const x of Array.isArray(raw) ? raw.slice(0, OSM_MAX_ITEMS * 2) : []) {
    const name = String(x?.name || "").replace(/\s+/g, " ").trim().slice(0, 100);
    const lat = Number(x?.lat), lng = Number(x?.lng);
    const osmId = String(x?.osmId || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 30);
    if (name.length < 3 || !osmId || seen.has(osmId) || !Number.isFinite(lat) || !Number.isFinite(lng) || !insideAbidjanBox(lat, lng)) continue;
    seen.add(osmId);
    out.push({ osmId, name, phone: String(x?.phone || "").slice(0, 40), address: String(x?.address || "").slice(0, 160), lat, lng });
    if (out.length >= OSM_MAX_ITEMS) break;
  }
  return out;
}
