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
  Users,
  List,
  Map as MapIcon,
  CheckCircle2,
  WifiOff
} from 'lucide-react';
import { Incident, IncidentType, CityPreset, SOSAlertData } from '../../types';
import { correlateIncidentsIntoSituations, analyzeIncidentImpact } from '../../services/IntelligenceService';
import { calculateIncidentTrust } from '../../services/IncidentTrustService';
import { formatTimeAgo } from '../../utils/storage';
import { AlertRepository } from '../../repositories/AlertRepository';
import { SOSRepository } from '../../repositories/SOSRepository';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';


interface MapViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  onOpenReport: () => void;
  isActive?: boolean;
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
  onOpenReport,
  isActive = true
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const [activeFilter, setActiveFilter] = useState<IncidentType | 'all'>('all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [showLegend, setShowLegend] = useState(false);
  const [viewMode, setViewMode] = useState<'incidents' | 'situations' | 'alerts'>('situations');
  const [displayMode, setDisplayMode] = useState<'map' | 'list'>('map');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const situations = React.useMemo(() => correlateIncidentsIntoSituations(incidents), [incidents]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Handle invalidateSize when container resizes or tab becomes active
  useEffect(() => {
    if (!mapInstanceRef.current || !mapContainerRef.current || displayMode !== 'map') return;
    
    const timer = setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 150);

    const observer = new ResizeObserver(() => {
      mapInstanceRef.current?.invalidateSize();
    });

    observer.observe(mapContainerRef.current);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [isActive, displayMode]);

  // Initialize or re-center Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current || displayMode !== 'map') return;

    if (!mapInstanceRef.current) {
      // Create map
      const map = L.map(mapContainerRef.current, {
        center: [selectedCity.lat, selectedCity.lng],
        zoom: selectedCity.zoom,
        zoomControl: false
      });

      // Primary CartoDB Tile Layer with OpenStreetMap fallback
      const cartoTile = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap, &copy; CartoDB',
        maxZoom: 19
      });

      cartoTile.on('tileerror', () => {
        console.warn('CartoDB tile failed, switching to fallback OpenStreetMap tile layer');
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }).addTo(map);
      });

      cartoTile.addTo(map);

      // Create group for incident markers
      const markersGroup = L.layerGroup().addTo(map);
      markersGroupRef.current = markersGroup;
      mapInstanceRef.current = map;

      // Initial invalidate size check
      setTimeout(() => map.invalidateSize(), 200);
    } else {
      mapInstanceRef.current.setView([selectedCity.lat, selectedCity.lng], selectedCity.zoom);
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
    }

    return () => {
      if (mapInstanceRef.current && displayMode !== 'map') {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [selectedCity, displayMode]);

  // Update map markers when incidents, situations or active filter changes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current || displayMode !== 'map') return;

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

        L.circle([sit.center.lat, sit.center.lng], {
          radius: sit.radiusMeters,
          color: color,
          fillColor: color,
          fillOpacity: 0.2,
          weight: 1.5
        }).addTo(group);

        const marker = L.marker([sit.center.lat, sit.center.lng], { icon }).addTo(group);

        marker.on('click', () => {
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
            confidenceStatus: 'confirme',
            confirmationsCount: alert.acknowledgedCount || 0,
            contestationsCount: 0,
            userVoted: undefined,
            authorName: alert.createdBy,
            authorAvatar: '',
            authorLevel: 'Alerte Officielle'
          });
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([alert.location.lat, alert.location.lng]);
          }
        });
      });
    }

    SOSRepository.getAllActiveAlerts().then((activeSOSList) => {
      activeSOSList.forEach((sos) => {
        if (!sos.location || sos.status === 'RESOLVED' || sos.status === 'CANCELLED') return;

        const sosColor = '#DC2626';
        const sosHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 46px;
            height: 46px;
            border-radius: 50%;
            background: #000000;
            border: 3px solid ${sosColor};
            box-shadow: 0 0 22px ${sosColor};
            cursor: pointer;
            animation: pulse 1.5s infinite;
          ">
            <span style="font-size: 20px;">🚨</span>
          </div>
        `;

        const sosIcon = L.divIcon({
          html: sosHtml,
          className: 'custom-map-marker-sos',
          iconSize: [46, 46],
          iconAnchor: [23, 23]
        });

        L.circle([sos.location.lat, sos.location.lng], {
          radius: sos.location.accuracy || 250,
          color: sosColor,
          fillColor: sosColor,
          fillOpacity: 0.25,
          weight: 2
        }).addTo(group);

        const sosMarker = L.marker([sos.location.lat, sos.location.lng], { icon: sosIcon }).addTo(group);

        sosMarker.on('click', () => {
          setSelectedIncident({
            id: sos.id,
            type: 'danger',
            severity: 'critique',
            title: `🚨 SOS URGENCE ACTIF - ${sos.userName}`,
            description: `Alerte SOS déclenchée à ${sos.city}.\nPosition : ${sos.location?.addressName || 'Coordonnées GPS'}\nStatut : ${sos.status}\nBatterie : ${sos.batteryAvailable && sos.batteryLevel !== null ? sos.batteryLevel + '%' : 'Indisponible'}\nRéseau : ${sos.networkStatus === 'online' ? 'Connecté' : 'Hors Ligne'}\nHeure : ${new Date(sos.timestamp).toLocaleTimeString()}`,
            location: {
              lat: sos.location.lat,
              lng: sos.location.lng,
              addressName: sos.location.addressName || sos.city,
              city: sos.city
            },
            createdAt: sos.createdAt,
            updatedAt: sos.updatedAt,
            confidenceStatus: 'confirme',
            confirmationsCount: 1,
            contestationsCount: 0,
            userVoted: undefined,
            authorName: sos.userName,
            authorAvatar: sos.userAvatar || '',
            authorLevel: 'SOS Urgence'
          });
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([sos.location.lat, sos.location.lng]);
          }
        });
      });
    }).catch((err) => console.warn('[MapView] SOS overlay error:', err));
    // Draw active protected trip if available
    const activeTrip = ProtectedTripRepository.getActiveTrip();
    if (activeTrip && activeTrip.origin && activeTrip.destination) {
      const routeColor = activeTrip.decisionState === 'CRITIQUE' ? '#DC2626' : (
        activeTrip.decisionState === 'FORTEMENT_PERTURBE' || activeTrip.decisionState === 'PERTURBE' ? '#F59E0B' : '#D4AF37'
      );

      // 1. Draw route polyline
      const latlngs: [number, number][] = activeTrip.analysis?.routeGeometry || [
        [activeTrip.origin.lat, activeTrip.origin.lng],
        [activeTrip.destination.lat, activeTrip.destination.lng]
      ];

      const polyline = L.polyline(latlngs, {
        color: routeColor,
        weight: 5,
        opacity: 0.85,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);

      // 2. Draw corridor buffer
      const corridorKm = activeTrip.corridorRadiusKm || 1.5;
      latlngs.forEach(pt => {
        L.circle(pt, {
          radius: corridorKm * 1000,
          color: routeColor,
          fillColor: routeColor,
          fillOpacity: 0.04,
          weight: 1,
          dashArray: '4, 8'
        }).addTo(group);
      });

      // 3. Origin Marker
      const originIcon = L.divIcon({
        html: `<div style="background:#10B981; width:28px; height:28px; border-radius:50%; border:2px solid #FFFFFF; display:flex; align-items:center; justify-content:center; box-shadow:0 0 10px rgba(16,185,129,0.8); font-size:12px;">🟢</div>`,
        className: 'custom-trip-origin',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([activeTrip.origin.lat, activeTrip.origin.lng], { icon: originIcon }).addTo(group);

      // 4. Destination Marker
      const destIcon = L.divIcon({
        html: `<div style="background:#EF4444; width:28px; height:28px; border-radius:50%; border:2px solid #FFFFFF; display:flex; align-items:center; justify-content:center; box-shadow:0 0 10px rgba(239,68,68,0.8); font-size:12px;">🏁</div>`,
        className: 'custom-trip-dest',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([activeTrip.destination.lat, activeTrip.destination.lng], { icon: destIcon }).addTo(group);
    }
  }, [incidents, situations, activeFilter, viewMode, displayMode]);

  const handleRecenter = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([selectedCity.lat, selectedCity.lng], selectedCity.zoom);
    }
  };

  const filteredIncidentsForList = incidents.filter(
    (inc) => activeFilter === 'all' || inc.type === activeFilter
  );

  return (
    <div className="relative w-full h-[calc(100vh-130px)] rounded-3xl overflow-hidden border border-gray-800 shadow-2xl flex flex-col">
      
      {/* Top Bar: Category Filters & Display Mode Toggle (Map vs List) */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {/* Category Filter Pill Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 bg-[#121212]/90 backdrop-blur-md rounded-2xl border border-gray-800 shadow-lg flex-1">
            {CATEGORY_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${
                  activeFilter === f.id
                    ? 'bg-[#D4AF37] text-black shadow'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                <span>{f.icon}</span>
                <span>{f.label}</span>
              </button>
            ))}
          </div>

          {/* Map vs List Mode Switcher */}
          <div className="flex items-center gap-1 bg-[#121212]/95 backdrop-blur-md p-1 rounded-2xl border border-gray-800 shadow-lg shrink-0">
            <button
              onClick={() => setDisplayMode('map')}
              className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                displayMode === 'map' ? 'bg-[#D4AF37] text-black' : 'text-gray-300 hover:text-white'
              }`}
              title="Vue Carte"
            >
              <MapIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Carte</span>
            </button>
            <button
              onClick={() => setDisplayMode('list')}
              className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                displayMode === 'list' ? 'bg-[#D4AF37] text-black' : 'text-gray-300 hover:text-white'
              }`}
              title="Vue Liste Proximité"
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">Liste</span>
            </button>
          </div>
        </div>
      </div>

      {/* Network Offline Banner */}
      {isOffline && (
        <div className="absolute top-16 left-3 right-3 z-[400] bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-mono px-3 py-1.5 rounded-xl flex items-center justify-between backdrop-blur-md">
          <span className="flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" /> Mode Hors Ligne — Données en cache ({selectedCity.name})
          </span>
          <span className="font-bold">SYNCHRO EN ATTENTE</span>
        </div>
      )}

      {/* VIEW MODE: MAP */}
      {displayMode === 'map' ? (
        <>
          {/* Floating Map Controls */}
          <div className="absolute top-20 right-3 z-[400] flex flex-col gap-2">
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
              className="p-3 rounded-2xl bg-[#121212]/90 text-white border border-gray-800 shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
              title="Recentrer ma position"
            >
              <Navigation className="w-5 h-5" />
            </button>

            <button
              onClick={() => setShowLegend(!showLegend)}
              className="p-3 rounded-2xl bg-[#121212]/90 text-white border border-gray-800 shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
              title="Légende de la carte"
            >
              <Layers className="w-5 h-5" />
            </button>
          </div>

          {/* Map Legend Popup Drawer */}
          {showLegend && (
            <div className="absolute top-20 left-3 z-[400] p-3.5 rounded-2xl bg-[#121212]/95 border border-gray-800 text-white text-xs shadow-2xl space-y-2 w-48 backdrop-blur-md animate-in fade-in">
              <div className="flex items-center justify-between border-b border-gray-800 pb-1.5 font-bold text-[11px] uppercase tracking-wider text-[#D4AF37]">
                <span>Légende des Risques</span>
                <button onClick={() => setShowLegend(false)}><X className="w-3.5 h-3.5" /></button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>🟢 Confirmé / Normal</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span>🟡 À vérifier</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                  <span>🟠 Probable</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <span>🔴 Critique</span>
                </div>
              </div>
            </div>
          )}

          {/* Leaflet Map Canvas */}
          <div ref={mapContainerRef} className="w-full h-full bg-[#000000] z-0 pt-16" />
        </>
      ) : (
        /* VIEW MODE: LIST OF INCIDENTS PROXIMITY */
        <div className="w-full h-full bg-[#08080A] pt-16 px-4 overflow-y-auto space-y-3 pb-24">
          <div className="flex items-center justify-between pb-2 border-b border-gray-800">
            <h2 className="text-xs font-black uppercase text-[#D4AF37] font-mono tracking-wider">
              📋 Incidents à Proximité ({filteredIncidentsForList.length})
            </h2>
            <span className="text-[10px] text-gray-400 font-mono">Zone : {selectedCity.name}</span>
          </div>

          {filteredIncidentsForList.length === 0 ? (
            <div className="text-center py-16 space-y-2 text-gray-400">
              <span className="text-3xl">📭</span>
              <p className="text-xs">Aucun incident trouvé pour ce filtre.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredIncidentsForList.map((inc) => {
                const trust = calculateIncidentTrust(inc);
                return (
                  <div
                    key={inc.id}
                    onClick={() => setSelectedIncident(inc)}
                    className="p-3.5 rounded-2xl bg-[#121212] border border-gray-800 hover:border-[#D4AF37]/60 transition-all cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">
                          {inc.type === 'accident' ? '🚗' : inc.type === 'inondation' ? '🌧️' : inc.type === 'incendie' ? '🔥' : inc.type === 'route_bloquee' ? '🚧' : '⚡'}
                        </span>
                        <div>
                          <h3 className="text-xs font-bold text-white">{inc.title}</h3>
                          <span className="text-[10px] text-gray-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#D4AF37]" /> {inc.location.addressName || selectedCity.name}
                          </span>
                        </div>
                      </div>
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${trust.color}`}>
                        {trust.statusLabel}
                      </span>
                    </div>

                    <p className="text-xs text-gray-300 line-clamp-2">{inc.description}</p>

                    <div className="flex items-center justify-between text-[10px] text-gray-400 pt-1 border-t border-gray-800/80">
                      <span className="font-mono text-emerald-400 font-bold">
                        👥 {inc.confirmationsCount} confirmation{inc.confirmationsCount > 1 ? 's' : ''} • {trust.score}% Confiance
                      </span>
                      <span>{formatTimeAgo(inc.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Selected Incident Sheet Popup */}
      {selectedIncident && (
        <div className="absolute bottom-3 left-3 right-3 z-[400] p-4 rounded-3xl bg-[#121212]/95 backdrop-blur-md border border-[#D4AF37]/50 text-white shadow-2xl animate-in slide-in-from-bottom duration-200">
          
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

          <p className="text-xs text-gray-300 line-clamp-2 mb-2">
            {selectedIncident.description}
          </p>

          {/* Trust & Confidence Badge */}
          {(() => {
            const trust = calculateIncidentTrust(selectedIncident);
            return (
              <div className="mb-2.5 p-2.5 rounded-2xl bg-black/60 border border-gray-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${trust.color}`}>
                    {trust.statusLabel}
                  </span>
                  <span className="text-[11px] text-gray-400 font-mono">
                    Confiance : <strong className="text-white">{trust.score}%</strong>
                  </span>
                </div>
                <span className="text-[10px] text-emerald-400 font-bold">
                  {selectedIncident.confirmationsCount} confirmation{selectedIncident.confirmationsCount > 1 ? 's' : ''}
                </span>
              </div>
            );
          })()}

          {/* AfriSOS Intelligence Impact Analysis Badge */}
          {(() => {
            const impact = analyzeIncidentImpact(selectedIncident);
            return (
              <div className="my-2.5 p-2.5 rounded-2xl bg-black/60 border border-[#D4AF37]/30 text-xs space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#D4AF37]">
                  <span>🧠 ANALYSE INTELLIGENCE AFRISOS</span>
                  <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
                    Retard : +{impact.estimatedDelayMinutes.formatted}
                  </span>
                </div>
                <p className="text-[11px] text-gray-300 font-medium">
                  {impact.recommendation}
                </p>
              </div>
            );
          })()}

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


    </div>
  );
};
