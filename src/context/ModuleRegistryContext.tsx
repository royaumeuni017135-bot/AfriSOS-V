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
import { useSupremeFounderClaim, isSupremeFounder } from '../config/founder';
import { useFounderModeActive } from '../hooks/useFounderMode';

export const ALWAYS_VISIBLE_MODULE_IDS = new Set([
  'sos',
  'sos_button',
  'sos_panel',
  'header',
  'login',
  'auth',
  'report',
  'quick_report',
  'home'
]);

export const BASE_NAV_TAB_IDS = new Set([
  'home',
  'map',
  'sentinel',
  'alerts'
]);

interface ModuleRegistryContextType {
  modules: Record<string, SystemModuleConfig>;
  modulesList: SystemModuleConfig[];
  loading: boolean;
  hasCache: boolean;
  isSuperFounder: boolean;
  stats: ModuleRegistryStats;
  getModule: (id: string) => SystemModuleConfig | undefined;
  getParentModule: (childId: string) => SystemModuleConfig | undefined;
  getChildModules: (parentId: string) => SystemModuleConfig[];
  getModuleStatus: (id: string) => ModuleStatus;
  isModuleActive: (id: string) => boolean;
  isModuleVisible: (id: string, surface?: AppSurface) => boolean;
  isModuleCitizenVisible: (id: string) => boolean;
  isModuleEnabled: (id: string) => boolean;
  isModuleOperationalForCitizen: (id: string) => boolean;
  canAccessModule: (id: string) => { allowed: boolean; status: ModuleStatus; reason?: string };
  validateStatusChange: (moduleId: string, newStatus: ModuleStatus) => { allowed: boolean; reason?: string };
  updateModule: (moduleId: string, partialConfig: Partial<SystemModuleConfig>) => Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }>;
  setModuleStatus: (moduleId: string, status: ModuleStatus) => Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }>;
  setModuleCitizenVisibility: (moduleId: string, isVisible: boolean) => Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }>;
  activateModule: (moduleId: string) => Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }>;
  deactivateModule: (moduleId: string) => Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }>;
  syncMissingModules: () => Promise<{ created: number; total: number; errors: string[] }>;
  resetModule: (moduleId: string) => Promise<boolean>;
  resetAllModules: () => Promise<boolean>;
}

const ModuleRegistryContext = createContext<ModuleRegistryContextType | undefined>(undefined);

export const ModuleRegistryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, firebaseUser, isGuest } = useAuth();
  const hasSupremeClaim = useSupremeFounderClaim();
  
  // Super founder verification basée sur isSupremeFounder (centralisé et sécurisé)
  // Mode Fondateur : sans l'interrupteur (Paramètres, code, 12 h), le Fondateur voit l'application comme un citoyen.
  const founderModeActive = useFounderModeActive();
  const isSuperFounder = useMemo(() => {
    if (!founderModeActive) return false;
    if (hasSupremeClaim || isSupremeFounder(firebaseUser || user)) return true;
    
    // Whitelist cofondateurs via PublicationService
    if (PublicationService.isFounder(firebaseUser?.email || user?.email, firebaseUser || user)) return true;
    
    return false;
  }, [firebaseUser, user, hasSupremeClaim, founderModeActive]);

  // Initial state from versioned localStorage cache
  const cacheInit = useMemo(() => {
    const raw = ModuleRegistryRepository.getModulesFromCache();
    if (raw && typeof raw === 'object' && 'modules' in raw) {
      return raw as { modules: Record<string, SystemModuleConfig>; hasCache: boolean };
    }
    return { modules: (raw || {}) as Record<string, SystemModuleConfig>, hasCache: true };
  }, []);
  const [modules, setModules] = useState<Record<string, SystemModuleConfig>>(cacheInit.modules);
  const [hasCache, setHasCache] = useState<boolean>(cacheInit.hasCache);
  const [loading, setLoading] = useState(true);

  // Subscribe to real-time updates avec relance sur changement d'authentification et jusqu'à 3 réessais espacés
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let retryTimeout: NodeJS.Timeout | null = null;
    let attempts = 0;
    const maxAttempts = 3;

    const startSubscription = () => {
      try {
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }

        unsubscribe = ModuleRegistryRepository.subscribeModules(
          (updatedModules) => {
            attempts = 0; // Succès : reset des tentatives
            // Anti-clignotement : on garde les mêmes objets pour les modules qui n'ont pas changé,
            // et on ignore les mises à jour identiques (Firestore envoie souvent 2 fois le même état après une écriture).
            setModules((prev) => {
              const next: Record<string, SystemModuleConfig> = {};
              let changed = Object.keys(prev).length !== Object.keys(updatedModules).length;
              for (const id of Object.keys(updatedModules)) {
                const before = prev[id];
                if (before && JSON.stringify(before) === JSON.stringify(updatedModules[id])) {
                  next[id] = before;
                } else {
                  next[id] = updatedModules[id];
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
            setHasCache(true);
            setLoading(false);
            ModuleRegistryRepository.saveModulesToCache(updatedModules);
          },
          (err) => {
            console.warn(`[ModuleRegistry] Listener warning (tentative ${attempts + 1}/${maxAttempts}):`, err?.message || err);
            setLoading(false);
            if (attempts < maxAttempts) {
              attempts++;
              const delay = attempts * 2000; // 2s, 4s, 6s
              retryTimeout = setTimeout(() => {
                startSubscription();
              }, delay);
            }
          }
        );
      } catch (subErr) {
        console.warn('[ModuleRegistry] Erreur init subscription:', subErr);
        setLoading(false);
      }
    };

    startSubscription();

    return () => {
      if (retryTimeout) clearTimeout(retryTimeout);
      if (unsubscribe) unsubscribe();
    };
  }, [firebaseUser?.uid, user?.id]);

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
    const mod = getModule(id);
    if (!mod) return 'ACTIVE';
    if (id === 'sentinel' && (mod.status === 'INACTIVE' || mod.status === 'HIDDEN')) {
      return 'COMING_SOON';
    }
    return mod.status;
  };

  const updateModule = async (
    moduleId: string, 
    partialConfig: Partial<SystemModuleConfig>
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.saveModuleConfig(moduleId, partialConfig, founderEmail);
  };

  const setModuleStatus = async (
    moduleId: string, 
    status: ModuleStatus
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.setModuleStatus(moduleId, status, founderEmail);
  };

  const setModuleCitizenVisibility = async (
    moduleId: string, 
    isVisible: boolean
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.setModuleCitizenVisibility(moduleId, isVisible, founderEmail);
  };

  const activateModule = async (
    moduleId: string
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.saveModuleConfig(
      moduleId, 
      { status: 'ACTIVE', isCitizenVisible: true }, 
      founderEmail
    );
  };

  const deactivateModule = async (
    moduleId: string
  ): Promise<{ success: boolean; data?: SystemModuleConfig; error?: string }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.saveModuleConfig(
      moduleId, 
      { status: 'INACTIVE', isCitizenVisible: false }, 
      founderEmail
    );
  };

  const syncMissingModules = async (): Promise<{ created: number; total: number; errors: string[] }> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return await ModuleRegistryRepository.syncMissingModules(founderEmail);
  };

  // Mapping des sous-modules vers leur module parent du menu latéral
  const DRAWER_SECTION_BY_CHILD: Record<string, string> = {
    map: 'drawer_security_vigilance',
    trip_protection: 'drawer_security_vigilance',
    family: 'drawer_security_vigilance',
    copilot: 'drawer_security_vigilance',
    publications: 'drawer_discovery_services',
    explore: 'drawer_discovery_services',
    services: 'drawer_discovery_services',
    intelligence: 'drawer_discovery_services',
    inbox: 'drawer_discovery_services',
    wallet: 'drawer_my_space_offers',
    monetization: 'drawer_my_space_offers',
    pro_dashboard: 'drawer_my_space_offers',
    settings: 'drawer_app_support',
    support: 'drawer_app_support',
    support_chat: 'drawer_app_support',
    pwa_diagnostic: 'drawer_app_support'
  };

  const DRAWER_GROUP_IDS = new Set([
    'drawer_menu_content',
    'drawer_security_vigilance',
    'drawer_discovery_services',
    'drawer_my_space_offers',
    'drawer_app_support'
  ]);

  const isDrawerSectionEnabled = (sectionId: string): boolean => {
    if (isSuperFounder) {
      return true;
    }
    if (loading && !hasCache) {
      return false;
    }
    const rootMod = getModule('drawer_menu_content');
    if (rootMod && (rootMod.status !== 'ACTIVE' || rootMod.isCitizenVisible === false)) {
      return false;
    }
    if (sectionId === 'drawer_menu_content') {
      return true;
    }
    const sectionMod = getModule(sectionId);
    if (!sectionMod) return true;
    return sectionMod.status === 'ACTIVE' && sectionMod.isCitizenVisible !== false;
  };

  /**
   * Fonction de visibilité pour les MENUS (tiroir mobile, menu latéral PC, barre du bas).
   * Comportement rétabli strictement comme avant :
   * - Un module « bientôt disponible » (COMING_SOON) ou en maintenance reste affiché dans le menu.
   * - Seuls HIDDEN, INACTIVE ou isCitizenVisible === false le masquent pour les utilisateurs.
   * - Le Fondateur (isSuperFounder) conserve la visibilité complète de TOUS les modules, qu'ils soient désactivés ou non.
   */
  const isModuleVisible = (id: string, surface?: AppSurface): boolean => {
    // La page Sentinelles doit toujours exister dans la navigation principale d'accueil
    if (id === 'sentinel' && surface === 'nav') {
      return true;
    }

    // Le Fondateur voit tous les modules et toutes les sections, qu'ils soient désactivés ou non
    if (isSuperFounder) {
      return true;
    }

    // Si en chargement initial sans cache local préalable : seuls les modules d'exception (SOS, Header, Signaler, etc.)
    // et les 4 onglets de navigation de base (Accueil, Carte, Sentinelles, Notifications) ont une valeur par défaut
    if (loading && !hasCache) {
      if (ALWAYS_VISIBLE_MODULE_IDS.has(id)) {
        return true;
      }
      if (surface === 'nav' && BASE_NAV_TAB_IDS.has(id)) {
        return true;
      }
      return false;
    }

    // Règle Souveraine "Contenu du menu latéral" pour les utilisateurs :
    // Si l'un des 4 modules parents du menu latéral est désactivé, lui et tout son contenu disparaissent chez les utilisateurs.
    if (DRAWER_GROUP_IDS.has(id)) {
      return isDrawerSectionEnabled(id);
    }

    const drawerParentId = DRAWER_SECTION_BY_CHILD[id];
    if (drawerParentId) {
      if (surface === 'drawer' || drawerParentId === 'drawer_my_space_offers') {
        if (!isDrawerSectionEnabled(drawerParentId)) {
          return false;
        }
      }
    }

    const mod = getModule(id);
    if (!mod) return !loading || hasCache;

    // Seuls HIDDEN ou INACTIVE le masquent dans les menus
    if (mod.status === 'HIDDEN' || mod.status === 'INACTIVE') {
      return false;
    }

    // Masqué si explicitement retiré de la visibilité citoyenne
    if (mod.isCitizenVisible === false) {
      return false;
    }

    // Règle Parent / Enfant : le parent ne doit pas être HIDDEN ou INACTIVE
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent && (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false)) {
        return false;
      }
    }

    // Si le module dépend d'une section du tiroir désactivée, il disparaît
    if (drawerParentId && !isDrawerSectionEnabled(drawerParentId)) {
      return false;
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
   * Fonction SÉPARÉE pour les CONTENUS des pages (Explorer, Accueil, Profil, Paramètres, Aide, Services, Fil).
   * Règle stricte : un bouton, carte, raccourci ou bandeau menant à un module non actif
   * (COMING_SOON, MAINTENANCE, INACTIVE, HIDDEN, ERROR) ne s'affiche PAS pour un citoyen normal.
   * Le Fondateur (isSuperFounder) conserve sa visibilité complète d'inspection.
   */
  const isModuleOperationalForCitizen = (id: string): boolean => {
    if (!id) return false;
    if (isSuperFounder) return true;
    if (loading && !hasCache) {
      if (ALWAYS_VISIBLE_MODULE_IDS.has(id)) return true;
      return false;
    }

    const mod = getModule(id);
    if (!mod) return false;

    // Strictement ACTIVE et visible citoyen
    if (mod.status !== 'ACTIVE' || mod.isCitizenVisible === false) {
      return false;
    }

    // Le parent éventuel doit être également ACTIVE et visible citoyen
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent && (parent.status !== 'ACTIVE' || parent.isCitizenVisible === false)) {
        return false;
      }
    }

    const drawerParentId = DRAWER_SECTION_BY_CHILD[id];
    if (drawerParentId && !isDrawerSectionEnabled(drawerParentId)) {
      return false;
    }

    return true;
  };

  const isModuleEnabled = (id: string): boolean => {
    if (isSuperFounder) return true;
    const mod = getModule(id);
    return mod ? mod.status === 'ACTIVE' : true;
  };

  const isModuleActive = (id: string): boolean => {
    if (isSuperFounder) return true;
    const mod = getModule(id);
    if (!mod) return true;
    return mod.status === 'ACTIVE';
  };

  const isModuleCitizenVisible = (id: string): boolean => {
    if (isSuperFounder) return true;
    if (loading && !hasCache) {
      if (ALWAYS_VISIBLE_MODULE_IDS.has(id)) return true;
      return false;
    }
    const mod = getModule(id);
    if (!mod) return true;
    const drawerParentId = DRAWER_SECTION_BY_CHILD[id];
    if (drawerParentId && !isDrawerSectionEnabled(drawerParentId)) {
      return false;
    }
    if (mod.parentId) {
      const parent = getModule(mod.parentId);
      if (parent && (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false)) {
        return false;
      }
    }
    return mod.status !== 'HIDDEN' && mod.status !== 'INACTIVE' && mod.isCitizenVisible !== false;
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

    // Règle stricte pour Sentinelles : la page existe toujours, mais tant que le module n'est pas ACTIVE,
    // elle affiche uniquement "Bientôt disponible" et bloque toute route ou contournement.
    if ((id === 'sentinel' || mod.parentId === 'sentinel') && status !== 'ACTIVE' && !isSuperFounder) {
      return {
        allowed: false,
        status: status === 'MAINTENANCE' ? 'MAINTENANCE' : 'COMING_SOON',
        reason: mod.comingSoonMessage || 'Bientôt disponible — Le Réseau des Sentinelles AfriSOS est en cours de déploiement.'
      };
    }

    // Super founder always bypasses operational blocks for inspection
    if (isSuperFounder) {
      return { allowed: true, status };
    }

    const drawerParentId = DRAWER_SECTION_BY_CHILD[id];
    if (drawerParentId && !isDrawerSectionEnabled(drawerParentId)) {
      const drawerParent = getModule(drawerParentId);
      return {
        allowed: false,
        status: drawerParent?.status === 'HIDDEN' ? 'HIDDEN' : 'INACTIVE',
        reason: `Le module parent "${drawerParent?.name || 'Offres et boutique'}" est actuellement désactivé.`
      };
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
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    const res = await ModuleRegistryRepository.resetModuleToDefault(moduleId, founderEmail);
    return res.success;
  };

  const resetAllModules = async (): Promise<boolean> => {
    const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';
    return ModuleRegistryRepository.resetAllToDefaults(founderEmail);
  };

  return (
    <ModuleRegistryContext.Provider
      value={{
        modules,
        modulesList,
        loading,
        hasCache,
        isSuperFounder,
        stats,
        getModule,
        getParentModule,
        getChildModules,
        getModuleStatus,
        isModuleActive,
        isModuleVisible,
        isModuleCitizenVisible,
        isModuleEnabled,
        isModuleOperationalForCitizen,
        canAccessModule,
        validateStatusChange,
        updateModule,
        setModuleStatus,
        setModuleCitizenVisibility,
        activateModule,
        deactivateModule,
        syncMissingModules,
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
  hasCache: false,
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
  getModule: (id: string) => {
    return fallbackModulesRecord[id];
  },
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
    return mod ? mod.status === 'ACTIVE' : true;
  },
  isModuleCitizenVisible: (id: string) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return true;
    return mod.status !== 'HIDDEN' && mod.status !== 'INACTIVE' && mod.isCitizenVisible !== false;
  },
  isModuleEnabled: (id: string) => {
    const mod = fallbackModulesRecord[id];
    return mod ? mod.status === 'ACTIVE' : true;
  },
  isModuleVisible: (id: string, surface?: AppSurface) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return true;
    if (mod.status === 'HIDDEN' || mod.status === 'INACTIVE' || mod.isCitizenVisible === false) return false;
    if (mod.parentId) {
      const parent = fallbackModulesRecord[mod.parentId];
      if (parent && (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false)) return false;
    }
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
  isModuleOperationalForCitizen: (id: string) => {
    const mod = fallbackModulesRecord[id];
    if (!mod) return false;
    if (mod.status !== 'ACTIVE' || mod.isCitizenVisible === false) return false;
    if (mod.parentId) {
      const parent = fallbackModulesRecord[mod.parentId];
      if (parent && (parent.status !== 'ACTIVE' || parent.isCitizenVisible === false)) return false;
    }
    return true;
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
  updateModule: async () => ({ success: false, error: 'Fallback context' }),
  setModuleStatus: async () => ({ success: false, error: 'Fallback context' }),
  setModuleCitizenVisibility: async () => ({ success: false, error: 'Fallback context' }),
  activateModule: async () => ({ success: false, error: 'Fallback context' }),
  deactivateModule: async () => ({ success: false, error: 'Fallback context' }),
  syncMissingModules: async () => ({ created: 0, total: CANONICAL_DEFAULT_MODULES.length, errors: [] }),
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
  const { getModule, isModuleCitizenVisible, isModuleActive, isSuperFounder, loading, hasCache } = useModuleRegistry();
  if (!id) {
    return { active: true, visible: true, module: undefined };
  }
  if (isSuperFounder) {
    return { active: true, visible: true, module: getModule(id) };
  }
  if (loading && !hasCache) {
    if (ALWAYS_VISIBLE_MODULE_IDS.has(id)) {
      return { active: true, visible: true, module: undefined };
    }
    return { active: false, visible: false, module: undefined };
  }
  try {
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



/**
 * Vrai UNIQUEMENT si le Fondateur a coupé cette fonction (module trouvé dans le registre ET désactivé/masqué pour les citoyens).
 * Pendant le chargement, ou si le module est inconnu, ou pour le Fondateur : jamais bloqué (on ne casse rien par défaut).
 */
export const useFeatureBlocked = (id: string): boolean => {
  const { getModule, isModuleCitizenVisible, isModuleActive, isSuperFounder, loading, hasCache } = useModuleRegistry();
  if (!id || isSuperFounder) return false;
  if (loading && !hasCache) return false;
  try {
    const mod = getModule(id);
    if (!mod) return false;
    return !(isModuleCitizenVisible(id) && isModuleActive(id));
  } catch {
    return false;
  }
};
