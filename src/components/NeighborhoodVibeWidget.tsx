import React, { useState, useMemo } from 'react';
import { Incident } from '../types';
import { 
  ShieldCheck, 
  AlertTriangle, 
  Siren, 
  Activity, 
  ChevronDown, 
  ChevronUp, 
  X, 
  MapPin, 
  Radio, 
  Info,
  Sparkles,
  Flame,
  ShieldAlert
} from 'lucide-react';

interface NeighborhoodVibeWidgetProps {
  incidents: Incident[];
  cityName?: string;
  className?: string;
  onSelectIncidentFilter?: (category: string) => void;
}

export type VibeStateLevel = 'calme' | 'attention' | 'tendu';

export interface VibeStatusConfig {
  level: VibeStateLevel;
  title: string;
  shortLabel: string;
  subtitle: string;
  score: number;
  badgeBg: string;
  badgeBorder: string;
  textColor: string;
  dotColor: string;
  glowColor: string;
  IconComponent: React.ElementType;
  advice: string;
}

export const NeighborhoodVibeWidget: React.FC<NeighborhoodVibeWidgetProps> = ({
  incidents,
  cityName = 'Secteur Actuel',
  className = '',
  onSelectIncidentFilter
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Filtrer les incidents actifs (non résolus, non terminés)
  const activeIncidents = useMemo(() => {
    return (incidents || []).filter(inc => {
      const status = (inc.status || inc.currentStatus || inc.intelligenceStatus || '').toString().toUpperCase();
      return status !== 'RESOLVED' && status !== 'EXPIRED' && status !== 'TERMINE' && status !== 'FINISH';
    });
  }, [incidents]);

  // Compter les incidents critiques/élevés vs modérés/faibles
  const criticalCount = useMemo(() => {
    return activeIncidents.filter(i => i.severity === 'critique' || i.severity === 'eleve').length;
  }, [activeIncidents]);

  const moderateCount = useMemo(() => {
    return activeIncidents.filter(i => i.severity === 'modere' || i.severity === 'faible' || !i.severity).length;
  }, [activeIncidents]);

  // Calcul du baromètre selon le cahier des charges :
  // 🟢 "Calme vert" (0 incident majeur)
  // 🟡 "Fluide / Attention" (1 à 2 incidents modérés)
  // 🔴 "Dense / Tendu" (> 2 incidents ou >= 1 incident critique/sévère)
  const vibeConfig: VibeStatusConfig = useMemo(() => {
    const totalCount = activeIncidents.length;

    if (criticalCount > 0 || totalCount > 2) {
      // 🔴 State 3: Dense / Tendu
      return {
        level: 'tendu',
        title: 'Dense / Tendu',
        shortLabel: 'Tendu',
        subtitle: criticalCount > 0 
          ? `${criticalCount} alerte(s) critique(s) en cours` 
          : `${totalCount} incidents actifs signalés`,
        score: Math.max(15, 100 - (criticalCount * 30 + totalCount * 15)),
        badgeBg: 'bg-rose-500/15 light:bg-rose-100/90',
        badgeBorder: 'border-rose-500/40 light:border-rose-400',
        textColor: 'text-rose-400 light:text-rose-800',
        dotColor: 'bg-rose-500',
        glowColor: 'shadow-rose-500/20',
        IconComponent: Siren,
        advice: 'Prudence recommandée dans le secteur. Évitez les zones d’attroupements ou de perturbations signalées.'
      };
    } else if (totalCount >= 1 && totalCount <= 2) {
      // 🟡 State 2: Fluide / Attention
      return {
        level: 'attention',
        title: 'Fluide / Attention',
        shortLabel: 'Attention',
        subtitle: `${totalCount} incident(s) modéré(s) à proximité`,
        score: Math.max(60, 95 - totalCount * 12),
        badgeBg: 'bg-amber-500/15 light:bg-amber-100/90',
        badgeBorder: 'border-amber-500/40 light:border-amber-400',
        textColor: 'text-amber-400 light:text-amber-800',
        dotColor: 'bg-amber-400',
        glowColor: 'shadow-amber-500/20',
        IconComponent: ShieldAlert,
        advice: 'Circulation globale fluide. Rester attentif aux signalements récents sur votre trajet.'
      };
    } else {
      // 🟢 State 1: Calme vert
      return {
        level: 'calme',
        title: 'Calme vert',
        shortLabel: 'Calme',
        subtitle: '0 incident majeur — Secteur serein',
        score: 98,
        badgeBg: 'bg-emerald-500/15 light:bg-emerald-100/90',
        badgeBorder: 'border-emerald-500/40 light:border-emerald-400',
        textColor: 'text-emerald-400 light:text-emerald-800',
        dotColor: 'bg-emerald-400',
        glowColor: 'shadow-emerald-500/20',
        IconComponent: ShieldCheck,
        advice: 'Aucune perturbation notable recensée. L’ambiance sécuritaire du quartier est excellente.'
      };
    }
  }, [activeIncidents, criticalCount]);

  const { IconComponent } = vibeConfig;

  return (
    <div className={`relative pointer-events-auto z-[430] ${className}`}>
      {/* BOUTON FLOTTANT DU BAROMÈTRE (GLASSMORPHISM PILL) */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-md border shadow-lg transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} ${vibeConfig.glowColor}`}
        title="Baromètre Communautaire Hyperlocal — Cliquez pour voir les détails"
      >
        {/* Signal Lumineux clignotant / Pulse */}
        <div className="relative flex items-center justify-center shrink-0">
          <span className={`w-2.5 h-2.5 rounded-full ${vibeConfig.dotColor} animate-ping absolute opacity-75`} />
          <span className={`w-2.5 h-2.5 rounded-full ${vibeConfig.dotColor} relative`} />
        </div>

        {/* Icône du statut */}
        <IconComponent className={`w-4 h-4 shrink-0 ${vibeConfig.textColor}`} />

        {/* Libellé du quartier & Vibe */}
        <div className="flex items-center gap-1.5 text-xs font-bold truncate max-w-[170px] xs:max-w-[220px]">
          <span className="text-gray-300 light:text-[#2A2723] font-mono text-[10.5px] uppercase tracking-wider hidden xs:inline">
            Vibe :
          </span>
          <span className={`font-black ${vibeConfig.textColor} truncate`}>
            {vibeConfig.title}
          </span>
        </div>

        {/* Flèche d'expansion */}
        <div className={`text-gray-400 light:text-gray-600 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>
          <ChevronDown className="w-3.5 h-3.5" />
        </div>
      </button>

      {/* DÉTAILS EXPANDED / GLASS CARD MODAL */}
      {isExpanded && (
        <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[310px] xs:w-[350px] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FFFFFF]/98 backdrop-blur-xl border border-gray-800 light:border-[#E5E0D5] shadow-2xl z-[450] animate-in fade-in zoom-in-95 duration-200 text-[#171513] dark:text-white space-y-3">
          
          {/* Header Popover */}
          <div className="flex items-start justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-2xl ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} border`}>
                <Radio className={`w-4 h-4 ${vibeConfig.textColor} animate-pulse`} />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] font-mono flex items-center gap-1">
                  Baromètre Hyperlocal
                </h4>
                <p className="text-[11px] font-bold text-gray-300 light:text-gray-700 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                  <span className="truncate max-w-[200px]">{cityName}</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsExpanded(false)}
              className="p-1.5 rounded-full hover:bg-white/10 light:hover:bg-black/5 text-gray-400 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Score & Gauge */}
          <div className={`p-3 rounded-2xl border ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} space-y-2`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconComponent className={`w-5 h-5 ${vibeConfig.textColor}`} />
                <span className={`text-sm font-extrabold ${vibeConfig.textColor}`}>
                  {vibeConfig.title}
                </span>
              </div>

              <div className="text-right">
                <span className="text-xs font-mono font-black text-[#D4AF37]">
                  {vibeConfig.score}/100
                </span>
                <span className="block text-[9px] font-mono text-gray-400 light:text-gray-600 uppercase">
                  Sérénité
                </span>
              </div>
            </div>

            {/* Barre de progression */}
            <div className="w-full h-1.5 rounded-full bg-black/40 light:bg-black/10 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${vibeConfig.dotColor}`}
                style={{ width: `${vibeConfig.score}%` }}
              />
            </div>

            <p className="text-[11px] text-gray-300 light:text-gray-700 font-medium leading-tight">
              {vibeConfig.subtitle}
            </p>
          </div>

          {/* Conseils citoyens */}
          <div className="p-2.5 rounded-2xl bg-gray-900/60 light:bg-gray-100/80 border border-gray-800 light:border-gray-200 text-[11px] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-gray-200 light:text-gray-800">
              <Info className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Conseil Sentinelle :</span>
            </div>
            <p className="text-gray-400 light:text-gray-600 leading-snug">
              {vibeConfig.advice}
            </p>
          </div>

          {/* Liste condensée des incidents actifs s'il y en a */}
          {activeIncidents.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-gray-400 light:text-gray-600 tracking-wider">
                Signalements actifs ({activeIncidents.length})
              </span>
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1 font-sans">
                {activeIncidents.slice(0, 3).map((inc) => (
                  <div 
                    key={inc.id} 
                    className="p-1.5 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-gray-200 text-[11px] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-xs">
                        {inc.type === 'accident' ? '🚗' :
                         inc.type === 'incendie' ? '🔥' :
                         inc.type === 'inondation' ? '🌧️' :
                         inc.type === 'danger' ? '🚨' :
                         inc.type === 'route_bloquee' ? '🚧' : '📍'}
                      </span>
                      <span className="font-bold truncate text-gray-200 light:text-gray-800">
                        {inc.title || inc.type}
                      </span>
                    </div>
                    <span className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded-md ${
                      inc.severity === 'critique' || inc.severity === 'eleve'
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {inc.severity || 'modéré'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer temps réel */}
          <div className="pt-1 border-t border-gray-800 light:border-gray-200 flex items-center justify-between text-[9.5px] font-mono text-gray-400 light:text-gray-500">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#D4AF37]" />
              Réseau Citoyen Sentinelle
            </span>
            <span>Mise à jour en direct</span>
          </div>

        </div>
      )}
    </div>
  );
};
