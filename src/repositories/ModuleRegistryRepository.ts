import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  onSnapshot, 
  Unsubscribe 
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { isSupremeFounder } from '../config/founder';
import { SystemModuleConfig, ModuleStatus } from '../types/moduleRegistry';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { AuditLogRepository } from './AuditLogRepository';

const COLLECTION_NAME = 'systemModules';

// Memory cache for synchronous lookups
let inMemoryModules: Record<string, SystemModuleConfig> = {};

// Initialize in-memory cache with canonical defaults
CANONICAL_DEFAULT_MODULES.forEach(mod => {
  inMemoryModules[mod.id] = { ...mod };
});

export class ModuleRegistryRepository {
  /**
   * Get all modules from memory cache
   */
  static getModulesFromCache(): Record<string, SystemModuleConfig> {
    return { ...inMemoryModules };
  }

  /**
   * Get single module from cache
   */
  static getModuleFromCache(id: string): SystemModuleConfig | undefined {
    return inMemoryModules[id] ? { ...inMemoryModules[id] } : undefined;
  }

  /**
   * Listen to real-time changes in Firestore collection
   */
  static subscribeModules(
    onUpdate: (modules: Record<string, SystemModuleConfig>) => void,
    onError?: (error: any) => void
  ): Unsubscribe {
    if (!db) {
      console.warn('[ModuleRegistry] Firestore not initialized, using default canonical modules.');
      onUpdate({ ...inMemoryModules });
      return () => {};
    }

    try {
      const colRef = collection(db, COLLECTION_NAME);
      const unsubscribe = onSnapshot(
        colRef,
        (snapshot) => {
          if (snapshot.empty) {
            // Firestore collection is currently empty: initialize defaults into memory
            console.log('[ModuleRegistry] No custom configs in Firestore yet, using defaults.');
            onUpdate({ ...inMemoryModules });
            return;
          }

          const remoteConfigs: Record<string, Partial<SystemModuleConfig>> = {};
          snapshot.forEach((docSnap) => {
            remoteConfigs[docSnap.id] = docSnap.data() as Partial<SystemModuleConfig>;
          });

          // Copie ponctuelle : si support_chat_link existe mais pas support_chat, migrer une seule fois sans écraser
          if (remoteConfigs['support_chat_link'] && !remoteConfigs['support_chat']) {
            const legacy = remoteConfigs['support_chat_link'];
            remoteConfigs['support_chat'] = {
              ...legacy,
              id: 'support_chat'
            };
            delete remoteConfigs['support_chat'].parentId;

            // Persistance vers Firestore sans écraser (uniquement pour un fondateur)
            if (isSupremeFounder()) {
              try {
                setDoc(doc(db, COLLECTION_NAME, 'support_chat'), {
                  ...remoteConfigs['support_chat'],
                  migratedFrom: 'support_chat_link',
                  updatedAt: new Date().toISOString()
                }, { merge: true }).catch(() => {});
              } catch {
                // Ignore
              }
            }
          }

          // Merge canonical modules with Firestore overrides to ensure new code modules are always present
          const merged: Record<string, SystemModuleConfig> = {};
          CANONICAL_DEFAULT_MODULES.forEach(defMod => {
            if (remoteConfigs[defMod.id]) {
              merged[defMod.id] = {
                ...defMod,
                ...remoteConfigs[defMod.id],
                id: defMod.id // ensure ID consistency
              };
              if (defMod.id === 'support_chat') {
                delete merged[defMod.id].parentId;
              }
            } else {
              merged[defMod.id] = { ...defMod };
            }
          });

          // Also include any remote custom modules
          Object.keys(remoteConfigs).forEach(id => {
            if (!merged[id]) {
              merged[id] = remoteConfigs[id] as SystemModuleConfig;
            }
          });

          inMemoryModules = merged;
          onUpdate(merged);
        },
        (error) => {
          console.warn('[ModuleRegistry] Realtime sync error (falling back to cache):', error);
          if (onError) onError(error);
          onUpdate({ ...inMemoryModules });
        }
      );

      return unsubscribe;
    } catch (err) {
      console.warn('[ModuleRegistry] Failed to attach realtime listener:', err);
      onUpdate({ ...inMemoryModules });
      return () => {};
    }
  }

  /**
   * Save / update a module configuration in Firestore
   */
  static async saveModuleConfig(
    moduleId: string, 
    config: Partial<SystemModuleConfig>, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<boolean> {
    const existing = inMemoryModules[moduleId] || 
      CANONICAL_DEFAULT_MODULES.find(m => m.id === moduleId) || 
      ({ id: moduleId } as SystemModuleConfig);

    const updatedConfig: SystemModuleConfig = {
      ...existing,
      ...config,
      id: moduleId,
      updatedAt: new Date().toISOString(),
      updatedBy: founderEmail
    };

    // Update in-memory immediately for ultra-responsive UI
    const prevStatus = existing.status;
    const newStatus = updatedConfig.status;
    inMemoryModules[moduleId] = updatedConfig;

    // Log to Audit trail
    try {
      await AuditLogRepository.logDeploymentAction({
        targetType: 'MODULE',
        targetId: moduleId,
        targetName: updatedConfig.name || moduleId,
        action: prevStatus !== newStatus ? `Changement de statut (${prevStatus} -> ${newStatus})` : 'Mise à jour configuration module',
        previousValue: { status: prevStatus, showInNav: existing.showInNav, showInDrawer: existing.showInDrawer },
        newValue: { status: newStatus, showInNav: updatedConfig.showInNav, showInDrawer: updatedConfig.showInDrawer },
        founderEmail
      });
    } catch (auditErr) {
      console.warn('[ModuleRegistry] Audit logging error:', auditErr);
    }

    if (!db) {
      console.warn('[ModuleRegistry] Firestore db unavailable, updated local memory only.');
      return true;
    }

    try {
      const docRef = doc(db, COLLECTION_NAME, moduleId);
      await setDoc(docRef, updatedConfig, { merge: true });
      return true;
    } catch (err) {
      console.error(`[ModuleRegistry] Failed to save module ${moduleId} to Firestore:`, err);
      throw err;
    }
  }

  /**
   * Update module status directly
   */
  static async setModuleStatus(
    moduleId: string, 
    status: ModuleStatus, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<boolean> {
    return this.saveModuleConfig(moduleId, { status }, founderEmail);
  }

  /**
   * Reset single module to canonical default
   */
  static async resetModuleToDefault(
    moduleId: string, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<boolean> {
    const defaultMod = CANONICAL_DEFAULT_MODULES.find(m => m.id === moduleId);
    if (!defaultMod) return false;
    return this.saveModuleConfig(moduleId, defaultMod, founderEmail);
  }

  /**
   * Reset all modules to canonical defaults
   */
  static async resetAllToDefaults(founderEmail: string = 'SUPREME_FOUNDER'): Promise<boolean> {
    const promises = CANONICAL_DEFAULT_MODULES.map(defMod => 
      this.saveModuleConfig(defMod.id, defMod, founderEmail)
    );
    await Promise.all(promises);
    return true;
  }
}
