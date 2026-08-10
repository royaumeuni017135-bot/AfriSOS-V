import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { 
  Filter, 
  MapPin, 
  Layers, 
  RotateCcw, 
  Navigation, 
  ShieldAlert, 
  ThumbsUp, 
  ThumbsDown, 
  Share2, 
  X,
  AlertTriangle,
  Car,
  Droplets,
  Flame,
  Zap,
  Sparkles,
  Users
} from 'lucide-react';
import { Incident, IncidentType, CityPreset } from '../../types';
import { correlateIncidentsIntoSituations } from '../../services/IntelligenceService';
import { formatTimeAgo } from '../../utils/storage';
import { AlertRepository } from '../../repositories/AlertRepository';


interface MapViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  onOpenReport: () => void;
}

const CATEGORY_FILTERS: { id: IncidentType | 'all'; label: string; icon: string }[] = [
  { id: 'all', label: 'Tous', icon: '🌐' },
  { id: 'accident', label: 'Accident', icon: '🚗' },
  { id: 'inondation', label: 'Inondation', icon: '🌧️' },
  { id: 'incendie', label: 'Incendie', icon: '🔥' },
  { id: 'route_bloquee', label: 'Route bloquée', icon: '🚧' },
  { id: 'trafic', label: 'Trafic', icon: '🚦' },
  { id: 'coupure', label: 'Coupure', icon: '⚡' },
  { id: 'danger', label: 'Danger', icon: '🚨' },
  { id: 'autre', label: 'Autre', icon: '📍' }
];

export const MapView: React.FC<MapViewProps> = ({
  incidents,
  selectedCity,
  onVoteIncident,
  onShareIncident,
  onOpenReport
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const [activeFilter, setActiveFilter] = useState<IncidentType | 'all'>('all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [showLegend, setShowLegend] = useState(false);
  const [viewMode, setViewMode] = useState<'incidents' | 'situations' | 'alerts'>('situations');

  const situations = React.useMemo(() => correlateIncidentsIntoSituations(incidents), [incidents]);

  // Initialize or re-center Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Create map
      const map = L.map(mapContainerRef.current, {
        center: [selectedCity.lat, selectedCity.lng],
        zoom: selectedCity.zoom,
        zoomControl: false
      });

      // Dark Mode OpenStreetMap Tile Layer
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap, &copy; CartoDB',
        maxZoom: 19
      }).addTo(map);

      // Create group for incident markers
      const markersGroup = L.layerGroup().addTo(map);
      markersGroupRef.current = markersGroup;
      mapInstanceRef.current = map;
    } else {
      mapInstanceRef.current.setView([selectedCity.lat, selectedCity.lng], selectedCity.zoom);
    }

    return () => {
      // cleanup on unmount
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [selectedCity]);

  // Update map markers when incidents, situations or active filter changes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current) return;

    const group = markersGroupRef.current;
    group.clearLayers();

    if (viewMode === 'situations') {
      const filteredSituations = situations.filter(
        (sit) => activeFilter === 'all' || sit.type === activeFilter
      );

      filteredSituations.forEach((sit) => {
        const isCritical = sit.severity === 'critique' || sit.severity === 'eleve';
        const color = isCritical ? '#EF4444' : sit.severity === 'modere' ? '#F59E0B' : '#10B981';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 42px;
            height: 42px;
            padding: 0 8px;
            border-radius: 20px;
            background: #121212;
            border: 3px solid ${color};
            box-shadow: 0 0 18px ${color}A0;
            cursor: pointer;
            color: #FFFFFF;
            font-family: monospace;
            font-weight: 900;
            font-size: 12px;
          ">
            <span style="margin-right: 4px;">
              ${
                sit.type === 'accident' ? '🚗' :
                sit.type === 'inondation' ? '🌧️' :
                sit.type === 'incendie' ? '🔥' :
                sit.type === 'coupure' ? '⚡' :
                sit.type === 'route_bloquee' ? '🚧' : '🚨'
              }
            </span>
            <span>${sit.reportCount > 1 ? sit.reportCount : sit.confidenceScore + '%'}</span>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-map-marker',
          iconSize: [42, 42],
          iconAnchor: [21, 21]
        });

        // Add Cluster Circle
        L.circle([sit.center.lat, sit.center.lng], {
          radius: sit.radiusMeters,
          color: color,
          fillColor: color,
          fillOpacity: 0.2,
          weight: 1.5
        }).addTo(group);

        const marker = L.marker([sit.center.lat, sit.center.lng], { icon }).addTo(group);

        marker.on('click', () => {
          // Find matching primary incident or create placeholder incident view
          const primaryInc = incidents.find(i => sit.incidentIds.includes(i.id)) || incidents[0];
          if (primaryInc) {
            setSelectedIncident({
              ...primaryInc,
              title: sit.title,
              description: `${sit.recommendation} (${sit.independentSourcesCount} sources indépendantes • Confiance ${sit.confidenceScore}/100)`
            });
          }
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([sit.center.lat, sit.center.lng]);
          }
        });
      });

    } else if (viewMode === 'incidents') {
      const filtered = incidents.filter(
        (inc) => activeFilter === 'all' || inc.type === activeFilter
      );

      filtered.forEach((incident) => {
        const isCritical = incident.severity === 'critique' || incident.severity === 'eleve';
        const color = isCritical ? '#EF4444' : incident.severity === 'modere' ? '#F97316' : '#EAB308';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: #121212;
            border: 3px solid ${color};
            box-shadow: 0 0 15px ${color}80;
            cursor: pointer;
          ">
            <span style="font-size: 16px;">
              ${
                incident.type === 'accident' ? '🚗' :
                incident.type === 'inondation' ? '🌧️' :
                incident.type === 'incendie' ? '🔥' :
                incident.type === 'coupure' ? '⚡' :
                incident.type === 'route_bloquee' ? '🚧' : '🚨'
              }
            </span>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-map-marker',
          iconSize: [36, 36],
          iconAnchor: [18, 18]
        });

        if (isCritical) {
          L.circle([incident.location.lat, incident.location.lng], {
            radius: 350,
            color: color,
            fillColor: color,
            fillOpacity: 0.18,
            weight: 1
          }).addTo(group);
        }

        const marker = L.marker([incident.location.lat, incident.location.lng], { icon }).addTo(group);

        marker.on('click', () => {
          setSelectedIncident(incident);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([incident.location.lat, incident.location.lng]);
          }
        });
      });
    } else if (viewMode === 'alerts') {
      const activeAlerts = AlertRepository.getActive();
      activeAlerts.forEach((alert) => {
        const color = '#D4AF37';
        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 44px;
            height: 44px;
            padding: 0 6px;
            border-radius: 22px;
            background: #000000;
            border: 3px solid ${color};
            box-shadow: 0 0 20px ${color};
            cursor: pointer;
            color: #FFFFFF;
            font-family: serif;
            font-weight: 900;
            font-size: 11px;
            text-transform: uppercase;
          ">
            <span style="margin-right: 3px;">🚨</span>
            <span>Alerte</span>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-map-marker-alert',
          iconSize: [44, 44],
          iconAnchor: [22, 22]
        });

        L.circle([alert.location.lat, alert.location.lng], {
          radius: alert.radius || 300,
          color: color,
          fillColor: color,
          fillOpacity: 0.22,
          weight: 2,
          dashArray: '5, 5'
        }).addTo(group);

        const marker = L.marker([alert.location.lat, alert.location.lng], { icon }).addTo(group);

        marker.on('click', () => {
          setSelectedIncident({
            id: alert.alertId,
            type: alert.type,
            severity: alert.severity,
            title: alert.title,
            description: `[Alerte Officielle AfriSOS]\n${alert.description}\n\nConfiance : ${alert.confidenceScore}% | Risque : ${alert.riskScore}/100`,
            location: alert.location,
            createdAt: alert.createdAt,
            updatedAt: alert.updatedAt,
            confidenceStatus: 'valide',
            confirmationsCount: alert.acknowledgedCount || 0,
            contestationsCount: 0,
            userVoted: undefined,
            authorName: alert.createdBy,
            authorAvatar: '',
            authorLevel: 'Alerte Officielle',
            timeAgo: 'En cours'
          });
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([alert.location.lat, alert.location.lng]);
          }
        });
      });
    }
  }, [incidents, situations, activeFilter, viewMode]);

  const handleRecenter = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([selectedCity.lat, selectedCity.lng], selectedCity.zoom);
    }
  };

  return (
    <div className="relative w-full h-[calc(100vh-130px)] rounded-3xl overflow-hidden border border-gray-800 shadow-2xl flex flex-col">
      
      {/* 1. Category Filter Pill Bar */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 bg-[#121212]/85 light:bg-[#FFFFFF]/90 backdrop-blur-md rounded-2xl border border-gray-800/80 shadow-lg">
        {CATEGORY_FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setActiveFilter(f.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${
              activeFilter === f.id
                ? 'bg-[#D4AF37] text-black shadow'
                : 'bg-gray-800/80 light:bg-gray-100 text-gray-300 light:text-gray-800 hover:bg-gray-700'
            }`}
          >
            <span>{f.icon}</span>
            <span>{f.label}</span>
          </button>
        ))}
      </div>

      {/* 2. Floating Map Map Controls */}
      <div className="absolute top-16 right-3 z-[400] flex flex-col gap-2">
        {/* Layer Switch Pills */}
        <button
          onClick={() => setViewMode('incidents')}
          className={`p-2 px-2.5 rounded-xl border text-[9px] font-mono font-bold shadow-xl transition-all ${
            viewMode === 'incidents'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
              : 'bg-[#121212]/90 text-white border-gray-800 hover:text-[#D4AF37]'
          }`}
          title="Afficher les incidents bruts"
        >
          BRUTS
        </button>
        <button
          onClick={() => setViewMode('situations')}
          className={`p-2 px-2.5 rounded-xl border text-[9px] font-mono font-bold shadow-xl transition-all ${
            viewMode === 'situations'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
              : 'bg-[#121212]/90 text-white border-gray-800 hover:text-[#D4AF37]'
          }`}
          title="Afficher les clusters d'intelligence"
        >
          CLUSTERS
        </button>
        <button
          onClick={() => setViewMode('alerts')}
          className={`p-2 px-2.5 rounded-xl border text-[9px] font-mono font-bold shadow-xl transition-all ${
            viewMode === 'alerts'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
              : 'bg-[#121212]/90 text-white border-gray-800 hover:text-[#D4AF37]'
          }`}
          title="Afficher les alertes de sécurité"
        >
          ALERTES
        </button>


        <button
          onClick={handleRecenter}
          className="p-3 rounded-2xl bg-[#121212]/90 light:bg-white text-white light:text-black border border-gray-800 shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
          title="Recentrer ma position"
        >
          <Navigation className="w-5 h-5" />
        </button>

        <button
          onClick={() => setShowLegend(!showLegend)}
          className="p-3 rounded-2xl bg-[#121212]/90 light:bg-white text-white light:text-black border border-gray-800 shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
          title="Légende de la carte"
        >
          <Layers className="w-5 h-5" />
        </button>
      </div>

      {/* 3. Map Legend Popup Drawer */}
      {showLegend && (
        <div className="absolute top-16 left-3 z-[400] p-3.5 rounded-2xl bg-[#121212]/95 light:bg-white border border-gray-800 light:border-gray-200 text-white light:text-black text-xs shadow-2xl space-y-2 w-48 backdrop-blur-md animate-in fade-in">
          <div className="flex items-center justify-between border-b border-gray-800 pb-1.5 font-bold text-[11px] uppercase tracking-wider text-[#D4AF37]">
            <span>Légende des Risques</span>
            <button onClick={() => setShowLegend(false)}><X className="w-3.5 h-3.5" /></button>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>🟢 Faible (Normal)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>🟡 Vigilance</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
              <span>🟠 Prudence</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span>🔴 Risque Élevé</span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Leaflet Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full bg-[#000000] z-0" />

      {/* 5. Selected Incident Sheet Popup */}
      {selectedIncident && (
        <div className="absolute bottom-3 left-3 right-3 z-[400] p-4 rounded-3xl bg-[#121212]/95 light:bg-white/95 backdrop-blur-md border border-[#D4AF37]/50 text-white light:text-black shadow-2xl animate-in slide-in-from-bottom duration-200">
          
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase font-mono">
                {selectedIncident.type}
              </span>
              <h3 className="text-sm font-bold text-white mt-1 leading-snug">
                {selectedIncident.title}
              </h3>
            </div>
            <button
              onClick={() => setSelectedIncident(null)}
              className="p-1.5 rounded-full bg-gray-800 text-gray-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-gray-300 line-clamp-2 mb-3">
            {selectedIncident.description}
          </p>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-800">
            <span className="text-[11px] text-gray-400 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#D4AF37]" />
              {selectedIncident.location.addressName}
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onVoteIncident(selectedIncident.id, 'confirm')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                  selectedIncident.userVoted === 'confirm'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-800 text-gray-300 hover:text-emerald-400'
                }`}
              >
                <ThumbsUp className="w-3 h-3" />
                <span>{selectedIncident.confirmationsCount}</span>
              </button>

              <button
                onClick={() => onShareIncident(selectedIncident)}
                className="p-1.5 rounded-xl bg-gray-800 text-gray-300 hover:text-[#D4AF37]"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Floating Fast Report FAB */}
      <button
        onClick={onOpenReport}
        className="absolute bottom-4 right-4 z-[400] flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black font-extrabold text-xs shadow-2xl hover:scale-105 active:scale-95 transition-all"
      >
        <span>🚨 Signaler un incident</span>
      </button>

    </div>
  );
};
