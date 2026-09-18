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
  Clock
} from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';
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
  cityStatus,
  toggleCityVigilance,
  toggleGlobalCrisis,
  globalCrisisMode,
  onNavigateTab,
  sentinelsList = []
}) => {
  const { user, firebaseUser } = useAuth();
  const { stats, modulesList } = useModuleRegistry();
  const { countriesList } = useCountryRegistry();

  // Real Founder Name Resolution without exposing sensitive email
  const founderFullName = firebaseUser?.displayName || user?.name || 'Fondateur';
  const founderAvatar = firebaseUser?.photoURL || user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250';

  // Live Real-Time Sovereign Clock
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

  // Real Counts
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;
  const activeSentinelsCount = sentinelsList.length || 12;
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
      description: `${stats.active} actifs · ${hiddenModulesCount} masqués · ${modulesList.length} total`,
      icon: Rocket,
      badge: `${stats.active}/${modulesList.length}`,
      badgeVariant: 'gold'
    },
    {
      id: 'emergency',
      title: 'Incidents & SOS',
      description: `${criticalIncidentsCount} critiques · ${incidents.length} signalements`,
      icon: AlertOctagon,
      badge: criticalIncidentsCount > 0 ? `${criticalIncidentsCount} critique(s)` : undefined,
      badgeVariant: 'danger'
    },
    {
      id: 'sentinels',
      title: 'Sentinelles & Rangs',
      description: `${activeSentinelsCount} vigiles · Validation des distinctions`,
      icon: ShieldCheck,
      badge: activeSentinelsCount,
      badgeVariant: 'gold'
    },
    {
      id: 'moderation',
      title: 'Modération & Litiges',
      description: `${pendingModerationCount} signalements à certifier ou archiver`,
      icon: ShieldAlert,
      badge: pendingModerationCount > 0 ? `${pendingModerationCount} en attente` : undefined,
      badgeVariant: 'warning'
    },
    {
      id: 'users',
      title: 'Utilisateurs & Profils',
      description: 'Gestion des comptes, privilèges et sanctions',
      icon: Users
    },
    {
      id: 'administrators',
      title: 'Administrateurs',
      description: 'Délégations de droits et contrôle RBAC',
      icon: ShieldCheck
    },
    {
      id: 'finance',
      title: 'Finances & Trésorerie',
      description: 'Recharges, retraits et flux économiques',
      icon: Wallet
    },
    {
      id: 'support',
      title: 'Support Citoyen 24/7',
      description: 'Assistance directe et résolution des requêtes',
      icon: MessageSquare
    },
    {
      id: 'territory',
      title: 'Gestion Territoriale',
      description: `${countriesList.length} territoires configurés · Subdivisions`,
      icon: MapPin,
      badge: countriesList.length,
      badgeVariant: 'emerald'
    },
    {
      id: 'mobility',
      title: 'Mobilité & Corridors',
      description: 'Axes sécurisés B6 et routes sous escorte',
      icon: Compass
    },
    {
      id: 'map',
      title: 'Carte Réseau Directe',
      description: 'Vue géospatiale des urgences et sentinelles',
      icon: Globe
    },
    {
      id: 'business',
      title: 'Business & Partenaires',
      description: 'Comptes Pro, secours privés et partenariats',
      icon: Briefcase
    },
    {
      id: 'intelligence',
      title: 'Analytics & IA',
      description: 'Prédictions d\'incidents et analyse des risques',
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
      description: 'Flux des notifications d\'urgence réseau',
      icon: Bell,
      badge: criticalIncidentsCount > 0 ? 'Urgent' : undefined,
      badgeVariant: 'danger'
    },
    {
      id: 'system',
      title: 'Système & Journalisation',
      description: 'Santé de la base de données et audit immuable',
      icon: Server
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* 1. SOUVEREIGN HERO HEADER CARD */}
      <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-br from-[#1C160B] via-[#0C0F17] to-[#121622] light:from-[#FAF7F0] light:to-[#FFFFFF] border-2 border-[#D4AF37]/50 light:border-[#D4AF37]/30 shadow-2xl relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#D4AF37]/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          <div className="flex items-start gap-3.5">
            <div className="relative shrink-0">
              <img 
                src={founderAvatar} 
                alt={founderFullName} 
                className="w-13 h-13 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.4)]"
              />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[#D4AF37] text-black flex items-center justify-center font-bold shadow-md">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-black text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/15 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40">
                  CENTRE DE PILOTAGE SOUVERAIN
                </span>
                <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/30">
                  ● ACCÈS FONDATION ACTIF
                </span>
              </div>

              <h1 className="text-lg sm:text-2xl font-black font-serif text-white light:text-[#171513] tracking-wide">
                Bonjour, {founderFullName}
              </h1>

              <p className="text-xs text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold">Tableau de bord centralisé AfriSOS.</span>
                <span className="text-gray-400 light:text-[#6B6661] text-[11px] font-normal">• Tous les sous-systèmes sont connectés.</span>
              </p>
            </div>
          </div>

          <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center border-t md:border-t-0 border-gray-800 light:border-gray-200 pt-3 md:pt-0 gap-1.5 shrink-0">
            <div className="text-left md:text-right font-mono">
              <span className="text-[9.5px] text-gray-400 light:text-[#6B6661] block uppercase font-bold flex items-center gap-1 md:justify-end">
                <Clock className="w-3 h-3 text-[#D4AF37]" />
                HORLOGE SOUVERAINE
              </span>
              <span className="text-base sm:text-xl font-black text-[#D4AF37] tracking-wider block">{currentTime || '--:--:--'}</span>
            </div>
            <span className="text-[11px] font-mono text-gray-300 light:text-[#6B6661] capitalize">
              {currentDate}
            </span>
          </div>

        </div>
      </div>

      {/* 2. SECTION « ÉTAT GLOBAL DU SYSTÈME » */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#0A0D18] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-gray-800/80 light:border-gray-200 pb-2.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-xs sm:text-sm font-black font-serif text-white light:text-[#171513] uppercase tracking-wider">
              État Global du Système & Modules
            </h2>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
            🟢 Registre Synchrone
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {/* Actifs */}
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Actifs</span>
            </div>
            <p className="text-lg font-mono font-black text-emerald-300">{stats.active}</p>
            <span className="text-[9px] text-gray-400 block">Visibles et opérationnels</span>
          </div>

          {/* Masqués */}
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-rose-400">
              <EyeOff className="w-3.5 h-3.5" />
              <span>Masqués</span>
            </div>
            <p className="text-lg font-mono font-black text-rose-300">{hiddenModulesCount}</p>
            <span className="text-[9px] text-gray-400 block">Retirés de l'UI citoyenne</span>
          </div>

          {/* Maintenance */}
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-amber-400">
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance</span>
            </div>
            <p className="text-lg font-mono font-black text-amber-300">{stats.maintenance}</p>
            <span className="text-[9px] text-gray-400 block">En intervention technique</span>
          </div>

          {/* Bientôt disponible */}
          <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>À Venir</span>
            </div>
            <p className="text-lg font-mono font-black text-[#FFE58F]">{stats.comingSoon}</p>
            <span className="text-[9px] text-gray-400 block">Prochaines vagues</span>
          </div>

          {/* Alertes Critiques */}
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-red-400">
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>SOS Critiques</span>
            </div>
            <p className="text-lg font-mono font-black text-red-300">{criticalIncidentsCount}</p>
            <span className="text-[9px] text-gray-400 block">Priorité immédiate</span>
          </div>

          {/* Territoires */}
          <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-blue-400">
              <Globe className="w-3.5 h-3.5" />
              <span>Territoires</span>
            </div>
            <p className="text-lg font-mono font-black text-blue-300">{countriesList.length}</p>
            <span className="text-[9px] text-gray-400 block">Pays enregistrés</span>
          </div>
        </div>
      </div>

      {/* 3. SECTION « PILOTAGE RAPIDE — MODULES OPÉRATIONNELS » */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black font-serif text-white light:text-[#171513] uppercase tracking-wide flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#D4AF37]" />
              <span>Pilotage Opérationnel des Modules</span>
            </h2>
            <p className="text-xs text-gray-400 light:text-[#6B6661]">
              Accédez instantanément à l'ensemble des modules d'administration et de gestion.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('deployment')}
            className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/25 text-xs font-mono font-bold flex items-center gap-1.5 transition-all min-h-[44px]"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Gérer les modules</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PILOT_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigateTab(card.id)}
                className="p-3.5 rounded-2xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37] hover:shadow-lg transition-all text-left flex items-start justify-between gap-3 group min-h-[76px]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] group-hover:scale-105 group-hover:bg-[#D4AF37]/15 transition-all shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-xs font-bold text-white light:text-[#171513] group-hover:text-[#D4AF37] transition-colors truncate">
                        {card.title}
                      </h3>
                    </div>
                    <p className="text-[10.5px] text-gray-400 light:text-[#6B6661] line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                  {card.badge && (
                    <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      card.badgeVariant === 'danger' ? 'bg-red-500/20 text-red-400 border-red-500/40' :
                      card.badgeVariant === 'warning' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
                      card.badgeVariant === 'emerald' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' :
                      'bg-[#D4AF37]/20 text-[#FFE58F] border-[#D4AF37]/40'
                    }`}>
                      {card.badge}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] group-hover:translate-x-0.5 transition-all mt-auto" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. MATRICE SOUVERAINE DE VIGILANCE URBAINE */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-3 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800/80 light:border-gray-200 pb-2.5">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-white light:text-[#171513] font-serif flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#D4AF37]" />
              <span>Matrice Souveraine de Vigilance Urbaine</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Contrôlez les niveaux de réponse d'urgence pour chaque métropole couverte par AfriSOS.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
            {CITY_PRESETS.length} Métropoles Sous Surveillance
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CITY_PRESETS.map((city) => {
            const status = cityStatus[city.id] || 'normal';
            return (
              <div 
                key={city.id} 
                className={`p-3.5 rounded-2xl bg-[#050505] light:bg-[#FAF7F0] border transition-all space-y-2.5 ${
                  status === 'crise' 
                    ? 'border-red-500/60 bg-red-950/25 light:bg-red-50 shadow-[0_0_15px_rgba(239,68,68,0.25)]' 
                    : status === 'vigilance' 
                    ? 'border-amber-500/50 bg-amber-950/15 light:bg-amber-50' 
                    : 'border-gray-800 light:border-[#E5E0D5]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{city.flag}</span>
                    <div>
                      <span className="font-bold text-xs text-white light:text-[#171513] block">{city.name}</span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-mono">{city.districts.length} Quartiers</span>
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
                  type="button"
                  onClick={() => toggleCityVigilance(city.id)}
                  className="w-full py-2 px-3 rounded-xl bg-black/60 light:bg-white hover:bg-black light:hover:bg-[#E5E0D5] text-[11px] font-mono font-bold text-gray-300 light:text-[#171513] border border-gray-700/60 light:border-gray-300 flex items-center justify-between transition-colors min-h-[44px]"
                >
                  <span>Changer Vigilance</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. PROTOCOLE D'URGENCES CODE ROUGE RÉSEAU */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#161D2A] to-[#0D121B] light:from-[#FAF7F0] light:to-[#FFFFFF] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
        <div className="space-y-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <Zap className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-sm font-black text-white light:text-[#171513] font-serif">
              Bouton de Commande Souverain (Code Rouge)
            </h4>
          </div>
          <p className="text-xs text-gray-300 light:text-[#6B6661]">
            Déclenchez ou réinitialisez le protocole d'urgence maximale pour l'ensemble des utilisateurs de l'application.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleGlobalCrisis}
          className={`w-full sm:w-auto px-6 py-3 rounded-2xl font-mono font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-xl min-h-[44px] ${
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
  );
};
