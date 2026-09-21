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
  WifiOff,
  Camera,
  Video,
  ArrowRight,
  ExternalLink,
  MessageSquare,
  Clock
} from 'lucide-react';
import { Incident, IncidentType, CityPreset, SOSAlertData, CitizenPublication, CitizenPublicationLocation, SentinelleUser } from '../../types';
import { correlateIncidentsIntoSituations, analyzeIncidentImpact } from '../../services/IntelligenceService';
import { calculateIncidentTrust } from '../../services/IncidentTrustService';
import { formatTimeAgo } from '../../utils/storage';
import { AlertRepository } from '../../repositories/AlertRepository';
import { SOSRepository } from '../../repositories/SOSRepository';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { filterIncidentsForCity, filterPublicationsForCity } from '../../data/locations';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';


interface MapViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  user?: SentinelleUser;
  focusedLocation?: CitizenPublicationLocation | null;
  focusedPublicationId?: string | null;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  onOpenReport: () => void;
  onOpenPublication?: (pubId: string) => void;
  onClearFocusedLocation?: () => void;
  isActive?: boolean;
}

const CATEGORY_FILTERS: { id: IncidentType | 'all' | 'publications'; label: string; icon: string }[] = [
  { id: 'all', label: 'Tous', icon: '🌐' },
  { id: 'publications', label: 'Publications', icon: '📸' },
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
  user,
  focusedLocation,
  focusedPublicationId,
  onVoteIncident,
  onShareIncident,
  onOpenReport,
  onOpenPublication,
  onClearFocusedLocation,
  isActive = true
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const [activeFilter, setActiveFilter] = useState<IncidentType | 'all' | 'publications'>('all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [selectedPublication, setSelectedPublication] = useState<CitizenPublication | null>(null);
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [showLegend, setShowLegend] = useState(false);
  const [viewMode, setViewMode] = useState<'incidents' | 'situations' | 'alerts' | 'publications'>('situations');
  const [displayMode, setDisplayMode] = useState<'map' | 'list'>('map');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [gpsNotification, setGpsNotification] = useState<string | null>(null);

  // Synchronisation dynamique partagée de la position GPS et de la hiérarchie
  const syncData = useHeaderSyncContext();

  const {
    detectedCommune,
    detectedMetropole,
    locationStatus,
    coords
  } = syncData;

  // Résolution certifiée de la hiérarchie territoriale (GPS ou Ville sélectionnée)
  const resolvedHierarchy = React.useMemo(() => {
    const targetName = detectedCommune || selectedCity.name;
    return TerritoryRegistryRepository.getHierarchyChain(targetName);
  }, [detectedCommune, selectedCity.name]);

  const displayedCommune = locationStatus === 'AVAILABLE'
    ? (resolvedHierarchy.targetNode?.displayName || detectedCommune || 'Non identifiée')
    : 'Non identifiée';
  const displayedMetro = locationStatus === 'AVAILABLE'
    ? (detectedMetropole || (resolvedHierarchy.department ? resolvedHierarchy.department.displayName.replace(/^Département d'|^Département de /i, '') : 'Non identifiée'))
    : 'Non identifiée';
  const displayedDept = locationStatus === 'AVAILABLE'
    ? (resolvedHierarchy.department?.displayName || (resolvedHierarchy.isAutonomousDistrictCase ? `District Autonome d'${displayedMetro}` : 'Département non défini'))
    : 'Non identifié';
  const displayedRegion = locationStatus === 'AVAILABLE'
    ? (resolvedHierarchy.region?.displayName || (resolvedHierarchy.isAutonomousDistrictCase ? 'District Autonome (Hors Région)' : 'Région non définie'))
    : 'Non identifiée';

  // Filtrage territorial strict selon la ville sélectionnée
  const cityIncidents = React.useMemo(() => {
    return filterIncidentsForCity(incidents, selectedCity);
  }, [incidents, selectedCity]);

  const cityPublications = React.useMemo(() => {
    return filterPublicationsForCity(publications, selectedCity);
  }, [publications, selectedCity]);

  const situations = React.useMemo(() => correlateIncidentsIntoSituations(cityIncidents), [cityIncidents]);

  // Synchronisation des publications citoyennes géolocalisées en temps réel
  useEffect(() => {
    const loadPubs = () => {
      try {
        const geolocated = PublicationService.getGeolocatedPublications(user?.id || '', user?.email);
        setPublications(geolocated);
      } catch (err) {
        console.warn('[MapView] Erreur chargement publications géolocalisées:', err);
      }
    };

    loadPubs();
    const unsubscribe = PublicationRepository.subscribe(() => {
      loadPubs();
    });

    return () => unsubscribe();
  }, [user?.id, user?.email]);

  // Détection du mode en ligne/hors ligne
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

  // Gestion du ciblage automatique (depuis « Voir sur la carte » du fil de publications)
  useEffect(() => {
    if (!mapInstanceRef.current || displayMode !== 'map') return;

    if (focusedLocation) {
      const targetLat = focusedLocation.lat ?? focusedLocation.latitude;
      const targetLng = focusedLocation.lng ?? focusedLocation.longitude;

      if (typeof targetLat === 'number' && typeof targetLng === 'number') {
        mapInstanceRef.current.flyTo([targetLat, targetLng], 16, { duration: 1.2 });

        // Si un ID de publication est associé, ouvrir sa fiche
        if (focusedPublicationId) {
          const matchPub = publications.find(p => p.id === focusedPublicationId);
          if (matchPub) {
            setSelectedPublication(matchPub);
            setSelectedIncident(null);
          }
        }
      }
    }
  }, [focusedLocation, focusedPublicationId, publications, displayMode]);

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
            background: #0A0A0A;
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
          const primaryInc = cityIncidents.find(i => sit.incidentIds.includes(i.id)) || cityIncidents[0];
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
      const filtered = cityIncidents.filter(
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
            background: #0A0A0A;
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

    // ----------------------------------------------------
    // TRACÉ DES MARQUEURS DE PUBLICATIONS CITOYENNES (ZONE ACTIVE)
    // (Visible si activeFilter === 'all' || activeFilter === 'publications' || viewMode === 'publications')
    // ----------------------------------------------------
    if (activeFilter === 'all' || activeFilter === 'publications' || viewMode === 'publications') {
      cityPublications.forEach((pub) => {
        const pLat = pub.location?.lat ?? pub.location?.latitude;
        const pLng = pub.location?.lng ?? pub.location?.longitude;

        if (typeof pLat !== 'number' || typeof pLng !== 'number' || isNaN(pLat) || isNaN(pLng)) {
          return;
        }

        const isVideo = pub.mediaType === 'VIDEO';
        const mediaIcon = isVideo ? '🎥' : '📷';

        const pubIconHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 38px;
            height: 38px;
            background: #0A0A0A;
            border: 2px solid #D4AF37;
            border-radius: 50%;
            box-shadow: 0 4px 14px rgba(212, 175, 55, 0.45);
            cursor: pointer;
            transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          " class="hover:scale-110">
            <span style="font-size: 16px; line-height: 1;">${mediaIcon}</span>
            <div style="
              position: absolute;
              bottom: -4px;
              right: -4px;
              background: #D4AF37;
              color: #000000;
              font-size: 8px;
              font-weight: 900;
              padding: 1px 3px;
              border-radius: 4px;
              border: 1px solid #0A0A0A;
              font-family: monospace;
            ">PUB</div>
          </div>
        `;

        const pubMarkerIcon = L.divIcon({
          html: pubIconHtml,
          className: 'custom-citizen-pub-marker',
          iconSize: [38, 38],
          iconAnchor: [19, 19]
        });

        const pubMarker = L.marker([pLat, pLng], { icon: pubMarkerIcon }).addTo(group);

        pubMarker.on('click', () => {
          setSelectedIncident(null);
          setSelectedPublication(pub);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([pLat, pLng]);
          }
        });
      });
    }

    // Dessiner le marqueur et le cercle de précision de l'utilisateur en temps réel
    if (locationStatus === 'AVAILABLE' && coords) {
      const uLat = coords.latitude;
      const uLng = coords.longitude;

      // Cercle de précision transparent bleu
      L.circle([uLat, uLng], {
        radius: 35,
        color: '#2563EB',
        fillColor: '#2563EB',
        fillOpacity: 0.12,
        weight: 1.5,
        interactive: false
      }).addTo(group);

      // Marqueur bleu Android
      const userDotHtml = `
        <div style="
          position: relative;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #2563EB;
          border: 3px solid #FFFFFF;
          box-shadow: 0 0 10px rgba(37,99,235,0.85);
        "></div>
      `;

      const userDotIcon = L.divIcon({
        html: userDotHtml,
        className: 'custom-user-gps-dot',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });

      L.marker([uLat, uLng], { icon: userDotIcon, zIndexOffset: 1000 }).addTo(group);
    }

  }, [cityIncidents, situations, cityPublications, activeFilter, viewMode, displayMode, locationStatus, coords]);

  const handleRecenter = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsNotification("❌ La géolocalisation n'est pas prise en charge sur cet appareil.");
      setTimeout(() => setGpsNotification(null), 3500);
      return;
    }

    setGpsNotification("📡 Recherche du signal GPS en cours…");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if ((lat === 0 && lng === 0) || !lat || !lng) {
          setGpsNotification("❌ Signal GPS invalide (0,0).");
          setTimeout(() => setGpsNotification(null), 4000);
          return;
        }
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 15);
        }
        setGpsNotification("📍 Position GPS synchronisée et recentrée");
        setTimeout(() => setGpsNotification(null), 3000);
      },
      (err) => {
        let msg = "Impossible de récupérer votre position GPS.";
        if (err.code === err.PERMISSION_DENIED) {
          msg = "❌ Accès GPS refusé par l'utilisateur ou le système.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = "❌ Signal GPS indisponible sur cet appareil.";
        } else if (err.code === err.TIMEOUT) {
          msg = "❌ Délai d'attente GPS dépassé.";
        }
        setGpsNotification(msg);
        setTimeout(() => setGpsNotification(null), 4000);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const filteredIncidentsForList = cityIncidents.filter(
    (inc) => activeFilter === 'all' || inc.type === activeFilter
  );

  const filteredPublicationsForList = cityPublications.filter((p) => {
    if (activeFilter === 'publications') return true;
    return true;
  });

  return (
    <div className="relative w-full h-[calc(100vh-130px)] rounded-3xl overflow-hidden border border-gray-800 shadow-2xl flex flex-col">
      
      {/* Notification Toast GPS Android-First */}
      {gpsNotification && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[500] px-4 py-2.5 rounded-2xl bg-[#0A0A0A]/95 border border-[#D4AF37]/40 shadow-2xl text-[11px] font-mono font-bold text-white tracking-wide flex items-center gap-2 animate-in fade-in slide-in-from-top duration-150 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping shrink-0" />
          <span>{gpsNotification}</span>
        </div>
      )}

      {/* Top Bar: Category Filters & Display Mode Toggle (Map vs List) */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {/* Category Filter Pill Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 bg-[#0A0A0A]/90 light:bg-[#FAF8F5]/90 backdrop-blur-md rounded-2xl border border-gray-800 light:border-[#E5E0D5] shadow-lg flex-1">
            {CATEGORY_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${
                  activeFilter === f.id
                    ? 'bg-[#D4AF37] text-black shadow'
                    : 'bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:bg-gray-700 light:hover:bg-[#DCD7CD]'
                }`}
              >
                <span>{f.icon}</span>
                <span>{f.label}</span>
              </button>
            ))}
          </div>

          {/* Map vs List Mode Switcher */}
          <div className="flex items-center gap-1 bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/95 backdrop-blur-md p-1 rounded-2xl border border-gray-800 light:border-[#E5E0D5] shadow-lg shrink-0">
            <button
              onClick={() => setDisplayMode('map')}
              className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                displayMode === 'map' ? 'bg-[#D4AF37] text-black' : 'text-gray-300 light:text-[#57524D] hover:text-white light:hover:text-black'
              }`}
              title="Vue Carte"
            >
              <MapIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Carte</span>
            </button>
            <button
              onClick={() => setDisplayMode('list')}
              className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                displayMode === 'list' ? 'bg-[#D4AF37] text-black' : 'text-gray-300 light:text-[#57524D] hover:text-white light:hover:text-black'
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
                  : 'bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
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
                  : 'bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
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
                  : 'bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
              }`}
              title="Afficher les alertes de sécurité"
            >
              ALERTES
            </button>
            <button
              onClick={() => setViewMode('publications')}
              className={`p-2 px-2.5 rounded-xl border text-[9px] font-mono font-bold shadow-xl transition-all ${
                viewMode === 'publications'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
                  : 'bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
              }`}
              title="Afficher les publications citoyennes"
            >
              PUBS
            </button>

            <button
              onClick={handleRecenter}
              className="p-3 rounded-2xl bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border border-gray-800 light:border-[#E5E0D5] shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
              title="Recentrer ma position"
            >
              <Navigation className="w-5 h-5 text-[#D4AF37]" />
            </button>

            <button
              onClick={() => setShowLegend(!showLegend)}
              className="p-3 rounded-2xl bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-white light:text-[#171513] border border-gray-800 light:border-[#E5E0D5] shadow-xl hover:text-[#D4AF37] active:scale-95 transition-all"
              title="Légende de la carte"
            >
              <Layers className="w-5 h-5 text-[#D4AF37]" />
            </button>
          </div>

          {/* Map Legend Popup Drawer */}
          {showLegend && (
            <div className="absolute top-20 left-3 z-[400] p-3.5 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/95 border border-gray-800 light:border-[#E5E0D5] text-white light:text-[#171513] text-xs shadow-2xl space-y-2 w-48 backdrop-blur-md animate-in fade-in">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-1.5 font-bold text-[11px] uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
                <span>Légende des Risques</span>
                <button onClick={() => setShowLegend(false)}><X className="w-3.5 h-3.5 text-gray-400 light:text-[#7A746E]" /></button>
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

          {/* Conteneur Territorial Restitué sur la Carte */}
          <div className="absolute bottom-4 left-3 z-[400] max-w-[280px] xs:max-w-xs p-2.5 rounded-2xl bg-[#0E0E0E]/95 light:bg-[#FAF8F5]/95 border border-gray-800/90 light:border-[#E5E0D5] text-white light:text-[#171513] text-[11px] shadow-2xl backdrop-blur-md space-y-1">
            <div className="flex items-center justify-between border-b border-gray-800/80 light:border-[#E5E0D5] pb-1 font-bold text-[10.5px] text-[#D4AF37] light:text-[#A98720] font-mono">
              <div className="flex items-center gap-1 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                <span className="truncate">📍 Position & Hiérarchie</span>
              </div>
              <span className="text-[8.5px] font-mono px-1.5 py-0.2 rounded bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 shrink-0">
                11I CERTIFIÉ
              </span>
            </div>

            <div className="space-y-0.5 font-mono text-[10px] text-gray-300 light:text-[#57524D]">
              <div className="flex justify-between items-center gap-2">
                <span className="text-gray-400 light:text-[#7A746E] shrink-0">Commune :</span>
                <span className="font-bold text-white light:text-[#171513] truncate">{displayedCommune}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-gray-400 light:text-[#7A746E] shrink-0">Métropole :</span>
                <span className="font-bold text-white light:text-[#171513] truncate">{displayedMetro}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-gray-400 light:text-[#7A746E] shrink-0">Département :</span>
                <span className="font-bold text-amber-300 light:text-amber-800 truncate">{displayedDept}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-gray-400 light:text-[#7A746E] shrink-0">Région :</span>
                <span className="font-bold text-emerald-300 light:text-emerald-800 truncate">{displayedRegion}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-gray-400 light:text-[#7A746E] shrink-0">Pays :</span>
                <span className="font-bold text-white light:text-[#171513] truncate">République de Côte d'Ivoire 🇨🇮</span>
              </div>
            </div>
          </div>

          {/* Leaflet Map Canvas */}
          <div ref={mapContainerRef} className="w-full h-full bg-[#000000] z-0 pt-16" />
        </>
      ) : (
        /* VIEW MODE: LIST OF INCIDENTS PROXIMITY */
        <div className="w-full h-full bg-[#08080A] light:bg-[#FAF8F5] pt-16 px-4 overflow-y-auto space-y-3 pb-24">
          <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5E0D5]">
            <h2 className="text-xs font-black uppercase text-[#D4AF37] light:text-[#A98720] font-mono tracking-wider">
              📋 Incidents à Proximité ({filteredIncidentsForList.length})
            </h2>
            <span className="text-[10px] text-gray-400 light:text-[#7A746E] font-mono">Zone : {selectedCity.name}</span>
          </div>

          {filteredIncidentsForList.length === 0 ? (
            <div className="text-center py-16 space-y-3 text-gray-400 light:text-[#7A746E]">
              <span className="text-3xl">📭</span>
              <p className="text-xs font-semibold text-gray-300 light:text-[#171513]">
                Aucun incident signalé pour {selectedCity.name} actuellement.
              </p>
              <p className="text-[11px] text-gray-500 light:text-[#7A746E] max-w-xs mx-auto">
                Le secteur est calme. Vous pouvez signaler tout nouvel événement ou passer sur la vue carte.
              </p>
              <button
                onClick={() => setDisplayMode('map')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171717] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-[#D4AF37] light:text-[#A98720] hover:border-[#D4AF37]/50 shadow-xs"
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Voir la carte de {selectedCity.name}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredIncidentsForList.map((inc) => {
                const trust = calculateIncidentTrust(inc);
                return (
                  <div
                    key={inc.id}
                    onClick={() => setSelectedIncident(inc)}
                    className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 transition-all cursor-pointer space-y-2 shadow-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">
                          {inc.type === 'accident' ? '🚗' : inc.type === 'inondation' ? '🌧️' : inc.type === 'incendie' ? '🔥' : inc.type === 'route_bloquee' ? '🚧' : '⚡'}
                        </span>
                        <div>
                          <h3 className="text-xs font-bold text-white light:text-[#171513]">{inc.title}</h3>
                          <span className="text-[10px] text-gray-400 light:text-[#7A746E] flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#D4AF37] light:text-[#A98720]" /> {inc.location.addressName || selectedCity.name}
                          </span>
                        </div>
                      </div>
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${trust.color}`}>
                        {trust.statusLabel}
                      </span>
                    </div>

                    <p className="text-xs text-gray-300 light:text-[#57524D] line-clamp-2">{inc.description}</p>

                    <div className="flex items-center justify-between text-[10px] text-gray-400 light:text-[#7A746E] pt-1 border-t border-gray-800/80 light:border-[#E5E0D5]">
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
        <div className="absolute bottom-3 left-3 right-3 z-[400] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/95 backdrop-blur-md border border-[#D4AF37]/50 light:border-[#E5E0D5] text-white light:text-[#171513] shadow-2xl animate-in slide-in-from-bottom duration-200">
          
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 uppercase font-mono">
                {selectedIncident.type}
              </span>
              <h3 className="text-sm font-bold text-white light:text-[#171513] mt-1 leading-snug">
                {selectedIncident.title}
              </h3>
            </div>
            <button
              onClick={() => setSelectedIncident(null)}
              className="p-1.5 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-gray-300 light:text-[#57524D] line-clamp-2 mb-2">
            {selectedIncident.description}
          </p>

          {/* Trust & Confidence Badge */}
          {(() => {
            const trust = calculateIncidentTrust(selectedIncident);
            return (
              <div className="mb-2.5 p-2.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between text-xs shadow-xs">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${trust.color}`}>
                    {trust.statusLabel}
                  </span>
                  <span className="text-[11px] text-gray-400 light:text-[#7A746E] font-mono">
                    Confiance : <strong className="text-white light:text-[#171513]">{trust.score}%</strong>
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
              <div className="my-2.5 p-2.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] text-xs space-y-1 shadow-xs">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
                  <span>🧠 ANALYSE INTELLIGENCE AFRISOS</span>
                  <span className="px-1.5 py-0.5 rounded bg-red-500/20 light:bg-red-50 text-red-300 light:text-red-700">
                    Retard : +{impact.estimatedDelayMinutes.formatted}
                  </span>
                </div>
                <p className="text-[11px] text-gray-300 light:text-[#57524D] font-medium">
                  {impact.recommendation}
                </p>
              </div>
            );
          })()}

          <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
            <span className="text-[11px] text-gray-400 light:text-[#7A746E] flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#D4AF37] light:text-[#A98720]" />
              {selectedIncident.location.addressName}
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onVoteIncident(selectedIncident.id, 'confirm')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                  selectedIncident.userVoted === 'confirm'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:text-emerald-400'
                }`}
              >
                <ThumbsUp className="w-3 h-3" />
                <span>{selectedIncident.confirmationsCount}</span>
              </button>

              <button
                onClick={() => onShareIncident(selectedIncident)}
                className="p-1.5 rounded-xl bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:text-[#D4AF37]"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* FICHE COMPACTE : PUBLICATION CITOYENNE SÉLECTIONNÉE SUR LA CARTE   */}
      {/* ------------------------------------------------------------------ */}
      {selectedPublication && (
        <div 
          id="map-selected-publication-sheet"
          className="absolute bottom-3 left-3 right-3 z-[400] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/95 backdrop-blur-md border border-[#D4AF37]/60 light:border-[#E5E0D5] text-white light:text-[#171513] shadow-2xl animate-in slide-in-from-bottom duration-200 space-y-3"
        >
          {/* Entête Auteur & Statut & Bouton Fermer */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#1A1A1A] light:bg-[#E8E4DB] border border-[#D4AF37]/40 flex items-center justify-center text-sm font-black text-[#D4AF37] light:text-[#A98720] overflow-hidden shrink-0">
                {selectedPublication.authorAvatar ? (
                  <img src={selectedPublication.authorAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span>{selectedPublication.authorName?.charAt(0) || 'C'}</span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-white light:text-[#171513] leading-none">
                    {selectedPublication.authorName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 text-[9px] font-mono font-bold">
                    {selectedPublication.mediaType === 'VIDEO' ? '🎥 VIDÉO' : '📷 PHOTO'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-gray-400 light:text-[#7A746E] mt-0.5">
                  <Clock className="w-3 h-3 text-gray-400 light:text-[#7A746E]" />
                  <span>{formatTimeAgo(selectedPublication.createdAt)}</span>
                  <span>•</span>
                  <span className="text-emerald-400 font-bold uppercase">{selectedPublication.status || 'PUBLIÉ'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedPublication(null)}
              className="p-1.5 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D] hover:text-white"
              title="Fermer la fiche"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Média compact (Aperçu photo ou vidéo avec preload metadata) */}
          <div className="relative rounded-2xl overflow-hidden bg-black border border-gray-800 light:border-[#E5E0D5] max-h-48 flex items-center justify-center">
            {selectedPublication.mediaType === 'PHOTO' ? (
              <img
                src={selectedPublication.mediaUrl}
                alt={selectedPublication.caption || 'Photo citoyenne'}
                className="w-full max-h-48 object-cover mx-auto"
                loading="lazy"
              />
            ) : (
              <video
                src={selectedPublication.mediaUrl}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-48 bg-black object-contain"
              />
            )}
          </div>

          {/* Légende / Description si disponible */}
          {selectedPublication.caption && (
            <p className="text-xs text-gray-200 light:text-[#57524D] line-clamp-2 leading-relaxed">
              {selectedPublication.caption}
            </p>
          )}

          {/* Localisation précise */}
          <div className="p-2.5 rounded-xl bg-black/50 light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-[11px] text-gray-300 light:text-[#57524D] shadow-2xs">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
              <span className="truncate">{selectedPublication.location?.addressName || selectedCity.name}</span>
            </div>
            {typeof selectedPublication.location?.lat === 'number' && (
              <span className="font-mono text-[9px] text-[#D4AF37] light:text-[#A98720] shrink-0 ml-1">
                {selectedPublication.location.lat.toFixed(4)}, {selectedPublication.location.lng?.toFixed(4)}
              </span>
            )}
          </div>

          {/* Actions : [ Centrer sur la carte ]  [ Voir la publication ] */}
          <div className="flex items-center gap-2 pt-1 border-t border-gray-800 light:border-[#E5E0D5]">
            {/* Recentrer / Centrer sur la carte */}
            <button
              type="button"
              onClick={() => {
                const lat = selectedPublication.location?.lat ?? selectedPublication.location?.latitude;
                const lng = selectedPublication.location?.lng ?? selectedPublication.location?.longitude;
                if (typeof lat === 'number' && typeof lng === 'number' && mapInstanceRef.current) {
                  mapInstanceRef.current.flyTo([lat, lng], 17, { duration: 1 });
                }
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 text-gray-200 light:text-[#171513] text-xs font-bold flex items-center justify-center gap-1.5 min-h-[44px] active:scale-95 transition-all shadow-2xs"
            >
              <Navigation className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
              <span>Centrer sur la carte</span>
            </button>

            {/* Voir la publication complète dans le fil */}
            {onOpenPublication && (
              <button
                type="button"
                id="map-btn-view-full-publication"
                onClick={() => {
                  onOpenPublication(selectedPublication.id);
                  setSelectedPublication(null);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 min-h-[44px] shadow-lg active:scale-95 transition-all"
              >
                <span>Voir la publication</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

        </div>
      )}


    </div>
  );
};
