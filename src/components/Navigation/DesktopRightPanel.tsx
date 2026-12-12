import React, { useState } from 'react';
import { 
  MapPin, 
  Maximize2, 
  Minimize2,
  Radio, 
  Clock, 
  Activity,
  PanelRightClose
} from 'lucide-react';
import { Alert, Incident, CityPreset } from '../../types';
import { formatTimeAgo } from '../../utils/storage';

interface DesktopRightPanelProps {
  alerts: Alert[];
  incidents: Incident[];
  selectedCity: CityPreset;
  onOpenMap: () => void;
  onOpenSOS?: () => void;
  onSelectIncident?: (incident: Incident) => void;
  onCollapse?: () => void;
  /** Carte agrandie par-dessus la page (au plus la moitié de l'écran) */
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  /** La vraie carte de l'application, affichée dans le tiroir */
  mapSlot?: React.ReactNode;
  /** La page Carte est déjà ouverte au milieu : pas de seconde carte */
  mapInCenter?: boolean;
}

export const DesktopRightPanel: React.FC<DesktopRightPanelProps> = ({
  alerts,
  incidents,
  selectedCity,
  onOpenMap,
  onSelectIncident,
  onCollapse,
  isExpanded = false,
  onToggleExpand,
  mapSlot,
  mapInCenter = false
}) => {
  // Cliquer sur la carte l'agrandit sur la moitié de l'écran : la page reste visible derrière, jamais remplacée.
  const handleMap = onToggleExpand ? onToggleExpand : onOpenMap;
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
      className="w-full h-full flex flex-col bg-[#050505] light:bg-[#FBF9F4] max-xl:border-l xl:border-l-0 border-r border-gray-800/80 light:border-[#E5E0D5] p-4 select-none overflow-hidden"
    >
      <div className="space-y-5 overflow-y-auto pr-1 flex-1">
        
        {/* 1. SECTION : CARTE EN DIRECT */}
        <section aria-labelledby="section-live-map">
          <div className="flex items-center justify-between gap-1.5 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <h2 id="section-live-map" className="text-[11px] font-black uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322] truncate">
                Carte en direct
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleMap}
                className="px-2 py-1 rounded-lg bg-white/5 light:bg-black/5 hover:bg-white/10 light:hover:bg-black/10 text-[10px] font-bold text-gray-300 light:text-gray-700 hover:text-[#D4AF37] light:hover:text-[#8C7322] flex items-center gap-1 transition-colors cursor-pointer"
                title={isExpanded ? 'Réduire la carte' : 'Agrandir la carte (moitié de l\'écran)'}
                data-testid="desktop-map-toggle"
              >
                <span>{isExpanded ? 'Réduire' : 'Agrandir'}</span>
                {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              </button>

              {onCollapse && (
                <button
                  type="button"
                  onClick={onCollapse}
                  className="px-2 py-1 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[10px] font-black text-[#D4AF37] light:text-[#8C7322] flex items-center gap-1 transition-colors cursor-pointer"
                  title="Plier la carte vers la droite pour agrandir le fil"
                  aria-label="Plier le panneau carte vers la droite"
                >
                  <span>Plier</span>
                  <PanelRightClose className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Carte réelle de l'application (même carte que la page Carte) */}
          {mapInCenter ? (
            <div data-testid="desktop-map-in-center" className="w-full rounded-2xl p-4 text-xs font-bold text-center" style={{ background: '#FEF3C7', color: '#78350F', border: '1px solid #D4AF37' }}>
              🗺️ La carte est déjà ouverte au milieu de l'écran.
            </div>
          ) : mapSlot ? (
            <div
              data-testid="desktop-real-map"
              className={`relative w-full ${isExpanded ? 'h-[calc(100dvh-190px)]' : 'h-[52vh]'} min-h-[260px] rounded-2xl overflow-hidden border border-white/10 light:border-[#E5E0D5] bg-[#05070B] light:bg-[#EAE4D7]`}
            >
              {mapSlot}
            </div>
          ) : (
          /* Repli : mini-carte dessinée (carte réelle indisponible) */
          <div
            role="button"
            tabIndex={0}
            onClick={() => { if (!isExpanded) handleMap(); }}
            onKeyDown={(e) => { if (!isExpanded && (e.key === 'Enter' || e.key === ' ')) handleMap(); }}
            onMouseEnter={() => setMapHovered(true)}
            onMouseLeave={() => setMapHovered(false)}
            className={`relative w-full ${isExpanded ? 'h-[55vh]' : 'h-40'} rounded-2xl overflow-hidden border border-white/10 light:border-[#E5E0D5] bg-[#05070B] light:bg-[#EAE4D7] shadow-inner group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]`}
            title={isExpanded ? 'Carte agrandie' : 'Cliquer pour agrandir la carte'}
          >
            {/* Cercles d'ondes radar statiques */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-[#D4AF37]/20 pointer-events-none" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-[#D4AF37]/40 pointer-events-none" />

            {/* Ville active */}
            <div className="absolute top-2.5 left-2.5 z-10 px-2 py-1 rounded-lg bg-black/90 light:bg-white/95 border border-white/10 light:border-black/10 flex items-center gap-1.5 shadow-sm">
              <MapPin className="w-3 h-3 text-[#D4AF37]" />
              <span className="text-[10px] font-black text-white light:text-gray-900 tracking-wide">
                {selectedCity?.name || 'Abidjan'}
              </span>
            </div>

            {/* Pins d'incidents simulés sur la projection */}
            <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-3 h-3 rounded-full bg-red-600 ring-4 ring-red-500/30 shadow-lg" />
            </div>
            <div className="absolute top-2/3 left-1/3 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-400/30" />
            </div>
            <div className="absolute top-1/2 right-1/4 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-blue-400/30" />
            </div>

            {/* Overlay au survol */}
            <div className={`absolute inset-0 bg-black/60 flex items-center justify-center transition-opacity ${
              mapHovered ? 'opacity-100' : 'opacity-0'
            }`}>
              <div className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs flex items-center gap-1.5 shadow-xl">
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isExpanded ? 'Carte' : 'Agrandir la carte'}</span>
              </div>
            </div>

            {/* Compteur d'incidents actifs dans le quartier */}
            <div className="absolute bottom-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md bg-black/85 light:bg-white/90 text-[10px] font-mono text-gray-300 light:text-gray-700">
              {incidents.length} signalements
            </div>
          </div>
          )}
          {isExpanded && (
            <button
              type="button"
              data-testid="desktop-map-open-page"
              onClick={() => { onToggleExpand?.(); onOpenMap(); }}
              className="mt-2 w-full py-2 rounded-xl text-xs font-black cursor-pointer"
              style={{ background: '#D4AF37', color: '#000000' }}
            >
              Ouvrir la page Carte (au milieu)
            </button>
          )}
        </section>

        {/* 2. SECTION : DERNIÈRES ALERTES */}
        <section aria-labelledby="section-recent-alerts" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-red-500" />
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
    </aside>
  );
};
