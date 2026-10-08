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
  branch: 'core' | 'mobility' | 'safety' | 'community' | 'voice' | 'cognition' | string;
  rank: number; // 0 for core, 1 to 5 for branches
  requiredLevel: number;
  requiredXp: number;
  prerequisiteSkillIds: string[];
  requiredMissions: string[];
  order: number;
  position?: { x: number; y: number };
  enabled: boolean;
  partnershipRequired?: boolean;
  partnerName?: string;
  impactType?: 'gemini_tool' | 'prompt_directive' | 'knowledge_entry' | 'physical_safety_feature' | 'none';
  impactDetail?: string;
  isPhysicalSafety?: boolean;
  purchasable?: boolean;
  price?: number;
  createdAt: string;
  updatedAt: string;
}

export type RaphaelSkillStatus = 'LOCKED' | 'AVAILABLE' | 'UNLOCKED' | 'DISABLED' | 'PARTNERSHIP_REQUIRED';

// Liste souveraine des IDs officiels touchant à la sécurité physique et aux secours
export const PHYSICAL_SAFETY_SKILL_IDS = new Set<string>([
  'spatial_intelligence',
  'risk_anticipation',
  'predictive_rerouting',
  'sentinel_coordination',
  'armor_shield',
  'priority_broadcasting',
  'crisis_communication',
  'night_guard',
  'sentinel_call',
  'phone_voice_sos',
  'family_watch'
]);

export function isPhysicalSafetySkill(node: RaphaelSkillNode | { id: string; branch?: string; isPhysicalSafety?: boolean; impactType?: string }): boolean {
  if (node.isPhysicalSafety === true) return true;
  if (node.branch === 'safety') return true;
  if (node.impactType === 'physical_safety_feature') return true;
  if (PHYSICAL_SAFETY_SKILL_IDS.has(node.id)) return true;
  return false;
}

export const INITIAL_SKILL_TREE: RaphaelSkillNode[] = [
  // ==================== NOYAU CENTRAL (RANG 0) ====================
  {
    id: 'raphael_nexus',
    name: 'Noyau de Conscience',
    description: 'Noyau central souverain de Raphaël, permettant la compréhension sémantique de base, le dialogue chaleureux et la conscience territoriale continue.',
    branch: 'core',
    rank: 0,
    requiredLevel: 1,
    requiredXp: 0,
    prerequisiteSkillIds: [],
    requiredMissions: [],
    order: 1,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 300,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ==================== BRANCHE 1 : MOBILITÉ & ITINÉRAIRES ====================
  {
    id: 'spatial_intelligence',
    name: 'Intelligence Spatiale',
    description: 'Analyse vectorielle spatiale intégrant les perturbations de circulation et barrages en temps réel sur la carte.',
    branch: 'mobility',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 2,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getIncidentsNearby',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'risk_anticipation',
    name: 'Anticipation des Menaces',
    description: 'Calcul prédictif d\'évaluation des axes urbains par corrélation d\'incidents et d\'alertes récentes.',
    branch: 'mobility',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 3,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getRiskIndex',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'predictive_rerouting',
    name: 'Recalcul Préventif',
    description: 'Signaler en direct les obstacles, incidents et ralentissements sur le tracé de votre trajet protégé.',
    branch: 'mobility',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 4,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getActiveRoute',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'heatmap_zones',
    name: 'Carte de Chaleur des Zones',
    description: 'Cartographie thermique micro-locale de densité criminelle et de zones de vigilance renforcée.',
    branch: 'mobility',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['predictive_rerouting'],
    requiredMissions: [],
    order: 5,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 600,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'itinerary_oracle',
    name: 'Oracle d\'Itinéraire',
    description: 'Modèle décisionnel autonome anticipant les congestions majeures et périls avant le départ.',
    branch: 'mobility',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['heatmap_zones'],
    requiredMissions: [],
    order: 6,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 900,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ==================== BRANCHE 2 : PROTECTION & SECOURS ====================
  {
    id: 'crisis_communication',
    name: 'Liaison de Crise',
    description: 'Canal direct prioritaire et consignes d\'urgence immédiates avec les services de secours (SAMU, Police Secours).',
    branch: 'safety',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 7,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'priority_broadcasting',
    name: 'Diffusion d\'Urgence',
    description: 'Diffusion géociblée d\'alertes communautaires aux citoyens situés dans le périmètre direct de l\'événement.',
    branch: 'safety',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 8,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'armor_shield',
    name: 'Bouclier Citoyen',
    description: 'Déclenchement d\'une escorte virtuelle bienveillante et suivi de trajet télémétrique en direct.',
    branch: 'safety',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['priority_broadcasting'],
    requiredMissions: [],
    order: 9,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'family_watch',
    name: 'Veille des Proches',
    description: 'Interconnexion instantanée avec le Cercle Familial AfriSOS en cas d\'alerte ou d\'absence prolongée.',
    branch: 'safety',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['armor_shield'],
    requiredMissions: [],
    order: 10,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'night_guard',
    name: 'Garde de Nuit',
    description: 'Mode sentinelle nocturne automatique surveillant activement les zones sombres et calmes entre 22h et 6h.',
    branch: 'safety',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['family_watch'],
    requiredMissions: [],
    order: 11,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ==================== BRANCHE 3 : COMMUNAUTÉ & SENTINELLES ====================
  {
    id: 'sentinel_coordination',
    name: 'Coordination Citoyenne',
    description: 'Appel et synchronisation des Sentinelles de Quartier référentes pour sécuriser la zone.',
    branch: 'community',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 12,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'triggerNearestSentinelAlert',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'citizen_corroboration',
    name: 'Corroboration Décentralisée',
    description: 'Protocole de validation et consensus participatif pour certifier la véracité des faits signalés.',
    branch: 'community',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 13,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getNeighborhoodStatus',
    purchasable: false,
    price: 400,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'sentinel_call',
    name: 'Appel des Sentinelles',
    description: 'Mobilisation d\'urgence des Sentinelles certifiées pour mission de vérification terrain et levée de doute.',
    branch: 'community',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 400,
    prerequisiteSkillIds: ['citizen_corroboration'],
    requiredMissions: [],
    order: 14,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'rumor_check',
    name: 'Anti-rumeur',
    description: "Colle une rumeur reçue (WhatsApp, Facebook) : Raphaël la compare aux incidents réels de ta zone. (Annonce toujours la source et les limites ; NON_CONFIRME ne signifie pas faux ; ne vérifie jamais les rumeurs ciblant une personne nommée ou un groupe ethnique/religieux ; urgence réelle -> 170/110, 180, 185 + SOS).",
    branch: 'community',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 14,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'checkRumor',
    partnershipRequired: false,
    purchasable: false,
    price: 500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'walking_companion',
    name: 'Compagnon de marche',
    description: 'Accompagnement sécurisé des trajets pédestres avec relances et déclenchement d’alerte en cas de dépassement d’ETA.',
    branch: 'mobility',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 350,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 27,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'startWalkSession',
    partnershipRequired: false,
    purchasable: false,
    price: 700,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'neighborhood_twin',
    name: 'Jumeau de quartier',
    description: 'Agrégation statistique des incidents passés par tranche horaire et par type pour évaluer le profil de risque d’un quartier.',
    branch: 'mobility',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 550,
    prerequisiteSkillIds: ['walking_companion'],
    requiredMissions: [],
    order: 28,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getTimeRiskProfile',
    partnershipRequired: false,
    purchasable: false,
    price: 600,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'provider_check',
    name: 'Vérification de Prestataire',
    description: 'Vérification et certification des prestataires de services locaux par recoupement d’avis et d’historique.',
    branch: 'community',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 350,
    prerequisiteSkillIds: ['citizen_corroboration'],
    requiredMissions: [],
    order: 15,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getProviderHistory',
    partnershipRequired: false,
    purchasable: false,
    price: 450,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'ride_witness',
    name: 'Témoin de Trajet',
    description: 'Enregistrement et traçabilité sécurisée des courses et déplacements en transport.',
    branch: 'mobility',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 29,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'saveRideRecord',
    partnershipRequired: false,
    purchasable: false,
    price: 400,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'neighborhood_report',
    name: 'Rapport de Quartier',
    description: 'Génération automatique de bilans hebdomadaires de tranquillité et de salubrité pour les comités locaux.',
    branch: 'community',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 600,
    prerequisiteSkillIds: ['sentinel_call'],
    requiredMissions: [],
    order: 15,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'council_of_elders',
    name: 'Conseil des Sages',
    description: 'Instance consultative de modération et d\'arbitrage citoyen pour la réputation et l\'honneur des membres.',
    branch: 'community',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 1000,
    prerequisiteSkillIds: ['neighborhood_report'],
    requiredMissions: [],
    order: 16,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 800,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ==================== BRANCHE 4 : VOIX & PAROLE ====================
  {
    id: 'voice_listen',
    name: 'Écoute',
    description: 'Reconnaissance vocale Speech-to-Text permettant de dialoguer avec Raphaël les mains libres en marchant.',
    branch: 'voice',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 17,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: true,
    price: 500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'voice_speak',
    name: 'Parole',
    description: 'Synthèse vocale expressive francophone lisant les consignes et analyses de Raphaël à voix haute.',
    branch: 'voice',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 100,
    prerequisiteSkillIds: ['voice_listen'],
    requiredMissions: [],
    order: 18,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: true,
    price: 500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'voice_live',
    name: 'Dialogue Vocal Continu',
    description: 'Mode conversationnel continu duplex en direct sans réactivation manuelle du microphone.',
    branch: 'voice',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['voice_speak'],
    requiredMissions: [],
    order: 19,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 650,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'local_languages',
    name: 'Langues du Pays',
    description: 'Synthèse et compréhension des langues et dialectes nationaux (Baoulé, Dioula, Lingala, Wolof).',
    branch: 'voice',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['voice_live'],
    requiredMissions: [],
    order: 20,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'knowledge_entry',
    impactDetail: 'Lexique et expressions populaires ivoiriennes courantes : gbaka (minicar), wôrô-wôrô (taxi communal), kpaflottement (embouteillage), gnanbro (régulateur informel).',
    purchasable: false,
    price: 750,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'phone_voice_sos',
    name: 'SOS Vocal Téléphonique',
    description: 'Déclenchement d\'appel automatique robotisé vers les proches en cas de détresse sans manipulation d\'écran.',
    branch: 'voice',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['local_languages'],
    requiredMissions: [],
    order: 21,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ==================== BRANCHE 5 : COGNITION & CÉRÉBRAL ====================
  {
    id: 'profile_memory',
    name: 'Mémoire de Profil',
    description: 'Personnalisation des briefings selon vos habitudes de trajet et votre profil citoyen sécurisé.',
    branch: 'cognition',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 100,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 22,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Personnalise les recommandations en tenant compte des habitudes et préférences de déplacement du citoyen.',
    purchasable: false,
    price: 350,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'visual_analysis',
    name: 'Vision des Preuves',
    description: 'Analyse intelligente des photographies de terrain pour valider la nature et gravité des périls.',
    branch: 'cognition',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 250,
    prerequisiteSkillIds: ['profile_memory'],
    requiredMissions: [],
    order: 23,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Analyse méthodiquement chaque élément visuel des photographies de terrain pour détecter tout indice de péril ou d\'entrave.',
    purchasable: false,
    price: 500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'web_grounding',
    name: 'Recoupement Web',
    description: 'Vérification et recoupement en ligne par Gemini des bulletins météo et communiqués officiels.',
    branch: 'cognition',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 500,
    prerequisiteSkillIds: ['visual_analysis'],
    requiredMissions: [],
    order: 24,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 600,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'daily_brief',
    name: 'Rapport Quotidien',
    description: 'Synthèse matinale audio-texte des conditions sécuritaires de votre quartier avant de partir.',
    branch: 'cognition',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 750,
    prerequisiteSkillIds: ['web_grounding'],
    requiredMissions: [],
    order: 25,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Présente une synthèse matinale concise de sécurité adaptée au quartier de l\'utilisateur.',
    purchasable: false,
    price: 700,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'sovereign_autonomy',
    name: 'Autonomie Souveraine',
    description: 'Capacité de raisonnement offline poussée avec modèle local embarqué complet en cas de blackout réseau.',
    branch: 'cognition',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 1200,
    prerequisiteSkillIds: ['daily_brief'],
    requiredMissions: [],
    order: 26,
    enabled: false, // Bientôt disponible
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 1000,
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
