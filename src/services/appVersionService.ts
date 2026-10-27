import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  query, 
  orderBy, 
  onSnapshot, 
  Unsubscribe 
} from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import { 
  ComponentVersionInfo, 
  VersionHistoryEntry, 
  INITIAL_COMPONENT_VERSIONS,
  APP_VERSION,
  FOUNDER_VERSION,
  SERVER_VERSION
} from '../config/appVersion';
import { AuditLogRepository } from '../repositories/AuditLogRepository';
import { FounderSandboxService } from '../utils/founderSandbox';

import { onAuthStateChanged } from 'firebase/auth';

const REGISTRY_COLLECTION = 'appVersionRegistry';
const PUBLIC_CONFIG_STORAGE_KEY = 'afrisos_cached_app_version';

export interface AppPublicConfigVersion {
  currentVersion: string;
  minRequiredVersion?: string;
  buildTime?: string;
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

let inMemoryPublicVersion: AppPublicConfigVersion | null = null;

/**
 * Découpe une chaîne SemVer en [majeur, mineur, correctif]
 */
export function parseSemver(v: string): [number, number, number] {
  if (!v || typeof v !== 'string') return [0, 0, 0];
  const clean = v.replace(/^v/i, '').trim();
  const match = clean.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return [0, 0, 0];
  return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
}

/**
 * Compare deux versions SemVer. Retourne true si remoteVer est strictement plus récent que localVer.
 */
export function isNewerVersion(remoteVer: string, localVer: string): boolean {
  if (!remoteVer || !localVer) return false;
  const [rMaj, rMin, rPat] = parseSemver(remoteVer);
  const [lMaj, lMin, lPat] = parseSemver(localVer);
  if (rMaj !== lMaj) return rMaj > lMaj;
  if (rMin !== lMin) return rMin > lMin;
  return rPat > lPat;
}

/**
 * Validation SemVer standardisée
 * Format: MAJOR.MINOR.PATCH(-prerelease)?
 */
export function isValidSemver(v: string): boolean {
  if (!v || typeof v !== 'string') return false;
  const semverRegex = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
  return semverRegex.test(v.trim());
}

/**
 * Récupère la version actuellement déployée dans le code pour un composant donné
 */
export function getDeployedCodeVersion(componentId: string): string | null {
  switch (componentId) {
    case 'APP':
      return APP_VERSION;
    case 'FOUNDER':
      return FOUNDER_VERSION;
    case 'SERVER':
      return SERVER_VERSION;
    default:
      return null;
  }
}

export class AppVersionService {
  /**
   * Retourne la version publique actuellement en cache synchrone
   */
  static getCachedPublicAppVersion(): AppPublicConfigVersion | null {
    if (inMemoryPublicVersion) return inMemoryPublicVersion;
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(PUBLIC_CONFIG_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.currentVersion === 'string') {
            inMemoryPublicVersion = parsed;
            return parsed;
          }
        }
      } catch {
        // Ignorer les erreurs localStorage
      }
    }
    return null;
  }

  /**
   * Écoute en temps réel la configuration publique de version (document publicConfig/appVersion)
   * Accessible à TOUS (invités et connectés) via la règle de sécurité Firestore autorisée (lignes 603-608).
   */
  static subscribePublicAppVersion(
    callback: (config: AppPublicConfigVersion | null) => void
  ): Unsubscribe {
    if (!db) {
      callback(this.getCachedPublicAppVersion());
      return () => {};
    }

    try {
      const docRef = doc(db, 'publicConfig', 'appVersion');
      const unsub = onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AppPublicConfigVersion;
            inMemoryPublicVersion = data;
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(PUBLIC_CONFIG_STORAGE_KEY, JSON.stringify(data));
              } catch {
                // Quota storage
              }
            }
            callback(data);
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('[AppVersionService] Erreur lecture publicConfig/appVersion:', err);
          callback(this.getCachedPublicAppVersion());
        }
      );
      return unsub;
    } catch (e) {
      console.warn('[AppVersionService] Exception subscribePublicAppVersion:', e);
      callback(this.getCachedPublicAppVersion());
      return () => {};
    }
  }

  /**
   * Écoute en temps réel l'ensemble des composants du registre (Fondateur uniquement)
   */
  static subscribeRegistry(
    callback: (components: Record<string, ComponentVersionInfo>) => void
  ): Unsubscribe {
    if (!db || !auth) {
      callback({ ...INITIAL_COMPONENT_VERSIONS });
      return () => {};
    }

    let currentUnsub: Unsubscribe | null = null;

    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (currentUnsub) {
        currentUnsub();
        currentUnsub = null;
      }

      if (user && !user.isAnonymous && FounderSandboxService.isFounder(undefined, user)) {
        try {
          const colRef = collection(db, REGISTRY_COLLECTION);
          currentUnsub = onSnapshot(colRef, (snapshot) => {
            const merged: Record<string, ComponentVersionInfo> = { ...INITIAL_COMPONENT_VERSIONS };

            snapshot.forEach((docSnap) => {
              const data = docSnap.data() as Partial<ComponentVersionInfo>;
              if (data.id) {
                merged[data.id] = {
                  ...(merged[data.id] || INITIAL_COMPONENT_VERSIONS[data.id] || {
                    id: data.id,
                    name: data.name || data.id,
                    version: data.version || '0.0.0',
                    type: 'DEPLOYED_CODE',
                    description: '',
                    sourceFile: '',
                    releasedAt: new Date().toISOString(),
                    notes: ''
                  }),
                  ...data
                } as ComponentVersionInfo;
              }
            });

            callback(merged);
          }, () => {
            callback({ ...INITIAL_COMPONENT_VERSIONS });
          });
        } catch {
          callback({ ...INITIAL_COMPONENT_VERSIONS });
        }
      } else {
        callback({ ...INITIAL_COMPONENT_VERSIONS });
      }
    });

    return () => {
      if (currentUnsub) currentUnsub();
      authUnsub();
    };
  }

  /**
   * Écoute en temps réel l'historique d'un composant (Fondateur uniquement)
   */
  static subscribeComponentHistory(
    componentId: string,
    callback: (history: VersionHistoryEntry[]) => void
  ): Unsubscribe {
    if (!db || !auth) {
      callback([]);
      return () => {};
    }

    let currentUnsub: Unsubscribe | null = null;

    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (currentUnsub) {
        currentUnsub();
        currentUnsub = null;
      }

      if (user && !user.isAnonymous && FounderSandboxService.isFounder(undefined, user)) {
        try {
          const histCol = collection(db, REGISTRY_COLLECTION, componentId, 'history');
          const q = query(histCol, orderBy('date', 'desc'));

          currentUnsub = onSnapshot(q, (snapshot) => {
            const list: VersionHistoryEntry[] = [];
            snapshot.forEach((d) => {
              list.push({
                id: d.id,
                ...(d.data() as Omit<VersionHistoryEntry, 'id'>)
              });
            });
            callback(list);
          }, () => {
            callback([]);
          });
        } catch {
          callback([]);
        }
      } else {
        callback([]);
      }
    });

    return () => {
      if (currentUnsub) currentUnsub();
      authUnsub();
    };
  }

  /**
   * Publication d'une nouvelle version (Server-Authoritative avec repli sécurisé Firestore)
   */
  static async publishVersion(params: {
    componentId: string;
    name?: string;
    version: string;
    notes: string;
    founderEmail: string;
  }): Promise<{ success: boolean; error?: string }> {
    const { componentId, name, version, notes, founderEmail } = params;

    if (!componentId || !version.trim() || !notes.trim()) {
      return { success: false, error: 'Composant, version et notes obligatoires.' };
    }

    const trimmedVersion = version.trim();
    const trimmedNotes = notes.trim();
    const componentName = name || INITIAL_COMPONENT_VERSIONS[componentId]?.name || componentId;
    const now = new Date().toISOString();

    // 1. Tenter l'appel API serveur si un jeton est disponible
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (token) {
        const response = await fetch('/api/admin/versions/publish', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            componentId,
            name: componentName,
            version: trimmedVersion,
            notes: trimmedNotes
          })
        });

        if (response.ok) {
          const resData = await response.json();
          if (resData.success) {
            if (componentId === 'APP') {
              const pubData: AppPublicConfigVersion = {
                currentVersion: trimmedVersion,
                notes: trimmedNotes,
                updatedAt: now,
                updatedBy: founderEmail,
                buildTime: now
              };
              inMemoryPublicVersion = pubData;
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem(PUBLIC_CONFIG_STORAGE_KEY, JSON.stringify(pubData));
                } catch {}
              }
            }
            return { success: true };
          }
        }
      }
    } catch (apiErr) {
      console.warn('[AppVersionService] Server API unavailable, falling back to direct Firestore:', apiErr);
    }

    // 2. Écriture directe Firestore protégée par firestore.rules
    if (!db) {
      return { success: false, error: 'Base de données Firestore non initialisée.' };
    }

    try {
      const docRef = doc(db, REGISTRY_COLLECTION, componentId);
      await setDoc(docRef, {
        id: componentId,
        name: componentName,
        version: trimmedVersion,
        notes: trimmedNotes,
        releasedAt: now,
        updatedBy: founderEmail
      }, { merge: true });

      // Synchronisation vers publicConfig/appVersion (autorisée au fondateur par firestore.rules:603-608)
      if (componentId === 'APP') {
        const publicConfigRef = doc(db, 'publicConfig', 'appVersion');
        const pubData: AppPublicConfigVersion = {
          currentVersion: trimmedVersion,
          notes: trimmedNotes,
          updatedAt: now,
          updatedBy: founderEmail,
          buildTime: now
        };
        await setDoc(publicConfigRef, pubData, { merge: true });
        inMemoryPublicVersion = pubData;
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(PUBLIC_CONFIG_STORAGE_KEY, JSON.stringify(pubData));
          } catch {}
        }
      }

      // Historique dans la sous-collection
      const historyId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const histDocRef = doc(db, REGISTRY_COLLECTION, componentId, 'history', historyId);
      await setDoc(histDocRef, {
        id: historyId,
        version: trimmedVersion,
        notes: trimmedNotes,
        date: now,
        founderEmail
      });

      // Journal d'audit du déploiement
      await AuditLogRepository.logDeploymentAction({
        targetType: 'SYSTEM',
        targetId: componentId,
        targetName: componentName,
        action: `Publication nouvelle version ${trimmedVersion}`,
        previousValue: INITIAL_COMPONENT_VERSIONS[componentId]?.version || 'non définie',
        newValue: trimmedVersion,
        founderEmail,
        details: trimmedNotes
      });

      return { success: true };
    } catch (err: any) {
      console.error('[AppVersionService] Firestore write failed:', err);
      return { success: false, error: err.message || 'Erreur lors de la sauvegarde dans le registre.' };
    }
  }

  /**
   * Initialise les composants dans Firestore si inexistants
   */
  static async seedInitialRegistryIfEmpty(): Promise<void> {
    if (!db) return;
    try {
      const colRef = collection(db, REGISTRY_COLLECTION);
      const snap = await getDocs(colRef);
      if (snap.empty) {
        for (const [id, comp] of Object.entries(INITIAL_COMPONENT_VERSIONS)) {
          await setDoc(doc(db, REGISTRY_COLLECTION, id), comp, { merge: true });
        }
      }
    } catch (err) {
      console.warn('[AppVersionService] Seed registry notice:', err);
    }
  }
}
