import React, { useState, useEffect } from 'react';
import { Crown, ShieldAlert, Zap, ArrowLeft, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Incident } from '../../types';
import { getStoredIncidents, addNotification, voteIncident, saveIncidents } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/mockData';

import { FounderTab, AuditLog, SentinelItem, CityStatusMap } from './founderTypes';
import { FounderHeader } from './FounderHeader';
import { FounderModulesNav } from './FounderModules';

import { FounderOverview } from './FounderOverview';
import { SentinelCenter } from './SentinelCenter';
import { UsersCenter } from './UsersCenter';
import { BusinessCenter } from './BusinessCenter';
import { EmergencyCenter } from './EmergencyCenter';
import { ModerationCenter } from './ModerationCenter';
import { IntelligenceCenter } from './IntelligenceCenter';
import { SystemCenter } from './SystemCenter';
import { FounderMapCenter } from './FounderMapCenter';
import { FounderAlertsCenter } from './FounderAlertsCenter';
import { FinanceCenter } from './FinanceCenter';
import { BroadcastCenter } from './BroadcastCenter';
import { MobilityCenter } from './MobilityCenter';
import { SupportCenter } from './SupportCenter';
import { AdminManagementCenter } from './AdminManagementCenter';
import { FounderDeploymentCenter } from './FounderDeploymentCenter';

const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

interface FounderCenterProps {
  onBack: () => void;
}

export const FounderCenter: React.FC<FounderCenterProps> = ({ onBack }) => {
  const { user, firebaseUser, loading, signInWithGoogle, signOutUser, isAuthenticated } = useAuth();

  // Active Tab
  const [activeTab, setActiveTab] = useState<FounderTab>('overview');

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

  // Broadcast Form State
  const [broadcastSentSuccess, setBroadcastSentSuccess] = useState(false);

  // Quick Action Notification Banner
  const [quickActionMsg, setQuickActionMsg] = useState<string | null>(null);

  // Live Audit Logs Stream
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([
    {
      id: 'log-1',
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      action: 'Session du Trône initialisée avec privilèges Fondateur Suprême (jhs.kmj7@gmail.com)',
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
  const isFounderAuthorized = isUserLoggedIn && currentUserEmail === SUPER_FOUNDER_EMAIL;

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
      addNotification({
        title: `🚨 ALERTE ROUGE - DÉCRET DU FONDATEUR`,
        message: `Le Fondateur Suprême a activé le mode de Crise Régionale. Toutes les Sentinelles sont priées de rester en haute vigilance.`,
        type: 'alert',
        iconName: 'AlertOctagon'
      });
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

  const handleVoteOnMap = (id: string, voteType: 'confirm' | 'contest') => {
    const res = voteIncident(id, voteType);
    setIncidents(res.incidents);
    addAuditLog(`Vote fondateur (${voteType}) enregistré sur l'incident #${id}`, 'moderation');
    triggerQuickAction(`Vote ${voteType === 'confirm' ? 'de confirmation' : 'de contestation'} enregistré.`);
  };

  const handleCertifyIncident = (id: string) => {
    const res = voteIncident(id, 'confirm');
    setIncidents(res.incidents);
    addAuditLog(`Certification de l'incident #${id} par le Fondateur`, 'moderation');
    triggerQuickAction(`Incident #${id} certifié avec succès.`);
  };

  const handleArchiveIncident = (id: string) => {
    const updated = incidents.filter(i => i.id !== id);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Archivage de l'incident #${id} par le Fondateur`, 'moderation');
    triggerQuickAction(`Incident #${id} archivé.`);
  };

  // ==========================================
  // 1. LOADING / RESOLVING AUTH STATE
  // ==========================================
  if (loading) {
    return (
      <div className="w-screen h-screen flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans">
        <div className="flex flex-col items-center gap-4 animate-in fade-in duration-300">
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_30px_rgba(212,175,55,0.4)]">
            <Crown className="w-8 h-8 text-[#D4AF37] animate-pulse" />
          </div>
          <div className="flex items-center gap-2 text-sm font-mono text-gray-300 font-bold">
            <Loader2 className="w-4 h-4 text-[#D4AF37] animate-spin" />
            <span>Vérification de l'accréditation souveraine...</span>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 2. UNAUTHORIZED / ACCESS DENIED SCREEN
  // ==========================================
  if (!isFounderAuthorized) {
    return (
      <div className="w-screen h-screen flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans overflow-y-auto selection:bg-[#D4AF37]/30">
        <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#D4AF37]/10 via-[#030509]/90 to-[#030509] pointer-events-none" />

        <div className="w-full max-w-lg p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#1C160B] via-[#111722] to-[#080B12] border-2 border-[#D4AF37] shadow-[0_0_50px_rgba(212,175,55,0.25)] text-center space-y-6 relative overflow-hidden z-10 animate-in fade-in duration-300">
          
          <div className="relative inline-block">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.4)]">
              {isUserLoggedIn ? (
                <ShieldAlert className="w-10 h-10 text-red-500 animate-bounce" />
              ) : (
                <Crown className="w-10 h-10 text-[#D4AF37] animate-pulse" />
              )}
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-black font-mono font-black text-[9px] tracking-widest uppercase shadow">
              {isUserLoggedIn ? 'INTERDIT' : 'SÉCURISÉ'}
            </span>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-mono font-black tracking-widest text-[#D4AF37] uppercase bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
              Centre de contrôle AfriSOS
            </span>
            <h1 className="text-2xl sm:text-3xl font-black font-serif text-white tracking-wide">
              {isUserLoggedIn ? '⛔ ACCÈS REFUSÉ' : '🔐 THE THRONE'}
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed max-w-sm mx-auto font-medium">
              {isUserLoggedIn 
                ? `Ce centre est réservé exclusivement au Fondateur AfriSOS (${SUPER_FOUNDER_EMAIL}).`
                : `Authentification requise avec le compte Fondateur officiel (${SUPER_FOUNDER_EMAIL}).`}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/70 border border-gray-800 text-left text-xs space-y-2">
            <div className="flex items-center justify-between text-gray-400 font-mono text-[11px]">
              <span>Session active :</span>
              <span className={`font-bold ${isUserLoggedIn ? 'text-amber-400' : 'text-gray-400'}`}>
                {currentUserEmail || 'Non connecté'}
              </span>
            </div>
            <p className="text-[11px] text-gray-400 italic pt-1">
              Connexion Firebase officielle requise avec l'adresse du Fondateur ({SUPER_FOUNDER_EMAIL}).
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {!isUserLoggedIn ? (
              <button
                onClick={signInWithGoogle}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-white via-gray-100 to-white hover:opacity-95 text-gray-900 font-black text-xs flex items-center justify-center gap-2.5 shadow-xl transition-all active:scale-[0.99]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>CONTINUER AVEC GOOGLE</span>
              </button>
            ) : (
              <button
                onClick={async () => {
                  await signOutUser();
                  await signInWithGoogle();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-xl hover:brightness-110 transition-all active:scale-[0.99]"
              >
                <LogOut className="w-4 h-4" />
                <span>SE CONNECTER AVEC LE COMPTE FONDATEUR</span>
              </button>
            )}
          </div>

          <button
            onClick={onBack}
            className="text-xs text-gray-400 hover:text-white flex items-center justify-center gap-1.5 mx-auto pt-2 group transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Quitter et retourner à l'application citoyenne</span>
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. AUTHORIZED COMMAND CENTER (DIRECT ACCESS)
  // ==========================================
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;
  const pendingSentinelsCount = sentinelsList.filter(s => !s.badgeGranted).length;

  return (
    <div className="w-screen h-screen bg-[#050505] light:bg-[#FAF7F0] text-white light:text-[#171513] flex flex-col overflow-hidden font-sans select-none selection:bg-[#D4AF37]/30 selection:text-[#D4AF37] animate-in fade-in duration-300">
      
      {/* Background Decorative Aura */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-gradient-to-b from-[#D4AF37]/10 via-[#D4AF37]/5 to-transparent blur-3xl pointer-events-none" />

      {/* Top Regal Header Bar */}
      <FounderHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        criticalIncidentsCount={criticalIncidentsCount}
        globalCrisisMode={globalCrisisMode}
        toggleGlobalCrisis={toggleGlobalCrisis}
        onSignOut={async () => {
          await signOutUser();
          onBack();
        }}
        onBack={onBack}
      />

      {/* Quick Action Alert Banner */}
      {quickActionMsg && (
        <div className="w-full bg-gradient-to-r from-[#20180B] via-[#D4AF37]/20 to-[#20180B] border-b border-[#D4AF37] py-1.5 px-4 text-[#D4AF37] text-xs font-bold flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-200">
          <Zap className="w-4 h-4 text-[#D4AF37] shrink-0 animate-bounce" />
          <span>{quickActionMsg}</span>
        </div>
      )}

      {/* CATEGORIZED MODULES NAVIGATION BAR */}
      <FounderModulesNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        criticalIncidentsCount={criticalIncidentsCount}
        pendingModerationCount={pendingModerationCount}
        pendingSentinelsCount={pendingSentinelsCount}
      />

      {/* MAIN WORKSPACE VIEW AREA */}
      <main className="flex-1 w-full overflow-y-auto p-3 sm:p-6 space-y-6 max-w-7xl mx-auto scroll-smooth pb-20 md:pb-6">
        
        {activeTab === 'overview' && (
          <FounderOverview 
            incidents={incidents}
            cityStatus={cityStatus}
            toggleCityVigilance={toggleCityVigilance}
            toggleGlobalCrisis={toggleGlobalCrisis}
            globalCrisisMode={globalCrisisMode}
            onNavigateTab={(tab) => setActiveTab(tab)}
            sentinelsList={sentinelsList}
          />
        )}

        {activeTab === 'deployment' && (
          <FounderDeploymentCenter />
        )}

        {activeTab === 'emergency' && (
          <EmergencyCenter 
            incidents={incidents}
            setIncidents={setIncidents}
            addAuditLog={addAuditLog}
            triggerQuickAction={triggerQuickAction}
          />
        )}

        {activeTab === 'sentinels' && (
          <SentinelCenter 
            sentinelsList={sentinelsList}
            grantFounderBadgeToSentinel={grantFounderBadgeToSentinel}
            triggerQuickAction={triggerQuickAction}
          />
        )}

        {activeTab === 'users' && (
          <UsersCenter triggerQuickAction={triggerQuickAction} />
        )}

        {activeTab === 'administrators' && (
          <AdminManagementCenter 
            currentUser={{ 
              id: user.id || 'founder_primary', 
              name: user.name || 'Fondateur', 
              email: currentUserEmail, 
              isFounder: true 
            }} 
            triggerQuickAction={triggerQuickAction} 
          />
        )}

        {activeTab === 'moderation' && (
          <ModerationCenter 
            incidents={incidents}
            onCertifyIncident={handleCertifyIncident}
            onArchiveIncident={handleArchiveIncident}
            triggerQuickAction={triggerQuickAction}
          />
        )}

        {activeTab === 'intelligence' && (
          <IntelligenceCenter />
        )}

        {activeTab === 'map' && (
          <FounderMapCenter 
            incidents={incidents}
            onVoteIncident={handleVoteOnMap}
            onShareIncident={() => {}}
          />
        )}

        {activeTab === 'business' && (
          <BusinessCenter triggerQuickAction={triggerQuickAction} />
        )}

        {activeTab === 'system' && (
          <SystemCenter 
            auditLogs={auditLogs}
            addAuditLog={addAuditLog}
            triggerQuickAction={triggerQuickAction}
          />
        )}

        {activeTab === 'alerts' && (
          <FounderAlertsCenter 
            incidents={incidents}
            globalCrisisMode={globalCrisisMode}
          />
        )}

        {activeTab === 'broadcast' && (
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
        )}

        {activeTab === 'finance' && (
          <FinanceCenter onAddAuditLog={addAuditLog} />
        )}

        {activeTab === 'mobility' && (
          <MobilityCenter incidents={incidents} />
        )}

        {activeTab === 'support' && (
          <SupportCenter 
            currentUser={user} 
            triggerQuickAction={triggerQuickAction} 
          />
        )}

      </main>

    </div>
  );
};
