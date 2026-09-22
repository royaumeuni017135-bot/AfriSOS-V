import React, { useState, useEffect } from 'react';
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
  Info,
  Check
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

  // Public display name only - NO email, UID, credential, or sensitive token
  // Sovereign founder display name is Sylvester (replaces 'JHS KMJ' without altering security credentials)
  const isFounderAccount = (firebaseUser?.email || user?.email || '').toLowerCase().trim() === 'jhs.kmj7@gmail.com';
  const rawDisplayName = firebaseUser?.displayName || user?.name || '';
  const founderDisplayName = (isFounderAccount || rawDisplayName.includes('KMJ') || rawDisplayName === 'JHS KMJ' || !rawDisplayName)
    ? 'Sylvester'
    : rawDisplayName;
  const founderAvatar = firebaseUser?.photoURL || user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250';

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

  const PILOT_CARDS: {
    id: FounderTab;
    title: string;
    description: string;
    icon: React.ElementType;
    badge?: string | number;
    badgeVariant?: 'danger' | 'warning' | 'gold' | 'emerald';
  }[] = [
    {
      id: 'deployment',
      title: 'Déploiement & Modules',
      description: `${stats.active} actifs · ${hiddenModulesCount} masqués · ${modulesList.length} au registre`,
      icon: Rocket,
      badge: `${stats.active}/${modulesList.length}`,
      badgeVariant: 'gold'
    },
    {
      id: 'emergency',
      title: 'Incidents & SOS',
      description: `${criticalIncidentsCount} critiques · ${incidents.length} signalements enregistrés`,
      icon: AlertOctagon,
      badge: criticalIncidentsCount > 0 ? `${criticalIncidentsCount} critique(s)` : undefined,
      badgeVariant: 'danger'
    },
    {
      id: 'sentinels',
      title: 'Sentinelles & Rangs',
      description: `${activeSentinelsCount} vigiles actifs au réseau`,
      icon: ShieldCheck,
      badge: activeSentinelsCount > 0 ? activeSentinelsCount : undefined,
      badgeVariant: 'gold'
    },
    {
      id: 'users',
      title: 'Utilisateurs & Profils',
      description: 'Gestion des comptes, accréditations et privilèges',
      icon: Users
    },
    {
      id: 'administrators',
      title: 'Administrateurs',
      description: 'Délégations de droits, rôles et contrôle RBAC',
      icon: ShieldCheck
    },
    {
      id: 'moderation',
      title: 'Modération & Litiges',
      description: `${pendingModerationCount} signalements en attente de vérification`,
      icon: ShieldAlert,
      badge: pendingModerationCount > 0 ? `${pendingModerationCount} en attente` : undefined,
      badgeVariant: 'warning'
    },
    {
      id: 'support',
      title: 'Support Citoyen 24/7',
      description: 'Assistance directe et suivi des réclamations',
      icon: MessageSquare
    },
    {
      id: 'finance',
      title: 'Finances & Trésorerie',
      description: 'Recharges, forfaits, retraits et flux économiques',
      icon: Wallet
    },
    {
      id: 'mobility',
      title: 'Mobilité & Corridors',
      description: 'Axes sécurisés B6 et surveillance des trajets',
      icon: Compass
    },
    {
      id: 'map',
      title: 'Carte Réseau Directe',
      description: 'Vue géospatiale tactique des alertes et sentinelles',
      icon: Globe
    },
    {
      id: 'business',
      title: 'Business & Flottes',
      description: 'Comptes Pro, prestataires agréés et partenaires',
      icon: Briefcase
    },
    {
      id: 'intelligence',
      title: 'Analytics IA',
      description: 'Prédictions de risque et synthèse d\'intelligence',
      icon: Sparkles
    },
    {
      id: 'broadcast',
      title: 'Décrets Souverains',
      description: 'Promulgation d\'annonces officielles en temps réel',
      icon: Radio
    },
    {
      id: 'alerts',
      title: 'Alertes & Priorités',
      description: 'Distribution des notifications d\'urgence réseau',
      icon: Bell,
      badge: criticalIncidentsCount > 0 ? 'Urgence' : undefined,
      badgeVariant: 'danger'
    },
    {
      id: 'system',
      title: 'Système & Audit',
      description: 'Santé de la base de données et traçabilité immuable',
      icon: Server
    },
    {
      id: 'territory',
      title: 'Gestion Territoriale',
      description: `${countriesList.length} territoires configurés dans le registre`,
      icon: MapPin,
      badge: countriesList.length,
      badgeVariant: 'emerald'
    }
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      
      {/* ========================================================================= */}
      {/* 1. EN-TÊTE DU COCKPIT (SOVEREIGN IDENTITY & CLOCK) */}
      {/* ========================================================================= */}
      <div 
        id="founder-cockpit-header"
        className="p-4 sm:p-6 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 light:border-[#D4AF37]/40 shadow-xl relative overflow-hidden space-y-4"
        style={{
          boxShadow: '0 10px 30px -10px rgba(212, 175, 55, 0.15)'
        }}
      >
        <div className="absolute top-0 right-0 w-72 h-72 bg-[#D4AF37]/10 light:bg-[#D4AF37]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          <div className="flex items-start gap-3.5">
            <div className="relative shrink-0">
              <img 
                src={founderAvatar} 
                alt={founderDisplayName} 
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#D4AF37] shadow-md"
              />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[#D4AF37] text-[#171513] flex items-center justify-center font-bold shadow-md">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-black text-white light:text-[#171513] uppercase tracking-widest bg-[#D4AF37]/20 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40">
                  AFRISOS · CENTRE DE PILOTAGE
                </span>
                <span className="text-[10px] font-mono text-emerald-400 light:text-emerald-700 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <span>●</span> ACCÈS SOUVERAIN VÉRIFIÉ
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black font-serif text-white light:text-[#171513] tracking-wide">
                Bonjour, {founderDisplayName}
              </h1>

              <p className="text-xs text-gray-400 light:text-[#57524D] flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-[#D4AF37] light:text-[#A98720]">Trône du Fondateur.</span>
                <span className="text-[11px]">• {modulesList.length} modules référencés dynamiquement au registre.</span>
              </p>
            </div>
          </div>

          {/* SOUVEREIGN CLOCK & DATE */}
          <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center border-t md:border-t-0 border-gray-800 light:border-[#E5E0D5] pt-3 md:pt-0 gap-1 shrink-0">
            <div className="text-left md:text-right font-mono">
              <span className="text-[9.5px] text-gray-400 light:text-[#57524D] block uppercase font-bold flex items-center gap-1 md:justify-end">
                <Clock className="w-3 h-3 text-[#D4AF37]" />
                HORLOGE SOUVERAINE
              </span>
              <span className="text-base sm:text-xl font-black text-[#D4AF37] light:text-[#171513] tracking-wider block">
                {currentTime || '--:--:--'}
              </span>
            </div>
            <span className="text-[11px] font-mono text-gray-400 light:text-[#57524D] capitalize">
              {currentDate}
            </span>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. ÉTAT GLOBAL DU SYSTÈME */}
      {/* ========================================================================= */}
      <div 
        id="founder-system-status"
        className="p-4 sm:p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-md space-y-3"
      >
        <div className="flex items-center justify-between gap-2 border-b border-gray-800 light:border-[#E5E0D5] pb-2.5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720]">
              <Layers className="w-4 h-4" />
            </div>
            <h2 className="text-xs sm:text-sm font-black font-serif text-white light:text-[#171513] uppercase tracking-wider">
              État Global du Système
            </h2>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-400 light:text-emerald-700 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
            🟢 Registre Actif ({modulesList.length} modules)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {/* 1. Modules Actifs */}
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-emerald-400 light:text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Actifs</span>
            </div>
            <p className="text-lg font-mono font-black text-emerald-300 light:text-emerald-800">{stats.active}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Opérationnels</span>
          </div>

          {/* 2. Modules Masqués */}
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-rose-400 light:text-rose-700">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Masqués</span>
            </div>
            <p className="text-lg font-mono font-black text-rose-300 light:text-rose-800">{hiddenModulesCount}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Retirés de l'UI</span>
          </div>

          {/* 3. Maintenance */}
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-amber-400 light:text-amber-700">
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Maintenance</span>
            </div>
            <p className="text-lg font-mono font-black text-amber-300 light:text-amber-800">{stats.maintenance}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">En travaux</span>
          </div>

          {/* 4. À venir */}
          <div className="p-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">À Venir</span>
            </div>
            <p className="text-lg font-mono font-black text-[#FFE58F] light:text-[#8A6A12]">{stats.comingSoon}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">En prépa</span>
          </div>

          {/* 5. Incidents Critiques */}
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-red-400 light:text-red-700">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">SOS Critiques</span>
            </div>
            <p className="text-lg font-mono font-black text-red-300 light:text-red-800">{criticalIncidentsCount}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Urgence max</span>
          </div>

          {/* 6. Signalements en attente */}
          <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-orange-400 light:text-orange-700">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Signalements</span>
            </div>
            <p className="text-lg font-mono font-black text-orange-300 light:text-orange-800">{incidents.length}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Total reçus</span>
          </div>

          {/* 7. Sentinelles */}
          <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-indigo-400 light:text-indigo-700">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Sentinelles</span>
            </div>
            <p className="text-lg font-mono font-black text-indigo-300 light:text-indigo-800">
              {activeSentinelsCount > 0 ? activeSentinelsCount : 'Donnée indisponible'}
            </p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Veilleurs</span>
          </div>

          {/* 8. Territoires */}
          <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-mono font-bold text-blue-400 light:text-blue-700">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Territoires</span>
            </div>
            <p className="text-lg font-mono font-black text-blue-300 light:text-blue-800">{countriesList.length}</p>
            <span className="text-[9px] text-gray-400 light:text-[#57524D] block truncate">Pays au registre</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. ACTIONS OPÉRATIONNELLES PRIORITAIRES (16 CENTRES DU TRÔNE) */}
      {/* ========================================================================= */}
      <div 
        id="founder-operational-centers"
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black font-serif text-white light:text-[#171513] uppercase tracking-wide flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Pilotage Opérationnel AfriSOS</span>
            </h2>
            <p className="text-xs text-gray-400 light:text-[#57524D]">
              Sélectionnez un centre spécialisé pour piloter le système en temps réel.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('deployment')}
            className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#171513] hover:bg-[#D4AF37]/25 text-xs font-mono font-bold flex items-center gap-1.5 transition-all min-h-[44px]"
          >
            <Rocket className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
            <span className="hidden sm:inline">Registre & Déploiement</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PILOT_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                id={`founder-btn-nav-${card.id}`}
                onClick={() => onNavigateTab(card.id)}
                className="p-3.5 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37] hover:shadow-lg transition-all text-left flex items-start justify-between gap-3 group min-h-[76px]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-[#0E0E12] light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720] group-hover:scale-105 group-hover:bg-[#D4AF37]/20 transition-all shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-xs font-bold text-white light:text-[#171513] group-hover:text-[#D4AF37] light:group-hover:text-[#A98720] transition-colors truncate">
                        {card.title}
                      </h3>
                    </div>
                    <p className="text-[10.5px] text-gray-400 light:text-[#57524D] line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                  {card.badge && (
                    <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      card.badgeVariant === 'danger' ? 'bg-red-500/15 text-red-400 light:text-red-700 border-red-500/30' :
                      card.badgeVariant === 'warning' ? 'bg-amber-500/15 text-amber-400 light:text-amber-700 border-amber-500/30' :
                      card.badgeVariant === 'emerald' ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border-emerald-500/30' :
                      'bg-[#D4AF37]/20 text-[#FFE58F] light:text-[#8A6A12] border-[#D4AF37]/40'
                    }`}>
                      {card.badge}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-gray-400 light:text-gray-500 group-hover:text-[#D4AF37] group-hover:translate-x-0.5 transition-all mt-auto" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. VIGILANCE / INCIDENTS — ÉTAT RÉEL */}
      {/* ========================================================================= */}
      <div 
        id="founder-incidents-summary"
        className="p-4 sm:p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-md"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800 light:border-[#E5E0D5] pb-2.5">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-white light:text-[#171513] font-serif flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Vigilance & Incidents Réseau</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              Synthèse opérationnelle des déclarations et de la criticité du réseau.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('emergency')}
            className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720] hover:underline flex items-center gap-1 min-h-[44px]"
          >
            <span>Ouvrir Incidents & SOS ({incidents.length})</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {incidents.length === 0 ? (
          <div className="p-4 rounded-2xl bg-[#0E0E12] light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] flex items-start gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 light:text-emerald-700 border border-emerald-500/20 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h4 className="text-xs font-bold text-white light:text-[#171513]">
                Aucun incident actif en base
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#57524D]">
                Le réseau ne signale aucun incident critique actuellement.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-red-400 light:text-red-700">Critiques :</span>
                <span className="text-sm font-mono font-black text-red-300 light:text-red-800">{criticalIncidentsCount}</span>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-400 light:text-amber-700">Majeurs / Modérés :</span>
                <span className="text-sm font-mono font-black text-amber-300 light:text-amber-800">
                  {incidents.filter(i => i.severity === 'eleve' || i.severity === 'moyen').length}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-blue-400 light:text-blue-700">Total signalements :</span>
                <span className="text-sm font-mono font-black text-blue-300 light:text-blue-800">{incidents.length}</span>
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
        <div className="p-4 sm:p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-md space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <h4 className="text-xs font-black text-white light:text-[#171513] uppercase tracking-wider font-mono">
                Synchronisation Registre
              </h4>
            </div>
            <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
              modulesLoading
                ? 'bg-amber-500/15 text-amber-300 light:text-amber-700 border-amber-500/30 animate-pulse'
                : 'bg-emerald-500/15 text-emerald-300 light:text-emerald-700 border-emerald-500/30'
            }`}>
              {modulesLoading ? '🔄 Synchronisation en cours...' : '🟢 Synchronisé (Firestore & Local)'}
            </span>
          </div>

          <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
            État persistant des modules et territoires partagé en temps réel avec tous les nœuds connectés de la plateforme AfriSOS.
          </p>
        </div>

        {/* MODE ALERTE CRITIQUE DE SESSION */}
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#161D2A] to-[#0D121B] light:from-[#F7F4EC] light:to-[#FFFFFF] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
          <div className="space-y-0.5 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <Zap className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <h4 className="text-xs font-black text-white light:text-[#171513] font-serif">
                Mode Alerte Critique (Session)
              </h4>
            </div>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              Bascule la session en état d'alerte visuel immédiat.
            </p>
          </div>

          <button
            type="button"
            id="founder-toggle-crisis-btn"
            onClick={toggleGlobalCrisis}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-2xl font-mono font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-md min-h-[44px] ${
              globalCrisisMode 
                ? 'bg-red-600 text-white hover:bg-red-700 animate-pulse' 
                : 'bg-[#D4AF37] text-[#171513] hover:bg-[#F5D061]'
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

