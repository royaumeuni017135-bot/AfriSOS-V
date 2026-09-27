import { Incident, SentinelleUser, CityPreset, Badge, FavoritePlace, NotificationItem } from '../types';
import { CITY_PRESETS as LOCATIONS_CITY_PRESETS } from './locations';

export const CITY_PRESETS: CityPreset[] = LOCATIONS_CITY_PRESETS;

export const INITIAL_BADGES: Badge[] = [
  {
    id: 'b1',
    name: 'Premier Signalement',
    description: 'A publié son tout premier signalement d\'incident.',
    icon: '🚀',
    unlocked: true,
    unlockedAt: '2026-06-12',
    category: 'reporter'
  },
  {
    id: 'b2',
    name: 'Reporter Actif',
    description: 'Plus de 10 signalements validés par la communauté.',
    icon: '📢',
    unlocked: true,
    unlockedAt: '2026-07-04',
    category: 'reporter'
  },
  {
    id: 'b3',
    name: 'Explorateur',
    description: 'A vérifié des incidents dans plus de 3 quartiers différents.',
    icon: '🗺️',
    unlocked: true,
    unlockedAt: '2026-07-20',
    category: 'guardian'
  },
  {
    id: 'b4',
    name: 'Observateur Émérite',
    description: 'A effectué 30 confirmations d\'incidents utiles.',
    icon: '👁️',
    unlocked: true,
    unlockedAt: '2026-08-01',
    category: 'community'
  },
  {
    id: 'b5',
    name: 'Sentinelle Locale',
    description: 'Protecteur reconnu de son quartier principal.',
    icon: '🛡️',
    unlocked: true,
    unlockedAt: '2026-08-05',
    category: 'guardian'
  },
  {
    id: 'b6',
    name: 'Top Contributeur',
    description: 'Fait partie du Top 10 des Sentinelles ce mois-ci.',
    icon: '🏆',
    unlocked: false,
    category: 'special'
  },
  {
    id: 'b7',
    name: 'Photographe de Terrain',
    description: 'A joint des photos ou preuves visuelles à 5 signalements.',
    icon: '📸',
    unlocked: true,
    unlockedAt: '2026-07-28',
    category: 'reporter'
  },
  {
    id: 'b8',
    name: 'Protecteur de la Cité',
    description: 'A évité un danger majeur grâce à une alerte précoce.',
    icon: '⚜️',
    unlocked: false,
    category: 'guardian'
  },
  {
    id: 'b9',
    name: 'Héros du Mois',
    description: 'Élu meilleure Sentinelle communautaire de la région.',
    icon: '👑',
    unlocked: false,
    category: 'special'
  }
];

export const CURRENT_USER: SentinelleUser = {
  id: 'user_me',
  name: 'Koffi Diallo',
  pseudo: 'Koffi_Civ',
  publicPseudo: 'Veilleur-4821',
  bio: 'Citoyen de la communauté de vigilance AfriSOS.',
  avatar: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?auto=format&fit=crop&q=80&w=300',
  city: 'Abidjan',
  district: 'Riviera 3',
  level: 'Nouveau',
  badgeTitle: 'Membre AfriSOS',
  points: 0,
  trustScore: 10,
  totalReports: 0,
  totalConfirmations: 0,
  usefulIncidentsCount: 0,
  isOfficialNeighborhoodSentinelle: false,
  rankToday: 10,
  rankWeek: 25,
  rankMonth: 120,
  rankGlobal: 1420,
  badges: []
};

export const DEMO_SENTINELLE_USER: SentinelleUser = {
  id: 'user_demo_sentinel',
  name: 'Kouamé N\'Guessan (Démo)',
  pseudo: 'Kouame_Sentinel',
  publicPseudo: 'Sentinelle-9921',
  bio: 'Compte de démonstration officiel pour tester le Tableau de bord des Sentinelles actives.',
  avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=300',
  city: 'Abidjan',
  district: 'Plateau',
  level: 'Éclaireur',
  badgeTitle: 'Sentinelle Active',
  points: 1250,
  trustScore: 92,
  totalReports: 14,
  totalConfirmations: 48,
  usefulIncidentsCount: 42,
  isOfficialNeighborhoodSentinelle: true,
  rankToday: 3,
  rankWeek: 5,
  rankMonth: 12,
  rankGlobal: 142,
  badges: INITIAL_BADGES
};

export const INITIAL_INCIDENTS: Incident[] = [
  {
    id: 'inc_101',
    type: 'accident',
    title: 'Carambolage Léger - Carrefour Palmeraie',
    description: 'Collision entre deux mini-bus SOTRA et un véhicule personnel. Ralentissement important dans les deux sens.',
    location: {
      lat: 5.3725,
      lng: -3.9850,
      addressName: 'Boulevard de la Palmeraie, Carrefour Rosiers',
      city: 'Abidjan',
      district: 'Cocody'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 18,
    contestationsCount: 1,
    createdAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(), // 18 min ago
    updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    authorName: 'Awa Koné',
    authorAvatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&q=80&w=200',
    authorLevel: 'Sentinelle',
    mediaUrl: 'https://images.unsplash.com/photo-1566473965997-3de9c817e938?auto=format&fit=crop&q=80&w=600',
    distanceKm: 0.8
  },
  {
    id: 'inc_102',
    type: 'inondation',
    title: 'Accumulation d\'eau sous le pont de la Riviéra 2',
    description: 'Chaussee inondée suite aux fortes pluies. Risque d\'aquaplaning et passage difficile pour petites citadines.',
    location: {
      lat: 5.3520,
      lng: -3.9920,
      addressName: 'Pont de Riviera 2 - Échangeur',
      city: 'Abidjan',
      district: 'Riviera 2'
    },
    severity: 'eleve',
    confidenceStatus: 'confirme',
    confirmationsCount: 29,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    authorName: 'Jean-Yves Bamba',
    authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200',
    authorLevel: 'Protecteur',
    mediaUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&q=80&w=600',
    distanceKm: 1.4
  },
  {
    id: 'inc_103',
    type: 'route_bloquee',
    title: 'Travaux de voirie non signalés - Rue des Jardins',
    description: 'Engins de chantier bloquant la voie de droite vers Deux Plateaux Vallon. Déviation recommandée via St Jacques.',
    location: {
      lat: 5.3610,
      lng: -4.0030,
      addressName: 'Rue des Jardins, face Pharmacie St Joseph',
      city: 'Abidjan',
      district: 'Cocody'
    },
    severity: 'faible',
    confidenceStatus: 'en_verification',
    confirmationsCount: 5,
    contestationsCount: 1,
    createdAt: new Date(Date.now() - 65 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    authorName: 'Yao Sylvain',
    authorLevel: 'Observateur',
    distanceKm: 2.1
  },
  {
    id: 'inc_104',
    type: 'coupure',
    title: 'Coupure d\'électricité générale secteur Marcory Zone 4',
    description: 'Absence d\'électricité depuis 1h30. Feux tricolores hors service au Carrefour VGE.',
    location: {
      lat: 5.3050,
      lng: -3.9880,
      addressName: 'Zone 4C, Boulevard de Marseille',
      city: 'Abidjan',
      district: 'Marcory'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 41,
    contestationsCount: 2,
    createdAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    authorName: 'Aminata Touré',
    authorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200',
    authorLevel: 'Ambassadeur',
    distanceKm: 4.8
  },
  {
    id: 'inc_105',
    type: 'trafic',
    title: 'Embouteillage monstre - Pont Henri Konan Bédié',
    description: 'Feux de péage au ralenti. File d\'attente s\'étendant jusqu\'à la sortie Marcory.',
    location: {
      lat: 5.3310,
      lng: -3.9910,
      addressName: 'Péage HKB Nord',
      city: 'Abidjan',
      district: 'Cocody / Marcory'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 34,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    authorId: CURRENT_USER.id,
    authorName: 'Koffi Diallo',
    authorAvatar: CURRENT_USER.avatar,
    authorLevel: 'Éclaireur',
    distanceKm: 2.9
  },
  {
    id: 'inc_106',
    type: 'danger',
    title: 'Bouche d\'égout ouverte non balisée',
    description: 'Trou béant sur le trottoir piéton près de l\'école primaire. Très dangereux la nuit !',
    location: {
      lat: 5.3680,
      lng: -3.9780,
      addressName: 'Anono Village, face Terrain synthétique',
      city: 'Abidjan',
      district: 'Riviera 3'
    },
    severity: 'critique',
    confidenceStatus: 'confirme',
    confirmationsCount: 12,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 140 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
    authorName: 'Moussa Coulibaly',
    authorLevel: 'Éclaireur',
    distanceKm: 0.5
  },
  {
    id: 'inc_107',
    type: 'accident',
    title: 'Collision Camion & Gbakas - Carrefour Siporex',
    description: 'Circulation totalement interrompue vers la Cité Verte et Niangon. Voie bloquée par un camion articulé.',
    location: {
      lat: 5.3410,
      lng: -4.0720,
      addressName: 'Carrefour Siporex, Autoroute Yopougon',
      city: 'Abidjan',
      district: 'Yopougon'
    },
    severity: 'eleve',
    confidenceStatus: 'confirme',
    confirmationsCount: 38,
    contestationsCount: 1,
    createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    authorName: 'Bakary Cissé',
    authorLevel: 'Sentinelle',
    distanceKm: 1.1
  },
  {
    id: 'inc_108',
    type: 'route_bloquee',
    title: 'Inondation majeure - Rond-point Mairie Abobo',
    description: 'Chaussee submergée suite au refoulement des caniveaux. Déviation par PK18 fortement recommandée.',
    location: {
      lat: 5.4180,
      lng: -4.0150,
      addressName: 'Rond-Point Mairie d\'Abobo, Voie Express',
      city: 'Abidjan',
      district: 'Abobo'
    },
    severity: 'critique',
    confidenceStatus: 'confirme',
    confirmationsCount: 52,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    authorName: 'Fatou Diop',
    authorLevel: 'Protecteur',
    distanceKm: 1.8
  },
  {
    id: 'inc_109',
    type: 'trafic',
    title: 'Ralentissement soutenu - Boulevard de la République',
    description: 'Affluence très dense aux abords des ministères et de la Cité Administrative.',
    location: {
      lat: 5.3270,
      lng: -4.0180,
      addressName: 'Boulevard de la République, face Pyramide',
      city: 'Abidjan',
      district: 'Plateau'
    },
    severity: 'faible',
    confidenceStatus: 'confirme',
    confirmationsCount: 15,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    authorName: 'Ange Brou',
    authorLevel: 'Observateur',
    distanceKm: 0.9
  },
  {
    id: 'inc_110',
    type: 'accident',
    title: 'Accrochage carrefour Morofé - Axe Fondation',
    description: 'Deux véhicules légers en travers de la chaussée. Prudence à l\'approche du grand rond-point.',
    location: {
      lat: 6.8285,
      lng: -5.2860,
      addressName: 'Carrefour Morofé, Axe Fondation Houphouët-Boigny',
      city: 'Yamoussoukro',
      district: 'Morofé'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 22,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    authorName: 'Kouamé N\'Dri',
    authorLevel: 'Sentinelle',
    distanceKm: 0.7
  },
  {
    id: 'inc_111',
    type: 'danger',
    title: 'Feux tricolores en panne - Grand Marché de Bouaké',
    description: 'Intersection anarchique au carrefour central du quartier Commerce. Ralentissements notables.',
    location: {
      lat: 7.6920,
      lng: -5.0280,
      addressName: 'Carrefour Grand Marché / Quartier Commerce',
      city: 'Bouaké',
      district: 'Commerce'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 31,
    contestationsCount: 1,
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    authorName: 'Ibrahim Traoré',
    authorLevel: 'Protecteur',
    distanceKm: 1.2
  },
  {
    id: 'inc_112',
    type: 'route_bloquee',
    title: 'Fortes houles & Sable sur la voie - Zone Portuaire',
    description: 'Accès restreint aux terminaux de transport. Équipe technique en cours de déblayage.',
    location: {
      lat: 4.7490,
      lng: -6.6340,
      addressName: 'Boulevard du Port Autonome, secteur Balmer',
      city: 'San-Pédro',
      district: 'Zone Portuaire'
    },
    severity: 'eleve',
    confidenceStatus: 'confirme',
    confirmationsCount: 27,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    authorName: 'Serge Oulaï',
    authorLevel: 'Sentinelle',
    distanceKm: 1.5
  },
  {
    id: 'inc_113',
    type: 'coupure',
    title: 'Micro-coupure secteur Petit Paris & Koko',
    description: 'Intervention sur le transformateur électrique principal en cours par la CIE.',
    location: {
      lat: 9.4570,
      lng: -5.6280,
      addressName: 'Quartier Petit Paris, face Dispensaire',
      city: 'Korhogo',
      district: 'Petit Paris'
    },
    severity: 'faible',
    confidenceStatus: 'confirme',
    confirmationsCount: 14,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 75 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    authorName: 'Sékou Silué',
    authorLevel: 'Observateur',
    distanceKm: 0.8
  },
  {
    id: 'inc_114',
    type: 'inondation',
    title: 'Pont de Moossou - Montée des eaux lagunaires',
    description: 'Prudence sur la chaussée côtière à l\'entrée de l\'ancienne capitale.',
    location: {
      lat: 5.2090,
      lng: -3.7370,
      addressName: 'Pont de Moossou, Entrée Quartier France',
      city: 'Grand-Bassam',
      district: 'Moossou'
    },
    severity: 'modere',
    confidenceStatus: 'confirme',
    confirmationsCount: 19,
    contestationsCount: 0,
    createdAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    authorName: 'Clarisse Akissi',
    authorLevel: 'Sentinelle',
    distanceKm: 1.0
  }
];

export const INITIAL_FAVORITES: FavoritePlace[] = [
  {
    id: 'fav_1',
    label: 'Maison',
    customName: 'Résidence Riviera 3',
    address: 'Riviera 3, près du Lycée Français',
    lat: 5.3670,
    lng: -3.9790,
    city: 'Abidjan',
    alertRadiusKm: 2,
    active: true
  },
  {
    id: 'fav_2',
    label: 'Travail',
    customName: 'Bureau Plateau',
    address: 'Immeuble CCIA, Avenue Jean-Paul II',
    lat: 5.3260,
    lng: -4.0190,
    city: 'Abidjan',
    alertRadiusKm: 1,
    active: true
  },
  {
    id: 'fav_3',
    label: 'École',
    customName: 'École des Enfants',
    address: 'Cocody Deux Plateaux 7è Tranche',
    lat: 5.3780,
    lng: -3.9980,
    city: 'Abidjan',
    alertRadiusKm: 2,
    active: true
  },
  {
    id: 'fav_4',
    label: 'Famille',
    customName: 'Maison Maman - Yopougon',
    address: 'Yopougon Bel Air',
    lat: 5.3400,
    lng: -4.0700,
    city: 'Abidjan',
    alertRadiusKm: 3,
    active: false
  }
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif_1',
    title: '⚠️ Incident près de votre Maison',
    message: 'Bouche d\'égout ouverte signalée à 500m de Résidence Riviera 3.',
    timeAgo: 'Il y a 10 min',
    type: 'alert',
    read: false,
    incidentId: 'inc_106',
    iconName: 'AlertTriangle'
  },
  {
    id: 'notif_2',
    title: '🎉 +50 Points gagnés !',
    message: 'Votre confirmation d\'accident au Carrefour Palmeraie a été validée par 10 sentinelles.',
    timeAgo: 'Il y a 25 min',
    type: 'community',
    read: false,
    iconName: 'Award'
  },
  {
    id: 'notif_3',
    title: '🌧️ Alerte Météo Abidjan',
    message: 'Risque de fortes averses orageuses d\'ici 1 heure. Vigilance sur les axes bas.',
    timeAgo: 'Il y a 1h',
    type: 'alert',
    read: true,
    iconName: 'CloudRain'
  },
  {
    id: 'notif_4',
    title: '🛡️ Nouveau Grade Atteint !',
    message: 'Félicitations Koffi, vous êtes désormais Éclaireur de Riviera 3.',
    timeAgo: 'Hier',
    type: 'system',
    read: true,
    iconName: 'ShieldCheck'
  }
];

export const LEADERBOARD_SENTINELLES: SentinelleUser[] = [
  {
    id: 'sent_1',
    name: 'Fatou Sow',
    avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&q=80&w=200',
    city: 'Abidjan',
    district: 'Cocody',
    level: 'Héros AfriSOS',
    badgeTitle: 'Gardienne d\'Abidjan',
    points: 4890,
    trustScore: 99,
    totalReports: 62,
    totalConfirmations: 210,
    usefulIncidentsCount: 198,
    isOfficialNeighborhoodSentinelle: true,
    rankToday: 1,
    rankWeek: 1,
    rankMonth: 1,
    rankGlobal: 2,
    badges: INITIAL_BADGES
  },
  {
    id: 'sent_2',
    name: 'Mamadou Diop',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200',
    city: 'Abidjan',
    district: 'Yopougon',
    level: 'Ambassadeur',
    badgeTitle: 'Sentinelle Yopougon',
    points: 3950,
    trustScore: 96,
    totalReports: 45,
    totalConfirmations: 165,
    usefulIncidentsCount: 150,
    isOfficialNeighborhoodSentinelle: true,
    rankToday: 2,
    rankWeek: 2,
    rankMonth: 3,
    rankGlobal: 5,
    badges: INITIAL_BADGES
  },
  DEMO_SENTINELLE_USER,
  {
    id: 'sent_3',
    name: 'Ebenezer Ekotto',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200',
    city: 'Abidjan',
    district: 'Marcory',
    level: 'Protecteur',
    badgeTitle: 'Éclaireur Marcory',
    points: 1180,
    trustScore: 89,
    totalReports: 12,
    totalConfirmations: 40,
    usefulIncidentsCount: 38,
    isOfficialNeighborhoodSentinelle: false,
    rankToday: 4,
    rankWeek: 6,
    rankMonth: 14,
    rankGlobal: 155,
    badges: INITIAL_BADGES
  }
];
