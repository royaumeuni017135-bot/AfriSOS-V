import { Incident, ConfidenceStatus } from '../types';
import { INITIAL_INCIDENTS } from '../data/mockData';
import { processAndFilterIncidents } from '../services/IncidentExpirationService';
import { calculateInitialExpiresAt } from '../config/expirationConfig';
import { db, auth } from '../config/firebase';
import { collection, doc, setDoc, onSnapshot, getDocs } from 'firebase/firestore';

const INCIDENTS_STORAGE_KEY = 'afrisos_incidents_v1';
const DEMO_INIT_KEY = 'afrisos_demo_initialized_v1';
const lastIncidentCreationTimes = new Map<string, number>();
const INCIDENT_COOLDOWN_MS = 30 * 1000; // Cooldown anti-spam de 30 secondes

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
  static getAll(): Incident[] {
    try {
      const raw = localStorage.getItem(INCIDENTS_STORAGE_KEY);
      let list: Incident[] = [];
      if (!raw) {
        list = INITIAL_INCIDENTS;
        localStorage.setItem(DEMO_INIT_KEY, 'true');
      } else {
        list = JSON.parse(raw);
      }
      return list.map(inc => {
        if (!inc.expiresAt) {
          return {
            ...inc,
            expiresAt: calculateInitialExpiresAt(inc.createdAt, inc.type)
          };
        }
        return inc;
      });
    } catch {
      return INITIAL_INCIDENTS.map(inc => ({
        ...inc,
        expiresAt: inc.expiresAt || calculateInitialExpiresAt(inc.createdAt, inc.type)
      }));
    }
  }

  static getActive(): Incident[] {
    const all = this.getAll();
    const { activeIncidents } = processAndFilterIncidents(all);
    return activeIncidents;
  }

  static saveAll(incidents: Incident[]): void {
    try {
      localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(incidents));
      notifyListeners(incidents);
    } catch (e) {
      console.error('Failed to save incidents repository', e);
    }
  }

  static add(incident: Incident): Incident[] {
    const authorKey = incident.authorId || auth?.currentUser?.uid || 'guest';
    const now = Date.now();
    const lastTime = lastIncidentCreationTimes.get(authorKey);
    if (lastTime && (now - lastTime < INCIDENT_COOLDOWN_MS)) {
      const remainingSec = Math.ceil((INCIDENT_COOLDOWN_MS - (now - lastTime)) / 1000);
      throw new Error(`Merci de patienter ${remainingSec} seconde(s) avant d'émettre un nouveau signalement.`);
    }
    lastIncidentCreationTimes.set(authorKey, now);

    const nowIso = new Date().toISOString();
    const finalIncident: Incident = {
      ...incident,
      expiresAt: incident.expiresAt || calculateInitialExpiresAt(incident.createdAt || nowIso, incident.type)
    };

    const all = this.getAll();
    // Filter out if already exists by id
    const filtered = all.filter(i => i.id !== finalIncident.id);
    const updated = [finalIncident, ...filtered];
    this.saveAll(updated);

    // Asynchronously synchronize to Firestore if available
    if (db) {
      try {
        const incidentRef = doc(db, 'incidents', finalIncident.id);
        const cleanPayload: Record<string, any> = { ...finalIncident };
        // Remove undefined values for Firestore compatibility
        Object.keys(cleanPayload).forEach(key => {
          if (cleanPayload[key] === undefined) {
            delete cleanPayload[key];
          }
        });
        setDoc(incidentRef, cleanPayload, { merge: true }).catch(err => {
          console.warn('[IncidentRepository] Firestore sync failed (will rely on local storage):', err);
        });
      } catch (err) {
        console.warn('[IncidentRepository] Firestore setDoc error:', err);
      }
    }

    return updated;
  }

  static async update(incidentId: string, updates: Partial<Incident>): Promise<Incident[]> {
    const all = this.getAll();
    const original = [...all];
    const updated = all.map(inc => inc.id === incidentId ? { ...inc, ...updates, updatedAt: new Date().toISOString() } : inc);
    this.saveAll(updated);

    if (db) {
      try {
        const incidentRef = doc(db, 'incidents', incidentId);
        const cleanUpdates: Record<string, any> = { ...updates, updatedAt: new Date().toISOString() };
        Object.keys(cleanUpdates).forEach(key => {
          if (cleanUpdates[key] === undefined) {
            delete cleanUpdates[key];
          }
        });
        await setDoc(incidentRef, cleanUpdates, { merge: true });
      } catch (err) {
        console.error('[IncidentRepository] Firestore update failed, rolling back local cache:', err);
        this.saveAll(original);
        throw err;
      }
    }

    return updated;
  }

  static subscribe(callback: IncidentListener): () => void {
    listeners.add(callback);
    this.initFirestoreSync();
    return () => {
      listeners.delete(callback);
    };
  }

  static initFirestoreSync(): void {
    if (!db || isFirestoreSubscribed) return;
    try {
      isFirestoreSubscribed = true;
      const incidentsCol = collection(db, 'incidents');
      onSnapshot(incidentsCol, (snapshot) => {
        if (!snapshot.empty) {
          const firestoreIncidents: Incident[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as Incident;
            if (data && data.id && data.title && data.location) {
              firestoreIncidents.push(data);
            }
          });

          if (firestoreIncidents.length > 0) {
            const localIncidents = this.getAll();
            const map = new Map<string, Incident>();
            // Add local first
            localIncidents.forEach(i => map.set(i.id, i));
            // Overwrite/merge with Firestore (Firestore being source of truth for synced docs)
            firestoreIncidents.forEach(i => map.set(i.id, i));
            const merged = Array.from(map.values()).sort((a, b) => 
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(merged));
            notifyListeners(merged);
          }
        }
      }, (err) => {
        console.warn('[IncidentRepository] Firestore realtime listener warning:', err);
      });
    } catch (e) {
      console.warn('[IncidentRepository] Could not initialize Firestore sync:', e);
    }
  }

  static resetDemoData(): Incident[] {
    this.saveAll(INITIAL_INCIDENTS);
    return INITIAL_INCIDENTS;
  }
}

