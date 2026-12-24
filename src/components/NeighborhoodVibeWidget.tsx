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
  /** Position de l'utilisateur : si connue, seuls les signalements proches sont comptés. */
  userPosition?: { lat: number; lng: number } | null;
  /** Rayon (km) autour de l'utilisateur. 5 km par défaut. */
  radiusKm?: number;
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

/** Distance à vol d'oiseau en km (formule de haversine). */
function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const NeighborhoodVibeWidget: React.FC<NeighborhoodVibeWidgetProps> = ({
  incidents,
  userPosition = null,
  radiusKm = 5,
  cityName = 'Secteur Actuel',
  className = '',
  onSelectIncidentFilter
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Filtrer les incidents actifs (non résolus, non terminés)
  const activeIncidents = useMemo(() => {
    return (incidents || []).filter(inc => {
      if (userPosition) {
        const lat = inc.location?.lat;
        const lng = inc.location?.lng;
        if (typeof lat !== 'number' || typeof lng !== 'number') return false;
        if (distanceKm(userPosition.lat, userPosition.lng, lat, lng) > radiusKm) return false;
      }
      const status = (inc.status || inc.currentStatus || inc.intelligenceStatus || '').toString().toUpperCase();
      return status !== 'RESOLVED' && status !== 'EXPIRED' && status !== 'TERMINE' && status !== 'FINISH';
    });
  }, [incidents, userPosition, radiusKm]);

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
          : `${totalCount} incidents actifs${userPosition ? ` à moins de ${radiusKm} km` : ''}`,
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
        subtitle: `${totalCount} incident(s)${userPosition ? ` à moins de ${radiusKm} km` : ' à proximité'}`,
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
        subtitle: userPosition ? `Aucun signalement actif à moins de ${radiusKm} km` : 'Aucun signalement actif dans la ville',
        score: 98,
        badgeBg: 'bg-emerald-500/15 light:bg-emerald-100/90',
        badgeBorder: 'border-emerald-500/40 light:border-emerald-400',
        textColor: 'text-emerald-400 light:text-emerald-800',
        dotColor: 'bg-emerald-400',
        glowColor: 'shadow-emerald-500/20',
        IconComponent: ShieldCheck,
        advice: 'Aucun signalement près de toi pour le moment. Cela ne garantit pas que tout est sûr : reste attentif.'
      };
    }
  }, [activeIncidents, criticalCount, userPosition, radiusKm]);

  const { IconComponent } = vibeConfig;

  return (
    <div className={`relative pointer-events-auto z-[430] max-w-full ${className}`}>
      {/* BOUTON FLOTTANT DU BAROMÈTRE (GLASSMORPHISM PILL) */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`flex items-center gap-2 px-3 py-1.5 max-w-full rounded-full backdrop-blur-md border shadow-lg transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} ${vibeConfig.glowColor}`}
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
        <div className="absolute top-9 left-0 w-[240px] xs:w-[260px] max-w-[calc(100vw-32px)] p-2.5 rounded-xl bg-[#0A0A0A]/95 light:bg-[#FFFFFF]/98 backdrop-blur-xl border border-gray-800 light:border-[#E5E0D5] shadow-2xl z-[450] animate-in fade-in zoom-in-95 duration-200 text-[#171513] dark:text-white space-y-1.5 font-sans">
          
          {/* Header Popover */}
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className={`p-1 rounded-lg ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} border shrink-0`}>
                <Radio className={`w-3 h-3 ${vibeConfig.textColor} animate-pulse`} />
              </div>
              <div className="min-w-0">
                <h4 className="text-[9.5px] font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] font-mono flex items-center gap-1 leading-tight">
                  Baromètre Hyperlocal
                </h4>
                <p className="text-[9px] font-bold text-gray-300 light:text-gray-700 flex items-center gap-1 truncate">
                  <MapPin className="w-2.5 h-2.5 text-[#D4AF37] shrink-0" />
                  <span className="truncate">{cityName}</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsExpanded(false)}
              className="p-1 rounded-full hover:bg-white/10 light:hover:bg-black/5 text-gray-400 cursor-pointer transition-colors shrink-0 ml-1"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Score & Gauge */}
          <div className={`p-2 rounded-lg border ${vibeConfig.badgeBg} ${vibeConfig.badgeBorder} space-y-1`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <IconComponent className={`w-3.5 h-3.5 ${vibeConfig.textColor}`} />
                <span className={`text-[11px] font-extrabold ${vibeConfig.textColor}`}>
                  {vibeConfig.title}
                </span>
              </div>

            </div>

            <p className="text-[9.5px] text-gray-300 light:text-gray-700 font-medium leading-tight">
              {vibeConfig.subtitle}
            </p>
          </div>

          {/* Conseils citoyens */}
          <div className="p-1.5 rounded-lg bg-gray-900/60 light:bg-gray-100/80 border border-gray-800 light:border-gray-200 text-[9px] space-y-0.5">
            <div className="flex items-center gap-1 font-bold text-gray-200 light:text-gray-800">
              <Info className="w-2.5 h-2.5 text-[#D4AF37] shrink-0" />
              <span>Conseil :</span>
            </div>
            <p className="text-gray-400 light:text-gray-600 leading-snug text-[9px]">
              {vibeConfig.advice}
            </p>
          </div>

          {/* Liste condensée des incidents actifs s'il y en a */}
          {activeIncidents.length > 0 && (
            <div className="space-y-0.5">
              <span className="text-[8.5px] font-mono uppercase text-gray-400 light:text-gray-600 tracking-wider">
                Signalements actifs ({activeIncidents.length})
              </span>
              <div className="max-h-16 overflow-y-auto space-y-1 pr-0.5 font-sans">
                {activeIncidents.slice(0, 3).map((inc) => (
                  <div 
                    key={inc.id} 
                    className="p-1 rounded-md bg-black/40 light:bg-white border border-gray-800 light:border-gray-200 text-[9px] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1 truncate">
                      <span className="text-[9px]">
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
                    <span className={`text-[8px] font-mono px-1 py-0.2 rounded ${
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
          <div className="pt-0.5 border-t border-gray-800 light:border-gray-200 flex items-center justify-between text-[8px] font-mono text-gray-400 light:text-gray-500">
            <span className="flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 text-[#D4AF37]" />
              Mise à jour automatique
            </span>
            <span>En direct</span>
          </div>

        </div>
      )}
    </div>
  );
};
