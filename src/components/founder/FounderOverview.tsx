import React, { useState, useEffect, useMemo } from 'react';
import { 
  Globe, 
  Zap, 
  ChevronRight, 
  Crown,
  Layers,
  AlertOctagon,
  ShieldCheck, 
  Users, 
  ShieldAlert, 
  MessageSquare, 
  Compass, 
  Briefcase, 
  Sparkles, 
  Radio, 
  Bell, 
  Server, 
  Rocket, 
  MapPin, 
  Wallet, 
  CheckCircle2, 
  EyeOff, 
  Wrench, 
  Clock, 
  Check,
  Cpu,
  Activity,
  FileText,
  Star,
  BarChart3,
  Shield
} from 'lucide-react';
import { Incident } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { FounderTab } from './founderTypes';

interface FounderOverviewProps {
  incidents: Incident[];
  cityStatus: Record<string, 'normal' | 'vigilance' | 'crise'>;
  toggleCityVigilance: (cityId: string) => void;
  toggleGlobalCrisis: () => void;
  globalCrisisMode: boolean;
  onNavigateTab: (tab: FounderTab) => void;
  sentinelsList?: any[];
}

type StrategicClusterId = 'all' | 'governance' | 'security' | 'territory' | 'ecosystem';

interface FounderModuleCard {
  id: FounderTab;
  title: string;
  description: string;
  icon: React.ElementType;
  cluster: 'governance' | 'security' | 'territory' | 'ecosystem';
  badge?: string | number;
  badgeVariant?: 'danger' | 'warning' | 'gold' | 'emerald' | 'cyan';
  statusLabel?: string;
}

interface StrategicPoleConfig {
  id: 'governance' | 'security' | 'territory' | 'ecosystem';
  name: string;
  headerTitle: string;
  subtitle: string;
  icon: string;
  bgClasses: string;
  borderClasses: string;
  modules: FounderModuleCard[];
}

export const FounderOverview: React.FC<FounderOverviewProps> = ({
  incidents,
  cityStatus: _cityStatus,
  toggleCityVigilance: _toggleCityVigilance,
  toggleGlobalCrisis,
  globalCrisisMode,
  onNavigateTab,
  sentinelsList = []
}) => {
  const { user, firebaseUser } = useAuth();
  const { stats, modulesList, loading: modulesLoading } = useModuleRegistry();
  const { countriesList } = useCountryRegistry();

  // Active Cluster Filter: 'all' displays all 4 pole blocks; selecting one masks the other 3 blocks
  const [activeCluster, setActiveCluster] = useState<StrategicClusterId>('all');

  // Sovereign Founder display name is Sylvester
  const isFounderAccount = (firebaseUser?.email || user?.email || '').toLowerCase().trim() === 'jhs.kmj7@gmail.com';
  const rawDisplayName = firebaseUser?.displayName || user?.name || '';
  const founderDisplayName = (isFounderAccount || rawDisplayName.includes('KMJ') || rawDisplayName === 'JHS KMJ' || !rawDisplayName)
    ? 'Sylvester'
    : rawDisplayName;
  const founderAvatar = firebaseUser?.photoURL || user?.avatar || 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?auto=format&fit=crop&q=80&w=250';

  // Live Real-Time Clock
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setCurrentDate(now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Real Counts from existing state
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;
  const activeSentinelsCount = sentinelsList.length;
  const hiddenModulesCount = modulesList.filter(m => m.status === 'HIDDEN' || m.isCitizenVisible === false).length;

  // Complete List of All Sovereign Founder Modules (21 modules total)
  const ALL_MODULES: FounderModuleCard[] = useMemo(() => [
    // ==================== PÔLE 1 : GOUVERNANCE & DÉPLOIEMENT (5) ====================
    {
      id: 'overview',
      title: 'Vue Souveraine',
      description: 'Cockpit centralisé, métriques temps réel et synthèse décisionnelle',
      icon: BarChart3,
      cluster: 'governance',
      badge: 'Principal',
      badgeVariant: 'gold',
      statusLabel: 'Actif'
    },
    {
      id: 'command',
      title: 'Commandement Direct',
      description: 'Météo réseau temps réel, flux des déclarations et supervision directe',
      icon: Activity,
      cluster: 'governance',
      badge: 'Live',
      badgeVariant: 'cyan',
      statusLabel: 'Temps réel'
    },
    {
      id: 'deployment',
      title: 'Déploiement & Modules',
      description: `${stats.active} actifs · ${hiddenModulesCount} masqués · ${modulesList.length} au registre`,
      icon: Rocket,
      cluster: 'governance',
      badge: `${stats.active}/${modulesList.length}`,
      badgeVariant: 'gold',
      statusLabel: 'Registre'
    },
    {
      id: 'maintenance',
      title: 'Centre de Maintenance',
      description: 'Bascule granulaire des états de maintenance et messages personnalisés',
      icon: Wrench,
      cluster: 'governance',
      badge: stats.maintenance > 0 ? `${stats.maintenance} en cours` : 'Opérationnel',
      badgeVariant: stats.maintenance > 0 ? 'warning' : 'emerald',
      statusLabel: 'Travaux'
    },
    {
      id: 'broadcast',
      title: 'Décrets Souverains',
      description: 'Promulgation d\'annonces officielles et diffusion push d\'autorité',
      icon: Radio,
      cluster: 'governance',
      statusLabel: 'Diffusion'
    },

    // ==================== PÔLE 2 : SÉCURITÉ, IA RAPHAËL & URGENCES SOS (5) ====================
    {
      id: 'engine',
      title: 'Moteur AI Raphaël',
      description: 'Supervision de l\'intelligence artificielle, modèles, clés et routage d\'urgence',
      icon: Cpu,
      cluster: 'security',
      badge: 'Raphaël v2',
      badgeVariant: 'cyan',
      statusLabel: 'Superviseur'
    },
    {
      id: 'emergency',
      title: 'Incidents & SOS',
      description: `${criticalIncidentsCount} critiques · ${incidents.length} signalements enregistrés`,
      icon: AlertOctagon,
      cluster: 'security',
      badge: criticalIncidentsCount > 0 ? `${criticalIncidentsCount} critique(s)` : `${incidents.length} total`,
      badgeVariant: criticalIncidentsCount > 0 ? 'danger' : 'gold',
      statusLabel: 'Urgences'
    },
    {
      id: 'sentinels',
      title: 'Sentinelles & Rangs',
      description: `${activeSentinelsCount} veilleurs actifs et accrédités au réseau citoyen`,
      icon: ShieldCheck,
      cluster: 'security',
      badge: activeSentinelsCount > 0 ? `${activeSentinelsCount} veilleurs` : undefined,
      badgeVariant: 'emerald',
      statusLabel: 'Protection'
    },
    {
      id: 'moderation',
      title: 'Modération & Litiges',
      description: `${pendingModerationCount} signalements en attente de vérification communautaire`,
      icon: ShieldAlert,
      cluster: 'security',
      badge: pendingModerationCount > 0 ? `${pendingModerationCount} en attente` : 'À jour',
      badgeVariant: pendingModerationCount > 0 ? 'warning' : 'emerald',
      statusLabel: 'Litiges'
    },
    {
      id: 'alerts',
      title: 'Alertes & Priorités',
      description: 'Distribution des notifications prioritaires et canaux de crise',
      icon: Bell,
      cluster: 'security',
      badge: criticalIncidentsCount > 0 ? 'Urgence' : undefined,
      badgeVariant: 'danger',
      statusLabel: 'Notifications'
    },

    // ==================== PÔLE 3 : TERRITOIRE, MOBILITÉ & CARTE (3) ====================
    {
      id: 'map',
      title: 'Carte Tactique Réseau',
      description: 'Visualisation spatiale temps réel des incidents, sentinelles et flottes',
      icon: Globe,
      cluster: 'territory',
      badge: 'Géospatial',
      badgeVariant: 'cyan',
      statusLabel: 'Tactique'
    },
    {
      id: 'territory',
      title: 'Gestion Territoriale',
      description: `${countriesList.length} pays et territoires souverains configurés au registre`,
      icon: MapPin,
      cluster: 'territory',
      badge: `${countriesList.length} pays`,
      badgeVariant: 'emerald',
      statusLabel: 'Territoire'
    },
    {
      id: 'mobility',
      title: 'Mobilité & Corridors',
      description: 'Axes sécurisés B6, escortes de transport et surveillance des trajets',
      icon: Compass,
      cluster: 'territory',
      statusLabel: 'Trajets'
    },

    // ==================== PÔLE 4 : ÉCOSYSTÈME, CITOYENS & FINANCES (8) ====================
    {
      id: 'users',
      title: 'Utilisateurs & Profils',
      description: 'Gestion des comptes citoyens, niveaux de confiance et bannissements',
      icon: Users,
      cluster: 'ecosystem',
      statusLabel: 'Citoyens'
    },
    {
      id: 'administrators',
      title: 'Administrateurs & RBAC',
      description: 'Délégations de droits d\'autorité, rôles et privilèges sécurisés',
      icon: Shield,
      cluster: 'ecosystem',
      badge: 'RBAC',
      badgeVariant: 'gold',
      statusLabel: 'Accréditations'
    },
    {
      id: 'finance',
      title: 'Finances & Trésorerie',
      description: 'Recharges, commissions, abonnements SOS et flux économiques',
      icon: Wallet,
      cluster: 'ecosystem',
      badge: 'Trésorerie',
      badgeVariant: 'emerald',
      statusLabel: 'Monétaire'
    },
    {
      id: 'business',
      title: 'Business & Flottes Pro',
      description: 'Comptes Entreprises, prestataires agréés, artisans et flottes B2B',
      icon: Briefcase,
      cluster: 'ecosystem',
      statusLabel: 'B2B Pro'
    },
    {
      id: 'support',
      title: 'Support Citoyen 24/7',
      description: 'Assistance directe, réclamations urgentes et médiation',
      icon: MessageSquare,
      cluster: 'ecosystem',
      statusLabel: 'Assistance'
    },
    {
      id: 'feedback',
      title: 'Retours & Évaluations',
      description: 'Avis, notations d\'incidents et suggestions d\'amélioration',
      icon: Star,
      cluster: 'ecosystem',
      statusLabel: 'Avis'
    },
    {
      id: 'raphael-logs',
      title: 'Audit & Télémétrie Raphaël',
      description: 'Historique immuable de traçabilité, requêtes IA et métriques système',
      icon: FileText,
      cluster: 'ecosystem',
      badge: 'Audit',
      badgeVariant: 'cyan',
      statusLabel: 'Logs'
    },
    {
      id: 'system',
      title: 'Système & Infrastructure',
      description: 'Santé de la base Firestore, passerelles Cloud et état des API',
      icon: Server,
      cluster: 'ecosystem',
      badge: '99.9%',
      badgeVariant: 'emerald',
      statusLabel: 'Infrastructure'
    }
  ], [stats.active, stats.maintenance, modulesList.length, hiddenModulesCount, criticalIncidentsCount, incidents.length, activeSentinelsCount, pendingModerationCount, countriesList.length]);

  // 4 Distinct Strategic Poles Configuration with individual container styles and counts
  const STRATEGIC_POLES: StrategicPoleConfig[] = useMemo(() => [
    {
      id: 'governance',
      name: 'Gouvernance & Déploiement',
      headerTitle: '🏛️ GOUVERNANCE & DÉPLOIEMENT [5]',
      subtitle: 'Pilotage centralisé, registre souverain des modules et décrets officiels',
      icon: '🏛️',
      bgClasses: 'bg-gradient-to-br from-[#FAF7F0] via-white to-[#F5EFE0] dark:from-[#0F1420] dark:via-[#0A0D15] dark:to-[#070A10]',
      borderClasses: 'border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-[0_10px_30px_rgba(212,175,55,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'governance')
    },
    {
      id: 'security',
      name: 'Sécurité/IA & Urgences',
      headerTitle: '🛡️ SÉCURITÉ/IA & URGENCES [5]',
      subtitle: 'Intelligence Raphaël v2, veilleurs sentinelles et gestion des crises SOS',
      icon: '🛡️',
      bgClasses: 'bg-gradient-to-br from-[#FBF8F2] via-white to-[#F4EEE0] dark:from-[#13111C] dark:via-[#0C0E16] dark:to-[#080A10]',
      borderClasses: 'border-2 border-[#D4AF37]/45 shadow-sm dark:shadow-[0_10px_30px_rgba(225,29,72,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'security')
    },
    {
      id: 'territory',
      name: 'Territoire & Mobilité',
      headerTitle: '🗺️ TERRITOIRE & MOBILITÉ [3]',
      subtitle: 'Maillage géospatial, subdivisions territoriales et corridors sécurisés',
      icon: '🗺️',
      bgClasses: 'bg-gradient-to-br from-[#F8F5EE] via-white to-[#F0EBE0] dark:from-[#0E1520] dark:via-[#090D15] dark:to-[#060910]',
      borderClasses: 'border-2 border-[#D4AF37]/40 shadow-sm dark:shadow-[0_10px_30px_rgba(56,189,248,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'territory')
    },
    {
      id: 'ecosystem',
      name: 'Écosystème/Finances & Pro',
      headerTitle: '💼 ÉCOSYSTÈME, FINANCES & PRO [8]',
      subtitle: 'Comptes citoyens, trésorerie monétaire, flottes partenaires et support 24/7',
      icon: '💼',
      bgClasses: 'bg-gradient-to-br from-[#FCF9F3] via-white to-[#F6F1E4] dark:from-[#111624] dark:via-[#0B0E17] dark:to-[#070A12]',
      borderClasses: 'border-2 border-[#D4AF37]/45 shadow-sm dark:shadow-[0_10px_30px_rgba(16,185,129,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'ecosystem')
    }
  ], [ALL_MODULES]);

  // Determine which blocks to display based on active filter:
  // When 'all' -> all 4 blocks are shown.
  // When specific pole -> only that 1 block is shown, masking the other 3 blocks.
  const visiblePoles = useMemo(() => {
    if (activeCluster === 'all') return STRATEGIC_POLES;
    return STRATEGIC_POLES.filter(pole => pole.id === activeCluster);
  }, [activeCluster, STRATEGIC_POLES]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* ========================================================================= */}
      {/* 1. EN-TÊTE DU COCKPIT FONDATEUR (SOUVEREIGN IDENTITY & REAL-TIME CLOCK) */}
      {/* ========================================================================= */}
      <div 
        id="founder-cockpit-header"
        className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 text-[#171513] dark:text-white transition-colors"
        style={{
          boxShadow: '0 10px 30px -10px rgba(212, 175, 55, 0.15)'
        }}
      >
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-radial from-[#D4AF37]/15 to-transparent rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          <div className="flex items-start gap-3.5">
            <div className="relative shrink-0">
              <img 
                src={founderAvatar} 
                alt={founderDisplayName} 
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#D4AF37] shadow-md"
              />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[#D4AF37] text-black flex items-center justify-center font-bold shadow-md">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-black text-[#8A6A12] dark:text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/20 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40">
                  AFRISOS · COCKPIT FONDATEUR
                </span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <span>●</span> ACCÈS SOUVERAIN VÉRIFIÉ
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide">
                Bonjour, {founderDisplayName}
              </h1>

              <p className="text-xs text-[#57524D] dark:text-gray-400 flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-[#8A6A12] dark:text-[#D4AF37]">Trône du Fondateur.</span>
                <span className="text-[11px]">• 4 Pôles Stratégiques distincts d'autorité pour 21 modules opérationnels.</span>
              </p>
            </div>
          </div>

          {/* SOUVEREIGN CLOCK & DATE */}
          <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center border-t md:border-t-0 border-[#E5E0D5] dark:border-gray-800 pt-3 md:pt-0 gap-1 shrink-0">
            <div className="text-left md:text-right font-mono">
              <span className="text-[9.5px] text-[#57524D] dark:text-gray-400 block uppercase font-bold flex items-center gap-1 md:justify-end">
                <Clock className="w-3 h-3 text-[#8A6A12] dark:text-[#D4AF37]" />
                HORLOGE SOUVERAINE
              </span>
              <span className="text-base sm:text-xl font-black text-[#8A6A12] dark:text-[#D4AF37] tracking-wider block">
                {currentTime || '--:--:--'}
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#57524D] dark:text-gray-400 capitalize">
              {currentDate}
            </span>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. ÉTAT VITAL GLOBAL DU SYSTÈME (8 INDICATEURS EN DIRECT) */}
      {/* ========================================================================= */}
      <div 
        id="founder-system-status"
        className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-sm dark:shadow-md space-y-3 transition-colors"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37]">
              <Layers className="w-4 h-4" />
            </div>
            <h2 className="text-xs sm:text-sm font-black font-serif text-[#171513] dark:text-white uppercase tracking-wider">
              État Vital du Réseau AfriSOS
            </h2>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
            🟢 Registre Actif ({modulesList.length} modules)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {/* 1. Modules Actifs */}
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Actifs</span>
            </div>
            <p className="text-lg font-mono font-black text-emerald-800 dark:text-emerald-300">{stats.active}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Opérationnels</span>
          </div>

          {/* 2. Modules Masqués */}
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-rose-700 dark:text-rose-400">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Masqués</span>
            </div>
            <p className="text-lg font-mono font-black text-rose-800 dark:text-rose-300">{hiddenModulesCount}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Retirés de l'UI</span>
          </div>

          {/* 3. Maintenance */}
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-amber-700 dark:text-amber-400">
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Maintenance</span>
            </div>
            <p className="text-lg font-mono font-black text-amber-800 dark:text-amber-300">{stats.maintenance}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">En travaux</span>
          </div>

          {/* 4. À venir */}
          <div className="p-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">À Venir</span>
            </div>
            <p className="text-lg font-mono font-black text-[#8A6A12] dark:text-[#FFE58F]">{stats.comingSoon}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">En prépa</span>
          </div>

          {/* 5. Incidents Critiques */}
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-red-700 dark:text-red-400">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">SOS Critiques</span>
            </div>
            <p className="text-lg font-mono font-black text-red-800 dark:text-red-300">{criticalIncidentsCount}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Urgence max</span>
          </div>

          {/* 6. Signalements en attente */}
          <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-orange-700 dark:text-orange-400">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Signalements</span>
            </div>
            <p className="text-lg font-mono font-black text-orange-800 dark:text-orange-300">{incidents.length}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Total reçus</span>
          </div>

          {/* 7. Sentinelles */}
          <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-indigo-700 dark:text-indigo-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Sentinelles</span>
            </div>
            <p className="text-lg font-mono font-black text-indigo-800 dark:text-indigo-300">
              {activeSentinelsCount > 0 ? activeSentinelsCount : 'Actif'}
            </p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Veilleurs</span>
          </div>

          {/* 8. Territoires */}
          <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-blue-700 dark:text-blue-400">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Territoires</span>
            </div>
            <p className="text-lg font-mono font-black text-blue-800 dark:text-blue-300">{countriesList.length}</p>
            <span className="text-[9px] text-[#57524D] dark:text-gray-400 block truncate">Pays au registre</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2 BIS. BARRE DE FILTRES FONCTIONNELLE EN ONGLETS (HAUT DE PAGE) */}
      {/* ========================================================================= */}
      <div 
        id="founder-strategic-clusters-nav"
        className="sticky top-0 z-20 p-2 sm:p-2.5 rounded-2xl bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-md border border-[#E5E0D5] dark:border-gray-800 shadow-sm flex items-center justify-between flex-wrap gap-2 transition-colors"
      >
        <div className="flex items-center gap-1.5 flex-wrap overflow-x-auto py-1">
          {/* Onglet Tous les Pôles */}
          <button
            type="button"
            onClick={() => setActiveCluster('all')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'all'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37] scale-[1.02]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/50'
            }`}
          >
            <span>🌟</span>
            <span>Tous les Pôles (21)</span>
          </button>

          {/* Onglet Pôle 1 : Gouvernance */}
          <button
            type="button"
            onClick={() => setActiveCluster('governance')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'governance'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37] scale-[1.02]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/50'
            }`}
          >
            <span>🏛️</span>
            <span>Gouvernance & Déploiement [5]</span>
          </button>

          {/* Onglet Pôle 2 : Sécurité */}
          <button
            type="button"
            onClick={() => setActiveCluster('security')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'security'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37] scale-[1.02]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/50'
            }`}
          >
            <span>🛡️</span>
            <span>Sécurité/IA & Urgences [5]</span>
          </button>

          {/* Onglet Pôle 3 : Territoire */}
          <button
            type="button"
            onClick={() => setActiveCluster('territory')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'territory'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37] scale-[1.02]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/50'
            }`}
          >
            <span>🗺️</span>
            <span>Territoire & Mobilité [3]</span>
          </button>

          {/* Onglet Pôle 4 : Écosystème */}
          <button
            type="button"
            onClick={() => setActiveCluster('ecosystem')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'ecosystem'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37] scale-[1.02]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/50'
            }`}
          >
            <span>💼</span>
            <span>Écosystème, Finances & Pro [8]</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('deployment')}
          className="hidden xl:flex px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] hover:bg-[#D4AF37]/25 text-xs font-mono font-bold items-center gap-1.5 transition-all min-h-[36px] cursor-pointer"
        >
          <Rocket className="w-3.5 h-3.5" />
          <span>Accès Registre</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 3. STRUCTURE EN BLOCS DE PÔLE DISTINCTS (ESPACEMENT NET >= 24PX) */}
      {/* ========================================================================= */}
      <div 
        id="founder-reorganized-poles-container"
        className="space-y-8"
      >
        {visiblePoles.map((pole) => (
          <div
            key={pole.id}
            id={`founder-pole-block-${pole.id}`}
            className={`p-5 sm:p-7 rounded-3xl ${pole.bgClasses} ${pole.borderClasses} space-y-5 transition-all`}
          >
            {/* En-tête de section fixe en haut du bloc : icône + nom du pôle + compteur entre crochets */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-lg shadow-2xs shrink-0">
                    <span>{pole.icon}</span>
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black font-mono tracking-wider text-[#171513] dark:text-white uppercase flex items-center gap-2">
                      <span>{pole.headerTitle}</span>
                    </h3>
                    <p className="text-xs text-[#57524D] dark:text-gray-400 font-sans">
                      {pole.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                    {pole.modules.length} MODULES D'AUTORITÉ
                  </span>
                </div>
              </div>

              {/* Ligne de séparation dorée fine */}
              <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
            </div>

            {/* Grille des modules du pôle (2 colonnes sur mobile, 3 ou 4 sur grand écran) */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
              {pole.modules.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    id={`founder-btn-nav-${card.id}`}
                    onClick={() => onNavigateTab(card.id)}
                    className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-white/10 hover:border-[#D4AF37] hover:shadow-md transition-all text-left flex flex-col justify-between group min-h-[110px] sm:min-h-[115px] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                        <div className="p-2 sm:p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 text-[#8A6A12] dark:text-[#D4AF37] group-hover:scale-105 group-hover:bg-[#D4AF37]/20 transition-all shrink-0 shadow-2xs">
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold font-serif text-[#171513] dark:text-white group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] transition-colors leading-snug truncate">
                            {card.title}
                          </h4>
                          {card.statusLabel && (
                            <span className="text-[8px] sm:text-[9px] font-mono text-[#8A6A12] dark:text-[#D4AF37] uppercase tracking-wider block font-semibold mt-0.5 truncate">
                              {card.statusLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {card.badge && (
                        <span className={`text-[8px] sm:text-[9px] font-mono font-black px-1.5 sm:px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 hidden xs:inline-block ${
                          card.badgeVariant === 'danger' ? 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30' :
                          card.badgeVariant === 'warning' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' :
                          card.badgeVariant === 'emerald' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' :
                          card.badgeVariant === 'cyan' ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30' :
                          'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#FFE58F] border-[#D4AF37]/40'
                        }`}>
                          {card.badge}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 flex items-end justify-between w-full border-t border-[#E5E0D5]/70 dark:border-gray-800/60 mt-2">
                      <p className="text-[10px] sm:text-[11px] text-[#57524D] dark:text-gray-400 line-clamp-2 leading-relaxed pr-1">
                        {card.description}
                      </p>
                      <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400 group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* 4. VIGILANCE / INCIDENTS — ÉTAT RÉEL */}
      {/* ========================================================================= */}
      <div 
        id="founder-incidents-summary"
        className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-sm transition-colors"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <span>Vigilance & Incidents Réseau</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-gray-400">
              Synthèse opérationnelle des déclarations et de la criticité du réseau.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('emergency')}
            className="text-xs font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] hover:underline flex items-center gap-1 min-h-[44px] cursor-pointer"
          >
            <span>Ouvrir Incidents & SOS ({incidents.length})</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {incidents.length === 0 ? (
          <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E0E12] border border-[#E5E0D5] dark:border-gray-800 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h4 className="text-xs font-bold text-[#171513] dark:text-white">
                Aucun incident actif en base
              </h4>
              <p className="text-[11px] text-[#57524D] dark:text-gray-400">
                Le réseau ne signale aucun incident critique actuellement.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-red-700 dark:text-red-400">Critiques :</span>
                <span className="text-sm font-mono font-black text-red-800 dark:text-red-300">{criticalIncidentsCount}</span>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">Majeurs / Modérés :</span>
                <span className="text-sm font-mono font-black text-amber-800 dark:text-amber-300">
                  {incidents.filter(i => i.severity === 'eleve' || i.severity === 'modere').length}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-blue-700 dark:text-blue-400">Total signalements :</span>
                <span className="text-sm font-mono font-black text-blue-800 dark:text-blue-300">{incidents.length}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 5. SYNCHRONISATION SYSTÈME & COMMANDE ALERTE */}
      {/* ========================================================================= */}
      <div 
        id="founder-sync-and-crisis"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        {/* SYNCHRONISATION DU REGISTRE */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-sm space-y-2.5 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <h4 className="text-xs font-black text-[#171513] dark:text-white uppercase tracking-wider font-mono">
                Synchronisation Registre
              </h4>
            </div>
            <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
              modulesLoading
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 animate-pulse'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
            }`}>
              {modulesLoading ? '🔄 Synchronisation...' : '🟢 Synchronisé'}
            </span>
          </div>

          <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed">
            État persistant des modules et territoires partagé en temps réel avec tous les nœuds connectés de la plateforme AfriSOS.
          </p>
        </div>

        {/* MODE ALERTE CRITIQUE DE SESSION */}
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#FAF7F0] to-[#FFFFFF] dark:from-[#161D2A] dark:to-[#0D121B] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm dark:shadow-md transition-colors">
          <div className="space-y-0.5 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <Zap className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <h4 className="text-xs font-black text-[#171513] dark:text-white font-serif">
                Mode Alerte Critique (Session)
              </h4>
            </div>
            <p className="text-[11px] text-[#57524D] dark:text-gray-400">
              Bascule la session en état d'alerte visuel immédiat.
            </p>
          </div>

          <button
            type="button"
            id="founder-toggle-crisis-btn"
            onClick={toggleGlobalCrisis}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-2xl font-mono font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-md min-h-[44px] cursor-pointer ${
              globalCrisisMode 
                ? 'bg-red-600 text-white hover:bg-red-700 animate-pulse' 
                : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>{globalCrisisMode ? 'DÉSACTIVER ALERTE' : 'ACTIVER ALERTE'}</span>
          </button>
        </div>
      </div>

    </div>
  );
};
