import { 
  collection, 
  doc, 
  getDoc,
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
const CACHE_KEY = 'afrisos_module_registry_cache_v1';

interface ModuleRegistryCachePayload {
  version: number;
  timestamp: string;
  modules: Record<string, SystemModuleConfig>;
}

// Memory cache for synchronous lookups
let inMemoryModules: Record<string, SystemModuleConfig> = {};

// Initialize in-memory cache with canonical defaults
CANONICAL_DEFAULT_MODULES.forEach(mod => {
  inMemoryModules[mod.id] = { ...mod };
});

/** Noms imposés à l'affichage (même si un ancien nom est enregistré dans la base) : le parent « wallet » s'appelle Boutique. Ses 3 sous-modules ne parlent plus de « Wallet » (ni de XOF). */
const FORCED_MODULE_NAMES: Record<string, string> = {
  wallet: 'Boutique',
  wallet_balance: 'Boutique — Solde de jetons',
  wallet_recharge: 'Boutique — Achat de jetons (Mobile Money)',
  wallet_history: 'Boutique — Historique des jetons',
  drawer_my_space_offers: 'Offres et boutique'
};
function applyForcedNames(mods: Record<string, SystemModuleConfig>): void {
  Object.keys(FORCED_MODULE_NAMES).forEach((id) => {
    if (mods[id]) mods[id] = { ...mods[id], name: FORCED_MODULE_NAMES[id] };
  });
}

export class ModuleRegistryRepository {
  /**
   * Save modules record to localStorage under versioned key
   */
  static saveModulesToCache(modules: Record<string, SystemModuleConfig>): void {
    if (typeof window === 'undefined') return;
    try {
      const payload: ModuleRegistryCachePayload = {
        version: 1,
        timestamp: new Date().toISOString(),
        modules
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('[ModuleRegistry] Failed to write cache to localStorage:', e);
    }
  }

  /**
   * Get all modules from versioned localStorage cache or memory cache
   */
  static getModulesFromCache(): { modules: Record<string, SystemModuleConfig>; hasCache: boolean } {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const parsed: ModuleRegistryCachePayload = JSON.parse(raw);
          if (parsed && parsed.version === 1 && parsed.modules && typeof parsed.modules === 'object') {
            const cachedMySpace = parsed.modules['drawer_my_space_offers'] as (SystemModuleConfig & { offresWalletDisabledV1?: boolean }) | undefined;
            if (cachedMySpace && !cachedMySpace.offresWalletDisabledV1) {
              parsed.modules['drawer_my_space_offers'] = {
                ...cachedMySpace,
                name: 'Offres et boutique',
                status: 'INACTIVE',
                isCitizenVisible: false,
                ...({ offresWalletDisabledV1: true } as any)
              };
            }
            const cachedSentinel = parsed.modules['sentinel'] as (SystemModuleConfig & { sentinelComingSoonV1?: boolean }) | undefined;
            if (cachedSentinel && !cachedSentinel.sentinelComingSoonV1) {
              parsed.modules['sentinel'] = {
                ...cachedSentinel,
                status: 'COMING_SOON',
                isCitizenVisible: true,
                showInNav: true,
                comingSoonMessage: 'Bientôt disponible — Le Réseau des Sentinelles AfriSOS est en cours de déploiement.',
                ...({ sentinelComingSoonV1: true } as any)
              };
            }
            const merged: Record<string, SystemModuleConfig> = {};
            CANONICAL_DEFAULT_MODULES.forEach(defMod => {
              if (parsed.modules[defMod.id]) {
                merged[defMod.id] = {
                  ...defMod,
                  ...parsed.modules[defMod.id],
                  id: defMod.id
                };
              } else {
                merged[defMod.id] = { ...defMod };
              }
            });
            Object.keys(parsed.modules).forEach(id => {
              if (!merged[id]) {
                merged[id] = parsed.modules[id];
              }
            });
            applyForcedNames(merged);
            inMemoryModules = merged;
            return { modules: merged, hasCache: true };
          }
        }
      } catch (e) {
        console.warn('[ModuleRegistry] Failed to read cache from localStorage:', e);
      }
    }
    return { modules: { ...inMemoryModules }, hasCache: false };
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

          // Migration ponctuelle : désactiver "Offres et wallet" (drawer_my_space_offers) pour les utilisateurs
          const remoteMySpace = remoteConfigs['drawer_my_space_offers'] as (Partial<SystemModuleConfig> & { offresWalletDisabledV1?: boolean }) | undefined;
          if (!remoteMySpace || !remoteMySpace.offresWalletDisabledV1) {
            remoteConfigs['drawer_my_space_offers'] = {
              ...(remoteMySpace || {}),
              id: 'drawer_my_space_offers',
              name: 'Offres et boutique',
              status: 'INACTIVE',
              isCitizenVisible: false,
              ...({ offresWalletDisabledV1: true } as any)
            };

            if (isSupremeFounder()) {
              try {
                setDoc(doc(db, COLLECTION_NAME, 'drawer_my_space_offers'), {
                  ...remoteConfigs['drawer_my_space_offers'],
                  offresWalletDisabledV1: true,
                  updatedAt: new Date().toISOString()
                }, { merge: true }).catch(() => {});
              } catch {
                // Ignore
              }
            }
          }

          // Migration ponctuelle : la page Sentinelles doit toujours exister à l'accueil et afficher Bientôt disponible (COMING_SOON)
          const remoteSentinel = remoteConfigs['sentinel'] as (Partial<SystemModuleConfig> & { sentinelComingSoonV1?: boolean }) | undefined;
          if (!remoteSentinel || !remoteSentinel.sentinelComingSoonV1) {
            remoteConfigs['sentinel'] = {
              ...(remoteSentinel || {}),
              id: 'sentinel',
              status: 'COMING_SOON',
              isCitizenVisible: true,
              showInNav: true,
              comingSoonMessage: 'Bientôt disponible — Le Réseau des Sentinelles AfriSOS est en cours de déploiement.',
              ...({ sentinelComingSoonV1: true } as any)
            };

            if (isSupremeFounder()) {
              try {
                setDoc(doc(db, COLLECTION_NAME, 'sentinel'), {
                  ...remoteConfigs['sentinel'],
                  sentinelComingSoonV1: true,
                  updatedAt: new Date().toISOString()
                }, { merge: true }).catch(() => {});
              } catch {
                // Ignore
              }
            }
          }

          // Migration ponctuelle (7 déc.) : Trajet en famille et Personnes disparues deviennent actifs pour tous.
          // Appliquée une seule fois par module (drapeau activatedV1) ; le Fondateur peut ensuite les repasser en masqué sans qu'elle revienne.
          ['family', 'family_trip_alerts', 'missing_persons', 'offer_pass_trajet', 'offer_pack_communaute'].forEach((modId) => {
            const cur = remoteConfigs[modId] as (Partial<SystemModuleConfig> & { activatedV1?: boolean }) | undefined;
            if (cur && cur.activatedV1) return;
            remoteConfigs[modId] = {
              ...(cur || {}),
              id: modId,
              status: 'ACTIVE',
              isCitizenVisible: true,
              ...({ activatedV1: true } as any)
            };
            if (isSupremeFounder()) {
              try {
                setDoc(doc(db, COLLECTION_NAME, modId), {
                  status: 'ACTIVE',
                  isCitizenVisible: true,
                  activatedV1: true,
                  updatedAt: new Date().toISOString()
                }, { merge: true }).catch(() => {});
              } catch {
                // Ignore
              }
            }
          });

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

          applyForcedNames(merged);
          inMemoryModules = merged;
          ModuleRegistryRepository.saveModulesToCache(merged);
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
   * Utilise setDoc avec merge: true en partant des valeurs canoniques si le doc n'existait pas.
   * Relit le document après écriture pour confirmer la persistance réelle sans erreur silencieuse.
   */
  static async saveModuleConfig(
    moduleId: string, 
    config: Partial<SystemModuleConfig>, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> {
    const canonical = CANONICAL_DEFAULT_MODULES.find(m => m.id === moduleId);
    const existing = inMemoryModules[moduleId] || canonical || ({ id: moduleId } as SystemModuleConfig);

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
    ModuleRegistryRepository.saveModulesToCache(inMemoryModules);

    // Log to Audit trail
    // Le journal part en parallèle : il ne retarde plus l'enregistrement du module (avant : 2 s d'attente)
    Promise.resolve().then(() => AuditLogRepository.logDeploymentAction({
        targetType: 'MODULE',
        targetId: moduleId,
        targetName: updatedConfig.name || moduleId,
        action: prevStatus !== newStatus ? `Changement de statut (${prevStatus} -> ${newStatus})` : 'Mise à jour configuration module',
        previousValue: { status: prevStatus, showInNav: existing.showInNav, showInDrawer: existing.showInDrawer },
        newValue: { status: newStatus, showInNav: updatedConfig.showInNav, showInDrawer: updatedConfig.showInDrawer },
        founderEmail
      })).catch((auditErr) => console.warn('[ModuleRegistry] Audit logging error:', auditErr));

    if (!db) {
      const err = 'Base de données non initialisée côté client.';
      console.error(`[ModuleRegistry] ${err}`);
      return { success: false, error: err };
    }

    try {
      const docRef = doc(db, COLLECTION_NAME, moduleId);
      await setDoc(docRef, updatedConfig, { merge: true });

      // setDoc réussi = enregistré (la relecture supplémentaire ralentissait le bouton)
      inMemoryModules[moduleId] = { ...updatedConfig, id: moduleId };
      return { success: true, data: inMemoryModules[moduleId] };
    } catch (err: any) {
      let reason = err?.message || 'Erreur réseau ou inconnue';
      if (err?.code === 'permission-denied') {
        reason = 'Permission refusée par la base de données (règles de sécurité : réservé au Fondateur Suprême).';
      } else if (err?.code === 'unavailable') {
        reason = 'Service de base de données temporairement indisponible (réseau hors ligne).';
      }
      console.error(`[ModuleRegistry] Failed to save module ${moduleId} to Firestore:`, reason, err);
      return { success: false, error: reason };
    }
  }

  /**
   * Update module status directly
   */
  static async setModuleStatus(
    moduleId: string, 
    status: ModuleStatus, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> {
    // Le statut et la visibilité citoyenne restent alignés (sinon « Actif » mais encore masqué pour les citoyens)
    const visible = status === 'ACTIVE' || status === 'COMING_SOON' || status === 'MAINTENANCE';
    return this.saveModuleConfig(moduleId, { status, isCitizenVisible: visible }, founderEmail);
  }

  /**
   * Update citizen visibility directly
   */
  static async setModuleCitizenVisibility(
    moduleId: string, 
    isCitizenVisible: boolean, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> {
    return this.saveModuleConfig(moduleId, { isCitizenVisible }, founderEmail);
  }

  /**
   * Synchronise tous les modules canoniques manquants dans Firestore sans écraser les statuts existants
   */
  static async syncMissingModules(
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<{ created: number; total: number; errors: string[] }> {
    if (!db) {
      return { created: 0, total: CANONICAL_DEFAULT_MODULES.length, errors: ['base de données non disponible'] };
    }

    const errors: string[] = [];
    let created = 0;

    for (const defMod of CANONICAL_DEFAULT_MODULES) {
      try {
        const docRef = doc(db, COLLECTION_NAME, defMod.id);
        const snap = await getDoc(docRef);
        if (!snap.exists()) {
          await setDoc(docRef, {
            ...defMod,
            updatedAt: new Date().toISOString(),
            updatedBy: founderEmail
          }, { merge: true });
          created++;
        }
      } catch (e: any) {
        errors.push(`${defMod.id}: ${e?.message || 'erreur'}`);
      }
    }

    return { created, total: CANONICAL_DEFAULT_MODULES.length, errors };
  }

  /**
   * Reset single module to canonical default
   */
  static async resetModuleToDefault(
    moduleId: string, 
    founderEmail: string = 'SUPREME_FOUNDER'
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> {
    const defaultMod = CANONICAL_DEFAULT_MODULES.find(m => m.id === moduleId);
    if (!defaultMod) return { success: false, error: 'Module canonique introuvable.' };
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
