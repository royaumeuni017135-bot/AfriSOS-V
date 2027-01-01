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

export type ConfidenceStatus = 'confirme' | 'en_verification' | 'peu_fiable' | 'probable' | 'resolu' | 'rejete';

export type SentinelleLevel = 
  | 'Nouveau'
  | 'Observateur'
  | 'Éclaireur'
  | 'Sentinelle'
  | 'Protecteur'
  | 'Ambassadeur'
  | 'Héros AfriSOS';

export type SentinelRole = 'USER' | 'SENTINEL' | 'SENIOR_SENTINEL' | 'LEAD_SENTINEL' | 'ADMIN' | 'FOUNDER' | 'COFOUNDER';

export type SentinelStatus = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'SUSPENDED' | 'INACTIVE' | 'REVOKED';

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

export interface MediaItem {
  type: 'PHOTO' | 'VIDEO';
  url: string;
  posterUrl?: string;
}

export interface Incident {
  id: string;
  type: IncidentType;
  title: string;
  description: string;
  /** Précisions du formulaire (sous-type, blessés, secours, danger…), séparées par « • » */
  details?: string;
  location: LocationCoordinates;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  confidenceStatus: ConfidenceStatus;
  confirmationsCount: number;
  contestationsCount: number;
  userVoted?: 'confirm' | 'contest' | null;
  createdAt: string; // ISO string
  updatedAt: string;
  authorId?: string;
  authorName: string;
  authorPseudo?: string;
  authorPublicId?: string;
  authorAvatar?: string;
  authorAvatarFrameId?: string;
  authorAvatarAuraId?: string;
  authorLevel: SentinelleLevel;
  authorHasPass?: boolean;
  mediaUrl?: string;
  mediaType?: 'PHOTO' | 'VIDEO' | 'TEXT';
  posterUrl?: string;
  media?: MediaItem[];
  photos?: any[];
  distanceKm?: number;
  confidenceScore?: number; // 0 - 100
  intelligenceStatus?: SituationStatus;
  situationId?: string;
  status?: string; // Statut brut Firestore ('RESOLVED', etc.)
  expiresAt?: string; // ISO date de péremption garantie
  currentStatus?: 'en_cours' | 'en_amelioration' | 'termine' | '';
  statusUpdatedAt?: string; // ISO date de dernière mise à jour de situation
  statusUpdatedBy?: string; // Nom/ID de l'auteur ou de la Sentinelle
  simulation?: boolean;
  isDemo?: boolean;
  isOfficial?: boolean;
  validFrom?: string;
  validUntil?: string;
  confirmerIds?: string[];
  sentinelConfirmerIds?: string[];
  /** Écrit par le serveur : active la règle « seuls les votes faits sur place comptent » pour ce signalement. */
  onSiteRule?: boolean;
  verifiedConfirmerIds?: string[];
  verifiedContesterIds?: string[];
  contesterIds?: string[];
  likesDisabled?: boolean;
  commentsDisabled?: boolean;
  allowLikes?: boolean;
  allowComments?: boolean;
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

export interface RiskZone {
  zoneId: string;
  center: {
    lat: number;
    lng: number;
    district: string;
    city: string;
    addressName: string;
  };
  radius: number;
  riskScore: number;
  dominantIncident: IncidentType;
  eventCount: number;
  confidence: number;
  updatedAt: string;
}

export type BadgeCategory = 
  | 'reporter' 
  | 'community' 
  | 'guardian' 
  | 'special' 
  | 'founder' 
  | 'seniority' 
  | 'publications' 
  | 'xp' 
  | 'raphael' 
  | 'trust' 
  | 'solidarity';

export type BadgeTier = 'bronze' | 'silver' | 'gold';

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  celebratedAt?: string;
  congratsMessage?: string;
  category: BadgeCategory;
  tier?: BadgeTier;
}

export type TrustedContactStatus = 'PENDING' | 'VERIFIED' | 'OPTED_OUT';

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string; // e.g., 'Maman', 'Papa', 'Conjoint(e)', 'Frère/Sœur', 'Proche'
  phone: string;
  whatsappEnabled?: boolean;
  status?: TrustedContactStatus;
  phoneHash?: string;
  phoneMasked?: string;
  verifiedAt?: string | null;
  optedOutAt?: string | null;
  invitedAt?: string | null;
  inviteToken?: string;
  inviteUrl?: string;
  inviteExpiresAt?: string | null;
}

export type SOSStatus = 
  | 'PREPARING'      // Countdown / hold activation
  | 'ACTIVE'         // SOS triggered & active locally
  | 'TRANSMITTING'   // Attempting network transmission
  | 'RECEIVED'       // Confirmed synced to cloud/server
  | 'QUEUED_OFFLINE' // Saved locally awaiting network connection
  | 'FAILED'         // Transmission error
  | 'RESOLVED'       // Closed safely by user or admin
  | 'CANCELLED';     // Cancelled during preparation countdown

export type SOSEmergencyType = 'GENERIC' | 'MEDICAL' | 'SECURITY' | 'FIRE' | 'ACCIDENT';

export interface SOSAlertData {
  syncedAt?: string;
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userLevel?: string;
  userPhone?: string;
  city: string;
  location?: {
    lat: number;
    lng: number;
    accuracy?: number; // meters e.g. ±12m
    addressName?: string;
  };
  locationAvailable: boolean;
  timestamp: string; // ISO string
  batteryLevel?: number | null; // 0 - 100
  batteryCharging?: boolean | null;
  batteryAvailable: boolean;
  networkStatus: 'online' | 'offline';
  destinationRoute?: string | null;
  emergencyType: SOSEmergencyType;
  status: SOSStatus;
  customNote?: string;
  emergencyContactsNotified: string[]; // list of contact IDs
  syncedToCloud: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
  contactsNotificationConfirmed?: boolean;
  contactsNotificationAttempted?: boolean;
  contactsNotifiedAt?: string;
  shareId?: string;
}

export interface SentinelleUser {
  privacyVersion?: number;
  termsVersion?: number;
  acceptedAt?: string;

  id: string;
  name: string;
  firstName?: string;
  pseudo?: string;
  publicPseudo?: string; // Permanent generated public pseudonym (e.g. Veilleur-4821)
  bio?: string;
  email?: string;
  createdAt?: string;
  avatar: string;
  avatarPrivate?: string;
  publicAvatar?: string;
  /** Avatar anonyme choisi par un compte officiel (Fondateur) : sa vraie photo reste séparée */
  anonymousAvatar?: string;
  /** Avatar public de Sentinelle (espace Sentinelle) */
  sentinelAvatar?: string;
  /** Photo affichée dans l'application pour moi seul : 'profile' | 'sentinel' | 'anonymity' (jamais sur les publications) */
  avatarDisplayMode?: 'profile' | 'sentinel' | 'anonymity';
  city: string;
  district: string;
  level: SentinelleLevel;
  badgeTitle: string;
  points: number;
  trustScore: number; // 0 - 100
  totalReports: number;
  totalConfirmations: number;
  usefulIncidentsCount: number;
  completedMissions?: number;
  isOfficialNeighborhoodSentinelle: boolean;
  rankToday?: number;
  rankWeek?: number;
  rankMonth?: number;
  rankGlobal?: number;
  badges: Badge[];
  role?: SentinelRole;
  displayRole?: 'COFOUNDER' | 'ADMIN' | string;
  sentinelRankTitle?: SentinelRankTitle;
  sentinelStatus?: SentinelStatus;
  founderBadgeGranted?: boolean;
  emergencyContacts?: EmergencyContact[];
  avatarFrameId?: string;
  avatarAuraId?: string;
  avatarAccessoryId?: string;
  // Boutique de style (identifiants d'articles équipés)
  styleNameColor?: string | null;
  styleBanner?: string | null;
  styleTitle?: string | null;
  styleVoice?: string | null;
  styleAmbiance?: string | null;
  styleWallpaper?: string | null;
}

export interface SentinelProfile {
  userId: string;
  sentinelId: string;
  userName: string;
  publicPseudo?: string;
  userEmail?: string;
  avatar: string;
  avatarFrameId?: string;
  avatarAuraId?: string;
  avatarAccessoryId?: string;
  role: SentinelRole;
  rankTitle: SentinelRankTitle;
  xp: number;
  trustScore: number; // 0-100
  totalReports: number;
  confirmedReports: number;
  reliabilityRate: number; // percentage
  completedMissions: number;
  primaryZone: string;
  assignedZones: string[];
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  status: SentinelStatus;
  founderBadgeGranted: boolean;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  lastActivityAt?: string;
  assignmentHistory?: { zone: string; assignedAt: string; action: 'ASSIGN' | 'UNASSIGN'; by: string }[];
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
  fullName?: string;
  phone?: string;
  idCardUrl?: string;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
  birthDate?: string;
  residentialAddress?: string;
  profession?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  weeklyAvailability?: string;
  consentAccepted?: boolean;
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
  missionId?: string; // fallback mapping to id
  sentinelId?: string; // fallback mapping to assignedTo
  alertId?: string; // fallback mapping to incidentId
  title: string;
  description: string;
  zone: string;
  priority: 'FAIBLE' | 'MOYENNE' | 'HAUTE' | 'URGENTE' | 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  status: 'AVAILABLE' | 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
  createdAt: string;
  expiresAt: string;
  assignedTo?: string;
  xpReward: number;
  incidentId?: string;
  startedAt?: string;
  completedAt?: string;
  result?: string;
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
  userId?: string;
  type?: 'HOME' | 'WORK' | 'SCHOOL' | 'OTHER' | string;
  label: 'Maison' | 'Travail' | 'École' | 'Famille' | 'Autre' | string;
  customName?: string;
  address?: string;
  lat?: number;
  lng?: number;
  city?: string;
  alertRadiusKm?: number;
  active?: boolean;
  point?: GeographicPoint;
  createdAt?: string;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  type: 'alert' | 'activity' | 'community' | 'system' | 'mission' | 'sentinel' | 'security' | 'wallet' | 'support' | 'alert_update' | 'alert_resolved' | 'SUGGESTION_CREATED' | 'BUG_REPORTED' | 'comment';
  read: boolean;
  incidentId?: string;
  iconName?: string;
  
  // Phase C6.3 Architecture additions
  notificationId?: string;
  userId?: string;
  body?: string; // backup to message
  severity?: 'faible' | 'modere' | 'eleve' | 'critique';
  alertId?: string;
  createdAt?: string;
  readAt?: string;
  expiresAt?: string;
  status?: 'UNREAD' | 'READ' | 'EXPIRED' | 'ARCHIVED';
  /** Date de mise en corbeille (la notification n'apparaît plus dans la liste, supprimée définitivement après 30 jours). */
  trashedAt?: string;
  deepLink?: string;
  targetCity?: string;
  metadata?: Record<string, any>;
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

export type MainTab = 'home' | 'map' | 'report' | 'alerts' | 'profile';

export type CopilotSourceType = 
  | 'REAL_DATA' 
  | 'USER_DATA' 
  | 'COMMUNITY_REPORT' 
  | 'SYSTEM_ANALYSIS' 
  | 'GENERAL_ADVICE';

export type CopilotConfidenceLevel = 
  | 'HIGH' 
  | 'MODERATE' 
  | 'UNVERIFIED' 
  | 'INSUFFICIENT_DATA';

export interface CopilotAction {
  label: string;
  actionType?: 'NAVIGATE_MAP' | 'NAVIGATE_ALERTS' | 'NAVIGATE_REPORT' | 'NAVIGATE_PROFILE' | 'NAVIGATE_INTELLIGENCE' | 'CALL_EMERGENCY' | 'TRIGGER_SOS' | 'RETRY' | string;
  action?: string;
  variant?: 'danger' | 'secondary' | 'primary' | string;
  payload?: any;
}

export interface CopilotMessage {
  id: string;
  sender: 'user' | 'copilot' | 'system';
  text: string;
  timestamp: string;
  suggestions?: string[];
  relatedIncidentIds?: string[];
  sourceType?: CopilotSourceType;
  confidenceLevel?: CopilotConfidenceLevel;
  confidenceScore?: number;
  actions?: CopilotAction[];
  clientActions?: any[];
  allowClientActions?: boolean;
  isError?: boolean;
  sendStatus?: 'sending' | 'sent' | 'error';
  isOfflineResponse?: boolean;
  territorialContext?: {
    city: string;
    district?: string;
    riskScore?: number;
    riskLabel?: string;
    incidentCount?: number;
    activeAlertsCount?: number;
    gpsAccuracy?: number | null;
    isOffline?: boolean;
    dataTimestamp?: string;
  };
}

export type SubscriptionPlanId = 'FREE' | 'PREMIUM_CHAUFFEUR' | 'COMMUNAUTE' | 'PRO' | 'ENTERPRISE';


export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'cancelled' | 'expired';

export type BillingPeriod = 'monthly' | 'yearly';

export interface Plan {
  id: SubscriptionPlanId;
  name: string;
  tagline: string;
  priceMonthlyXof: number;
  priceYearlyXof: number;
  currency: string; // 'FCFA'
  features: string[];
  limits: {
    maxActiveAlertsRadiusKm: number;
    canAccessAdvancedZones: boolean;
    canManageFleet: boolean;
    prioritySupport: boolean;
    apiAccess: boolean;
  };
  badgeColor: string;
  popular?: boolean;
}

export interface UserPlan {
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  expiresAt?: string;
  billingPeriod: BillingPeriod;
  startedAt: string;
  autoRenew: boolean;
}

export type SubscriptionRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type SubscriptionPaymentMethod = 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money' | 'pi_spi';

export interface SubscriptionRequest {
  id: string;
  userId: string;
  userEmail: string;
  planId: SubscriptionPlanId;
  billingPeriod: BillingPeriod;
  amountXof: number;
  paymentMethod: SubscriptionPaymentMethod;
  payerPhone: string;
  payerName?: string;
  transactionRef: string;
  transferTimestamp?: string;
  proofMediaUrl?: string;
  status: SubscriptionRequestStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface UserSubscription {
  userId: string;
  planId: SubscriptionPlanId;
  billingPeriod: BillingPeriod;
  status: 'active' | 'expired' | 'cancelled';
  startedAt: string;
  expiresAt: string;
  activatedBy: string;
  sourceRequestId: string;
  updatedAt: string;
}

export interface SystemPaymentMethod {
  id: SubscriptionPaymentMethod;
  name: string;
  phoneNumber: string;
  merchantName: string;
  instructions?: string;
  isActive: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

export interface Payment {
  id: string;
  userId: string;
  planId: SubscriptionPlanId;
  amountXof: number;
  currency: 'FCFA';
  status: PaymentStatus;
  paymentMethod: 'orange_money' | 'mtn_momo' | 'wave' | 'moov_money' | 'pi_spi' | 'card' | 'cash';
  createdAt: string;
  referenceId?: string;
}

export interface Transaction {
  id: string;
  userId: string;
  userName: string;
  type: 'subscription' | 'payout' | 'partner_fee';
  amountXof: number;
  status: PaymentStatus;
  createdAt: string;
  description: string;
}

export type BusinessType = 'INDIVIDUAL_PRO' | 'COMPANY' | 'FLEET';
export type SectorType = 'Transport' | 'Livraison' | 'VTC' | 'Taxi' | 'Logistique' | 'Autre' | 'Ecole' | 'Sante' | 'Gardiennage' | 'Commerce' | 'Association' | 'BTP' | 'Agriculture';
export type VehicleType = 'Taxi' | 'VTC' | 'Moto' | 'Voiture' | 'Camion' | 'Livraison' | 'Autre' | 'Bus' | 'Ambulance' | 'Poste' | 'Boutique' | 'Groupe' | 'Engin' | 'Parcelle';
export type MemberRole = 'OWNER' | 'ADMIN' | 'FIELD_ORGANIZER' | 'MEMBER' | 'LECTEUR';

export interface BusinessAccount {
  id: string;
  companyName: string;
  /** CHAUFFEUR = indépendant seul ; absent ou ENTREPRISE = équipe */
  accountType?: 'CHAUFFEUR' | 'ENTREPRISE';
  sector: SectorType;
  /** Nom du secteur écrit par l'utilisateur quand le secteur est « Autre » */
  sectorLabel?: string;
  /** Validation du nom de secteur « Autre » par le Fondateur */
  sectorLabelStatus?: 'pending' | 'approved' | 'rejected';
  /** Secteurs supplémentaires (en plus du secteur principal) */
  extraSectors?: SectorType[];
  rccm?: string;
  taxId?: string;
  fleetSize: number;
  contactEmail: string;
  ownerUserId: string;
  status: 'active' | 'pending_verification' | 'suspended' | 'pending_subscription';
  verificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
  isSandbox?: boolean;
  description?: string;
  logoUrl?: string;
  inviteCode?: string;
  memberUids?: string[];
  managerUids?: string[];
  planId?: SubscriptionPlanId;
  createdAt: string;
  updatedAt: string;
}


export interface Vehicle {
  id: string;
  fleetId: string;
  businessId: string;
  name: string;
  type: VehicleType;
  registration?: string;
  status: 'ACTIF' | 'INACTIF';
  assignedDriverId?: string | null;
  assignedDriverName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessMember {
  id: string;
  businessId: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  role: MemberRole;
  status: 'active' | 'invited' | 'suspended';
  onDuty?: boolean;
  gpsConsent?: { given: boolean; at?: string; version?: number };
  dutyUpdatedAt?: string;
  assignedVehicleId?: string | null;
  assignedVehicleName?: string | null;
  createdAt: string;
}

export interface FleetLivePosition {
  userId: string;
  businessId: string;
  memberName: string;
  role: MemberRole;
  vehicleId?: string | null;
  vehicleName?: string | null;
  lat: number;
  lng: number;
  accuracy?: number | null;
  addressName?: string;
  updatedAt: string;
  expiresAt: string;
}

export type FleetAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'CLOSED';

export interface FleetAlert {
  id: string;
  businessId: string;
  triggeredByUid: string;
  triggeredByName: string;
  vehicleId?: string | null;
  vehicleName?: string | null;
  type: 'SOS' | 'ACCIDENT' | 'PANNE' | 'DANGER';
  message: string;
  lat?: number | null;
  lng?: number | null;
  addressName?: string;
  status: FleetAlertStatus;
  acknowledgedByUid?: string | null;
  acknowledgedByName?: string | null;
  acknowledgedAt?: string | null;
  closedByUid?: string | null;
  closedByName?: string | null;
  closedAt?: string | null;
  closingNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PartnerStatus = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'SUSPENDED' | 'REJECTED';
export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
export type AvailabilityStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';

export interface PartnerProfileFacts {
  experienceYears?: number;
  languages?: string[];
  payments?: string[];
  providerType?: string;
  memberSince?: string;
}

export interface PartnerProfile {
  /** Photo de profil ou logo (URL https). */
  photo?: string;
  /** Faits issus du dossier validé : fixés par le serveur, non modifiables par le prestataire. */
  facts?: PartnerProfileFacts;
  tagline?: string;
  bio?: string;
  specialties?: string[];
  prices?: { label: string; price: number }[];
  hours?: string;
  zones?: string;
  portfolio?: { id: string; url: string; caption?: string }[];
}

export interface Partner {
  partnerId: string;
  userId: string;
  businessName: string;
  displayName: string;
  serviceCategories: string[];
  status: PartnerStatus;
  verificationStatus: VerificationStatus;
  trustScore: number;
  rating: number;
  reviewCount?: number;
  acceptanceRate?: number; // 0-100
  avgResponseTimeMins?: number;
  completedJobsCount?: number;
  cancellationRate?: number; // 0-100
  location?: {
    lat: number;
    lng: number;
    zone?: string;
    city?: string;
  };
  availability: AvailabilityStatus;
  /** Classement du dossier (confiance) : visible par les clients. */
  dossierTier?: 'INCOMPLETE' | 'BRONZE' | 'ARGENT' | 'OR' | null;
  commissionRate?: number;
  planId?: 'BASIC' | 'PRO' | 'PREMIUM';
  planExpiresAt?: string | null;
  contactPhone?: string;
  /** Présentation et réalisations du prestataire (écrites par le serveur). */
  profile?: PartnerProfile;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Fleet {
  id: string;
  businessId: string;
  name: string;
  vehiclesCount: number;
  driversCount: number;
  adminUserId: string;
  activeZone: string;
}

// ==========================================
// SYSTÈME DE CRÉDIT PRÉPAYÉ AFRISOS (NOUVEAU MODÈLE SOUVERAIN)
// ==========================================

export type CreditCurrency = 'XOF';

/**
 * Types de mouvement autorisés dans le Grand Livre comptable (Crédit Prépayé AfriSOS).
 * Strictement réservé aux services internes.
 * AUCUN retrait utilisateur, cashout ou transfert P2P autorisé.
 */
export type CreditMovementType = 
  | 'TOPUP' 
  | 'SERVICE_PAYMENT' 
  | 'SERVICE_HOLD' 
  | 'HOLD_RELEASED' 
  | 'REFUND';

export type CreditLedgerStatus = 'PENDING' | 'VALIDATED' | 'REJECTED';

/**
 * Compte de crédit prépayé d'un utilisateur AfriSOS.
 * Distinction stricte : CRÉDIT DISPONIBLE ≠ CRÉDIT RÉSERVÉ
 * - availableCredits : Crédit immédiatement utilisable pour activer un service
 * - heldCredits : Crédit temporairement réservé (séquestre / mission en cours)
 */
export interface AfriSOSCreditAccount {
  userId: string;
  availableCredits: number;
  heldCredits: number;
  currency: 'XOF';
  lastRechargeAt?: string;
  updatedAt: string;
}

/**
 * Entrée immuable du Grand Livre de Crédits AfriSOS (Ledger).
 * Toute variation de crédit doit être adossée à une entrée validée et auditée.
 */
export interface CreditLedgerEntry {
  id: string;
  userId: string;
  type: CreditMovementType;
  amount: number;
  declaredAmount?: number;
  currency: 'XOF';
  relatedEntityId?: string;
  operatorReference?: string;
  status: CreditLedgerStatus;
  validatedBy?: string;
  reason?: string;
  isManualCredit?: boolean;
  createdAt: string;
}

/**
 * Demande de recharge de crédit prépayé AfriSOS (Mobile Money).
 * Enregistrée dans Firestore sous /creditTopups/{topupId}.
 */
export interface WalletAppConfig {
  id?: string;
  minTopupAmount: number;
  maxTopupAmount: number;
  quickTopupAmounts: number[];
  currency: 'XOF';
  betaInfoText?: string;
  depositDelayText?: string;
  depositWarningText?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CreditTopupRequest {
  id: string;
  userId: string;
  userName?: string;
  userPhone?: string;
  senderPhone?: string;
  accountName?: string;
  amount: number;
  validatedAmount?: number;
  currency: 'XOF';
  method: PaymentMethodType;
  operatorReference: string;
  transferTimestamp?: string;
  proofMediaUrl?: string;
  status: 'PENDING' | 'VALIDATED' | 'REJECTED';
  createdAt: string;
  validatedAt?: string;
  validatedBy?: string;
  rejectionReason?: string;
}

// ==========================================
// ANCIENS TYPES WALLET (CONSERVÉS TEMPORAIREMENT POUR COMPATIBILITÉ INTERNE)
// ==========================================

export type WalletCurrency = 'XOF';
export type PaymentMethodType = 'WAVE' | 'ORANGE_MONEY' | 'MTN_MOMO' | 'MOOV_MONEY' | 'PI_SPI' | 'CARD';
export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'PURCHASE' | 'REFUND' | 'ADJUSTMENT' | 'FAMILY_SUBSCRIPTION';
export type FinancialStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';

export interface Wallet {
  id: string;
  userId: string;
  balance: number;
  currency: WalletCurrency;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  userId: string;
  type: TransactionType;
  amount: number;
  currency: WalletCurrency;
  status: FinancialStatus;
  method: PaymentMethodType;
  reference?: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  processedAt?: string;
  processedBy?: string;
}

export interface DepositRequest {
  requestId: string;
  userId: string;
  userName?: string;
  walletId: string;
  amount: number;
  currency: WalletCurrency;
  method: PaymentMethodType;
  phoneNumber: string;
  reference?: string;
  proofUrl?: string;
  status: FinancialStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface WithdrawalRequest {
  requestId: string;
  userId: string;
  userName?: string;
  walletId: string;
  amount: number;
  currency: WalletCurrency;
  method: PaymentMethodType;
  phoneNumber: string;
  status: FinancialStatus;
  createdAt: string;
  updatedAt: string;
  processedAt?: string;
  processedBy?: string;
  rejectionReason?: string;
}

export type ServiceCatalogCategory = 'PREMIUM' | 'PRO' | 'SERVICES' | 'ALERTS' | 'INTELLIGENCE' | 'TRANSPORT' | 'PARTNER_SERVICES';

export interface ServiceCatalogItem {
  id: string;
  name: string;
  description: string;
  category: ServiceCatalogCategory;
  price: number;
  currency: WalletCurrency;
  status: 'active' | 'inactive';
  requiresPlan?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface PurchasedService {
  id: string;
  userId: string;
  itemId: string;
  purchaseTransactionId: string;
  status: 'active' | 'expired';
  activatedAt: string;
  expiresAt?: string;
}

export type AlertStatus = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'ACKNOWLEDGED' | 'UPDATED' | 'RESOLVED' | 'EXPIRED' | 'CANCELLED';

export interface Alert {
  alertId: string;
  type: IncidentType;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  status: AlertStatus;
  title: string;
  description: string;
  sourceEventIds: string[];
  sourceClusterIds: string[];
  riskScore: number;
  confidenceScore: number;
  location: LocationCoordinates;
  radius: number; // in meters
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  createdBy: string;
  validatedBy?: string;
  resolvedBy?: string;
  engineVersion: string;
  simulation: boolean;
  auditId?: string;
  acknowledgedCount?: number;
}

export interface AlertAudit {
  auditId: string;
  userId?: string;
  actorId: string;
  actorRole: SentinelRole;
  action: 'CREATE' | 'VALIDATE' | 'REJECT' | 'UPDATE' | 'DISPATCH' | 'ACKNOWLEDGE' | 'RESOLVE' | 'CANCEL' | 'EXPIRE';
  alertId: string;
  timestamp: string;
  reason: string;
  details?: string;
}





// C7.1 Service & Partner Architecture

export type ServiceCategory = 
  | 'AUTO_ASSISTANCE'
  | 'MOTO_ASSISTANCE'
  | 'TOWING'
  | 'MECHANIC'
  | 'DRIVER'
  | 'VTC'
  | 'PHARMACY'
  | 'MEDICAL'
  | 'SECURITY'
  | 'EMERGENCY_ASSISTANCE'
  | 'FUEL'
  | 'TIRE_SERVICE'
  | 'BATTERY'
  | 'LOCKSMITH'
  | 'ELECTRICIAN'
  | 'PLUMBER';

export type ServiceCatalogStatus = 'ACTIVE' | 'COMING_SOON' | 'HIDDEN';

export interface ServiceModel {
  serviceId: string;
  id?: string;
  category: ServiceCategory;
  catégorie?: ServiceCategory;
  name: string;
  nom?: string;
  description: string;
  icon: string;
  status: ServiceCatalogStatus;
  statut?: ServiceCatalogStatus;
  estimatedPrice: number;
  price?: number;
  prix?: number;
  currency: 'XOF';
  devise?: 'XOF';
  commissionRate: number;
  order: number;
  ordre?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type ServiceRequestStatus = 
  | 'SEARCHING'
  | 'MATCHED'
  | 'SENT'
  | 'ACCEPTED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'EXPIRED';

export interface ServiceRequest {
  requestId: string;
  userId: string;
  serviceId: string;
  category: ServiceCategory;
  location: {
    lat?: number;
    lng?: number;
    address?: string;
    locationAvailable: boolean;
  };
  description?: string;
  urgency: RequestUrgency;
  status: ServiceRequestStatus;
  assignedPartnerId?: string;
  matchedPartnerId?: string;
  partnerCandidates?: string[];
  rejectedPartnerIds?: string[];
  estimatedPrice?: number;
  /** Le client exige un devis avant l'intervention. */
  needsQuote?: boolean;
  quote?: import('./shared/serviceQuote').ServiceQuote;
  paymentStatus?: 'PENDING' | 'HELD' | 'PAID' | 'REFUNDED';
  partnerCommission?: {
    amountXof: number;
    ratePercent: number;
    commissionXof: number;
    partnerNetXof: number;
    status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'CHARGED' | 'PARTIAL' | 'WAIVED' | 'REFUNDED';
    dueAt?: string;
  };
  rating?: {
    stars: number;
    comment?: string;
    createdAt: string;
  };
  createdAt: string;
  updatedAt: string;
}

// C7.2 Matching Engine Interfaces

export type RequestUrgency = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';

export interface MatchingCriteria {
  category: ServiceCategory | string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  urgency?: RequestUrgency;
  locationName?: string;
  timeContext?: string;
  riskLevel?: RiskLevel | string;
  userConstraints?: {
    verifiedOnly?: boolean;
    maxDistanceKm?: number;
  };
}

export interface PartnerMatchScore {
  partner: Partner;
  totalScore: number; // 0 - 100
  distanceKm: number | null;
  distanceUnavailable: boolean;
  scoreBreakdown: {
    availabilityScore: number;
    distanceScore: number;
    verificationScore: number;
    trustScorePart: number;
    ratingScore: number;
    reliabilityScore: number;
  };
  explanations: string[];
  recommendedTag?: string;
  confidenceLevel: number; // 0 - 100
}

export interface MatchingResult {
  matches: PartnerMatchScore[];
  confidence: number;
  expansionLevel: 1 | 2 | 3 | 4; // 1: Immediate Zone, 2: Expanded Zone, 3: City, 4: Region
  expandedRadiusKm: number;
  totalCandidatesEvaluated: number;
  eligibleCandidatesCount: number;
  fallbackTriggered: boolean;
  explanation: string;
}

// --- Protected Trip ("PROTECTION DU TRAJET & DÉCISION B6") Types ---
export type TripDecisionState = 
  | 'CALME' 
  | 'PERTURBE' 
  | 'FORTEMENT_PERTURBE' 
  | 'CRITIQUE' 
  | 'INFORMATION_INSUFFISANTE';

export interface GeographicPoint {
  id?: string;
  name: string;
  city: string;
  district?: string;
  lat: number;
  lng: number;
  isGpsPosition?: boolean;
}

export type ProtectedTripStatus = 'INACTIVE' | 'PROTECTED' | 'WARNING' | 'ALERT' | 'ARRIVED' | 'CANCELLED';

export interface RouteImpact {
  incidentId: string;
  incidentType: IncidentType;
  title: string;
  locationName: string;
  distanceKmToRoute: number;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  estimatedDelayMinutes: number;
  level: 'info' | 'attention' | 'important' | 'critique';
  recommendation: string;
  alternativeAvailable?: boolean;
  alternativeRouteName?: string;
  alternativeDelayAddMinutes?: number;
  detectedAt: string;
}

export interface RouteSituationImpact {
  id: string;
  situationId?: string;
  incidentId?: string;
  type: IncidentType | string;
  title: string;
  locationName: string;
  distanceMetersToRoute: number;
  distanceFormatted: string; // e.g. "À environ 650 m du trajet"
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  status: 'DETECTED' | 'CONFIRMING' | 'ACTIVE' | 'RESOLVED' | 'UNKNOWN';
  confidenceScore: number; // 0 - 100
  estimatedDelayMinutes: number;
  level: 'info' | 'attention' | 'important' | 'critique';
  recommendation: string;
  detectedAt: string;
  lastUpdatedAt: string;
  lat: number;
  lng: number;
  isOnDirectRoute: boolean;
}

export interface WatchZone {
  name: string;
  district?: string;
  issue: string;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  distanceKmFromOrigin: number;
}

export interface RouteAlternative {
  id: string;
  name: string;
  distanceKm: number;
  estimatedMinutes: number;
  delayDifferenceMinutes: number;
  routeIndex: number;
  confidenceScore: number;
  state: TripDecisionState;
  impactsCount: number;
  geometry?: [number, number][];
  waypoints: GeographicPoint[];
  description: string;
}

export interface TripDecisionAnalysis {
  origin: GeographicPoint;
  destination: GeographicPoint;
  corridorRadiusKm: number;
  distanceKm: number;
  estimatedMinutes: number;
  routeIndex: number; // 0 - 100
  confidenceScore: number; // 0 - 100
  state: TripDecisionState;
  stateLabel: string;
  stateDescription: string;
  recommendation: string;
  hasInsufficientData: boolean;
  situationsOnRoute: RouteSituationImpact[];
  situationsInCorridor: RouteSituationImpact[];
  watchZones: WatchZone[];
  routingServiceStatus: 'REAL_ROUTING' | 'CORRIDOR_FALLBACK' | 'UNAVAILABLE';
  routeGeometry?: [number, number][];
  alternatives: RouteAlternative[];
  analyzedAt: string;
}

export interface SavedRoute {
  id: string;
  userId?: string;
  name: string;
  origin: GeographicPoint;
  destination: GeographicPoint;
  lastAnalyzedAt: string;
  lastRouteIndex?: number;
  lastState?: TripDecisionState;
  distanceKm: number;
  estimatedMinutes: number;
  createdAt: string;
}

export interface ProtectedTrip {
  id: string;
  userId?: string;
  origin: GeographicPoint;
  destination: GeographicPoint;
  status: ProtectedTripStatus;
  startedAt: string; // ISO string
  updatedAt: string;
  endedAt?: string;
  distanceKm: number;
  estimatedMinutes: number;
  activeImpacts: RouteImpact[];
  waypoints?: GeographicPoint[];
  alternativeRoute?: {
    id: string;
    name: string;
    distanceKm: number;
    estimatedMinutes: number;
    delayDifferenceMinutes: number;
    waypoints: GeographicPoint[];
    description: string;
  } | null;
  mode: 'NORMAL' | 'DRIVE_MODE';
  /** Alternative choisie par la personne : c'est elle qui est évaluée et suivie. */
  followedAlternativeId?: string | null;
  followedAlternativeName?: string | null;
  offlineSyncedAt?: string;
  corridorRadiusKm?: number;
  routeIndex?: number;
  confidenceScore?: number;
  decisionState?: TripDecisionState;
  analysis?: TripDecisionAnalysis;
}


export type FamilyRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'DEPENDENT';
export type FamilyMemberStatus = 'ACTIVE' | 'PENDING' | 'REFUSED' | 'SUSPENDED';

export interface FamilyPermissions {
  locationOnSos: boolean;
  locationOnActiveRoute: boolean;
  emergencyAlerts: boolean;
  routeAlerts: boolean;
}

export interface FamilyActivityLogEntry {
  id: string;
  type: 'sos' | 'trip' | 'system';
  text: string;
  createdAt: string;
  actorId?: string;
  actorName?: string;
}

export interface FamilyMember {
  id: string;
  userId: string;
  circleId: string;
  name: string;
  email: string;
  phone: string;
  role: FamilyRole;
  status: FamilyMemberStatus;
  permissions: FamilyPermissions;
  joinedAt: string;
  avatarUrl?: string;
  lastKnownLocation?: {
    lat: number;
    lng: number;
    addressName?: string;
    batteryLevel?: number | null;
    updatedAt: string;
  };
  activeSos?: {
    id: string;
    emergencyType: string;
    addressName?: string;
    startedAt: string;
  } | null;
}

export interface FamilyInvitation {
  id: string;
  circleId: string;
  circleName: string;
  invitedEmail: string;
  invitedBy: string;
  status: 'PENDING' | 'ACCEPTED' | 'REFUSED' | 'EXPIRED';
  createdAt: string;
  expiresAt: string;
}

export interface FamilyCircle {
  id: string;
  code?: string;
  ownerId: string;
  name: string;
  description?: string;
  plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX';
  maxMembers?: number;
  createdAt: string;
  updatedAt: string;
  members: FamilyMember[];
  invitations: FamilyInvitation[];
  memberIds: string[]; // For Firestore querying and rules
  activityLog?: FamilyActivityLogEntry[];
  active?: boolean;
  isTrial?: boolean;
  startDate?: string;
  expiryDate?: string | null;
  billingPeriod?: 'monthly' | 'yearly';
  transactionId?: string;
  status?: 'ACTIVE' | 'BLOCKED';
  blockedAt?: string;
  blockedBy?: string;
  blockedReason?: string;
  founderMessage?: {
    text: string;
    sentAt: string;
    sentBy: string;
  };
}

// ==========================================
// CENTRE DE PUBLICATIONS CITOYENNES
// ==========================================

export type CitizenPublicationMediaType = 'PHOTO' | 'VIDEO' | 'TEXT';

export type CitizenPublicationStatus = 'PUBLISHED' | 'PENDING' | 'HIDDEN' | 'REMOVED';

export type CitizenPublicationVisibility = 'PUBLIC' | 'COMMUNITY' | 'PRIVATE';

export interface CitizenPublicationLocation {
  lat?: number;
  lng?: number;
  latitude?: number;
  longitude?: number;
  addressName?: string;
  city?: string;
  district?: string;
  zone?: string;
  precisionMeters?: number;
  isGpsConfirmed?: boolean;
}

export interface CitizenPublicationComment {
  id: string;
  authorId: string;
  authorPublicId?: string;
  authorName: string;
  authorPseudo?: string;
  authorAvatar?: string;
  authorAvatarFrameId?: string;
  authorAvatarAuraId?: string;
  authorAvatarAccessoryId?: string;
  authorLevel?: string;
  content: string;
  createdAt: string;
  /** Réponse à un autre commentaire (id du commentaire parent) */
  parentId?: string | null;
  /** J'aime sur le commentaire */
  likedBy?: string[];
  likesCount?: number;
  /** Épinglé par le fondateur */
  pinned?: boolean;
  pinnedAt?: string | null;
}

export type PublicationDeliveryStatus = 'sending' | 'sent' | 'failed';

export interface CitizenPublication {
  id: string;
  authorId: string;
  authorName: string;
  authorPseudo?: string;
  authorPublicId?: string;
  authorAvatar?: string;
  authorAvatarFrameId?: string;
  authorAvatarAuraId?: string;
  authorAvatarAccessoryId?: string;
  authorLevel?: string;
  title?: string;
  details?: string;
  caption: string;
  mediaType: CitizenPublicationMediaType;
  mediaUrl?: string; // Data URL or Blob URL or External CDN URL
  mediaThumbnail?: string;
  posterUrl?: string;
  media?: MediaItem[];
  photos?: any[];
  createdAt: string; // ISO string
  updatedAt?: string; // ISO string
  location?: CitizenPublicationLocation;
  status: CitizenPublicationStatus;
  deliveryStatus?: PublicationDeliveryStatus; // 'sending' | 'sent' | 'failed'
  visibility: CitizenPublicationVisibility;
  reportCount: number;
  reportedBy?: string[]; // IDs des utilisateurs ayant signalé
  likesCount?: number;
  likedBy?: string[];
  dislikesCount?: number;
  dislikedBy?: string[];
  confirmationsCount?: number;
  contestationsCount?: number;
  commentsCount?: number;
  comments?: CitizenPublicationComment[];
  emergencyEventId?: string; // Association facultative à un incident de sécurité
  emergencyTitle?: string;
  incidentId?: string; // Phase 6 - reference to original incident source of truth
  currentStatus?: 'en_cours' | 'en_amelioration' | 'termine' | '';
  statusUpdatedAt?: string;
  statusUpdatedBy?: string;
  expiresAt?: string; // ISO date de fin de visibilité
  isOfficial?: boolean;
  isIndefinite?: boolean;
  isDerivedFromIncident?: boolean;
  validFrom?: string;
  validUntil?: string;
  likesDisabled?: boolean;
  commentsDisabled?: boolean;
  allowLikes?: boolean;
  allowComments?: boolean;
  isPinned?: boolean;
  pinnedAt?: string;
}

export interface CreatePublicationInput {
  authorId: string;
  authorName: string;
  authorPseudo?: string;
  authorAvatar?: string;
  authorLevel?: string;
  caption: string;
  title?: string;
  description?: string;
  mediaType: CitizenPublicationMediaType;
  mediaUrl?: string;
  mediaThumbnail?: string;
  posterUrl?: string;
  media?: MediaItem[];
  location?: CitizenPublicationLocation;
  emergencyEventId?: string;
  emergencyTitle?: string;
  visibility?: CitizenPublicationVisibility;
  isOfficial?: boolean;
  isIndefinite?: boolean;
  validFrom?: string;
  validUntil?: string;
  likesDisabled?: boolean;
  commentsDisabled?: boolean;
  allowLikes?: boolean;
  allowComments?: boolean;
  isPinned?: boolean;
  pinnedAt?: string;
}

// ============================================================================
// PARTAGE DE POSITION GPS SOUVERAIN (Phase Partage Position 2)
// ============================================================================

export type ShareDurationMinutes = 15 | 60 | 480;

export interface SharedLocation {
  shareId: string;
  userId: string;
  userName?: string;
  coordinates: {
    lat: number;
    lng: number;
    accuracy: number;
  };
  createdAt: string;
  updatedAt?: string;
  expiresAt: string;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
}

// ============================================================================
// RAPHAËL PROGRESS & EVOLUTION SYSTEM
// ============================================================================

export * from './types/raphaelProgress';

export interface PinnedTrend {
  pubId: string;
  order: number;
  expiresAt: string | null;
}

export interface TrendsConfig {
  enabled: boolean;
  maxCards: number;
  autoEnabled: boolean;
  autoMinConfirmations: number;
  autoWindowHours: number;
  pinned: PinnedTrend[];
  hidden: string[];
  includeRaphaelSummary?: boolean;
  includeEditorial?: boolean;
  /** Message du jour écrit par le Fondateur, affiché en haut de la page « Sommaire du jour ». */
  dailySummaryMessage?: string;
  updatedAt: string;
  updatedBy: string;
}

export type AnnouncementType = 'INFO' | 'NOUVEAUTE' | 'MISE_A_JOUR_A_VENIR';
export type AnnouncementStatus = 'draft' | 'published';

export interface AnnouncementFeature {
  title: string;
  description: string;
}

export interface FounderAnnouncement {
  id: string;
  type: AnnouncementType;
  title: string;
  summary: string;
  body: string;
  mediaUrl: string | null;
  ctaLabel: string | null;
  ctaRoute: string | null;
  priority: boolean;
  startAt: string;
  endAt: string | null;
  status: AnnouncementStatus;
  versionTag: string | null;
  plannedDate: string | null;
  features: AnnouncementFeature[];
  notified?: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

