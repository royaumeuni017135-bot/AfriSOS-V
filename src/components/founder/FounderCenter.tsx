import React, { useState, useEffect } from 'react';
import { Zap, ArrowLeft, Cpu, Sparkles, Smartphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Incident } from '../../types';
import { isIncidentExpired } from '../../services/IncidentExpirationService';
import { TerritoryNode } from '../../types/territory';
import { getStoredIncidents, addNotification, voteIncident, saveIncidents, getStoredTheme } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/mockData';
import { applyThemeSynchronously } from '../../utils/theme';
import { auth } from '../../config/firebase';

import { AccessDeniedScreen } from './screens/AccessDeniedScreen';
import { CredentialCheckScreen } from './screens/CredentialCheckScreen';
import { ErrorBoundary } from '../ErrorBoundary';

import { FounderTab, AuditLog, SentinelItem, CityStatusMap } from './founderTypes';
import { FounderHeader } from './FounderHeader';
import { FounderModulesNav } from './FounderModules';
import { FounderDesktopSidebarNav } from './FounderDesktopSidebarNav';
import { FOUNDER_EMAIL } from '../../config/founder';
import { getFounderDeviceId, getFounderDeviceLabel } from '../../utils/founderDeviceId';
import { isFounderHostKnown } from '../../utils/founderHostRedirect';

import { FounderOverview } from './FounderOverview';
import { FOUNDER_MODULES } from './founderModules';
import { FounderPolesView } from './FounderPolesView';
import { SentinelCenter } from './SentinelCenter';
import { UsersCenter } from './UsersCenter';
import { markIncidentAsFalse } from '../../services/IncidentTrustService';
import { AccountTrashCenter } from './AccountTrashCenter';
import { FounderPublicationsCenter } from './FounderPublicationsCenter';
import { BusinessCenter } from './BusinessCenter';
import { EmergencyCenter } from './EmergencyCenter';
import { ModerationCenter } from './ModerationCenter';
import { IntelligenceCenter } from './IntelligenceCenter';
import { SystemCenter } from './SystemCenter';
import { FounderMapCenter } from './FounderMapCenter';
import { FounderAlertsCenter } from './FounderAlertsCenter';
import { BroadcastCenter } from './BroadcastCenter';
import { MobilityCenter } from './MobilityCenter';
import { SupportCenter } from './SupportCenter';
import { AdminManagementCenter } from './AdminManagementCenter';
import { FounderDeploymentCenter } from './FounderDeploymentCenter';
import { FounderMaintenanceCenter } from './FounderMaintenanceCenter';
import { ViewScrollContainer, resetViewScrollPosition } from '../Navigation/ViewScrollContainer';
import { AppPreviewControl } from './preview/AppPreviewControl';
import { LiveCommandCenter } from './LiveCommandCenter';
import { FounderTerritoryCenter } from './territory/FounderTerritoryCenter';
import { FinanceCenter } from './FinanceCenter';
import { FeedbackCenter } from './FeedbackCenter';
import { RaphaelLogsCenter } from './RaphaelLogsCenter';
import { RaphaelEngineCenter } from './RaphaelEngineCenter';
import { RaphaelDevCenter } from './RaphaelDevCenter';
import { RaphaelUssdSimulator } from './RaphaelUssdSimulator';
import { FounderServicesCenter } from './FounderServicesCenter';
import { FounderSecurityModal } from './FounderSecurityModal';
import { GodsEyeCenter } from './GodsEyeCenter';
import { TrendsCenter } from './TrendsCenter';
import { FamilyCenter } from './FamilyCenter';
import { FaqQuestionsManager } from './FaqQuestionsManager';
import { LegalTextsManager } from './LegalTextsManager';
import { AboutPageManager } from './AboutPageManager';
import { FounderModuleGear } from './FounderModuleGear';
import { ReceiptsManager } from './ReceiptsManager';
import { LanguageManagerCenter } from './LanguageManagerCenter';
import { FounderAudioStudioCenter } from './FounderAudioStudioCenter';
import EngagementNotifManager from './EngagementNotifManager';
import { LostFoundView } from '../Views/LostFoundView';
import { MissingPersonsManager } from './MissingPersonsManager';
import { CommunityTrustCenter } from './CommunityTrustCenter';
import { CampaignsCenter } from './CampaignsCenter';
import { GamificationCenter } from './GamificationCenter';
import { StyleShopAdmin } from './StyleShopAdmin';
import { WheelAdmin } from './WheelAdmin';
import { FounderLiveConnections } from './FounderLiveConnections';
import { HomeStudioCenter } from './HomeStudioCenter';
import { PublicationService } from '../../services/PublicationService';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { FounderLiveAlerts } from './FounderLiveAlerts';

const SUPER_FOUNDER_EMAIL = FOUNDER_EMAIL;

interface FounderCenterProps {
  onBack: () => void;
  initialTab?: FounderTab;
  initialDeploymentTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
  targetFeedbackId?: string | null;
  appOnly?: boolean;
  onOpenSecurity?: () => void;
}

export const FounderCenter: React.FC<FounderCenterProps> = ({ 
  onBack,
  initialTab = 'overview',
  initialDeploymentTab = 'preview',
  targetFeedbackId,
  appOnly = false,
  onOpenSecurity
}) => {
  const { user, firebaseUser, loading, signInWithGoogle, signOutUser, isAuthenticated } = useAuth();

  // Page d'ouverture choisie par le fondateur (Paramètres > Raccourcis) : seulement quand on arrive sur la Vue par défaut.
  const startTab: FounderTab = (() => {
    if (initialTab !== 'overview') return initialTab;
    try {
      const v = localStorage.getItem('afrisos_founder_start_tab');
      if (v && FOUNDER_MODULES.some((m) => m.id === v)) return v as FounderTab;
    } catch { /* stockage indisponible */ }
    return initialTab;
  })();

  // Active Tab
  const [activeTab, setActiveTab] = useState<FounderTab>(startTab);
  const [raphaelSubTab, setRaphaelSubTab] = useState<'engine' | 'dev' | 'ussd'>('engine');
  const [internalSecurityModalOpen, setInternalSecurityModalOpen] = useState(false);

  // Remet le défilement à zéro à chaque changement d'onglet dans le Tableau Fondateur
  useEffect(() => {
    resetViewScrollPosition(`founder-${activeTab}`);
  }, [activeTab]);

  // Appareils connectés : annonce régulière de cet appareil, et déconnexion immédiate
  // si un autre appareil l'a déconnecté à distance depuis Paramètres.
  useEffect(() => {
    let cancelled = false;
    const ping = async () => {
      try {
        const u = auth?.currentUser;
        if (!u) return;
        const token = await u.getIdToken();
        const res = await fetch('/api/founder/devices/ping', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ deviceId: getFounderDeviceId(), label: getFounderDeviceLabel() })
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && data?.revoked) {
          signOutUser(onBack);
        }
      } catch { /* pas grave : on réessaiera au prochain intervalle */ }
    };
    void ping();
    const id = setInterval(ping, 60000);
    return () => { cancelled = true; clearInterval(id); };
  }, [signOutUser, onBack]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(startTab);
    }
  }, [initialTab]);

  // Incidents state
  const [incidents, setIncidents] = useState<Incident[]>([]);

  // City Vigilance Status State
  const [cityStatus, setCityStatus] = useState<CityStatusMap>({
    'cotonou': 'normal',
    'abidjan': 'normal',
    'dakar': 'normal',
    'douala': 'normal',
    'kinshasa': 'vigilance',
    'lome': 'normal',
    'ouagadougou': 'vigilance',
    'yamoussoukro': 'normal'
  });

  // Global Crisis Mode
  const [globalCrisisMode, setGlobalCrisisMode] = useState(false);

  // Founder Theme State (Light by default, official high-tech premium) with localStorage persistence
  const [founderTheme, setFounderTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('afrisos_founder_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  // Sync documentElement on mount & theme change (independent from citizen theme)
  useEffect(() => {
    applyThemeSynchronously(founderTheme as any, false);
  }, [founderTheme]);

  // Garde-fou : tant que le Fondateur est ouvert, la page garde le thème du Fondateur.
  // Si autre chose remet la classe du thème citoyen sur <html>, les styles « dark: » rendraient des blocs noirs dans un tableau clair.
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const wantDark = founderTheme === 'dark';
      const isDarkNow = root.classList.contains('dark');
      const isLightNow = root.classList.contains('light');
      if ((wantDark && (!isDarkNow || isLightNow)) || (!wantDark && (isDarkNow || !isLightNow))) {
        applyThemeSynchronously(founderTheme as any, false);
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [founderTheme]);

  useEffect(() => {
    const handleFounderThemeEvent = (e: Event) => {
      const next = (e as CustomEvent).detail;
      if (next === 'dark' || next === 'light') {
        setFounderTheme(next);
      }
    };
    window.addEventListener('afrisos_founder_theme_changed', handleFounderThemeEvent);
    return () => {
      window.removeEventListener('afrisos_founder_theme_changed', handleFounderThemeEvent);
      // Restore citizen application theme strictly on unmount
      applyThemeSynchronously(getStoredTheme(), false);
    };
  }, []);

  const toggleFounderTheme = () => {
    const next = founderTheme === 'light' ? 'dark' : 'light';
    localStorage.setItem('afrisos_founder_theme', next);
    applyThemeSynchronously(next as any, false);
    setFounderTheme(next);
    window.dispatchEvent(new CustomEvent('afrisos_founder_theme_changed', { detail: next }));
  };

  // Territoire ciblé pour synchronisation cartographique
  const [focusedTerritoryNode, setFocusedTerritoryNode] = useState<TerritoryNode | null>(null);

  // Broadcast Form State
  const [broadcastSentSuccess, setBroadcastSentSuccess] = useState(false);

  // Quick Action Notification Banner
  const [quickActionMsg, setQuickActionMsg] = useState<string | null>(null);

  // Live Audit Logs Stream
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([
    {
      id: 'log-1',
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      action: `Session du Trône initialisée avec privilèges Fondateur Suprême`,
      category: 'security'
    },
    {
      id: 'log-2',
      timestamp: new Date(Date.now() - 3 * 60000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      action: 'Synchronisation Firestore DB effectuée - 8 nœuds urbains actifs',
      category: 'system'
    }
  ]);

  // Simulated Sentinels List
  const [sentinelsList, setSentinelsList] = useState<SentinelItem[]>([
    { id: 'usr-1', name: 'Moussa Diop', city: 'Yopougon', points: 4200, rank: 'Sentinelle Or', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-2', name: 'Awa Koné', city: 'Cocody', points: 3850, rank: 'Sentinelle Élite', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-3', name: 'Koffi Mensah', city: 'Marcory', points: 2900, rank: 'Sentinelle Vétéran', badgeGranted: false, status: 'ACTIVE' },
    { id: 'usr-4', name: 'Fatou Bamba', city: 'Abobo', points: 5100, rank: 'Sentinelle Suprême', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-5', name: 'Samuel Yeboah', city: 'Plateau', points: 1950, rank: 'Sentinelle Active', badgeGranted: false, status: 'INACTIVE' }
  ]);

  useEffect(() => {
    setIncidents(getStoredIncidents());
  }, []);

  const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isUserLoggedIn = Boolean(firebaseUser || (isAuthenticated && user?.email));
  const isFounderAuthorized = isUserLoggedIn && (
    PublicationService.isFounder(currentUserEmail, firebaseUser || user) ||
    (user?.displayRole === 'COFOUNDER' && (user as any)?.revokedAt === undefined) ||
    ((user as any)?.isCoFounder === true && (user as any)?.revokedAt === undefined)
  );

  const addAuditLog = (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => {
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      action,
      category
    };
    setAuditLogs((prev) => [newLog, ...prev.slice(0, 19)]);
  };

  const triggerQuickAction = (msg: string) => {
    setQuickActionMsg(msg);
    setTimeout(() => setQuickActionMsg(null), 3500);
  };

  const { counts, markSeen, founderUid } = useFounderPendingCounts();

  // Quand le fondateur ouvre un module et que la liste s'affiche, les éléments affichés sont marqués "vus"
  useEffect(() => {
    if (!activeTab || !founderUid) return;
    const categoryMap: Record<string, string> = {
      finance: 'finance',
      sentinels: 'sentinels',
      moderation: 'moderation',
      emergency: 'emergency',
      services: 'services',
      support: 'feedback',
      feedback: 'feedback',
      business: 'business'
    };
    const cat = categoryMap[activeTab];
    if (cat && (counts as any)[cat] > 0) {
      const docIds = (counts as any)[`${cat}Docs`]?.map((d: any) => d.id) || [];
      if (docIds.length > 0) {
        markSeen(cat, docIds);
      }
    }
  }, [activeTab, counts, founderUid, markSeen]);

  const toggleCityVigilance = (cityId: string) => {
    const current = cityStatus[cityId] || 'normal';
    const nextStatus = current === 'normal' ? 'vigilance' : current === 'vigilance' ? 'crise' : 'normal';
    setCityStatus(prev => ({ ...prev, [cityId]: nextStatus }));
    
    const cityName = CITY_PRESETS.find(c => c.id === cityId)?.name || cityId;
    addAuditLog(`Statut de vigilance modifié pour ${cityName} -> ${nextStatus.toUpperCase()}`, 'system');
    triggerQuickAction(`Niveau de vigilance mis à jour pour ${cityName} : ${nextStatus.toUpperCase()}`);
  };

  const toggleGlobalCrisis = () => {
    const nextState = !globalCrisisMode;
    setGlobalCrisisMode(nextState);
    if (nextState) {
      // Code Rouge silencieux : aucune notification envoyée à personne.
      addAuditLog('ACTIVATION DU MODE DE CRISE GLOBALE ("CODE ROUGE")', 'security');
      triggerQuickAction('MODE DE CRISE GLOBALE ACTIVÉ SUR TOUT LE RÉSEAU !');
    } else {
      addAuditLog('Désactivation du mode de crise globale - Retour au niveau nominal', 'security');
      triggerQuickAction('Mode de crise globale désactivé. Retour à la normale.');
    }
  };

  const grantFounderBadgeToSentinel = (sentinelId: string, name: string) => {
    setSentinelsList(prev => prev.map(s => s.id === sentinelId ? { ...s, badgeGranted: true, points: s.points + 500 } : s));
    addAuditLog(`Médaille d'Or du Fondateur attribuée à ${name} (+500 pts)`, 'moderation');
    triggerQuickAction(`Médaille d'Or du Fondateur décernée à ${name} !`);
  };

  const handleVoteOnMap = async (id: string, voteType: 'confirm' | 'contest') => {
    const res = await voteIncident(id, voteType, auth?.currentUser?.uid || 'founder_admin');
    setIncidents(res.incidents);
    addAuditLog(`Vote fondateur (${voteType}) enregistré sur l'incident #${id}`, 'moderation');
    triggerQuickAction(`Vote ${voteType === 'confirm' ? 'de confirmation' : 'de contestation'} enregistré.`);
  };

  const handleCertifyIncident = async (id: string) => {
    const res = await voteIncident(id, 'confirm', auth?.currentUser?.uid || 'founder_admin');
    setIncidents(res.incidents);
    addAuditLog(`Certification de l'incident #${id} par le Fondateur`, 'moderation');
    triggerQuickAction(`Incident #${id} certifié avec succès.`);
  };

  const handleArchiveIncident = (id: string) => {
    const updated = incidents.filter(i => i.id !== id);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Archivage de l'incident #${id} par le Fondateur (sans pénalité)`, 'moderation');
    triggerQuickAction(`Incident #${id} archivé sans pénalité.`);
  };

  const handleRejectIncidentAsFalse = async (id: string) => {
    await markIncidentAsFalse(id).catch(err => console.warn('[markIncidentAsFalse Error]:', err));
    const updated = incidents.filter(i => i.id !== id);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Rejet souverain (Faux) de l'incident #${id} par le Fondateur (-15 pts)`, 'moderation');
    triggerQuickAction(`Incident #${id} marqué faux (-15 pts) et rejeté.`);
  };

  // ==========================================
  // 1. LOADING / RESOLVING AUTH STATE
  // ==========================================
  if (loading) {
    return <CredentialCheckScreen />;
  }

  // ==========================================
  // 2. UNAUTHORIZED / ACCESS DENIED SCREEN
  // ==========================================
  if (!isFounderAuthorized) {
    return (
      <AccessDeniedScreen
        isUserLoggedIn={isUserLoggedIn}
        currentUserEmail={currentUserEmail}
        SUPER_FOUNDER_EMAIL={SUPER_FOUNDER_EMAIL}
        signInWithGoogle={signInWithGoogle}
        signOutUser={signOutUser}
        onBack={onBack}
      />
    );
  }

  // ==========================================
  // 3. AUTHORIZED COMMAND CENTER (DIRECT ACCESS)
  // ==========================================
  const criticalIncidentsCount = incidents.filter(i => 
    (i.severity === 'critique' || i.severity === 'eleve') && 
    i.status !== 'RESOLVED' && 
    !isIncidentExpired(i)
  ).length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;
  const pendingSentinelsCount = sentinelsList.filter(s => !s.badgeGranted).length;

  if (appOnly) {
    return (
      <div className="w-full max-w-full h-full max-h-full bg-[#FAF7F0] dark:bg-[#050505] text-[#171513] dark:text-white flex flex-col overflow-hidden font-sans select-none selection:bg-[#D4AF37]/30 selection:text-[#D4AF37] touch-pan-y overscroll-x-none animate-in fade-in duration-300">
        {/* Minimal Regal Header Bar for App Only Mode (Back button moved to bottom of page) */}
        <header className="px-3.5 sm:px-5 py-2 bg-white dark:bg-gradient-to-r dark:from-[#06080E] dark:via-[#0B101B] dark:to-[#06080E] text-[#171513] dark:text-white border-b border-[#D4AF37]/45 flex items-center justify-between shrink-0 shadow-xs dark:shadow-[0_4px_20px_rgba(0,0,0,0.5)] relative z-10">
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37]/80 to-transparent" />
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1523] border border-[#D4AF37]/45 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] text-[#8A6A12] dark:text-[#D4AF37] font-mono font-bold tracking-widest uppercase">AfriSOS · Centre Fondateur</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <h1 className="text-xs sm:text-sm font-black font-serif tracking-wide text-[#171513] dark:text-white leading-tight">
                Aperçu & Contrôle de l'Application
              </h1>
            </div>
          </div>
        </header>

        {/* Work Area rendering AppPreviewControl */}
        <div className="flex-1 overflow-y-auto p-4 max-w-5xl mx-auto w-full pb-20 flex flex-col justify-between">
          <AppPreviewControl />

          {/* Bouton retour souverain tout en bas de la page : inutile et masqué sur l'adresse Fondateur séparée
              (on ne revient jamais vers l'application des utilisateurs depuis cette adresse). */}
          {!isFounderHostKnown() && (
            <div className="pt-8 pb-8 flex flex-col items-center justify-center border-t border-[#E5E0D5] dark:border-gray-800/80 mt-10">
              <button
                onClick={onBack}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-sm uppercase tracking-wider flex items-center gap-2.5 shadow-lg shadow-[#D4AF37]/20 transition-all active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5 text-black shrink-0" />
                <span>Retour à l'application AfriSOS</span>
              </button>
              <p className="text-[11px] font-mono text-[#57524D] dark:text-gray-400 mt-2">
                Quitter l'aperçu et revenir à l'espace citoyen
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="founder-center" className={`w-full max-w-full h-full max-h-full desktop:max-w-none desktop:mx-0 desktop:my-0 desktop:rounded-none desktop:border-0 desktop:shadow-none md:max-w-6xl mx-auto md:h-[94vh] md:my-auto md:rounded-3xl md:border md:border-[#D4AF37]/30 md:shadow-2xl ${founderTheme === 'dark' ? 'dark bg-[#050505] text-white' : 'light bg-[#FAF6F0] text-[#171513]'} flex flex-col relative overflow-hidden font-sans select-none selection:bg-[#D4AF37]/30 selection:text-[#D4AF37] touch-pan-y overscroll-x-none animate-in fade-in duration-300`}>
      
      {/* Background Decorative Aura */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-2xl h-[300px] bg-gradient-to-b from-[#D4AF37]/10 via-[#D4AF37]/5 to-transparent blur-3xl pointer-events-none" />

      {/* Alerte en direct souveraine (toast haut d'écran + carillon) */}
      <FounderLiveAlerts onNavigateTab={(tab) => setActiveTab(tab)} />

      {/* Top Regal Header Bar */}
      <FounderHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        criticalIncidentsCount={criticalIncidentsCount}
        globalCrisisMode={globalCrisisMode}
        toggleGlobalCrisis={toggleGlobalCrisis}
        founderTheme={founderTheme}
        toggleFounderTheme={toggleFounderTheme}
        onSignOut={() => {
          signOutUser(onBack);
        }}
        onBack={onBack}
        onOpenSecurity={onOpenSecurity || (() => setInternalSecurityModalOpen(true))}
        hideBackButton={activeTab === 'deployment'}
      />

      {/* Quick Action Alert Banner */}
      {quickActionMsg && (
        <div className="w-full bg-gradient-to-r from-[#20180B] via-[#D4AF37]/20 to-[#20180B] border-b border-[#D4AF37] py-1.5 px-4 text-[#D4AF37] text-xs font-bold flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-200">
          <Zap className="w-4 h-4 text-[#D4AF37] shrink-0 animate-bounce" />
          <span>{quickActionMsg}</span>
        </div>
      )}

      {/* MOBILE CATEGORIZED MODULES NAVIGATION BAR (< 900px ou < 600px) */}
      <div className="desktop:hidden shrink-0">
        <FounderModulesNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          criticalIncidentsCount={criticalIncidentsCount}
          pendingModerationCount={pendingModerationCount}
          pendingSentinelsCount={pendingSentinelsCount}
          onBack={onBack}
          onSignOut={() => {
            signOutUser(onBack);
          }}
        />
      </div>

      {/* MAIN WORKSPACE: SPLIT DESKTOP 2-COLUMN (INTERNAL SIDEBAR LEFT + WIDE WORKSPACE RIGHT) / MOBILE SINGLE COLUMN */}
      <div className="flex-1 w-full min-h-0 flex flex-col desktop:flex-row overflow-hidden relative">
        
        {/* Navigation interne latérale à gauche (mode PC uniquement) */}
        <FounderDesktopSidebarNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          criticalIncidentsCount={criticalIncidentsCount}
          pendingModerationCount={pendingModerationCount}
          pendingSentinelsCount={pendingSentinelsCount}
          className="hidden desktop:flex"
        />

        {/* Zone de contenu à droite (largeur étendue, grilles et tableaux élargis) */}
        <div className="flex-1 min-w-0 h-full overflow-hidden relative bg-[#FAF7F0] dark:bg-[#050505]">
        
        <ViewScrollContainer viewKey="founder-overview" isActive={activeTab === 'overview'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderOverview 
            incidents={incidents}
            cityStatus={cityStatus}
            toggleCityVigilance={toggleCityVigilance}
            toggleGlobalCrisis={toggleGlobalCrisis}
            globalCrisisMode={globalCrisisMode}
            onNavigateTab={(tab) => setActiveTab(tab)}
            sentinelsList={sentinelsList}
          />
        </ViewScrollContainer>
        {activeTab === 'overview' && <FounderLiveConnections />}

        <ViewScrollContainer viewKey="founder-command" isActive={activeTab === 'command'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <LiveCommandCenter 
            incidents={incidents}
            globalCrisisMode={globalCrisisMode}
          />
        </ViewScrollContainer>

        {/* SOUS-MODULE RAPHAËL AI : ONGLET 1 (MOTEUR) */}
        <ViewScrollContainer 
          viewKey="founder-engine" 
          isActive={activeTab === 'engine' && raphaelSubTab === 'engine'} 
          padding={false} 
          className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8 relative"
        >
          {/* Sous-onglets Raphaël AI (Android-first min-h-[44px] / min-h-[48px]) - Sticky top for permanent visibility */}
          <div className="sticky top-2 z-30 mb-6 p-1.5 rounded-2xl bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-xl border-2 border-[#D4AF37]/50 shadow-xl flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRaphaelSubTab('engine')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'engine'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>1. Moteur</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('dev')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'dev'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>2. Développement</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('ussd')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'ussd'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>3. Simulateur USSD</span>
            </button>
          </div>

          <RaphaelEngineCenter />
        </ViewScrollContainer>

        {/* SOUS-MODULE RAPHAËL AI : ONGLET 2 (DÉVELOPPEMENT) */}
        <ViewScrollContainer 
          viewKey="founder-engine-dev" 
          isActive={activeTab === 'engine' && raphaelSubTab === 'dev'} 
          padding={false} 
          className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8 relative"
        >
          {/* Sous-onglets Raphaël AI (Android-first min-h-[44px] / min-h-[48px]) - Sticky top for permanent visibility */}
          <div className="sticky top-2 z-30 mb-6 p-1.5 rounded-2xl bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-xl border-2 border-[#D4AF37]/50 shadow-xl flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRaphaelSubTab('engine')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'engine'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>1. Moteur</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('dev')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'dev'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>2. Développement</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('ussd')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'ussd'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>3. Simulateur USSD</span>
            </button>
          </div>

          <RaphaelDevCenter />
        </ViewScrollContainer>

        {/* SOUS-MODULE RAPHAËL AI : ONGLET 3 (SIMULATEUR USSD) */}
        <ViewScrollContainer 
          viewKey="founder-engine-ussd" 
          isActive={activeTab === 'engine' && raphaelSubTab === 'ussd'} 
          padding={false} 
          className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8 relative"
        >
          {/* Sous-onglets Raphaël AI (Android-first min-h-[44px] / min-h-[48px]) - Sticky top for permanent visibility */}
          <div className="sticky top-2 z-30 mb-6 p-1.5 rounded-2xl bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-xl border-2 border-[#D4AF37]/50 shadow-xl flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRaphaelSubTab('engine')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'engine'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>1. Moteur</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('dev')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'dev'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>2. Développement</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelSubTab('ussd')}
              className={`flex-1 min-h-[44px] sm:min-h-[48px] rounded-xl font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                raphaelSubTab === 'ussd'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>3. Simulateur USSD</span>
            </button>
          </div>

          <RaphaelUssdSimulator />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-services" isActive={activeTab === 'services'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderServicesCenter 
            currentUserEmail={currentUserEmail}
            triggerQuickAction={triggerQuickAction}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-deployment" isActive={activeTab === 'deployment'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderDeploymentCenter 
            initialCenterTab={initialDeploymentTab} 
            onBack={onBack}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-maintenance" isActive={activeTab === 'maintenance'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderMaintenanceCenter />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-territory" isActive={activeTab === 'territory'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderTerritoryCenter 
            user={user}
            onOpenMap={(node) => {
              setFocusedTerritoryNode(node || null);
              setActiveTab('map');
            }}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-emergency" isActive={activeTab === 'emergency'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <EmergencyCenter 
            incidents={incidents}
            setIncidents={setIncidents}
            addAuditLog={addAuditLog}
            triggerQuickAction={triggerQuickAction}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-sentinels" isActive={activeTab === 'sentinels'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <SentinelCenter 
            sentinelsList={sentinelsList}
            grantFounderBadgeToSentinel={grantFounderBadgeToSentinel}
            triggerQuickAction={triggerQuickAction}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-users" isActive={activeTab === 'users'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <UsersCenter triggerQuickAction={triggerQuickAction} />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-account-trash" isActive={activeTab === 'account-trash'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <AccountTrashCenter />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-publications" isActive={activeTab === 'founder-publications'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderPublicationsCenter founderUid={firebaseUser?.uid || user?.id} />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-family" isActive={activeTab === 'family'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FamilyCenter />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-administrators" isActive={activeTab === 'administrators'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <AdminManagementCenter 
            currentUser={{ 
              id: user.id || 'founder_primary', 
              name: user.name || 'Fondateur', 
              email: currentUserEmail, 
              isFounder: true 
            }} 
            triggerQuickAction={triggerQuickAction} 
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-moderation" isActive={activeTab === 'moderation'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <ModerationCenter 
            incidents={incidents}
            onCertifyIncident={handleCertifyIncident}
            onArchiveIncident={handleArchiveIncident}
            onRejectIncidentAsFalse={handleRejectIncidentAsFalse}
            triggerQuickAction={triggerQuickAction}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-intelligence" isActive={activeTab === 'intelligence'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <ErrorBoundary fallbackTitle="Intelligence Center Fondateur">
            <IntelligenceCenter />
          </ErrorBoundary>
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-map" isActive={activeTab === 'map'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderMapCenter 
            incidents={incidents}
            user={user}
            focusedTerritoryNode={focusedTerritoryNode}
            onVoteIncident={handleVoteOnMap}
            onShareIncident={() => {}}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-business" isActive={activeTab === 'business'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <BusinessCenter triggerQuickAction={triggerQuickAction} />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-gods-eye" isActive={activeTab === 'gods-eye'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <GodsEyeCenter />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-system" isActive={activeTab === 'system'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <SystemCenter 
            auditLogs={auditLogs}
            addAuditLog={addAuditLog}
            triggerQuickAction={triggerQuickAction}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-alerts" isActive={activeTab === 'alerts'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderAlertsCenter 
            incidents={incidents}
            globalCrisisMode={globalCrisisMode}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-broadcast" isActive={activeTab === 'broadcast'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <BroadcastCenter
            onSendBroadcast={(title, message, targetCity, type) => {
              addNotification({
                title: `👑 DÉCRET SOUVERAIN : ${title}`,
                message: message,
                type: type === 'alert' ? 'alert' : 'system',
                targetCity: targetCity
              });
              addAuditLog(`Décret souverain promulgué ("${title}")`, 'broadcast');
              setBroadcastSentSuccess(true);
              setQuickActionMsg(`Décret "${title}" promulgué avec succès !`);
              setTimeout(() => {
                setBroadcastSentSuccess(false);
                setQuickActionMsg(null);
              }, 4000);
            }}
            broadcastSentSuccess={broadcastSentSuccess}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-engagement-notifs" isActive={activeTab === 'engagement-notifs'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <EngagementNotifManager />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-mobility" isActive={activeTab === 'mobility'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <MobilityCenter incidents={incidents} />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-support" isActive={activeTab === 'support'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <SupportCenter 
            currentUser={user} 
            triggerQuickAction={triggerQuickAction} 
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-feedback" isActive={activeTab === 'feedback'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FeedbackCenter 
            currentUser={user} 
            triggerQuickAction={triggerQuickAction} 
            targetFeedbackId={targetFeedbackId}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-finance" isActive={activeTab === 'finance'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FinanceCenter 
            onAddAuditLog={addAuditLog} 
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-raphael-logs" isActive={activeTab === 'raphael-logs'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <RaphaelLogsCenter 
            triggerQuickAction={triggerQuickAction} 
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-poles" isActive={activeTab === 'poles'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderPolesView 
            incidents={incidents}
            sentinelsList={sentinelsList}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onBackToOverview={() => setActiveTab('overview')}
          />
        </ViewScrollContainer>

        <ViewScrollContainer viewKey="founder-trends" isActive={activeTab === 'trends'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <TrendsCenter 
            incidents={incidents}
            onAddAuditLog={addAuditLog}
          />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-faq-questions" isActive={activeTab === 'faq-questions'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FaqQuestionsManager onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-legal-texts" isActive={activeTab === 'legal-texts'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <LegalTextsManager onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-about-page" isActive={activeTab === 'about-page'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <AboutPageManager onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-receipts" isActive={activeTab === 'receipts'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <ReceiptsManager onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-languages" isActive={activeTab === 'languages'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <LanguageManagerCenter />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-home-studio" isActive={activeTab === 'home-studio'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <HomeStudioCenter />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-missing-persons" isActive={activeTab === 'missing-persons'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <MissingPersonsManager onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-lost-found" isActive={activeTab === 'lost-found'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <LostFoundView isFounderView onNotify={(msg) => triggerQuickAction(msg)} />
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-community-trust" isActive={activeTab === 'community-trust'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <CommunityTrustCenter />
          <div className="mt-6"><CampaignsCenter /></div>
          <div className="mt-6"><GamificationCenter /></div>
          <div className="mt-6"><StyleShopAdmin /></div>
          <div className="mt-6"><WheelAdmin /></div>
        </ViewScrollContainer>
        <ViewScrollContainer viewKey="founder-audio-studio" isActive={activeTab === 'audio-studio'} padding={false} className="w-full max-w-full desktop:max-w-none desktop:mx-0 p-3 sm:p-6 pb-24 desktop:pb-8">
          <FounderAudioStudioCenter
            onNotify={(msg) => triggerQuickAction(msg)}
            onOpenDeployment={() => setActiveTab('deployment')}
          />
        </ViewScrollContainer>

        </div>
      </div>

      {/* Engrenage : raccourcis maintenance / masquage, synchronisés avec le centre de déploiement */}
      <FounderModuleGear tab={activeTab} />

      {/* Security Modal (Passcode change & Biometrics) */}
      {!onOpenSecurity && (
        <FounderSecurityModal 
          isOpen={internalSecurityModalOpen} 
          onClose={() => setInternalSecurityModalOpen(false)} 
        />
      )}

    </div>
  );
};
