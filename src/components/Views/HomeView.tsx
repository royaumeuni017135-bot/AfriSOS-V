import React from 'react';
import { Briefcase,   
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
  ChevronRight
 } from 'lucide-react';
import {  Incident, SentinelleUser, CityPreset, IncidentType } from '../../types';
import {  calculateGeneralRisk, formatTimeAgo } from '../../utils/storage';

interface HomeViewProps {
  user: SentinelleUser;
  incidents: Incident[];
  selectedCity: CityPreset;
  onNavigateTab: (tab: 'map' | 'report' | 'alerts' | 'profile') => void;
  onOpenSOS: () => void;
  onOpenCopilot: () => void;
  onOpenExplore: () => void;
  onOpenServices?: () => void;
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
  onOpenServices,
  onVoteIncident,
  onShareIncident
}) => {
  const generalRisk = calculateGeneralRisk(incidents);

  // Get incident category icon
  const getCategoryIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident': return <Car className="w-4 h-4 text-amber-400" />;
      case 'inondation': return <Droplets className="w-4 h-4 text-blue-400" />;
      case 'incendie': return <Flame className="w-4 h-4 text-red-500" />;
      case 'coupure': return <Zap className="w-4 h-4 text-[#D4AF37]" />;
      default: return <AlertTriangle className="w-4 h-4 text-orange-400" />;
    }
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* 1. Header Greeting & User Rank Bar */}
      <div className="flex items-center justify-between bg-gradient-to-r from-[#121212] via-[#000000] to-[#121212] light:from-white light:to-gray-50 p-4 rounded-2xl border border-gray-800 light:border-gray-200 shadow-md">
        <div className="flex items-center gap-3">
          <img 
            src={user.avatar} 
            alt={user.name} 
            className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shadow-md shrink-0"
          />
          <div>
            <h1 className="text-base font-extrabold text-white light:text-gray-900 leading-tight">
              Bonjour, {user.name.split(' ')[0]} 👋
            </h1>
            <p className="text-xs text-gray-400 light:text-gray-600 flex items-center gap-1.5 mt-0.5">
              <span className="font-semibold text-[#D4AF37]">{user.level}</span>
              <span>•</span>
              <span className="text-[11px] bg-[#D4AF37]/15 text-[#D4AF37] px-2 py-0.2 rounded-full font-mono font-bold">
                {user.trustScore}/100 Confiance
              </span>
            </p>
          </div>
        </div>

        {/* Quick SOS Trigger */}
        <button
          onClick={onOpenSOS}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-red-600 to-red-700 text-white font-extrabold text-xs shadow-lg shadow-red-600/30 hover:scale-105 active:scale-95 transition-all"
        >
          <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
          <span>SOS</span>
        </button>
      </div>

      {/* 2. "Que se passe-t-il autour de vous ?" - Situation Summary Header */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-white light:text-gray-900 tracking-wide font-serif">
            Que se passe-t-il autour de vous ?
          </h2>
          <span className="text-[11px] text-[#D4AF37] font-semibold flex items-center gap-1">
            <MapPin className="w-3 h-3" /> {selectedCity.name}
          </span>
        </div>
        <p className="text-xs text-gray-400 light:text-gray-600 px-1">
          Intelligence territoriale mise à jour en temps réel par les sentinelles.
        </p>
      </div>

      {/* 3. "Avant de sortir" Card (Powered by AfriSOS Intelligence) */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-[#1A1A1A] via-[#121212] to-[#1A1A1A] light:from-amber-50 light:to-orange-50 border border-[#D4AF37]/40 light:border-amber-200 shadow-xl relative overflow-hidden">
        
        <div className="flex items-start justify-between mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold tracking-widest text-[#D4AF37] light:text-amber-800 font-mono">
                AVANT DE SORTIR — AFRISOS INTELLIGENCE
              </span>
              <span className="px-1.5 py-0.2 text-[9px] font-mono font-bold rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                Score: {generalRisk.score}/100
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span 
                className="w-3 h-3 rounded-full animate-ping shrink-0"
                style={{ backgroundColor: generalRisk.color }}
              />
              <h3 className="text-base font-extrabold text-white light:text-gray-900">
                Risque général : <span style={{ color: generalRisk.color }}>{generalRisk.label}</span>
              </h3>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('map')}
            className="flex items-center gap-1 text-xs font-bold text-[#D4AF37] hover:underline shrink-0"
          >
            <span>Voir Carte</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Situation Stats & Trend Grid */}
        <div className="grid grid-cols-3 gap-2 my-3">
          <div className="p-2.5 rounded-xl bg-black/40 light:bg-white/80 border border-gray-800 light:border-amber-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="text-sm font-black text-white light:text-gray-900 block leading-none">
                {generalRisk.countNear}
              </span>
              <span className="text-[9px] text-gray-400 light:text-gray-600">Incidents proches</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-black/40 light:bg-white/80 border border-gray-800 light:border-amber-100 flex items-center gap-2">
            <Car className="w-4 h-4 text-orange-400 shrink-0" />
            <div>
              <span className="text-sm font-black text-white light:text-gray-900 block leading-none">
                {generalRisk.interruptedRoutes}
              </span>
              <span className="text-[9px] text-gray-400 light:text-gray-600">Axes perturbés</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-black/40 light:bg-white/80 border border-gray-800 light:border-amber-100 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <div>
              <span className="text-xs font-bold text-[#D4AF37] block leading-none truncate">
                {generalRisk.trend.label}
              </span>
              <span className="text-[9px] text-gray-400 light:text-gray-600">Tendance</span>
            </div>
          </div>
        </div>

        {/* Main Explicable Risk Factors */}
        {generalRisk.mainFactors.length > 0 && (
          <div className="mb-3 p-2 rounded-xl bg-black/30 light:bg-white/60 border border-gray-800/60 light:border-amber-100 text-[11px] text-gray-300 light:text-gray-700 space-y-1">
            <span className="text-[10px] uppercase font-bold text-[#D4AF37] light:text-amber-800 block">Facteurs explicatifs :</span>
            <ul className="list-disc list-inside space-y-0.5 text-[10px]">
              {generalRisk.mainFactors.map((factor, idx) => (
                <li key={idx}>{factor}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Recommendation Conseil */}
        <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 light:bg-amber-100/70 border border-[#D4AF37]/30 text-xs font-medium text-gray-200 light:text-gray-800 flex items-center gap-2">
          <span className="text-base">💡</span>
          <span><strong>Conseil :</strong> {generalRisk.advice}</span>
        </div>
      </div>

      {/* 4. Quick Action Shortcuts Grid */}
      <div className="grid grid-cols-4 gap-2">
        <button
          onClick={() => onNavigateTab('report')}
          className="p-3 rounded-2xl bg-gradient-to-br from-[#1F190B] to-[#121212] light:bg-amber-100/60 border border-[#D4AF37]/40 flex flex-col items-center text-center gap-1.5 transition-all hover:scale-105 active:scale-95 shadow-md group"
        >
          <PlusCircle className="w-6 h-6 text-[#D4AF37] group-hover:rotate-90 transition-transform" />
          <span className="text-xs font-bold text-white light:text-gray-900">Signaler</span>
          <span className="text-[9px] text-gray-400 light:text-gray-600">&lt; 15 secondes</span>
        </button>

        <button
          onClick={onOpenCopilot}
          className="p-3 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 flex flex-col items-center text-center gap-1.5 transition-all hover:scale-105 active:scale-95 shadow-md"
        >
          <Bot className="w-6 h-6 text-[#D4AF37]" />
          <span className="text-xs font-bold text-white light:text-gray-900">Copilot IA</span>
          <span className="text-[9px] text-gray-400 light:text-gray-600">Résumé intelligent</span>
        </button>

        <button
          onClick={onOpenExplore}
          className="p-3 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 flex flex-col items-center text-center gap-1.5 transition-all hover:scale-105 active:scale-95 shadow-md"
        >
          <Compass className="w-6 h-6 text-sky-400" />
          <span className="text-xs font-bold text-white light:text-gray-900">Explorer</span>
          <span className="text-[9px] text-gray-400 light:text-gray-600">Quartiers & Offres</span>
        </button>

        <button
          onClick={onOpenServices}
          className="p-3 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 flex flex-col items-center text-center gap-1.5 transition-all hover:scale-105 active:scale-95 shadow-md"
        >
          <Briefcase className="w-6 h-6 text-emerald-400" />
          <span className="text-xs font-bold text-white light:text-gray-900">Services</span>
          <span className="text-[9px] text-gray-400 light:text-gray-600">Assistance Pro</span>
        </button>
  
      </div>

      {/* 5. Recent Incidents Feed with Verification Actions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-white light:text-gray-900 tracking-wide font-serif">
            Incidents Récents & Vérifications
          </h2>
          <button
            onClick={() => onNavigateTab('map')}
            className="text-xs text-[#D4AF37] font-semibold flex items-center gap-1 hover:underline"
          >
            <span>Tout voir sur la carte</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {incidents.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#121212] text-center text-gray-400 text-xs">
            Aucun incident actif à {selectedCity.name}. Soyez le premier à signaler !
          </div>
        ) : (
          incidents.slice(0, 4).map((incident) => {
            const isConfirmed = incident.confidenceStatus === 'confirme';
            const isPending = incident.confidenceStatus === 'en_verification';

            return (
              <div
                key={incident.id}
                className="p-4 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 shadow-md space-y-2.5 transition-all hover:border-[#D4AF37]/50"
              >
                {/* Incident Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-gray-800/80 light:bg-gray-100 border border-gray-700 light:border-gray-200 shrink-0">
                      {getCategoryIcon(incident.type)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white light:text-gray-900 leading-snug">
                        {incident.title}
                      </h3>
                      <p className="text-[11px] text-gray-400 light:text-gray-600 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#D4AF37]" />
                        <span>{incident.location.addressName}</span>
                      </p>
                    </div>
                  </div>

                  {/* Confidence Status Pill */}
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border ${
                    isConfirmed 
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : isPending
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : 'bg-red-500/15 text-red-400 border-red-500/30'
                  }`}>
                    {isConfirmed ? '🟢 Confirmé' : isPending ? '🟡 En cours' : '🔴 Contesté'}
                  </span>
                </div>

                {/* Description */}
                <p className="text-xs text-gray-300 light:text-gray-700 line-clamp-2">
                  {incident.description}
                </p>

                {/* Media Preview if attached */}
                {incident.mediaUrl && (
                  <div className="relative rounded-xl overflow-hidden max-h-36 border border-gray-800">
                    <img 
                      src={incident.mediaUrl} 
                      alt="Aperçu incident" 
                      className="w-full h-36 object-cover"
                    />
                    <span className="absolute bottom-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/70 text-white backdrop-blur">
                      📸 Photo envoyée
                    </span>
                  </div>
                )}

                {/* Footer Meta & Community Voting */}
                <div className="pt-2 border-t border-gray-800/70 light:border-gray-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[11px] text-gray-400 light:text-gray-500">
                    <Clock className="w-3 h-3" />
                    <span>{formatTimeAgo(incident.createdAt)}</span>
                    <span>•</span>
                    <span className="font-medium text-gray-300 light:text-gray-700">{incident.authorName}</span>
                  </div>

                  {/* Vote & Share Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onVoteIncident(incident.id, 'confirm')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold text-[11px] transition-all ${
                        incident.userVoted === 'confirm'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-gray-800/80 light:bg-gray-100 text-gray-300 light:text-gray-700 hover:text-emerald-400'
                      }`}
                      title="Confirmer cet incident"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>{incident.confirmationsCount}</span>
                    </button>

                    <button
                      onClick={() => onVoteIncident(incident.id, 'contest')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold text-[11px] transition-all ${
                        incident.userVoted === 'contest'
                          ? 'bg-red-600 text-white'
                          : 'bg-gray-800/80 light:bg-gray-100 text-gray-300 light:text-gray-700 hover:text-red-400'
                      }`}
                      title="Contester cet incident"
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>{incident.contestationsCount}</span>
                    </button>

                    <button
                      onClick={() => onShareIncident(incident)}
                      className="p-1.5 rounded-xl bg-gray-800/80 light:bg-gray-100 text-gray-300 light:text-gray-700 hover:text-[#D4AF37]"
                      title="Partager"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

              </div>
            );
          })
        )}
      </div>

    </div>
  );
};
