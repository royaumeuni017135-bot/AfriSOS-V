import { Incident } from '../types';
import { FOUNDER_TEST_INCIDENTS, INITIAL_INCIDENTS } from '../data/mockData';
import { processAndFilterIncidents } from '../services/IncidentExpirationService';
import { calculateInitialExpiresAt } from '../config/expirationConfig';
import { db, auth } from '../config/firebase';
import { collection, doc, setDoc, updateDoc, getDoc, deleteDoc, onSnapshot, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { NotificationRepository } from './NotificationRepository';
import { sanitizeForFirestore } from './PublicationRepository';
import { UserRepository } from './UserRepository';
import { getSafePublicAvatar, isFounderOrCofounder, generateStablePublicPseudo, isSimplePublicAvatarUrl, getPublicAuthorName, isCitizenPublicPseudo } from '../utils/publicIdentity';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';
import { stampAuthorPublicId } from '../services/PublicIdService';
import { explainWriteDenied, isPermissionDenied } from '../utils/writeDeniedExplainer';

// Version 2 de stockage local : rupture nette avec tout ancien cache qui contenait les mocks inc_101..inc_114
const INCIDENTS_FEED_PAGE = 50;
let incidentsFeedLimit = 100;
let lastIncidentsSnapshotSize = 0;
let incidentsFeedUnsubscribe: (() => void) | null = null;
const INCIDENTS_STORAGE_KEY_V2 = 'afrisos_incidents_v2';
const LEGACY_STORAGE_KEY_V1 = 'afrisos_incidents_v1';
const PENDING_SYNC_KEY = 'afrisos_pending_incidents_sync_v1';
const FOUNDER_DEMO_MODE_KEY = 'afrisos_founder_demo_mode_v1';
const DELETED_INCIDENTS_STORAGE_KEY_V1 = 'afrisos_deleted_incident_ids_v1';
const MAX_DELETED_INCIDENT_IDS = 200;

export function getDeletedIncidentIds(): Set<string> {
  try {
    if (typeof window === 'undefined') return new Set();
    const raw = localStorage.getItem(DELETED_INCIDENTS_STORAGE_KEY_V1);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

export function recordDeletedIncidentId(incidentId: string): void {
  try {
    if (typeof window === 'undefined' || !incidentId) return;
    const raw = localStorage.getItem(DELETED_INCIDENTS_STORAGE_KEY_V1);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list) ? list.filter(id => id !== incidentId) : [];
    filtered.push(incidentId);
    if (filtered.length > MAX_DELETED_INCIDENT_IDS) {
      filtered.splice(0, filtered.length - MAX_DELETED_INCIDENT_IDS);
    }
    localStorage.setItem(DELETED_INCIDENTS_STORAGE_KEY_V1, JSON.stringify(filtered));
  } catch (e) {
    console.warn('[IncidentRepository] Failed to record deleted incident id:', e);
  }
}

const lastIncidentCreationTimes = new Map<string, number>();
const INCIDENT_COOLDOWN_MS = 30 * 1000; // Cooldown anti-spam de 30 secondes

/**
 * Identifiants stricts de l'ensemble des incidents factices de démo / test codés en dur.
 */
export const MOCK_INCIDENT_IDS = new Set([
  'inc_101', 'inc_102', 'inc_103', 'inc_104', 'inc_105', 'inc_106', 'inc_107',
  'inc_108', 'inc_109', 'inc_110', 'inc_111', 'inc_112', 'inc_113', 'inc_114',
  'inc_latrille_1'
]);

/**
 * Titres connus du jeu de démonstration codé en dur pour éviter tout risque de fuite résiduelle.
 */
const KNOWN_MOCK_TITLES = [
  'carambolage léger',
  'pont de la riviéra 2',
  'entrepôt - zone industrielle',
  'panne de transformateur',
  'éboulement rocheux partiel',
  'agression à main armée',
  'nid de poule géant',
  'fuite de canalisation',
  'arbre tombé sur la chaussée',
  'affaissement de chaussée',
  'présence de fumée suspecte',
  'coupure d\'éclairage public',
  'inondation majeure',
  'collision motocycliste'
];

/**
 * Détermine infailliblement si un incident est une donnée de démonstration / simulation fictive.
 */
export function isMockIncident(incident: Incident | string | null | undefined): boolean {
  if (!incident) return false;

  // Si l'argument est un ID textuel direct
  if (typeof incident === 'string') {
    const idClean = incident.trim().toLowerCase();
    if (MOCK_INCIDENT_IDS.has(idClean)) return true;
    if (/^inc_1[0-9]{2}$/.test(idClean) || /^inc_test_/.test(idClean) || /^inc_demo_/.test(idClean)) return true;
    return false;
  }

  // Si l'argument est un objet Incident
  const id = (incident.id || '').trim().toLowerCase();
  if (id) {
    if (MOCK_INCIDENT_IDS.has(id)) return true;
    if (/^inc_1[0-9]{2}$/.test(id) || /^inc_test_/.test(id) || /^inc_demo_/.test(id)) return true;
  }

  // Drapeaux explicites
  if (incident.isDemo || incident.simulation) return true;

  // Un incident créé par un vrai utilisateur (authorId = un UID Firebase réel,
  // id au format inc_ suivi d'un horodatage à 13 chiffres, sans isDemo ni simulation)
  // ne subit JAMAIS les heuristiques sur le texte (titre / description).
  const authorId = (incident.authorId || '').trim();
  const isRealIncidentTimestampId = /^inc_\d{13}$/.test(id);
  const isRealFirebaseUid =
    /^[A-Za-z0-9]{20,36}$/.test(authorId) &&
    !/^(user_|usr_|sentinel_guest|guest|demo|mock|test)/i.test(authorId);
  if (isRealIncidentTimestampId && isRealFirebaseUid) {
    return false;
  }

  // Filtrage sémantique par titre et description (filet de sécurité absolu contre les résidus de test)
  const titleNorm = (incident.title || '').trim().toLowerCase();
  if (titleNorm) {
    if (
      titleNorm.startsWith('test') ||
      titleNorm.includes('test signalement') ||
      titleNorm.includes('test-signalement') ||
      titleNorm.includes('palmerale')
    ) {
      return true;
    }
    for (const mockPattern of KNOWN_MOCK_TITLES) {
      if (titleNorm.includes(mockPattern)) return true;
    }
  }

  const descNorm = (incident.description || (incident as any).caption || '').trim().toLowerCase();
  if (
    descNorm &&
    (descNorm.startsWith('test') ||
      descNorm.includes('test signalement') ||
      descNorm.includes('test-signalement') ||
      descNorm.includes('palmerale'))
  ) {
    return true;
  }

  return false;
}

type IncidentListener = (incidents: Incident[]) => void;
const listeners: Set<IncidentListener> = new Set();
let isFirestoreSubscribed = false;

function notifyListeners(incidents: Incident[]) {
  listeners.forEach(cb => {
    try {
      cb(incidents);
    } catch (e) {
      console.error('Error in Incident listener callback', e);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afrisos_incidents_updated', { detail: incidents }));
  }
}

export class IncidentRepository {
  /**
   * Vérifie si le mode démo a été explicitement activé par le Fondateur.
   * Par défaut = FAUX pour tous les utilisateurs (invités et connectés).
   */
  static isDemoMode(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      return localStorage.getItem(FOUNDER_DEMO_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  /**
   * Active ou désactive le mode démo (réservé aux tests manuels du Fondateur).
   * Lorsqu'il est désactivé, tout faux incident est immédiatement purgé du cache local.
   */
  static setDemoMode(active: boolean): void {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(FOUNDER_DEMO_MODE_KEY, active ? 'true' : 'false');
      }
      if (!active) {
        this.purgeMockIncidents();
      } else {
        // En mode démo explicite activé par le Fondateur : injection temporaire des données de test
        const current = this.getAll();
        const map = new Map<string, Incident>();
        FOUNDER_TEST_INCIDENTS.forEach(i => map.set(i.id, i));
        current.forEach(i => map.set(i.id, i));
        const merged = Array.from(map.values());
        if (typeof window !== 'undefined') {
          localStorage.setItem(INCIDENTS_STORAGE_KEY_V2, JSON.stringify(merged));
        }
        notifyListeners(merged);
        return;
      }
      notifyListeners(this.getAll());
    } catch (e) {
      console.error('Failed to set demo mode', e);
    }
  }

  /**
   * Purge radicalement tout incident de démonstration de tous les caches locaux existants (V1 et V2).
   */
  static purgeMockIncidents(): void {
    try {
      if (typeof window === 'undefined') return;
      // Nettoyage immédiat de l'ancien stockage V1
      localStorage.removeItem(LEGACY_STORAGE_KEY_V1);

      // Nettoyage du stockage V2
      const raw = localStorage.getItem(INCIDENTS_STORAGE_KEY_V2);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(i => !isMockIncident(i));
          localStorage.setItem(INCIDENTS_STORAGE_KEY_V2, JSON.stringify(cleaned));
        }
      }
    } catch (e) {
      console.error('Failed to purge mock incidents', e);
    }
  }

  /**
   * Purge dans Firestore les faux incidents de test s'ils y avaient été enregistrés par erreur.
   */
  static async purgeFirestoreMockData(): Promise<number> {
    if (!db) return 0;
    let deletedCount = 0;
    try {
      const col = collection(db, 'incidents');
      const snap = await getDocs(col);
      const deletePromises: Promise<void>[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Incident;
        const docId = docSnap.id;
        if (isMockIncident(data) || isMockIncident(docId)) {
          deletePromises.push(deleteDoc(doc(db, 'incidents', docId)));
          deletedCount++;
        }
      });
      await Promise.all(deletePromises);
    } catch (err) {
      console.warn('[IncidentRepository] Failed to purge Firestore mock data:', err);
    }
    return deletedCount;
  }

  /**
   * Récupère tous les incidents.
   * En conditions réelles d'utilisation (invités & connectés) : AUCUNE fausse donnée n'est JAMAIS renvoyée.
   * Si aucun incident réel n'existe, retourne un tableau strictement vide [].
   */
  static getAll(): Incident[] {
    try {
      const demoActive = this.isDemoMode();

      // Nettoyage proactif de l'ancien cache V1 s'il traîne encore dans le navigateur
      if (typeof window !== 'undefined' && localStorage.getItem(LEGACY_STORAGE_KEY_V1)) {
        localStorage.removeItem(LEGACY_STORAGE_KEY_V1);
      }

      const deletedIds = getDeletedIncidentIds();
      const raw = typeof window !== 'undefined' ? localStorage.getItem(INCIDENTS_STORAGE_KEY_V2) : null;
      let list: Incident[] = [];

      if (!raw) {
        // État par défaut pour tout utilisateur invité ou connecté : strictement vide !
        list = demoActive ? FOUNDER_TEST_INCIDENTS : [];
      } else {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Filtrage impératif : en mode réel, tout incident fictif est éliminé sans concession
          list = demoActive ? parsed : parsed.filter(i => !isMockIncident(i));
        }
      }

      if (deletedIds.size > 0) {
        list = list.filter(i => !deletedIds.has(i.id));
      }

      const mapped = list.map(inc => {
        if (!inc.expiresAt) {
          return {
            ...inc,
            expiresAt: calculateInitialExpiresAt(inc.createdAt, inc.type)
          };
        }
        return inc;
      });
      return this.normalizeAuthorAvatars(mapped);
    } catch {
      const deletedIds = getDeletedIncidentIds();
      const fallbackList = this.isDemoMode() ? FOUNDER_TEST_INCIDENTS.map(inc => ({
        ...inc,
        expiresAt: inc.expiresAt || calculateInitialExpiresAt(inc.createdAt, inc.type)
      })) : [];
      return deletedIds.size > 0 ? fallbackList.filter(i => !deletedIds.has(i.id)) : fallbackList;
    }
  }

  static getActive(): Incident[] {
    const all = this.getAll();
    const { activeIncidents } = processAndFilterIncidents(all);
    return activeIncidents;
  }

  static saveAll(incidents: Incident[]): void {
    try {
      const demoActive = this.isDemoMode();
      // En mode réel, on ne sauvegarde jamais de faux incidents dans le stockage persistant
      const cleanList = demoActive ? incidents : incidents.filter(i => !isMockIncident(i));
      if (typeof window !== 'undefined') {
        localStorage.setItem(INCIDENTS_STORAGE_KEY_V2, JSON.stringify(cleanList));
      }
      notifyListeners(cleanList);
    } catch (e) {
      console.error('Failed to save incidents repository', e);
    }
  }

  static add(incident: Incident): Incident[] {
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const currentAuthUid = auth?.currentUser?.uid;
    const effectiveAuthorId = currentAuthUid || incident.authorId || 'sentinel_guest';
    const authorKey = effectiveAuthorId;
    const now = Date.now();
    const lastTime = lastIncidentCreationTimes.get(authorKey);
    if (lastTime && (now - lastTime < INCIDENT_COOLDOWN_MS)) {
      const remainingSec = Math.ceil((INCIDENT_COOLDOWN_MS - (now - lastTime)) / 1000);
      throw new Error(`Merci de patienter ${remainingSec} seconde(s) avant d'émettre un nouveau signalement.`);
    }
    lastIncidentCreationTimes.set(authorKey, now);

    const nowIso = new Date().toISOString();
    
    // Anonymat strict : Seul le fondateur garde son nom réel.
    // Pour tout autre citoyen, authorName est forcé à authorPseudo.
    const isFounderUser = isFounderOrCofounder(incident.authorId || currentAuthUid || '');
    const authorPseudo = incident.authorPseudo || generateStablePublicPseudo(effectiveAuthorId, undefined, incident.authorName);
    const authorName = isFounderUser ? incident.authorName : authorPseudo;

    const finalIncident: Incident = stampAuthorPublicId({
      ...incident,
      authorId: effectiveAuthorId,
      authorName: authorName,
      authorPseudo: authorPseudo,
      authorAvatar: getSafePublicAvatar(incident as any, incident.authorAvatar),
      expiresAt: incident.expiresAt || calculateInitialExpiresAt(incident.createdAt || nowIso, incident.type)
    }, currentAuthUid);

    const all = this.getAll();
    const filtered = all.filter(i => i.id !== finalIncident.id);
    const updated = [finalIncident, ...filtered];
    this.saveAll(updated);

    // Asynchronously synchronize to Firestore if available
    if (db) {
      try {
        const incidentRef = doc(db, 'incidents', finalIncident.id);
        const cleanPayload = sanitizeForFirestore({
          ...finalIncident,
          authorId: effectiveAuthorId
        });
        setDoc(incidentRef, cleanPayload, { merge: true }).catch(err => {
          console.warn('[IncidentRepository] Firestore sync failed (relying on local storage & queueing retry):', err);
          this.handleSyncFailure(finalIncident);
        });
      } catch (err) {
        console.warn('[IncidentRepository] Firestore setDoc error:', err);
        this.handleSyncFailure(finalIncident);
      }
    }

    return updated;
  }

  /**
   * Synchronise un incident vers Firestore avec un délai maximal (45 secondes par défaut).
   * Sur réseau lent (~40 Ko/s) ou sans acquittement, bascule en file d'attente locale sans bloquer l'interface.
   */
  static async syncToFirestoreWithTimeout(
    incident: Incident,
    timeoutMs = 45000
  ): Promise<{ synced: boolean; timedOut: boolean; error?: string; denied?: boolean; deniedMessage?: string }> {
    if (!db) return { synced: false, timedOut: false };
    const currentAuthUid = auth?.currentUser?.uid;
    const effectiveAuthorId = currentAuthUid || incident.authorId || 'sentinel_guest';
    const incidentRef = doc(db, 'incidents', incident.id);
    const cleanPayload = sanitizeForFirestore({
      ...incident,
      authorId: effectiveAuthorId
    });

    let timer: any;
    const timeoutPromise = new Promise<{ synced: boolean; timedOut: boolean; error?: string; denied?: boolean; deniedMessage?: string }>((resolve) => {
      timer = setTimeout(() => {
        console.warn(`[IncidentRepository] Firestore sync a dépassé le délai maximal de ${timeoutMs}ms pour ${incident.id}`);
        this.handleSyncFailure(incident);
        resolve({ synced: false, timedOut: true });
      }, timeoutMs);
    });

    const writePromise = setDoc(incidentRef, cleanPayload, { merge: true })
      .then(() => {
        clearTimeout(timer);
        return { synced: true, timedOut: false };
      })
      .catch(async (err: any) => {
        clearTimeout(timer);
        console.warn(`[IncidentRepository] Erreur écriture Firestore pour ${incident.id}:`, err);
        if (isPermissionDenied(err)) {
          // Refus de droits : on explique la vraie cause (e-mail, pseudo, session) au lieu d'un message trompeur
          let message = '';
          try {
            const r = await explainWriteDenied(err);
            message = r.message;
            NotificationRepository.add({ title: 'Signalement non publié', message: r.message, type: 'system', iconName: 'AlertTriangle' });
          } catch { /* ignore */ }
          return { synced: false, timedOut: false, error: err?.message, denied: true, deniedMessage: message };
        }
        this.handleSyncFailure(incident);
        return { synced: false, timedOut: false, error: err?.message };
      });

    return Promise.race([writePromise, timeoutPromise]);
  }

  /**
   * Signalement refusé par le serveur : on retire la copie gardée sur ce téléphone (pour ne pas faire croire
   * qu'il est publié) et on libère le délai anti-spam pour que la personne puisse réessayer tout de suite.
   */
  static discardRefused(incidentId: string): void {
    try {
      this.saveAll(this.getAll().filter(i => i.id !== incidentId));
      const uid = auth?.currentUser?.uid;
      if (uid) lastIncidentCreationTimes.delete(uid);
    } catch (e) {
      console.error('Erreur discardRefused:', e);
    }
  }

  /**
   * Traite l'échec d'écriture Firestore de façon visible (jamais de faux succès silencieux)
   * et programme un réessai automatique dès le retour du réseau.
   */
  static handleSyncFailure(incident: Incident): void {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem(PENDING_SYNC_KEY) : null;
      const list: Incident[] = raw ? JSON.parse(raw) : [];
      if (!list.some(i => i.id === incident.id)) {
        list.push(incident);
        if (typeof window !== 'undefined') {
          localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(list));
        }
      }

      // Notification visible immédiate
      NotificationRepository.add({
        title: '⚠️ Synchronisation différée',
        message: 'Signalement enregistré sur ce téléphone seulement, réessai en cours...',
        type: 'system',
        iconName: 'Clock'
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_sync_status_updated', {
          detail: { 
            incidentId: incident.id, 
            status: 'LOCAL_ONLY', 
            message: 'Signalement enregistré sur ce téléphone seulement, réessai en cours' 
          }
        }));
      }

      this.scheduleRetry();
    } catch (e) {
      console.error('Erreur handleSyncFailure:', e);
    }
  }

  /**
   * Relance l'enregistrement vers Firestore des signalements restés en attente locale.
   */
  static async retryPendingSync(): Promise<void> {
    if (!db) return;
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem(PENDING_SYNC_KEY) : null;
      if (!raw) return;
      const list: Incident[] = JSON.parse(raw);
      if (!Array.isArray(list) || list.length === 0) return;

      const currentAuthUid = auth?.currentUser?.uid;
      const remaining: Incident[] = [];

      for (const inc of list) {
        try {
          const incidentRef = doc(db, 'incidents', inc.id);
          const cleanPayload = sanitizeForFirestore({
            ...inc,
            authorId: currentAuthUid || inc.authorId || 'sentinel_guest'
          });
          await setDoc(incidentRef, cleanPayload, { merge: true });
          console.log(`[IncidentRepository] Sync réessayée avec succès pour ${inc.id}`);
          NotificationRepository.add({
            title: '✅ Synchronisation confirmée',
            message: `Le signalement "${inc.title}" est désormais synchronisé avec les serveurs.`,
            type: 'system',
            iconName: 'Check'
          });
        } catch (err) {
          console.warn(`[IncidentRepository] Échec du réessai de synchronisation pour ${inc.id}:`, err);
          remaining.push(inc);
        }
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(remaining));
      }
    } catch (e) {
      console.error('Erreur retryPendingSync:', e);
    }
  }

  static scheduleRetry(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => { this.retryPendingSync(); }, { once: true });
    setTimeout(() => { this.retryPendingSync(); }, 12000);
  }

  static async update(incidentId: string, updates: Partial<Incident>, options?: { strict?: boolean; firestoreOmit?: string[] }): Promise<Incident[]> {
    const all = this.getAll();
    if (!assertEmailVerifiedForAction()) {
      if (options?.strict) {
        throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      }
      return all;
    }
    const updated = all.map(inc => inc.id === incidentId ? { ...inc, ...updates, updatedAt: new Date().toISOString() } : inc);
    this.saveAll(updated);

    if (db) {
      try {
        const incidentRef = doc(db, 'incidents', incidentId);
        const snap = await getDoc(incidentRef);
        if (snap.exists()) {
          const cleanUpdates: Record<string, any> = { ...updates, updatedAt: new Date().toISOString() };
          Object.keys(cleanUpdates).forEach(key => {
            if (cleanUpdates[key] === undefined) {
              delete cleanUpdates[key];
            }
          });
          // Champs gardés en local seulement (réservés au Fondateur côté serveur : les règles refuseraient tout l'envoi)
          (options?.firestoreOmit || []).forEach(key => { delete cleanUpdates[key]; });
          await updateDoc(incidentRef, cleanUpdates);
        }
      } catch (err: any) {
        if (options?.strict && err?.code !== 'not-found') {
          this.saveAll(all);   // annule la mise à jour locale : Firebase a refusé
          throw err;
        }
        if (err?.code !== 'not-found' && err?.code !== 'permission-denied') {
          console.warn('[IncidentRepository] Firestore update warning (mis à jour en local uniquement):', err?.message || err);
        }
      }
    }

    return updated;
  }

  /**
   * Supprime un signalement par son identifiant dans Firestore puis dans le cache local.
   * En cas d'échec Firestore, ne retire rien en local et renvoie une erreur explicite.
   */
  static async delete(incidentId: string): Promise<{ success: boolean; error?: string }> {
    if (!incidentId) {
      return { success: false, error: 'Identifiant de signalement manquant.' };
    }
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }

    if (db) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const incidentRef = doc(db, 'incidents', incidentId);
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            const timeoutErr: any = new Error('Timeout suppression Firestore (10s)');
            timeoutErr.code = 'delete-timeout';
            reject(timeoutErr);
          }, 10000);
        });
        await Promise.race([deleteDoc(incidentRef), timeoutPromise]);
      } catch (err: any) {
        console.warn('[IncidentRepository] Firestore delete error:', err);
        const code = String(err?.code || '').toLowerCase();
        const msg = String(err?.message || '').toLowerCase();
        if (code === 'delete-timeout') {
          return { success: false, error: 'Réseau indisponible, réessayez' };
        }
        if (
          code.includes('permission-denied') ||
          code.includes('unauthenticated') ||
          msg.includes('permission') ||
          msg.includes('insufficient permissions')
        ) {
          return { success: false, error: 'Suppression refusée' };
        }
        if (
          code.includes('unavailable') ||
          code.includes('network') ||
          code.includes('deadline-exceeded') ||
          msg.includes('offline') ||
          msg.includes('network') ||
          msg.includes('could not reach')
        ) {
          return { success: false, error: 'Réseau indisponible, réessayez' };
        }
        return { success: false, error: 'Suppression refusée ou réseau indisponible' };
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      }
    }

    // 1. Mémorise l'identifiant supprimé dans la liste locale anti-résurrection
    recordDeletedIncidentId(incidentId);

    // 2. Retire de la file d'envoi en attente (PENDING_SYNC_KEY)
    try {
      if (typeof window !== 'undefined') {
        const rawPending = localStorage.getItem(PENDING_SYNC_KEY);
        if (rawPending) {
          const pendingList: Incident[] = JSON.parse(rawPending);
          if (Array.isArray(pendingList)) {
            const updatedPending = pendingList.filter(i => i.id !== incidentId);
            localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(updatedPending));
          }
        }
      }
    } catch (e) {
      console.warn('[IncidentRepository] Erreur nettoyage file attente après suppression:', e);
    }

    // 3. Retire le signalement de la liste locale et prévient les écrans abonnés
    const list = this.getAll();
    const filtered = list.filter(i => i.id !== incidentId);
    this.saveAll(filtered);
    return { success: true };
  }

  static resetFirestoreSyncForTests(): void {
    isFirestoreSubscribed = false;
  }

  static subscribe(callback: IncidentListener): () => void {
    listeners.add(callback);
    this.initFirestoreSync();
    return () => {
      listeners.delete(callback);
    };
  }

  static getPendingSyncIncidents(): Incident[] {
    try {
      if (typeof window === 'undefined') return [];
      const raw = localStorage.getItem(PENDING_SYNC_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  /** Vrai s'il y a probablement d'autres signalements plus anciens à charger (« Voir plus »). */
  static canLoadMoreFeed(): boolean {
    return lastIncidentsSnapshotSize >= incidentsFeedLimit;
  }

  /** « Voir plus » : élargit la fenêtre d'écoute de 50 signalements et se réabonne. */
  static loadMoreFeed(): void {
    if (!db) return;
    incidentsFeedLimit += INCIDENTS_FEED_PAGE;
    try { incidentsFeedUnsubscribe?.(); } catch {}
    incidentsFeedUnsubscribe = null;
    isFirestoreSubscribed = false;
    this.initFirestoreSync();
  }

  static initFirestoreSync(): void {
    if (!db || isFirestoreSubscribed) return;
    try {
      isFirestoreSubscribed = true;
      this.retryPendingSync();
      // Allègement : seuls les signalements les plus récents sont écoutés (coût Firestore et vitesse)
      const incidentsCol = query(collection(db, 'incidents'), orderBy('createdAt', 'desc'), limit(incidentsFeedLimit));
      incidentsFeedUnsubscribe = onSnapshot(incidentsCol, (snapshot) => {
        lastIncidentsSnapshotSize = snapshot.size;
        const demoActive = this.isDemoMode();
        const deletedIds = getDeletedIncidentIds();
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isFromCache = Boolean(snapshot.metadata?.fromCache);

        // A.4: Sur docChanges de type 'removed', enregistrer l'ID et le retirer de tous les caches locaux
        if (snapshot.docChanges) {
          try {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'removed' && change.doc) {
                const removedId = change.doc.id;
                // Avec une fenêtre limitée, « removed » peut aussi signifier « sorti de la fenêtre récente ».
                // On ne marque comme supprimé que si le document n'existe vraiment plus dans Firestore.
                if (db) {
                  getDoc(doc(db, 'incidents', removedId)).then((checkSnap) => {
                    if (!checkSnap.exists()) {
                      recordDeletedIncidentId(removedId);
                    }
                  }).catch(() => {});
                }
                // Retirer de la file d'attente locale PENDING_SYNC_KEY
                try {
                  if (typeof window !== 'undefined') {
                    const rawPending = localStorage.getItem(PENDING_SYNC_KEY);
                    if (rawPending) {
                      const pendingList: Incident[] = JSON.parse(rawPending);
                      if (Array.isArray(pendingList)) {
                        const updatedPending = pendingList.filter(i => i.id !== removedId);
                        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(updatedPending));
                      }
                    }
                  }
                } catch (e) {
                  console.warn('[IncidentRepository] Erreur suppression incident des pendingSync:', e);
                }
              }
            });
          } catch (e) {
            console.warn('[IncidentRepository] Erreur lors du traitement de docChanges:', e);
          }
        }

        // A.3: Si snapshot.metadata.fromCache est vrai et l'appareil est hors ligne, ne rien supprimer
        if (isFromCache && isOffline) {
          const localIncidents = this.getAll();
          const map = new Map<string, Incident>();
          snapshot.forEach((docSnap) => {
            const docId = docSnap.id;
            if (deletedIds.has(docId)) return;
            const rawData = docSnap.data() as Incident;
            if (!rawData) return;
            const data: Incident = { ...rawData, id: rawData.id || docId };
            if (!deletedIds.has(data.id) && data.title && data.location) {
              if (demoActive || (!isMockIncident(data) && !isMockIncident(docId))) {
                map.set(data.id, data);
              }
            }
          });
          localIncidents.forEach((i) => {
            if (deletedIds.has(i.id)) return;
            if (demoActive || !isMockIncident(i)) {
              if (!map.has(i.id)) map.set(i.id, i);
            }
          });
          const mergedOffline = Array.from(map.values()).sort((a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          const normalizedOffline = this.normalizeAuthorAvatars(mergedOffline);
          if (typeof window !== 'undefined') {
            localStorage.setItem(INCIDENTS_STORAGE_KEY_V2, JSON.stringify(normalizedOffline));
          }
          notifyListeners(normalizedOffline);
          return;
        }

        // A.1 & A.2: Source de vérité = snapshot Firestore
        const firestoreIncidents: Incident[] = [];
        snapshot.forEach((docSnap) => {
          const docId = docSnap.id;
          if (deletedIds.has(docId)) return;
          const rawData = docSnap.data() as Incident;
          if (!rawData) return;
          const data: Incident = { ...rawData, id: rawData.id || docId };
          if (deletedIds.has(data.id)) return;

          if (data.title && data.location) {
            if (demoActive || (!isMockIncident(data) && !isMockIncident(docId))) {
              firestoreIncidents.push(data);
            }
          }
        });

        const pendingSyncList = this.getPendingSyncIncidents();
        const pendingSyncIds = new Set(pendingSyncList.map(i => i.id));

        const currentUid = auth?.currentUser?.uid || UserRepository.get()?.id;
        const nowMs = Date.now();
        const TWO_MINUTES_MS = 2 * 60 * 1000;

        const isRecentAuthorIncident = (inc: Incident): boolean => {
          if (!currentUid || inc.authorId !== currentUid) return false;
          const createdTime = new Date(inc.createdAt).getTime();
          return Number.isFinite(createdTime) && (nowMs - createdTime < TWO_MINUTES_MS);
        };

        const map = new Map<string, Incident>();

        // 1. Signalements issus du snapshot Firestore (Source de vérité)
        firestoreIncidents.forEach((inc) => {
          map.set(inc.id, inc);
        });

        // 2. Signalements locaux conservés uniquement sous conditions (a), (b), (c)
        const existingLocalIncidents = this.getAll();
        existingLocalIncidents.forEach((inc) => {
          if (deletedIds.has(inc.id)) return;
          if (map.has(inc.id)) return; // Déjà présent dans le snapshot

          const isPending = pendingSyncIds.has(inc.id);
          const isRecent = isRecentAuthorIncident(inc);
          const isDemo = demoActive && (isMockIncident(inc) || isMockIncident(inc.id));

          if (isPending || isRecent || isDemo) {
            map.set(inc.id, inc);
          }
        });

        const rawMerged = Array.from(map.values()).sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const merged = this.normalizeAuthorAvatars(rawMerged);

        const localUser = UserRepository.get();
        const isCurrentUserOfficial =
          Boolean(currentUid) &&
          (isFounderOrCofounder(currentUid) || (localUser && localUser.id === currentUid && isFounderOrCofounder(localUser)));
        if (db && currentUid && isCurrentUserOfficial) {
          const latestAvatar = merged.find(i => i.authorId === currentUid && isFounderOrCofounder(i))?.authorAvatar;
          if (latestAvatar && latestAvatar.startsWith('https://') && !latestAvatar.startsWith('data:') && !latestAvatar.includes('dicebear')) {
            firestoreIncidents.forEach((rawInc) => {
              if (rawInc.authorId === currentUid && isFounderOrCofounder(rawInc) && rawInc.authorAvatar !== latestAvatar) {
                updateDoc(doc(db, 'incidents', rawInc.id), { authorAvatar: latestAvatar }).catch(() => {});
              }
            });
          }
        }

        if (typeof window !== 'undefined') {
          localStorage.setItem(INCIDENTS_STORAGE_KEY_V2, JSON.stringify(merged));
        }
        notifyListeners(merged);
      }, (err) => {
        console.warn('[IncidentRepository] Firestore realtime listener warning:', err);
      });
    } catch (e) {
      console.warn('[IncidentRepository] Could not initialize Firestore sync:', e);
    }
  }

  static resetDemoData(): Incident[] {
    if (this.isDemoMode()) {
      this.saveAll(FOUNDER_TEST_INCIDENTS);
      return FOUNDER_TEST_INCIDENTS;
    } else {
      this.purgeMockIncidents();
      const clean = this.getAll();
      notifyListeners(clean);
      return clean;
    }
  }

  static normalizeAuthorAvatars(incidents: Incident[]): Incident[] {
    if (!Array.isArray(incidents) || incidents.length === 0) return incidents;
    const sorted = [...incidents].sort((a, b) =>
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    const latestByAuthor = new Map<string, string>();
    const latestCitizenAvatarByAuthor = new Map<string, string>();
    const latestCitizenNameByAuthor = new Map<string, string>();
    try {
      const localUser = UserRepository.get();
      if (localUser && localUser.id) {
        if (
          isFounderOrCofounder(localUser) &&
          localUser.avatar &&
          !localUser.avatar.includes('dicebear')
        ) {
          latestByAuthor.set(localUser.id, localUser.avatar);
        } else if (!isFounderOrCofounder(localUser)) {
          latestCitizenAvatarByAuthor.set(localUser.id, getSafePublicAvatar(localUser, localUser.publicAvatar));
          latestCitizenNameByAuthor.set(localUser.id, getPublicAuthorName(localUser));
        }
      }
    } catch {
      // ignore
    }
    for (const inc of sorted) {
      if (!inc.authorId || !inc.authorAvatar || !isFounderOrCofounder(inc)) continue;
      if (!latestByAuthor.has(inc.authorId) && !inc.authorAvatar.includes('dicebear') && !inc.authorAvatar.includes('googleusercontent.com')) {
        latestByAuthor.set(inc.authorId, inc.authorAvatar);
      }
    }
    for (const inc of sorted) {
      if (!inc.authorId || !inc.authorAvatar || !isFounderOrCofounder(inc)) continue;
      if (!latestByAuthor.has(inc.authorId) && !inc.authorAvatar.includes('dicebear')) {
        latestByAuthor.set(inc.authorId, inc.authorAvatar);
      }
    }
    for (const inc of sorted) {
      if (!inc.authorId || isFounderOrCofounder(inc)) continue;
      if (!latestCitizenAvatarByAuthor.has(inc.authorId) && inc.authorAvatar && isSimplePublicAvatarUrl(inc.authorAvatar)) {
        latestCitizenAvatarByAuthor.set(inc.authorId, inc.authorAvatar);
      }
      if (!latestCitizenNameByAuthor.has(inc.authorId)) {
        const candidateName = getPublicAuthorName(inc);
        if (candidateName && isCitizenPublicPseudo(candidateName)) {
          latestCitizenNameByAuthor.set(inc.authorId, candidateName);
        }
      }
    }
    return sorted.map((rawInc) => {
      const inc = (!isMockIncident(rawInc) && rawInc.confirmationsCount === 1 && rawInc.confirmerIds === undefined)
        ? { ...rawInc, confirmationsCount: 0, confirmerIds: [], contesterIds: rawInc.contesterIds || [] }
        : rawInc;
      if (isFounderOrCofounder(inc)) {
        if (inc.authorId && latestByAuthor.has(inc.authorId)) {
          const latestAvatar = latestByAuthor.get(inc.authorId)!;
          if (inc.authorAvatar !== latestAvatar) {
            return { ...inc, authorAvatar: latestAvatar };
          }
        }
        return inc;
      }
      // Citoyen ordinaire : anonymat strict + nouvel avatar public propagé à l'affichage sans modifier en ligne
      const safeCitizenAvatar =
        (inc.authorId && latestCitizenAvatarByAuthor.get(inc.authorId)) ||
        getSafePublicAvatar(inc as any, inc.authorAvatar);
      const safeCitizenName =
        (inc.authorId && latestCitizenNameByAuthor.get(inc.authorId)) ||
        getPublicAuthorName(inc);
      if (
        inc.authorAvatar !== safeCitizenAvatar ||
        inc.authorName !== safeCitizenName ||
        inc.authorPseudo !== safeCitizenName
      ) {
        return {
          ...inc,
          authorAvatar: safeCitizenAvatar,
          authorName: safeCitizenName,
          authorPseudo: safeCitizenName
        };
      }
      return inc;
    });
  }
}

// Nettoyage immédiat et inconditionnel à l'exécution
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY_V1);
    if (!IncidentRepository.isDemoMode()) {
      IncidentRepository.purgeMockIncidents();
    }
  } catch (e) {
    // ignore
  }
}
