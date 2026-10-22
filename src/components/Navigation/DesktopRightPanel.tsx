import React, { useState } from 'react';
import { 
  ShieldAlert, 
  MapPin, 
  Maximize2, 
  AlertTriangle, 
  Radio, 
  Clock, 
  Flame, 
  Activity
} from 'lucide-react';
import { Alert, Incident, CityPreset } from '../../types';
import { formatTimeAgo } from '../../utils/storage';

interface DesktopRightPanelProps {
  alerts: Alert[];
  incidents: Incident[];
  selectedCity: CityPreset;
  onOpenMap: () => void;
  onOpenSOS: () => void;
  onSelectIncident?: (incident: Incident) => void;
}

export const DesktopRightPanel: React.FC<DesktopRightPanelProps> = ({
  alerts,
  incidents,
  selectedCity,
  onOpenMap,
  onOpenSOS,
  onSelectIncident
}) => {
  const [mapHovered, setMapHovered] = useState(false);

  // Filtrer les alertes récentes ou incidents de la ville sélectionnée
  const activeAlerts = (alerts || []).filter(a => a.status === 'ACTIVE' || !a.status);
  const recentAlertsList = activeAlerts.slice(0, 4);

  // Incidents récents pour l'aperçu dynamique
  const recentIncidents = (incidents || []).slice(0, 5);

  const getSeverityBadge = (severity?: string) => {
    switch (severity?.toLowerCase()) {
      case 'critique':
      case 'danger':
        return {
          bg: 'bg-red-500/20 light:bg-red-100',
          text: 'text-red-400 light:text-red-700',
          border: 'border-red-500/30'
        };
      case 'eleve':
      case 'high':
        return {
          bg: 'bg-amber-500/20 light:bg-amber-100',
          text: 'text-amber-400 light:text-amber-700',
          border: 'border-amber-500/30'
        };
      default:
        return {
          bg: 'bg-blue-500/20 light:bg-blue-100',
          text: 'text-blue-400 light:text-blue-700',
          border: 'border-blue-500/30'
        };
    }
  };

  return (
    <aside 
      aria-label="Panneau latéral d'alerte et de carte"
      className="w-full h-full flex flex-col justify-between bg-[#0C101A] light:bg-[#FBF9F4] border-l border-white/10 light:border-[#E5E0D5] p-4 select-none overflow-hidden"
    >
      <div className="space-y-5 overflow-y-auto pr-1">
        
        {/* 1. SECTION : CARTE EN DIRECT */}
        <section aria-labelledby="section-live-map">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <h2 id="section-live-map" className="text-[11px] font-black uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322]">
                Carte en direct
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenMap}
              className="text-[10px] font-bold text-gray-400 light:text-gray-600 hover:text-[#D4AF37] light:hover:text-[#8C7322] flex items-center gap-1 transition-colors cursor-pointer"
              title="Agrandir la carte en plein écran"
            >
              <span>Agrandir</span>
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>

          {/* Mini-carte stylisée interactive cliquable */}
          <div
            role="button"
            tabIndex={0}
            onClick={onOpenMap}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenMap(); }}
            onMouseEnter={() => setMapHovered(true)}
            onMouseLeave={() => setMapHovered(false)}
            className="relative w-full h-40 rounded-2xl overflow-hidden border border-white/10 light:border-[#E5E0D5] bg-[#05070B] light:bg-[#EAE4D7] shadow-inner group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            title="Cliquer pour ouvrir la carte complète"
          >
            {/* Grille cartographique géométrique & radar */}
            <div className="absolute inset-0 opacity-20 light:opacity-30 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:16px_16px]" />
            
            {/* Cercles d'ondes radar */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-[#D4AF37]/20 animate-ping pointer-events-none" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-[#D4AF37]/40 pointer-events-none" />

            {/* Ville active */}
            <div className="absolute top-2.5 left-2.5 z-10 px-2 py-1 rounded-lg bg-black/80 light:bg-white/90 backdrop-blur-sm border border-white/10 light:border-black/10 flex items-center gap-1.5 shadow-sm">
              <MapPin className="w-3 h-3 text-[#D4AF37]" />
              <span className="text-[10px] font-black text-white light:text-gray-900 tracking-wide">
                {selectedCity?.name || 'Abidjan'}
              </span>
            </div>

            {/* Pins d'incidents simulés sur la projection */}
            <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-3 h-3 rounded-full bg-red-600 ring-4 ring-red-500/30 shadow-lg animate-pulse" />
            </div>
            <div className="absolute top-2/3 left-1/3 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-400/30" />
            </div>
            <div className="absolute top-1/2 right-1/4 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-blue-400/30" />
            </div>

            {/* Overlay au survol */}
            <div className={`absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center transition-opacity ${
              mapHovered ? 'opacity-100' : 'opacity-0'
            }`}>
              <div className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs flex items-center gap-1.5 shadow-xl">
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Ouvrir la carte</span>
              </div>
            </div>

            {/* Compteur d'incidents actifs dans le quartier */}
            <div className="absolute bottom-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md bg-black/70 light:bg-white/80 text-[10px] font-mono text-gray-300 light:text-gray-700">
              {incidents.length} signalements
            </div>
          </div>
        </section>

        {/* 2. SECTION : DERNIÈRES ALERTES */}
        <section aria-labelledby="section-recent-alerts" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-red-500 animate-pulse" />
              <h2 id="section-recent-alerts" className="text-[11px] font-black uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322]">
                Dernières alertes
              </h2>
            </div>
            <span className="text-[10px] font-mono text-gray-400 light:text-gray-600">
              {recentAlertsList.length > 0 ? `${recentAlertsList.length} actives` : 'En direct'}
            </span>
          </div>

          {/* Liste des alertes réelles */}
          {recentAlertsList.length > 0 ? (
            <div className="space-y-2">
              {recentAlertsList.map((alert) => {
                const badge = getSeverityBadge(alert.severity);
                return (
                  <div
                    key={alert.alertId}
                    className="p-3 rounded-xl bg-white/[0.03] light:bg-white/60 border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 transition-all text-left"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${badge.bg} ${badge.text} ${badge.border}`}>
                        {alert.severity || 'Vigilance'}
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-gray-600 font-mono flex items-center gap-1 shrink-0">
                        <Clock className="w-2.5 h-2.5" />
                        {formatTimeAgo(alert.createdAt || alert.updatedAt)}
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-white light:text-gray-900 line-clamp-1">
                      {alert.title}
                    </h3>
                    <p className="text-[11px] text-gray-400 light:text-gray-600 line-clamp-2 mt-0.5 leading-snug">
                      {alert.description}
                    </p>
                    <div className="flex items-center gap-1 text-[10px] text-[#D4AF37] light:text-[#8C7322] font-medium mt-1.5">
                      <MapPin className="w-2.5 h-2.5" />
                      <span className="truncate">{selectedCity?.name || 'Localisation active'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : recentIncidents.length > 0 ? (
            /* Fallback gracieux sur les incidents récents si aucune alerte officielle */
            <div className="space-y-2">
              {recentIncidents.slice(0, 3).map((inc) => {
                const badge = getSeverityBadge(inc.severity);
                return (
                  <div
                    key={inc.id}
                    onClick={() => { if (onSelectIncident) onSelectIncident(inc); }}
                    className="p-3 rounded-xl bg-white/[0.03] light:bg-white/60 border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 transition-all text-left cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${badge.bg} ${badge.text} ${badge.border}`}>
                        {inc.type || 'Incident'}
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-gray-600 font-mono flex items-center gap-1 shrink-0">
                        <Clock className="w-2.5 h-2.5" />
                        {formatTimeAgo(inc.createdAt)}
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-white light:text-gray-900 group-hover:text-[#D4AF37] light:group-hover:text-[#8C7322] line-clamp-1 transition-colors">
                      {inc.title || inc.description}
                    </h3>
                    <div className="flex items-center gap-1 text-[10px] text-gray-400 light:text-gray-600 font-medium mt-1">
                      <MapPin className="w-2.5 h-2.5" />
                      <span className="truncate">{inc.location?.addressName || selectedCity?.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-white/[0.02] light:bg-white/40 border border-white/5 light:border-[#E5E0D5] text-center">
              <Activity className="w-5 h-5 text-emerald-400 mx-auto mb-1.5 opacity-60" />
              <p className="text-xs font-bold text-white light:text-gray-900">
                Secteur calme
              </p>
              <p className="text-[11px] text-gray-400 light:text-gray-600 mt-0.5">
                Aucune alerte critique signalée actuellement.
              </p>
            </div>
          )}
        </section>

      </div>

      {/* 3. SECTION : BOUTON SOS FIXE (TOUJOURS EN BAS DU PANNEAU) */}
      <div className="pt-4 mt-2 border-t border-white/10 light:border-[#E5E0D5] shrink-0">
        <button
          type="button"
          onClick={onOpenSOS}
          className="relative w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-600 hover:to-red-500 text-white font-black text-sm tracking-widest uppercase shadow-2xl shadow-red-950/60 border-2 border-red-400/50 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 group cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500"
          title="Déclencher SOS Urgence Vitale"
        >
          <span className="absolute -inset-1 rounded-2xl bg-red-600/30 animate-pulse pointer-events-none" />
          <ShieldAlert className="w-5 h-5 text-white drop-shadow group-hover:scale-110 transition-transform" />
          <span className="drop-shadow-md">SOS URGENCE</span>
        </button>
        <p className="text-[11px] text-center text-gray-400 light:text-gray-600 mt-2 font-medium">
          Toujours visible, en bas du panneau
        </p>
      </div>
    </aside>
  );
};
