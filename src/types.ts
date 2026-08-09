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
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  category: 'reporter' | 'community' | 'guardian' | 'special';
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
