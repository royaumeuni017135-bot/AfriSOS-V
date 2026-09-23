export interface RaphaelSkill {
  id: string;
  name: string;
  description: string;
  unlockedAt?: string;
  levelRequired: number;
}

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

export const RAPHAEL_SKILLS_CATALOG: RaphaelSkill[] = [
  {
    id: 'spatial_intelligence',
    name: 'Intelligence Spatiale',
    description: 'Cartographie augmentée et calcul préventif des itinéraires d\'évitement.',
    levelRequired: 1
  },
  {
    id: 'risk_anticipation',
    name: 'Anticipation des Menaces',
    description: 'Déduction proactive des risques d\'agression ou d\'embouteillage par corrélation d\'anomalies.',
    levelRequired: 3
  },
  {
    id: 'crisis_communication',
    name: 'Liaison de Crise',
    description: 'Réseau de communication prioritaire avec les Sapeurs-Pompiers (GSPM) et la Police Secours.',
    levelRequired: 5
  },
  {
    id: 'sentinel_coordination',
    name: 'Coordination Citoyenne',
    description: 'Ralliement et activation automatique des Sentinelles de quartier à proximité.',
    levelRequired: 8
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
