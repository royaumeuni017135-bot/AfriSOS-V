import React, { useState, useEffect } from 'react';
import { 
  Crown, 
  ShieldCheck, 
  ShieldAlert,
  Users, 
  BarChart3, 
  Server, 
  Radio, 
  AlertOctagon, 
  LogOut, 
  Zap, 
  Flame, 
  Globe, 
  Sparkles, 
  Briefcase, 
  ArrowLeft,
  MoreHorizontal,
  MapPin,
  Bell,
  X,
  Settings,
  Activity,
  Wallet as WalletIcon
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Incident } from '../../types';
import { getStoredIncidents, addNotification, voteIncident, saveIncidents } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/mockData';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';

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

const SUPER_FOUNDER_EMAILS = ['jhs.kmj7@gmail.com'];

interface FounderCenterProps {
  onBack: () => void;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  category: 'moderation' | 'broadcast' | 'system' | 'security';
}

export type FounderTab = 
  | 'overview' 
  | 'emergency' 
  | 'sentinels' 
  | 'users' 
  | 'moderation' 
  | 'intelligence' 
  | 'map' 
  | 'business' 
  | 'system' 
  | 'alerts' 
  | 'broadcast'
  | 'finance';

export const FounderCenter: React.FC<FounderCenterProps> = ({ onBack }) => {
  const { user, firebaseUser, signInWithGoogle, signOutUser, isAuthenticated } = useAuth();

  // Manual verification override state
  const [typedEmail, setTypedEmail] = useState('');
  const [manualVerified, setManualVerified] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<FounderTab>('overview');
  
  // Mobile Plus Menu state
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);

  // Incidents state
  const [incidents, setIncidents] = useState<Incident[]>([]);

  // City Vigilance Status State
  const [cityStatus, setCityStatus] = useState<Record<string, 'normal' | 'vigilance' | 'crise'>>({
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
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTargetCity, setBroadcastTargetCity] = useState('all');
  const [broadcastType, setBroadcastType] = useState<'alert' | 'system' | 'community'>('alert');
  const [broadcastSentSuccess, setBroadcastSentSuccess] = useState(false);

  // Quick Action Notification Banner
  const [quickActionMsg, setQuickActionMsg] = useState<string | null>(null);

  // Live Audit Logs Stream
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([
    {
      id: 'log-1',
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      action: 'Session du Trône 2.0 initialisée avec privilèges Fondateur Suprême',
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
  const [sentinelsList, setSentinelsList] = useState<Array<{
    id: string;
    name: string;
    city: string;
    points: number;
    rank: string;
    badgeGranted: boolean;
    status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  }>>([
    { id: 'usr-1', name: 'Moussa Diop', city: 'Dakar', points: 4200, rank: 'Sentinelle Or', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-2', name: 'Awa Koné', city: 'Abidjan', points: 3850, rank: 'Sentinelle Élite', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-3', name: 'Koffi Mensah', city: 'Lomé', points: 2900, rank: 'Sentinelle Vétéran', badgeGranted: false, status: 'ACTIVE' },
    { id: 'usr-4', name: 'Fatou Bamba', city: 'Cotonou', points: 5100, rank: 'Sentinelle Suprême', badgeGranted: true, status: 'ACTIVE' },
    { id: 'usr-5', name: 'Samuel Yeboah', city: 'Douala', points: 1950, rank: 'Sentinelle Active', badgeGranted: false, status: 'INACTIVE' }
  ]);

  useEffect(() => {
    setIncidents(getStoredIncidents());
  }, []);

  const currentUserEmail = (firebaseUser?.email || user.email || '').toLowerCase().trim();
  const isUserAuthenticated = Boolean(firebaseUser || (isAuthenticated && user.email));
  const isFounderAuthorized = isUserAuthenticated && (
    SUPER_FOUNDER_EMAILS.includes(currentUserEmail) ||
    manualVerified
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

  const handleVerifyManualEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    const cleaned = typedEmail.toLowerCase().trim();
    if (SUPER_FOUNDER_EMAILS.includes(cleaned)) {
      if (!isUserAuthenticated) {
        setAuthErr(`Authentification Google requise pour le compte ${cleaned}. Veuillez cliquer sur "CONTINUER AVEC GOOGLE".`);
        addAuditLog(`Tentative d'accès par clé sans session Google active pour: ${cleaned}`, 'security');
        return;
      }
      setManualVerified(true);
      addAuditLog(`Vérification d'accès manuelle validée pour ${cleaned}`, 'security');
    } else {
      setAuthErr(`L'adresse email "${typedEmail}" ne possède pas les privilèges Fondateur.`);
      addAuditLog(`Tentative d'accès non autorisée avec l'email: ${typedEmail}`, 'security');
    }
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastMessage) return;

    const targetLabel = broadcastTargetCity === 'all' 
      ? 'TOUTES LES VILLES' 
      : CITY_PRESETS.find(c => c.id === broadcastTargetCity)?.name.toUpperCase() || broadcastTargetCity;

    addNotification({
      title: `[DÉCRET DU FONDATEUR - ${targetLabel}] ${broadcastTitle}`,
      message: broadcastMessage,
      type: broadcastType,
      iconName: 'Crown'
    });

    setBroadcastSentSuccess(true);
    addAuditLog(`Décret promulgué à l'échelle (${targetLabel}) : "${broadcastTitle}"`, 'broadcast');
    triggerQuickAction(`Décret promulgué avec succès à la communauté !`);

    setBroadcastTitle('');
    setBroadcastMessage('');
    setTimeout(() => setBroadcastSentSuccess(false), 4000);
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
  // UNAUTHORIZED / LOCK SCREEN
  // ==========================================
  if (!isFounderAuthorized) {
    const isUserLoggedIn = Boolean(firebaseUser || user.email);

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
                ? "Ce centre est réservé exclusivement au Fondateur AfriSOS (jhs.kmj7@gmail.com)."
                : "Authentification fondateur requise."}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/70 border border-gray-800 text-left text-xs space-y-2">
            <div className="flex items-center justify-between text-gray-400 font-mono text-[11px]">
              <span>Session active :</span>
              <span className="font-bold text-white">{currentUserEmail || 'Non connecté'}</span>
            </div>
            <p className="text-[11px] text-gray-400 italic pt-1">
              Connexion officielle requise avec l'adresse du Fondateur (jhs.kmj7@gmail.com).
            </p>
          </div>

          {authErr && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/50 text-red-300 text-xs text-left font-semibold">
              {authErr}
            </div>
          )}

          <div className="space-y-3 pt-1">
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

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-gray-800" />
              <span className="flex-shrink mx-3 text-[10px] text-gray-500 uppercase font-mono tracking-wider">Vérification de Clé</span>
              <div className="flex-grow border-t border-gray-800" />
            </div>

            <form onSubmit={handleVerifyManualEmail} className="flex gap-2">
              <input
                type="email"
                placeholder="Email de contrôle du Fondateur..."
                value={typedEmail}
                onChange={(e) => setTypedEmail(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs hover:brightness-110 transition-all"
              >
                Vérifier
              </button>
            </form>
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
  // AUTHORIZED FOUNDER COMMAND CENTER WORKSPACE
  // ==========================================
  return (
    <div className="w-screen h-screen bg-[#04060B] light:bg-[#F5F1E6] text-white light:text-black flex flex-col overflow-hidden font-sans select-none selection:bg-[#D4AF37]/30 selection:text-[#D4AF37] animate-in fade-in duration-300">
      
      {/* Background Decorative Aura */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-gradient-to-b from-[#D4AF37]/10 via-[#D4AF37]/5 to-transparent blur-3xl pointer-events-none" />

      {/* Top Regal Header Bar */}
      <header className="w-full bg-gradient-to-r from-[#0C0F17] via-[#161B27] to-[#0C0F17] light:bg-[#FFFFFF] border-b border-[#D4AF37]/40 light:border-gray-300 px-3 sm:px-4 py-2.5 flex items-center justify-between shrink-0 shadow-[0_4px_20px_rgba(0,0,0,0.8)] z-30">
        <div className="flex items-center gap-2.5">
          <AfriSOSLogo variant="symbol" size="sm" />
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#2D220E] via-[#1C160B] to-[#0A0D14] border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.3)] shrink-0">
            <Crown className="w-4 h-4 text-[#D4AF37] animate-pulse" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xs sm:text-base font-black font-serif tracking-wide text-white uppercase flex items-center gap-1.5">
                THE THRONE
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] text-[8px] sm:text-[9px] font-mono font-extrabold uppercase">
                FOUNDER
              </span>
            </div>
            <p className="text-[9px] sm:text-[10px] text-emerald-400 font-mono font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>🟢 SYSTÈME OPÉRATIONNEL</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => setActiveTab('alerts')}
            className={`p-2 rounded-xl border text-xs flex items-center gap-1 transition-all relative ${
              activeTab === 'alerts'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-gray-900/80 text-gray-300 border-gray-700/60 hover:text-white'
            }`}
            title="Alertes Fondateur"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-bold text-[11px]">Alertes</span>
            {incidents.filter(i => i.severity === 'critique').length > 0 && (
              <span className="w-2 h-2 rounded-full bg-red-500 absolute -top-0.5 -right-0.5 animate-ping" />
            )}
          </button>

          <button
            onClick={toggleGlobalCrisis}
            className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-extrabold text-xs transition-all ${
              globalCrisisMode 
                ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
                : 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
          </button>

          <button
            onClick={async () => {
              await signOutUser();
              onBack();
            }}
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 font-bold text-xs flex items-center gap-1.5 transition-all"
            title="Déconnexion"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-bold">Déconnexion</span>
          </button>

          <button
            onClick={onBack}
            className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-110 text-black font-extrabold text-xs flex items-center gap-1 shadow-[0_0_15px_rgba(212,175,55,0.3)] transition-all active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-black" />
            <span className="hidden sm:inline font-black">← Retour à AfriSOS</span>
            <span className="sm:hidden font-black">← Retour</span>
          </button>
        </div>
      </header>

      {/* Quick Action Alert Banner */}
      {quickActionMsg && (
        <div className="w-full bg-gradient-to-r from-[#20180B] via-[#D4AF37]/20 to-[#20180B] border-b border-[#D4AF37] py-1.5 px-4 text-[#D4AF37] text-xs font-bold flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-200">
          <Zap className="w-4 h-4 text-[#D4AF37] shrink-0 animate-bounce" />
          <span>{quickActionMsg}</span>
        </div>
      )}

      {/* DESKTOP / TABLET HORIZONTAL NAVIGATION BAR (>= md) */}
      <div className="hidden md:flex w-full bg-[#080B12] border-b border-gray-800 px-3 py-2 shrink-0 overflow-x-auto no-scrollbar items-center justify-center gap-1.5">
        {[
          { id: 'overview', label: '👑 Vue', icon: BarChart3 },
          { id: 'emergency', label: '🚨 Incidents', icon: AlertOctagon },
          { id: 'sentinels', label: '🛰️ Sentinelles', icon: ShieldCheck },
          { id: 'users', label: '👥 Utilisateurs', icon: Users },
          { id: 'moderation', label: '🛡️ Modération', icon: ShieldAlert },
          { id: 'intelligence', label: '✨ Analytics', icon: Sparkles },
          { id: 'map', label: '🗺️ Carte', icon: Globe },
          { id: 'business', label: '💼 Business', icon: Briefcase },
          { id: 'system', label: '⚡ Système & Audit', icon: Server },
          { id: 'alerts', label: '🔔 Alertes', icon: Bell },
          { id: 'broadcast', label: '📢 Décrets', icon: Radio },
          { id: 'finance', label: '💰 Finances & Wallet', icon: WalletIcon }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-1.5 px-3 rounded-xl font-mono text-xs font-extrabold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                isActive 
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black shadow-[0_0_15px_rgba(212,175,55,0.4)] scale-[1.02]' 
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-black' : 'text-[#D4AF37]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* MAIN WORKSPACE VIEW AREA */}
      <main className="flex-1 w-full overflow-y-auto p-3 sm:p-6 space-y-6 max-w-7xl mx-auto scroll-smooth pb-20 md:pb-6">
        
        {activeTab === 'overview' && (
          <FounderOverview 
            incidents={incidents}
            cityStatus={cityStatus}
            toggleCityVigilance={toggleCityVigilance}
            toggleGlobalCrisis={toggleGlobalCrisis}
            globalCrisisMode={globalCrisisMode}
            onNavigateTab={(tab) => setActiveTab(tab as any)}
          />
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
          <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-b from-[#1A1A1A] via-[#121212] to-[#000000] border-2 border-[#D4AF37]/50 space-y-5 max-w-2xl mx-auto shadow-2xl animate-in fade-in duration-200">
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Radio className="w-6 h-6 animate-pulse" />
              <h2 className="text-base font-black text-white font-serif">
                Émetteur de Décrets et Alertes du Fondateur
              </h2>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              Promulguez des directives impériales ou des alertes d'urgence transmises instantanément à toutes les boîtes de réception de la communauté AfriSOS.
            </p>

            {broadcastSentSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Décret promulgué avec succès à travers tout le réseau !</span>
              </div>
            )}

            <form onSubmit={handleSendBroadcast} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-mono font-bold text-gray-300">Titre du Décret / Alerte</label>
                <input
                  type="text"
                  placeholder="Ex: Alerte de Sécurité Majeure - Abidjan"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-gray-300">Ville Cible</label>
                  <select
                    value={broadcastTargetCity}
                    onChange={(e) => setBroadcastTargetCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white focus:border-[#D4AF37] focus:outline-none font-mono"
                  >
                    <option value="all">🌍 Toutes les Villes (Réseau Global)</option>
                    {CITY_PRESETS.map((c) => (
                      <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-bold text-gray-300">Type de Directive</label>
                  <select
                    value={broadcastType}
                    onChange={(e) => setBroadcastType(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white focus:border-[#D4AF37] focus:outline-none font-mono"
                  >
                    <option value="alert">🚨 Alerte Critique</option>
                    <option value="system">⚡ Note Système</option>
                    <option value="community">🛡️ Communauté</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono font-bold text-gray-300">Message Officiel</label>
                <textarea
                  rows={4}
                  placeholder="Saisissez le texte officiel du décret..."
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none resize-none"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-xl hover:brightness-110 active:scale-[0.99] transition-all"
              >
                <Radio className="w-4 h-4" />
                <span>Promulguer le Décret Souverain</span>
              </button>
            </form>
          </div>
        )}

        {activeTab === 'finance' && (
          <FinanceCenter onAddAuditLog={addAuditLog} />
        )}

      </main>

      {/* MOBILE ANDROID-FIRST FIXED BOTTOM NAVIGATION BAR (< md) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#080B12]/95 backdrop-blur-lg border-t border-[#D4AF37]/30 px-2 py-2 flex items-center justify-around shadow-[0_-5px_20px_rgba(0,0,0,0.8)]">
        
        {/* 1. Vue (Overview) */}
        <button
          onClick={() => {
            setActiveTab('overview');
            setIsPlusMenuOpen(false);
          }}
          className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all ${
            activeTab === 'overview' && !isPlusMenuOpen
              ? 'text-[#D4AF37] font-extrabold scale-105'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Crown className="w-5 h-5" />
          <span className="text-[10px] font-mono">Vue</span>
        </button>

        {/* 2. Incidents */}
        <button
          onClick={() => {
            setActiveTab('emergency');
            setIsPlusMenuOpen(false);
          }}
          className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all ${
            activeTab === 'emergency' && !isPlusMenuOpen
              ? 'text-[#D4AF37] font-extrabold scale-105'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <AlertOctagon className="w-5 h-5" />
          <span className="text-[10px] font-mono">Incidents</span>
        </button>

        {/* 3. Sentinelles */}
        <button
          onClick={() => {
            setActiveTab('sentinels');
            setIsPlusMenuOpen(false);
          }}
          className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all ${
            activeTab === 'sentinels' && !isPlusMenuOpen
              ? 'text-[#D4AF37] font-extrabold scale-105'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <ShieldCheck className="w-5 h-5" />
          <span className="text-[10px] font-mono">Sentinelles</span>
        </button>

        {/* 4. Utilisateurs */}
        <button
          onClick={() => {
            setActiveTab('users');
            setIsPlusMenuOpen(false);
          }}
          className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all ${
            activeTab === 'users' && !isPlusMenuOpen
              ? 'text-[#D4AF37] font-extrabold scale-105'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px] font-mono">Utilisateurs</span>
        </button>

        {/* 5. Plus */}
        <button
          onClick={() => setIsPlusMenuOpen(!isPlusMenuOpen)}
          className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all ${
            isPlusMenuOpen || !['overview', 'emergency', 'sentinels', 'users'].includes(activeTab)
              ? 'text-[#D4AF37] font-extrabold scale-105'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-mono">Plus</span>
        </button>

      </div>

      {/* MOBILE "PLUS" BOTTOM SHEET DRAWER MODAL */}
      {isPlusMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col justify-end animate-in fade-in">
          <div 
            onClick={() => setIsPlusMenuOpen(false)} 
            className="flex-1" 
          />
          
          <div className="bg-[#0C0F17] border-t-2 border-[#D4AF37] rounded-t-3xl p-5 space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-sm font-black font-serif text-white uppercase">
                  THE THRONE — Modules Complémentaires
                </h3>
              </div>
              <button
                onClick={() => setIsPlusMenuOpen(false)}
                className="p-1.5 rounded-xl bg-gray-900 border border-gray-800 text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'intelligence', label: 'Analytics & IA', icon: Sparkles, desc: 'Intelligence prédictive' },
                { id: 'moderation', label: 'Modération', icon: ShieldAlert, desc: 'Signalements litigieux' },
                { id: 'system', label: 'Santé & Audit', icon: Server, desc: 'Nœuds DB & Logs' },
                { id: 'business', label: 'Business (FCFA)', icon: Briefcase, desc: 'Pro & Partenaires' },
                { id: 'map', label: 'Carte en Direct', icon: Globe, desc: 'Géolocalisation' },
                { id: 'broadcast', label: 'Décrets', icon: Radio, desc: 'Alertes globales' },
                { id: 'alerts', label: 'Alertes', icon: Bell, desc: 'Événements critiques' }
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id as any);
                      setIsPlusMenuOpen(false);
                    }}
                    className={`p-3 rounded-2xl border text-left space-y-1 transition-all ${
                      activeTab === item.id 
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white' 
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#D4AF37]" />
                      <span className="font-extrabold text-xs">{item.label}</span>
                    </div>
                    <span className="text-[10px] text-gray-400 block font-mono">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
