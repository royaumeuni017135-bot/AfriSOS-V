import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  ShieldCheck, 
  Award, 
  Trophy, 
  Star, 
  CheckCircle2, 
  XCircle,
  Clock, 
  MapPin, 
  ChevronRight, 
  ShieldAlert, 
  Flame, 
  Sparkles,
  Info,
  AlertTriangle,
  PlusCircle,
  FileText,
  Send,
  PauseCircle,
  PlayCircle,
  Lock,
  Crown,
  Check,
  Zap,
  Activity,
  UserCheck,
  QrCode
} from 'lucide-react';
import { UserAvatar } from '../shared/UserAvatar';
import { 
  SentinelleUser, 
  Incident, 
  SentinelProfile, 
  SentinelApplication, 
  SentinelAction, 
  SentinelMission,
  SentinelRankTitle,
  SentinelStatus
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { useSubFeature, useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ModuleStatusGuard } from '../ModuleStatusGuard';
import { MediaUploadService } from '../../services/MediaUploadService';
import { 
  SentinelService, 
  SENTINEL_RANK_THRESHOLDS, 
  getSentinelRankForXp, 
  getNextSentinelRankInfo,
  OFFICIAL_SENTINEL_BADGES,
  FOUNDER_EMAIL
} from '../../services/SentinelService';
import { FounderSandboxService } from '../../utils/founderSandbox';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { SENTINEL_APPLICATIONS_OPEN, checkSentinelEligibility, SENTINEL_ELIGIBILITY_THRESHOLDS } from '../../config/sentinelConfig';
import { getStoredIncidents } from '../../utils/storage';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { isIncidentExpired, getIncidentExpirationDate } from '../../services/IncidentExpirationService';
import { useSentinelPass } from '../../hooks/useSentinelPass';
import { SENTINEL_PASS_CONFIG } from '../../config/sentinelPass';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { getPublicAuthorName, getSafePublicAvatar } from '../../utils/publicIdentity';

interface SentinelViewProps {
  onOpenFounderDashboard?: () => void;
  onBack?: () => void;
}

export const SentinelView: React.FC<SentinelViewProps> = ({ onOpenFounderDashboard, onBack }) => {
  const { user, firebaseUser, isGuest, signInWithGoogle, triggerAuthRequiredModal } = useAuth();
  const { getModuleStatus } = useModuleRegistry();
  const sentinelModuleStatus = typeof getModuleStatus === 'function' ? getModuleStatus('sentinel') : 'COMING_SOON';
  const isFounderUser = FounderSandboxService.isFounder(user, firebaseUser);

  // Sub-feature hooks
  const leaderboardSub = useSubFeature('sentinel_leaderboard');
  const verificationSub = useSubFeature('sentinel_verification');
  const applicationSub = useSubFeature('sentinel_application');
  const sentinelPass = useSentinelPass();
  
  // Tabs State
  const [activeTab, setActiveTab] = useState<'overview' | 'incidents' | 'missions' | 'apply' | 'badges' | 'charter'>('overview');
  
  // Sentinel Profile State
  const [profile, setProfile] = useState<SentinelProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  
  // Applications & Actions State
  const [myApplication, setMyApplication] = useState<SentinelApplication | null>(null);
  const [missions, setMissions] = useState<SentinelMission[]>(SentinelService.getStoredMissions());
  const [actions, setActions] = useState<SentinelAction[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>(getStoredIncidents());
  
  // Form State for Application
  const [motivation, setMotivation] = useState('');
  const [zone, setZone] = useState('Abidjan - Cocody');
  const [language, setLanguage] = useState('Français / Dioula');
  const [experience, setExperience] = useState('');
  const [appSubmittedMsg, setAppSubmittedMsg] = useState(false);
  const [appFullName, setAppFullName] = useState(user?.name || '');
  const [appPhone, setAppPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [idCardFrontUrl, setIdCardFrontUrl] = useState('');
  const [idCardBackUrl, setIdCardBackUrl] = useState('');
  const [profession, setProfession] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [weeklyAvailability, setWeeklyAvailability] = useState('5-10 heures / semaine');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Founder Sandbox simulation steps
  const [founderSimulatedEligibility, setFounderSimulatedEligibility] = useState(false);
  const [founderSimulatedFormSent, setFounderSimulatedFormSent] = useState(false);

  // Founder Citizen test mode states
  const [founderCitizenTestMode, setFounderCitizenTestMode] = useState(() => FounderSandboxService.getCitizenTestMode().active);
  const [founderCitizenTestModeEligibilitySimulated, setFounderCitizenTestModeEligibilitySimulated] = useState(() => FounderSandboxService.getCitizenTestMode().eligibilitySimulated);
  const [founderCitizenTestModeFormSent, setFounderCitizenTestModeFormSent] = useState(() => FounderSandboxService.getCitizenTestMode().formSent);
  const [founderCitizenTestModeApproved, setFounderCitizenTestModeApproved] = useState(() => FounderSandboxService.getCitizenTestMode().approvedSimulated);

  // Form info popup toggle state for State 2
  const [showFormInfoModal, setShowFormInfoModal] = useState(false);
  const [showProgramInfoModal, setShowProgramInfoModal] = useState(false);

  // Centralized handlers for Founder Citizen Test Mode
  const handleResetAndExitCitizenTestMode = () => {
    setFounderCitizenTestMode(false);
    setFounderCitizenTestModeEligibilitySimulated(false);
    setFounderCitizenTestModeFormSent(false);
    setFounderCitizenTestModeApproved(false);
    setFounderSimulatedEligibility(false);
    setFounderSimulatedFormSent(false);
    
    // Reset all application form fields
    setAppSubmittedMsg(false);
    setMotivation('');
    setExperience('');
    setAppPhone('');
    setBirthDate('');
    setResidentialAddress('');
    setIdCardFrontUrl('');
    setIdCardBackUrl('');
    setProfession('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setConsentAccepted(false);
    setMyApplication(null);

    FounderSandboxService.resetCitizenTestMode();
    showToast('🧪 Mode test citoyen réinitialisé et quitté.');
  };

  const handleStartOrRestartCitizenTestMode = () => {
    setFounderCitizenTestMode(true);
    setFounderCitizenTestModeEligibilitySimulated(false);
    setFounderCitizenTestModeFormSent(false);
    setFounderCitizenTestModeApproved(false);
    setFounderSimulatedEligibility(false);
    setFounderSimulatedFormSent(false);

    // Reset all application form fields
    setAppSubmittedMsg(false);
    setMotivation('');
    setExperience('');
    setAppPhone('');
    setBirthDate('');
    setResidentialAddress('');
    setIdCardFrontUrl('');
    setIdCardBackUrl('');
    setProfession('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setConsentAccepted(false);
    setMyApplication(null);

    FounderSandboxService.saveCitizenTestMode({
      active: true,
      eligibilitySimulated: false,
      formSent: false,
      approvedSimulated: false
    });
    showToast('🧪 Mode test citoyen réinitialisé — Départ à l\'État 1 (Conditions non remplies).');
  };

  // Modal State for Add Info on Incident
  const [selectedIncidentForInfo, setSelectedIncidentForInfo] = useState<Incident | null>(null);
  const [infoText, setInfoText] = useState('');
  const [infoSeverity, setInfoSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [actionSuccessToast, setActionSuccessToast] = useState<string | null>(null);

  // Modal State for Appeal (Réexamen)
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealSubmitted, setAppealSubmitted] = useState(false);

  // Load Sentinel Profile & Application & Subscribe to Incidents
  useEffect(() => {
    loadSentinelData();
    const unsub = IncidentRepository.subscribe((updatedInc) => {
      setIncidents(updatedInc);
    });
    return () => {
      if (unsub) unsub();
    };
  }, [user.id, firebaseUser]);

  const loadSentinelData = async () => {
    setLoadingProfile(true);
    if (user.id) {
      const p = await SentinelService.getSentinelProfile(user.id);
      setProfile(p);

      // Check applications
      const apps = SentinelService.getStoredApplications();
      const userApp = apps.find(a => a.userId === user.id);
      setMyApplication(userApp || null);

      // Actions
      const acts = SentinelService.getStoredActions().filter(a => a.userId === user.id);
      setActions(acts);
    }
    setLoadingProfile(false);
  };

  const [founderTestModeEnabled, setFounderTestModeEnabled] = useState(() => getFounderTestModeForPage('sentinel'));

  const handleToggleFounderTestMode = (enabled: boolean) => {
    setFounderTestModeEnabled(enabled);
    if (!enabled) {
      handleResetAndExitCitizenTestMode();
    }
  };

  const isTestMode = isFounderUser && founderTestModeEnabled;
  
  // STATE 4: Candidature validée / Sentinelle active
  const isSentinel = (isTestMode && founderCitizenTestMode)
    ? founderCitizenTestModeApproved
    : (Boolean(profile && profile.status !== 'SUSPENDED') || 
       (isTestMode && founderSimulatedFormSent) || 
       user.isOfficialNeighborhoodSentinelle ||
       myApplication?.status === 'APPROVED');

  // STATE 3: Formulaire envoyé, en attente de validation manuelle (PENDING)
  const isPendingApplication = !isSentinel && (
    (isTestMode && founderCitizenTestMode)
      ? (founderCitizenTestModeFormSent && !founderCitizenTestModeApproved)
      : (myApplication?.status === 'PENDING' || appSubmittedMsg || (isTestMode && founderSimulatedFormSent))
  );

  const isSuspended = profile?.status === 'SUSPENDED';
  const isPaused = profile?.status === 'PAUSED';

  // For non-Sentinels, default to the candidature & eligibility conditions tab
  useEffect(() => {
    if (!isSentinel) {
      if (applicationSub.visible) {
        setActiveTab('apply');
      } else {
        setActiveTab('overview');
      }
    }
  }, [isSentinel, applicationSub.visible]);

  useEffect(() => {
    if (user?.name) {
      setAppFullName(user.name);
    }
  }, [user]);

  // Toggle Pause/Active Mode
  const handleTogglePause = async () => {
    if (!profile) return;
    const newStatus: SentinelStatus = profile.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    await SentinelService.setSentinelStatus(profile.userId, newStatus, firebaseUser?.email || user.email || 'user');
    setProfile({ ...profile, status: newStatus });
    showToast(newStatus === 'PAUSED' ? 'Mode PAUSE activé. Vos missions sont temporairement suspendues.' : 'Statut ACTIF rétabli. Bienvenue de retour en mission !');
  };

  // Submit Sentinel Application
  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicationSub.active) {
      showToast("⚠️ Les candidatures sont temporairement indisponibles.");
      return;
    }
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous avec Google pour déposer votre candidature de Sentinelle.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    if (!motivation || !zone) return;
    if (!consentAccepted) {
      showToast('⚠️ Vous devez accepter la certification de vos informations pour postuler.');
      return;
    }

    const newApp = await SentinelService.submitApplication({
      userId: user.id,
      userName: user.name,
      userEmail: user.email || firebaseUser?.email || '',
      userAvatar: user.avatar,
      motivation,
      zone,
      language,
      experience,
      fullName: appFullName || user.name,
      phone: appPhone,
      idCardFrontUrl,
      idCardBackUrl,
      birthDate,
      residentialAddress,
      profession,
      emergencyContactName,
      emergencyContactPhone,
      weeklyAvailability,
      consentAccepted
    });

    setMyApplication(newApp);
    setAppSubmittedMsg(true);
    showToast('Candidature envoyée avec succès au Comité des Sentinelles !');
  };

  // Confirm / Dispute Incident
  const handleIncidentAction = async (incident: Incident, type: 'confirm' | 'contest') => {
    if (!verificationSub.active) {
      showToast("⚠️ Les validations d'incidents sont temporairement indisponibles.");
      return;
    }
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour valider des incidents en tant que Sentinelle.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    if (isSuspended) {
      showToast('Compte suspendu. Effectuez une demande de réexamen.');
      return;
    }

    const { xpAwarded, newXp, newRank } = await SentinelService.recordAction(
      user.id, 
      type, 
      incident.id, 
      `Validation d'incident ${incident.type} à ${incident.location.district || incident.location.city}`
    );

    // Update local incident status
    const updatedIncidents = incidents.map(inc => {
      if (inc.id === incident.id) {
        return {
          ...inc,
          confirmationsCount: type === 'confirm' ? inc.confirmationsCount + 1 : inc.confirmationsCount,
          contestationsCount: type === 'contest' ? inc.contestationsCount + 1 : inc.contestationsCount,
          userVoted: type
        };
      }
      return inc;
    });
    setIncidents(updatedIncidents);

    showToast(`✓ Action enregistrée (+${xpAwarded} XP) • Rang : ${newRank}`);
    loadSentinelData();
  };

  // Submit Additional Information on Incident
  const handleSubmitAdditionalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncidentForInfo || !infoText) return;

    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }

    const { xpAwarded } = await SentinelService.recordAction(
      user.id,
      'add_info',
      selectedIncidentForInfo.id,
      `Précision : ${infoText.substring(0, 50)}...`
    );

    setSelectedIncidentForInfo(null);
    setInfoText('');
    showToast(`✓ Information complémentaire transmise à la communauté (+${xpAwarded} XP)`);
    loadSentinelData();
  };

  // Accept Mission
  const handleAcceptMission = async (missionId: string) => {
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour accepter une mission.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    const list = [...missions];
    const m = list.find(mi => mi.id === missionId);
    if (m) {
      m.status = 'ACCEPTED';
      m.assignedTo = user.id;
      setMissions(list);
      localStorage.setItem('afrisos_sentinel_missions_v1', JSON.stringify(list));
      showToast('✓ Mission acceptée ! Rendez-vous sur place pour la valider.');
    }
  };

  // Complete Mission
  const handleCompleteMission = async (missionId: string) => {
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour participer aux missions.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    if (isSuspended) return;

    await SentinelService.completeMission(missionId, user.id);
    setMissions(SentinelService.getStoredMissions());
    showToast('🏆 Mission accomplie ! +25 XP crédités sur votre profil Sentinelle.');
    loadSentinelData();
  };

  // Submit Appeal for Suspended Account
  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealReason) return;

    await SentinelService.submitAppeal({
      userId: user.id,
      userName: user.name,
      userEmail: user.email || firebaseUser?.email || '',
      reason: appealReason
    });

    setAppealSubmitted(true);
    setShowAppealModal(false);
    showToast('Demande de réexamen transmise au Fondateur.');
  };

  const handleOpenDigitalCard = () => {
    if (!user?.id) return;
    window.history.pushState({ view: 'verify-pass' }, '', `/verify-pass/${user.id}`);
    // Dispatch popstate event to trigger App.tsx routing
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const [isAlertingQuartier, setIsAlertingQuartier] = useState(false);
  const [quartierAlertMsg, setQuartierAlertMsg] = useState('');
  const [isSendingQuartierAlert, setIsSendingQuartierAlert] = useState(false);

  const handleSendQuartierAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quartierAlertMsg.trim()) return;
    setIsSendingQuartierAlert(true);
    
    try {
      // Simulation d'envoi massif SMS/Push aux habitants du quartier
      await new Promise(r => setTimeout(r, 2000));
      showToast('🚀 Alerte de quartier envoyée ! SMS prioritaires distribués aux habitants.');
      setIsAlertingQuartier(false);
      setQuartierAlertMsg('');
    } catch (err) {
      showToast('❌ Échec de l\'envoi de l\'alerte.');
    } finally {
      setIsSendingQuartierAlert(false);
    }
  };

  const showToast = (msg: string) => {
    setActionSuccessToast(msg);
    setTimeout(() => setActionSuccessToast(null), 3500);
  };

  // 1. Format Time Remaining Before Expiration
  const formatTimeRemaining = (expiresAtDate: Date): string => {
    const diffMs = expiresAtDate.getTime() - Date.now();
    if (diffMs <= 0) return 'Expiré';
    const totalMinutes = Math.floor(diffMs / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}min`;
    }
    return `${mins}min`;
  };

  // 2. Real Active Non-Expired Incidents Sorted by Urgency then Recency
  const SEVERITY_WEIGHT: Record<string, number> = {
    critique: 4,
    eleve: 3,
    modere: 2,
    faible: 1
  };

  const activeIncidents = React.useMemo(() => {
    return incidents
      .filter(inc => !isIncidentExpired(inc))
      .sort((a, b) => {
        const wA = SEVERITY_WEIGHT[a.severity] || 1;
        const wB = SEVERITY_WEIGHT[b.severity] || 1;
        if (wB !== wA) return wB - wA;
        // Mise en avant du Pass Sentinelle : à gravité égale, ses signalements passent en premier
        const pA = a.authorHasPass ? 1 : 0;
        const pB = b.authorHasPass ? 1 : 0;
        if (pB !== pA) return pB - pA;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [incidents]);

  // 3. Dynamically Generated Missions from Unconfirmed Active Incidents
  const activeMissions = React.useMemo(() => {
    const storedMissions = SentinelService.getStoredMissions();
    
    // Filter active incidents that still need confirmation / levée de doute
    const unconfirmedIncidents = activeIncidents.filter(
      inc => inc.confidenceStatus !== 'confirme' && inc.confidenceStatus !== 'resolu'
    );

    const dynamicMissions: SentinelMission[] = unconfirmedIncidents.map(inc => {
      const existing = storedMissions.find(m => m.incidentId === inc.id || m.id === `m_dyn_${inc.id}`);
      const status = existing ? existing.status : 'AVAILABLE';

      return {
        id: `m_dyn_${inc.id}`,
        title: `Vérification : ${inc.title}`,
        description: `Inspecter et valider l'incident (${inc.type}) signalé à ${inc.location.district || inc.location.addressName || inc.location.city}.`,
        zone: `${inc.location.city}${inc.location.district ? ' - ' + inc.location.district : ''}`,
        priority: inc.severity === 'critique' ? 'CRITICAL' : inc.severity === 'eleve' ? 'URGENTE' : 'MOYENNE',
        status: status as any,
        createdAt: inc.createdAt,
        expiresAt: inc.expiresAt,
        xpReward: 25,
        incidentId: inc.id
      };
    });

    // Keep any manual missions that are already accepted/completed
    const manualMissions = storedMissions.filter(m => !m.incidentId || !m.id.startsWith('m_dyn_'));
    return [...dynamicMissions, ...manualMissions];
  }, [activeIncidents, missions]);

  // 4. Mini-Classement Top 5 Sentinelles
  const topSentinels = React.useMemo(() => {
    const allProfiles = SentinelService.getStoredProfiles();
    let list = [...allProfiles];
    if (user.id && profile && !list.some(p => p.userId === user.id)) {
      list.unshift(profile);
    }
    return list
      .sort((a, b) => (b.xp || 0) - (a.xp || 0))
      .slice(0, 5);
  }, [profile, user.id]);

  // 5. Calculated Progress Metrics
  const currentXp = profile?.xp || user.points || 0;
  const currentRankInfo = getSentinelRankForXp(currentXp);
  const nextRankInfo = getNextSentinelRankInfo(currentXp);
  const trustScore = profile?.trustScore || user.trustScore || 85;

  // Real eligibility stats
  const publishedReportsCount = user.totalReports || profile?.totalReports || 0;
  const confirmedReportsCount = Math.max(user.usefulIncidentsCount || 0, user.totalConfirmations || 0, profile?.confirmedReports || 0);
  const completedMissionsCount = user.completedMissions || profile?.completedMissions || missions.filter(m => m.status === 'COMPLETED').length;

  const confirmationsGivenCount = React.useMemo(() => {
    return incidents.filter(i => {
      const isSelf = (i.authorId && (i.authorId === user.id || (firebaseUser?.uid && i.authorId === firebaseUser.uid))) || 
                     (!i.authorId && i.authorName === user.name);
      return (i.confirmerIds?.includes(user.id) || (firebaseUser?.uid && i.confirmerIds?.includes(firebaseUser.uid))) && !isSelf;
    }).length;
  }, [incidents, user.id, user.name, firebaseUser?.uid]);

  const sentinelVotesCountThisMonth = React.useMemo(() => {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    return incidents.filter(i => {
      if (!i.sentinelConfirmerIds?.includes(user.id)) return false;
      const d = new Date(i.createdAt);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }).length;
  }, [incidents, user.id]);

  const sentinelSinceDate = profile?.verifiedAt || profile?.createdAt || new Date().toISOString();
  const sentinelDays = Math.max(1, Math.floor((Date.now() - new Date(sentinelSinceDate).getTime()) / (1000 * 60 * 60 * 24)));
  const seniorityText = sentinelDays > 30 ? `${Math.floor(sentinelDays / 30)} mois (${sentinelDays} jours)` : `${sentinelDays} jours`;

  // Real Badges with thresholds
  const badgesWithProgress = React.useMemo(() => {
    return OFFICIAL_SENTINEL_BADGES.map(badge => {
      let unlocked = false;
      let current = 0;
      let required = 1;
      let progressText = '';

      switch (badge.id) {
        case 'sb_1': // Première Veille
          required = 1;
          current = Math.min(1, confirmedReportsCount + publishedReportsCount);
          unlocked = current >= required || Boolean(badge.unlocked);
          progressText = unlocked ? 'Débloqué ✓' : `${current} / ${required} contribution`;
          break;
        case 'sb_2': // Observateur
          required = 10;
          current = Math.min(10, confirmedReportsCount);
          unlocked = current >= required;
          progressText = unlocked ? 'Débloqué ✓' : `${current} / ${required} confirmations`;
          break;
        case 'sb_3': // Sentinelle Locale
          required = 25;
          current = Math.min(25, publishedReportsCount);
          unlocked = current >= required;
          progressText = unlocked ? 'Débloqué ✓' : `${current} / ${required} signalements`;
          break;
        case 'sb_4': // Réactivité
          required = 5;
          current = Math.min(5, completedMissionsCount);
          unlocked = current >= required;
          progressText = unlocked ? 'Débloqué ✓' : `${current} / ${required} missions réussies`;
          break;
        case 'sb_5': // Fiabilité Élite
          required = 90;
          current = trustScore;
          unlocked = current >= required;
          progressText = unlocked ? 'Débloqué ✓' : `${current}% / ${required}% score de confiance`;
          break;
        case 'sb_6': // Médaille d'Or du Fondateur
          unlocked = Boolean(profile?.founderBadgeGranted);
          current = unlocked ? 1 : 0;
          required = 1;
          progressText = unlocked ? 'Débloqué ✓' : 'Décision officielle du Fondateur';
          break;
        default:
          unlocked = Boolean(badge.unlocked);
          progressText = unlocked ? 'Débloqué ✓' : 'En cours';
      }

      const progressPercent = Math.min(100, Math.round((current / Math.max(1, required)) * 100));

      return {
        ...badge,
        unlocked,
        current,
        required,
        progressText,
        progressPercent
      };
    });
  }, [publishedReportsCount, confirmedReportsCount, completedMissionsCount, trustScore, profile]);

  if (sentinelModuleStatus !== 'ACTIVE' && !isFounderUser) {
    return (
      <ModuleStatusGuard moduleId="sentinel" onBack={onBack}>
        <div />
      </ModuleStatusGuard>
    );
  }

  // --------------------------------------------------------------------------
  // ÉTAT 1 : Conditions non remplies (4 barres + formulaire verrouillé)
  // --------------------------------------------------------------------------
  const renderState1ConditionsNotMetScreen = () => {
    const isFounder = isFounderUser || FounderSandboxService.isFounder(user, firebaseUser);
    const eligibility = checkSentinelEligibility(user);

    return (
      <div className="w-full max-w-2xl mx-auto pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-5 text-gray-950 dark:text-white animate-in fade-in duration-200">
        {actionSuccessToast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#D4AF37] text-black font-extrabold text-xs px-4 py-2.5 rounded-2xl shadow-2xl border border-black flex items-center gap-2 animate-bounce">
            <Zap className="w-4 h-4 fill-current" />
            <span>{actionSuccessToast}</span>
          </div>
        )}

        {isTestMode && (
          founderCitizenTestMode ? (
            <div className="p-3.5 rounded-2xl bg-amber-500 text-black font-extrabold text-xs flex items-center justify-between gap-3 shadow-lg">
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 block shrink-0 animate-ping" />
                🧪 ÉTAT 1/4 (MODE TEST CITOYEN) : Conditions d'éligibilité non remplies
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleStartOrRestartCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-900 text-amber-100 hover:bg-amber-950 text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                  title="Réinitialiser et repartir de l'État 1"
                >
                  🔄 Resimuler
                </button>
                <button
                  type="button"
                  onClick={handleResetAndExitCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-black light:bg-[#FAF7F0] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] hover:bg-neutral-800 light:hover:bg-[#EAE5D9] text-[11px] font-black transition-all cursor-pointer"
                >
                  Quitter le mode test
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-[#D4AF37]/40 light:border-[#E5DFD5] text-xs flex items-center justify-between gap-3">
              <span className="text-gray-300 light:text-[#57524D] font-medium text-[11px] flex items-center gap-1.5">
                👑 <strong className="text-[#D4AF37] light:text-[#8C7322]">Espace Fondateur</strong> — Mode Test Citoyen inactif
              </span>
              <button
                type="button"
                onClick={handleStartOrRestartCitizenTestMode}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[11px] shadow transition-all shrink-0 cursor-pointer"
              >
                🧪 Resimuler le parcours Citoyen (État 1)
              </button>
            </div>
          )
        )}

        {/* HERO BANNER CARD - GOLDEN GRADIENT */}
        <div className="relative overflow-hidden p-6 rounded-3xl bg-gradient-to-br from-[#1E1807] via-[#0B0B0C] to-[#120F05] light:from-[#FFFDF8] light:via-[#FAF7F0] light:to-[#F3EFE6] border border-[#D4AF37]/50 light:border-[#E5DFD5] shadow-xl space-y-4">
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-32 h-32 bg-[#D4AF37]/10 light:bg-[#D4AF37]/5 rounded-full blur-2xl" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/30 light:border-[#8C7322]/40 inline-block">
                Badge d'Honneur Civique
              </span>
              <div className="relative inline-block pr-12 max-w-full">
                <h1 className="text-xl sm:text-2xl font-black font-serif text-white light:text-[#171513] tracking-wide leading-tight">
                  Devenir Sentinelle de Quartier
                </h1>
                <FounderTestSwitch
                  page="sentinel"
                  isActive={founderTestModeEnabled}
                  onToggle={handleToggleFounderTestMode}
                  className="absolute right-0 bottom-0 z-20"
                />
              </div>
              <p className="text-xs text-gray-300 light:text-[#57524D] max-w-md">
                Devenez le référent de confiance d'AfriSOS pour protéger et veiller sur vos voisins en coordonnant les urgences de terrain.
              </p>
            </div>
            
            <button
              type="button"
              onClick={() => setShowProgramInfoModal(true)}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F3D982] to-[#D4AF37] hover:scale-[1.03] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-[#D4AF37]/20 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 fill-current animate-spin-slow" />
              <span>✨ En savoir plus sur le programme Sentinelle</span>
            </button>
          </div>
        </div>

        {myApplication?.status === 'REJECTED' && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs space-y-1">
            <div className="flex items-center gap-2 font-bold text-red-400">
              <XCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>CANDIDATURE PRÉCÉDENTE NON RETENUE</span>
            </div>
            <p className="text-[11px] text-gray-300 light:text-[#57524D]">
              Votre précédente demande n'a pas été retenue par le Comité des Sentinelles. Réunissez les 4 conditions ci-dessous pour pouvoir déposer un nouveau dossier.
            </p>
          </div>
        )}

        {/* 4 Eligibility Progress Bars */}
        <div className="p-5 sm:p-6 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 shadow-xl">
          <div>
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider block">
              ÉTAPE 1 / 4 — EXIGENCES D'ACCÈS
            </span>
            <h2 className="text-lg font-black font-serif text-[#171513] dark:text-white">
              Votre Progression Civique
            </h2>
            <p className="text-xs text-gray-400 light:text-[#57524D] mt-1 leading-relaxed">
              Le Comité valide automatiquement votre éligibilité dès que votre historique d'engagement atteint les seuils souverains d'AfriSOS.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            {/* Condition 1 */}
            <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold flex items-center gap-1.5 text-gray-200 light:text-[#171513]">
                  {eligibility.totalReports.met ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4 text-amber-400" />}
                  1. Signalements publiés
                </span>
                <span className={`font-mono font-bold text-[10px] ${eligibility.totalReports.met ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {eligibility.totalReports.current} / {eligibility.totalReports.required}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${eligibility.totalReports.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (eligibility.totalReports.current / eligibility.totalReports.required) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic">
                {eligibility.totalReports.met ? '✓ Seuil de publication franchi.' : `Encore ${eligibility.totalReports.required - eligibility.totalReports.current} signalement(s) nécessaire(s).`}
              </p>
            </div>

            {/* Condition 2 */}
            <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold flex items-center gap-1.5 text-gray-200 light:text-[#171513]">
                  {eligibility.confirmedReports.met ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4 text-amber-400" />}
                  2. Signalements validés
                </span>
                <span className={`font-mono font-bold text-[10px] ${eligibility.confirmedReports.met ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {eligibility.confirmedReports.current} / {eligibility.confirmedReports.required}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${eligibility.confirmedReports.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (eligibility.confirmedReports.current / eligibility.confirmedReports.required) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic">
                {eligibility.confirmedReports.met ? '✓ Utilité publique confirmée.' : `Encore ${eligibility.confirmedReports.required - eligibility.confirmedReports.current} confirmation(s) communautaire(s).`}
              </p>
            </div>

            {/* Condition 3 */}
            <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold flex items-center gap-1.5 text-gray-200 light:text-[#171513]">
                  {eligibility.trustScore.met ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4 text-amber-400" />}
                  3. Indice de Confiance
                </span>
                <span className={`font-mono font-bold text-[10px] ${eligibility.trustScore.met ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {eligibility.trustScore.current}% / {eligibility.trustScore.required}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${eligibility.trustScore.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (eligibility.trustScore.current / eligibility.trustScore.required) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic">
                {eligibility.trustScore.met ? '✓ Réputation solide.' : `Maintenez des signalements précis pour remonter votre score.`}
              </p>
            </div>

            {/* Condition 4 */}
            <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold flex items-center gap-1.5 text-gray-200 light:text-[#171513]">
                  {eligibility.accountAgeDays.met ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4 text-amber-400" />}
                  4. Ancienneté du compte
                </span>
                <span className={`font-mono font-bold text-[10px] ${eligibility.accountAgeDays.met ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {eligibility.accountAgeDays.current} j / {eligibility.accountAgeDays.required} j
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${eligibility.accountAgeDays.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (eligibility.accountAgeDays.current / eligibility.accountAgeDays.required) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic">
                {eligibility.accountAgeDays.met ? '✓ Expérience requise validée.' : `Compte actif depuis ${eligibility.accountAgeDays.current} jours.`}
              </p>
            </div>
          </div>

          {isTestMode && (
            <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] space-y-2">
              <button
                type="button"
                onClick={() => {
                  if (founderCitizenTestMode) {
                    setFounderCitizenTestModeEligibilitySimulated(true);
                  } else {
                    setFounderSimulatedEligibility(true);
                  }
                  showToast('⚡ [MODE TEST] Conditions d\'éligibilité validées ! Passage à l\'État 2.');
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-xs shadow-lg flex items-center justify-center gap-2 transition-all active:scale-98"
              >
                <Zap className="w-4 h-4 fill-current animate-bounce" />
                <span>⚡ Simuler validation des 4 conditions (Passer à l'État 2)</span>
              </button>
            </div>
          )}
        </div>

        {/* Locked Form below */}
        <div className="p-6 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] opacity-50 select-none relative overflow-hidden">
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/90 backdrop-blur-[3px] rounded-3xl p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-black border border-[#D4AF37] text-[#D4AF37] flex items-center justify-center mb-3.5 shadow-2xl shadow-[#D4AF37]/20">
              <Lock className="w-6 h-6 animate-pulse" />
            </div>
            <p className="font-extrabold text-[#D4AF37] text-xs uppercase tracking-wider">Candidature Verrouillée 🔒</p>
            <p className="text-[11px] text-gray-300 mt-1.5 max-w-[280px] leading-relaxed">
              Les conditions d'accès ne sont pas encore réunies. Continuez à signaler et confirmer les incidents de votre quartier pour débloquer votre accès.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">FORMULAIRE DE RECRUTEMENT</h2>
            <p className="text-xs text-gray-400 light:text-[#57524D]">Veuillez d'abord compléter l'Étape 1.</p>
          </div>
        </div>
      </div>
    );
  };

  // --------------------------------------------------------------------------
  // ÉTAT 2 : Conditions remplies (Bannière compacte + Formulaire actif avec (i))
  // --------------------------------------------------------------------------
  const renderState2ConditionsMetScreen = () => {
    const isFounder = isFounderUser || FounderSandboxService.isFounder(user, firebaseUser);

    return (
      <div className="w-full max-w-2xl mx-auto pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-4 text-gray-950 dark:text-white animate-in fade-in duration-200">
        {actionSuccessToast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#D4AF37] text-black font-extrabold text-xs px-4 py-2.5 rounded-2xl shadow-2xl border border-black flex items-center gap-2 animate-bounce">
            <Zap className="w-4 h-4 fill-current" />
            <span>{actionSuccessToast}</span>
          </div>
        )}

        {isTestMode && (
          founderCitizenTestMode ? (
            <div className="p-3.5 rounded-2xl bg-amber-500 text-black font-extrabold text-xs flex items-center justify-between gap-3 shadow-lg">
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 block shrink-0 animate-ping" />
                🧪 ÉTAT 2/4 (MODE TEST CITOYEN) : Conditions validées — Formulaire actif
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleStartOrRestartCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-900 text-amber-100 hover:bg-amber-950 text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                  title="Réinitialiser et repartir de l'État 1"
                >
                  🔄 Resimuler
                </button>
                <button
                  type="button"
                  onClick={handleResetAndExitCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-black light:bg-[#FAF7F0] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] hover:bg-neutral-800 light:hover:bg-[#EAE5D9] text-[11px] font-black transition-all cursor-pointer"
                >
                  Quitter le mode test
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-[#D4AF37]/40 light:border-[#E5DFD5] text-xs flex items-center justify-between gap-3">
              <span className="text-gray-300 light:text-[#57524D] font-medium text-[11px] flex items-center gap-1.5">
                👑 <strong className="text-[#D4AF37] light:text-[#8C7322]">Espace Fondateur</strong> — Mode Test Citoyen inactif
              </span>
              <button
                type="button"
                onClick={handleStartOrRestartCitizenTestMode}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[11px] shadow transition-all shrink-0 cursor-pointer"
              >
                🧪 Resimuler le parcours Citoyen (État 1)
              </button>
            </div>
          )
        )}

        <div className="flex items-center justify-between gap-3 p-1">
          <div className="relative inline-block pr-12 max-w-full">
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#8C7322] uppercase tracking-wider block">
              PROGRAMME CIVIQUE AFRISOS
            </span>
            <h1 className="text-xl font-black font-serif text-[#171513] dark:text-white">
              Devenir Sentinelle de Quartier
            </h1>
            <FounderTestSwitch
              page="sentinel"
              isActive={founderTestModeEnabled}
              onToggle={handleToggleFounderTestMode}
              className="absolute right-0 bottom-0 z-20"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowProgramInfoModal(true)}
            className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#2A200A] via-[#1A1A1A] to-[#2A200A] light:from-[#FAF7F0] light:via-[#F3EFE6] light:to-[#FAF7F0] border border-[#D4AF37] light:border-[#8C7322] text-[#D4AF37] light:text-[#8C7322] hover:bg-[#D4AF37] hover:text-black light:hover:bg-[#8C7322] light:hover:text-white font-extrabold text-xs flex items-center gap-1.5 shadow-lg transition-all active:scale-95 shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322]" />
            <span>✨ En savoir plus</span>
          </button>
        </div>

        {myApplication?.status === 'REJECTED' && (
          <div className="p-4 rounded-2xl bg-amber-500/15 light:bg-amber-50 border border-amber-500/30 light:border-amber-300 text-amber-300 light:text-amber-800 text-xs space-y-1">
            <div className="flex items-center gap-2 font-bold text-amber-300 light:text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-300 light:text-amber-800 shrink-0" />
              <span>CANDIDATURE PRÉCÉDENTE NON RETENUE</span>
            </div>
            <p className="text-[11px] text-gray-300 light:text-[#57524D]">
              Votre précédente demande n'a pas été retenue par le Comité. Vos conditions d'éligibilité étant toujours validées, vous pouvez soumettre un nouveau dossier révisé ci-dessous.
            </p>
          </div>
        )}

        {/* SINGLE COMPACT BANNER (REPLACES THE 4 PROGRESS BARS COMPLETELY) */}
        <div className="p-4 rounded-2xl bg-emerald-500/15 light:bg-emerald-50 border border-emerald-500/30 light:border-emerald-300 text-emerald-400 light:text-emerald-800 text-xs flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 light:bg-emerald-100 border border-emerald-500/40 light:border-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 light:text-emerald-700" />
            </div>
            <div>
              <h4 className="font-extrabold text-xs text-emerald-400 light:text-emerald-800 uppercase tracking-wider">
                ✅ Conditions validées — Vous pouvez maintenant postuler
              </h4>
              <p className="text-[11px] text-gray-300 light:text-[#57524D] mt-0.5">
                Toutes les exigences d'engagement civique sont remplies. Remplissez le formulaire ci-dessous.
              </p>
            </div>
          </div>
        </div>

        {/* INFO MODAL POPUP IF TOGGLED */}
        {showFormInfoModal && (
          <div className="p-4 rounded-2xl bg-[#141414] light:bg-[#FAF7F0] border border-[#D4AF37]/50 light:border-[#E5DFD5] space-y-3 shadow-xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5DFD5] pb-2">
              <span className="text-xs font-black text-[#D4AF37] light:text-[#8C7322] uppercase flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322]" />
                <span>À propos du Statut Sentinelle & du Formulaire</span>
              </span>
              <button
                type="button"
                onClick={() => setShowFormInfoModal(false)}
                className="text-gray-400 hover:text-white light:hover:text-black p-1 rounded-lg text-xs font-bold"
              >
                ✕ Fermer
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-gray-300 light:text-[#57524D] leading-relaxed">
              <p>
                <strong className="text-white light:text-[#171513]">1. Qu'est-ce que le statut Sentinelle ?</strong><br />
                Un citoyen de confiance certifié qui agit comme relais d'urgence local, valide la véracité des événements et contribue à la sécurité civique de sa commune.
              </p>
              <p>
                <strong className="text-white light:text-[#171513]">2. Informations demandées dans ce formulaire :</strong><br />
                Identité officielle, numéro de téléphone direct, justificatif d'identité recto/verso, adresse de résidence, zone d'action, langues parlées, contacts d'urgence et motivations.
              </p>
              <p>
                <strong className="text-white light:text-[#171513]">3. Délai de traitement :</strong><br />
                Toute candidature est examinée sous <strong className="text-[#D4AF37] light:text-[#8C7322]">12 à 48 heures</strong> après envoi par le Comité des Sentinelles et le Fondateur d'Afri SOS.
              </p>
            </div>
          </div>
        )}

        {/* ACTIVE FORM */}
        <div className="p-5 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-[#D4AF37]/40 light:border-[#E5DFD5] space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-gray-800/80 light:border-[#E5DFD5] pb-3">
            <div>
              <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#8C7322] uppercase tracking-wider block">
                ÉTAPE 2 / 4 — FORMULAIRE OFFICIEL
              </span>
              <h2 className="text-lg font-black font-serif text-[#171513] dark:text-white flex items-center gap-2">
                <span>DEVENIR SENTINELLE</span>
                <button
                  type="button"
                  onClick={() => setShowFormInfoModal(!showFormInfoModal)}
                  className="w-5 h-5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8C7322] hover:bg-[#D4AF37] hover:text-black flex items-center justify-center text-[10px] font-bold transition-all"
                  title="Cliquer pour afficher l'explication"
                >
                  ?
                </button>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowProgramInfoModal(true)}
              className="px-3 py-1.5 rounded-xl bg-gray-800 light:bg-[#FAF7F0] hover:bg-gray-700 light:hover:bg-[#EAE5D9] text-gray-200 light:text-[#171513] text-[10px] font-bold flex items-center gap-1.5 border border-gray-700 light:border-[#E5DFD5] shrink-0 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C7322]" />
              <span>En savoir plus</span>
            </button>
          </div>

          <form onSubmit={handleSubmitApplication} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Nom Complet *</label>
                <input
                  type="text"
                  required
                  value={appFullName}
                  onChange={(e) => setAppFullName(e.target.value)}
                  placeholder="Votre nom d'identité complet..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Téléphone de contact *</label>
                <input
                  type="tel"
                  required
                  value={appPhone}
                  onChange={(e) => setAppPhone(e.target.value)}
                  placeholder="Ex: +225 07 00 00 00 00..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Date de naissance *</label>
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Profession ou activité *</label>
                <input
                  type="text"
                  required
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="Ex: Enseignant, Commerçant, Ingénieur..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Adresse complète de résidence (Quartier, Ville) *</label>
              <input
                type="text"
                required
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                placeholder="Ex: Cocody Riviera 2, Abidjan"
                className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Zone d'action principale *</label>
                <input
                  type="text"
                  required
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Ex: Abidjan - Cocody, Plateau..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Langues parlées *</label>
                <input
                  type="text"
                  required
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="Ex: Français, Dioula, Anglais..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Contact d'urgence (Nom) *</label>
                <input
                  type="text"
                  required
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Nom d'un proche..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Contact d'urgence (Téléphone) *</label>
                <input
                  type="tel"
                  required
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="Tél du proche..."
                  className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Disponibilité hebdomadaire estimée *</label>
              <select
                value={weeklyAvailability}
                onChange={(e) => setWeeklyAvailability(e.target.value)}
                className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="2-5 heures / semaine">2-5 heures / semaine</option>
                <option value="5-10 heures / semaine">5-10 heures / semaine</option>
                <option value="10-20 heures / semaine">10-20 heures / semaine</option>
                <option value="Temps partiel (> 20h)">Temps partiel (&gt; 20h)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* ID Card Front */}
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Pièce d'identité (RECTO) *</label>
                <input
                  type="file"
                  id="id-card-front-upload"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      showToast('⏳ Téléversement sécurisé (RECTO) vers le stockage privé...');
                      const res = await MediaUploadService.uploadFile(file, 'identity/sentinel-applications');
                      if (res.success && res.objectKey) {
                        setIdCardFrontUrl(res.objectKey);
                        showToast('✓ Pièce d\'identité RECTO sécurisée.');
                      } else {
                        showToast(`❌ Erreur: ${res.error || 'Échec du téléversement'}`);
                      }
                    }
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="id-card-front-upload"
                  className="w-full p-3 rounded-xl border border-dashed border-gray-800 light:border-[#E5DFD5] bg-gray-900/60 light:bg-[#FAF7F0] flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-[#D4AF37] transition-all"
                >
                  {idCardFrontUrl ? (
                    <div className="text-center">
                      <span className="text-emerald-400 light:text-emerald-700 font-bold text-xs">✓ RECTO sécurisé</span>
                      <p className="text-[9px] text-gray-500 light:text-gray-600">Cliquer pour changer</p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <span className="text-gray-400 light:text-gray-600 text-xs">📷 Uploader Recto</span>
                    </div>
                  )}
                </label>
              </div>

              {/* ID Card Back */}
              <div>
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Pièce d'identité (VERSO) *</label>
                <input
                  type="file"
                  id="id-card-back-upload"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      showToast('⏳ Téléversement sécurisé (VERSO) vers le stockage privé...');
                      const res = await MediaUploadService.uploadFile(file, 'identity/sentinel-applications');
                      if (res.success && res.objectKey) {
                        setIdCardBackUrl(res.objectKey);
                        showToast('✓ Pièce d\'identité VERSO sécurisée.');
                      } else {
                        showToast(`❌ Erreur: ${res.error || 'Échec du téléversement'}`);
                      }
                    }
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="id-card-back-upload"
                  className="w-full p-3 rounded-xl border border-dashed border-gray-800 light:border-[#E5DFD5] bg-gray-900/60 light:bg-[#FAF7F0] flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-[#D4AF37] transition-all"
                >
                  {idCardBackUrl ? (
                    <div className="text-center">
                      <span className="text-emerald-400 light:text-emerald-700 font-bold text-xs">✓ VERSO sécurisé</span>
                      <p className="text-[9px] text-gray-500 light:text-gray-600">Cliquer pour changer</p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <span className="text-gray-400 light:text-gray-600 text-xs">📷 Uploader Verso</span>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase block mb-1">Expériences & Motivations *</label>
              <textarea
                required
                rows={2}
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="Expliquez pourquoi vous souhaitez devenir une Sentinelle officielle dans votre quartier..."
                className="w-full p-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-start gap-2.5 pt-1">
              <input
                type="checkbox"
                id="consent-checkbox"
                required
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 w-4 h-4 rounded bg-gray-900 border-gray-800 text-[#D4AF37] focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
              <label htmlFor="consent-checkbox" className="text-[10px] text-gray-400 light:text-[#4A453E] leading-relaxed cursor-pointer select-none">
                Je certifie que les informations fournies sont exactes et j'accepte que mon identité soit vérifiable en cas de signalement frauduleux avéré. *
              </label>
            </div>

            <button
              type="submit"
              disabled={!idCardFrontUrl || !idCardBackUrl || !birthDate || !residentialAddress || !profession || !emergencyContactName || !emergencyContactPhone}
              className={`w-full py-3.5 rounded-2xl font-extrabold text-xs shadow-lg transition-all ${
                idCardFrontUrl && idCardBackUrl && birthDate && residentialAddress && profession && emergencyContactName && emergencyContactPhone
                  ? 'bg-[#D4AF37] hover:bg-[#F5D061] text-black active:scale-98'
                  : 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
              }`}
            >
              {!idCardFrontUrl || !idCardBackUrl
                ? "⚠️ VEUILLEZ UPLOADER RECTO ET VERSO DE VOTRE PIÈCE D'IDENTITÉ"
                : (!birthDate || !residentialAddress || !profession || !emergencyContactName || !emergencyContactPhone)
                  ? "⚠️ VEUILLEZ REMPLIR TOUS LES CHAMPS OBLIGATOIRES"
                  : "POSTULER COMME SENTINELLE"}
            </button>
          </form>

          {isTestMode && (
            <div className="pt-2 border-t border-gray-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  if (founderCitizenTestMode) {
                    setFounderCitizenTestModeFormSent(true);
                  } else {
                    setFounderSimulatedFormSent(true);
                  }
                  showToast('⚡ [MODE TEST] Candidature envoyée ! Passage à l\'État 3 (En attente).');
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-black font-extrabold text-xs shadow-lg flex items-center justify-center gap-2 transition-all active:scale-98"
              >
                <Zap className="w-4 h-4 fill-current animate-bounce" />
                <span>⚡ Simuler l'envoi de la candidature (Passer à l'État 3)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // --------------------------------------------------------------------------
  // ÉTAT 3 : Formulaire envoyé, en attente de validation manuelle (PENDING)
  // --------------------------------------------------------------------------
  const renderState3PendingScreen = () => {
    const isFounder = isFounderUser || FounderSandboxService.isFounder(user, firebaseUser);
    const submissionTimestamp = myApplication?.createdAt || new Date().toISOString();
    
    const formattedDate = new Date(submissionTimestamp).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    return (
      <div className="w-full max-w-2xl mx-auto pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-4 text-gray-950 dark:text-white animate-in fade-in duration-200">
        {actionSuccessToast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#D4AF37] text-black font-extrabold text-xs px-4 py-2.5 rounded-2xl shadow-2xl border border-black flex items-center gap-2 animate-bounce">
            <Zap className="w-4 h-4 fill-current" />
            <span>{actionSuccessToast}</span>
          </div>
        )}

        {isTestMode && (
          founderCitizenTestMode ? (
            <div className="p-3.5 rounded-2xl bg-amber-500 text-black font-extrabold text-xs flex items-center justify-between gap-3 shadow-lg">
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-800 block shrink-0 animate-ping" />
                🧪 ÉTAT 3/4 (MODE TEST CITOYEN) : Candidature envoyée — En cours d'examen
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleStartOrRestartCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-900 text-amber-100 hover:bg-amber-950 text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                  title="Réinitialiser et repartir de l'État 1"
                >
                  🔄 Resimuler
                </button>
                <button
                  type="button"
                  onClick={handleResetAndExitCitizenTestMode}
                  className="px-2.5 py-1.5 rounded-xl bg-black light:bg-[#FAF7F0] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] hover:bg-neutral-800 light:hover:bg-[#EAE5D9] text-[11px] font-black transition-all cursor-pointer"
                >
                  Quitter le mode test
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-[#D4AF37]/40 light:border-[#E5DFD5] text-xs flex items-center justify-between gap-3">
              <span className="text-gray-300 light:text-[#57524D] font-medium text-[11px] flex items-center gap-1.5">
                👑 <strong className="text-[#D4AF37] light:text-[#8C7322]">Espace Fondateur</strong> — Mode Test Citoyen inactif
              </span>
              <button
                type="button"
                onClick={handleStartOrRestartCitizenTestMode}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[11px] shadow transition-all shrink-0 cursor-pointer"
              >
                🧪 Resimuler le parcours Citoyen (État 1)
              </button>
            </div>
          )
        )}

        <div className="flex items-center gap-3 p-1">
          <div className="relative inline-block pr-12 max-w-full">
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase tracking-wider block">
              PROGRAMME CIVIQUE AFRISOS
            </span>
            <h1 className="text-xl font-black font-serif text-[#171513] dark:text-white">
              Candidature Sentinelle
            </h1>
            <FounderTestSwitch
              page="sentinel"
              isActive={founderTestModeEnabled}
              onToggle={handleToggleFounderTestMode}
              className="absolute right-0 bottom-0 z-20"
            />
          </div>
        </div>

        {/* SINGLE PENDING SCREEN */}
        <div className="p-6 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 space-y-5 shadow-xl text-center relative overflow-hidden">
          <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto text-amber-400 shadow-inner">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest block">
              ÉTAPE 3 / 4 — VALIDATION MANUELLE EN COURS
            </span>
            <h2 className="text-xl font-black font-serif text-white">
              ⏳ Candidature envoyée — En cours d'examen
            </h2>
            <p className="text-xs text-gray-300 max-w-md mx-auto leading-relaxed mt-2">
              Votre dossier a été transmis avec succès au Comité des Sentinelles et au Fondateur d'Afri SOS. Il est actuellement en cours d'analyse individuelle.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-left">
            <div className="p-3.5 rounded-2xl bg-black/60 border border-gray-800 space-y-1">
              <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661] uppercase block">Délai indicatif de traitement</span>
              <span className="text-xs font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>12 à 48 heures d'attente</span>
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 border border-gray-800 space-y-1">
              <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661] uppercase block">Horodatage d'envoi</span>
              <span className="text-xs font-extrabold text-white light:text-[#171513] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>Envoyée le {formattedDate}</span>
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black/40 border border-gray-800 text-left space-y-2 text-xs">
            <h4 className="font-extrabold text-[#D4AF37] text-[11px] uppercase tracking-wider">
              Récapitulatif du dossier transmis :
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-gray-300">
              <div>• Nom : <strong className="text-white">{myApplication?.fullName || appFullName || user.name}</strong></div>
              <div>• Téléphone : <strong className="text-white">{myApplication?.phone || appPhone || 'Non renseigné'}</strong></div>
              <div>• Zone demandée : <strong className="text-white">{myApplication?.zone || zone}</strong></div>
              <div>• Pièces jointes : <strong className="text-emerald-400">Recto & Verso transmis ✓</strong></div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 text-center font-medium">
            ℹ️ Aucune action supplémentaire requise de votre part. Votre statut sera automatiquement mis à jour sur cet écran dès décision.
          </div>

          {isTestMode && (
            <div className="pt-2 border-t border-gray-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  if (founderCitizenTestMode) {
                    setFounderCitizenTestModeApproved(true);
                  } else {
                    setFounderSimulatedFormSent(true);
                    if (myApplication) {
                      setMyApplication({ ...myApplication, status: 'APPROVED' });
                    }
                  }
                  showToast('⚡ [MODE TEST] Candidature approuvée par le Fondateur ! Passage à l\'État 4 (Tableau de bord).');
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-black font-extrabold text-xs shadow-lg flex items-center justify-center gap-2 transition-all active:scale-98"
              >
                <Zap className="w-4 h-4 fill-current animate-bounce" />
                <span>⚡ Simuler l'approbation du Fondateur (Passer à l'État 4)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // --------------------------------------------------------------------------
  // MODAL PROGRAMME SENTINELLE (EN SAVOIR PLUS) - ACCESSIBLE DANS TOUS LES ÉTATS
  // --------------------------------------------------------------------------
  const renderProgramInfoModal = () => {
    if (!showProgramInfoModal) return null;

    return createPortal(
      <div 
        className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 light:bg-black/50 backdrop-blur-lg p-4 animate-in fade-in"
        onClick={() => setShowProgramInfoModal(false)}
      >
        <div 
          className="w-full max-w-lg bg-[#0F0F12] light:bg-[#FFFDF8] text-white light:text-[#171513] border border-[#D4AF37]/60 light:border-[#E5DFD5] rounded-3xl p-6 space-y-4 shadow-2xl relative overflow-hidden max-h-[88vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37]" />

          <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5DFD5] pb-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#D4AF37] light:text-[#8C7322]" />
              <div>
                <h3 className="font-extrabold text-sm uppercase tracking-wider text-[#D4AF37] light:text-[#8C7322]">
                  Programme Sentinelle de Quartier
                </h3>
                <span className="text-[10px] text-gray-400 light:text-[#6B6661] block font-mono">Réseau d'Élite Civique AfriSOS</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowProgramInfoModal(false)}
              className="p-1.5 px-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] hover:bg-gray-700 light:hover:bg-[#EAE5D9] text-gray-300 light:text-[#171513] border border-transparent light:border-[#E5DFD5] font-extrabold text-xs cursor-pointer active:scale-95 transition-all"
            >
              ✕ Fermer
            </button>
          </div>

          <div className="space-y-3.5 text-xs text-gray-300 light:text-[#57524D] leading-relaxed">
            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5">
              <h4 className="font-extrabold text-[#D4AF37] light:text-[#8C7322] text-xs flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322]" /> 1. Qu'est-ce qu'une Sentinelle de Quartier ?
              </h4>
              <p>
                Une Sentinelle est un citoyen d'élite, reconnu par la communauté AfriSOS pour son comportement civique exemplaire. Elle intervient comme référent local de sécurité pour confirmer la véracité des incidents, mener des vérifications de terrain et guider les secours d'urgence.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5">
              <h4 className="font-extrabold text-amber-300 light:text-[#8C7322] text-xs flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-300 light:text-[#8C7322]" /> 2. Avantages & Privilèges du Statut
              </h4>
              <ul className="space-y-1 list-disc list-inside text-gray-300 light:text-[#57524D] text-[11px]">
                <li><strong className="text-white light:text-[#171513]">Badge Officiel Doré "Sentinelle" :</strong> Distinction visible sur l'ensemble de vos contributions et alertes.</li>
                <li><strong className="text-white light:text-[#171513]">Missions de Terrain & XP :</strong> Participez aux levées de doute et gagnez +25 XP par mission accomplie.</li>
                <li><strong className="text-white light:text-[#171513]">Score de Confiance Prioritaire :</strong> Vos signalements sont examinés en priorité absolue par le Fondateur et les secours.</li>
                <li><strong className="text-white light:text-[#171513]">Alertes en Direct :</strong> Notifications instantanées de tout événement critique sur votre secteur.</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5">
              <h4 className="font-extrabold text-emerald-400 light:text-emerald-700 text-xs flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 light:text-emerald-700" /> 3. Récapitulatif des 4 Conditions d'accès
              </h4>
              <ol className="space-y-1 list-decimal list-inside text-gray-300 light:text-[#57524D] text-[11px]">
                <li>Publier au moins <strong className="text-white light:text-[#171513]">{SENTINEL_ELIGIBILITY_THRESHOLDS.minReports} signalements citoyens</strong> d'incidents.</li>
                <li>Obtenir au moins <strong className="text-white light:text-[#171513]">{SENTINEL_ELIGIBILITY_THRESHOLDS.minConfirmed} confirmations</strong> d'autres membres.</li>
                <li>Maintenir un <strong className="text-white light:text-[#171513]">Score de Confiance d'au moins {SENTINEL_ELIGIBILITY_THRESHOLDS.minTrustScore}%</strong>.</li>
                <li>Ancienneté du compte depuis au moins <strong className="text-white light:text-[#171513]">{SENTINEL_ELIGIBILITY_THRESHOLDS.minAccountAgeDays} jours</strong>.</li>
              </ol>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5">
              <h4 className="font-extrabold text-blue-400 light:text-blue-700 text-xs flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-400 light:text-blue-700" /> 4. Dépôt de Candidature & Délais
              </h4>
              <p className="text-[11px]">
                Dès que vos 4 conditions sont validées, le formulaire officiel se débloque. Chaque dossier est instruit sous <strong className="text-white light:text-[#171513]">12 à 48 heures</strong> par le Comité des Sentinelles et le Fondateur.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowProgramInfoModal(false)}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs shadow-lg transition-all cursor-pointer active:scale-95"
          >
            J'ai compris — Poursuivre
          </button>
        </div>
      </div>,
      document.body
    );
  };

  // --------------------------------------------------------------------------
  // PARCOURS RÉSERVÉ AUX CITOYENS (ÉTATS 1, 2, ET 3 S'EXCLUENT MUTUELLEMENT)
  // --------------------------------------------------------------------------
  if (!isSentinel) {
    let screenContent: React.ReactNode = null;
    if (isPendingApplication) {
      screenContent = renderState3PendingScreen();
    } else {
      const eligibility = checkSentinelEligibility(user);
      const simulatedEligibility = isTestMode
        ? (founderCitizenTestMode 
            ? founderCitizenTestModeEligibilitySimulated 
            : founderSimulatedEligibility)
        : false;
      const isEligible = eligibility.isEligible || simulatedEligibility;

      if (isEligible) {
        screenContent = renderState2ConditionsMetScreen();
      } else {
        screenContent = renderState1ConditionsNotMetScreen();
      }
    }

    return (
      <>
        {screenContent}
        {renderProgramInfoModal()}
      </>
    );
  }

  // --------------------------------------------------------------------------
  // ÉTAT 4 : Candidature validée — Tableau de bord Sentinelle actif
  // --------------------------------------------------------------------------

  return (
    <div className="w-full max-w-2xl mx-auto pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-4 text-gray-950 dark:text-white animate-in fade-in duration-200">
      
      {/* Toast Notification */}
      {actionSuccessToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#D4AF37] text-black font-extrabold text-xs px-4 py-2.5 rounded-2xl shadow-2xl border border-black flex items-center gap-2 animate-bounce">
          <Zap className="w-4 h-4 fill-current" />
          <span>{actionSuccessToast}</span>
        </div>
      )}

      {isTestMode && (
        founderCitizenTestMode ? (
          <div className="p-3.5 rounded-2xl bg-emerald-500 text-black font-extrabold text-xs flex items-center justify-between gap-3 shadow-lg">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="w-2.5 h-2.5 rounded-full bg-black block shrink-0" />
              🧪 PARCOURS TEST COMPLÉTÉ : Vous visualisez le tableau de bord Sentinelle simulé
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStartOrRestartCitizenTestMode}
                className="px-2.5 py-1.5 rounded-xl bg-black/20 text-black hover:bg-black/30 text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                title="Réinitialiser et repartir de l'État 1"
              >
                🔄 Resimuler
              </button>
              <button
                type="button"
                onClick={handleResetAndExitCitizenTestMode}
                className="px-2.5 py-1.5 rounded-xl bg-black light:bg-[#FAF7F0] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] hover:bg-neutral-800 light:hover:bg-[#EAE5D9] text-[11px] font-black transition-all cursor-pointer"
              >
                Quitter le mode test
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-[#D4AF37]/40 light:border-[#E5DFD5] text-xs flex items-center justify-between gap-3">
            <span className="text-gray-300 light:text-[#57524D] font-medium text-[11px] flex items-center gap-1.5">
              👑 <strong className="text-[#D4AF37] light:text-[#8C7322]">Espace Fondateur</strong> — Mode Test Citoyen inactif
            </span>
            <button
              type="button"
              onClick={handleStartOrRestartCitizenTestMode}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[11px] shadow transition-all shrink-0 cursor-pointer"
            >
              🧪 Resimuler le parcours Citoyen (État 1)
            </button>
          </div>
        )
      )}

      {/* 1. Header Banner Card — Android First */}
      <div className="p-4.5 rounded-3xl bg-white dark:bg-[#0E0E0E] border border-gray-200 dark:border-[#D4AF37]/50 shadow-xl space-y-3 relative overflow-hidden">
        
        {/* Background Shield Accent */}
        <ShieldCheck className="absolute -right-6 -bottom-6 w-36 h-36 text-[#D4AF37]/10 dark:text-[#D4AF37]/5 pointer-events-none" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0 relative pr-12">
              <span className="text-[10px] font-mono font-bold text-[#A98720] dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>SÉCURITÉ D'ÉLITE AFRISOS</span>
              </span>
              <h1 className="text-xl font-black font-serif text-gray-950 dark:text-white mt-0.5 truncate">
                Espace Sentinelle
              </h1>
              <FounderTestSwitch
                page="sentinel"
                isActive={founderTestModeEnabled}
                onToggle={handleToggleFounderTestMode}
                className="absolute right-0 bottom-0 z-20"
              />
            </div>
          </div>

          {/* Toggle Pause / Active Button if Sentinel */}
          {profile && !isSuspended && (
            <button
              onClick={handleTogglePause}
              className={`px-3 py-1.5 rounded-2xl text-[11px] font-mono font-extrabold flex items-center gap-1.5 transition-all border shrink-0 ${
                isPaused 
                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/40' 
                  : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
              }`}
            >
              {isPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
              <span>{isPaused ? 'EN PAUSE' : '🟢 ACTIVE'}</span>
            </button>
          )}
        </div>

        {/* Suspended Alert Banner */}
        {isSuspended && (
          <div className="p-3 rounded-2xl bg-red-950/60 light:bg-red-50 border border-red-500/50 light:border-red-300 space-y-2">
            <div className="flex items-center gap-2 text-red-400 light:text-red-700 font-extrabold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>COMPTE SENTINELLE SUSPENDU</span>
            </div>
            <p className="text-[11px] text-gray-300 light:text-red-950 leading-relaxed">
              Votre accès aux fonctions de Sentinelle est temporairement restreint suite à un réexamen de fiabilité.
            </p>
            <button
              onClick={() => setShowAppealModal(true)}
              className="py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Déposer un Réexamen (Appel)</span>
            </button>
          </div>
        )}

        {/* Rank & XP Widget */}
        <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>{currentRankInfo.rank}</span>
            </span>
            <span className="font-mono font-black text-[#171513] dark:text-white text-xs">
              {currentXp} XP
            </span>
          </div>

          {/* XP Progress Bar */}
          <div className="w-full h-2 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden p-0.5">
            <div 
              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] transition-all duration-500"
              style={{ 
                width: `${Math.min(100, Math.max(10, (currentXp / (nextRankInfo.nextRank ? currentXp + nextRankInfo.xpNeeded : 7000)) * 100))}%` 
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-gray-400 light:text-[#6B6661] flex-wrap gap-1">
            <span>Zone : <strong className="text-gray-200 light:text-[#171513] font-bold">📍 {profile?.primaryZone || zone || 'Abidjan - Cocody'}</strong></span>
            {nextRankInfo.nextRank ? (
              <span className="text-[#D4AF37] light:text-[#A98720] font-bold">Encore <strong>{nextRankInfo.xpNeeded} XP</strong> avant {nextRankInfo.nextRank.replace(/^[🌱🛡⭐🏅👑]\s*/, '')}</span>
            ) : (
              <span className="text-amber-300 light:text-amber-700 font-bold">RANG MAXIMUM ATTEINT 👑</span>
            )}
          </div>

          <div className="flex items-center justify-between text-[10px] text-gray-400 light:text-[#6B6661] pt-1 border-t border-gray-800/40 light:border-[#E5E0D5]">
            <span>Ancienneté active : <strong className="text-[#D4AF37] light:text-[#A98720] font-bold">{seniorityText}</strong> (depuis validation)</span>
          </div>
        </div>

      </div>

      {/* 2. Navigation Tabs — Android First Horizontal Slider */}
      <div className="flex p-1 rounded-2xl bg-white dark:bg-[#0D0D0D] border border-gray-200 dark:border-gray-800 text-xs overflow-x-auto no-scrollbar gap-1 shadow-xs">
        {!isSentinel && applicationSub.visible && (
          <button
            onClick={() => setActiveTab('apply')}
            className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
              activeTab === 'apply'
                ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
                : 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-black'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Candidature & Éligibilité</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
            activeTab === 'overview'
              ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
              : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Tableau de bord</span>
        </button>

        {verificationSub.visible && (
          <button
            onClick={() => setActiveTab('incidents')}
            className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
              activeTab === 'incidents'
                ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
                : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Incidents Proches</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('missions')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
            activeTab === 'missions'
              ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
              : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Missions ({missions.filter(m => m.status === 'AVAILABLE').length})</span>
        </button>

        <button
          onClick={() => setActiveTab('badges')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
            activeTab === 'badges'
              ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
              : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Récompenses</span>
        </button>

        <button
          onClick={() => setActiveTab('charter')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[44px] ${
            activeTab === 'charter'
              ? 'bg-[#D4AF37] text-black shadow-md font-extrabold'
              : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Charte</span>
        </button>
      </div>

      {/* 3. TAB CONTENT */}

      {/* TAB A: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          
          {/* SENTINEL PASS PRIVILEGES - ONLY IF ACTIVE */}
          {sentinelPass.active && (
            <div className="p-5 rounded-3xl bg-gradient-to-br from-[#1E1807] via-[#0B0B0C] to-[#120F05] border border-[#D4AF37] shadow-2xl space-y-4 relative overflow-hidden">
               <div className="absolute top-0 right-0 p-4 opacity-10">
                 <ShieldCheck className="w-20 h-20 text-[#D4AF37]" />
               </div>

               <div className="flex items-center justify-between">
                 <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black font-serif text-white uppercase tracking-tight">Privilèges Sentinelle Pass</h3>
                      <p className="text-[10px] text-amber-500/80 font-mono font-bold uppercase tracking-widest">Actif jusqu'au {new Date(sentinelPass.expiresAt!).toLocaleDateString('fr-FR')}</p>
                    </div>
                 </div>
               </div>

               <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button 
                    onClick={handleOpenDigitalCard}
                    className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3 hover:bg-white/10 transition-all text-left"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                       <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-white block">Carte Numérique</span>
                      <span className="text-[10px] text-gray-400 block">QR Code de vérification publique</span>
                    </div>
                  </button>

                  <button 
                    onClick={() => setIsAlertingQuartier(true)}
                    className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3 hover:bg-white/10 transition-all text-left"
                  >
                    <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
                       <Send className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-white block">Alerter mon quartier</span>
                      <span className="text-[10px] text-gray-400 block">SMS Prioritaires inclus (1/jour)</span>
                    </div>
                  </button>
               </div>

               {/* Weekly Zone Report */}
               <div className="p-4 rounded-2xl bg-black/40 border border-white/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#D4AF37]" />
                      Rapport Hebdomadaire de Zone
                    </span>
                    <span className="text-[9px] font-mono bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30">Nouveau</span>
                  </div>
                  <div className="space-y-2 text-[11px]">
                     <p className="text-gray-400 leading-relaxed">
                       Cette semaine à <span className="text-white font-bold">{profile?.primaryZone || zone}</span> : 
                       <span className="text-[#D4AF37] font-bold"> {activeIncidents.length} incidents</span> signalés, 
                       dont <span className="text-red-400 font-bold">{activeIncidents.filter(i => i.severity === 'critique').length} critiques</span>.
                     </p>
                     <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 w-[70%]" />
                     </div>
                     <p className="text-[10px] text-gray-500 italic">Vigilance recommandée sur les axes routiers principaux.</p>
                  </div>
               </div>

               {/* SMS Status */}
               <div className="flex items-center gap-2 px-1">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Alertes SMS Prioritaires Activées</span>
               </div>
            </div>
          )}

          {isAlertingQuartier && (
            <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
               <form onSubmit={handleSendQuartierAlert} className="w-full max-w-md bg-[#121212] border border-[#D4AF37]/50 rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95">
                  <div className="p-6 space-y-4">
                    <div className="flex items-center justify-between">
                       <h3 className="text-base font-black font-serif text-white">Alerte de Quartier Souveraine</h3>
                       <button type="button" onClick={() => setIsAlertingQuartier(false)} className="text-gray-400">✕</button>
                    </div>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      En tant que détenteur du <span className="text-[#D4AF37] font-bold">Pass Sentinelle</span>, vous pouvez envoyer une alerte immédiate (SMS + Push) aux citoyens d'AfriSOS résidant dans votre quartier.
                    </p>
                    <textarea 
                      required
                      value={quartierAlertMsg}
                      onChange={(e) => setQuartierAlertMsg(e.target.value)}
                      placeholder="Décrivez l'urgence (ex: Incendie majeur en cours Riviera 3...)"
                      className="w-full p-4 rounded-2xl bg-black border border-white/10 text-white text-sm outline-none focus:border-[#D4AF37] h-32 resize-none"
                    />
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                       <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                       <p className="text-[10px] text-amber-200">Utilisation abusive sanctionnée par la révocation définitive du statut Sentinelle.</p>
                    </div>
                  </div>
                  <div className="p-6 bg-white/5 border-t border-white/10 flex gap-3">
                    <button type="button" onClick={() => setIsAlertingQuartier(false)} className="flex-1 py-3 rounded-xl bg-gray-800 text-white font-bold text-xs">Annuler</button>
                    <button 
                      type="submit" 
                      disabled={isSendingQuartierAlert}
                      className="flex-1 py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs flex items-center justify-center gap-2"
                    >
                      {isSendingQuartierAlert ? <Clock className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>{isSendingQuartierAlert ? 'Envoi...' : 'Diffuser l\'Alerte'}</span>
                    </button>
                  </div>
               </form>
            </div>
          )}

          {/* 6 Statistiques réelles et indicateurs de contribution */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Publiés</span>
              <span className="text-base font-black text-[#171513] dark:text-white font-mono block">{publishedReportsCount}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Confirmés</span>
              <span className="text-base font-black text-[#D4AF37] light:text-[#A98720] font-mono block">{confirmedReportsCount}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Taux Fiabilité</span>
              <span className="text-base font-black text-emerald-400 light:text-emerald-700 font-mono block">{trustScore}%</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Missions Réussies</span>
              <span className="text-base font-black text-purple-400 light:text-purple-700 font-mono block">{completedMissionsCount}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Conf. Données</span>
              <span className="text-base font-black text-blue-400 light:text-blue-700 font-mono block">{confirmationsGivenCount}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] uppercase font-mono block">Règle 50% (Mois)</span>
              <span className="text-base font-black text-amber-400 light:text-amber-800 font-mono block">{sentinelVotesCountThisMonth}</span>
            </div>
          </div>

          {/* Founder Access Button if user is Founder and Test Mode is ON */}
          {isTestMode && onOpenFounderDashboard && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-[#2A200A] via-[#1A1A1A] to-[#0D0D0D] light:from-[#FFFDF7] light:via-[#FAF7F0] light:to-[#F5F2EB] border border-[#D4AF37] light:border-[#D4AF37]/50 shadow-xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
                  <span className="text-xs font-black text-[#D4AF37] light:text-[#A98720] font-serif uppercase tracking-wider">
                    👑 THE THRONE — FOUNDER COMMAND
                  </span>
                </div>
                <span className="text-[10px] bg-[#D4AF37] text-black font-extrabold px-2 py-0.5 rounded-full">
                  Accès Réservé
                </span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#57524D]">
                Vous êtes connecté avec le compte Fondateur officiel. Mode bac à sable disponible pour simuler et valider toute étape sans impacter les données réelles.
              </p>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={onOpenFounderDashboard}
                  className="flex-1 py-2.5 rounded-2xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all active:scale-98"
                >
                  <Crown className="w-4 h-4" />
                  <span>The Throne</span>
                </button>

                <button
                  onClick={() => {
                    const testPayload = FounderSandboxService.markPayloadAsSimulation({
                      action: 'SIMULATE_CANDIDATURE_APPROVED',
                      userId: user.id,
                      timestamp: new Date().toISOString()
                    });
                    showToast('⚡ [BAC À SABLE] Étape simulée avec succès (données isolées !)');
                  }}
                  className="py-2.5 px-3 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 text-xs font-bold flex items-center justify-center gap-1 transition-all"
                  title="Simuler la validation d'une étape sans altérer les candidatures réelles"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>⚡ Simuler Étape</span>
                </button>
              </div>

              <div className="pt-1.5 border-t border-white/10 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => {
                    const newMode = !founderCitizenTestMode;
                    setFounderCitizenTestMode(newMode);
                    setFounderCitizenTestModeEligibilitySimulated(false);
                    setFounderCitizenTestModeFormSent(false);
                    if (newMode) {
                      setActiveTab('apply');
                      showToast('🧪 Mode Test Citoyen ACTIF. Redirection vers l\'écran d\'éligibilité...');
                    } else {
                      showToast('🧪 Mode Test Citoyen désactivé. Retour au tableau de bord réel.');
                    }
                  }}
                  className={`w-full py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                    founderCitizenTestMode
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : 'bg-[#5c54db] hover:bg-[#483fd3] text-white shadow-md'
                  }`}
                >
                  <span>🧪 {founderCitizenTestMode ? 'Désactiver le Mode Test Citoyen' : 'Activer le Mode Test Citoyen'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Application Status Card if Pending */}
          {myApplication && myApplication.status === 'PENDING' && (
            <div className="p-4 rounded-2xl bg-amber-950/40 light:bg-amber-50 border border-amber-500/40 light:border-amber-300 space-y-2">
              <div className="flex items-center gap-2 text-amber-400 light:text-amber-800 font-extrabold text-xs">
                <Clock className="w-4 h-4" />
                <span>CANDIDATURE EN REVUE PAR LE COMITÉ</span>
              </div>
              <p className="text-xs text-gray-300 light:text-amber-950">
                Votre dossier pour la zone <strong className="text-white light:text-black">{myApplication.zone}</strong> est en cours d'examen par le commandement central.
              </p>
            </div>
          )}

          {/* Action Log / Recent Contributions (10 dernières actions réelles) */}
          <div className="p-4 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-xs">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Activity className="w-4 h-4" />
                <span>Historique Récent de Contribution</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-gray-500 light:text-[#7A746E]">
                {actions.length} action{actions.length > 1 ? 's' : ''}
              </span>
            </h3>

            {actions.length === 0 ? (
              <p className="text-xs text-gray-500 light:text-[#7A746E] italic py-2">
                Aucune action enregistrée pour le moment. Confirmez un incident pour gagner vos premiers points XP.
              </p>
            ) : (
              <div className="space-y-2">
                {actions.slice(0, 10).map((act) => (
                  <div key={act.id} className="p-2.5 rounded-xl bg-gray-900/80 light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-gray-200 light:text-[#171513] block truncate">{act.details || act.type}</span>
                      <span className="text-[10px] text-gray-500 light:text-[#7A746E] font-mono">
                        {new Date(act.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold font-mono text-[#D4AF37] light:text-[#A98720] shrink-0">
                      +{act.xpAwarded} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Mini-Classement des 5 Meilleures Sentinelles de la Zone */}
          {leaderboardSub.visible && (
            <div className={`p-4 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-xs ${!leaderboardSub.active ? 'opacity-50 pointer-events-none' : ''}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  <span>Top 5 Sentinelles du Secteur</span>
                </h3>
                <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661]">
                  📍 {profile?.primaryZone || zone || 'Abidjan - Cocody'}
                </span>
              </div>

              {!leaderboardSub.active ? (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs text-center font-bold">
                  ⚠️ Classement des Sentinelles temporairement suspendu par la municipalité.
                </div>
              ) : (
                <div className="space-y-2">
                  {topSentinels.map((sentinel, idx) => {
                    const isMe = sentinel.userId === user.id;
                    const medals = ['🥇', '🥈', '🥉', '#4', '#5'];
                    return (
                      <div
                        key={sentinel.userId || idx}
                        className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs transition-all ${
                          isMe 
                            ? 'bg-[#D4AF37]/15 light:bg-[#F3E6BA] border-[#D4AF37] ring-1 ring-[#D4AF37]/30'
                            : 'bg-gray-900/60 light:bg-[#F7F4EC] border-gray-800/80 light:border-[#E5E0D5]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-extrabold text-sm w-5 text-center shrink-0">
                            {medals[idx] || `#${idx + 1}`}
                          </span>

                          <UserAvatar 
                            src={getSafePublicAvatar(isMe ? user : (sentinel as any), sentinel.avatar)}
                            frameId={sentinel.avatarFrameId}
                            auraId={sentinel.avatarAuraId}
                            accessoryId={sentinel.avatarAccessoryId}
                            size={32}
                            className="shrink-0"
                          />

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-gray-200 light:text-[#171513] truncate">
                                {getPublicAuthorName(isMe ? user : sentinel)} {isMe && <span className="text-[10px] text-[#D4AF37] font-black">(Vous)</span>}
                              </span>
                            </div>
                            <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                              {sentinel.rankTitle || 'Sentinelle Officielle'}
                            </span>
                          </div>
                        </div>

                        <span className="font-mono font-black text-[#D4AF37] light:text-[#A98720] text-xs shrink-0 pl-2">
                          {sentinel.xp || 0} XP
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Niveaux de Sentinelle (Transféré depuis le Profil Citoyen) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
                  Niveaux de Sentinelle
                </h3>
              </div>
              <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661]">
                Rang : {currentRankInfo.rank}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { name: 'Nouveau', desc: '0 XP - Première ouverture' },
                { name: 'Observateur', desc: '100 XP - Vigilance active' },
                { name: 'Éclaireur', desc: '300 XP - Confirmateur régulier' },
                { name: 'Sentinelle', desc: '700 XP - Protecteur de quartier' },
                { name: 'Protecteur', desc: '1500 XP - Leader d\'alerte' },
                { name: 'Ambassadeur', desc: '3000 XP - Coordination régionale' },
                { name: 'Héros AfriSOS', desc: '5000 XP - Distinction républicaine' }
              ].map((lvl, idx) => {
                const isCurrent = user?.level === lvl.name || currentRankInfo.rank.toLowerCase().includes(lvl.name.toLowerCase());
                return (
                  <div 
                    key={idx}
                    className={`p-2.5 rounded-2xl flex items-center justify-between border transition-all ${
                      isCurrent 
                        ? 'bg-[#D4AF37]/15 light:bg-[#F3E6BA] border-[#D4AF37] text-gray-900 dark:text-[#D4AF37] font-black ring-1 ring-[#D4AF37]/30'
                        : 'bg-gray-900/60 light:bg-[#F7F4EC] border-gray-800/80 light:border-[#E5E0D5] text-gray-400 light:text-[#7A746E]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm">{isCurrent ? '⭐' : '🔒'}</span>
                      <div>
                        <span className="block text-xs font-black text-gray-200 light:text-[#171513]">{lvl.name}</span>
                        <span className="text-[10px] opacity-80 leading-tight block mt-0.5">{lvl.desc}</span>
                      </div>
                    </div>
                    {isCurrent && <span className="text-[8px] bg-[#D4AF37] text-black font-black px-2 py-0.5 rounded shadow">ACTUEL</span>}
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* TAB B: INCIDENTS PROCHES */}
      {activeTab === 'incidents' && (
        <div className="space-y-3">
          {!verificationSub.active && (
            <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Les validations et signalements de terrain sont temporairement suspendus par la municipalité.</span>
            </div>
          )}
          <div className={`p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs ${!verificationSub.active ? 'opacity-50 pointer-events-none' : ''}`}>
            <h3 className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Incidents de Terrain Actifs & Non Expirés</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Signalements réels du secteur classés par urgence. Les Sentinelles évaluent les alertes et confirment le niveau de risque.
            </p>
          </div>

          {activeIncidents.length === 0 ? (
            <div className="p-8 text-center bg-[#0D0D0D] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] shadow-xs space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
              <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Aucun incident actif à valider dans votre zone.</p>
              <p className="text-[11px] text-gray-400 light:text-[#7A746E]">Toutes les alertes récentes ont été traitées ou sont arrivées à expiration.</p>
            </div>
          ) : (
            activeIncidents.map((inc) => {
              const expDate = getIncidentExpirationDate(inc);
              const timeRemainingText = formatTimeRemaining(expDate);
              const isMyIncident = (inc.authorId && (inc.authorId === user.id || (firebaseUser?.uid && inc.authorId === firebaseUser.uid))) || (inc.authorName && user.name && inc.authorName === user.name);

              return (
                <div 
                  key={inc.id}
                  className={`p-4 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 transition-all space-y-3 shadow-xs ${!verificationSub.active ? 'opacity-50 pointer-events-none' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-extrabold font-mono uppercase px-2 py-0.5 rounded-full border ${
                          inc.severity === 'critique' ? 'bg-red-950/80 light:bg-red-50 text-red-400 light:text-red-700 border-red-800 light:border-red-300' :
                          inc.severity === 'eleve' ? 'bg-orange-950/80 light:bg-orange-50 text-orange-400 light:text-orange-700 border-orange-800 light:border-orange-300' :
                          'bg-amber-950/80 light:bg-amber-50 text-amber-400 light:text-amber-800 border-amber-800 light:border-amber-300'
                        }`}>
                          {inc.severity}
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#7A746E] font-mono">📍 {inc.location.district || inc.location.city}</span>
                        <span className="text-[10px] text-amber-400 light:text-amber-800 font-mono font-bold flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                          <Clock className="w-3 h-3 shrink-0" /> Expire dans {timeRemainingText}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#171513] dark:text-white font-serif mt-1">{inc.title}</h4>
                      <p className="text-xs text-gray-300 light:text-[#57524D] mt-0.5 leading-relaxed">{inc.description}</p>
                      
                      {/* Author Info & Pass Badge */}
                      <div className="flex items-center gap-2 mt-2">
                         <img src={getSafePublicAvatar(isMyIncident ? user : (inc as any), inc.authorAvatar)} alt={getPublicAuthorName(inc)} className="w-5 h-5 rounded-full object-cover border border-white/10" />
                         <span className="text-[10px] font-bold text-gray-400">{getPublicAuthorName(inc)}</span>
                         {inc.authorHasPass && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[8px] font-black uppercase flex items-center gap-0.5 border border-amber-500/30">
                               <ShieldCheck className="w-2 h-2" /> Pass
                            </span>
                         )}
                         <span className="text-[9px] text-gray-500">• {inc.authorLevel}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono font-bold text-emerald-400 light:text-emerald-800 bg-emerald-950/60 light:bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-800/60 light:border-emerald-300">
                        🛡️ {inc.sentinelConfirmerIds?.length || 0} Sent. · 👤 {Math.max(0, (inc.confirmationsCount || inc.confirmerIds?.length || 0) - (inc.sentinelConfirmerIds?.length || 0))} Cit.
                      </span>
                      {inc.severity === 'critique' && (
                        <span className="text-[9px] font-mono font-extrabold text-red-400 light:text-red-700 bg-red-950/50 light:bg-red-50 px-2 py-0.5 rounded-md border border-red-500/30">
                          🚨 Secours Requis / Blessés
                        </span>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const allProfiles = SentinelService.getStoredProfiles();
                    const activeSentinelsInZone = allProfiles.filter(
                      p => p.status === 'ACTIVE' && 
                      (p.primaryZone || '').toLowerCase().includes(inc.location.district?.toLowerCase() || '')
                    ).length;
                    const config = SentinelService.getCachedConfig();
                    const isStrictRuleActive = !config.disableStrictRule && (
                      config.forceStrictRule || 
                      activeSentinelsInZone >= (config.betaSentinelsThreshold ?? 5)
                    );
                    if (!isStrictRuleActive) {
                      return (
                        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-[10px] text-[#A98720] dark:text-[#D4AF37] leading-relaxed font-semibold">
                          🎁 Avantage de lancement — Cette alerte peut encore être confirmée par tous les citoyens. Cette règle deviendra plus stricte dès que le réseau de Sentinelles de votre zone sera actif ({activeSentinelsInZone}/{(config.betaSentinelsThreshold ?? 5)} Sentinelles actives).
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Actions Buttons */}
                  <div className="flex items-center gap-2 pt-1 border-t border-gray-800/80 light:border-[#E5E0D5]">
                    <button
                      onClick={() => handleIncidentAction(inc, 'confirm')}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                        inc.userVoted === 'confirm'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirmer (+5 XP)</span>
                    </button>

                    <button
                      onClick={() => handleIncidentAction(inc, 'contest')}
                      className="py-2 px-3 rounded-xl bg-gray-800 light:bg-[#F2EFE8] hover:bg-gray-700 light:hover:bg-[#E8E4DB] text-gray-300 light:text-[#171513] font-bold text-xs flex items-center justify-center gap-1 border border-transparent light:border-[#E5E0D5]"
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-400 light:text-red-600" />
                      <span>Infirmer</span>
                    </button>

                    <button
                      onClick={() => setSelectedIncidentForInfo(inc)}
                      className="py-2 px-3 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-700 light:border-[#E5E0D5] hover:border-[#D4AF37] text-[#171513] dark:text-white font-bold text-xs flex items-center justify-center gap-1"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                      <span>Précision (+5 XP)</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB C: MISSIONS */}
      {activeTab === 'missions' && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
            <h3 className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Centre Tactique des Missions de Terrain</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Missions générées automatiquement depuis les incidents en cours. Une mission disparaît dès que l'incident est confirmé ou expiré.
            </p>
          </div>

          {activeMissions.length === 0 ? (
            <div className="p-8 text-center bg-[#0D0D0D] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] shadow-xs space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
              <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Toutes les alertes de votre zone ont été vérifiées.</p>
              <p className="text-[11px] text-gray-400 light:text-[#7A746E]">Aucune mission d'inspection ou de confirmation en attente actuellement.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeMissions.map((mission) => {
                const isUrgent = mission.priority === 'URGENTE' || mission.priority === 'HIGH' || mission.priority === 'CRITICAL';
                const isMyAcceptedMission = mission.status === 'ACCEPTED' || mission.status === 'IN_PROGRESS';
                
                return (
                  <div 
                    key={mission.id}
                    className={`p-4 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border transition-all space-y-3 relative overflow-hidden shadow-xs ${
                      isUrgent 
                        ? 'border-red-500/50 light:border-red-400 shadow-[0_0_15px_rgba(239,68,68,0.1)]' 
                        : 'border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {/* Urgent Warning Banner */}
                    {isUrgent && mission.status !== 'COMPLETED' && (
                      <div className="bg-red-500/10 light:bg-red-50 border border-red-500/30 light:border-red-200 p-2 rounded-2xl flex items-center gap-2 text-red-400 light:text-red-700 animate-pulse text-[10px] font-mono font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>⚠️ DÉPLOIEMENT REQUIS : LEVÉE DE DOUTE SUR INCIDENT CRITIQUE</span>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold font-mono px-2 py-0.5 rounded-full bg-gray-900 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] border border-gray-800 light:border-[#E5E0D5]">
                            📍 {mission.zone}
                          </span>
                          <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-950/40 light:bg-amber-50 text-amber-400 light:text-amber-800 border border-amber-800/60 light:border-amber-300">
                            +{mission.xpReward} XP
                          </span>
                          <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            mission.priority === 'CRITICAL' || mission.priority === 'URGENTE' ? 'bg-red-950/60 light:bg-red-50 text-red-400 light:text-red-700 border border-red-800/40 light:border-red-300' :
                            'bg-gray-950 light:bg-[#F7F4EC] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
                          }`}>
                            Priorité: {mission.priority}
                          </span>
                        </div>
                        
                        <h4 className="text-sm font-extrabold text-[#171513] dark:text-white font-serif mt-2">{mission.title}</h4>
                        <p className="text-xs text-gray-300 light:text-[#57524D] mt-1 leading-relaxed">{mission.description}</p>
                      </div>

                      <span className={`text-[9px] font-mono font-extrabold px-2 py-1 rounded-xl border shrink-0 ${
                        mission.status === 'COMPLETED' ? 'bg-emerald-950 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 border-emerald-800 light:border-emerald-300' :
                        isMyAcceptedMission ? 'bg-emerald-950 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 border-emerald-800 light:border-emerald-300' :
                        'bg-amber-950 light:bg-amber-50 text-amber-400 light:text-amber-800 border-amber-800 light:border-amber-300'
                      }`}>
                        {mission.status === 'COMPLETED' ? '✓ RÉUSSIE' :
                         isMyAcceptedMission ? '⚡ ACCEPTÉE' : 'DISPONIBLE'}
                      </span>
                    </div>

                    {/* Operational Action Block */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2.5 border-t border-gray-800/80 light:border-[#E5E0D5] text-[10px] font-mono">
                      <span className="text-gray-500 light:text-[#7A746E]">
                        ID Mission : <strong className="text-gray-400 light:text-[#171513]">{mission.id}</strong>
                      </span>

                      <div className="flex items-center gap-2">
                        {mission.status === 'AVAILABLE' || mission.status === 'ASSIGNED' ? (
                          <button
                            onClick={() => handleAcceptMission(mission.id)}
                            className="w-full sm:w-auto py-2 px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accepter la Mission</span>
                          </button>
                        ) : isMyAcceptedMission ? (
                          <button
                            onClick={() => handleCompleteMission(mission.id)}
                            className="w-full sm:w-auto py-2 px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirmer & Valider la Mission (+25 XP)</span>
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-400 light:text-emerald-700 font-extrabold flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Récompense attribuée (+25 XP)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB D: CANDIDATURE (/sentinel/apply) */}
      {activeTab === 'apply' && (
        <div className="p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
          <h3 className="font-extrabold text-sm text-emerald-400">Candidature Approuvée</h3>
          <p className="text-gray-300 text-[11px]">
            Félicitations ! Votre candidature est validée et vous disposez déjà du statut de Sentinelle active.
          </p>
        </div>
      )}

      {/* TAB E: BADGES & RÉCOMPENSES */}
      {activeTab === 'badges' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow-xs">
            <h3 className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Distinctions & Médailles de Réseau</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Débloquez des médailles honorifiques en maintenant la sécurité territoriale.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {badgesWithProgress.map((badge) => {
              return (
                <div 
                  key={badge.id}
                  className={`p-4 rounded-3xl border transition-all flex flex-col justify-between gap-3 shadow-xs ${
                    badge.unlocked 
                      ? 'bg-[#0D0D0D] light:bg-[#FFFFFF] border-[#D4AF37]/60 light:border-[#D4AF37]/50 shadow-sm' 
                      : 'bg-[#0D0D0D]/50 light:bg-[#FAF7F0] border-gray-800/80 light:border-[#E5E0D5]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-xl shrink-0 ${
                      badge.unlocked ? 'bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 border-[#D4AF37]' : 'bg-gray-900 light:bg-[#F2EFE8] border-gray-800 light:border-[#E5E0D5] text-gray-600 light:text-[#8C867E]'
                    }`}>
                      {badge.icon}
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="text-xs font-extrabold text-[#171513] dark:text-white truncate">{badge.name}</h4>
                        {badge.unlocked ? (
                          <span className="text-[9px] font-mono font-bold text-emerald-400 light:text-emerald-800 bg-emerald-950/60 light:bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-800/60 light:border-emerald-300 shrink-0">
                            DÉBLOQUÉ
                          </span>
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-gray-500 light:text-[#8C867E] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-relaxed">{badge.description}</p>
                    </div>
                  </div>

                  {/* Progress bar towards next badge */}
                  <div className="pt-2 border-t border-gray-800/60 light:border-[#E5E0D5] space-y-1">
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-400 light:text-[#7A746E]">Progression</span>
                      <span className={`font-bold ${badge.unlocked ? 'text-emerald-400 light:text-emerald-800' : 'text-[#D4AF37]'}`}>
                        {badge.progressText}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-500 ${
                          badge.unlocked ? 'bg-emerald-400' : 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061]'
                        }`}
                        style={{ width: `${badge.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB F: CHARTE */}
      {activeTab === 'charter' && (
        <div className="p-5 rounded-3xl bg-[#0D0D0D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 text-xs text-gray-300 light:text-[#57524D] shadow-xs">
          <div className="flex items-center gap-2 text-[#D4AF37] light:text-[#A98720]">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="text-sm font-extrabold font-serif">Charte Officielle de la Sentinelle AfriSOS</h3>
          </div>

          <div className="space-y-3 leading-relaxed text-[11px]">
            <p>
              En tant que Sentinelle officielle du réseau AfriSOS, vous incarnez la sérénité, la rigueur et l'esprit de protection communautaire.
            </p>

            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-1.5">
              <h4 className="font-bold text-[#D4AF37] light:text-[#A98720]">1. Impartialité & Vérité</h4>
              <p className="text-gray-400 light:text-[#6B6661]">Aucun signalement fictif ou abusif ne doit être émis. Chaque information confirmée engage votre indice de confiance.</p>
            </div>

            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-1.5">
              <h4 className="font-bold text-[#D4AF37] light:text-[#A98720]">2. Anti-Spam & Protection des Données</h4>
              <p className="text-gray-400 light:text-[#6B6661]">La répétition d'actions identiques pour farmer des points est strictement sanctionnée par la suspension automatique du compte.</p>
            </div>

            <div className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-1.5">
              <h4 className="font-bold text-[#D4AF37] light:text-[#A98720]">3. Zéro Privilège Administratif</h4>
              <p className="text-gray-400 light:text-[#6B6661]">Le statut de Sentinelle est un engagement citoyen d'élite. Il ne donne aucun accès aux privilèges de gestion administrative réservés au Fondateur.</p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD INFO TO INCIDENT */}
      {selectedIncidentForInfo && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 w-full max-w-md space-y-4 text-[#171513] dark:text-white shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-800 light:border-[#E5E0D5] pb-2">
              <h3 className="text-xs font-extrabold font-serif text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider flex items-center gap-2">
                <PlusCircle className="w-4 h-4" />
                <span>Ajouter une Précision de Terrain</span>
              </h3>
              <button onClick={() => setSelectedIncidentForInfo(null)} className="text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] text-xs font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitAdditionalInfo} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Incident Cible</label>
                <div className="p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] font-bold text-gray-200 light:text-[#171513]">
                  {selectedIncidentForInfo.title}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Évolution de la Gravité</label>
                <select
                  value={infoSeverity}
                  onChange={(e) => setInfoSeverity(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white"
                >
                  <option value="faible">Faible — Sous contrôle</option>
                  <option value="modere">Modéré — Vigilance requise</option>
                  <option value="eleve">Élevé — Voie très perturbée</option>
                  <option value="critique">Critique — Danger immédiat</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Détails complémentaires *</label>
                <textarea
                  required
                  rows={3}
                  value={infoText}
                  onChange={(e) => setInfoText(e.target.value)}
                  placeholder="Précisez la situation exacte (ex: secours arrivés, déviation ouverte, niveau d'eau stagnant)..."
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] resize-none focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedIncidentForInfo(null)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] font-bold border border-transparent light:border-[#E5E0D5]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Transmettre (+5 XP)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APPEAL SUSPENSION */}
      {showAppealModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] light:bg-[#FFFFFF] border border-red-500 rounded-3xl p-5 w-full max-w-md space-y-4 text-[#171513] dark:text-white shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-800 light:border-[#E5E0D5] pb-2">
              <h3 className="text-xs font-extrabold font-serif text-red-400 light:text-red-700 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span>Demande de Réexamen de Suspension</span>
              </h3>
              <button onClick={() => setShowAppealModal(false)} className="text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] text-xs font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitAppeal} className="space-y-3 text-xs">
              <p className="text-gray-300 light:text-[#57524D]">
                Fournissez des éléments explicatifs pour appuyer votre demande de réhabilitation auprès du Fondateur d'AfriSOS.
              </p>

              <div>
                <label className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Motifs & Justifications *</label>
                <textarea
                  required
                  rows={4}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Expliquez la situation ayant mené aux signalements litigieux..."
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] resize-none focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAppealModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] font-bold border border-transparent light:border-[#E5E0D5]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer au Fondateur</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PROGRAMME SENTINELLE (EN SAVOIR PLUS) */}
      {renderProgramInfoModal()}

    </div>
  );
};
