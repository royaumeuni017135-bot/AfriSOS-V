import { Badge, BadgeCategory, BadgeTier } from '../types';

export type BadgeRequirementType = 
  | 'reports' 
  | 'confirmations' 
  | 'publications' 
  | 'seniority' 
  | 'points' 
  | 'raphaelLevel' 
  | 'raphaelCheckin' 
  | 'reportsAndTrust' 
  | 'trustAndSeniority' 
  | 'scam' 
  | 'service' 
  | 'sharedLocation' 
  | 'founderManual' 
  | 'manual';

export interface BadgeRequirement {
  type: BadgeRequirementType;
  target: number;
  secondaryTarget?: number;
  unit: string;
  actionText: string;
}

export interface BadgeDefinition extends Omit<Badge, 'unlocked' | 'unlockedAt' | 'celebratedAt' | 'congratsMessage'> {
  isServerMeasurable: boolean;
  unsupportedReason?: string;
  requirement: BadgeRequirement;
  defaultCongrats: string;
  tier: BadgeTier;
  category: BadgeCategory;
}

export const BADGE_CATEGORY_LABELS: Record<BadgeCategory, { label: string; icon: string }> = {
  reporter: { label: 'Signalements & Alertes', icon: '🚩' },
  community: { label: 'Confirmations & Vérité', icon: '👁️' },
  publications: { label: 'Publications Citoyennes', icon: '📢' },
  seniority: { label: 'Ancienneté & Présence', icon: '⏳' },
  xp: { label: 'Expérience & Engagement', icon: '⭐' },
  raphael: { label: 'Intelligence Raphaël', icon: '🤖' },
  trust: { label: 'Fiabilité & Confiance', icon: '🛡️' },
  solidarity: { label: 'Entraide & Services', icon: '🤝' },
  founder: { label: 'Ordres du Fondateur', icon: '👑' },
  guardian: { label: 'Gardiens & Fiabilité', icon: '🛡️' },
  special: { label: 'Distinctions Spéciales', icon: '✨' }
};

export const BADGE_CATEGORIES = BADGE_CATEGORY_LABELS;

// Jamais d'encouragement à signaler pour gagner un badge : on ne signale que ce qui est réel.
const REPORT_BADGE_HINT = 'Se débloque naturellement quand tu signales un vrai danger. Ne signale que ce qui est réel.';

export const ALL_BADGES: BadgeDefinition[] = [
  // ==========================================
  // 1. SIGNALEMENTS (reporter)
  // ==========================================
  {
    id: 'b1',
    name: 'Premier Signalement',
    description: 'A publié au moins un signalement utile sur le réseau AfriSOS.',
    icon: '🚩',
    category: 'reporter',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 1,
      unit: 'signalement',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: 'Bravo pour votre premier signalement civique ! Votre vigilance renforce la sécurité de tous.'
  },
  {
    id: 'b2',
    name: 'Reporter Active',
    description: 'A publié 5 signalements validés dans son quartier.',
    icon: '📸',
    category: 'reporter',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 5,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: 'Félicitations pour vos 5 signalements validés ! Votre contribution citoyenne est précieuse.'
  },
  {
    id: 'b10',
    name: 'Vigie Citoyenne',
    description: 'A publié 10 signalements validés sur le réseau.',
    icon: '🛡️',
    category: 'reporter',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 10,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: '10 signalements validés ! Vous êtes une vigie essentielle pour la communauté.'
  },
  {
    id: 'b11',
    name: 'Gardien de Quartier',
    description: 'A publié 25 signalements validés pour protéger sa zone.',
    icon: '🏙️',
    category: 'reporter',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 25,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: '25 signalements ! Vous êtes un véritable gardien de quartier dévoué et exemplaire.'
  },
  {
    id: 'b12',
    name: 'Vigie Suprême',
    description: 'A franchi le cap des 50 signalements validés sur le terrain.',
    icon: '🦅',
    category: 'reporter',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 50,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: '50 signalements utiles ! Respect total pour votre engagement exceptionnel.'
  },
  {
    id: 'b3',
    name: 'Explorateur',
    description: 'A signalé des incidents dans au moins 3 quartiers différents.',
    icon: '🧭',
    category: 'reporter',
    tier: 'silver',
    isServerMeasurable: false,
    unsupportedReason: "Critère géographique non standardisé en base de données — suspendu côté serveur pour préserver l'équité.",
    requirement: {
      type: 'manual',
      target: 3,
      unit: 'quartiers',
      actionText: 'Signaler des incidents dans 3 quartiers différents (bientôt disponible)'
    },
    defaultCongrats: 'Félicitations pour votre esprit d\'exploration sur plusieurs quartiers !'
  },
  {
    id: 'b7',
    name: 'Photographe',
    description: 'A joint au moins 3 preuves visuelles vérifiées.',
    icon: '📷',
    category: 'reporter',
    tier: 'bronze',
    isServerMeasurable: false,
    unsupportedReason: "Authenticité des preuves visuelles non vérifiable côté serveur — attribution automatique suspendue.",
    requirement: {
      type: 'manual',
      target: 3,
      unit: 'preuves visuelles',
      actionText: 'Fournir 3 preuves visuelles vérifiées (bientôt disponible)'
    },
    defaultCongrats: 'Bravo pour vos photos et preuves visuelles utiles sur le terrain !'
  },

  // ==========================================
  // 2. CONFIRMATIONS (community)
  // ==========================================
  {
    id: 'b4',
    name: 'Observateur Vigilant',
    description: 'A effectué plus de 5 confirmations communautaires.',
    icon: '👁️',
    category: 'community',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 5,
      unit: 'confirmations',
      actionText: 'Effectuer 5 confirmations citoyennes fiables'
    },
    defaultCongrats: 'Merci pour vos 5 confirmations citoyennes ! Votre rigueur aide à vérifier les faits sur le terrain.'
  },
  {
    id: 'b13',
    name: 'Vérificateur Émérite',
    description: 'A validé 25 signalements de tiers sur la carte interactive.',
    icon: '🔍',
    category: 'community',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 25,
      unit: 'confirmations',
      actionText: 'Effectuer 25 confirmations de tiers'
    },
    defaultCongrats: '25 confirmations citoyennes ! Votre œil critique garantit la fiabilité du réseau.'
  },
  {
    id: 'b14',
    name: 'Pilier de la Vérité',
    description: 'A confirmé plus de 100 signalements sur le réseau.',
    icon: '⚖️',
    category: 'community',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 100,
      unit: 'confirmations',
      actionText: 'Effectuer 100 confirmations de tiers'
    },
    defaultCongrats: '100 confirmations citoyennes ! Vous êtes un pilier inébranlable de la vérité collective.'
  },

  // ==========================================
  // 3. PUBLICATIONS CITOYENNES (publications)
  // ==========================================
  {
    id: 'b15',
    name: 'Première Tribune',
    description: 'A rédigé et partagé sa première publication d\'information citoyenne.',
    icon: '📢',
    category: 'publications',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'publications',
      target: 1,
      unit: 'publication',
      actionText: 'Partager 1 première publication citoyenne'
    },
    defaultCongrats: 'Félicitations pour votre première publication ! Vous donnez une voix à votre communauté.'
  },
  {
    id: 'b16',
    name: 'Voix du Peuple',
    description: 'A publié 10 contributions ou analyses dans le fil citoyen.',
    icon: '📰',
    category: 'publications',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'publications',
      target: 10,
      unit: 'publications',
      actionText: 'Partager 10 publications citoyennes'
    },
    defaultCongrats: '10 publications citoyennes ! Votre voix informe et éclaire des milliers de concitoyens.'
  },

  // ==========================================
  // 4. ANCIENNETÉ & FIDÉLITÉ (seniority)
  // ==========================================
  {
    id: 'b17',
    name: 'Citoyen Éveillé',
    description: 'Compte membre actif depuis au moins 7 jours.',
    icon: '🌱',
    category: 'seniority',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 7,
      unit: 'jours',
      actionText: 'Être membre actif depuis 7 jours'
    },
    defaultCongrats: 'Une semaine parmi nous ! Merci pour votre présence quotidienne sur AfriSOS.'
  },
  {
    id: 'b18',
    name: 'Citoyen Établi',
    description: 'Compte membre actif depuis plus de 30 jours (1 mois).',
    icon: '🌲',
    category: 'seniority',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 30,
      unit: 'jours',
      actionText: 'Être membre actif depuis 30 jours'
    },
    defaultCongrats: 'Déjà un mois de fidélité citoyenne ! Votre constance fait grandir le réseau.'
  },
  {
    id: 'b19',
    name: 'Vétéran AfriSOS',
    description: 'Compte membre fidèle et actif depuis plus de 100 jours.',
    icon: '🏛️',
    category: 'seniority',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 100,
      unit: 'jours',
      actionText: 'Être membre actif depuis 100 jours'
    },
    defaultCongrats: '100 jours d\'engagement civique ! Vous faites partie des bâtisseurs historiques du réseau.'
  },

  // ==========================================
  // 5. EXPÉRIENCE & POINTS (xp)
  // ==========================================
  {
    id: 'b20',
    name: 'Initié Civique',
    description: 'A accumulé au moins 100 points d\'expérience sur AfriSOS.',
    icon: '⚡',
    category: 'xp',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 100,
      unit: 'XP',
      actionText: 'Accumuler 100 points d\'expérience'
    },
    defaultCongrats: '100 points d\'expérience franchis ! Vos premiers pas sont couronnés de succès.'
  },
  {
    id: 'b6',
    name: 'Top Contributeur',
    description: 'A dépassé les 500 points d\'expérience sur le réseau.',
    icon: '⭐',
    category: 'xp',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 500,
      unit: 'XP',
      actionText: 'Accumuler 500 points d\'expérience sur AfriSOS'
    },
    defaultCongrats: 'Félicitations pour vos 500 points d\'expérience ! Votre engagement continu inspire la communauté.'
  },
  {
    id: 'b8',
    name: 'Protecteur',
    description: 'A accumulé plus de 1000 points et protégé sa communauté.',
    icon: '🏆',
    category: 'xp',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 1000,
      unit: 'XP',
      actionText: 'Accumuler 1000 points d\'expérience'
    },
    defaultCongrats: 'Immense respect ! Vous franchissez le cap des 1000 points au service de la protection citoyenne.'
  },
  {
    id: 'b21',
    name: 'Légende Protectrice',
    description: 'A dépassé les 5000 points d\'expérience sur le réseau civique.',
    icon: '💎',
    category: 'xp',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 5000,
      unit: 'XP',
      actionText: 'Accumuler 5000 points d\'expérience'
    },
    defaultCongrats: '5000 points d\'expérience ! Vous atteignez le statut légendaire des grands protecteurs.'
  },

  // ==========================================
  // 6. IA RAPHAËL (raphael)
  // ==========================================
  {
    id: 'b22',
    name: 'Compagnon Écouté',
    description: 'A validé son premier check-in régulier de sécurité avec Raphaël.',
    icon: '🤖',
    category: 'raphael',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'raphaelCheckin',
      target: 1,
      unit: 'check-in',
      actionText: 'Effectuer 1 premier check-in de sécurité avec Raphaël'
    },
    defaultCongrats: 'Premier check-in validé avec Raphaël ! La prudence quotidienne est votre meilleure alliée.'
  },
  {
    id: 'b23',
    name: 'Disciple de Raphaël',
    description: 'A fait progresser son copilote Raphaël jusqu\'au Niveau 3.',
    icon: '🧠',
    category: 'raphael',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'raphaelLevel',
      target: 3,
      unit: 'niveau',
      actionText: 'Atteindre le Niveau 3 de progression avec Raphaël'
    },
    defaultCongrats: 'Niveau 3 débloqué ! Votre synergie avec Raphaël s\'affine chaque jour.'
  },
  {
    id: 'b24',
    name: 'Harmonie Tactique',
    description: 'A fait évoluer son copilote Raphaël jusqu\'au Niveau 5.',
    icon: '🔮',
    category: 'raphael',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'raphaelLevel',
      target: 5,
      unit: 'niveau',
      actionText: 'Atteindre le Niveau 5 de progression avec Raphaël'
    },
    defaultCongrats: 'Niveau 5 atteint avec Raphaël ! Vous maîtrisez les outils d\'analyse avancés.'
  },
  {
    id: 'b25',
    name: 'Maître Stratège',
    description: 'A atteint le Niveau 10 suprême de progression avec Raphaël.',
    icon: '🌌',
    category: 'raphael',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'raphaelLevel',
      target: 10,
      unit: 'niveau',
      actionText: 'Atteindre le Niveau 10 de progression avec Raphaël'
    },
    defaultCongrats: 'Niveau 10 suprême avec Raphaël ! Une maîtrise tactique sans pareille sur le terrain.'
  },

  // ==========================================
  // 7. FIABILITÉ & CONFIANCE (trust)
  // ==========================================
  {
    id: 'b5',
    name: 'Gardien Fiable',
    description: 'A atteint 10 signalements confirmés avec un score de confiance ≥ 80.',
    icon: '🛡️',
    category: 'trust',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'reportsAndTrust',
      target: 10,
      secondaryTarget: 80,
      unit: 'signalements & confiance',
      actionText: 'Atteindre 10 signalements confirmés avec un score de confiance ≥ 80'
    },
    defaultCongrats: 'Remarquable ! 10 signalements et une grande fiabilité : vous incarnez l\'esprit citoyen.'
  },
  {
    id: 'b26',
    name: 'Parole d\'Or',
    description: 'Maintient un indice de fiabilité ≥ 70 après au moins 90 jours de compte.',
    icon: '✨',
    category: 'trust',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'trustAndSeniority',
      target: 70,
      secondaryTarget: 90,
      unit: 'confiance (90 jours)',
      actionText: 'Maintenir un score de confiance ≥ 70 après 90 jours d\'ancienneté'
    },
    defaultCongrats: 'Score ≥ 70 après 90 jours ! Votre parole est un repère d\'or pour vos concitoyens.'
  },
  {
    id: 'b27',
    name: 'Honneur Inattaquable',
    description: 'Maintient un indice de fiabilité exceptionnel ≥ 85 après au moins 90 jours de compte.',
    icon: '⚜️',
    category: 'trust',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'trustAndSeniority',
      target: 85,
      secondaryTarget: 90,
      unit: 'confiance (90 jours)',
      actionText: 'Maintenir un score de confiance ≥ 85 après 90 jours d\'ancienneté'
    },
    defaultCongrats: 'Honneur inattaquable ! Votre réputation de probité civique est incontestable.'
  },

  // ==========================================
  // 8. ENTRAIDE & SERVICES (solidarity)
  // ==========================================
  {
    id: 'b28',
    name: 'Démasqueur d\'Arnaques',
    description: 'A soumis au moins 1 signalement d\'escroquerie officiellement validé.',
    icon: '🛑',
    category: 'solidarity',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'scam',
      target: 1,
      unit: 'arnaque validée',
      actionText: 'Soumettre 1 signalement d\'arnaque validé par les modérateurs'
    },
    defaultCongrats: 'Arnaque démasquée et validée ! Vous protégez l\'épargne et la sérénité des familles.'
  },
  {
    id: 'b29',
    name: 'Citoyen Solidaire',
    description: 'A initié au moins 1 demande d\'assistance ou service de proximité.',
    icon: '🤝',
    category: 'solidarity',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'service',
      target: 1,
      unit: 'demande',
      actionText: 'Créer 1 demande de service ou d\'entraide communautaire'
    },
    defaultCongrats: 'Première démarche solidaire lancée ! L\'entraide est le cœur battant d\'AfriSOS.'
  },
  {
    id: 'b30',
    name: 'Lien Protecteur',
    description: 'A partagé sa position en direct pour sécuriser un déplacement.',
    icon: '📍',
    category: 'solidarity',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'sharedLocation',
      target: 1,
      unit: 'partage',
      actionText: 'Activer 1 partage de position sécurisé lors d\'un trajet'
    },
    defaultCongrats: 'Premier trajet partagé en direct ! Vous avez veillé sur vos proches.'
  },

  // ==========================================
  // 9. DISTINCTIONS FONDATEUR & SPÉCIALES (founder)
  // ==========================================
  {
    id: 'b31',
    name: 'Étoile du Fondateur',
    description: 'Distinction personnelle attribuée par le Fondateur Suprême pour dévouement civique.',
    icon: '🌟',
    category: 'founder',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'founderManual',
      target: 1,
      unit: 'distinction',
      actionText: 'Attribution manuelle souveraine par le Fondateur Suprême'
    },
    defaultCongrats: 'Le Fondateur Suprême vous décerne son Étoile pour votre dévouement admirable.'
  },
  {
    id: 'b32',
    name: 'Ordre du Mérite AfriSOS',
    description: 'Médaille d\'honneur attribuée pour acte civique ou sauvetage exceptionnel.',
    icon: '🎖️',
    category: 'founder',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'founderManual',
      target: 1,
      unit: 'décoration',
      actionText: 'Attribution manuelle par l\'Administration suite à un acte d\'éclat'
    },
    defaultCongrats: 'Félicitations ! L\'Ordre du Mérite AfriSOS vous est conféré pour bravoure exemplaire.'
  },
  {
    id: 'b9',
    name: 'Héros du Mois',
    description: 'Leader du classement régional de sécurité.',
    icon: '👑',
    category: 'founder',
    tier: 'gold',
    isServerMeasurable: false,
    unsupportedReason: "L'agrégation mensuelle officielle du classement régional est en cours de développement.",
    requirement: {
      type: 'manual',
      target: 1,
      unit: 'classement',
      actionText: 'Prendre la tête du classement mensuel régional (bientôt disponible)'
    },
    defaultCongrats: 'Honneur au Héros du Mois ! Vous êtes en tête du classement régional de sécurité.'
  },
  {
    id: 'b33',
    name: 'Œil de Lynx',
    description: 'Premier regard : a confirmé un signalement d\'un voisin.',
    icon: '👀',
    category: 'community',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 1,
      unit: 'confirmation',
      actionText: 'Confirmer 1 signalement d\'un autre citoyen'
    },
    defaultCongrats: 'Première confirmation ! Votre regard compte pour la vérité du terrain.'
  },
  {
    id: 'b34',
    name: 'Témoin Fiable',
    description: 'A confirmé 10 signalements du réseau.',
    icon: '🔎',
    category: 'community',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 10,
      unit: 'confirmations',
      actionText: 'Confirmer 10 signalements'
    },
    defaultCongrats: '10 confirmations ! Vous êtes un témoin sur qui le quartier peut compter.'
  },
  {
    id: 'b35',
    name: 'Vérificateur Expert',
    description: 'A confirmé 50 signalements du réseau.',
    icon: '✅',
    category: 'community',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'confirmations',
      target: 50,
      unit: 'confirmations',
      actionText: 'Confirmer 50 signalements'
    },
    defaultCongrats: '50 confirmations ! Votre rigueur protège la communauté.'
  },
  {
    id: 'b36',
    name: 'Sentinelle de Fer',
    description: 'A franchi le cap des 100 signalements validés.',
    icon: '⚔️',
    category: 'reporter',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 100,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: '100 signalements ! Une constance de fer au service de tous.'
  },
  {
    id: 'b37',
    name: 'Trois Fois Vigilant',
    description: 'A publié 3 signalements validés.',
    icon: '🔔',
    category: 'reporter',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'reports',
      target: 3,
      unit: 'signalements',
      actionText: REPORT_BADGE_HINT
    },
    defaultCongrats: '3 signalements ! Vous prenez le pli de la vigilance.'
  },
  {
    id: 'b38',
    name: 'Plume Citoyenne',
    description: 'A partagé 3 publications avec la communauté.',
    icon: '✍️',
    category: 'publications',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'publications',
      target: 3,
      unit: 'publications',
      actionText: 'Publier 3 publications'
    },
    defaultCongrats: '3 publications ! Votre voix commence à porter.'
  },
  {
    id: 'b39',
    name: 'Chroniqueur du Quartier',
    description: 'A partagé 25 publications avec la communauté.',
    icon: '📰',
    category: 'publications',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'publications',
      target: 25,
      unit: 'publications',
      actionText: 'Publier 25 publications'
    },
    defaultCongrats: '25 publications ! Vous êtes la mémoire vivante de votre quartier.'
  },
  {
    id: 'b40',
    name: 'Grande Voix',
    description: 'A partagé 50 publications avec la communauté.',
    icon: '📣',
    category: 'publications',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'publications',
      target: 50,
      unit: 'publications',
      actionText: 'Publier 50 publications'
    },
    defaultCongrats: '50 publications ! Une grande voix pour toute la communauté.'
  },
  {
    id: 'b41',
    name: 'Nouveau Veilleur',
    description: 'Présent sur AfriSOS depuis 3 jours.',
    icon: '🌱',
    category: 'seniority',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 3,
      unit: 'jours',
      actionText: 'Rester actif 3 jours'
    },
    defaultCongrats: '3 jours déjà ! Bienvenue dans la veille citoyenne.'
  },
  {
    id: 'b42',
    name: 'Fidèle au Poste',
    description: 'Présent sur AfriSOS depuis 60 jours.',
    icon: '📅',
    category: 'seniority',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 60,
      unit: 'jours',
      actionText: 'Rester actif 60 jours'
    },
    defaultCongrats: '60 jours de présence ! Votre fidélité renforce le réseau.'
  },
  {
    id: 'b43',
    name: 'Sage du Réseau',
    description: 'Présent sur AfriSOS depuis 180 jours.',
    icon: '🌳',
    category: 'seniority',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 180,
      unit: 'jours',
      actionText: 'Rester actif 180 jours'
    },
    defaultCongrats: '6 mois de présence ! Vous êtes un pilier du réseau.'
  },
  {
    id: 'b44',
    name: 'Pilier d\'une Année',
    description: 'Présent sur AfriSOS depuis 365 jours.',
    icon: '🏛️',
    category: 'seniority',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'seniority',
      target: 365,
      unit: 'jours',
      actionText: 'Rester actif 365 jours'
    },
    defaultCongrats: 'Un an de vigilance ! Merci pour votre fidélité exemplaire.'
  },
  {
    id: 'b45',
    name: 'Cap des 250',
    description: 'A cumulé 250 points d\'expérience.',
    icon: '🔥',
    category: 'xp',
    tier: 'bronze',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 250,
      unit: 'XP',
      actionText: 'Cumuler 250 XP'
    },
    defaultCongrats: '250 XP ! Votre engagement prend de l\'élan.'
  },
  {
    id: 'b46',
    name: 'Colonne Vertébrale',
    description: 'A cumulé 2500 points d\'expérience.',
    icon: '💪',
    category: 'xp',
    tier: 'silver',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 2500,
      unit: 'XP',
      actionText: 'Cumuler 2500 XP'
    },
    defaultCongrats: '2500 XP ! Vous êtes la colonne vertébrale de la communauté.'
  },
  {
    id: 'b47',
    name: 'Immortel AfriSOS',
    description: 'A cumulé 10000 points d\'expérience.',
    icon: '🌟',
    category: 'xp',
    tier: 'gold',
    isServerMeasurable: true,
    requirement: {
      type: 'points',
      target: 10000,
      unit: 'XP',
      actionText: 'Cumuler 10000 XP'
    },
    defaultCongrats: '10000 XP ! Votre légende est écrite dans AfriSOS.'
  }
];

export const REPORTED_BADGE_IDS = ALL_BADGES
  .filter(b => !b.isServerMeasurable)
  .map(b => b.id);

export const SERVER_ATTRIBUTABLE_BADGE_IDS = ALL_BADGES
  .filter(b => b.isServerMeasurable)
  .map(b => b.id);

export interface UserStatsForBadges {
  totalReports?: number;
  totalConfirmations?: number;
  publicationsCount?: number;
  seniorityDays?: number;
  points?: number;
  raphaelLevel?: number;
  raphaelCheckins?: number;
  trustScore?: number;
  scamReportsCount?: number;
  serviceRequestsCount?: number;
  sharedLocationsCount?: number;
  founderGrantedBadgeIds?: string[];
  founderBadgeGranted?: boolean;
  unlocked?: boolean;
  unlockedAt?: string;
}

export interface BadgeProgressInfo {
  current: number;
  target: number;
  percent: number;
  progressLabel: string;
  isUnlocked: boolean;
  unlockedAt?: string;
  isServerMeasurable: boolean;
  actionText: string;
  unsupportedReason?: string;
}

/**
 * Fonction pure de calcul de la progression d'un badge.
 * Utilisable de façon identique côté client (UI profil) et côté serveur (tests & vérifications).
 */
export function computeBadgeProgress(
  badgeDef: BadgeDefinition,
  userStats: UserStatsForBadges
): BadgeProgressInfo {
  const isUnlocked = Boolean(userStats.unlocked);
  const reports = Math.max(0, userStats.totalReports || 0);
  const confirmations = Math.max(0, userStats.totalConfirmations || 0);
  const publications = Math.max(0, userStats.publicationsCount || 0);
  const seniority = Math.max(0, userStats.seniorityDays || 0);
  const points = Math.max(0, userStats.points || 0);
  const raphLevel = Math.max(1, userStats.raphaelLevel || 1);
  const raphCheckins = Math.max(0, userStats.raphaelCheckins || 0);
  const trust = Math.max(0, userStats.trustScore || 0);
  const scamCount = Math.max(0, userStats.scamReportsCount || 0);
  const serviceCount = Math.max(0, userStats.serviceRequestsCount || 0);
  const sharedLocCount = Math.max(0, userStats.sharedLocationsCount || 0);
  const founderBadgeGranted = Boolean(userStats.founderBadgeGranted);
  const founderGrantedList = userStats.founderGrantedBadgeIds || [];

  let current = 0;
  const target = badgeDef.requirement.target;
  let progressLabel = '';

  switch (badgeDef.requirement.type) {
    case 'reports':
      current = Math.min(target, reports);
      progressLabel = isUnlocked ? `${target} / ${target} signalements` : `${current} / ${target} signalements`;
      break;

    case 'confirmations':
      current = Math.min(target, confirmations);
      progressLabel = isUnlocked ? `${target} / ${target} confirmations` : `${current} / ${target} confirmations`;
      break;

    case 'publications':
      current = Math.min(target, publications);
      progressLabel = isUnlocked ? `${target} / ${target} publication${target > 1 ? 's' : ''}` : `${current} / ${target} publication${target > 1 ? 's' : ''}`;
      break;

    case 'seniority':
      current = Math.min(target, seniority);
      progressLabel = isUnlocked ? `${target} / ${target} jours` : `${current} / ${target} jours`;
      break;

    case 'points':
      current = Math.min(target, points);
      progressLabel = isUnlocked ? `${target} / ${target} XP` : `${current} / ${target} XP`;
      break;

    case 'raphaelLevel':
      current = Math.min(target, raphLevel);
      progressLabel = isUnlocked ? `Niveau ${target}` : `Niveau ${raphLevel} / ${target}`;
      break;

    case 'raphaelCheckin':
      current = Math.min(target, raphCheckins);
      progressLabel = isUnlocked ? `${target} / ${target} check-in` : `${current} / ${target} check-in`;
      break;

    case 'reportsAndTrust':
      current = Math.min(target, reports);
      progressLabel = isUnlocked
        ? `${target} signalements & confiance ${Math.max(80, trust)}`
        : `${current} / ${target} signalements (${trust}/80 confiance)`;
      break;

    case 'trustAndSeniority': {
      const minDays = badgeDef.requirement.secondaryTarget || 90;
      const trustMet = trust >= target;
      const seniorityMet = seniority >= minDays;
      current = trustMet && seniorityMet ? target : Math.min(target, trust);
      progressLabel = isUnlocked
        ? `Confiance ${trust} (${seniority}j)`
        : `Confiance ${trust}/${target} (${seniority}/${minDays}j)`;
      break;
    }

    case 'scam':
      current = Math.min(target, scamCount);
      progressLabel = isUnlocked ? `${target} / ${target} arnaque validée` : `${current} / ${target} arnaque validée`;
      break;

    case 'service':
      current = Math.min(target, serviceCount);
      progressLabel = isUnlocked ? `${target} / ${target} demande d'aide` : `${current} / ${target} demande d'aide`;
      break;

    case 'sharedLocation':
      current = Math.min(target, sharedLocCount);
      progressLabel = isUnlocked ? `${target} / ${target} trajet partagé` : `${current} / ${target} trajet partagé`;
      break;

    case 'founderManual': {
      const isGranted = isUnlocked || founderBadgeGranted || founderGrantedList.includes(badgeDef.id);
      current = isGranted ? target : 0;
      progressLabel = isGranted ? 'Attribué par le Fondateur' : 'Décerné par le Fondateur';
      break;
    }

    case 'manual':
    default:
      current = isUnlocked ? target : 0;
      progressLabel = isUnlocked ? 'Débloqué' : (badgeDef.unsupportedReason ? 'Reporté' : 'À venir');
      break;
  }

  let percent = 0;
  if (isUnlocked) {
    percent = 100;
  } else if (badgeDef.requirement.type === 'reportsAndTrust') {
    const reportPart = (Math.min(target, reports) / target) * 50;
    const trustPart = (Math.min(80, trust) / 80) * 50;
    percent = Math.min(100, Math.round(reportPart + trustPart));
  } else if (badgeDef.requirement.type === 'trustAndSeniority') {
    const minDays = badgeDef.requirement.secondaryTarget || 90;
    const trustPart = (Math.min(target, trust) / target) * 50;
    const seniorityPart = (Math.min(minDays, seniority) / minDays) * 50;
    percent = Math.min(100, Math.round(trustPart + seniorityPart));
  } else if (target > 0) {
    percent = Math.min(100, Math.round((current / target) * 100));
  }

  return {
    current,
    target,
    percent: isUnlocked ? 100 : percent,
    progressLabel,
    isUnlocked,
    unlockedAt: userStats.unlockedAt,
    isServerMeasurable: badgeDef.isServerMeasurable,
    actionText: badgeDef.requirement.actionText,
    unsupportedReason: badgeDef.unsupportedReason
  };
}
