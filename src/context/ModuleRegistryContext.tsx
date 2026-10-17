import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  SystemModuleConfig, 
  ModuleStatus, 
  AppSurface, 
  ModuleRegistryStats,
  ModuleAccessRole
} from '../types/moduleRegistry';

export type { ModuleStatus };
import { ModuleRegistryRepository } from '../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { useAuth } from './AuthContext';
import { FOUNDER_EMAIL } from '../services/SentinelService';
import { PublicationService } from '../services/PublicationService';

interface ModuleRegistryContextType {
  modules: Record<string, SystemModuleConfig>;
  modulesList: SystemModuleConfig[];
  loading: boolean;
  isSuperFounder: boolean;
  stats: ModuleRegistryStats;
  getModule: (id: string) => SystemModuleConfig | undefined;
  getParentModule: (childId: string) => SystemModuleConfig | undefined;
  getChildModules: (parentId: string) => SystemModuleConfig[];
  getModuleStatus: (id: string) => ModuleStatus;
  isModuleActive: (id: string) => boolean;
  isModuleVisible: (id: string, surface?: AppSurface) => boolean;
  isModuleCitizenVisible: (id: string) => boolean;
  canAccessModule: (id: string) => { allowed: boolean; status: ModuleStatus; reason?: string };
  validateStatusChange: (moduleId: string, newStatus: ModuleStatus) => { allowed: boolean; reason?: string };
  updateModule: (moduleId: string, partialConfig: Partial<SystemModuleConfig>) => Promise<boolean>;
  setModuleStatus: (moduleId: string, status: ModuleStatus) => Promise<boolean>;
  setModuleCitizenVisibility: (moduleId: string, isVisible: boolean) => Promise<boolean>;
  resetModule: (moduleId: string) => Promise<boolean>;
  resetAllModules: () => Promise<boolean>;
}

const ModuleRegistryContext = createContext<ModuleRegistryContextType | undefined>(undefined);

export const ModuleRegistryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, firebaseUser, isGuest } = useAuth();
  
  // Super founder verification
  const isSuperFounder = useMemo(() => {
    const email = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
    if (email === FOUNDER_EMAIL.toLowerCase().trim()) return true;
    if (user?.role === 'FOUNDER' || (user as any)?.displayRole === 'COFOUNDER' || (user as any)?.isFounder || (user as any)?.isCoFounder) return true;
    return PublicationService.isFounder(email, user);
  }, [firebaseUser?.email, user]);

  // Initial state from cache
  const [modules, setModules] = useState<Record<string, SystemModuleConfig>>(
    ModuleRegistryRepository.getModulesFromCache()
  );
  const [loading, setLoading] = useState(true);

  // Subscribe to real-time updates
  useEffect(() => {
    const unsubscribe = ModuleRegistryRepository.subscribeModules(
      (updatedModules) => {
        setModules(updatedModules);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const modulesList = useMemo((): SystemModuleConfig[] => {
    return Object.values(modules) as SystemModuleConfig[];
  }, [modules]);

  // Dynamic statistics
  const stats: ModuleRegistryStats = useMemo(() => {
    const list: SystemModuleConfig[] = Object.values(modules) as SystemModuleConfig[];
    return {
      total: list.length,
      active: list.filter(m => m.status === 'ACTIVE').length,
      inactive: list.filter(m => m.status === 'INACTIVE').length,
      maintenance: list.filter(m => m.status === 'MAINTENANCE').length,
      comingSoon: list.filter(m => m.status === 'COMING_SOON').length,
      hidden: list.filter(m => m.status === 'HIDDEN').length,
      error: list.filter(m => m.status === 'ERROR').length,
    };
  }, [modules]);

  const getModule = (id: string): SystemModuleConfig | undefined => {
    const mod = modules[id] || CANONICAL_DEFAULT_MODULES.find(m => m.id === id);
    if (!mod) return undefined;
    // Single source of truth pour l'assistance humaine & la messagerie support
    if (id === 'support_chat' || id === 'support_chat_link') {
      const parentSupport = modules['support'] || CANONICAL_DEFAULT_MODULES.find(m => m.id === 'support');
      if (parentSupport) {
        return {
          ...mod,
          status: parentSupport.status,
          isCitizenVisible: parentSupport.isCitizenVisible,
          comingSoonMessage: parentSupport.comingSoonMessage,
          maintenanceMessage: parentSupport.maintenanceMessage,
          allowGuest: parentSupport.allowGuest,
          allowUser: parentSupport.allowUser
        };
      }
    }
    return mod;
  };

  const getParentModule = (childId: string): SystemModuleConfig | undefined => {
    const mod = getModule(childId);
    if (!mod || !mod.parentId) return undefined;
    return getModule(mod.parentId);
  };

  const getChildModules = (parentId: string): SystemModuleConfig[] => {
    const parent = getModule(parentId);
    const childIds = parent?.childrenIds || [];
    return modulesList.filter(m => m.parentId === parentId || childIds.includes(m.id));
  };

  const getModuleStatus = (id: string): ModuleStatus => {
    // Single source of truth for support & support_chat
    const lookupId = (id === 'support_chat' || id === 'support_chat_link') ? 'support' : id;
    const mod = getModule(lookupId);
    return mod ? mod.status : 'ACTIVE';
  };

  const updateModule = async (
    moduleId: string, 
    partialConfig: Partial<SystemModuleConfig>
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    const res = await ModuleRegistryRepository.saveModuleConfig(moduleId, partialConfig, founderEmail);
    // Synchro miroir Assistance & Messagerie Support
    if (res && (moduleId === 'support' || moduleId === 'support_chat' || moduleId === 'support_chat_link')) {
      const mirrors = ['support', 'support_chat', 'support_chat_link'].filter(mId => mId !== moduleId);
      for (const mId of mirrors) {
        await ModuleRegistryRepository.saveModuleConfig(mId, partialConfig, founderEmail);
      }
    }
    return res;
  };

  const setModuleStatus = async (
    moduleId: string, 
    status: ModuleStatus
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    const res = await ModuleRegistryRepository.setModuleStatus(moduleId, status, founderEmail);
    // Synchro miroir Assistance & Messagerie Support
    if (res && (moduleId === 'support' || moduleId === 'support_chat' || moduleId === 'support_chat_link')) {
      const mirrors = ['support', 'support_chat', 'support_chat_link'].filter(mId => mId !== moduleId);
      for (const mId of mirrors) {
        await ModuleRegistryRepository.setModuleStatus(mId, status, founderEmail);
      }
    }
    return res;
  };

  const setModuleCitizenVisibility = async (
    moduleId: string, 
    isVisible: boolean
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    const res = await ModuleRegistryRepository.saveModuleConfig(moduleId, { isCitizenVisible: isVisible }, founderEmail);
    // Synchro miroir Assistance & Messagerie Support
    if (res && (moduleId === 'support' || moduleId === 'support_chat' || moduleId === 'support_chat_link')) {
      const mirrors = ['support', 'support_chat', 'support_chat_link'].filter(mId => mId !== moduleId);
      for (const mId of mirrors) {
        await ModuleRegistryRepository.saveModuleConfig(mId, { isCitizenVisible: isVisible }, founderEmail);
      }
    }
    return res;
  };

  const isModuleActive = (id: string): boolean => {
    const mod = getModule(id);
    if (!mod) return true;

    // Règle Parent / Enfant : Si le parent est inactif, l'enfant hérite automatiquement
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent && (parent.status !== 'ACTIVE' || parent.isCitizenVisible === false)) {
        return false;
      }
    }

    return mod.status === 'ACTIVE';
  };

  /**
   * Check if a module or sub-feature is visible to regular citizens regardless of operational status
   * Règle Parent / Enfant : Si le parent est INACTIF ou MASQUÉ, les enfants ne sont pas accessibles
   */
  const isModuleCitizenVisible = (id: string): boolean => {
    const mod = getModule(id);
    if (!mod) return true;

    // Si c'est un enfant, vérifier l'état du parent en premier
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent) {
        if (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false) {
          return false;
        }
      }
    }

    if (mod.status === 'HIDDEN') return false;
    if (mod.isCitizenVisible === false) return false;
    return true;
  };

  /**
   * Determine if a module should be displayed on a specific surface
   */
  const isModuleVisible = (id: string, surface?: AppSurface): boolean => {
    const mod = getModule(id);
    if (!mod) return true;

    // Super founder has full visibility of all modules across all surfaces
    if (isSuperFounder) {
      return true;
    }

    // A hidden module is never visible in user-facing surfaces
    if (mod.status === 'HIDDEN') return false;

    // If citizen visibility is explicitly set to false (MASQUÉ), module is hidden for citizens on all surfaces
    if (mod.isCitizenVisible === false) return false;

    // Parent / Enfant check for surface visibility
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent && (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false)) {
        return false;
      }
    }

    if (!surface) return true;

    switch (surface) {
      case 'nav':
        return Boolean(mod.showInNav);
      case 'drawer':
        return Boolean(mod.showInDrawer);
      case 'explore':
        return Boolean(mod.showInExplore);
      case 'profile':
        return Boolean(mod.showInProfile);
      case 'home':
        return Boolean(mod.showInHome);
      default:
        return true;
    }
  };

  /**
   * Règle de cohérence Parent / Enfant :
   * Empêche la désactivation d'un sous-élément obligatoire si son parent est actif.
   */
  const validateStatusChange = (moduleId: string, newStatus: ModuleStatus): { allowed: boolean; reason?: string } => {
    const mod = getModule(moduleId);
    if (!mod) return { allowed: true };

    if (mod.parentId && mod.isRequiredForParent) {
      const parent = getModule(mod.parentId);
      if (parent && parent.status === 'ACTIVE' && (newStatus === 'INACTIVE' || newStatus === 'HIDDEN')) {
        return {
          allowed: false,
          reason: `La fonctionnalité "${mod.name}" est essentielle au module "${parent.name}". Sa désactivation rendrait le parent incohérent.`
        };
      }
    }

    return { allowed: true };
  };

  /**
   * Check if the current authenticated context has access to a module
   */
  const canAccessModule = (id: string): { allowed: boolean; status: ModuleStatus; reason?: string } => {
    const mod = getModule(id);
    if (!mod) return { allowed: true, status: 'ACTIVE' };

    const status = mod.status;

    // Super founder always bypasses operational blocks for inspection
    const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
    const isSuperFounder = currentUserEmail === 'jhs.kmj7@gmail.com';
    if (isSuperFounder) {
      return { allowed: true, status };
    }

    // Règle Parent / Enfant : Si le parent a un statut bloquant, l'enfant hérite de l'inaccessibilité
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent) {
        if (parent.status === 'INACTIVE') {
          return {
            allowed: false,
            status: 'INACTIVE',
            reason: `Le module parent "${parent.name}" est actuellement désactivé.`
          };
        }
        if (parent.status === 'HIDDEN' || parent.isCitizenVisible === false) {
          return {
            allowed: false,
            status: 'HIDDEN',
            reason: `Le module parent "${parent.name}" est masqué par l'administration.`
          };
        }
        if (parent.status === 'MAINTENANCE') {
          return {
            allowed: false,
            status: 'MAINTENANCE',
            reason: parent.maintenanceMessage || `Le module parent "${parent.name}" est en maintenance.`
          };
        }
        if (parent.status === 'COMING_SOON') {
          return {
            allowed: false,
            status: 'COMING_SOON',
            reason: parent.comingSoonMessage || `Le module parent "${parent.name}" sera bientôt disponible.`
          };
        }
      }
    }

    if (mod.isCitizenVisible === false) {
      return { 
        allowed: false, 
        status: 'HIDDEN', 
        reason: 'Ce module est masqué par l\'administration.' 
      };
    }

    if (status === 'INACTIVE') {
      return { 
        allowed: false, 
        status, 
        reason: 'Ce module est actuellement désactivé par l\'administration.' 
      };
    }

    if (status === 'MAINTENANCE') {
      return { 
        allowed: false, 
        status, 
        reason: mod.maintenanceMessage || 'Ce module fait l\'objet d\'une maintenance technique planifiée.' 
      };
    }

    if (status === 'COMING_SOON') {
      return { 
        allowed: false, 
        status, 
        reason: mod.comingSoonMessage || 'Ce service sera très prochainement disponible sur AfriSOS.' 
      };
    }

    if (status === 'HIDDEN') {
      return { 
        allowed: false, 
        status, 
        reason: 'Ce module n\'est pas accessible actuellement.' 
      };
    }

    if (status === 'ERROR') {
      return { 
        allowed: false, 
        status, 
        reason: 'Ce module rencontre une anomalie technique temporaire en cours de résolution par les ingénieurs AfriSOS.' 
      };
    }

    // Role and guest permission checks
    if (isGuest && !mod.allowGuest) {
      return { 
        allowed: false, 
        status, 
        reason: 'Connexion requise pour accéder à cette fonctionnalité.' 
      };
    }

    if (!isGuest && !mod.allowUser) {
      return { 
        allowed: false, 
        status, 
        reason: 'Accès réservé aux comptes accrédités.' 
      };
    }

    // Role checks
    const currentRole: ModuleAccessRole = isGuest 
      ? 'GUEST' 
      : (user?.role as string) === 'SENTINEL' 
        ? 'SENTINEL' 
        : (user?.role as string) === 'ADMIN' 
          ? 'ADMIN' 
          : 'USER';

    if (mod.allowedRoles && mod.allowedRoles.length > 0 && !mod.allowedRoles.includes(currentRole)) {
      return { 
        allowed: false, 
        status, 
        reason: `Accès restreint. Rôle actuel : ${currentRole}.` 
      };
    }

    return { allowed: true, status };
  };

  const resetModule = async (moduleId: string): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    return ModuleRegistryRepository.resetModuleToDefault(moduleId, founderEmail);
  };

  const resetAllModules = async (): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    return ModuleRegistryRepository.resetAllToDefaults(founderEmail);
  };

  return (
    <ModuleRegistryContext.Provider
      value={{
        modules,
        modulesList,
        loading,
        isSuperFounder,
        stats,
        getModule,
        getParentModule,
        getChildModules,
        getModuleStatus,
        isModuleActive,
        isModuleVisible,
        isModuleCitizenVisible,
        canAccessModule,
        validateStatusChange,
        updateModule,
        setModuleStatus,
        setModuleCitizenVisibility,
        resetModule,
        resetAllModules
      }}
    >
      {children}
    </ModuleRegistryContext.Provider>
  );
};

// Default fallback if accessed outside provider
const fallbackModulesRecord: Record<string, SystemModuleConfig> = CANONICAL_DEFAULT_MODULES.reduce((acc, mod) => {
  acc[mod.id] = mod;
  return acc;
}, {} as Record<string, SystemModuleConfig>);

const defaultFallbackContext: ModuleRegistryContextType = {
  modules: fallbackModulesRecord,
  modulesList: CANONICAL_DEFAULT_MODULES,
  loading: false,
  isSuperFounder: false,
  stats: {
    total: CANONICAL_DEFAULT_MODULES.length,
    active: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'ACTIVE').length,
    inactive: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'INACTIVE').length,
    maintenance: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'MAINTENANCE').length,
    comingSoon: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'COMING_SOON').length,
    hidden: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'HIDDEN').length,
    error: CANONICAL_DEFAULT_MODULES.filter(m => m.status === 'ERROR').length
  },
  getModule: (id: string) => fallbackModulesRecord[id],
  getParentModule: (childId: string) => {
    const mod = fallbackModulesRecord[childId];
    return mod?.parentId ? fallbackModulesRecord[mod.parentId] : undefined;
  },
  getChildModules: (parentId: string) => {
    const parent = fallbackModulesRecord[parentId];
    const childIds = parent?.childrenIds || [];
    return CANONICAL_DEFAULT_MODULES.filter(m => m.parentId === parentId || childIds.includes(m.id));
  },
  getModuleStatus: (id: string) => fallbackModulesRecord[id]?.status || 'ACTIVE',
  isModuleActive: (id: string) => {
    const mod = fallbackModulesRecord[id];
    return !mod || mod.status === 'ACTIVE';
  },
  isModuleCitizenVisible: (id: string) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return true;
    if (mod.status === 'HIDDEN') return false;
    if (mod.isCitizenVisible === false) return false;
    return true;
  },
  isModuleVisible: (id: string, surface?: AppSurface) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return true;
    if (mod.status === 'HIDDEN') return false;
    if (mod.isCitizenVisible === false) return false;
    if (!surface) return true;
    switch (surface) {
      case 'nav': return Boolean(mod.showInNav);
      case 'drawer': return Boolean(mod.showInDrawer);
      case 'explore': return Boolean(mod.showInExplore);
      case 'profile': return Boolean(mod.showInProfile);
      case 'home': return Boolean(mod.showInHome);
      default: return true;
    }
  },
  canAccessModule: (id: string) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return { allowed: true, status: 'ACTIVE' };
    return {
      allowed: mod.status === 'ACTIVE',
      status: mod.status,
      reason: mod.status === 'MAINTENANCE' ? 'Module en maintenance' : undefined
    };
  },
  validateStatusChange: () => ({ allowed: true }),
  updateModule: async () => false,
  setModuleStatus: async () => false,
  setModuleCitizenVisibility: async () => false,
  resetModule: async () => false,
  resetAllModules: async () => false
};

export const useModuleRegistry = (): ModuleRegistryContextType => {
  const context = useContext(ModuleRegistryContext);
  if (!context) {
    console.warn('useModuleRegistry was called outside of ModuleRegistryProvider. Using fallback default registry.');
    return defaultFallbackContext;
  }
  return context;
};

export interface SubFeatureStatus {
  active: boolean;
  visible: boolean;
  module?: SystemModuleConfig;
}

export const useSubFeature = (id: string): SubFeatureStatus => {
  try {
    const { getModule, isModuleActive, isModuleCitizenVisible, loading } = useModuleRegistry();
    if (loading || !id) {
      return { active: true, visible: true, module: undefined };
    }
    const mod = getModule(id);
    if (!mod) {
      return { active: true, visible: true, module: undefined };
    }
    const visible = isModuleCitizenVisible(id);
    const active = visible && isModuleActive(id);

    return { active, visible, module: mod };
  } catch (err) {
    console.warn(`[useSubFeature] Exception while evaluating '${id}', fallback to active:`, err);
    return { active: true, visible: true, module: undefined };
  }
};

