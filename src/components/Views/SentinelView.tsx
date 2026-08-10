import React, { useState, useEffect } from 'react';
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
  UserCheck
} from 'lucide-react';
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
import { 
  SentinelService, 
  SENTINEL_RANK_THRESHOLDS, 
  getSentinelRankForXp, 
  getNextSentinelRankInfo,
  OFFICIAL_SENTINEL_BADGES,
  FOUNDER_EMAIL
} from '../../services/SentinelService';
import { getStoredIncidents } from '../../utils/storage';
import { PageContainer } from '../Navigation/PageContainer';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';

interface SentinelViewProps {
  onOpenFounderDashboard?: () => void;
  onBack?: () => void;
}

export const SentinelView: React.FC<SentinelViewProps> = ({ onOpenFounderDashboard, onBack }) => {
  const { user, firebaseUser, isGuest, signInWithGoogle, triggerAuthRequiredModal } = useAuth();
  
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

  // Modal State for Add Info on Incident
  const [selectedIncidentForInfo, setSelectedIncidentForInfo] = useState<Incident | null>(null);
  const [infoText, setInfoText] = useState('');
  const [infoSeverity, setInfoSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [actionSuccessToast, setActionSuccessToast] = useState<string | null>(null);

  // Modal State for Appeal (Réexamen)
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealSubmitted, setAppealSubmitted] = useState(false);

  // Load Sentinel Profile & Application on Mount
  useEffect(() => {
    loadSentinelData();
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

  const isSentinel = Boolean(profile && profile.status !== 'SUSPENDED') || user.email === FOUNDER_EMAIL || user.isOfficialNeighborhoodSentinelle;
  const isSuspended = profile?.status === 'SUSPENDED';
  const isPaused = profile?.status === 'PAUSED';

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
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous avec Google pour déposer votre candidature de Sentinelle.');
      return;
    }
    if (!motivation || !zone) return;

    const newApp = await SentinelService.submitApplication({
      userId: user.id,
      userName: user.name,
      userEmail: user.email || firebaseUser?.email || '',
      userAvatar: user.avatar,
      motivation,
      zone,
      language,
      experience
    });

    setMyApplication(newApp);
    setAppSubmittedMsg(true);
    showToast('Candidature envoyée avec succès au Comité des Sentinelles !');
  };

  // Confirm / Dispute Incident
  const handleIncidentAction = async (incident: Incident, type: 'confirm' | 'contest') => {
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour valider des incidents en tant que Sentinelle.');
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

  const showToast = (msg: string) => {
    setActionSuccessToast(msg);
    setTimeout(() => setActionSuccessToast(null), 3500);
  };

  // Calculated Progress Metrics
  const currentXp = profile?.xp || user.points || 0;
  const currentRankInfo = getSentinelRankForXp(currentXp);
  const nextRankInfo = getNextSentinelRankInfo(currentXp);
  const trustScore = profile?.trustScore || user.trustScore || 85;

  return (
    <PageContainer restoreScrollKey="sentinel" safeAreaBottom={true} className="text-white">
      {onBack && (
        <div className="flex items-center gap-2 pb-2">
          <AndroidBackButton onClick={onBack} label="Quitter le Hub Sentinelles" />
        </div>
      )}
      
      {/* Toast Notification */}
      {actionSuccessToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#D4AF37] text-black font-extrabold text-xs px-4 py-2.5 rounded-2xl shadow-2xl border border-black flex items-center gap-2 animate-bounce">
          <Zap className="w-4 h-4 fill-current" />
          <span>{actionSuccessToast}</span>
        </div>
      )}

      {/* 1. Header Banner Card — Android First */}
      <div className="p-4.5 rounded-3xl bg-gradient-to-br from-[#1A1509] via-[#0E0E0E] to-[#121212] border border-[#D4AF37]/50 shadow-xl space-y-3 relative overflow-hidden">
        
        {/* Background Shield Accent */}
        <ShieldCheck className="absolute -right-6 -bottom-6 w-36 h-36 text-[#D4AF37]/5 pointer-events-none" />

        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              <span>SÉCURITÉ D'ÉLITE AFRISOS</span>
            </span>
            <h1 className="text-xl font-black font-serif text-white mt-0.5">
              Bonjour, {user.name.split(' ')[0]}
            </h1>
          </div>

          {/* Toggle Pause / Active Button if Sentinel */}
          {profile && !isSuspended && (
            <button
              onClick={handleTogglePause}
              className={`px-3 py-1.5 rounded-2xl text-[11px] font-mono font-extrabold flex items-center gap-1.5 transition-all border ${
                isPaused 
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' 
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}
            >
              {isPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
              <span>{isPaused ? 'EN PAUSE' : '🟢 ACTIVE'}</span>
            </button>
          )}
        </div>

        {/* Suspended Alert Banner */}
        {isSuspended && (
          <div className="p-3 rounded-2xl bg-red-950/60 border border-red-500/50 space-y-2">
            <div className="flex items-center gap-2 text-red-400 font-extrabold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>COMPTE SENTINELLE SUSPENDU</span>
            </div>
            <p className="text-[11px] text-gray-300 leading-relaxed">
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
        <div className="p-3.5 rounded-2xl bg-black/60 border border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-[#D4AF37] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>{currentRankInfo.rank}</span>
            </span>
            <span className="font-mono font-black text-white text-xs">
              {currentXp} XP
            </span>
          </div>

          {/* XP Progress Bar */}
          <div className="w-full h-2 rounded-full bg-gray-800 overflow-hidden p-0.5">
            <div 
              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] transition-all duration-500"
              style={{ 
                width: `${Math.min(100, Math.max(10, (currentXp / (nextRankInfo.nextRank ? currentXp + nextRankInfo.xpNeeded : 7000)) * 100))}%` 
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-gray-400">
            <span>Score de Fiabilité : <strong className="text-emerald-400 font-mono">{trustScore} / 100</strong></span>
            {nextRankInfo.nextRank ? (
              <span className="text-[#D4AF37]">Encore <strong>{nextRankInfo.xpNeeded} XP</strong> avant {nextRankInfo.nextRank.split(' ')[1]}</span>
            ) : (
              <span className="text-amber-300 font-bold">RANG MAXIMUM ATTEINT 👑</span>
            )}
          </div>
        </div>

      </div>

      {/* 2. Navigation Tabs — Android First Horizontal Slider */}
      <div className="flex p-1 rounded-2xl bg-[#0D0D0D] border border-gray-800 text-xs overflow-x-auto no-scrollbar gap-1">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Tableau de bord</span>
        </button>

        <button
          onClick={() => setActiveTab('incidents')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'incidents'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Incidents Proches</span>
        </button>

        <button
          onClick={() => setActiveTab('missions')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'missions'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Missions ({missions.filter(m => m.status === 'AVAILABLE').length})</span>
        </button>

        {!isSentinel && (
          <button
            onClick={() => setActiveTab('apply')}
            className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeTab === 'apply'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-amber-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Candidature</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('badges')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'badges'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Récompenses</span>
        </button>

        <button
          onClick={() => setActiveTab('charter')}
          className={`px-3.5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'charter'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white'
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
          
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono block">XP Cumulée</span>
              <span className="text-base font-black text-[#D4AF37] font-mono block">{currentXp}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono block">Score Confiance</span>
              <span className="text-base font-black text-emerald-400 font-mono block">{trustScore} %</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono block">Validations</span>
              <span className="text-base font-black text-white font-mono block">{profile?.confirmedReports || actions.length}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono block">Missions Réussies</span>
              <span className="text-base font-black text-[#D4AF37] font-mono block">{missions.filter(m => m.status === 'COMPLETED').length}</span>
            </div>
          </div>

          {/* Founder Access Button if user is Founder */}
          {user.email === FOUNDER_EMAIL && onOpenFounderDashboard && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-[#2A200A] via-[#1A1A1A] to-[#0D0D0D] border border-[#D4AF37] shadow-xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-[#D4AF37]" />
                  <span className="text-xs font-black text-[#D4AF37] font-serif uppercase tracking-wider">
                    👑 THE THRONE — FOUNDER COMMAND
                  </span>
                </div>
                <span className="text-[10px] bg-[#D4AF37] text-black font-extrabold px-2 py-0.5 rounded-full">
                  Accès Réservé
                </span>
              </div>
              <p className="text-xs text-gray-300">
                Vous êtes connecté avec le compte Fondateur officiel. Accédez au centre de commandement suprême des Sentinelles.
              </p>
              <button
                onClick={onOpenFounderDashboard}
                className="w-full py-2.5 rounded-2xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all active:scale-98"
              >
                <Crown className="w-4 h-4" />
                <span>Ouvrir The Throne (Commandement)</span>
              </button>
            </div>
          )}

          {/* Application Status Card if Pending */}
          {myApplication && myApplication.status === 'PENDING' && (
            <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 space-y-2">
              <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs">
                <Clock className="w-4 h-4" />
                <span>CANDIDATURE EN REVUE PAR LE COMITÉ</span>
              </div>
              <p className="text-xs text-gray-300">
                Votre dossier pour la zone <strong className="text-white">{myApplication.zone}</strong> est en cours d'examen par le commandement central.
              </p>
            </div>
          )}

          {/* Action Log / Recent Contributions */}
          <div className="p-4 rounded-3xl bg-[#0D0D0D] border border-gray-800 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Activity className="w-4 h-4" />
              <span>Historique Récent de Contribution</span>
            </h3>

            {actions.length === 0 ? (
              <p className="text-xs text-gray-500 italic py-2">
                Aucune action enregistrée pour le moment. Confirmez un incident pour gagner vos premiers points XP.
              </p>
            ) : (
              <div className="space-y-2">
                {actions.slice(0, 5).map((act) => (
                  <div key={act.id} className="p-2.5 rounded-xl bg-gray-900/80 border border-gray-800/80 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-gray-200 block">{act.details || act.type}</span>
                      <span className="text-[10px] text-gray-500 font-mono">{new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <span className="text-xs font-extrabold font-mono text-[#D4AF37]">
                      +{act.xpAwarded} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* TAB B: INCIDENTS PROCHES */}
      {activeTab === 'incidents' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
            <h3 className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Incidents de Terrain en Attente de Confirmation</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Chaque confirmation indépendante renforce l'indice de fiabilité générale et déclenche les alertes prioritaires.
            </p>
          </div>

          {incidents.length === 0 ? (
            <div className="p-8 text-center bg-[#0D0D0D] rounded-3xl border border-gray-800 text-gray-400">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-60 mb-2" />
              <p className="text-xs font-bold">Aucun incident critique non confirmé dans votre zone.</p>
            </div>
          ) : (
            incidents.map((inc) => (
              <div 
                key={inc.id}
                className="p-4 rounded-3xl bg-[#0D0D0D] border border-gray-800 hover:border-[#D4AF37]/40 transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-extrabold font-mono uppercase px-2 py-0.5 rounded-full border ${
                        inc.severity === 'critique' ? 'bg-red-950 text-red-400 border-red-800' :
                        inc.severity === 'eleve' ? 'bg-orange-950 text-orange-400 border-orange-800' :
                        'bg-amber-950 text-amber-400 border-amber-800'
                      }`}>
                        {inc.severity}
                      </span>
                      <span className="text-[10px] text-gray-400 font-mono">📍 {inc.location.district || inc.location.city}</span>
                    </div>
                    <h4 className="text-sm font-extrabold text-white font-serif mt-1">{inc.title}</h4>
                    <p className="text-xs text-gray-300 mt-0.5">{inc.description}</p>
                  </div>

                  <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2 py-1 rounded-xl border border-emerald-800/60 shrink-0">
                    {inc.confirmationsCount} confirmations
                  </span>
                </div>

                {/* Actions Buttons for Sentinel */}
                <div className="flex items-center gap-2 pt-1 border-t border-gray-800/80">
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
                    className="py-2 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs flex items-center justify-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                    <span>Infirmer</span>
                  </button>

                  <button
                    onClick={() => setSelectedIncidentForInfo(inc)}
                    className="py-2 px-3 rounded-xl bg-gray-900 border border-gray-700 hover:border-[#D4AF37] text-white font-bold text-xs flex items-center justify-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Précision</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB C: MISSIONS */}
      {activeTab === 'missions' && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
            <h3 className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#D4AF37]" />
              <span>Centre Tactique des Missions de Terrain</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Engagez-vous sur des missions géolocalisées pour corroborer les incidents de votre secteur et sécuriser la population.
            </p>
          </div>

          <div className="space-y-3">
            {missions.map((mission) => {
              const isUrgent = mission.priority === 'URGENTE' || mission.priority === 'HIGH' || mission.priority === 'CRITICAL';
              const isMyAcceptedMission = mission.status === 'ACCEPTED' || mission.status === 'IN_PROGRESS';
              
              return (
                <div 
                  key={mission.id}
                  className={`p-4 rounded-3xl bg-[#0D0D0D] border transition-all space-y-3 relative overflow-hidden ${
                    isUrgent 
                      ? 'border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' 
                      : 'border-gray-800 hover:border-[#D4AF37]/50'
                  }`}
                >
                  {/* Urgent Warning Banner */}
                  {isUrgent && mission.status !== 'COMPLETED' && (
                    <div className="bg-red-500/10 border border-red-500/30 p-2 rounded-2xl flex items-center gap-2 text-red-400 animate-pulse text-[10px] font-mono font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>⚠️ DEPLOIEMENT REQUIS : INCIDENT CRITIQUE SIGNALÉ</span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[9px] font-bold font-mono px-2 py-0.5 rounded-full bg-gray-900 text-gray-300 border border-gray-800">
                          📍 {mission.zone}
                        </span>
                        <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-950/40 text-amber-400 border border-amber-800/60">
                          +{mission.xpReward} XP
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          mission.priority === 'CRITICAL' || mission.priority === 'URGENTE' ? 'bg-red-950/60 text-red-400 border border-red-800/40' :
                          'bg-gray-950 text-gray-400 border border-gray-800'
                        }`}>
                          Priorité: {mission.priority}
                        </span>
                      </div>
                      
                      <h4 className="text-sm font-extrabold text-white font-serif mt-2">{mission.title}</h4>
                      <p className="text-xs text-gray-300 mt-1 leading-relaxed">{mission.description}</p>
                    </div>

                    <span className={`text-[9px] font-mono font-extrabold px-2 py-1 rounded-xl border shrink-0 ${
                      mission.status === 'COMPLETED' ? 'bg-emerald-950 text-emerald-400 border-emerald-800' :
                      isMyAcceptedMission ? 'bg-emerald-950 text-emerald-400 border-emerald-800' :
                      'bg-amber-950 text-amber-400 border-amber-800'
                    }`}>
                      {mission.status === 'COMPLETED' ? '✓ RÉUSSIE' :
                       isMyAcceptedMission ? '⚡ ACCEPTÉE' : 'DISPONIBLE'}
                    </span>
                  </div>

                  {/* Operational Action Block */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2.5 border-t border-gray-800/80 text-[10px] font-mono">
                    <span className="text-gray-500">
                      ID Mission : <strong className="text-gray-400">{mission.id}</strong>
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
                        <span className="text-xs text-emerald-400 font-extrabold flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Récompense attribuée (+25 XP)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB D: CANDIDATURE (/sentinel/apply) */}
      {activeTab === 'apply' && (
        <div className="p-5 rounded-3xl bg-[#0D0D0D] border border-[#D4AF37]/40 space-y-4">
          <div>
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase tracking-wider block">
              OFFICIEL AFRISOS
            </span>
            <h2 className="text-lg font-black font-serif text-white">DEVENIR SENTINELLE</h2>
            <p className="text-xs text-gray-300 mt-1 leading-relaxed">
              "Contribuez à rendre les déplacements et les informations plus fiables dans votre communauté."
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/50 border border-gray-800 space-y-2 text-xs text-gray-300">
            <h4 className="font-extrabold text-[#D4AF37]">Conditions & Engagements :</h4>
            <ul className="space-y-1 list-disc list-inside text-[11px] text-gray-400">
              <li>Posséder un compte Google authentifié actif</li>
              <li>Avoir complété son profil avec zone principale</li>
              <li>S'engager à ne transmettre que des informations vérifiées</li>
              <li>Respecter la charte éthique anti-spam et anti-diffamation</li>
            </ul>
          </div>

          <form onSubmit={handleSubmitApplication} className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Zone d'action principale *</label>
              <input
                type="text"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="Ex: Abidjan - Cocody, Plateau, Yopougon..."
                className="w-full p-3 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Langues parlées *</label>
              <input
                type="text"
                required
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Ex: Français, Dioula, Baoulé, Anglais..."
                className="w-full p-3 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Motivation & Engagements *</label>
              <textarea
                required
                rows={3}
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="Expliquez pourquoi vous souhaitez devenir une Sentinelle officielle dans votre quartier..."
                className="w-full p-3 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs shadow-lg transition-all active:scale-98"
            >
              POSTULER COMME SENTINELLE
            </button>
          </form>
        </div>
      )}

      {/* TAB E: BADGES & RÉCOMPENSES */}
      {activeTab === 'badges' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#0D0D0D] border border-gray-800 space-y-1">
            <h3 className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#D4AF37]" />
              <span>Distinctions & Médailles de Réseau</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Débloquez des médailles honorifiques en maintenant la sécurité territoriale.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OFFICIAL_SENTINEL_BADGES.map((badge) => {
              const isUnlocked = badge.unlocked || profile?.founderBadgeGranted || (badge.category === 'guardian' && currentXp >= 500);
              return (
                <div 
                  key={badge.id}
                  className={`p-4 rounded-3xl border transition-all flex items-start gap-3 ${
                    isUnlocked 
                      ? 'bg-[#0D0D0D] border-[#D4AF37]/60 shadow-lg' 
                      : 'bg-[#0D0D0D]/50 border-gray-800/80 opacity-60'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-xl shrink-0 ${
                    isUnlocked ? 'bg-[#D4AF37]/20 border-[#D4AF37]' : 'bg-gray-900 border-gray-800 text-gray-600'
                  }`}>
                    {badge.icon}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-white">{badge.name}</h4>
                      {isUnlocked ? (
                        <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded-md border border-emerald-800/60">
                          DÉBLOQUÉ
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-gray-600" />
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400">{badge.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB F: CHARTE */}
      {activeTab === 'charter' && (
        <div className="p-5 rounded-3xl bg-[#0D0D0D] border border-gray-800 space-y-4 text-xs text-gray-300">
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="text-sm font-extrabold font-serif">Charte Officielle de la Sentinelle AfriSOS</h3>
          </div>

          <div className="space-y-3 leading-relaxed text-[11px] text-gray-300">
            <p>
              En tant que Sentinelle officielle du réseau AfriSOS, vous incarnez la sérénité, la rigueur et l'esprit de protection communautaire.
            </p>

            <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 space-y-1.5">
              <h4 className="font-bold text-[#D4AF37]">1. Impartialité & Vérité</h4>
              <p className="text-gray-400">Aucun signalement fictif ou abusif ne doit être émis. Chaque information confirmée engage votre indice de confiance.</p>
            </div>

            <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 space-y-1.5">
              <h4 className="font-bold text-[#D4AF37]">2. Anti-Spam & Protection des Données</h4>
              <p className="text-gray-400">La répétition d'actions identiques pour farmer des points est strictement sanctionnée par la suspension automatique du compte.</p>
            </div>

            <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 space-y-1.5">
              <h4 className="font-bold text-[#D4AF37]">3. Zéro Privilège Administratif</h4>
              <p className="text-gray-400">Le statut de Sentinelle est un engagement citoyen d'élite. Il ne donne aucun accès aux privilèges de gestion administrative réservés au Fondateur.</p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD INFO TO INCIDENT */}
      {selectedIncidentForInfo && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-5 w-full max-w-md space-y-4 text-white">
            <div className="flex justify-between items-center border-b border-gray-800 pb-2">
              <h3 className="text-xs font-extrabold font-serif text-[#D4AF37] uppercase tracking-wider flex items-center gap-2">
                <PlusCircle className="w-4 h-4" />
                <span>Ajouter une Précision de Terrain</span>
              </h3>
              <button onClick={() => setSelectedIncidentForInfo(null)} className="text-gray-400 hover:text-white text-xs font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitAdditionalInfo} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Incident Cible</label>
                <div className="p-2.5 rounded-xl bg-gray-900 border border-gray-800 font-bold text-gray-200">
                  {selectedIncidentForInfo.title}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Évolution de la Gravité</label>
                <select
                  value={infoSeverity}
                  onChange={(e) => setInfoSeverity(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-800 text-white"
                >
                  <option value="faible">Faible — Sous contrôle</option>
                  <option value="modere">Modéré — Vigilance requise</option>
                  <option value="eleve">Élevé — Voie très perturbée</option>
                  <option value="critique">Critique — Danger immédiat</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Détails complémentaires *</label>
                <textarea
                  required
                  rows={3}
                  value={infoText}
                  onChange={(e) => setInfoText(e.target.value)}
                  placeholder="Précisez la situation exacte (ex: secours arrivés, déviation ouverte, niveau d'eau stagnant)..."
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 resize-none focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedIncidentForInfo(null)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold flex items-center justify-center gap-1.5"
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
          <div className="bg-[#0C0F17] border border-red-500 rounded-3xl p-5 w-full max-w-md space-y-4 text-white">
            <div className="flex justify-between items-center border-b border-gray-800 pb-2">
              <h3 className="text-xs font-extrabold font-serif text-red-400 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span>Demande de Réexamen de Suspension</span>
              </h3>
              <button onClick={() => setShowAppealModal(false)} className="text-gray-400 hover:text-white text-xs font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitAppeal} className="space-y-3 text-xs">
              <p className="text-gray-300">
                Fournissez des éléments explicatifs pour appuyer votre demande de réhabilitation auprès du Fondateur d'AfriSOS.
              </p>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Motifs & Justifications *</label>
                <textarea
                  required
                  rows={4}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Expliquez la situation ayant mené aux signalements litigieux..."
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 resize-none focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAppealModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer au Fondateur</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </PageContainer>
  );
};
