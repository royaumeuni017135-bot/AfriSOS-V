export type RaphaelEvolutionStage = 
  | 'RAPHAEL_INITIE'        // Raphaël (Niveau 1-4)
  | 'RAPHAEL_SAGE'          // Raphaël Sage (Niveau 5-9)
  | 'RAPHAEL_GRAND_SAGE'    // Raphaël Grand Sage (Niveau 10-14)
  | 'RAPHAEL_SOUVERAIN';    // Raphaël Souverain (Niveau 15+)

export interface RaphaelProgress {
  userId: string;
  xp: number;
  level: number;
  evolution: RaphaelEvolutionStage;
  skills: Record<string, boolean>; // skillId -> unlocked
  unlockedFeatures: string[]; // list of featureId that the user has unlocked locally
  missionsCompleted: string[]; // List of completed mission identifiers
  conditionsProgress: Record<string, any>; // tracking values for unlocked features (e.g. number of uses)
  createdAt: string;
  updatedAt: string;
}

export interface RaphaelFeature {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  requiredLevel: number;
  requiredXp: number;
  requiredSkills: string[];
  requiredMissions: string[];
  evolutionRequired: RaphaelEvolutionStage;
  deploymentStatus: 'ACTIVE' | 'LOCKED' | 'DISABLED' | 'COMING_SOON';
  createdAt: string;
  updatedAt: string;
}

export interface RaphaelSkillNode {
  id: string;
  name: string;
  description: string;
  branch: 'core' | 'mobility' | 'safety' | 'community' | string;
  requiredLevel: number;
  requiredXp: number;
  prerequisiteSkillIds: string[];
  requiredMissions: string[];
  order: number;
  position: { x: number; y: number }; // Coordinate space mapping for visually designing the node layout
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RaphaelSkillStatus = 'LOCKED' | 'AVAILABLE' | 'UNLOCKED' | 'DISABLED';

export const INITIAL_SKILL_TREE: RaphaelSkillNode[] = [
  // NOYAU CENTRAL
  {
    id: 'raphael_nexus',
    name: 'Noyau de Conscience',
    description: 'Noyau central de Raphaël, permettant la compréhension sémantique de base et l\'analyse territoriale passive.',
    branch: 'core',
    requiredLevel: 1,
    requiredXp: 0,
    prerequisiteSkillIds: [],
    requiredMissions: [],
    order: 1,
    position: { x: 0, y: 0 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // BRANCHE MOBILITÉ & ITINÉRAIRES (MOBILITY)
  {
    id: 'spatial_intelligence',
    name: 'Intelligence Spatiale',
    description: 'Analyse vectorielle avancée permettant d\'intégrer les interruptions de voies en temps réel sur la carte.',
    branch: 'mobility',
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 2,
    position: { x: -150, y: 100 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'risk_anticipation',
    name: 'Anticipation des Menaces',
    description: 'Algorithme prédictif évaluant la dangerosité des rues de traverse par corrélation de faits d\'agression.',
    branch: 'mobility',
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 3,
    position: { x: -200, y: 220 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'predictive_rerouting',
    name: 'Recalcul Préventif',
    description: 'Calcul dynamique d\'itinéraires alternatifs ultra-sécurisés contournant proactivement les rassemblements de foule.',
    branch: 'mobility',
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 4,
    position: { x: -250, y: 340 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // BRANCHE PROTECTION & SECOURS (SAFETY)
  {
    id: 'crisis_communication',
    name: 'Liaison de Crise',
    description: 'Canal de cryptage reliant directement le copilote avec les répartiteurs d\'urgence GSPM et Police Secours.',
    branch: 'safety',
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 5,
    position: { x: 150, y: 100 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'priority_broadcasting',
    name: 'Diffusion d\'Urgence',
    description: 'Diffusion d\'alertes ultra-haute priorité géo-localisées pour prévenir les utilisateurs dans un périmètre à risque.',
    branch: 'safety',
    requiredLevel: 5,
    requiredXp: 600,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 6,
    position: { x: 200, y: 220 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'armor_shield',
    name: 'Bouclier Citoyen',
    description: 'Activation d\'un corridor de déplacement sous escorte collaborative virtuelle et suivi continu en direct.',
    branch: 'safety',
    requiredLevel: 10,
    requiredXp: 1500,
    prerequisiteSkillIds: ['priority_broadcasting'],
    requiredMissions: [],
    order: 7,
    position: { x: 250, y: 340 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // BRANCHE CITOYENNETÉ & SENTINELLES (COMMUNITY)
  {
    id: 'sentinel_coordination',
    name: 'Coordination Citoyenne',
    description: 'Ralliement et activation coordonnée des Sentinelles AfriSOS volontaires les plus proches en cas d\'alerte.',
    branch: 'community',
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 8,
    position: { x: 0, y: 150 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'citizen_corroboration',
    name: 'Corroboration Décentralisée',
    description: 'Protocole de vote et consensus citoyen permettant de valider ou lever un signalement suspect sur la carte.',
    branch: 'community',
    requiredLevel: 7,
    requiredXp: 900,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 9,
    position: { x: 0, y: 280 },
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export const INITIAL_FEATURES: RaphaelFeature[] = [
  {
    id: 'basic_conversation',
    name: 'Dialogue de Base',
    description: 'Conversation standard et synthèses de risques territoriaux en temps réel.',
    category: 'core',
    enabled: true,
    requiredLevel: 1,
    requiredXp: 0,
    requiredSkills: [],
    requiredMissions: [],
    evolutionRequired: 'RAPHAEL_INITIE',
    deploymentStatus: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'advanced_trip_analysis',
    name: 'Analyse Avancée de Trajet',
    description: 'Calcul préventif d\'évitement et de sécurisation active des corridors de déplacement.',
    category: 'mobility',
    enabled: true,
    requiredLevel: 3,
    requiredXp: 300,
    requiredSkills: ['spatial_intelligence'],
    requiredMissions: [],
    evolutionRequired: 'RAPHAEL_INITIE',
    deploymentStatus: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'crisis_hotline_dial',
    name: 'Liaison Secours Directe',
    description: 'Déclenchement prioritaire et routage vers la Police Secours et les Sapeurs-Pompiers Militaires.',
    category: 'safety',
    enabled: true,
    requiredLevel: 5,
    requiredXp: 1000,
    requiredSkills: ['crisis_communication'],
    requiredMissions: [],
    evolutionRequired: 'RAPHAEL_SAGE',
    deploymentStatus: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];
