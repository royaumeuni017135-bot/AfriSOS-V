export type ModuleStatus = 
  | 'ACTIVE' 
  | 'INACTIVE' 
  | 'COMING_SOON' 
  | 'MAINTENANCE' 
  | 'HIDDEN' 
  | 'ERROR';

export type RaphaelSkillsMode = 'ACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN';

export type ModuleCategory = 
  | 'core'           // Cœur & Navigation fondamentale
  | 'safety'         // Sécurité & Alertes d'urgence
  | 'intelligence'   // Intelligence Territoriale & IA
  | 'mobility'       // Mobilité & Trajets protégés
  | 'community'      // Communauté, Sentinelles & Proches
  | 'services'       // Services & Dépannage d'urgence
  | 'business'       // Entreprises, Flottes & Comptes Pro
  | 'finance'        // Portefeuille & Finances
  | 'account'        // Compte & Profil Citoyen
  | 'support'        // Assistance & FAQ
  | 'system'         // Système, Diagnostic & PWA
  | 'founder';       // Commandement Suprême Fondateur

export type ModuleAccessRole = 'GUEST' | 'USER' | 'SENTINEL' | 'ADMIN' | 'FOUNDER';

export type AppSurface = 'nav' | 'drawer' | 'explore' | 'profile' | 'home' | 'settings';

export interface SystemModuleConfig {
  id: string;
  name: string;
  shortDescription: string;
  description: string;
  category: ModuleCategory;
  status: ModuleStatus;
  mode?: RaphaelSkillsMode;
  route: string;
  componentName: string;
  
  // Hiérarchie Parent / Enfant (Déploiement Souverain)
  parentId?: string; // ID du module parent (ex: 'report', 'map', 'copilot')
  isSubFeature?: boolean; // Vrai si sous-fonctionnalité/élément enfant
  isRequiredForParent?: boolean; // Indispensable pour le parent (ne peut être désactivé sans incohérence)
  childrenIds?: string[]; // IDs des éléments enfants
  featureOrder?: number; // Ordre d'affichage dans la hiérarchie

  // Access control
  allowGuest: boolean;
  allowUser: boolean;
  allowedRoles: ModuleAccessRole[];
  
  // Surfaces visibility
  showInNav: boolean;
  showInDrawer: boolean;
  showInExplore: boolean;
  showInProfile?: boolean;
  showInHome?: boolean;
  isCitizenVisible?: boolean; // Visibilité citoyenne indépendante (AFFICHÉ / MASQUÉ)
  
  // Custom messages
  maintenanceMessage?: string;
  comingSoonMessage?: string;
  
  // Technical metadata
  dependencies?: string[];
  sensitiveFeatures?: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface ModuleRegistryStats {
  total: number;
  active: number;
  inactive: number;
  maintenance: number;
  comingSoon: number;
  hidden: number;
  error: number;
}
