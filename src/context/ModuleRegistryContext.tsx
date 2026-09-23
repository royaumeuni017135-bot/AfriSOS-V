import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  SystemModuleConfig, 
  ModuleStatus, 
  AppSurface, 
  ModuleRegistryStats,
  ModuleAccessRole
} from '../types/moduleRegistry';
import { ModuleRegistryRepository } from '../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { useAuth } from './AuthContext';

interface ModuleRegistryContextType {
  modules: Record<string, SystemModuleConfig>;
  modulesList: SystemModuleConfig[];
  loading: boolean;
  isSuperFounder: boolean;
  stats: ModuleRegistryStats;
  getModule: (id: string) => SystemModuleConfig | undefined;
  getModuleStatus: (id: string) => ModuleStatus;
  isModuleActive: (id: string) => boolean;
  isModuleVisible: (id: string, surface?: AppSurface) => boolean;
  isModuleCitizenVisible: (id: string) => boolean;
  canAccessModule: (id: string) => { allowed: boolean; status: ModuleStatus; reason?: string };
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
    return email === 'jhs.kmj7@gmail.com';
  }, [firebaseUser?.email, user?.email]);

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
    return modules[id] || CANONICAL_DEFAULT_MODULES.find(m => m.id === id);
  };

  const getModuleStatus = (id: string): ModuleStatus => {
    const mod = getModule(id);
    return mod ? mod.status : 'ACTIVE';
  };

  const isModuleActive = (id: string): boolean => {
    return getModuleStatus(id) === 'ACTIVE';
  };

  /**
   * Check if a module is visible to regular citizens regardless of operational status
   */
  const isModuleCitizenVisible = (id: string): boolean => {
    const mod = getModule(id);
    if (!mod) return true;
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
   * Check if the current authenticated context has access to a module
   */
  const canAccessModule = (id: string): { allowed: boolean; status: ModuleStatus; reason?: string } => {
    const mod = getModule(id);
    if (!mod) return { allowed: true, status: 'ACTIVE' };

    const status = mod.status;

    // Super founder always bypasses operational blocks for verification
    const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
    const isSuperFounder = currentUserEmail === 'jhs.kmj7@gmail.com';
    if (isSuperFounder) {
      return { allowed: true, status };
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

  const updateModule = async (
    moduleId: string, 
    partialConfig: Partial<SystemModuleConfig>
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    return ModuleRegistryRepository.saveModuleConfig(moduleId, partialConfig, founderEmail);
  };

  const setModuleStatus = async (
    moduleId: string, 
    status: ModuleStatus
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    return ModuleRegistryRepository.setModuleStatus(moduleId, status, founderEmail);
  };

  const setModuleCitizenVisibility = async (
    moduleId: string, 
    isVisible: boolean
  ): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'jhs.kmj7@gmail.com';
    return ModuleRegistryRepository.saveModuleConfig(moduleId, { isCitizenVisible: isVisible }, founderEmail);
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
        getModuleStatus,
        isModuleActive,
        isModuleVisible,
        isModuleCitizenVisible,
        canAccessModule,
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
