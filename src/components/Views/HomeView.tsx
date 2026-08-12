import React from 'react';
import { 
  Briefcase,   
  AlertTriangle, 
  MapPin, 
  ShieldCheck, 
  ArrowRight, 
  ThumbsUp, 
  ThumbsDown, 
  Share2, 
  Clock, 
  Flame, 
  Droplets, 
  Car, 
  Zap, 
  PlusCircle, 
  Compass, 
  Bot,
  PhoneCall,
  ShieldAlert,
  ChevronRight,
  Sparkles,
  Inbox,
  Crown,
  Users,
  Settings
} from 'lucide-react';
import { Incident, SentinelleUser, CityPreset, IncidentType } from '../../types';
import { calculateGeneralRisk, formatTimeAgo } from '../../utils/storage';

interface HomeViewProps {
  user: SentinelleUser;
  incidents: Incident[];
  selectedCity: CityPreset;
  onNavigateTab: (tab: 'map' | 'report' | 'alerts' | 'profile') => void;
  onOpenSOS: () => void;
  onOpenCopilot: () => void;
  onOpenExplore: () => void;
  onOpenTripProtection: () => void;
  onOpenServices?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenInbox?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenFamily?: () => void;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  incidents,
  selectedCity,
  onNavigateTab,
  onOpenSOS,
  onOpenCopilot,
  onOpenExplore,
  onOpenTripProtection,
  onOpenServices,
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenInbox,
  onOpenFounderDashboard,
  onOpenFamily,
  onVoteIncident,
  onShareIncident
}) => {
  const generalRisk = calculateGeneralRisk(incidents);
  const hasInsufficientData = incidents.length === 0;

  // Check if there is an active danger in the system
  const hasActiveDanger = incidents.length >= 2 || (generalRisk && generalRisk.score >= 50);

  // Get incident category icon helper
  const getCategoryIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident': return <Car className="w-4 h-4 text-amber-500" />;
      case 'inondation': return <Droplets className="w-4 h-4 text-blue-500" />;
      case 'incendie': return <Flame className="w-4 h-4 text-red-500" />;
      case 'coupure': return <Zap className="w-4 h-4 text-[#C6A15B]" />;
      default: return <AlertTriangle className="w-4 h-4 text-orange-500" />;
    }
  };

  return (
    <div className="w-full pb-24 space-y-5 animate-in fade-in duration-200">
      
      {/* 1. HEADER FIXE (AFRISOS v1.0, Inbox, Gear) */}
      <div className="flex items-center justify-between pb-3.5 border-b border-gray-150 dark:border-[#8F7040]/20">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-lg font-serif font-black tracking-widest text-[#C6A15B] uppercase">
              AFRISOS
            </span>
            <span className="text-[10px] bg-gray-100 dark:bg-[#1A1A1A] px-1.5 py-0.5 rounded-md text-gray-500 dark:text-[#D8BC7A]/80 font-bold border border-gray-200 dark:border-[#8F7040]/10">
              v1.0
            </span>
          </div>
          <span className="text-[11px] text-gray-500 dark:text-gray-400 font-extrabold flex items-center gap-1 mt-0.5">
            📍 🇨🇮 {selectedCity.name}
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          {onOpenInbox && (
            <button 
              onClick={onOpenInbox}
              className="p-2.5 rounded-xl bg-gray-100 dark:bg-black/30 border border-gray-200 dark:border-[#8F7040]/30 text-gray-700 dark:text-[#D8BC7A] hover:border-[#C6A15B] transition-all relative"
              title="Boîte de réception"
            >
              <Inbox className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#C6A15B] rounded-full animate-ping" />
            </button>
          )}
          <button 
            onClick={() => onNavigateTab('profile')}
            className="p-2.5 rounded-xl bg-gray-100 dark:bg-black/30 border border-gray-200 dark:border-[#8F7040]/30 text-gray-700 dark:text-[#D8BC7A] hover:border-[#C6A15B] transition-all"
            title="Paramètres & Profil"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. CARTE UTILISATEUR COMPACTE */}
      <div className="p-4 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/25 shadow-sm flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img 
            src={user.avatar} 
            alt={user.name} 
            className="w-11 h-11 rounded-full object-cover border-2 border-[#C6A15B] shrink-0"
          />
          <div className="min-w-0">
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Bonjour,</span>
            <h2 className="text-xs font-black text-gray-900 dark:text-white truncate leading-tight">
              {user.name} 👋
            </h2>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-[10px] font-extrabold text-[#C6A15B]">{user.level}</span>
              <span className="text-[10px] text-gray-300">•</span>
              <span className="text-[10px] font-mono font-bold text-emerald-500 dark:text-emerald-400 bg-emerald-500/5 px-2 py-0.5 rounded-full border border-emerald-500/10">
                {user.trustScore}/100 Confiance
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={onOpenSOS}
          className="px-4.5 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-serif font-black text-xs tracking-wider shadow-lg shadow-red-500/20 flex items-center gap-1.5 shrink-0 animate-pulse active:scale-95 transition-all"
        >
          <span>SOS</span>
        </button>
      </div>

      {/* 3. QUESTION CENTRALE AFRISOS */}
      <div className="space-y-1 py-1">
        <h2 className="text-xl font-serif font-black tracking-wide text-gray-900 dark:text-white leading-tight">
          Que se passe-t-il <br />
          autour de vous ?
        </h2>
        
        <div className="flex items-center gap-1 text-[#C6A15B] font-bold text-xs">
          <span>📍 {selectedCity.name}</span>
        </div>

        <p className="text-xs text-gray-400 dark:text-gray-400 leading-normal pt-1">
          Intelligence territoriale mise à jour en temps réel par les sentinelles.
        </p>
      </div>

      {/* 4. 🧠 CARTE PRINCIPALE — AVANT DE SORTIR (INTELLIGENCE) */}
      <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/30 shadow-sm space-y-4 relative overflow-hidden">
        
        {/* Card Header */}
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span className="text-gray-400 uppercase tracking-widest font-mono">AVANT DE SORTIR</span>
          <button
            onClick={() => onNavigateTab('map')}
            className="text-[#C6A15B] flex items-center gap-1 hover:underline"
          >
            <span>Voir</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        
        <div className="text-center py-2 space-y-2">
          <span className="text-[10px] text-gray-400 uppercase font-extrabold tracking-wider block">RISQUE GÉNÉRAL</span>
          
          {hasInsufficientData ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400 font-extrabold text-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-gray-400 dark:bg-gray-600" />
              <span>Données insuffisantes</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-extrabold text-xs" style={{ backgroundColor: `${generalRisk.color}15`, borderColor: `${generalRisk.color}30`, color: generalRisk.color }}>
              <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: generalRisk.color }} />
              <span>{generalRisk.label.toUpperCase()}</span>
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 text-center space-y-1">
            <span className="text-lg font-black font-mono text-gray-950 dark:text-white block leading-none">
              {hasInsufficientData ? 0 : generalRisk.countNear}
            </span>
            <span className="text-[9px] text-gray-400 leading-tight block">Incidents proches</span>
          </div>

          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 text-center space-y-1">
            <span className="text-lg font-black font-mono text-gray-950 dark:text-white block leading-none">
              {hasInsufficientData ? 0 : generalRisk.interruptedRoutes}
            </span>
            <span className="text-[9px] text-gray-400 leading-tight block">Routes perturbées</span>
          </div>

          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 text-center space-y-1">
            <span className="text-lg font-black font-mono text-gray-950 dark:text-white block leading-none">
              {hasInsufficientData ? 0 : generalRisk.criticalCount}
            </span>
            <span className="text-[9px] text-gray-400 leading-tight block">Météo risques</span>
          </div>
        </div>

        {/* Explanations Factors */}
        <div className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
          <span className="font-extrabold text-gray-700 dark:text-gray-300">Facteurs : </span>
          <span>
            {hasInsufficientData 
              ? "Pas de signalements d'incident récents enregistrés pour cette zone." 
              : generalRisk.mainFactors.join(', ') || "Aucun danger majeur signalé."
            }
          </span>
        </div>

        {/* Conseil block */}
        <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/35 border border-gray-150 dark:border-gray-850 text-xs text-gray-700 dark:text-gray-300 space-y-1">
          <span className="font-black text-[#C6A15B] flex items-center gap-1">
            💡 Conseil
          </span>
          <p className="leading-relaxed">
            {hasInsufficientData 
              ? "La situation semble calme. Restez vigilant et signalez tout événement suspect pour aider la communauté." 
              : generalRisk.advice
            }
          </p>
        </div>

      </div>

      {/* 5. ACTIONS RAPIDES / ACTIONS IMMÉDIATES */}
      <div className="space-y-3">
        <span className="text-xs font-black uppercase text-gray-800 dark:text-[#C6A15B] tracking-wider block">
          Actions rapides
        </span>

        <div className="grid grid-cols-1 gap-2.5">
          {/* SOS Urgence */}
          <button
            onClick={onOpenSOS}
            className="w-full py-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-3 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all font-serif font-black uppercase tracking-wider text-sm group"
          >
            <span className="text-lg animate-pulse">☎</span>
            <span>SOS Urgence</span>
          </button>

          {/* Voir la carte */}
          <button
            onClick={() => onNavigateTab('map')}
            className="w-full py-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-gray-850 hover:border-[#C6A15B]/30 text-gray-800 dark:text-gray-300 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
          >
            <span>🗺 Voir la carte</span>
          </button>
        </div>
      </div>

      {/* 6. 🚨 ALERTES / INCIDENTS À PROXIMITÉ */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase text-gray-800 dark:text-[#C6A15B] tracking-wider">
            Incidents à proximité
          </span>
          <button
            onClick={() => onNavigateTab('map')}
            className="text-xs font-bold text-[#C6A15B] flex items-center gap-0.5 hover:underline"
          >
            <span>Tout voir</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {incidents.length === 0 ? (
            <div className="p-6 rounded-3xl bg-emerald-500/5 border border-emerald-500/10 text-center space-y-1">
              <span className="text-lg">✓</span>
              <h4 className="text-xs font-black text-emerald-500">Aucun incident majeur à proximité</h4>
              <p className="text-[10px] text-gray-400">La situation semble calme actuellement.</p>
            </div>
          ) : (
            incidents.slice(0, 2).map((inc) => {
              const isConfirmed = inc.confidenceStatus === 'confirme';
              const isPending = inc.confidenceStatus === 'en_verification';
              const isRejected = inc.confidenceStatus === 'peu_fiable';
              
              let indicatorColor = '🟡';
              if (isConfirmed) indicatorColor = '🔴';
              else if (isRejected) indicatorColor = '🟢';

              let statusText = inc.title;
              if (isPending) statusText = `Signalement en vérification`;
              else if (isConfirmed) {
                if (inc.type === 'coupure' || inc.type === 'accident' || inc.type === 'inondation' || inc.type === 'incendie') {
                  statusText = inc.title;
                } else {
                  statusText = `Route perturbée`;
                }
              }

              return (
                <div
                  key={inc.id}
                  onClick={() => onNavigateTab('map')}
                  className="p-4 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-150 dark:border-gray-850 shadow-sm flex items-center justify-between cursor-pointer hover:border-[#C6A15B]/30 transition-all group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-black text-xs text-gray-900 dark:text-white">
                      <span>{indicatorColor}</span>
                      <span className="truncate">{statusText}</span>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1 leading-normal">
                      {inc.location.addressName} • {formatTimeAgo(inc.createdAt)}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-400 dark:text-[#C6A15B] group-hover:translate-x-1 transition-transform" />
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 7. 🧠 RÉSUMÉ DU MOTEUR AFRISOS */}
      <div className="space-y-3">
        <span className="text-xs font-black uppercase text-gray-800 dark:text-[#C6A15B] tracking-wider block">
          🧠 Résumé du moteur AfriSOS
        </span>

        <div 
          onClick={() => onOpenIntelligence && onOpenIntelligence()}
          className="p-5 rounded-3xl bg-gradient-to-br from-[#121212] to-[#1F1F1F] border border-[#C6A15B]/25 shadow-xl text-xs space-y-3 cursor-pointer hover:border-[#C6A15B]/45 transition-all group"
        >
          <div className="flex items-center justify-between border-b border-gray-800 pb-2">
            <span className="font-serif font-black tracking-wider text-[#C6A15B]">AFRISOS INTELLIGENCE</span>
            <span className="text-[9px] font-mono text-gray-400">ENGINE v2.2</span>
          </div>

          {hasActiveDanger ? (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <span className="text-lg">🔴</span>
                <span className="font-extrabold text-red-500 uppercase tracking-wide">ACTIVITÉ INHABITUELLE</span>
              </div>
              <p className="text-gray-300 leading-relaxed text-[11px]">
                Plusieurs signalements convergent dans votre secteur géographique. Le moteur d'analyse recommande une vigilance accrue.
              </p>
              <span className="text-[11px] font-bold text-[#C6A15B] group-hover:underline flex items-center gap-1">
                <span>Consulter l'analyse</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          ) : (
            <div className="space-y-3 animate-in fade-in duration-200">
              <span className="text-gray-400 block font-bold text-[10px] uppercase">Situation actuelle</span>
              
              <div className="flex items-center gap-2">
                <span className="text-lg">🟢</span>
                <span className="font-extrabold text-emerald-400 uppercase tracking-wide">Aucun signal critique détecté</span>
              </div>
              <p className="text-gray-300 leading-relaxed text-[11px]">
                Les données disponibles indiquent une situation globalement calme autour de votre zone.
              </p>
              <span className="text-[11px] font-bold text-[#C6A15B] group-hover:underline flex items-center gap-1">
                <span>Voir l'analyse complète</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 8. 🛰️ SENTINELLES */}
      <div className="space-y-3">
        <span className="text-xs font-black uppercase text-gray-800 dark:text-[#C6A15B] tracking-wider block">
          Communauté AfriSOS
        </span>

        <div 
          onClick={() => onOpenSentinelHub && onOpenSentinelHub()}
          className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/25 shadow-sm space-y-3 cursor-pointer hover:border-[#C6A15B]/30 transition-all group"
        >
          <div className="flex items-center gap-2 text-gray-900 dark:text-white">
            <span className="text-xl">🛰️</span>
            <h4 className="text-xs font-black uppercase tracking-wider font-serif">Sentinelles actives</h4>
          </div>
          
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            <strong>12 sentinelles</strong> participent actuellement à la surveillance active et à la validation des alertes de votre région.
          </p>

          <div className="pt-1 flex items-center gap-1 text-xs font-bold text-[#C6A15B] group-hover:underline">
            <span>Voir les activités</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 9. SERVICES — VERSION COMPACTE */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase text-gray-800 dark:text-[#C6A15B] tracking-wider">
            Services AfriSOS
          </span>
          {onOpenServices && (
            <button
              onClick={onOpenServices}
              className="text-xs font-bold text-[#C6A15B] hover:underline flex items-center gap-0.5"
            >
              <span>Voir tout</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Mon Trajet (Trip Protection) */}
          <button
            onClick={onOpenTripProtection}
            className="p-4 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-gray-850 hover:border-[#C6A15B]/30 shadow-sm flex flex-col items-center justify-center text-center gap-2 transition-all active:scale-98 group"
          >
            <span className="text-xl group-hover:scale-105 transition-transform">🧭</span>
            <span className="text-xs font-bold text-gray-900 dark:text-white">
              Mon trajet
            </span>
          </button>

          {/* Services Pro */}
          <button
            onClick={() => {
              if (onOpenServices) onOpenServices();
              else onNavigateTab('profile'); // Fail-safe to profile where Pro Space is
            }}
            className="p-4 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-gray-850 hover:border-[#C6A15B]/30 shadow-sm flex flex-col items-center justify-center text-center gap-2 transition-all active:scale-98 group"
          >
            <span className="text-xl group-hover:scale-105 transition-transform">💼</span>
            <span className="text-xs font-bold text-gray-900 dark:text-white">
              Services Pro
            </span>
          </button>
        </div>
      </div>

      {/* 10. IDENTITÉ AFRISOS */}
      <div className="py-8 flex flex-col items-center text-center space-y-4 border-t border-gray-150 dark:border-gray-850 relative overflow-hidden">
        {/* Discret Map-of-Africa background vector trace / decorative emblem */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-5 pointer-events-none text-gray-400">
          <svg className="w-40 h-40" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
          </svg>
        </div>

        <div className="w-12 h-12 rounded-full bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] flex items-center justify-center text-black font-serif font-black text-xl shadow-lg relative z-10">
          A
        </div>

        <div className="space-y-1 relative z-10">
          <h3 className="text-sm font-serif font-black tracking-widest text-gray-900 dark:text-white">AFRISOS</h3>
          <p className="text-[10px] font-black uppercase tracking-widest text-[#C6A15B]">VOTRE SÉCURITÉ, NOTRE COMMUNAUTÉ.</p>
        </div>

        <div className="space-y-1 relative z-10">
          <p className="text-[11px] text-gray-400">Intelligence territoriale pour l'Afrique</p>
          <span className="text-lg block">🇨🇮</span>
        </div>
      </div>

    </div>
  );
};
