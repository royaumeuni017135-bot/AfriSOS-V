/**
 * Récupération automatique des pharmacies de garde (Abidjan) depuis des sources publiques en ligne,
 * avec repli (notification insistante au Fondateur) si la récupération échoue ou ne trouve rien
 * d'exploitable. Aucune donnée n'est jamais inventée : en cas d'échec, on ne touche pas aux fiches
 * existantes et on prévient le Fondateur pour qu'il mette à jour lui-même (écran de saisie rapide).
 *
 * Fragilité assumée : ces sites n'ont pas d'API officielle. L'extraction se base sur le texte visible
 * de la page (pas sur des classes CSS précises, qui changent souvent), avec un seuil minimum de fiches
 * trouvées avant d'accepter le résultat — par sécurité plutôt que d'écraser la liste avec du bruit.
 */

import { applyDirectoryBulk, DIRECTORY_COLLECTION } from "./directoryRoutes";
import { geocodeDutyPharmacies } from "./pharmacyGeocode";

export interface PharmacyAutoFetchDeps {
  getAdminDb: () => any;
  /** Doit envoyer une notification push/in-app au(x) Fondateur(s). */
  notifyFounder: (title: string, body: string, data?: any) => Promise<any>;
  /** Permet d'injecter un fetch de test ; sinon utilise le fetch global de Node. */
  fetchImpl?: typeof fetch;
}

export interface PharmacySource {
  label: string;
  url: string;
  cityId: string;
}

// Sources publiques connues (texte visible de la page, pas d'API officielle disponible).
export const PHARMACY_AUTO_FETCH_SOURCES: PharmacySource[] = [
  { label: "annuaireci.com", url: "https://annuaireci.com/pharmacies-de-garde/abidjan/", cityId: "abidjan" },
  { label: "business.abidjan.net", url: "https://business.abidjan.net/pharmacies-de-garde", cityId: "abidjan" },
];

// En dessous de ce nombre de fiches reconnues, on considère l'extraction comme un échec
// (page vide, structure du site changée, blocage réseau…) plutôt que d'enregistrer une liste suspecte.
const MIN_ACCEPTABLE_ROWS = 5;

const STATUS_DOC_ID = "pharmacyAutoFetchStatus";
const STATUS_COLLECTION = "systemStatus";

const NOISE_LINES = new Set(["call", "appeler", "itinéraire", "itineraire", "pharmacies", "pharmacie"]);

/**
 * Une ligne « numéro de téléphone » : uniquement des chiffres/+/espaces/./-// (ex. "05 44 29 29 69",
 * ou deux numéros séparés par « / »), avec assez de chiffres pour être un vrai numéro ivoirien.
 */
function looksLikePhoneLine(line: string): boolean {
  if (!/^[\d+\s./-]+$/.test(line)) return false;
  const digits = line.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 24;
}

function stripHtmlToLines(html: string): string[] {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  const withBreaks = withoutScripts
    .replace(/<\/(p|div|li|tr|br|h[1-6])\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const text = withBreaks
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&eacute;/gi, "é")
    .replace(/&egrave;/gi, "è")
    .replace(/&agrave;/gi, "à")
    .replace(/&ccedil;/gi, "ç")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export interface ExtractedPharmacyRow {
  name: string;
  phone: string;
  address: string;
}

/**
 * Repère, dans les lignes de texte visibles d'une page, les entrées « Pharmacie … » suivies
 * (dans les quelques lignes qui suivent) d'un numéro de téléphone. Fonctionne quel que soit le site,
 * tant que le nom contient le mot « pharmacie » et qu'un numéro apparaît à proximité — ce qui est le
 * cas sur les annuaires consultés.
 */
export function extractPharmacyRows(lines: string[]): ExtractedPharmacyRow[] {
  const rows: ExtractedPharmacyRow[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 90 || line.length < 4) continue;
    if (!/pharmacie/i.test(line)) continue;
    if (/^pharmacies?$/i.test(line)) continue; // lien de rubrique générique, pas un nom

    const addressParts: string[] = [];
    let phone: string | null = null;
    for (let j = i + 1; j <= Math.min(i + 5, lines.length - 1); j++) {
      const candidate = lines[j];
      if (NOISE_LINES.has(candidate.toLowerCase())) continue;
      if (looksLikePhoneLine(candidate)) { phone = candidate.trim(); break; }
      if (/pharmacie/i.test(candidate)) break; // on a atteint l'entrée suivante sans trouver de numéro
      addressParts.push(candidate);
    }
    if (!phone) continue;

    const name = line.replace(/^pharmacie\s*:?\s*/i, (m) => m).trim().slice(0, 100);
    const key = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ name, phone, address: addressParts.join(", ").slice(0, 160) });
  }
  return rows;
}

async function fetchSource(source: PharmacySource, fetchImpl: typeof fetch): Promise<ExtractedPharmacyRow[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetchImpl(source.url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AfriSOS-PharmacyUpdate/1.0)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const lines = stripHtmlToLines(html);
    return extractPharmacyRows(lines);
  } finally {
    clearTimeout(timeout);
  }
}

/** Point d'entrée appelé par la tâche planifiée (cron) côté serveur. */
export async function runPharmacyAutoFetch(deps: PharmacyAutoFetchDeps): Promise<{
  success: boolean;
  source?: string;
  rowsFound?: number;
  created?: number;
  updated?: number;
  cleared?: number;
  error?: string;
}> {
  const db = deps.getAdminDb();
  if (!db) return { success: false, error: "Base de données indisponible." };
  const fetchImpl = deps.fetchImpl || fetch;
  const today = new Date().toISOString().slice(0, 10);

  let lastError = "";
  for (const source of PHARMACY_AUTO_FETCH_SOURCES) {
    try {
      const rows = await fetchSource(source, fetchImpl);
      if (rows.length < MIN_ACCEPTABLE_ROWS) {
        lastError = `${source.label} : seulement ${rows.length} fiche(s) reconnue(s) (page probablement changée ou vide).`;
        continue;
      }
      const result = await applyDirectoryBulk(db, {
        cityId: source.cityId,
        category: "pharmacie",
        onDuty: true,
        dutyUntil: today,
        replaceDuty: true,
        rows,
        updatedBy: "auto-fetch",
      });
      if (result.success === false) { lastError = `${source.label} : ${result.error}`; continue; }
      await db.collection(STATUS_COLLECTION).doc(STATUS_DOC_ID).set({
        lastSuccessAt: new Date().toISOString(),
        lastSource: source.label,
        lastRowsFound: rows.length,
      }, { merge: true });
      // Position sur la carte : recherche en arrière-plan (1 requête par seconde), le Fondateur est prévenu des échecs.
      void geocodeDutyPharmacies(deps, source.cityId).catch((e: any) => console.warn("[Pharmacies de garde] positions :", e?.message || e));
      return { success: true, source: source.label, rowsFound: rows.length, ...result };
    } catch (err: any) {
      lastError = `${source.label} : ${err?.message || "échec de récupération"}`;
    }
  }

  // Toutes les sources ont échoué : on ne touche à rien, on prévient le Fondateur.
  await db.collection(STATUS_COLLECTION).doc(STATUS_DOC_ID).set({
    lastFailureAt: new Date().toISOString(),
    lastError,
  }, { merge: true });
  await deps.notifyFounder(
    "Pharmacies de garde : mise à jour auto échouée",
    "La récupération automatique n'a pas pu mettre à jour la liste aujourd'hui. Mets-la à jour toi-même dans Fondateur → Annuaire (saisie rapide).",
    { type: "PHARMACY_AUTO_FETCH_FAILED", error: lastError }
  );
  // Même sans nouvelle liste, on complète les positions des pharmacies de garde déjà enregistrées.
  void geocodeDutyPharmacies(deps).catch((e: any) => console.warn("[Pharmacies de garde] positions :", e?.message || e));
  return { success: false, error: lastError };
}

/**
 * Vérifie si une liste « de garde » valide existe toujours pour aujourd'hui, indépendamment de la
 * dernière tentative de récupération. Sert de deuxième filet (rappel insistant) : même si la récupération
 * automatique s'exécute sans erreur technique mais que la liste résultante est vide côté affichage citoyen
 * (ex. filtrage ultérieur), le Fondateur est quand même notifié.
 */
export async function checkPharmacyDutyCoverage(deps: PharmacyAutoFetchDeps, cityId = "abidjan"): Promise<void> {
  const db = deps.getAdminDb();
  if (!db) return;
  const today = new Date().toISOString().slice(0, 10);
  const snap = await db
    .collection(DIRECTORY_COLLECTION)
    .where("cityId", "==", cityId)
    .get();
  const onDutyToday = snap.docs.filter((d: any) => {
    const e = d.data();
    return e.category === "pharmacie" && e.active !== false && e.onDuty === true && (!e.dutyUntil || e.dutyUntil >= today);
  });
  if (onDutyToday.length === 0) {
    await deps.notifyFounder(
      "Pharmacies de garde : aucune liste affichée aujourd'hui",
      "Aucune pharmacie de garde n'est actuellement visible pour les citoyens. Mets la liste à jour dans Fondateur → Annuaire.",
      { type: "PHARMACY_DUTY_EMPTY" }
    );
  }
}
