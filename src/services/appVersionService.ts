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
