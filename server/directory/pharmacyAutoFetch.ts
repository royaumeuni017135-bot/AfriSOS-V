/**
 * Récupération automatique des pharmacies de garde (Abidjan) depuis des sources publiques en ligne,
 * avec repli (notification insistante au Fondateur) si la récupération échoue ou ne trouve rien
 * d'exploitable. Aucune donnée n'est jamais inventée : en cas d'échec, on ne touche pas aux fiches
 * existantes et on prévient le Fondateur pour qu'il mette à jour lui-même (écran de saisie rapide).
 *
 * Deux sites publics sont lus et recoupés (annuaireci.com et business.abidjan.net) : voir pharmacyDutySync.ts.
 * Fragilité assumée : ces sites n'ont pas d'API officielle ; un seuil minimum de pharmacies reconnues protège
 * la liste existante (rien n'est changé si la page est vide, bloquée ou méconnaissable).
 */

import { DIRECTORY_COLLECTION, clearDirectoryCache } from "./directoryRoutes";
import { syncDutyPharmacies } from "./pharmacyDutySync";
import { geocodeDutyPharmacies } from "./pharmacyGeocode";

export interface PharmacyAutoFetchDeps {
  getAdminDb: () => any;
  /** Doit envoyer une notification push/in-app au(x) Fondateur(s). */
  notifyFounder: (title: string, body: string, data?: any) => Promise<any>;
  /** Permet d'injecter un fetch de test ; sinon utilise le fetch global de Node. */
  fetchImpl?: typeof fetch;
}

const STATUS_DOC_ID = "pharmacyAutoFetchStatus";
const STATUS_COLLECTION = "systemStatus";

/** Point d'entrée appelé par la tâche planifiée (cron) côté serveur. */
export async function runPharmacyAutoFetch(deps: PharmacyAutoFetchDeps): Promise<{
  success: boolean;
  source?: string;
  rowsFound?: number;
  created?: number;
  updated?: number;
  cleared?: number;
  bothSources?: number;
  skipped?: string[];
  sourceErrors?: string[];
  dutyUntil?: string;
  error?: string;
}> {
  const db = deps.getAdminDb();
  if (!db) return { success: false, error: "Base de données indisponible." };
  const fetchImpl = deps.fetchImpl || fetch;

  // Les deux sites sont lus et recoupés (voir pharmacyDutySync.ts) ; si l'un échoue, l'autre suffit.
  let sync: Awaited<ReturnType<typeof syncDutyPharmacies>>;
  try {
    sync = await syncDutyPharmacies({ getAdminDb: deps.getAdminDb, fetchImpl, collection: DIRECTORY_COLLECTION, clearCache: clearDirectoryCache });
  } catch (e: any) {
    sync = { success: false, rowsFound: 0, source: "", bothSources: 0, created: 0, updated: 0, cleared: 0, skipped: [], dutyUntil: "", sourceErrors: [], error: `Erreur inattendue : ${e?.message || "inconnue"}` };
  }
  const lastError = sync.error || "";
  if (sync.success) {
    await db.collection(STATUS_COLLECTION).doc(STATUS_DOC_ID).set({
      lastSuccessAt: new Date().toISOString(),
      lastSource: sync.source,
      lastRowsFound: sync.rowsFound,
      lastBothSources: sync.bothSources,
      lastSkipped: sync.skipped,
      lastSourceErrors: sync.sourceErrors,
      lastDutyUntil: sync.dutyUntil,
    }, { merge: true });
    // Position sur la carte : recherche en arrière-plan (1 requête par seconde), le Fondateur est prévenu des échecs.
    void geocodeDutyPharmacies(deps, "abidjan").catch((e: any) => console.warn("[Pharmacies de garde] positions :", e?.message || e));
    return { success: true, source: sync.source, rowsFound: sync.rowsFound, created: sync.created, updated: sync.updated, cleared: sync.cleared, bothSources: sync.bothSources, skipped: sync.skipped, sourceErrors: sync.sourceErrors, dutyUntil: sync.dutyUntil };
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
