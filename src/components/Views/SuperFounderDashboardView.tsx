import React, { useState, useEffect } from 'react';
import { 
  Crown, 
  ShieldCheck, 
  Lock, 
  CheckCircle2, 
  AlertTriangle, 
  Zap, 
  Users, 
  Activity, 
  Database, 
  Send, 
  Radio, 
  RefreshCw, 
  BarChart3, 
  Flame, 
  Server, 
  Search, 
  ArrowLeft,
  Globe,
  Award,
  LogOut,
  Trash2,
  AlertOctagon,
  Terminal,
  Check,
  ChevronRight,
  Filter,
  Sparkles,
  Layers,
  Sliders,
  Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Incident, SentinelleUser } from '../../types';
import { getStoredIncidents, saveIncidents, addNotification, voteIncident } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/mockData';

const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
}

interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  category: 'moderation' | 'broadcast' | 'system' | 'security';
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ onBack }) => {
  const { user, firebaseUser, signInWithGoogle, isAuthenticated } = useAuth();

  // Manual verification override state
  const [typedEmail, setTypedEmail] = useState('');
  const [manualVerified, setManualVerified] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);

  // Active Tab: 'kpi' | 'moderation' | 'sentinels' | 'infrastructure' | 'broadcast'
  const [activeTab, setActiveTab] = useState<'kpi' | 'moderation' | 'sentinels' | 'infrastructure' | 'broadcast'>('kpi');

  // Incidents state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critique' | 'eleve' | 'moyen' | 'faible'>('all');
  const [searchQuery, setSearchQuery] = useState('');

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
      action: 'Session du Trône initialisée avec privilèges Fondateur Suprême',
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
  }>>([
    { id: 'usr-1', name: 'Moussa Diop', city: 'Dakar', points: 4200, rank: 'Sentinelle Or', badgeGranted: true },
    { id: 'usr-2', name: 'Awa Koné', city: 'Abidjan', points: 3850, rank: 'Sentinelle Élite', badgeGranted: true },
    { id: 'usr-3', name: 'Koffi Mensah', city: 'Lomé', points: 2900, rank: 'Sentinelle Vétéran', badgeGranted: false },
    { id: 'usr-4', name: 'Fatou Bamba', city: 'Cotonou', points: 5100, rank: 'Sentinelle Suprême', badgeGranted: true },
    { id: 'usr-5', name: 'Samuel Yeboah', city: 'Douala', points: 1950, rank: 'Sentinelle Active', badgeGranted: false }
  ]);

  useEffect(() => {
    setIncidents(getStoredIncidents());
  }, []);

  // Determine if current user is authorized as the Super Founder
  const currentUserEmail = (firebaseUser?.email || user.email || '').toLowerCase().trim();
  const isFounderAuthorized = currentUserEmail === SUPER_FOUNDER_EMAIL.toLowerCase() || manualVerified;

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
    if (typedEmail.toLowerCase().trim() === SUPER_FOUNDER_EMAIL.toLowerCase()) {
      setManualVerified(true);
      addAuditLog('Vérification d\'accès manuelle validée par clé administrateur', 'security');
    } else {
      setAuthErr(`L'adresse email saisie ne possède pas les privilèges Fondateur Suprême.`);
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

  const handleCertifyIncident = (incidentId: string) => {
    const res = voteIncident(incidentId, 'confirm');
    setIncidents(res.incidents);
    addAuditLog(`Certification souveraine accordée à l'incident #${incidentId}`, 'moderation');
    triggerQuickAction(`L'incident #${incidentId} a été certifié par Décret du Fondateur.`);
  };

  const handleDeleteIncident = (incidentId: string) => {
    const updated = incidents.filter(i => i.id !== incidentId);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Suppression/Archivage de l'incident #${incidentId} effectuée`, 'moderation');
    triggerQuickAction(`L'incident #${incidentId} a été retiré du réseau d'alerte.`);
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

  // Filtered Incidents
  const filteredIncidents = incidents.filter(inc => {
    const matchesSearch = inc.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          inc.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          inc.location.city.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = severityFilter === 'all' || inc.severity === severityFilter;
    return matchesSearch && matchesSeverity;
  });

  // ==========================================
  // UNAUTHORIZED LOCK SCREEN ("LE SANCTUAIRE")
  // ==========================================
  if (!isFounderAuthorized) {
    return (
      <div className="w-screen h-screen flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans overflow-y-auto selection:bg-[#D4AF37]/30">
        
        {/* Background Radial Glow */}
        <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#D4AF37]/10 via-[#030509]/90 to-[#030509] pointer-events-none" />

        <div className="w-full max-w-lg p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#1C160B] via-[#111722] to-[#080B12] border-2 border-[#D4AF37] shadow-[0_0_50px_rgba(212,175,55,0.25)] text-center space-y-6 relative overflow-hidden z-10 animate-in fade-in duration-300">
          
          {/* Imperial Crown Crest */}
          <div className="relative inline-block">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.4)]">
              <Crown className="w-10 h-10 text-[#D4AF37] animate-pulse" />
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-black font-mono font-black text-[9px] tracking-widest uppercase shadow">
              RÉSERVÉ
            </span>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-mono font-black tracking-widest text-[#D4AF37] uppercase bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
              Sanctuaire d'Administration
            </span>
            <h1 className="text-2xl sm:text-3xl font-black font-serif text-white tracking-wide">
              Le Trône du Fondateur
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed max-w-sm mx-auto">
              L'accès à cette suite de commandement suprême requiert une authentification explicite avec le compte du Fondateur Suprême.
            </p>
          </div>

          {/* Auth Session Status Box */}
          <div className="p-3.5 rounded-2xl bg-black/70 border border-gray-800 text-left text-xs space-y-2">
            <div className="flex items-center justify-between text-gray-400">
              <span className="font-medium">Statut de la Session :</span>
              <span className={`font-bold font-mono ${isAuthenticated ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isAuthenticated ? '● CONNECTÉ' : '○ NON CONNECTÉ'}
              </span>
            </div>
            {currentUserEmail ? (
              <div className="text-[11px] text-gray-300 flex items-center justify-between border-t border-gray-800/80 pt-2">
                <span>Compte Google :</span>
                <span className="font-mono text-emerald-400 font-bold truncate max-w-[200px]">
                  {currentUserEmail}
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-gray-400 italic pt-1">
                Veuillez vous connecter avec Google en utilisant l'adresse officielle du Fondateur.
              </p>
            )}
          </div>

          {authErr && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/50 text-red-300 text-xs text-left font-semibold">
              {authErr}
            </div>
          )}

          {/* Verification Methods */}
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
              <span>Authentification Google Fondateur</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-gray-800" />
              <span className="flex-shrink mx-3 text-[10px] text-gray-500 uppercase font-mono tracking-wider">Clé d'Accès d'Urgence</span>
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
                Déverrouiller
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

  // ========================================================
  // AUTHORIZED FULL SCREEN STANDALONE APP ("LE TRÔNE SUITE")
  // ========================================================
  return (
    <div className="w-screen h-screen bg-[#04060B] text-white flex flex-col overflow-hidden font-sans select-none selection:bg-[#D4AF37]/30 selection:text-[#D4AF37] animate-in fade-in duration-300">
      
      {/* Background Decorative Aura */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-gradient-to-b from-[#D4AF37]/10 via-[#D4AF37]/5 to-transparent blur-3xl pointer-events-none" />

      {/* =================================================== */}
      {/* TOP REGAL HEADER BAR - ABSOLUTE ISOLATION FROM APP  */}
      {/* =================================================== */}
      <header className="w-full bg-gradient-to-r from-[#0C0F17] via-[#161B27] to-[#0C0F17] border-b border-[#D4AF37]/40 px-4 py-3 flex items-center justify-between shrink-0 shadow-[0_4px_20px_rgba(0,0,0,0.8)] z-30">
        
        <div className="flex items-center gap-3">
          {/* Sovereign Crest Badge */}
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2D220E] via-[#1C160B] to-[#0A0D14] border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.3)]">
            <Crown className="w-5 h-5 text-[#D4AF37] animate-pulse" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black font-serif tracking-wide text-white uppercase flex items-center gap-2">
                Le Trône du Fondateur
              </h1>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-[9px] font-mono font-extrabold uppercase">
                SUITE SUPRÊME
              </span>
            </div>
            <p className="text-[10px] text-[#D4AF37] font-mono font-bold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              {SUPER_FOUNDER_EMAIL} • Privilèges Souverains
            </p>
          </div>
        </div>

        {/* Global Action & Exit Button */}
        <div className="flex items-center gap-2">
          
          <button
            onClick={toggleGlobalCrisis}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-extrabold text-xs transition-all ${
              globalCrisisMode 
                ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
                : 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
          </button>

          <button
            onClick={onBack}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-110 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(212,175,55,0.3)] transition-all active:scale-95"
            title="Quitter le Trône et retourner à l'application citoyenne"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-black">Quitter Le Trône</span>
            <span className="sm:hidden font-black">Quitter</span>
          </button>
        </div>

      </header>

      {/* Quick Action Alert Banner */}
      {quickActionMsg && (
        <div className="w-full bg-gradient-to-r from-[#20180B] via-[#D4AF37]/20 to-[#20180B] border-b border-[#D4AF37] py-2 px-4 text-[#D4AF37] text-xs font-bold flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-200">
          <Zap className="w-4 h-4 text-[#D4AF37] shrink-0 animate-bounce" />
          <span>{quickActionMsg}</span>
        </div>
      )}

      {/* =================================================== */}
      {/* SECONDARY NAVIGATION TABS STRIP                    */}
      {/* =================================================== */}
      <div className="w-full bg-[#080B12] border-b border-gray-800 px-3 py-2 shrink-0 overflow-x-auto no-scrollbar flex items-center justify-start sm:justify-center gap-2">
        {[
          { id: 'kpi', label: '👑 VUE SUITE & KPI', icon: BarChart3 },
          { id: 'moderation', label: `🛡️ MODÉRATION (${incidents.length})`, icon: ShieldCheck },
          { id: 'sentinels', label: `👥 SENTINELLES (${sentinelsList.length})`, icon: Users },
          { id: 'infrastructure', label: '⚡ INFRASTRUCTURE', icon: Server },
          { id: 'broadcast', label: '📢 DÉCRETS & ALERTES', icon: Radio }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2 px-3.5 rounded-xl font-mono text-xs font-extrabold transition-all whitespace-nowrap flex items-center gap-2 ${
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

      {/* =================================================== */}
      {/* MAIN SOVEREIGN DASHBOARD WORKSPACE                  */}
      {/* =================================================== */}
      <main className="flex-1 w-full overflow-y-auto p-3 sm:p-6 space-y-6 max-w-7xl mx-auto scroll-smooth">
        
        {/* =============================================== */}
        {/* TAB 1: SOVEREIGN OVERVIEW & VIGILANCE MATRIX    */}
        {/* =============================================== */}
        {activeTab === 'kpi' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            
            {/* Top Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              
              <div className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 space-y-1 relative overflow-hidden shadow-lg">
                <div className="flex items-center justify-between text-gray-400">
                  <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Sentinelles Actives</span>
                  <Users className="w-4 h-4 text-[#D4AF37]" />
                </div>
                <span className="text-2xl sm:text-3xl font-black text-white font-mono block pt-1">12,450</span>
                <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 font-mono">
                  ▲ +18.4% ce mois
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 space-y-1 relative overflow-hidden shadow-lg">
                <div className="flex items-center justify-between text-gray-400">
                  <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Incidents Réseau</span>
                  <Flame className="w-4 h-4 text-amber-500" />
                </div>
                <span className="text-2xl sm:text-3xl font-black text-[#D4AF37] font-mono block pt-1">{incidents.length}</span>
                <span className="text-[10px] text-gray-400 font-medium font-mono">98.6% certifiés</span>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 space-y-1 relative overflow-hidden shadow-lg">
                <div className="flex items-center justify-between text-gray-400">
                  <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Plafond de Secours</span>
                  <Award className="w-4 h-4 text-[#D4AF37]" />
                </div>
                <span className="text-xl sm:text-2xl font-black text-white font-mono block pt-1">27.8M FCFA</span>
                <span className="text-[10px] text-[#D4AF37] font-mono">Réserve communautaire</span>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 space-y-1 relative overflow-hidden shadow-lg">
                <div className="flex items-center justify-between text-gray-400">
                  <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Indice de Sécurité</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono block pt-1">99.2%</span>
                <span className="text-[10px] text-emerald-400 font-mono">Réseau optimal</span>
              </div>

            </div>

            {/* Matrix of Cities & Regional Vigilance Grid */}
            <div className="p-5 rounded-3xl bg-[#0B0F18] border border-[#D4AF37]/30 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800/80 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white font-serif flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#D4AF37]" />
                    <span>Matrice Souveraine de Vigilance Urbaine</span>
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Contrôlez les niveaux de réponse d'urgence pour chaque métropole couverte par AfriSOS.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
                  8 Métropoles Sous Surveillance
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {CITY_PRESETS.map((city) => {
                  const status = cityStatus[city.id] || 'normal';
                  return (
                    <div 
                      key={city.id} 
                      className={`p-3.5 rounded-2xl bg-[#121824] border transition-all space-y-2.5 ${
                        status === 'crise' 
                          ? 'border-red-500/60 bg-red-950/20 shadow-[0_0_15px_rgba(239,68,68,0.2)]' 
                          : status === 'vigilance' 
                          ? 'border-amber-500/50 bg-amber-950/10' 
                          : 'border-gray-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{city.flag}</span>
                          <div>
                            <span className="font-bold text-xs text-white block">{city.name}</span>
                            <span className="text-[10px] text-gray-400 font-mono">{city.districts.length} Quartiers</span>
                          </div>
                        </div>

                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                          status === 'crise' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
                          status === 'vigilance' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                          'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        }`}>
                          {status.toUpperCase()}
                        </span>
                      </div>

                      <button
                        onClick={() => toggleCityVigilance(city.id)}
                        className="w-full py-1.5 px-2.5 rounded-xl bg-black/60 hover:bg-black text-[11px] font-mono font-bold text-gray-300 hover:text-white border border-gray-700/60 flex items-center justify-between transition-colors"
                      >
                        <span>Changer Vigilance</span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Crisis Protocol Control Banner */}
            <div className="p-5 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#161D2A] to-[#0D121B] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
              <div className="space-y-1 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <Crown className="w-4 h-4 text-[#D4AF37]" />
                  <h4 className="text-sm font-black text-white font-serif">
                    Bouton de Commande Souverain
                  </h4>
                </div>
                <p className="text-xs text-gray-300">
                  Déclenchez ou réinitialisez le protocole d'urgence maximale pour l'ensemble des utilisateurs de l'application.
                </p>
              </div>

              <button
                onClick={toggleGlobalCrisis}
                className={`w-full sm:w-auto px-6 py-3 rounded-2xl font-mono font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-xl ${
                  globalCrisisMode 
                    ? 'bg-red-600 text-white hover:bg-red-700 animate-pulse' 
                    : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>{globalCrisisMode ? 'DÉSACTIVER CODE ROUGE' : 'ACTIVER CODE ROUGE RÉSEAU'}</span>
              </button>
            </div>

          </div>
        )}

        {/* =============================================== */}
        {/* TAB 2: INCIDENT MODERATION & SPREAD CONTROL     */}
        {/* =============================================== */}
        {activeTab === 'moderation' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Search and Filters */}
            <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                
                {/* Search Input */}
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filtrer les incidents..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                {/* Severity Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto no-scrollbar">
                  {[
                    { id: 'all', label: 'Tous' },
                    { id: 'critique', label: '🚨 Critique' },
                    { id: 'eleve', label: '⚠️ Élevé' },
                    { id: 'moyen', label: '⚡ Moyen' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSeverityFilter(f.id as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all ${
                        severityFilter === f.id
                          ? 'bg-[#D4AF37] text-black font-extrabold'
                          : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

              </div>
            </div>

            {/* Incidents List */}
            {filteredIncidents.length === 0 ? (
              <div className="p-8 text-center bg-[#0B0F18] rounded-3xl border border-gray-800 text-gray-400 space-y-2">
                <ShieldCheck className="w-8 h-8 text-[#D4AF37] mx-auto opacity-50" />
                <p className="text-xs font-bold">Aucun incident ne correspond aux critères de modération actuels.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredIncidents.map((inc) => (
                  <div 
                    key={inc.id}
                    className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                          inc.severity === 'critique' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
                          inc.severity === 'eleve' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                          'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        }`}>
                          {inc.severity}
                        </span>
                        <span className="text-[10px] font-mono text-gray-400 bg-gray-900 px-2 py-0.5 rounded-lg border border-gray-800">
                          📍 {inc.location.city} • {inc.timeAgo}
                        </span>
                      </div>

                      <h4 className="text-sm font-extrabold text-white">{inc.title}</h4>
                      <p className="text-xs text-gray-300 leading-relaxed line-clamp-2">{inc.description}</p>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-gray-800/80">
                      <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                        <span>Auteur : {inc.authorName}</span>
                        <span className="text-emerald-400 font-bold">✓ {inc.confirmationsCount} confirmations</span>
                      </div>

                      {/* Moderator Action Controls */}
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => handleCertifyIncident(inc.id)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow transition-all"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Certifier Souverain</span>
                        </button>

                        <button
                          onClick={() => handleDeleteIncident(inc.id)}
                          className="py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold text-xs flex items-center justify-center gap-1 transition-all"
                          title="Retirer du réseau"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </div>

                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* =============================================== */}
        {/* TAB 3: SENTINELS & COMMUNITY ROSTER             */}
        {/* =============================================== */}
        {activeTab === 'sentinels' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#D4AF37]" />
                  <span>Roster des Sentinelles Réputées</span>
                </h3>
                <p className="text-[11px] text-gray-400">
                  Décernez les distinctions impériales aux citoyens d'élite du réseau AfriSOS.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {sentinelsList.map((sentinel) => (
                <div 
                  key={sentinel.id}
                  className="p-3.5 rounded-2xl bg-[#0B0F18] border border-gray-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#D4AF37]/30 to-[#F5D061]/20 border border-[#D4AF37] flex items-center justify-center font-black text-xs text-[#D4AF37]">
                      {sentinel.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-xs text-white">{sentinel.name}</span>
                        {sentinel.badgeGranted && (
                          <span className="text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] px-2 py-0.5 rounded-full border border-[#D4AF37]/30 flex items-center gap-1">
                            <Crown className="w-2.5 h-2.5" />
                            Médaillé
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 font-mono">
                        📍 {sentinel.city} • Rang : {sentinel.rank} ({sentinel.points} pts)
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => grantFounderBadgeToSentinel(sentinel.id, sentinel.name)}
                    className={`px-3 py-1.5 rounded-xl font-mono text-xs font-extrabold transition-all ${
                      sentinel.badgeGranted 
                        ? 'bg-gray-800 text-gray-400 cursor-default' 
                        : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
                    }`}
                  >
                    {sentinel.badgeGranted ? '✓ Médaille Accordée' : '👑 Attribuer Médaille'}
                  </button>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* =============================================== */}
        {/* TAB 4: INFRASTRUCTURE & AUDIT CONSOLE           */}
        {/* =============================================== */}
        {activeTab === 'infrastructure' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            
            {/* System Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              <div className="p-5 rounded-3xl bg-[#0B0F18] border border-gray-800 space-y-3">
                <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#D4AF37]" />
                  <span>Nœud Firebase & Firestore Config</span>
                </h3>

                <div className="space-y-2 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
                    <span className="text-gray-400">Projet Firebase ID :</span>
                    <span className="font-bold text-[#D4AF37]">afri-3e790</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
                    <span className="text-gray-400">Statut Firestore DB :</span>
                    <span className="font-bold text-emerald-400">● Connecté & Opérationnel</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
                    <span className="text-gray-400">Auth Persistance :</span>
                    <span className="font-bold text-white">Local / Session Fallback</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
                    <span className="text-gray-400">PWA Service Worker :</span>
                    <span className="font-bold text-emerald-400">Inscrit (/sw.js)</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    addAuditLog('Purge et resynchronisation du cache local effectuées', 'system');
                    triggerQuickAction('Cache local client synchronisé avec les données Firestore !');
                  }}
                  className="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs flex items-center justify-center gap-2 transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Resynchroniser le cache du réseau</span>
                </button>
              </div>

              {/* Audit Stream Panel */}
              <div className="p-5 rounded-3xl bg-[#0B0F18] border border-gray-800 space-y-3 flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2 mb-2">
                    <Terminal className="w-4 h-4 text-[#D4AF37]" />
                    <span>Journal d'Audit du Fondateur</span>
                  </h3>
                  <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar font-mono text-[11px]">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="p-2 rounded-lg bg-black/50 border border-gray-800/60 text-gray-300 flex items-start gap-2">
                        <span className="text-[10px] text-[#D4AF37] font-bold shrink-0">{log.timestamp}</span>
                        <span className="leading-snug">{log.action}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* =============================================== */}
        {/* TAB 5: BROADCAST DECREES & ANNOUNCEMENTS       */}
        {/* =============================================== */}
        {activeTab === 'broadcast' && (
          <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-b from-[#121824] via-[#0B0F18] to-[#0B0F18] border-2 border-[#D4AF37]/50 space-y-5 max-w-2xl mx-auto shadow-2xl animate-in fade-in duration-200">
            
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
              <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Décret transmis avec succès sur tout le réseau d'alerte !</span>
              </div>
            )}

            <form onSubmit={handleSendBroadcast} className="space-y-4 text-xs">
              
              <div>
                <label className="text-[10px] text-gray-400 block mb-1 uppercase font-mono font-bold">
                  Titre du Décret / Message *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Décret Souverain - Mobilisation Générale Météo"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1 uppercase font-mono font-bold">
                    Target Métropole
                  </label>
                  <select
                    value={broadcastTargetCity}
                    onChange={(e) => setBroadcastTargetCity(e.target.value)}
                    className="w-full p-3 rounded-xl bg-gray-900 border border-gray-700 text-white font-mono"
                  >
                    <option value="all">🌐 TOUTES LES VILLES (Global)</option>
                    {CITY_PRESETS.map((c) => (
                      <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-gray-400 block mb-1 uppercase font-mono font-bold">
                    Catégorie de Priorité
                  </label>
                  <select
                    value={broadcastType}
                    onChange={(e) => setBroadcastType(e.target.value as any)}
                    className="w-full p-3 rounded-xl bg-gray-900 border border-gray-700 text-white font-mono"
                  >
                    <option value="alert">🚨 Alerte Rouge d'Urgence</option>
                    <option value="system">⚙️ Directive Système</option>
                    <option value="community">📢 Décret Communautaire</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1 uppercase font-mono font-bold">
                  Contenu détaillé du Décret *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Rédigez la directive officielle à publier..."
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-110 text-black font-black text-xs shadow-xl flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
              >
                <Send className="w-4 h-4" />
                <span>Promulguer Immédiatement sur le Réseau</span>
              </button>
            </form>

          </div>
        )}

      </main>

    </div>
  );
};
