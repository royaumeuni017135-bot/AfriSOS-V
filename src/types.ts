export type RiskLevel = 'faible' | 'vigilance' | 'prudence' | 'eleve';

export type IncidentType = 
  | 'accident'
  | 'inondation'
  | 'incendie'
  | 'route_bloquee'
  | 'trafic'
  | 'coupure'
  | 'danger'
  | 'autre';

export type ConfidenceStatus = 'confirme' | 'en_verification' | 'peu_fiable';

export type SentinelleLevel = 
  | 'Nouveau'
  | 'Observateur'
  | 'Éclaireur'
  | 'Sentinelle'
  | 'Protecteur'
  | 'Ambassadeur'
  | 'Héros AfriSOS';

export type SentinelRole = 'USER' | 'SENTINEL' | 'SENIOR_SENTINEL' | 'LEAD_SENTINEL' | 'FOUNDER';

export type SentinelStatus = 'ACTIVE' | 'PAUSED' | 'SUSPENDED';

export type SentinelRankTitle = 
  | '🌱 SENTINELLE INITIÉE'
  | '🛡 SENTINELLE ACTIVE'
  | '⭐ SENTINELLE EXPERTE'
  | '🏅 SENTINELLE SENIOR'
  | '👑 SENTINELLE LEAD';

export interface LocationCoordinates {
  lat: number;
  lng: number;
  addressName: string;
  city: string;
  district?: string;
}

export interface Incident {
  id: string;
  type: IncidentType;
  title: string;
  description: string;
  location: LocationCoordinates;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  confidenceStatus: ConfidenceStatus;
  confirmationsCount: number;
  contestationsCount: number;
  userVoted?: 'confirm' | 'contest' | null;
  createdAt: string; // ISO string
  updatedAt: string;
  authorName: string;
  authorAvatar?: string;
  authorLevel: SentinelleLevel;
  mediaUrl?: string;
  distanceKm?: number;
  confidenceScore?: number; // 0 - 100
  intelligenceStatus?: SituationStatus;
  situationId?: string;
}

export type SituationStatus = 
  | 'DETECTED' 
  | 'CONFIRMING' 
  | 'ACTIVE' 
  | 'MONITORING' 
  | 'RESOLVED' 
  | 'EXPIRED' 
  | 'UNKNOWN';

export type SituationEvolution = 
  | 'ACTIVE' 
  | 'STABLE' 
  | 'AGGRAVATING' 
  | 'IMPROVING' 
  | 'RESOLVED' 
  | 'UNKNOWN';

export type IntelligenceConfidenceLabel = 'Faible' | 'Modérée' | 'Bonne' | 'Élevée';

export interface SituationExplanation {
  positiveFactors: string[];
  negativeFactors: string[];
}

export interface Situation {
  id: string;
  title: string;
  type: IncidentType;
  category: string;
  center: {
    lat: number;
    lng: number;
    district: string;
    city: string;
    addressName: string;
  };
  radiusMeters: number;
  firstSeenAt: string;
  lastSeenAt: string;
  reportCount: number;
  independentSourcesCount: number;
  confirmationCount: number;
  rejectionCount: number;
  confidenceScore: number; // 0 - 100
  confidenceLabel: IntelligenceConfidenceLabel;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  status: SituationStatus;
  evolution: SituationEvolution;
  incidentIds: string[];
  contributorIds: string[];
  recommendation: string;
  createdAt: string;
  updatedAt: string;
  explanation: SituationExplanation;
}

export interface ZoneSituationIndex {
  zoneName: string;
  city: string;
  indexScore: number; // 0 - 100
  activeSituationsCount: number;
  criticalSituationsCount: number;
  levelLabel: 'Calme' | 'Vigilance' | 'Perturbée' | 'Critique';
  updatedAt: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  category: 'reporter' | 'community' | 'guardian' | 'special' | 'founder';
}

export interface SentinelleUser {
  id: string;
  name: string;
  email?: string;
  avatar: string;
  city: string;
  district: string;
  level: SentinelleLevel;
  badgeTitle: string;
  points: number;
  trustScore: number; // 0 - 100
  totalReports: number;
  totalConfirmations: number;
  usefulIncidentsCount: number;
  isOfficialNeighborhoodSentinelle: boolean;
  rankToday?: number;
  rankWeek?: number;
  rankMonth?: number;
  rankGlobal?: number;
  badges: Badge[];
  role?: SentinelRole;
  sentinelRankTitle?: SentinelRankTitle;
  sentinelStatus?: SentinelStatus;
  founderBadgeGranted?: boolean;
}

export interface SentinelProfile {
  userId: string;
  userName: string;
  userEmail?: string;
  avatar: string;
  role: SentinelRole;
  rankTitle: SentinelRankTitle;
  xp: number;
  trustScore: number; // 0-100
  totalReports: number;
  confirmedReports: number;
  reliabilityRate: number; // percentage
  completedMissions: number;
  primaryZone: string;
  status: SentinelStatus;
  founderBadgeGranted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SentinelApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar?: string;
  createdAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  motivation: string;
  zone: string;
  language: string;
  experience: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface SentinelAction {
  id: string;
  userId: string;
  type: 'report' | 'confirm' | 'contest' | 'add_info' | 'mission_complete' | 'invalid_report' | 'penalty';
  incidentId?: string;
  createdAt: string;
  result: 'valid' | 'invalid' | 'pending';
  xpAwarded: number;
  details?: string;
}

export interface SentinelMission {
  id: string;
  title: string;
  description: string;
  zone: string;
  priority: 'FAIBLE' | 'MOYENNE' | 'HAUTE' | 'URGENTE';
  status: 'AVAILABLE' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
  createdAt: string;
  expiresAt: string;
  assignedTo?: string;
  xpReward: number;
  incidentId?: string;
}

export interface SentinelAppeal {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  reason: string;
  createdAt: string;
  status: 'PENDING' | 'REVIEWING' | 'APPROVED' | 'REJECTED';
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface FavoritePlace {
  id: string;
  label: 'Maison' | 'Travail' | 'École' | 'Famille' | 'Autre';
  customName?: string;
  address: string;
  lat: number;
  lng: number;
  city: string;
  alertRadiusKm: number;
  active: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  type: 'alert' | 'activity' | 'community' | 'system';
  read: boolean;
  incidentId?: string;
  iconName?: string;
}

export interface CityPreset {
  id: string;
  name: string;
  country: string;
  flag: string;
  lat: number;
  lng: number;
  zoom: number;
  districts: string[];
}

export interface CopilotMessage {
  id: string;
  sender: 'user' | 'copilot';
  text: string;
  timestamp: string;
  suggestions?: string[];
  relatedIncidentIds?: string[];
}

