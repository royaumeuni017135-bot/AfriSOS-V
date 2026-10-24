import { doc, getDoc, setDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export type HomeSectionId =
  | 'zone_header'
  | 'quick_actions'
  | 'trends'
  | 'vigilance'
  | 'community_feed'
  | 'complementary_modules';

export interface HomeSectionItemConfig {
  id: HomeSectionId;
  label: string;
  description: string;
  enabled: boolean;
  order: number;
}

export type QuickActionId =
  | 'trip_protection'
  | 'family'
  | 'services'
  | 'publish_photo'
  | 'publish_video'
  | 'report_incident'
  | 'live_map'
  | 'raphael_ia'
  | 'explore_zone';

export interface QuickActionItemConfig {
  id: QuickActionId;
  label: string;
  subtitle: string;
  enabled: boolean;
  order: number;
}

export interface QuickActionsOrganizationConfig {
  layout: 'horizontal' | 'grid';
  columns: 2 | 3 | 4;
  density: 'compact' | 'comfortable';
  items: QuickActionItemConfig[];
}

export type ComplementaryModuleId =
  | 'trip_protection'
  | 'publications'
  | 'services'
  | 'expired';

export interface ComplementaryModuleItemConfig {
  id: ComplementaryModuleId;
  label: string;
  subtitle: string;
  enabled: boolean;
  order: number;
}

export interface ComplementaryModulesOrganizationConfig {
  columns: 1 | 2 | 3;
  density: 'compact' | 'comfortable';
  items: ComplementaryModuleItemConfig[];
}

export type BottomNavPresentationMode = 'floating' | 'fixed';
export type PcRightDrawerDefaultMode = 'auto' | 'open' | 'collapsed';

export interface HomeNavigationConfig {
  mode: BottomNavPresentationMode;
  showCollapseToggle: boolean;
  pcRightDrawerDefault: PcRightDrawerDefaultMode;
}

export interface HomeStudioSnapshotData {
  syncAndroidAndPc: boolean;
  androidSections: HomeSectionItemConfig[];
  pcSections: HomeSectionItemConfig[];
  quickActions: QuickActionsOrganizationConfig;
  complementaryModules: ComplementaryModulesOrganizationConfig;
  navigation: HomeNavigationConfig;
}

export interface HomeStudioConfig extends HomeStudioSnapshotData {
  version: number;
  updatedAt: string;
  updatedBy: string;
  previousValidConfig?: HomeStudioSnapshotData | null;
  previousUpdatedAt?: string | null;
  previousUpdatedBy?: string | null;
}

export const DEFAULT_HOME_SECTIONS: HomeSectionItemConfig[] = [
  {
    id: 'quick_actions',
    label: 'Actions rapides',
    description: 'Accès direct aux actions clés : Mon trajet, Cercle familial (masqué en bêta), Services & Dépannage, Raphaël IA.',
    enabled: true,
    order: 0
  },
  {
    id: 'vigilance',
    label: 'Situation Vigilance',
    description: 'Ligne d\'état unique avec accès au détail de la vigilance (Incidents, Perturbations, Critiques).',
    enabled: true,
    order: 1
  },
  {
    id: 'community_feed',
    label: 'Dans ton quartier',
    description: 'Fil vertical à une colonne des publications citoyennes et annonces épinglées.',
    enabled: true,
    order: 2
  },
  {
    id: 'trends',
    label: 'Tendances & Annonces',
    description: 'Carrousel horizontal des alertes prioritaires, annonces du Fondateur et publications épinglées.',
    enabled: false,
    order: 3
  },
  {
    id: 'complementary_modules',
    label: 'Modules complémentaires',
    description: 'Cartes d\'accès aux modules Mon Trajet, Publications, Services Pro et Expirés.',
    enabled: false,
    order: 4
  },
  {
    id: 'zone_header',
    label: 'En-tête & Informations de zone',
    description: 'Bandeau territorial compact avec statut de la ville et raccourcis photo/vidéo.',
    enabled: false,
    order: 5
  }
];

export const DEFAULT_QUICK_ACTIONS_ITEMS: QuickActionItemConfig[] = [
  {
    id: 'trip_protection',
    label: 'Mon trajet',
    subtitle: 'Protection itinéraire',
    enabled: true,
    order: 0
  },
  {
    id: 'family',
    label: 'Cercle familial',
    subtitle: 'Suivi & sécurité proches',
    enabled: false,
    order: 1
  },
  {
    id: 'services',
    label: 'Services & Dépannage',
    subtitle: "Numéros d'urgence & secours 24/7",
    enabled: true,
    order: 2
  },
  {
    id: 'raphael_ia',
    label: 'Raphaël IA',
    subtitle: 'Copilote de sécurité',
    enabled: true,
    order: 3
  },
  {
    id: 'publish_photo',
    label: 'Photo terrain',
    subtitle: 'Publier une photo',
    enabled: false,
    order: 4
  },
  {
    id: 'publish_video',
    label: 'Vidéo terrain',
    subtitle: 'Publier une vidéo',
    enabled: false,
    order: 5
  },
  {
    id: 'explore_zone',
    label: 'Explorer',
    subtitle: 'Numéros & lieux utiles',
    enabled: false,
    order: 6
  }
];

export const DEFAULT_COMPLEMENTARY_MODULES_ITEMS: ComplementaryModuleItemConfig[] = [
  {
    id: 'trip_protection',
    label: 'Mon Trajet',
    subtitle: 'Protection itinéraire',
    enabled: true,
    order: 0
  },
  {
    id: 'publications',
    label: 'Publications',
    subtitle: 'Photos & vidéos',
    enabled: true,
    order: 1
  },
  {
    id: 'services',
    label: 'Services Pro',
    subtitle: 'Dépannage & Sécurité',
    enabled: true,
    order: 2
  },
  {
    id: 'expired',
    label: 'Expirés',
    subtitle: 'Alertes terminées',
    enabled: true,
    order: 3
  }
];

export const DEFAULT_HOME_STUDIO_CONFIG: HomeStudioConfig = {
  syncAndroidAndPc: true,
  androidSections: DEFAULT_HOME_SECTIONS.map(s => ({ ...s })),
  pcSections: DEFAULT_HOME_SECTIONS.map(s => ({ ...s })),
  quickActions: {
    layout: 'horizontal',
    columns: 3,
    density: 'compact',
    items: DEFAULT_QUICK_ACTIONS_ITEMS.map(i => ({ ...i }))
  },
  complementaryModules: {
    columns: 2,
    density: 'compact',
    items: DEFAULT_COMPLEMENTARY_MODULES_ITEMS.map(i => ({ ...i }))
  },
  navigation: {
    mode: 'floating',
    showCollapseToggle: true,
    pcRightDrawerDefault: 'auto'
  },
  version: 1,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
  previousValidConfig: null,
  previousUpdatedAt: null,
  previousUpdatedBy: null
};

const LOCAL_CACHE_KEY = 'afrisos_home_studio_config_cache_v1';

function normalizeSections(
  incoming: Partial<HomeSectionItemConfig>[] | undefined
): HomeSectionItemConfig[] {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return DEFAULT_HOME_SECTIONS.map(s => ({ ...s }));
  }

  const byId = new Map<HomeSectionId, Partial<HomeSectionItemConfig>>();
  incoming.forEach(item => {
    if (item && item.id) {
      byId.set(item.id as HomeSectionId, item);
    }
  });

  const merged: HomeSectionItemConfig[] = DEFAULT_HOME_SECTIONS.map((def, idx) => {
    const found = byId.get(def.id);
    return {
      id: def.id,
      label: def.label,
      description: def.description,
      enabled: typeof found?.enabled === 'boolean' ? found.enabled : def.enabled,
      order: typeof found?.order === 'number' ? found.order : idx
    };
  });

  return merged
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx }));
}

function normalizeQuickActions(
  incoming: Partial<QuickActionsOrganizationConfig> | undefined
): QuickActionsOrganizationConfig {
  const layout = incoming?.layout === 'grid' ? 'grid' : 'horizontal';
  const columns =
    incoming?.columns === 2 || incoming?.columns === 3 || incoming?.columns === 4
      ? incoming.columns
      : 3;
  const density = incoming?.density === 'comfortable' ? 'comfortable' : 'compact';

  const byId = new Map<QuickActionId, Partial<QuickActionItemConfig>>();
  if (Array.isArray(incoming?.items)) {
    incoming!.items.forEach(item => {
      if (item && item.id) {
        byId.set(item.id as QuickActionId, item);
      }
    });
  }

  const items = DEFAULT_QUICK_ACTIONS_ITEMS.map((def, idx) => {
    const found = byId.get(def.id);
    return {
      id: def.id,
      label: def.label,
      subtitle: def.subtitle,
      enabled: typeof found?.enabled === 'boolean' ? found.enabled : def.enabled,
      order: typeof found?.order === 'number' ? found.order : idx
    };
  })
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx }));

  return { layout, columns, density, items };
}

function normalizeComplementaryModules(
  incoming: Partial<ComplementaryModulesOrganizationConfig> | undefined
): ComplementaryModulesOrganizationConfig {
  const columns =
    incoming?.columns === 1 || incoming?.columns === 2 || incoming?.columns === 3
      ? incoming.columns
      : 2;
  const density = incoming?.density === 'comfortable' ? 'comfortable' : 'compact';

  const byId = new Map<ComplementaryModuleId, Partial<ComplementaryModuleItemConfig>>();
  if (Array.isArray(incoming?.items)) {
    incoming!.items.forEach(item => {
      if (item && item.id) {
        byId.set(item.id as ComplementaryModuleId, item);
      }
    });
  }

  const items = DEFAULT_COMPLEMENTARY_MODULES_ITEMS.map((def, idx) => {
    const found = byId.get(def.id);
    return {
      id: def.id,
      label: def.label,
      subtitle: def.subtitle,
      enabled: typeof found?.enabled === 'boolean' ? found.enabled : def.enabled,
      order: typeof found?.order === 'number' ? found.order : idx
    };
  })
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx }));

  return { columns, density, items };
}

function normalizeNavigation(
  incoming: Partial<HomeNavigationConfig> | undefined
): HomeNavigationConfig {
  const mode: BottomNavPresentationMode =
    incoming?.mode === 'fixed' ? 'fixed' : 'floating';
  const showCollapseToggle =
    typeof incoming?.showCollapseToggle === 'boolean'
      ? incoming.showCollapseToggle
      : true;
  const pcRightDrawerDefault: PcRightDrawerDefaultMode =
    incoming?.pcRightDrawerDefault === 'open' ||
    incoming?.pcRightDrawerDefault === 'collapsed'
      ? incoming.pcRightDrawerDefault
      : 'auto';

  return {
    mode,
    showCollapseToggle,
    pcRightDrawerDefault
  };
}

function normalizeSnapshotData(raw: Partial<HomeStudioSnapshotData> | undefined): HomeStudioSnapshotData {
  const syncAndroidAndPc =
    typeof raw?.syncAndroidAndPc === 'boolean' ? raw.syncAndroidAndPc : true;
  const androidSections = normalizeSections(raw?.androidSections);
  const pcSections = syncAndroidAndPc
    ? androidSections.map(s => ({ ...s }))
    : normalizeSections(raw?.pcSections);

  return {
    syncAndroidAndPc,
    androidSections,
    pcSections,
    quickActions: normalizeQuickActions(raw?.quickActions),
    complementaryModules: normalizeComplementaryModules(raw?.complementaryModules),
    navigation: normalizeNavigation(raw?.navigation)
  };
}

export function normalizeHomeStudioConfig(
  raw: Partial<HomeStudioConfig> | undefined | null
): HomeStudioConfig {
  if (!raw) {
    return {
      ...DEFAULT_HOME_STUDIO_CONFIG,
      androidSections: DEFAULT_HOME_SECTIONS.map(s => ({ ...s })),
      pcSections: DEFAULT_HOME_SECTIONS.map(s => ({ ...s }))
    };
  }

  const base = normalizeSnapshotData(raw);
  const previousValidConfig = raw.previousValidConfig
    ? normalizeSnapshotData(raw.previousValidConfig)
    : null;

  return {
    ...base,
    version: typeof raw.version === 'number' ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'system',
    previousValidConfig,
    previousUpdatedAt: raw.previousUpdatedAt || null,
    previousUpdatedBy: raw.previousUpdatedBy || null
  };
}

function readCachedConfig(): HomeStudioConfig {
  if (typeof window === 'undefined') return DEFAULT_HOME_STUDIO_CONFIG;
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return DEFAULT_HOME_STUDIO_CONFIG;
    return normalizeHomeStudioConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_HOME_STUDIO_CONFIG;
  }
}

function writeCachedConfig(config: HomeStudioConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota warnings
  }
}

/**
 * Service Souverain du Studio de l'Accueil (publicConfig/homeStudio)
 * Lecture publique pour l'accueil citoyen ; écriture réservée au Fondateur vérifié par Firestore Rules.
 */
export class HomeStudioService {
  static subscribeConfig(onUpdate: (config: HomeStudioConfig) => void): () => void {
    // 1. Provide immediate cached or safe default value to avoid layout shift
    onUpdate(readCachedConfig());

    if (!db) {
      return () => {};
    }

    const docRef = doc(db, 'publicConfig', 'homeStudio');
    return onSnapshot(
      docRef,
      snap => {
        if (snap.exists()) {
          const normalized = normalizeHomeStudioConfig(snap.data() as Partial<HomeStudioConfig>);
          writeCachedConfig(normalized);
          onUpdate(normalized);
        } else {
          onUpdate(DEFAULT_HOME_STUDIO_CONFIG);
        }
      },
      err => {
        console.warn('[HomeStudioService] Subscription fallback to safe config:', err);
        onUpdate(readCachedConfig());
      }
    );
  }

  static async getConfig(): Promise<HomeStudioConfig> {
    if (!db) return readCachedConfig();
    try {
      const docRef = doc(db, 'publicConfig', 'homeStudio');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const normalized = normalizeHomeStudioConfig(snap.data() as Partial<HomeStudioConfig>);
        writeCachedConfig(normalized);
        return normalized;
      }
    } catch (err) {
      console.warn('[HomeStudioService] getConfig error:', err);
    }
    return readCachedConfig();
  }

  /**
   * Publie une nouvelle configuration de l'accueil tout en archivant automatiquement
   * la dernière configuration valide pour permettre une restauration en un clic.
   */
  static async publishConfig(
    draft: HomeStudioSnapshotData,
    founderEmail: string
  ): Promise<{ success: boolean; config?: HomeStudioConfig; error?: string }> {
    try {
      const current = await this.getConfig();
      const normalizedDraft = normalizeSnapshotData(draft);

      const previousSnapshot: HomeStudioSnapshotData = {
        syncAndroidAndPc: current.syncAndroidAndPc,
        androidSections: current.androidSections.map(s => ({ ...s })),
        pcSections: current.pcSections.map(s => ({ ...s })),
        quickActions: {
          ...current.quickActions,
          items: current.quickActions.items.map(i => ({ ...i }))
        },
        complementaryModules: {
          ...current.complementaryModules,
          items: current.complementaryModules.items.map(i => ({ ...i }))
        },
        navigation: { ...current.navigation }
      };

      const nowIso = new Date().toISOString();
      const nextVersion = (current.version || 1) + 1;

      const finalConfig: HomeStudioConfig = {
        ...normalizedDraft,
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: founderEmail || 'founder',
        previousValidConfig: previousSnapshot,
        previousUpdatedAt: current.updatedAt || nowIso,
        previousUpdatedBy: current.updatedBy || 'system'
      };

      const docRef = doc(db, 'publicConfig', 'homeStudio');
      await setDoc(docRef, finalConfig);
      writeCachedConfig(finalConfig);

      // Journalisation dans deploymentAuditLogs
      try {
        const enabledAndroid = finalConfig.androidSections.filter(s => s.enabled).map(s => s.id).join(', ');
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: nowIso,
          who: founderEmail || 'founder',
          action: 'PUBLISH_HOME_STUDIO_CONFIG',
          targetId: 'publicConfig/homeStudio',
          details: `Publication Studio Accueil v${nextVersion} : nav=${finalConfig.navigation.mode}, sectionsAndroid=[${enabledAndroid}], quickActions=${finalConfig.quickActions.layout}(${finalConfig.quickActions.columns}col), modules=${finalConfig.complementaryModules.columns}col`
        });
      } catch (auditErr) {
        console.warn('[HomeStudioService] Audit log non-blocking warning:', auditErr);
      }

      return { success: true, config: finalConfig };
    } catch (err: any) {
      console.error('[HomeStudioService] publishConfig error:', err);
      return {
        success: false,
        error: err?.message || 'Impossible de publier la configuration dans publicConfig/homeStudio'
      };
    }
  }

  /**
   * Restaure la dernière configuration valide archivée dans previousValidConfig
   */
  static async restorePreviousValidConfig(
    founderEmail: string
  ): Promise<{ success: boolean; config?: HomeStudioConfig; error?: string }> {
    try {
      const current = await this.getConfig();
      if (!current.previousValidConfig) {
        return {
          success: false,
          error: 'Aucune configuration précédente archivée à restaurer.'
        };
      }

      const restoredSnapshot = normalizeSnapshotData(current.previousValidConfig);
      const currentAsBackup: HomeStudioSnapshotData = {
        syncAndroidAndPc: current.syncAndroidAndPc,
        androidSections: current.androidSections.map(s => ({ ...s })),
        pcSections: current.pcSections.map(s => ({ ...s })),
        quickActions: {
          ...current.quickActions,
          items: current.quickActions.items.map(i => ({ ...i }))
        },
        complementaryModules: {
          ...current.complementaryModules,
          items: current.complementaryModules.items.map(i => ({ ...i }))
        },
        navigation: { ...current.navigation }
      };

      const nowIso = new Date().toISOString();
      const nextVersion = (current.version || 1) + 1;

      const finalConfig: HomeStudioConfig = {
        ...restoredSnapshot,
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: founderEmail || 'founder',
        previousValidConfig: currentAsBackup,
        previousUpdatedAt: current.updatedAt,
        previousUpdatedBy: current.updatedBy
      };

      const docRef = doc(db, 'publicConfig', 'homeStudio');
      await setDoc(docRef, finalConfig);
      writeCachedConfig(finalConfig);

      try {
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: nowIso,
          who: founderEmail || 'founder',
          action: 'RESTORE_HOME_STUDIO_CONFIG',
          targetId: 'publicConfig/homeStudio',
          details: `Restauration de la dernière configuration valide du Studio de l'Accueil (v${nextVersion})`
        });
      } catch (auditErr) {
        console.warn('[HomeStudioService] Audit log non-blocking warning:', auditErr);
      }

      return { success: true, config: finalConfig };
    } catch (err: any) {
      console.error('[HomeStudioService] restorePreviousValidConfig error:', err);
      return {
        success: false,
        error: err?.message || 'Échec de la restauration de la dernière configuration valide'
      };
    }
  }
}
