import React, { useEffect, useRef, useState } from 'react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { closeOnMap } from '../../services/MapClosureService';
import { ABIDJAN_COMMUNES } from '../../shared/directory';
import { RoutingService } from '../../services/RoutingService';
import { PharmacyPhotoSubmit } from '../shared/PharmacyPhotoSubmit';
import { notDeployedMessage } from '../../utils/cityAccess';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { getPublicAuthorName, getSafePublicAvatar } from '../../utils/publicIdentity';
import { escapeHtml } from '../../utils/escapeHtml';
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
  Pencil,
  Video,
  ArrowRight,
  ExternalLink,
  MessageSquare,
  Clock,
  CloudSun,
  Activity,
  Radio,
  Phone,
  Crown,
  ArrowLeft,
  Bot,
  Plus,
  Minus,
  Route,
  Search,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { 
  Incident, 
  IncidentType, 
  CityPreset, 
  SOSAlertData, 
  CitizenPublication, 
  CitizenPublicationLocation, 
  SentinelleUser,
  Alert,
  ProtectedTrip
} from '../../types';
import { CopilotMapBottomSheet } from '../Copilot/CopilotMapBottomSheet';
import { NeighborhoodVibeWidget } from '../NeighborhoodVibeWidget';
import { VoiceReportButton } from '../VoiceReportButton';
import { markVoiceReport } from '../../utils/voiceReportFlag';
import { TerritoryNode } from '../../types/territory';
import { correlateIncidentsIntoSituations, analyzeIncidentImpact } from '../../services/IntelligenceService';
import { calculateIncidentTrust } from '../../services/IncidentTrustService';
import { formatTimeAgo } from '../../utils/storage';
import { AlertRepository } from '../../repositories/AlertRepository';
import { SOSRepository } from '../../repositories/SOSRepository';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { MapTripShortcut } from './MapTripShortcut';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { FamilyTripAlertService } from '../../services/FamilyTripAlertService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { isPublicationExpired, isIncidentExpired } from '../../services/IncidentExpirationService';
import { filterIncidentsForCity } from '../../data/locations';
import { IncidentRepository, isMockIncident } from '../../repositories/IncidentRepository';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { LocationService } from '../../services/LocationService';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { useUserPlan } from '../../hooks/useUserPlan';
import { getAlertRadiusKm } from '../../config/businessPlans';
import { calculateDistanceMeters } from '../../services/IntelligenceService';
import { CallButton } from '../shared/CallButton';

interface MapViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  user?: SentinelleUser;
  mode?: 'USER' | 'FOUNDER';
  focusedLocation?: CitizenPublicationLocation | null;
  focusedPublicationId?: string | null;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  onOpenReport: (initialDescription?: string) => void;
  onOpenPublication?: (pubId: string) => void;
  onClearFocusedLocation?: () => void;
  isActive?: boolean;
  onBack?: () => void;
  /** Ouvre la page « Mon trajet » (raccourci rond sur la carte). */
  onOpenMyTrip?: () => void;
  isReportOpen?: boolean;
  /** Demande externe (ex: depuis Services & Dépannage) d'activer un filtre dès l'arrivée sur la carte. */
  presetCategoryFilter?: 'pharmacie_garde' | null;
  /** Appelé une fois le filtre externe appliqué, pour éviter de le réappliquer en boucle. */
  onPresetCategoryFilterApplied?: () => void;
}

const CATEGORY_FILTERS: { id: IncidentType | 'all' | 'publications' | 'pharmacie_garde' | 'pharmacie_toutes'; label: string; icon: string }[] = [
  { id: 'all', label: 'Tous', icon: '🌐' },
  { id: 'pharmacie_garde', label: 'Pharmacies de garde', icon: '💊' },
  { id: 'pharmacie_toutes', label: 'Toutes les pharmacies', icon: '💊' },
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
  mode = 'USER',
  focusedLocation,
  focusedPublicationId,
  onVoteIncident,
  onShareIncident,
  onOpenReport,
  onOpenPublication,
  onClearFocusedLocation,
  isActive = true,
  onBack,
  onOpenMyTrip,
  isReportOpen = false,
  presetCategoryFilter,
  onPresetCategoryFilterApplied
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const { userPlan } = useUserPlan();
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  // État local synchronisé avec les ouvertures de formulaires de signalement
  const [internalReportOpen, setInternalReportOpen] = useState(false);

  useEffect(() => {
    const handleReportModalToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ isOpen?: boolean }>;
      setInternalReportOpen(Boolean(customEvent.detail?.isOpen));
    };

    window.addEventListener('afrisos:report-modal-toggle', handleReportModalToggle);
    return () => {
      window.removeEventListener('afrisos:report-modal-toggle', handleReportModalToggle);
    };
  }, []);

  const isFormActive = Boolean(isReportOpen || internalReportOpen);

  // Micro-gestes tactiles : Détection de swipe et bascule Plan / Satellite
  const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');
  const [gestureToast, setGestureToast] = useState<{ message: string; id: number } | null>(null);
  const tileLayersRef = useRef<{ streets: L.TileLayer; satellite: L.TileLayer } | null>(null);
  const currentTileLayerRef = useRef<L.TileLayer | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);

  const handleToggleMapStyle = (target?: 'streets' | 'satellite') => {
    setMapStyle(prev => {
      const next = target || (prev === 'streets' ? 'satellite' : 'streets');
      setGestureToast({
        message: next === 'satellite' ? '🛰️ Vue Satellite activée' : '🗺️ Vue Plan activée',
        id: Date.now()
      });
      return next;
    });
  };

  // Fermeture automatique du badge de notification après 2.5 secondes
  useEffect(() => {
    if (!gestureToast) return;
    const timer = setTimeout(() => {
      setGestureToast(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [gestureToast?.id]);


  const handleMapTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      touchStartTimeRef.current = Date.now();
    }
  };

  const handleMapTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || touchStartXRef.current === null) return;
    const endY = e.changedTouches[0].clientY;
    const endX = e.changedTouches[0].clientX;
    const deltaY = endY - touchStartYRef.current;
    const deltaX = endX - touchStartXRef.current;
    const deltaTime = Date.now() - touchStartTimeRef.current;

    // Détection d'un swipe rapide vertical (durée < 350ms, déplacement vertical > 60px dominant)
    if (deltaTime < 350 && Math.abs(deltaY) > 60 && Math.abs(deltaY) > Math.abs(deltaX) * 1.6) {
      handleToggleMapStyle();
    }

    touchStartYRef.current = null;
    touchStartXRef.current = null;
  };

  // Sécurité et vérification d'identité Souveraine : Le mode FOUNDER n'est accordé qu'avec l'authentification Fondateur certifiée
  const { firebaseUser, user: authUser } = useAuth();
  const currentUserEmail = (firebaseUser?.email || user?.email || authUser?.email || '').toLowerCase().trim();
  const founderModeActive = useFounderModeActive();
  const isFounderAuthorized = founderModeActive && (
    ((authUser?.role === 'FOUNDER' || (authUser as any)?.isFounder === true) && (authUser as any)?.revokedAt === undefined) ||
    ((authUser?.displayRole === 'COFOUNDER' || (authUser as any)?.isCoFounder === true) && (authUser as any)?.revokedAt === undefined) ||
    PublicationService.isFounder(currentUserEmail, authUser || user));
  const effectiveMode: 'USER' | 'FOUNDER' = (mode === 'FOUNDER' && isFounderAuthorized) ? 'FOUNDER' : 'USER';

  // Module « Pharmacies » : désactivé par défaut, seul le Fondateur le voit tant qu'il n'est pas activé.
  const pharmaciesOn = useModuleRegistry().isModuleVisible('pharmacies');
  const [activeFilter, setActiveFilter] = useState<IncidentType | 'all' | 'publications' | 'pharmacie_garde' | 'pharmacie_toutes'>('all');
  // Pharmacies de garde géolocalisées (saisies par le Fondateur), pour le filtre spécial de la carte.
  const [dutyPharmacies, setDutyPharmacies] = useState<Array<{ id: string; name: string; phone: string; address: string; lat?: number; lng?: number; photoV?: string; gallery?: string[] }>>([]);
  const [allPharmacyPoints, setAllPharmacyPoints] = useState<Array<{ id: string; name: string; phone: string; address: string; lat: number; lng: number; photoV?: string; gallery?: string[] }>>([]);
  const [dutyLoaded, setDutyLoaded] = useState(false);
  const [selectedPharmacy, setSelectedPharmacy] = useState<{ id: string; name: string; phone: string; address: string; lat?: number; lng?: number; photoV?: string; gallery?: string[]; distanceKm?: number | null; isNearest?: boolean; onDuty?: boolean } | null>(null);
  const dutyOnMap = dutyPharmacies.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number');
  const dutyNoPosition = dutyPharmacies.filter((p) => !(typeof p.lat === 'number' && typeof p.lng === 'number'));
  // Itinéraire vers une pharmacie, calculé et tracé sur NOTRE carte (moteur OSRM gratuit déjà utilisé par l'app).
  const [pharmacyRoute, setPharmacyRoute] = useState<{ id: string; geometry: [number, number][]; km: number; minutes: number; direct: boolean } | null>(null);
  const [pharmacyRouteBusy, setPharmacyRouteBusy] = useState(false);
  const [pharmacyRouteMsg, setPharmacyRouteMsg] = useState('');
  const pharmacyRouteLayerRef = useRef<any>(null);
  const computePharmacyRoute = async (ph: { id: string; lat?: number; lng?: number }) => {
    setPharmacyRouteMsg('');
    if (typeof ph.lat !== 'number' || typeof ph.lng !== 'number') return;
    if (!(locationStatus === 'AVAILABLE' && coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number')) {
      setPharmacyRouteMsg("Active ta position pour calculer l'itinéraire.");
      return;
    }
    setPharmacyRouteBusy(true);
    try {
      const r = await RoutingService.calculateRoute({ lat: coords.latitude, lng: coords.longitude } as any, { lat: ph.lat, lng: ph.lng } as any);
      if (!r || !r.geometry || r.geometry.length < 2) { setPharmacyRouteMsg("Itinéraire indisponible pour l'instant."); return; }
      // Sécurité : jamais de ligne droite (elle peut traverser bâtiments ou lagune). Pas de vraie route = pas de trait.
      if (r.status !== 'REAL_ROUTING') { setPharmacyRoute(null); setPharmacyRouteMsg("Impossible de calculer la route pour l'instant (réseau). Touche « Itinéraire » pour réessayer."); return; }
      setPharmacyRoute({ id: ph.id, geometry: r.geometry, km: r.distanceKm, minutes: r.estimatedMinutes, direct: false });
    } catch {
      setPharmacyRouteMsg("Itinéraire indisponible pour l'instant.");
    } finally {
      setPharmacyRouteBusy(false);
    }
  };
  // Dessine / efface le trait sur la carte ; l'itinéraire disparaît si on change de pharmacie ou de filtre.
  useEffect(() => {
    const L = (window as any).L;
    const map = mapInstanceRef.current;
    if (pharmacyRouteLayerRef.current && map) { try { map.removeLayer(pharmacyRouteLayerRef.current); } catch { /* déjà retiré */ } }
    pharmacyRouteLayerRef.current = null;
    if (!L || !map || !pharmacyRoute) return;
    const layer = L.polyline(pharmacyRoute.geometry, { color: '#2563EB', weight: 6, opacity: 0.9, dashArray: pharmacyRoute.direct ? '8 10' : undefined }).addTo(map);
    pharmacyRouteLayerRef.current = layer;
    try { map.fitBounds(layer.getBounds(), { padding: [70, 70], maxZoom: 16 }); } catch { /* carte pas prête */ }
  }, [pharmacyRoute]);
  useEffect(() => {
    // La fiche peut se fermer sans effacer l'itinéraire ; il ne s'efface que si on ouvre une AUTRE pharmacie (ou qu'on l'arrête).
    if (selectedPharmacy && pharmacyRoute && pharmacyRoute.id !== selectedPharmacy.id) setPharmacyRoute(null);
    setPharmacyRouteMsg('');
  }, [selectedPharmacy?.id]);
  // N'ajuste le cadrage de la carte qu'une fois par activation du filtre « Pharmacies de garde »,
  // pour ne pas recentrer sans arrêt la carte pendant que l'utilisateur la consulte.
  const pharmacyFitDoneRef = useRef<false | string>(false);
  const pickedFromPharmacyRef = useRef(false);
  // Le bandeau d'information des pharmacies s'efface tout seul après quelques secondes (ou d'un toucher).
  const [pharmacyBannerVisible, setPharmacyBannerVisible] = useState(true);
  useEffect(() => {
    if (activeFilter !== 'pharmacie_garde') { setPharmacyBannerVisible(true); return; }
    setPharmacyBannerVisible(true);
    const t = setTimeout(() => setPharmacyBannerVisible(false), 6000);
    return () => clearTimeout(t);
  }, [activeFilter, dutyLoaded]);
  const prevFilterRef = useRef(activeFilter);
  useEffect(() => {
    const isPh = activeFilter === 'pharmacie_garde' || activeFilter === 'pharmacie_toutes';
    if (!isPh) pharmacyFitDoneRef.current = false;
    // En quittant les filtres de pharmacies, la fiche ouverte se ferme (sauf une pharmacie venue de la recherche).
    const wasPh = prevFilterRef.current === 'pharmacie_garde' || prevFilterRef.current === 'pharmacie_toutes';
    if (wasPh && !isPh && !pickedFromPharmacyRef.current) setSelectedPharmacy(null);
    prevFilterRef.current = activeFilter;
  }, [activeFilter]);

  useEffect(() => {
    let alive = true;
    if (!pharmaciesOn) { setDutyPharmacies([]); setAllPharmacyPoints([]); setSelectedPharmacy(null); setDutyLoaded(true); setActiveFilter((f) => (f === 'pharmacie_garde' || f === 'pharmacie_toutes') ? 'all' : f); return () => { alive = false; }; }
    fetch(`/api/directory?cityId=${encodeURIComponent(selectedCity.id)}`)
      .then(r => r.json())
      .then(d => {
        if (!alive) return;
        const entries = Array.isArray(d?.entries) ? d.entries : [];
        const list = entries
          .filter((e: any) => e.category === 'pharmacie' && e.onDuty && (!e.dutyUntil || e.dutyUntil >= new Date().toISOString().slice(0, 10)))
          .map((e: any) => ({ id: e.id, name: e.name, phone: e.phone || '', address: e.address || '', ...(typeof e.lat === 'number' && typeof e.lng === 'number' ? { lat: e.lat, lng: e.lng } : {}), ...(e.photoV ? { photoV: String(e.photoV) } : {}), ...(Array.isArray(e.gallery) && e.gallery.length ? { gallery: e.gallery.map(String) } : {}) }));
        setDutyPharmacies(list);
        setAllPharmacyPoints(entries
          .filter((e: any) => e.category === 'pharmacie' && e.active !== false && typeof e.lat === 'number' && typeof e.lng === 'number')
          .map((e: any) => ({ id: e.id, name: String(e.name || ''), phone: e.phone || '', address: e.address || '', lat: e.lat, lng: e.lng, ...(e.photoV ? { photoV: String(e.photoV) } : {}), ...(Array.isArray(e.gallery) && e.gallery.length ? { gallery: e.gallery.map(String) } : {}) })));
        setDutyLoaded(true);
      })
      .catch(() => { if (alive) { setDutyPharmacies([]); setDutyLoaded(true); } });
    return () => { alive = false; };
  }, [selectedCity.id, pharmaciesOn]);

  // Demande externe (depuis la page « Pharmacie de garde » de Services & Dépannage) d'activer ce filtre.
  useEffect(() => {
    if (presetCategoryFilter) {
      if (pharmaciesOn) setActiveFilter(presetCategoryFilter);
      onPresetCategoryFilterApplied?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetCategoryFilter]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [selectedPublication, setSelectedPublication] = useState<CitizenPublication | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [selectedSOS, setSelectedSOS] = useState<SOSAlertData | null>(null);
  // Fondateur : éléments clôturés sur la carte (masqués tout de suite) et relance de l'affichage des SOS
  const [closedLocalIds, setClosedLocalIds] = useState<Set<string>>(() => new Set());
  const [sosRefreshTick, setSosRefreshTick] = useState(0);
  const [selectedTerritoryNode, setSelectedTerritoryNode] = useState<TerritoryNode | null>(null);
  const [isTogglingTerritory, setIsTogglingTerritory] = useState(false);
  const [territoryRevision, setTerritoryRevision] = useState(0);
  // Rayon de recherche des pharmacies autour de l'utilisateur (km ; null = sans limite).
  const [pharmacyRadiusKm, setPharmacyRadiusKm] = useState<number | null>(5);
  // Une pharmacie située dans une zone verrouillée ne s'affiche pas (le Fondateur voit tout).
  const pharmacyLockOk = React.useCallback((lat: number, lng: number) => {
    if (effectiveMode === 'FOUNDER') return true;
    const t = TerritoryRegistryRepository.getTerritoryForCoordinates(lat, lng);
    return !t || TerritoryRegistryRepository.isTerritoryOpen(t.id);
  }, [effectiveMode, territoryRevision]);
  // « Toutes les pharmacies » : à Abidjan, uniquement les pharmacies d'Abidjan ; hors zones verrouillées.
  const onAbidjan = selectedCity.id === 'abidjan' || ABIDJAN_COMMUNES.some((c) => c.id === selectedCity.id);
  const allPharmaciesVisible = React.useMemo(
    () => allPharmacyPoints.filter((p) => (!onAbidjan || (p.lat >= 5.15 && p.lat <= 5.60 && p.lng >= -4.30 && p.lng <= -3.75)) && pharmacyLockOk(p.lat, p.lng)),
    [allPharmacyPoints, pharmacyLockOk, onAbidjan],
  );
  const [showTerritoryLayer, setShowTerritoryLayer] = useState(effectiveMode === 'FOUNDER');
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  // Barre du haut pliable + recherche de lieux (départ / arrivée du trajet)
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  // Quand la barre du haut est pliée, les contrôles remontent tout en haut à côté du bouton pour déplier
  const T16 = headerCollapsed ? 'top-1.5' : 'top-16';
  const T20 = headerCollapsed ? 'top-14' : 'top-20';
  const [showPlaceSearch, setShowPlaceSearch] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<Array<{ name: string; city: string; district?: string; lat: number; lng: number }>>([]);
  const [pickedPlace, setPickedPlace] = useState<{ name: string; city: string; district?: string; lat: number; lng: number } | null>(null);

  useEffect(() => {
    const q = placeQuery.trim();
    if (!showPlaceSearch || q.length < 2) { setPlaceResults([]); return; }
    setPlaceResults(GeographicSearchService.searchPlaces(q, selectedCity).slice(0, 6));
    let cancelled = false;
    const t = setTimeout(() => {
      GeographicSearchService.searchPlacesAsync(q, selectedCity, GeographicSearchService.getLastKnownGps())
        .then((res) => { if (!cancelled && res) setPlaceResults(res.slice(0, 6)); })
        .catch(() => {});
    }, 500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [placeQuery, showPlaceSearch, selectedCity]);

  // Pharmacies trouvées par leur nom (sans accents ni majuscules) : proposées avant les lieux.
  const pharmacyHits = React.useMemo(() => {
    const q = placeQuery.trim();
    if (!showPlaceSearch || q.length < 2) return [] as typeof allPharmacyPoints;
    const flat = (t: string) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const tokens = flat(q).split(' ').filter(Boolean);
    if (!tokens.length) return [] as typeof allPharmacyPoints;
    return allPharmaciesVisible.filter((p) => { const h = flat(`${p.name} ${p.address}`); return tokens.every((t) => h.includes(t)); }).slice(0, 5);
  }, [placeQuery, showPlaceSearch, allPharmaciesVisible]);
  // Le repère doré d'une pharmacie cherchée disparaît quand on ferme sa fiche.
  useEffect(() => {
    if (!selectedPharmacy && pickedFromPharmacyRef.current) { pickedFromPharmacyRef.current = false; setPickedPlace(null); setPlaceQuery(''); }
  }, [selectedPharmacy]);
  const pickPharmacy = (ph: (typeof allPharmacyPoints)[number]) => {
    pickPlace({ name: ph.name, city: selectedCity.name, district: ph.address || undefined, lat: ph.lat, lng: ph.lng });
    pickedFromPharmacyRef.current = true;
    setSelectedPharmacy({ id: ph.id, name: ph.name, phone: ph.phone, address: ph.address, lat: ph.lat, lng: ph.lng, photoV: ph.photoV, gallery: ph.gallery, onDuty: dutyPharmacies.some((d) => d.id === ph.id) });
    setShowPlaceSearch(false);
  };

  // Repère doré sur le lieu cherché (retiré quand on efface la recherche)
  const placeMarkerRef = useRef<L.Marker | null>(null);
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (placeMarkerRef.current) {
      try { placeMarkerRef.current.remove(); } catch { /* déjà retiré */ }
      placeMarkerRef.current = null;
    }
    if (!map || !pickedPlace) return;
    try {
      const icon = L.divIcon({
        className: '',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%)"><div style="max-width:170px;padding:4px 10px;border-radius:12px;background:#0A0A0A;color:#D4AF37;border:2px solid #D4AF37;font-size:12px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 8px rgba(0,0,0,.5)">${escapeHtml(pickedPlace.name)}</div><div style="width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:12px solid #D4AF37"></div></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });
      placeMarkerRef.current = L.marker([pickedPlace.lat, pickedPlace.lng], { icon, interactive: false, zIndexOffset: 1000 }).addTo(map);
    } catch { /* carte non prête */ }
    return () => {
      if (placeMarkerRef.current) {
        try { placeMarkerRef.current.remove(); } catch { /* déjà retiré */ }
        placeMarkerRef.current = null;
      }
    };
  }, [pickedPlace]);

  const pickPlace = (pt: { name: string; city: string; district?: string; lat: number; lng: number }) => {
    pickedFromPharmacyRef.current = false;
    setPickedPlace(pt);
    setPlaceResults([]);
    setPlaceQuery(pt.name);
    try { mapInstanceRef.current?.flyTo([pt.lat, pt.lng], 16, { duration: 1 }); } catch { /* carte non prête */ }
  };

  /** « Y aller » / « Partir d'ici » : ouvre Mon trajet avec le lieu déjà rempli. */
  const openTripFromPlace = (role: 'dest' | 'origin') => {
    if (!pickedPlace || !onOpenMyTrip) return;
    try { sessionStorage.setItem('afrisos_trip_prefill', JSON.stringify({ role, point: pickedPlace })); } catch { /* stockage indisponible */ }
    setShowPlaceSearch(false);
    onOpenMyTrip();
  };
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [isMapControlsExpanded, setIsMapControlsExpanded] = useState(false);
  const [showTerritoryDetails, setShowTerritoryDetails] = useState(false);
  const [viewMode, setViewMode] = useState<'incidents' | 'situations' | 'alerts' | 'publications'>('situations');
  const [displayMode, setDisplayMode] = useState<'map' | 'list'>('map');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Synchronisation dynamique du calque de tuiles (Plan OSM vs Satellite Esri World Imagery)
  useEffect(() => {
    if (!mapInstanceRef.current || displayMode !== 'map') return;
    const map = mapInstanceRef.current;

    // Initialiser les couches de tuiles au besoin
    if (!tileLayersRef.current) {
      tileLayersRef.current = {
        streets: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }),
        satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          attribution: '&copy; Esri, Maxar, Earthstar Geographics',
          maxZoom: 19
        })
      };
    }

    const targetLayer = mapStyle === 'satellite' ? tileLayersRef.current.satellite : tileLayersRef.current.streets;

    if (currentTileLayerRef.current !== targetLayer) {
      if (currentTileLayerRef.current) {
        map.removeLayer(currentTileLayerRef.current);
      }
      targetLayer.addTo(map);
      currentTileLayerRef.current = targetLayer;
      targetLayer.bringToBack();
    }
  }, [mapStyle, displayMode]);
  const [gpsNotification, setGpsNotification] = useState<string | null>(null);
  // Message court affiché AU MILIEU de l'écran (ex. Raphaël indisponible) : visible, jamais caché par les boutons
  const [centerNotice, setCenterNotice] = useState<string | null>(null);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [tripShortcutOpen, setTripShortcutOpen] = useState(false);
  const [activeTrip, setActiveTrip] = useState<ProtectedTrip | null>(() => ProtectedTripRepository.getActiveTrip());

  // Rafraîchissement automatique de l'état du trajet protégé actif
  useEffect(() => {
    setActiveTrip(ProtectedTripRepository.getActiveTrip());
  }, [isCopilotOpen]);

  useEffect(() => {
    const handleTripFocus = (e: any) => {
      const { destination, origin } = e.detail || {};
      if (mapInstanceRef.current && destination?.lat && destination?.lng) {
        if (origin?.lat && origin?.lng && (window as any).L?.latLngBounds) {
          const bounds = (window as any).L.latLngBounds(
            [origin.lat, origin.lng],
            [destination.lat, destination.lng]
          );
          mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
        } else {
          mapInstanceRef.current.flyTo([destination.lat, destination.lng], 15, { duration: 1 });
        }
      }
      setActiveTrip(ProtectedTripRepository.getActiveTrip());
    };

    window.addEventListener('afrisos_focus_trip_on_map', handleTripFocus);
    return () => {
      window.removeEventListener('afrisos_focus_trip_on_map', handleTripFocus);
    };
  }, []);

  // Synchronisation en temps réel du registre territorial (onSnapshot / notifyListeners)
  useEffect(() => {
    const unsub = TerritoryRegistryRepository.subscribe(() => {
      setTerritoryRevision(prev => prev + 1);
    });
    return () => unsub();
  }, []);

  // Activation automatique du calque territorial pour le Fondateur
  useEffect(() => {
    if (effectiveMode === 'FOUNDER') {
      setShowTerritoryLayer(true);
    }
  }, [effectiveMode]);

  // ModuleRegistry context integration for feature flags & module visibility
  const moduleRegistryContext = useModuleRegistry();
  const isModuleActive = (moduleId: string): boolean => {
    if (!moduleRegistryContext) return true;
    return moduleRegistryContext.isModuleActive(moduleId);
  };
  const canAccessModule = (moduleId: string) => {
    if (!moduleRegistryContext) return { allowed: true, status: 'ACTIVE' as const };
    return moduleRegistryContext.canAccessModule(moduleId);
  };
  const isModuleCitizenVisible = (moduleId: string): boolean => {
    if (!moduleRegistryContext) return true;
    return moduleRegistryContext.isModuleCitizenVisible(moduleId);
  };

  // Synchronisation dynamique du mode d'affichage selon le statut des calques
  useEffect(() => {
    const viewModeModuleMap: Record<string, string> = {
      situations: 'map_situations_ai',
      incidents: 'map_incidents',
      alerts: 'map_alerts_official',
      publications: 'map_publications',
    };
    const currentModuleId = viewModeModuleMap[viewMode];
    if (currentModuleId && !isModuleActive(currentModuleId)) {
      const candidates: ('situations' | 'incidents' | 'alerts' | 'publications')[] = ['situations', 'incidents', 'alerts', 'publications'];
      const activeCandidate = candidates.find(mode => isModuleActive(viewModeModuleMap[mode]));
      if (activeCandidate && activeCandidate !== viewMode) {
        setViewMode(activeCandidate);
      }
    }
  }, [viewMode, moduleRegistryContext?.modules]);

  // Recalcul du dimensionnement de la carte Leaflet lors de l'ouverture/fermeture de panneaux
  useEffect(() => {
    if (mapInstanceRef.current && displayMode === 'map') {
      const timer = setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [displayMode, showFilterMenu, showLayersMenu, showTerritoryDetails, selectedIncident, selectedAlert, selectedSOS, selectedPublication]);

  // Masquer la barre de navigation uniquement quand une feuille modale lourde est ouverte sur la carte
  // (Ne pas inclure showTerritoryDetails / showFilterMenu / showLayersMenu pour garder la bande territoriale stagnante)
  const isAnyMapPopupOpen = Boolean(
    isCopilotOpen ||
    selectedIncident ||
    selectedAlert ||
    selectedSOS ||
    selectedPublication
  );

  useEffect(() => {
    if (isAnyMapPopupOpen) {
      window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: true } }));
      return () => {
        window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: false } }));
      };
    }
  }, [isAnyMapPopupOpen]);

  const syncData = useHeaderSyncContext();
  const {
    detectedCommune,
    detectedMetropole,
    locationStatus,
    locationText,
    weatherStatus,
    weatherData,
    localTimeStr,
    criticalAlertsCount,
    activeAlertsCount,
    coords
  } = syncData;

  // Photos proposées par les utilisateurs : fenêtre d'envoi + invitation quand on est tout près d'une pharmacie.
  const [photoModalFor, setPhotoModalFor] = useState<{ id: string; name: string } | null>(null);
  const [nearPrompt, setNearPrompt] = useState<{ id: string; name: string } | null>(null);
  const askedThisSessionRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    // Seulement quand la carte est ouverte, avec la position déjà donnée à l'appli (aucun suivi en arrière-plan).
    if (!isActive || !firebaseUser || photoModalFor || nearPrompt || selectedPharmacy) return;
    if (!(locationStatus === 'AVAILABLE' && coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number')) return;
    const meters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
      const dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
      return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    const weekMs = 7 * 24 * 3600 * 1000;
    for (const ph of dutyPharmacies) {
      if (typeof ph.lat !== 'number' || typeof ph.lng !== 'number') continue;
      if (ph.photoV || (ph.gallery && ph.gallery.length)) continue;
      if (askedThisSessionRef.current.has(ph.id)) continue;
      if (meters(coords.latitude, coords.longitude, ph.lat, ph.lng) > 150) continue;
      const key = `afrisos_photo_ask_${ph.id}`;
      askedThisSessionRef.current.add(ph.id);
      try {
        const last = Number(localStorage.getItem(key) || 0);
        if (last && Date.now() - last < weekMs) continue;
        localStorage.setItem(key, String(Date.now()));
      } catch { /* stockage indisponible : on propose quand même, une seule fois par ouverture */ }
      setNearPrompt({ id: ph.id, name: ph.name });
      try {
        if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then((r) => r.showNotification(`Tu es près de ${ph.name}`, { body: 'Ajoute une photo de cette pharmacie pour aider les autres.', tag: 'afrisos_photo_ask' })).catch(() => {});
        }
      } catch { /* notification impossible : l'invitation dans l'appli suffit */ }
      break;
    }
  }, [isActive, firebaseUser, locationStatus, coords?.latitude, coords?.longitude, dutyPharmacies, photoModalFor, nearPrompt, selectedPharmacy]);

  // Résolution certifiée de la hiérarchie territoriale réelle
  const resolvedHierarchy = React.useMemo(() => {
    const targetName = (locationStatus === 'AVAILABLE' && detectedCommune) ? detectedCommune : selectedCity.name;
    return TerritoryRegistryRepository.getHierarchyChain(targetName);
  }, [detectedCommune, locationStatus, selectedCity.name]);

  const displayedCommune = locationStatus === 'AVAILABLE'
    ? (resolvedHierarchy.targetNode?.displayName || detectedCommune || 'En détection')
    : selectedCity.name;

  const shortCityName = selectedCity.name.replace(/\s*\([^)]*\)/g, '').trim();
  const shortCommuneName = displayedCommune.replace(/\s*\([^)]*\)/g, '').trim();
  const compactTerritoryLabel =
    shortCommuneName.toLowerCase() === shortCityName.toLowerCase()
      ? shortCommuneName
      : `${shortCommuneName} · ${shortCityName}`;

  const displayedMetro = locationStatus === 'AVAILABLE'
    ? (detectedMetropole || (resolvedHierarchy.department ? resolvedHierarchy.department.displayName.replace(/^Département d'|^Département de /i, '') : null))
    : (resolvedHierarchy.department ? resolvedHierarchy.department.displayName.replace(/^Département d'|^Département de /i, '') : null);

  const displayedDept = resolvedHierarchy.department?.displayName || null;
  const displayedRegion = resolvedHierarchy.region?.displayName || null;

  // Filtrage territorial strict selon la ville sélectionnée
  const cityIncidents = React.useMemo(() => {
    const raw = filterIncidentsForCity(incidents, selectedCity).filter(inc => !(inc as any).mapClosedAt && !closedLocalIds.has(inc.id));
    return IncidentRepository.isDemoMode() ? raw : raw.filter(inc => !isMockIncident(inc));
  }, [incidents, selectedCity, closedLocalIds]);

  // Liste unifiée des territoires géolocalisés (Communes et Villes avec coordonnées)
  const territoryNodesWithCoords = React.useMemo(() => {
    const all = TerritoryRegistryRepository.getAllNodes();
    const filtered = all.filter(n => 
      typeof n.lat === 'number' && 
      typeof n.lng === 'number' && 
      !isNaN(n.lat) && 
      !isNaN(n.lng) && 
      (n.lat !== 0 || n.lng !== 0) &&
      (n.type === 'COMMUNE' || n.type === 'VILLE')
    );
    const seen = new Set<string>();
    const uniqueNodes: TerritoryNode[] = [];
    for (const n of filtered) {
      const key = (n.displayName || n.officialName || n.id).toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueNodes.push(n);
      }
    }
    return uniqueNodes;
  }, [territoryRevision]);

  // Statistiques d'ouverture / verrouillage pour la console Fondateur
  const territoryStats = React.useMemo(() => {
    let openCount = 0;
    let lockedCount = 0;
    for (const n of territoryNodesWithCoords) {
      if (TerritoryRegistryRepository.isTerritoryOpen(n.id)) {
        openCount++;
      } else {
        lockedCount++;
      }
    }
    return { openCount, lockedCount, total: territoryNodesWithCoords.length };
  }, [territoryNodesWithCoords, territoryRevision]);

  const situations = React.useMemo(() => correlateIncidentsIntoSituations(cityIncidents), [cityIncidents]);

  // Chargement en temps réel des publications citoyennes
  useEffect(() => {
    const loadPubs = () => {
      try {
        const feed = PublicationRepository.getAll();
        setPublications(feed);
      } catch (err) {
        console.error("MapView: Erreur chargement publications", err);
      }
    };

    loadPubs();
    const unsubscribe = PublicationRepository.subscribe((updatedPubs) => {
      setPublications(updatedPubs);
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

  // Gestion du ciblage automatique (depuis « Voir sur la carte » du fil de publications ou SOS)
  useEffect(() => {
    if (!mapInstanceRef.current || displayMode !== 'map') return;

    if (focusedLocation) {
      const targetLat = focusedLocation.lat ?? focusedLocation.latitude;
      const targetLng = focusedLocation.lng ?? focusedLocation.longitude;

      if (typeof targetLat === 'number' && typeof targetLng === 'number' && !isNaN(targetLat) && !isNaN(targetLng) && targetLat !== 0 && targetLng !== 0) {
        const flyTimer = setTimeout(() => {
          try {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize();
              mapInstanceRef.current.flyTo([targetLat, targetLng], 16, { duration: 1.2 });
            }
          } catch (e) {
            console.warn('[MapView] Leaflet flyTo warning:', e);
          }
        }, 200);

        // Si un ID de publication est associé, ouvrir sa fiche ou l'incident correspondant
        if (focusedPublicationId) {
          const matchPub = publications.find(p => p.id === focusedPublicationId);
          if (matchPub) {
            if (matchPub.incidentId) {
              const matchInc = incidents.find(i => i.id === matchPub.incidentId);
              if (matchInc) {
                setSelectedIncident(matchInc);
                setSelectedPublication(null);
                setSelectedAlert(null);
                setSelectedSOS(null);
                return () => clearTimeout(flyTimer);
              }
            }
            setSelectedPublication(matchPub);
            setSelectedIncident(null);
            setSelectedAlert(null);
            setSelectedSOS(null);
          }
        }

        return () => clearTimeout(flyTimer);
      }
    }
  }, [focusedLocation, focusedPublicationId, publications, incidents, displayMode]);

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
    if (!mapContainerRef.current) return;

    if (displayMode === 'map') {
      if (!mapInstanceRef.current) {
        const initialLat = (focusedLocation && (focusedLocation.lat ?? focusedLocation.latitude)) || 
                           (coords && typeof coords.latitude === 'number' ? coords.latitude : selectedCity.lat);
        const initialLng = (focusedLocation && (focusedLocation.lng ?? focusedLocation.longitude)) || 
                           (coords && typeof coords.longitude === 'number' ? coords.longitude : selectedCity.lng);

        const map = L.map(mapContainerRef.current, {
          center: [initialLat, initialLng],
          zoom: focusedLocation ? 16 : selectedCity.zoom,
          zoomControl: false,
          attributionControl: false
        });

        // Primary OpenStreetMap Tile Layer
        const osmTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        });

        osmTile.addTo(map);

        const markersGroup = L.layerGroup().addTo(map);
        markersGroupRef.current = markersGroup;
        mapInstanceRef.current = map;

        setTimeout(() => map.invalidateSize(), 200);
      } else {
        // Just update view if map exists
        if (!focusedLocation) {
          mapInstanceRef.current.setView([selectedCity.lat, selectedCity.lng], selectedCity.zoom);
          setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
        }
      }
    } else {
      // If displayMode is NOT 'map', remove the instance
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersGroupRef.current = null;
      }
    }

    return () => {
      // Only remove on actual component unmount
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersGroupRef.current = null;
      }
    };
  }, [displayMode, selectedCity.lat, selectedCity.lng, selectedCity.zoom]); // Minimal dependencies for view updates

  // Update map markers when incidents, situations, alerts, or SOS change
  useEffect(() => {
    if (!isActive || !mapInstanceRef.current || !markersGroupRef.current || displayMode !== 'map') return;

    const group = markersGroupRef.current;
    group.clearLayers();

    // FILTRE SPÉCIAL « Pharmacies de garde » : on masque tout le reste de la carte et on n'affiche que ces pharmacies,
    // chacune pointée exactement à sa position (comme les publications), en mettant en avant les plus proches de
    // l'utilisateur plutôt que de montrer la ville entière d'un coup.
    if (activeFilter === 'pharmacie_garde' || activeFilter === 'pharmacie_toutes') {
      const isAllMode = activeFilter === 'pharmacie_toutes';
      const hasUserPos = locationStatus === 'AVAILABLE' && coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number';
      const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371;
        const dLat = (lat2 - lat1) * (Math.PI / 180);
        const dLon = (lon2 - lon1) * (Math.PI / 180);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      const dutyIds = new Set(dutyPharmacies.map((d) => d.id));
      const source = isAllMode
        ? allPharmaciesVisible.map((p) => ({ ...p, onDuty: dutyIds.has(p.id) }))
        : dutyOnMap.filter((p) => pharmacyLockOk(p.lat as number, p.lng as number)).map((p) => ({ ...p, onDuty: true }));
      let withDistance = source.map(ph => ({
        ...ph,
        distanceKm: hasUserPos ? haversineKm(coords!.latitude, coords!.longitude, ph.lat as number, ph.lng as number) : null,
      }));
      if (isAllMode && hasUserPos && pharmacyRadiusKm) withDistance = withDistance.filter((ph) => (ph.distanceKm ?? 0) <= pharmacyRadiusKm);
      if (hasUserPos) withDistance.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
      // Sans limite de rayon, on plafonne le nombre de repères pour garder une carte fluide (les plus proches d'abord).
      if (withDistance.length > 300) {
        const rLat = hasUserPos ? coords!.latitude : selectedCity.lat;
        const rLng = hasUserPos ? coords!.longitude : selectedCity.lng;
        withDistance = withDistance
          .map((ph) => ({ ph, d: haversineKm(rLat, rLng, ph.lat as number, ph.lng as number) }))
          .sort((a, b) => a.d - b.d).slice(0, 300).map((x) => x.ph);
      }
      const nearestId = hasUserPos && withDistance.length ? withDistance[0].id : null;

      if (isAllMode && hasUserPos && pharmacyRadiusKm) {
        L.circle([coords!.latitude, coords!.longitude], { radius: pharmacyRadiusKm * 1000, color: '#2563EB', weight: 1.5, fillColor: '#2563EB', fillOpacity: 0.04, interactive: false }).addTo(group);
      }

      withDistance.forEach((ph) => {
        const isNearest = ph.id === nearestId;
        const size = isAllMode ? (isNearest ? 44 : 30) : (isNearest ? 50 : 38);
        const border = isNearest ? '#2ECC71' : (ph.onDuty ? '#D4AF37' : '#9CA3AF');
        const glow = isNearest ? 'rgba(46,204,113,0.75)' : (ph.onDuty ? 'rgba(212,175,55,0.65)' : 'rgba(156,163,175,0.5)');
        const customHtml = `
          <div style="
            display: flex; align-items: center; justify-content: center;
            width: ${size}px; height: ${size}px; border-radius: 50%;
            background: #0A0A0A; border: 3px solid ${border};
            box-shadow: 0 0 ${isNearest ? 20 : 12}px ${glow};
          ">
            <span style="font-size: ${Math.round(size * 0.44)}px;">💊</span>
          </div>
        `;
        const icon = L.divIcon({ html: customHtml, className: 'custom-map-marker-pharmacy', iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
        const marker = L.marker([ph.lat as number, ph.lng as number], { icon, zIndexOffset: isNearest ? 1000 : (ph.onDuty ? 500 : 0) }).addTo(group);
        marker.on('click', () => setSelectedPharmacy({ ...ph, isNearest, onDuty: ph.onDuty }));
      });

      // On recadre la carte une fois par changement de filtre / de rayon / de position (jamais en boucle).
      const fitKey = `${activeFilter}:${hasUserPos ? 'pos' : 'nopos'}:${isAllMode ? (pharmacyRadiusKm ?? 'all') : ''}`;
      if (pharmacyFitDoneRef.current !== fitKey && (withDistance.length || (isAllMode && hasUserPos && pharmacyRadiusKm))) {
        pharmacyFitDoneRef.current = fitKey;
        if (isAllMode && hasUserPos && pharmacyRadiusKm) {
          // toBounds : carré de côté 2 × rayon (en mètres), sans avoir besoin que le cercle soit posé sur la carte.
          const b = L.latLng(coords!.latitude, coords!.longitude).toBounds(pharmacyRadiusKm * 2000);
          mapInstanceRef.current.fitBounds(b, { padding: [30, 30], maxZoom: 16 });
        } else {
          const nearby = hasUserPos ? withDistance.slice(0, Math.min(5, withDistance.length)) : withDistance;
          const points: [number, number][] = nearby.map(ph => [ph.lat as number, ph.lng as number]);
          if (hasUserPos) points.push([coords!.latitude, coords!.longitude]);
          if (points.length > 1) {
            const bounds = (window as any).L.latLngBounds(points);
            mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: hasUserPos ? 15 : 13 });
          } else if (points.length === 1) {
            mapInstanceRef.current.setView(points[0], 15);
          }
        }
        // Filtre « de garde » : on propose directement la plus proche (fiche ouverte), sans attendre un clic.
        if (!isAllMode && hasUserPos && withDistance.length) setSelectedPharmacy({ ...withDistance[0], isNearest: true, onDuty: true });
      }
      return;
    }

    // 1. CLUSTERS D'INTELLIGENCE
    if (viewMode === 'situations' && isModuleActive('map_situations_ai')) {
      const filteredSituations = situations.filter(
        (sit) => (activeFilter === 'all' || sit.type === activeFilter) &&
                 // En mode FOUNDER, bypass total des restrictions territoriales ; en mode USER, vérification stricte
                 (!sit.center || effectiveMode === 'FOUNDER' || TerritoryRegistryRepository.isTerritoryOpen(
                     TerritoryRegistryRepository.getTerritoryForCoordinates(sit.center.lat, sit.center.lng)?.id || ''
                 ))
      );

      filteredSituations.forEach((sit) => {
        if (!sit.center || typeof sit.center.lat !== 'number' || typeof sit.center.lng !== 'number') return;

        const isCritical = sit.severity === 'critique' || sit.severity === 'eleve';
        const color = isCritical ? '#EF4444' : sit.severity === 'modere' ? '#F59E0B' : '#10B981';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            border-radius: 50%;
            background: #0A0A0A;
            border: 3px solid ${color};
            box-shadow: 0 0 16px ${color}90;
            cursor: pointer;
          ">
            <span style="font-size: 20px;">
              ${
                sit.type === 'accident' ? '🚗' :
                sit.type === 'inondation' ? '🌧️' :
                sit.type === 'incendie' ? '🔥' :
                sit.type === 'coupure' ? '⚡' :
                sit.type === 'route_bloquee' ? '🚧' : '🚨'
              }
            </span>
            <span style="
              position: absolute;
              bottom: -6px;
              right: -6px;
              background: ${color};
              color: #000000;
              font-size: 10px;
              font-weight: 900;
              padding: 1px 5px;
              border-radius: 10px;
              border: 1px solid #FFFFFF;
              font-family: monospace;
            ">
              ${sit.incidentIds.length}
            </span>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-map-marker-cluster',
          iconSize: [44, 44],
          iconAnchor: [22, 22]
        });

        L.circle([sit.center.lat, sit.center.lng], {
          radius: (sit as any).radius || 400,
          color: color,
          fillColor: color,
          fillOpacity: 0.18,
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
            setSelectedAlert(null);
            setSelectedSOS(null);
            setSelectedPublication(null);
          }
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([sit.center.lat, sit.center.lng]);
          }
        });
      });

    // 2. INCIDENTS BRUTS
    } else if (viewMode === 'incidents' && isModuleActive('map_incidents')) {
      const filtered = cityIncidents.filter(
        (inc) => !isIncidentExpired(inc) &&
                 (activeFilter === 'all' || inc.type === activeFilter) &&
                 (effectiveMode === 'FOUNDER' || !inc.location || TerritoryRegistryRepository.isTerritoryOpen(
                   TerritoryRegistryRepository.getTerritoryForCoordinates(inc.location.lat, inc.location.lng)?.id || ''
                 ))
      );

      filtered.forEach((incident) => {
        if (!incident.location || typeof incident.location.lat !== 'number' || typeof incident.location.lng !== 'number') return;

        const isCritical = incident.severity === 'critique' || incident.severity === 'eleve';
        const color = isCritical ? '#EF4444' : incident.severity === 'modere' ? '#F97316' : '#EAB308';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 38px;
            height: 38px;
            border-radius: 50%;
            background: #0A0A0A;
            border: 3px solid ${color};
            box-shadow: 0 0 14px ${color}80;
            cursor: pointer;
          ">
            <span style="font-size: 17px;">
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
          iconSize: [38, 38],
          iconAnchor: [19, 19]
        });

        if (isCritical) {
          L.circle([incident.location.lat, incident.location.lng], {
            radius: 350,
            color: color,
            fillColor: color,
            fillOpacity: 0.16,
            weight: 1
          }).addTo(group);
        }

        const marker = L.marker([incident.location.lat, incident.location.lng], { icon }).addTo(group);

        marker.on('click', () => {
          setSelectedIncident(incident);
          setSelectedAlert(null);
          setSelectedSOS(null);
          setSelectedPublication(null);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([incident.location.lat, incident.location.lng]);
          }
        });
      });

    // 3. ALERTES OFFICIELLES (Validation stricte coordonnées réelles)
    } else if (viewMode === 'alerts' && isModuleActive('map_alerts_official')) {
      const planRadiusKm = getAlertRadiusKm(userPlan?.planId);
      const activeAlerts = AlertRepository.getActive().filter(
        (a) => a && a.location && 
               typeof a.location.lat === 'number' && 
               typeof a.location.lng === 'number' && 
               !isNaN(a.location.lat) && 
               !isNaN(a.location.lng) && 
               (a.location.lat !== 0 || a.location.lng !== 0) &&
               (effectiveMode === 'FOUNDER' || TerritoryRegistryRepository.isTerritoryOpen(
                 TerritoryRegistryRepository.getTerritoryForCoordinates(a.location.lat, a.location.lng)?.id || ''
               )) &&
               (calculateDistanceMeters(selectedCity.lat, selectedCity.lng, a.location.lat, a.location.lng) <= planRadiusKm * 1000)
      );


      activeAlerts.forEach((alert) => {
        const isDemo = alert.simulation === true || alert.alertId.includes('demo') || (alert.createdBy && alert.createdBy.includes('DÉMONSTRATION'));
        const color = isDemo ? '#F59E0B' : '#EF4444';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 44px;
            height: 44px;
            padding: 0 8px;
            border-radius: 22px;
            background: #0A0A0A;
            border: 3px solid ${color};
            box-shadow: 0 0 16px ${color}90;
            cursor: pointer;
            color: #FFFFFF;
            font-family: monospace;
            font-weight: 800;
            font-size: 10px;
            text-transform: uppercase;
            gap: 4px;
          ">
            <span>${isDemo ? '🟡' : '🚨'}</span>
            <span>${alert.type.slice(0, 5)}</span>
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
          fillOpacity: 0.18,
          weight: 2,
          dashArray: isDemo ? '4, 4' : undefined
        }).addTo(group);

        const marker = L.marker([alert.location.lat, alert.location.lng], { icon }).addTo(group);

        marker.on('click', () => {
          setSelectedAlert(alert);
          setSelectedSOS(null);
          setSelectedIncident(null);
          setSelectedPublication(null);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([alert.location.lat, alert.location.lng]);
          }
        });
      });
    }

    // 4. ALERTES SOS ACTIVES (Balises de détresse avec localisation certifiée)
    if (isModuleActive('map_sos_radar')) {
      SOSRepository.getAllActiveAlerts().then((activeSOSList) => {
        const validSOSList = activeSOSList.filter(
          (sos) => sos && sos.location && 
                   typeof sos.location.lat === 'number' && 
                   typeof sos.location.lng === 'number' && 
                   !isNaN(sos.location.lat) && 
                   !isNaN(sos.location.lng) && 
                   (sos.location.lat !== 0 || sos.location.lng !== 0) &&
                   sos.status !== 'RESOLVED' && 
                   sos.status !== 'CANCELLED'
        );

        validSOSList.forEach((sos) => {
          const sosColor = '#DC2626';
          const sosHtml = `
            <div style="
              position: relative;
              display: flex;
              align-items: center;
              justify-content: center;
              width: 48px;
              height: 48px;
              border-radius: 50%;
              background: #000000;
              border: 3px solid ${sosColor};
              box-shadow: 0 0 24px ${sosColor};
              cursor: pointer;
              animation: pulse 1.5s infinite;
            ">
              <span style="font-size: 22px;">🚨</span>
            </div>
          `;

          const sosIcon = L.divIcon({
            html: sosHtml,
            className: 'custom-map-marker-sos',
            iconSize: [48, 48],
            iconAnchor: [24, 24]
          });

          L.circle([sos.location!.lat, sos.location!.lng], {
            radius: Math.max(50, sos.location!.accuracy || 150),
            color: sosColor,
            fillColor: sosColor,
            fillOpacity: 0.25,
            weight: 2
          }).addTo(group);

          const sosMarker = L.marker([sos.location!.lat, sos.location!.lng], { icon: sosIcon }).addTo(group);

          sosMarker.on('click', () => {
            setSelectedSOS(sos);
            setSelectedAlert(null);
            setSelectedIncident(null);
            setSelectedPublication(null);
            if (mapInstanceRef.current) {
              mapInstanceRef.current.panTo([sos.location!.lat, sos.location!.lng]);
            }
          });
        });
      });
    }

    // 5. TRACÉ DES TRAJETS PROTÉGÉS EN COURS (Validé et Actif)
    const activeTrip = ProtectedTripRepository.getActiveTrip();

    if (
      activeTrip && 
      activeTrip.status !== 'ARRIVED' && 
      activeTrip.status !== 'CANCELLED' && 
      activeTrip.origin?.lat && 
      activeTrip.destination?.lat
    ) {
      const routeColor = (
        activeTrip.decisionState === 'CRITIQUE' ? '#EF4444' :
        activeTrip.decisionState === 'FORTEMENT_PERTURBE' || activeTrip.decisionState === 'PERTURBE' ? '#F59E0B' : '#D4AF37'
      );

      const latlngs: [number, number][] = activeTrip.analysis?.routeGeometry || [
        [activeTrip.origin.lat, activeTrip.origin.lng],
        [activeTrip.destination.lat, activeTrip.destination.lng]
      ];

      const corridorKm = activeTrip.corridorRadiusKm || 1.5;

      // Draw corridor buffer as a wide translucent polyline
      L.polyline(latlngs, {
        color: routeColor,
        weight: 26,
        opacity: 0.12,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);

      // Draw main route polyline on top
      L.polyline(latlngs, {
        color: routeColor,
        weight: 5,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);

      // Draw start and end buffer radius circles
      L.circle(latlngs[0], {
        radius: corridorKm * 1000,
        color: routeColor,
        fillColor: routeColor,
        fillOpacity: 0.05,
        weight: 1,
        dashArray: '4, 8'
      }).addTo(group);

      L.circle(latlngs[latlngs.length - 1], {
        radius: corridorKm * 1000,
        color: routeColor,
        fillColor: routeColor,
        fillOpacity: 0.05,
        weight: 1,
        dashArray: '4, 8'
      }).addTo(group);

      const originIcon = L.divIcon({
        html: `<div style="background:#10B981; width:28px; height:28px; border-radius:50%; border:2px solid #FFFFFF; display:flex; align-items:center; justify-content:center; box-shadow:0 0 10px rgba(16,185,129,0.8); font-size:12px;">🟢</div>`,
        className: 'custom-trip-origin',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([activeTrip.origin.lat, activeTrip.origin.lng], { icon: originIcon, title: `Départ: ${activeTrip.origin.name}` })
        .bindPopup(`<b>Départ :</b> ${escapeHtml(activeTrip.origin.name)}`)
        .addTo(group);

      const destIcon = L.divIcon({
        html: `<div style="background:#EF4444; width:28px; height:28px; border-radius:50%; border:2px solid #FFFFFF; display:flex; align-items:center; justify-content:center; box-shadow:0 0 10px rgba(239,68,68,0.8); font-size:12px;">🏁</div>`,
        className: 'custom-trip-dest',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([activeTrip.destination.lat, activeTrip.destination.lng], { icon: destIcon, title: `Destination: ${activeTrip.destination.name}` })
        .bindPopup(`<b>Destination :</b> ${escapeHtml(activeTrip.destination.name)}`)
        .addTo(group);
    }

    // 6. PUBLICATIONS CITOYENNES GÉOLOCALISÉES GLOBALES (Communes à tous les utilisateurs & invités)
    if ((viewMode === 'publications' || activeFilter === 'publications' || activeFilter === 'all' || Boolean(focusedPublicationId)) && isModuleActive('map_publications')) {
      publications.forEach((pub) => {
        if ((pub as any).mapClosedAt || closedLocalIds.has(pub.id)) return;
        if (isPublicationExpired(pub, incidents)) return;
        const pLat = pub.location?.lat ?? pub.location?.latitude;
        const pLng = pub.location?.lng ?? pub.location?.longitude;

        if (typeof pLat !== 'number' || typeof pLng !== 'number' || isNaN(pLat) || isNaN(pLng) || (pLat === 0 && pLng === 0)) return;

        const isVideo = pub.mediaType === 'VIDEO';
        const pubColor = isVideo ? '#8B5CF6' : '#D4AF37';

        const customHtml = `
          <div style="
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: #0A0A0A;
            border: 2.5px solid ${pubColor};
            box-shadow: 0 0 15px ${pubColor}80;
            cursor: pointer;
          ">
            <span style="font-size: 18px;">${isVideo ? '🎥' : '📷'}</span>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-map-marker-pub',
          iconSize: [40, 40],
          iconAnchor: [20, 20]
        });

        const marker = L.marker([pLat, pLng], { icon }).addTo(group);

        marker.on('click', () => {
          setSelectedPublication(pub);
          setSelectedIncident(null);
          setSelectedAlert(null);
          setSelectedSOS(null);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.panTo([pLat, pLng]);
          }
        });
      });
    }

    // 7. POSITION GPS RÉELLE DE L'UTILISATEUR (Strictement aucune coordonnée inventée)
    if (locationStatus === 'AVAILABLE' && coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number' && !isNaN(coords.latitude) && !isNaN(coords.longitude)) {
      const uLat = coords.latitude;
      const uLng = coords.longitude;

      L.circle([uLat, uLng], {
        radius: 25,
        color: '#2563EB',
        fillColor: '#2563EB',
        fillOpacity: 0.15,
        weight: 1.5,
        interactive: false
      }).addTo(group);

      const userDotHtml = `
        <div style="
          position: relative;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #2563EB;
          border: 3px solid #FFFFFF;
          box-shadow: 0 0 12px rgba(37,99,235,0.9);
        "></div>
      `;

      const userDotIcon = L.divIcon({
        html: userDotHtml,
        className: 'custom-user-gps-dot',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      L.marker([uLat, uLng], { icon: userDotIcon, zIndexOffset: 1000 }).addTo(group);
    }

    // 8. CALQUE DES TERRITOIRES SOUVERAINS (LOCKED UNIQUEMENT SUR LA CARTE)
    // RÈGLES STRICTES :
    // - Un territoire LOCKED affiche un périmètre rouge visible + indication/cadenas rouge 🔒 + X rouge
    // - Un territoire OPEN n'affiche AUCUN cercle de verrouillage, AUCUN cadenas ouvert, AUCUN X, AUCUN élément rouge
    // - Le rendu du verrouillage est strictement IDENTIQUE pour Founder et pour Citoyens
    territoryNodesWithCoords.forEach((tNode) => {
      if (typeof tNode.lat !== 'number' || typeof tNode.lng !== 'number') return;
      const isOpen = TerritoryRegistryRepository.isTerritoryOpen(tNode.id);

      // Si le territoire est OPEN : aucun cercle de verrouillage, aucun cadenas ouvert, aucun X, aucun élément rouge
      // Le territoire apparaît simplement normalement sur la carte (sans surcharge visuelle)
      if (isOpen) {
        return;
      }

      // TERRITOIRE VERROUILLÉ (LOCKED) : visible immédiatement pour tous (Founder & Citoyens)
      // 1. Périmètre rouge visible
      const circle = L.circle([tNode.lat, tNode.lng], {
        radius: tNode.type === 'VILLE' ? 3500 : 1800,
        color: '#9CA3AF',
        fillColor: '#9CA3AF',
        fillOpacity: 0.10,
        weight: 1.5,
        dashArray: '4, 6'
      }).addTo(group);

      // 2. Indication / cadenas rouge + X rouge
      const tHtml = `
        <div style="
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 9999px;
          background: rgba(55, 58, 64, 0.88);
          border: 1px solid #9CA3AF;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
          opacity: 0.9;
          cursor: pointer;
          font-family: monospace;
          font-weight: 800;
          font-size: 10.5px;
          color: #FFFFFF;
          white-space: nowrap;
          pointer-events: auto;
        ">
          <span style="font-size: 11px; color: #D1D5DB;">🔒</span>
          <span style="max-width: 90px; overflow: hidden; text-overflow: ellipsis; color: #E5E7EB;">${escapeHtml(tNode.displayName)}</span>
          <span style="
            font-size: 8px;
            padding: 1px 4px;
            border-radius: 4px;
            font-weight: 900;
            background: rgba(156, 163, 175, 0.25);
            color: #D1D5DB;
            border: 0.5px solid rgba(156, 163, 175, 0.4);
          ">BIENTÔT</span>
        </div>
      `;

      const tIcon = L.divIcon({
        html: tHtml,
        className: 'custom-territory-marker custom-territory-locked',
        iconSize: [undefined, 26],
        iconAnchor: [45, 13]
      });

      const tMarker = L.marker([tNode.lat, tNode.lng], {
        icon: tIcon,
        zIndexOffset: 300
      }).addTo(group);

      const handleTerritoryClick = () => {
        setSelectedTerritoryNode(tNode);
        setSelectedIncident(null);
        setSelectedAlert(null);
        setSelectedSOS(null);
        setSelectedPublication(null);
        if (mapInstanceRef.current && tNode.lat && tNode.lng) {
          mapInstanceRef.current.panTo([tNode.lat, tNode.lng]);
        }
      };

      tMarker.on('click', handleTerritoryClick);
      circle.on('click', handleTerritoryClick);
    });

  }, [isActive, cityIncidents, situations, publications, activeFilter, viewMode, displayMode, locationStatus, coords, showTerritoryLayer, effectiveMode, territoryRevision, moduleRegistryContext?.modules, territoryNodesWithCoords, closedLocalIds, sosRefreshTick, activeTrip, dutyPharmacies, allPharmaciesVisible, pharmacyRadiusKm, pharmacyLockOk]);

  // Fondateur : clôturer directement depuis la carte (SOS, publication, incident), sans passer par le tableau Fondateur
  const handleFounderClose = async (kind: 'sos' | 'publication' | 'incident', id: string) => {
    if (!isFounderAuthorized || !id) return;
    setGpsNotification('⏳ Clôture en cours…');
    let res: { ok: boolean; error?: string };
    if (kind === 'sos') {
      res = await SOSRepository.resolveSOSAsAdmin(id, 'Clôturé depuis la carte par le Fondateur', 'Fondateur (carte)');
    } else {
      res = await closeOnMap(kind, id);
    }
    if (!res.ok) {
      setGpsNotification(`❌ ${res.error || 'Clôture impossible.'}`);
      setTimeout(() => setGpsNotification(null), 5000);
      return;
    }
    setClosedLocalIds(prev => { const n = new Set(prev); n.add(id); return n; });
    if (kind === 'sos') { setSelectedSOS(null); setSosRefreshTick(t => t + 1); }
    if (kind === 'publication') setSelectedPublication(null);
    if (kind === 'incident') setSelectedIncident(null);
    setGpsNotification('✅ Clôturé : retiré de la carte (réactivable dans Centre d\'urgence → Clôturés)');
    setTimeout(() => setGpsNotification(null), 4000);
  };

  // Recentrage GPS réel via LocationService (Aucun fallback vers Abidjan ni coordonnées inventées)
  const handleRecenter = async () => {
    setGpsNotification("📡 Recherche du signal GPS en cours…");

    const pos = await LocationService.getCurrentPosition();

    if (pos.locationAvailable && typeof pos.lat === 'number' && typeof pos.lng === 'number' && !isNaN(pos.lat) && !isNaN(pos.lng)) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.flyTo([pos.lat, pos.lng], 16, { duration: 1.2 });
      }
      setGpsNotification(`📍 Position GPS synchronisée (±${Math.round(pos.accuracy || 15)}m)`);
      setTimeout(() => setGpsNotification(null), 3000);
    } else {
      let msg = "❌ Position GPS indisponible.";
      if (pos.status === 'DENIED') {
        msg = "❌ Accès GPS refusé par l'utilisateur ou le système.";
      } else if (pos.status === 'UNAVAILABLE') {
        msg = "❌ Signal GPS indisponible sur cet appareil.";
      } else if (pos.status === 'TIMEOUT') {
        msg = "❌ Délai d'attente GPS dépassé.";
      }
      setGpsNotification(msg);
      setTimeout(() => setGpsNotification(null), 4000);
    }
  };

  const filteredIncidentsForList = cityIncidents.filter(
    (inc) => activeFilter === 'all' || inc.type === activeFilter
  );

  const hasSelectedItem = Boolean(selectedIncident || selectedAlert || selectedSOS || selectedPublication);

  return (
    <div data-testid="map-root" className="relative isolate w-full h-full max-h-full min-h-[220px] flex-1 rounded-3xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black light:bg-[#F3EFE6] shadow-2xl flex flex-col">
      


      {/* BARRE SUPÉRIEURE : COMPACTE & FLUIDE (Masquée si le formulaire de signalement est ouvert) */}
      {!isFormActive && headerCollapsed && (
        <button
          type="button"
          data-testid="map-header-expand"
          onClick={() => setHeaderCollapsed(false)}
          className="absolute top-1.5 left-3 z-[420] min-h-[44px] min-w-[44px] px-2 rounded-2xl bg-[#0A0A0A]/90 light:bg-[#FAF8F5]/95 border border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center cursor-pointer shadow-xl backdrop-blur-md"
          title="Déplier la barre"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      )}
      {!isFormActive && !headerCollapsed && (
        <div data-testid="map-header-bar" className="absolute top-3 left-3 right-3 z-[400] flex items-center justify-between gap-1.5 p-1.5 rounded-2xl bg-[#0A0A0A]/90 light:bg-[#FAF8F5]/95 backdrop-blur-lg border border-gray-800 light:border-[#E5E0D5] shadow-lg">
          {/* Bouton retour si fourni */}
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl bg-gray-800/80 light:bg-[#EAE6DD] text-[#D4AF37] hover:text-white transition-colors cursor-pointer shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Retour au Registre des Territoires"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          {/* Indication de Zone / Ville */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gray-800/80 light:bg-[#EAE6DD] text-[#171513] dark:text-white text-xs font-bold min-h-[40px] truncate max-w-[130px] xs:max-w-[170px]">
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
            <span className="truncate">{selectedCity.name}</span>
          </div>

          {/* Badge Souverain Fondateur */}
          {effectiveMode === 'FOUNDER' && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] text-[10.5px] font-mono font-black shrink-0 shadow-sm min-h-[40px]">
              <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">MODE FOUNDER 💎</span>
              <span className="sm:hidden">FOUNDER</span>
            </div>
          )}

          {/* Bouton de Sélection du Filtre Catégorie */}
          {isModuleCitizenVisible('map_traffic_filter') && (
            <button
              onClick={() => {
                const access = canAccessModule('map_traffic_filter');
                if (!access.allowed) {
                  setGpsNotification(access.reason || "Filtres trafic indisponibles");
                  setTimeout(() => setGpsNotification(null), 4000);
                  return;
                }
                setShowFilterMenu(!showFilterMenu);
                setShowLayersMenu(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold min-h-[40px] transition-all cursor-pointer ${
                activeFilter !== 'all'
                  ? 'bg-[#D4AF37] text-black shadow-md'
                  : 'bg-gray-800/80 light:bg-[#EAE6DD] text-gray-200 light:text-[#2A2723] hover:bg-gray-700 light:hover:bg-[#DDD8CE]'
              }`}
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[85px] xs:max-w-[110px]">
                {CATEGORY_FILTERS.find(f => f.id === activeFilter)?.label || 'Filtres'}
              </span>
            </button>
          )}

          {/* Recherche d'un lieu (départ / arrivée du trajet) */}
          <button
            type="button"
            data-testid="map-place-search-toggle"
            onClick={() => { setShowPlaceSearch(v => !v); setShowFilterMenu(false); setShowLayersMenu(false); }}
            className={`shrink-0 min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center cursor-pointer ${showPlaceSearch ? 'bg-[#D4AF37] text-black' : 'bg-gray-800/80 light:bg-[#EAE6DD] text-[#D4AF37]'}`}
            title="Rechercher un lieu"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Commutateur Mode Carte / Liste */}
          <div className="flex items-center gap-1 bg-black/40 light:bg-[#EAE6DD] p-1 rounded-xl shrink-0">
            <button
              onClick={() => setDisplayMode('map')}
              className={`p-2 rounded-lg text-xs font-bold min-h-[36px] min-w-[36px] flex items-center justify-center transition-all cursor-pointer ${
                displayMode === 'map' ? 'bg-[#D4AF37] text-black font-black shadow-xs' : 'text-gray-400 light:text-[#57524D]'
              }`}
              title="Vue Carte"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDisplayMode('list')}
              className={`p-2 rounded-lg text-xs font-bold min-h-[36px] min-w-[36px] flex items-center justify-center transition-all cursor-pointer ${
                displayMode === 'list' ? 'bg-[#D4AF37] text-black font-black shadow-xs' : 'text-gray-400 light:text-[#57524D]'
              }`}
              title="Vue Liste Proximité"
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            data-testid="map-header-collapse"
            onClick={() => { setHeaderCollapsed(true); setShowFilterMenu(false); setShowPlaceSearch(false); }}
            className="shrink-0 min-h-[40px] min-w-[36px] rounded-xl bg-gray-800/80 light:bg-[#EAE6DD] text-[#D4AF37] flex items-center justify-center cursor-pointer"
            title="Plier la barre vers le haut"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* RECHERCHE DE LIEUX */}
      {showPlaceSearch && !headerCollapsed && !isFormActive && (
        <div data-testid="map-place-search-panel" className="absolute top-3 left-3 right-3 z-[460] p-1.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FAF8F5] border border-[#D4AF37]/50 text-[#171513] dark:text-white shadow-2xl space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Search className="w-4 h-4 shrink-0 ml-1.5 text-[#D4AF37]" />
            <input
              type="text"
              autoFocus
              value={placeQuery}
              onChange={(e) => { setPlaceQuery(e.target.value); setPickedPlace(null); pickedFromPharmacyRef.current = false; }}
              placeholder="Lieu, quartier ou pharmacie…"
              className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl bg-black/40 light:bg-white border border-gray-700 light:border-[#E5E0D5] text-[14px]"
            />
            <button type="button" onClick={() => setShowPlaceSearch(false)} className="shrink-0 min-h-[40px] min-w-[40px] rounded-xl text-gray-400 flex items-center justify-center cursor-pointer" title="Fermer la recherche">
              <X className="w-4 h-4" />
            </button>
          </div>
          {!pickedPlace && pharmacyHits.length > 0 && (
            <div data-testid="map-pharmacy-hits" className="max-h-44 overflow-y-auto overscroll-contain rounded-xl border border-gray-800 light:border-[#E5E0D5]">
              {pharmacyHits.map((ph) => (
                <button key={ph.id} type="button" onClick={() => pickPharmacy(ph)} className="w-full min-h-[40px] px-3 py-1.5 text-left text-[13px] border-b last:border-b-0 border-gray-800/60 light:border-[#E5E0D5] cursor-pointer">
                  <span className="font-bold block truncate">💊 {ph.name}</span>
                  {ph.address && <span className="text-[12px] text-gray-400 light:text-[#57524D] block truncate">{ph.address}</span>}
                </button>
              ))}
            </div>
          )}
          {!pickedPlace && placeResults.length > 0 && (
            <div className="max-h-52 overflow-y-auto overscroll-contain rounded-xl border border-gray-800 light:border-[#E5E0D5]">
              {placeResults.map((pt, i) => (
                <button key={`${pt.name}-${pt.lat}-${pt.lng}-${i}`} type="button" onClick={() => pickPlace(pt)} className="w-full min-h-[40px] px-3 py-1.5 text-left text-[13px] border-b last:border-b-0 border-gray-800/60 light:border-[#E5E0D5] hover:bg-[#D4AF37]/15 cursor-pointer">
                  <span className="font-bold block truncate">{pt.name}</span>
                  {pt.district && <span className="text-[12px] text-gray-400 light:text-[#57524D] block truncate">{pt.district}, {pt.city}</span>}
                </button>
              ))}
            </div>
          )}
          {!pickedPlace && placeQuery.trim().length >= 2 && placeResults.length === 0 && pharmacyHits.length === 0 && (
            <p className="text-[12px] text-gray-400 light:text-[#57524D]">Aucun lieu trouvé. Essaie un autre nom.</p>
          )}
          {pickedPlace && (
            <div className="space-y-1.5">
              <p className="text-[12px] text-[#D4AF37] light:text-[#8A6A12] font-bold truncate">📍 {pickedPlace.name}</p>
              {onOpenMyTrip && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" data-testid="map-place-go" onClick={() => openTripFromPlace('dest')} className="min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-[13px] font-black cursor-pointer">Y aller</button>
                  <button type="button" data-testid="map-place-from" onClick={() => openTripFromPlace('origin')} className="min-h-[44px] rounded-xl border border-[#D4AF37]/60 text-[#D4AF37] light:text-[#8A6A12] text-[13px] font-bold cursor-pointer">Partir d'ici</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* PANNEAU DE FILTRES EN POPOVER COMPACT */}
      {showFilterMenu && (
        <div className={`absolute ${T16} left-3 right-3 z-[450] p-2 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border border-[#D4AF37]/50 light:border-[#E5E0D5] text-[#171513] dark:text-white shadow-2xl backdrop-blur-lg animate-in fade-in space-y-1`}>
          <div className="flex items-center justify-between pb-1 border-b border-gray-800 light:border-[#E5E0D5]">
            <span className="text-[11px] font-extrabold uppercase text-[#D4AF37] light:text-[#A98720] tracking-wider font-mono">
              ⚡ Filtrer par catégorie
            </span>
            <button
              onClick={() => setShowFilterMenu(false)}
              className="p-1 rounded-full hover:bg-white/10 text-gray-400 light:text-[#7A746E] min-h-[28px] min-w-[28px] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 xs:grid-cols-3 gap-1 max-h-48 overflow-y-auto overscroll-contain pr-1">
            {CATEGORY_FILTERS.filter((f) => pharmaciesOn || !f.id.startsWith('pharmacie_')).map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setActiveFilter(f.id);
                  setShowFilterMenu(false);
                }}
                className={`flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-xl text-[13px] font-bold text-left transition-all cursor-pointer ${
                  activeFilter === f.id
                    ? 'bg-[#D4AF37] text-black font-black shadow-sm'
                    : 'bg-gray-800/60 light:bg-[#EAE6DD] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#DDD8CE]'
                }`}
              >
                <span className="text-xs">{f.icon}</span>
                <span className="truncate">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BAROMÈTRE COMMUNAUTAIRE HYPERLOCAL ("Vibe du quartier") */}
      <div className={`absolute ${T16} ${headerCollapsed ? 'left-16 h-[44px] flex items-center max-w-[calc(100%-172px)]' : 'left-3'} z-[420] ${isCopilotOpen ? 'invisible pointer-events-none' : ''}`}>
        <NeighborhoodVibeWidget
          incidents={cityIncidents}
          userPosition={locationStatus === 'AVAILABLE' && coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number' ? { lat: coords.latitude, lng: coords.longitude } : null}
          radiusKm={5}
          cityName={selectedCity.name}
          onSelectIncidentFilter={(cat) => {
            setActiveFilter(cat as any);
          }}
        />
      </div>

      {/* Message au milieu de l'écran, quelques secondes puis disparaît */}
      {centerNotice && (
        <div data-testid="map-center-notice" role="status" className="absolute inset-0 z-[1200] flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-[85%] px-5 py-4 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FFFFFF] border-2 border-[#D4AF37] shadow-2xl text-center text-[15px] font-bold text-white light:text-[#171513] animate-in fade-in zoom-in-95 duration-200">
            {centerNotice}
          </div>
        </div>
      )}

      {/* ZONE COMMUNE DE NOTIFICATIONS SANS CHEVAUCHEMENT */}
      <div className={`absolute ${headerCollapsed ? 'top-14' : T16} left-3 right-3 z-[410] pointer-events-none flex flex-col items-center gap-1.5`}>
        {gpsNotification && (
          <div className="pointer-events-auto px-3.5 py-2 rounded-xl bg-[#0A0A0A]/95 light:bg-[#FFFFFF]/95 border border-[#D4AF37]/50 light:border-[#D4AF37]/60 shadow-xl text-[11px] font-mono font-bold text-[#171513] dark:text-white flex items-center gap-2 backdrop-blur-lg animate-in fade-in max-w-full">
            <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping shrink-0" />
            <span className="truncate">{gpsNotification}</span>
          </div>
        )}

        {isOffline && !gpsNotification && (
          <div className="pointer-events-auto w-full px-3 py-1.5 rounded-xl bg-amber-500/20 light:bg-amber-100/95 border border-amber-500/40 light:border-amber-300 text-amber-300 light:text-amber-900 text-[10.5px] font-mono flex items-center justify-between backdrop-blur-lg shadow-md">
            <span className="flex items-center gap-1.5 font-bold truncate">
              <WifiOff className="w-3.5 h-3.5 shrink-0" /> Mode Hors Ligne ({selectedCity.name})
            </span>
            <span className="font-bold text-[9px] shrink-0 ml-1">EN CACHE</span>
          </div>
        )}
      </div>

      {/* VIEW MODE: MAP */}
      {displayMode === 'map' ? (
        <>
          {/* CONTRÔLES FLOTTANTS CONCENTRÉS (A droite) */}
          <div className={`absolute ${T16} right-3 z-[410] flex flex-col gap-2 items-end ${isCopilotOpen ? 'invisible pointer-events-none' : ''}`}>
            {!isMapControlsExpanded ? (
              <button
                onClick={() => setIsMapControlsExpanded(true)}
                className="min-h-[44px] min-w-[44px] px-2.5 py-2 flex items-center gap-1.5 rounded-2xl bg-[#0A0A0A]/90 light:bg-[#FFFFFF]/95 text-[#D4AF37] border border-gray-800 light:border-[#E5E0D5] shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                title="Boîte à outils de la carte"
                data-testid="map-toolbox-open"
              >
                <Layers className="w-4 h-4" />
                <span className="text-[12px] font-bold">Outils</span>
              </button>
            ) : (
              <div className="flex flex-col gap-1.5 bg-[#0A0A0A]/95 light:bg-[#FFFFFF]/98 p-1.5 rounded-2xl border border-gray-800 light:border-[#E5E0D5] shadow-2xl backdrop-blur-lg animate-in fade-in">
                <div className="flex items-center justify-between px-1 pb-1 border-b border-gray-800 light:border-[#E5E0D5]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">Boîte à outils</span>
                  <button
                    onClick={() => setIsMapControlsExpanded(false)}
                    className="p-1 rounded-lg hover:bg-white/10 text-gray-400 cursor-pointer"
                    title="Replier"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Boutons de Zoom minuscules */}
                <div className="flex items-center gap-1 bg-black/40 light:bg-gray-100 p-1 rounded-xl">
                  <button
                    onClick={() => mapInstanceRef.current?.zoomIn()}
                    className="p-1 rounded-lg text-[#D4AF37] hover:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
                    title="Zoomer (+)"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-[1px] h-3.5 bg-gray-700 light:bg-gray-300" />
                  <button
                    onClick={() => mapInstanceRef.current?.zoomOut()}
                    className="p-1 rounded-lg text-[#D4AF37] hover:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
                    title="Dézoomer (-)"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Recentrage GPS miniature */}
                {isModuleCitizenVisible('map_location_picker') && (
                  <button
                    onClick={() => {
                      const access = canAccessModule('map_location_picker');
                      if (!access.allowed) {
                        setGpsNotification(access.reason || "Géolocalisation indisponible");
                        setTimeout(() => setGpsNotification(null), 4000);
                        return;
                      }
                      handleRecenter();
                    }}
                    className="p-1.5 rounded-xl bg-black/40 light:bg-gray-100 text-[#171513] dark:text-white hover:text-[#D4AF37] transition-all flex items-center justify-center cursor-pointer gap-1 text-[11px] font-bold px-2"
                    title="Ma position (Recentrer GPS)"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>GPS</span>
                  </button>
                )}

                {/* Menu Calques & Légende miniature */}
                <button
                  onClick={() => {
                    setShowLayersMenu(!showLayersMenu);
                    setShowFilterMenu(false);
                  }}
                  className={`p-1.5 rounded-xl border transition-all flex items-center justify-center cursor-pointer gap-1 text-[11px] font-bold px-2 ${
                    showLayersMenu
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-black/40 light:bg-gray-100 text-[#171513] dark:text-white border-gray-700 hover:text-[#D4AF37]'
                  }`}
                  title="Calques & Légende"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Calques</span>
                </button>

                {/* Trajet : rangé dans la boîte à outils (retour à Mon trajet, annuler, où vas-tu ?) */}
                {onOpenMyTrip && (
                  <button
                    type="button"
                    data-testid="map-toolbox-trip"
                    onClick={() => { setTripShortcutOpen(true); setIsMapControlsExpanded(false); setShowLayersMenu(false); }}
                    className="p-1.5 rounded-xl border bg-black/40 light:bg-gray-100 text-[#171513] dark:text-white border-gray-700 hover:text-[#D4AF37] transition-all flex items-center justify-center cursor-pointer gap-1 text-[11px] font-bold px-2 min-h-[36px]"
                    title="Trajet"
                  >
                    <Route className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Trajet</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* TIROIR REGROUPÉ : CALQUES & LÉGENDE */}
          {showLayersMenu && (
            <div className={`absolute ${T16} right-3 z-[450] w-56 max-h-[75vh] overflow-y-auto overscroll-contain p-2 rounded-3xl bg-[#0A0A0A]/98 light:bg-[#FAF8F5]/98 border border-[#D4AF37]/50 light:border-[#E5E0D5] text-[#171513] dark:text-white text-xs shadow-2xl backdrop-blur-lg animate-in fade-in space-y-1.5`}>
              <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-1">
                <span className="font-extrabold uppercase text-[#D4AF37] light:text-[#A98720] font-mono text-[11px] flex items-center gap-1">
                  <Layers className="w-3 h-3" /> Calques & Légende
                </span>
                <button 
                  onClick={() => setShowLayersMenu(false)}
                  className="p-1 rounded-full hover:bg-white/10 text-gray-400 light:text-[#7A746E] min-h-[28px] min-w-[28px] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              {/* Modes d'affichage des Calques avec compatibilité ModuleRegistry */}
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-gray-400 light:text-[#7A746E] font-mono font-bold block">
                  Mode d'affichage
                </span>
                <div className="grid grid-cols-1 gap-0.5">
                  {[
                    { id: 'map_incidents', mode: 'incidents', label: '🚨 Incidents Bruts' },
                    { id: 'map_situations_ai', mode: 'situations', label: '🧠 Clusters Intelligence' },
                    { id: 'map_alerts_official', mode: 'alerts', label: '📣 Alertes Officielles' },
                    { id: 'map_publications', mode: 'publications', label: '💬 Publications Citoyennes' },
                  ].map((item) => {
                    if (!isModuleCitizenVisible(item.id)) return null;
                    const access = canAccessModule(item.id);
                    const isSelected = viewMode === item.mode;
                    const isAllowed = access.allowed;

                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (!isAllowed) {
                            setGpsNotification(access.reason || `Le calque ${item.label} n'est pas accessible.`);
                            setTimeout(() => setGpsNotification(null), 4000);
                            return;
                          }
                          setViewMode(item.mode as any);
                          setShowLayersMenu(false);
                        }}
                        className={`flex items-center justify-between px-2 py-1.5 min-h-[34px] rounded-xl text-[13px] font-mono font-bold border transition-all cursor-pointer ${
                          !isAllowed
                            ? 'opacity-60 bg-gray-900/40 border-gray-800 text-gray-400'
                            : isSelected
                            ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black'
                            : 'bg-gray-800/50 light:bg-[#EAE6DD] text-gray-300 light:text-[#171513] border-gray-700 light:border-[#D5CEBF]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {isSelected && isAllowed && <span className="text-[10px]">✓</span>}
                        {!isAllowed && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-sans font-normal shrink-0">
                            {access.status === 'MAINTENANCE' ? '🔧 Maint.' :
                             access.status === 'COMING_SOON' ? '⏳ Bientôt' :
                             access.status === 'ERROR' ? '⚠️ Erreur' : '⚪ Off'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Calque des Territoires & Verrouillage (OPEN / LOCKED) */}
              <div className="pt-1 border-t border-gray-800 light:border-[#E5E0D5] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] uppercase tracking-wider text-gray-400 light:text-[#7A746E] font-mono font-bold block">
                    Territoires (O/L)
                  </span>
                  <button
                    onClick={() => setShowTerritoryLayer(!showTerritoryLayer)}
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold transition-all cursor-pointer ${
                      showTerritoryLayer
                        ? 'bg-[#10B981] text-black font-black'
                        : 'bg-gray-800 text-gray-400'
                    }`}
                  >
                    {showTerritoryLayer ? 'ACTIF' : 'MASQUÉ'}
                  </button>
                </div>

                <div className="p-1 rounded-xl bg-black/40 light:bg-[#EAE6DD] border border-gray-800 light:border-[#D5CEBF] flex items-center justify-between text-[10px] font-mono">
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <span>🔓</span> {territoryStats.openCount} OPEN
                  </span>
                  <span className="text-red-400 font-bold flex items-center gap-1">
                    <span>🔒</span> {territoryStats.lockedCount} LOCKED
                  </span>
                </div>

                {/* Sélecteur rapide de commune pour le Fondateur */}
                {effectiveMode === 'FOUNDER' && (
                  <div className="space-y-0.5">
                    <label className="text-[9px] uppercase font-mono text-[#D4AF37] block font-bold">
                      Gestion rapide commune
                    </label>
                    <select
                      onChange={(e) => {
                        const t = territoryNodesWithCoords.find(n => n.id === e.target.value);
                        if (t) {
                          setSelectedTerritoryNode(t);
                          setSelectedIncident(null);
                          setSelectedAlert(null);
                          setSelectedSOS(null);
                          setSelectedPublication(null);
                          if (mapInstanceRef.current && t.lat && t.lng) {
                            mapInstanceRef.current.panTo([t.lat, t.lng]);
                          }
                          setShowLayersMenu(false);
                        }
                      }}
                      value={selectedTerritoryNode?.id || ''}
                      className="w-full px-2 py-1.5 rounded-xl bg-gray-900 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-white light:text-gray-900 text-xs font-mono focus:outline-none focus:border-[#D4AF37]"
                    >
                      <option value="">Sélectionner une commune...</option>
                      {territoryNodesWithCoords.map((n) => {
                        const isOpen = TerritoryRegistryRepository.isTerritoryOpen(n.id);
                        return (
                          <option key={n.id} value={n.id}>
                            {isOpen ? '🔓' : '🔒'} {n.displayName} [{isOpen ? 'OPEN' : 'LOCKED'}]
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              {/* Légende des risques intégrée */}
              <div className="pt-1.5 border-t border-gray-800 light:border-[#E5E0D5] space-y-1">
                <span className="text-[9.5px] uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] font-mono font-bold block">
                  Risques
                </span>
                <div className="space-y-1 text-[10px] font-mono">
                  <div className="flex items-center gap-1.5 p-1 rounded-lg bg-black/30 light:bg-white/60">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span>🟢 Normal</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-1 rounded-lg bg-black/30 light:bg-white/60">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                    <span>🟡 Modéré</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-1 rounded-lg bg-black/30 light:bg-white/60">
                    <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                    <span>🟠 Élevé</span>
                  </div>
                  {isModuleActive('map_sos_radar') && (
                    <div className="flex items-center gap-1.5 p-1 rounded-lg bg-black/30 light:bg-white/60">
                      <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                      <span>🔴 Critique</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* HUD TERRITORIAL COMPACT (Masqué quand une fiche ou le formulaire est ouvert) */}
          {!hasSelectedItem && !isFormActive && (
            <>
              {/* Bande de territoire compacte et stagnante en bas à gauche */}
              <div
                data-testid="map-territory-compact-band"
                className={`absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 z-[460] max-w-[180px] sm:max-w-[220px] ${isCopilotOpen ? 'invisible pointer-events-none' : ''}`}
              >
                <button
                  type="button"
                  data-testid="map-territory-details-toggle"
                  onClick={() => setShowTerritoryDetails(!showTerritoryDetails)}
                  className="flex items-center gap-1 px-2.5 py-1 h-8 max-w-full overflow-hidden whitespace-nowrap rounded-xl bg-[#0A0A0A]/92 light:bg-[#FAF8F5]/98 border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white text-[10px] font-mono font-bold shadow-lg backdrop-blur-lg hover:border-[#D4AF37]/50 transition-colors select-none cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                  <span className="min-w-0 truncate">{compactTerritoryLabel}</span>
                  <span className="text-[8.5px] px-1.5 py-0.5 rounded-md bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C6D14] shrink-0 font-bold ml-0.5">
                    Détails
                  </span>
                </button>
              </div>

              {/* BOUTON FLOTTANT DE SIGNALEMENT VOCAL RAPIDE (Micro-interaction citoyenne en marchant) */}
              {isModuleCitizenVisible('map_voice_report') && (
                <div
                  data-testid="map-voice-report-floating-container"
                  className={`absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+76px)] right-3 z-[470] animate-in fade-in ${isCopilotOpen ? 'invisible pointer-events-none' : ''}`}
                >
                  <VoiceReportButton
                    onTranscriptionComplete={(transcription) => {
                      markVoiceReport();
                      onOpenReport(transcription);
                    }}
                  />
                </div>
              )}

              {/* BOUTON FLOTTANT D'ACCÈS RAPIDE À RAPHAËL (En bas à droite, au-dessus de la barre de navigation, sans conflit avec les contrôles ni les fiches) */}
              {isModuleCitizenVisible('copilot') && (
                <div
                  data-testid="map-raphael-floating-container"
                  className={`absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] right-3 z-[400] animate-in fade-in ${isCopilotOpen ? 'invisible pointer-events-none' : ''}`}
                >
                  <button
                    onClick={() => {
                      const access = canAccessModule('copilot');
                      if (!access.allowed) {
                        setCenterNotice(access.reason || "Assistant Raphaël temporairement indisponible");
                        setTimeout(() => setCenterNotice(null), 1800);
                        return;
                      }
                      setIsCopilotOpen(true);
                    }}
                    className="w-12 h-12 rounded-full bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border-2 border-[#D4AF37] text-[#D4AF37] shadow-[0_4px_25px_rgba(0,0,0,0.5)] light:shadow-[0_4px_20px_rgba(212,175,55,0.25)] hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer group"
                    title="Ouvrir Raphaël (Copilot IA)"
                    aria-label="Assistant Raphaël"
                  >
                    <Bot className="w-6 h-6 text-[#D4AF37] group-hover:scale-110 transition-transform" />
                  </button>
                </div>
              )}

              {/* Panneau d'informations territoriales complètes & métriques de zone (Affiché au clic sur "Détails") */}
              {showTerritoryDetails && (
                <div
                  data-testid="map-territory-details-panel"
                  className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+54px)] left-3 z-[520] w-[min(290px,calc(100%-24px))] max-w-[290px] sm:max-w-xs p-3.5 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border border-[#D4AF37]/60 light:border-[#E5E0D5] text-[#171513] dark:text-white text-[11px] shadow-2xl backdrop-blur-lg space-y-2.5 animate-in fade-in"
                >
                  <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-2 font-bold text-[11px] text-[#D4AF37] light:text-[#A98720] font-mono">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                      <span className="truncate">📍 Détails &amp; Métriques Territoriales</span>
                    </div>
                    <button
                      onClick={() => setShowTerritoryDetails(false)}
                      className="p-1 rounded-full hover:bg-white/10 text-gray-400 light:text-[#7A746E] min-h-[32px] min-w-[32px] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Section Métriques de Zone en direct */}
                  <div className="p-2 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] space-y-2 font-mono text-[10px]">
                    <div className="flex items-center justify-between font-bold text-[#D4AF37] light:text-[#8C7322] border-b border-white/10 light:border-[#E5E0D5] pb-1">
                      <span>MÉTRIQUES DE ZONE EN DIRECT</span>
                      <span className="flex items-center gap-1 text-[9px] text-emerald-400 light:text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        DIRECT
                      </span>
                    </div>

                    {/* Localisation réelle */}
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] shrink-0">Localisation :</span>
                      <span className="font-bold text-[#171513] dark:text-white truncate" title={locationText}>
                        {locationText}
                      </span>
                    </div>

                    {/* Météo & Température */}
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] flex items-center gap-1 shrink-0">
                        <CloudSun className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>Météo :</span>
                      </span>
                      <span className="font-bold text-[#171513] dark:text-white truncate">
                        {weatherData ? `${weatherData.icon} ${weatherData.temp}°C · ${weatherData.label}` : (weatherStatus === 'LOADING' ? '🌤️ Chargement…' : '🌤️ --°C')}
                      </span>
                    </div>

                    {/* Heure locale */}
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>Heure locale :</span>
                      </span>
                      <span className="font-bold text-amber-400 light:text-[#A98720] truncate">
                        {localTimeStr || '--:--'}
                      </span>
                    </div>

                    {/* Statut Vigilance */}
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] flex items-center gap-1 shrink-0">
                        <Activity className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>Niveau Vigilance :</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0 font-bold">
                        <span className={`w-2 h-2 rounded-full ${
                          criticalAlertsCount > 0 ? 'bg-red-500 animate-ping' :
                          activeAlertsCount > 0 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                        }`} />
                        <span className="text-[#171513] dark:text-white">
                          {criticalAlertsCount > 0 ? `${criticalAlertsCount} crit.` : (activeAlertsCount > 0 ? `${activeAlertsCount} al.` : 'Normale')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section Hiérarchie Administrative */}
                  <div className="space-y-1 font-mono text-[10px] text-gray-300 light:text-[#57524D]">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] shrink-0">Signal GPS :</span>
                      <span className={`font-bold truncate ${
                        locationStatus === 'AVAILABLE' ? 'text-emerald-400 light:text-emerald-700' :
                        locationStatus === 'DENIED' ? 'text-red-400 light:text-red-700' :
                        locationStatus === 'TIMEOUT' ? 'text-amber-400 light:text-amber-700' :
                        locationStatus === 'LOCATING' ? 'text-yellow-400 light:text-yellow-700 animate-pulse' :
                        'text-gray-400 light:text-gray-600'
                      }`}>
                        {locationStatus === 'AVAILABLE' ? '🟢 Actif (Certifié)' :
                         locationStatus === 'DENIED' ? '🔴 Accès refusé' :
                         locationStatus === 'UNAVAILABLE' ? '⚪ Indisponible' :
                         locationStatus === 'TIMEOUT' ? '⏱️ Délai dépassé' :
                         '🟡 En recherche…'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] shrink-0">Commune :</span>
                      <span className="font-bold text-[#171513] dark:text-white truncate">{displayedCommune}</span>
                    </div>

                    {displayedMetro && (
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-gray-400 light:text-[#7A746E] shrink-0">Métropole :</span>
                        <span className="font-bold text-[#171513] dark:text-white truncate">{displayedMetro}</span>
                      </div>
                    )}

                    {displayedDept && (
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-gray-400 light:text-[#7A746E] shrink-0">Département :</span>
                        <span className="font-bold text-amber-300 light:text-amber-800 truncate">{displayedDept}</span>
                      </div>
                    )}

                    {displayedRegion && (
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-gray-400 light:text-[#7A746E] shrink-0">Région :</span>
                        <span className="font-bold text-emerald-300 light:text-emerald-800 truncate">{displayedRegion}</span>
                      </div>
                    )}

                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-400 light:text-[#7A746E] shrink-0">Pays :</span>
                      <span className="font-bold text-[#171513] dark:text-white truncate">République de Côte d'Ivoire 🇨🇮</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Leaflet Map Canvas : Surface maximisée avec gestes tactiles (swipe vertical pour basculer Plan / Satellite) */}
          <div
            ref={mapContainerRef}
            onTouchStart={handleMapTouchStart}
            onTouchEnd={handleMapTouchEnd}
            className="w-full h-full bg-[#000000] light:bg-[#F3EFE6] z-0"
          />

          {/* Fiche d'une pharmacie touchée sur la carte (comme pour les publications) */}
          {selectedPharmacy && (
            <div data-testid="map-pharmacy-card" className="absolute left-3 right-3 bottom-24 z-[480] rounded-2xl bg-white text-[#171513] border border-[#D4AF37] shadow-[0_8px_28px_rgba(0,0,0,0.4)] p-3.5">
              {(() => {
                const urls: string[] = [
                  ...(selectedPharmacy.photoV ? [`/api/directory/photo/${selectedPharmacy.id}?v=${encodeURIComponent(selectedPharmacy.photoV)}`] : []),
                  ...((selectedPharmacy.gallery || []).map((g) => `/api/directory/gallery/${encodeURIComponent(g)}`)),
                ];
                if (!urls.length) return null;
                return (
                  <div data-testid="pharmacy-photos" className="flex gap-2 overflow-x-auto mb-2.5" style={{ scrollSnapType: 'x mandatory' }}>
                    {urls.map((u) => (
                      <img key={u} src={u} alt={`Photo : ${selectedPharmacy.name}`} loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                        className="h-32 rounded-xl object-cover shrink-0" style={{ width: urls.length === 1 ? '100%' : '78%', scrollSnapAlign: 'start' }} />
                    ))}
                  </div>
                );
              })()}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#8A6A12]">💊 {selectedPharmacy.onDuty ? 'Pharmacie de garde' : 'Pharmacie'}{selectedPharmacy.isNearest ? ' · ★ la plus proche' : ''}</p>
                  <p className="text-base font-black leading-tight">{selectedPharmacy.name}</p>
                  {selectedPharmacy.address && <p className="text-xs text-[#57524D] mt-0.5">📍 {selectedPharmacy.address}</p>}
                  {typeof selectedPharmacy.distanceKm === 'number' && <p className="text-xs font-black text-[#8A6A12] mt-0.5">{selectedPharmacy.distanceKm < 1 ? Math.round(selectedPharmacy.distanceKm * 1000) + ' m' : selectedPharmacy.distanceKm.toFixed(1) + ' km'} de toi</p>}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button type="button" data-testid="pharmacy-add-photo" onClick={() => setPhotoModalFor({ id: selectedPharmacy.id, name: selectedPharmacy.name })} aria-label="Ajouter des photos" className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#D4AF37' }}>
                    <Pencil className="w-4 h-4" color="#000000" />
                  </button>
                  <button type="button" onClick={() => setSelectedPharmacy(null)} aria-label="Fermer" className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#171513' }}>
                    <X className="w-4 h-4" color="#FFFFFF" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                {selectedPharmacy.phone && (
                  <CallButton phone={selectedPharmacy.phone} label={selectedPharmacy.name} className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-black font-black text-sm flex items-center justify-center gap-2">
                    <Phone className="w-4 h-4" /><span>Appeler</span>
                  </CallButton>
                )}
                {typeof selectedPharmacy.lat === 'number' && typeof selectedPharmacy.lng === 'number' && (
                  <button type="button" data-testid="pharmacy-route-btn" disabled={pharmacyRouteBusy}
                    onClick={() => (pharmacyRoute && pharmacyRoute.id === selectedPharmacy.id ? setPharmacyRoute(null) : computePharmacyRoute(selectedPharmacy))}
                    className="flex-1 min-h-[46px] rounded-xl border-2 border-[#171513] text-[#171513] font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60">
                    <Navigation className="w-4 h-4" /><span>{pharmacyRouteBusy ? 'Calcul…' : (pharmacyRoute && pharmacyRoute.id === selectedPharmacy.id ? "Masquer l'itinéraire" : 'Itinéraire')}</span>
                  </button>
                )}
              </div>
              {pharmacyRoute && pharmacyRoute.id === selectedPharmacy.id && (
                <p className="mt-2 text-xs font-black text-[#1D4ED8]">
                  🧭 {pharmacyRoute.km} km · environ {pharmacyRoute.minutes} min en voiture{pharmacyRoute.direct ? ' (ligne directe, routes indisponibles)' : ''}
                </p>
              )}
              {pharmacyRouteMsg && <p className="mt-2 text-xs font-bold text-[#B45309]">{pharmacyRouteMsg}</p>}
              {!selectedPharmacy.photoV && !(selectedPharmacy.gallery && selectedPharmacy.gallery.length) && (
                <button type="button" data-testid="pharmacy-no-photo-hint" onClick={() => setPhotoModalFor({ id: selectedPharmacy.id, name: selectedPharmacy.name })} className="mt-2 text-xs font-bold text-[#8A6A12] underline cursor-pointer">
                  📷 Pas encore de photo. Ajoutes-en une
                </button>
              )}
            </div>
          )}

          {/* Invitation à ajouter une photo quand on est tout près d'une pharmacie sans photo */}
          {nearPrompt && !photoModalFor && !selectedPharmacy && (
            <div data-testid="pharmacy-near-prompt" className="absolute left-3 right-3 bottom-24 z-[490] rounded-2xl bg-white text-[#171513] border border-[#D4AF37] shadow-[0_8px_28px_rgba(0,0,0,0.4)] p-3.5">
              <p className="text-sm font-black">📍 Tu es près de {nearPrompt.name}</p>
              <p className="text-xs text-[#57524D] mt-0.5">Cette pharmacie n'a pas de photo. Peux-tu en ajouter une pour aider les autres ?</p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" onClick={() => { setPhotoModalFor(nearPrompt); setNearPrompt(null); }} className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black text-sm cursor-pointer">Ajouter une photo</button>
                <button type="button" onClick={() => setNearPrompt(null)} className="flex-1 min-h-[44px] rounded-xl border-2 border-[#171513] text-[#171513] font-black text-sm cursor-pointer">Plus tard</button>
              </div>
            </div>
          )}

          {photoModalFor && <PharmacyPhotoSubmit entryId={photoModalFor.id} name={photoModalFor.name} onClose={() => setPhotoModalFor(null)} />}

          {/* Rayon de recherche des pharmacies */}
          {activeFilter === 'pharmacie_toutes' && !selectedPharmacy && (
            <div data-testid="map-pharmacy-radius" className="absolute left-3 right-16 bottom-[8.25rem] z-[465] pointer-events-none flex justify-start">
              {locationStatus === 'AVAILABLE' && coords ? (
                <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-white text-[#171513] border border-[#D4AF37] shadow-lg p-1">
                  <span className="text-[10px] font-black px-1.5">Rayon</span>
                  {([1, 3, 5, 10, null] as Array<number | null>).map((r) => (
                    <button key={String(r)} type="button" onClick={() => setPharmacyRadiusKm(r)}
                      className={`min-h-[32px] px-2 rounded-full text-[11px] font-black cursor-pointer ${pharmacyRadiusKm === r ? 'bg-[#D4AF37] text-black' : 'text-[#171513]'}`}>
                      {r === null ? 'Tout' : `${r} km`}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="pointer-events-auto rounded-full bg-white text-[#171513] border border-[#D4AF37] shadow-lg px-3 py-1.5 text-[11px] font-bold">
                  📍 Active ta position pour choisir un rayon
                </div>
              )}
            </div>
          )}

          {/* Itinéraire gardé à l'écran quand la fiche est fermée : un petit bouton pour l'arrêter */}
          {pharmacyRoute && !selectedPharmacy && (
            <div className="absolute left-3 right-3 bottom-24 z-[480] pointer-events-none flex justify-center">
              <button type="button" data-testid="pharmacy-route-stop" onClick={() => setPharmacyRoute(null)} className="pointer-events-auto rounded-full bg-white text-[#171513] border-2 border-[#2563EB] shadow-lg px-3.5 py-2 text-xs font-black cursor-pointer">
                🧭 {pharmacyRoute.km} km · {pharmacyRoute.minutes} min · ✕ Arrêter l'itinéraire
              </button>
            </div>
          )}

          {/* Pharmacies sans position : simple information (pas de liste) */}
          {activeFilter === 'pharmacie_garde' && dutyLoaded && pharmacyBannerVisible && !selectedPharmacy && (dutyNoPosition.length > 0 || dutyPharmacies.length === 0) && (
            <div data-testid="map-pharmacy-no-position" onClick={() => setPharmacyBannerVisible(false)} className="absolute left-3 right-3 bottom-24 z-[470] pointer-events-none">
              {dutyPharmacies.length === 0 ? (
                <div className="pointer-events-auto rounded-2xl bg-white text-[#171513] border border-[#D4AF37] shadow-lg px-3 py-2 text-xs font-bold">Aucune pharmacie de garde n'est enregistrée pour le moment.</div>
              ) : (
                <div className="pointer-events-auto inline-block rounded-full bg-white text-[#171513] border border-[#D4AF37] shadow-lg px-3 py-1.5 text-[11px] font-bold">
                  📍 {dutyNoPosition.length} pharmacie(s) pas encore placée(s) sur la carte
                </div>
              )}
            </div>
          )}

          {/* Indicateur éphémère flottant de micro-geste (ex: Vue Satellite / Plan activée) */}
          {gestureToast && (
            <div
              key={gestureToast.id}
              className={`absolute ${T20} left-1/2 -translate-x-1/2 z-[460] px-4 py-2 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border border-[#D4AF37] text-white light:text-gray-900 text-xs font-mono font-bold shadow-2xl backdrop-blur-lg animate-in fade-in zoom-in-95 pointer-events-none flex items-center gap-2`}
            >
              <span>{gestureToast.message}</span>
            </div>
          )}
        </>
      ) : (
        /* VIEW MODE: LIST OF INCIDENTS PROXIMITY */
        <div className="w-full h-full bg-[#08080A] light:bg-[#FAF8F5] pt-16 px-4 overflow-y-auto space-y-3 pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]">
          <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5E0D5]">
            <h2 className="text-xs font-black uppercase text-[#D4AF37] light:text-[#A98720] font-mono tracking-wider">
              📋 Incidents & Alertes ({filteredIncidentsForList.length})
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
                Le secteur est calme. Vous pouvez signaler tout nouvel événement ou repasser sur la vue carte.
              </p>
              <button
                onClick={() => setDisplayMode('map')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#171717] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs font-bold text-[#D4AF37] light:text-[#A98720] hover:border-[#D4AF37]/50 shadow-xs"
              >
                <MapIcon className="w-4 h-4" />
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
                    onClick={() => {
                      setSelectedIncident(inc);
                      setSelectedAlert(null);
                      setSelectedSOS(null);
                      setSelectedPublication(null);
                    }}
                    className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 transition-all cursor-pointer space-y-2 shadow-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">
                          {inc.type === 'accident' ? '🚗' : inc.type === 'inondation' ? '🌧️' : inc.type === 'incendie' ? '🔥' : inc.type === 'route_bloquee' ? '🚧' : '⚡'}
                        </span>
                        <div>
                          <h3 className="text-xs font-bold text-[#171513] dark:text-white">{inc.title}</h3>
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
                      <span className="font-mono text-emerald-400 light:text-emerald-700 font-bold">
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

      {/* ------------------------------------------------------------------ */}
      {/* FICHE COMPACTE : INCIDENT SÉLECTIONNÉ SUR LA CARTE (PHASE 3)      */}
      {/* ------------------------------------------------------------------ */}
      {selectedIncident && (
        <div 
          id="map-selected-incident-sheet"
          className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 right-3 z-[600] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 backdrop-blur-lg border border-[#D4AF37]/50 light:border-[#E5E0D5] text-[#171513] dark:text-white shadow-2xl animate-bottom-sheet max-h-[70vh] overflow-y-auto overscroll-contain"
        >
          {/* Header Bar */}
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 uppercase font-mono">
                  {selectedIncident.type}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase font-mono border ${
                  selectedIncident.severity === 'critique' ? 'bg-red-500/20 text-red-400 light:text-red-700 border-red-500/40' :
                  selectedIncident.severity === 'eleve' ? 'bg-orange-500/20 text-orange-400 light:text-orange-700 border-orange-500/40' :
                  selectedIncident.severity === 'modere' ? 'bg-amber-500/20 text-amber-400 light:text-amber-700 border-amber-500/40' :
                  'bg-emerald-500/20 text-emerald-400 light:text-emerald-700 border-emerald-500/40'
                }`}>
                  Gravité : {selectedIncident.severity || 'faible'}
                </span>
              </div>
              <h3 className="text-sm font-black text-[#171513] dark:text-white mt-1.5 leading-snug">
                {selectedIncident.title}
              </h3>
            </div>
            <button
              onClick={() => setSelectedIncident(null)}
              className="min-h-[44px] min-w-[44px] p-2 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:text-white light:hover:text-black flex items-center justify-center shrink-0"
              title="Fermer la fiche"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Author & Date metadata */}
          <div className="flex items-center justify-between text-[10px] text-gray-400 light:text-[#7A746E] font-mono mb-2">
            <div className="flex items-center gap-1.5 truncate">
              <img 
                src={getSafePublicAvatar(selectedIncident as any, selectedIncident.authorAvatar)} 
                alt="" 
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                className="w-4 h-4 rounded-full object-cover shrink-0 select-none" 
              />
              <span className="truncate">Signalé par : <strong className="text-[#171513] dark:text-white">{getPublicAuthorName(selectedIncident)}</strong> ({selectedIncident.authorLevel || 'Sentinelle'})</span>
            </div>
            <span className="shrink-0 flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#D4AF37] light:text-[#A98720]" />
              {formatTimeAgo(selectedIncident.createdAt)}
            </span>
          </div>

          {/* Description */}
          <p className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed mb-3">
            {selectedIncident.description}
          </p>

          {/* Localisation du Signalement */}
          <div className="my-2.5 p-3 rounded-2xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-left space-y-1 shadow-xs">
            <div className="flex items-center gap-1.5 text-[#D4AF37] light:text-[#A98720] font-mono text-[10px] font-bold uppercase">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>📍 Lieu du signalement</span>
            </div>
            <p className="text-xs font-bold text-[#171513] dark:text-white">
              {selectedIncident.location.addressName || selectedIncident.location.district || selectedIncident.location.city}
            </p>
            {(selectedIncident.location.district || selectedIncident.location.city) && (
              <p className="text-[10px] text-gray-400 light:text-[#7A746E] font-mono">
                Quartier / Commune : {selectedIncident.location.district ? `${selectedIncident.location.district}, ` : ''}{selectedIncident.location.city}
              </p>
            )}
          </div>

          {/* Real Media Preview (Photo / Video) */}
          {selectedIncident.mediaUrl && (
            <div className="my-3 rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black max-h-56 flex items-center justify-center relative shadow-xs" style={{ backgroundColor: '#09090b' }}>
              {/\.(mp4|webm|mov|m4v|ogg)($|\?)/i.test(selectedIncident.mediaUrl) || 
               selectedIncident.mediaUrl.startsWith('data:video/') || 
               selectedIncident.mediaUrl.includes('video') ? (
                <video 
                  src={selectedIncident.mediaUrl.includes('#') ? selectedIncident.mediaUrl : `${selectedIncident.mediaUrl}#t=0.1`} 
                  poster={selectedIncident.posterUrl}
                  controls 
                  playsInline 
                  preload="metadata"
                  controlsList="nodownload noremoteplayback"
                  disablePictureInPicture
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-full max-h-56 object-contain rounded-xl"
                />
              ) : (
                <img 
                  src={selectedIncident.mediaUrl} 
                  alt={selectedIncident.title} 
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                  className="w-full max-h-56 object-cover rounded-xl select-none"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.style.display = 'none';
                  }}
                />
              )}
            </div>
          )}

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
                    Confiance : <strong className="text-[#171513] dark:text-white">{trust.score}%</strong>
                  </span>
                </div>
                <span className="text-[10px] text-emerald-400 light:text-emerald-700 font-bold">
                  {selectedIncident.confirmationsCount} confirmation{selectedIncident.confirmationsCount > 1 ? 's' : ''}
                </span>
              </div>
            );
          })()}

          {/* Impact Analysis */}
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

          {/* Action Bar (Voir sur la carte / Voter / Partager) */}
          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-gray-800 light:border-[#E5E0D5] gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => {
                  if (mapInstanceRef.current && selectedIncident.location.lat && selectedIncident.location.lng) {
                    mapInstanceRef.current.flyTo([selectedIncident.location.lat, selectedIncident.location.lng], 16, { duration: 1.0 });
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 text-gray-200 light:text-[#171513] font-bold hover:bg-white/10 transition-all min-h-[44px]"
                title="Recentrer la carte sur les coordonnées exactes"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Voir sur la carte</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onVoteIncident(selectedIncident.id, 'confirm')}
                className={`min-h-[44px] flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                  selectedIncident.userVoted === 'confirm'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:text-emerald-400'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{selectedIncident.confirmationsCount}</span>
              </button>

              <button
                onClick={() => onShareIncident(selectedIncident)}
                className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-gray-800 light:bg-[#E8E4DB] text-gray-300 light:text-[#57524D] hover:text-[#D4AF37] flex items-center justify-center"
                title="Partager"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {isFounderAuthorized && (
            <button
              type="button"
              id="map-founder-close-incident"
              onClick={() => handleFounderClose('incident', selectedIncident.id)}
              className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all"
            >
              <span>✅ Clôturer (retirer de la carte)</span>
            </button>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* FICHE : ALERTE OFFICIELLE SÉLECTIONNÉE SUR LA CARTE                */}
      {/* ------------------------------------------------------------------ */}
      {selectedAlert && (
        <div 
          id="map-selected-alert-sheet"
          className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 right-3 z-[600] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 backdrop-blur-lg border border-[#D4AF37]/50 light:border-[#E5E0D5] text-[#171513] dark:text-white shadow-2xl animate-bottom-sheet space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase font-mono ${
                  selectedAlert.simulation
                    ? 'bg-amber-500/20 text-amber-300 light:text-amber-800 border-amber-500/40'
                    : 'bg-red-500/20 text-red-300 light:text-red-700 border-red-500/40'
                }`}>
                  {selectedAlert.simulation ? '🟡 DONNÉE DE DÉMONSTRATION' : '🔴 ALERTE OFFICIELLE RÉELLE'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 uppercase font-mono">
                  {selectedAlert.type} • {selectedAlert.severity}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#171513] dark:text-white mt-1.5 leading-snug">
                {selectedAlert.title}
              </h3>
            </div>
            <button
              onClick={() => setSelectedAlert(null)}
              className="min-h-[44px] min-w-[44px] p-2 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-black flex items-center justify-center shrink-0"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-gray-300 light:text-[#57524D] line-clamp-3 leading-relaxed">
            {selectedAlert.description}
          </p>

          {/* Scores réels & Périmètre */}
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs shadow-xs text-center font-mono">
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Risque</span>
              <strong className="text-amber-400 light:text-amber-700 text-xs">{selectedAlert.riskScore}/100</strong>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Confiance</span>
              <strong className="text-emerald-400 light:text-emerald-700 text-xs">{selectedAlert.confidenceScore}%</strong>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Rayon</span>
              <strong className="text-[#171513] dark:text-white text-xs">±{selectedAlert.radius || 300}m</strong>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
            <span className="text-[11px] text-gray-400 light:text-[#7A746E] flex items-center gap-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
              <span className="truncate">{selectedAlert.location.addressName || selectedAlert.location.city}</span>
            </span>

            <button
              onClick={() => {
                if (mapInstanceRef.current) {
                  mapInstanceRef.current.flyTo([selectedAlert.location.lat, selectedAlert.location.lng], 16, { duration: 1 });
                }
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-black font-bold text-xs flex items-center gap-1.5 shadow active:scale-95 transition-all shrink-0"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Centrer</span>
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* FICHE : ALERTE SOS RÉELLE SÉLECTIONNÉE SUR LA CARTE                */}
      {/* ------------------------------------------------------------------ */}
      {selectedSOS && (
        <div 
          id="map-selected-sos-sheet"
          className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 right-3 z-[600] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 backdrop-blur-lg border-2 border-red-500 text-[#171513] dark:text-white shadow-2xl animate-bottom-sheet space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse uppercase font-mono">
                  🚨 SOS EN COURS
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-950/60 light:bg-red-50 text-red-300 light:text-red-700 border border-red-500/40 uppercase font-mono">
                  {selectedSOS.emergencyType === 'MEDICAL' ? '🚑 Urgence Médicale' :
                   selectedSOS.emergencyType === 'SECURITY' ? '🛡️ Sécurité / Agression' :
                   selectedSOS.emergencyType === 'FIRE' ? '🔥 Incendie' :
                   selectedSOS.emergencyType === 'ACCIDENT' ? '🚗 Accident' :
                   '⚠️ Urgence Générale'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#171513] dark:text-white mt-1.5 leading-snug">
                Détresse signalée : {getPublicAuthorName({ userId: selectedSOS.userId, userName: selectedSOS.userName })}
              </h3>
            </div>
            <button
              onClick={() => setSelectedSOS(null)}
              className="min-h-[44px] min-w-[44px] p-2 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-black flex items-center justify-center shrink-0"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Télémétrie d'urgence réelle */}
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs shadow-xs text-center font-mono">
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Batterie</span>
              <strong className="text-[#171513] dark:text-white text-xs">
                {selectedSOS.batteryLevel !== null && selectedSOS.batteryLevel !== undefined ? `${selectedSOS.batteryLevel}%` : 'N/A'}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Réseau</span>
              <strong className={`text-xs ${selectedSOS.networkStatus === 'online' ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400'}`}>
                {selectedSOS.networkStatus === 'online' ? 'En ligne' : 'Hors ligne'}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#7A746E] block">Précision GPS</span>
              <strong className="text-emerald-400 light:text-emerald-700 text-xs">
                ±{Math.round(selectedSOS.location?.accuracy || 15)}m
              </strong>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-black/50 light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-[11px] text-gray-300 light:text-[#57524D]">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="truncate">{selectedSOS.location?.addressName || 'Localisation GPS certifiée'}</span>
            </div>
            {typeof selectedSOS.location?.lat === 'number' && (
              <span className="font-mono text-[9px] text-[#D4AF37] light:text-[#A98720] shrink-0 ml-1">
                {selectedSOS.location.lat.toFixed(4)}, {selectedSOS.location.lng?.toFixed(4)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-gray-800 light:border-[#E5E0D5]">
            <button
              type="button"
              onClick={() => {
                if (selectedSOS.location && mapInstanceRef.current) {
                  mapInstanceRef.current.flyTo([selectedSOS.location.lat, selectedSOS.location.lng], 17, { duration: 1 });
                }
              }}
              className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 text-gray-200 light:text-[#171513] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-2xs"
            >
              <Navigation className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
              <span>Centrer sur SOS</span>
            </button>

            <a
              href="tel:180"
              className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all text-center"
            >
              <span>Appeler Secours (180)</span>
            </a>
          </div>

          {isFounderAuthorized && (
            <button
              type="button"
              id="map-founder-close-sos"
              onClick={() => handleFounderClose('sos', selectedSOS.id)}
              className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all"
            >
              <span>✅ Clôturer ce SOS (Fondateur)</span>
            </button>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* FICHE COMPACTE : PUBLICATION CITOYENNE SÉLECTIONNÉE SUR LA CARTE   */}
      {/* ------------------------------------------------------------------ */}
      {selectedPublication && (
        <div 
          id="map-selected-publication-sheet"
          className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 right-3 z-[600] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 backdrop-blur-lg border border-[#D4AF37]/60 light:border-[#E5E0D5] text-[#171513] dark:text-white shadow-2xl animate-bottom-sheet space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#1A1A1A] light:bg-[#E8E4DB] border border-[#D4AF37]/40 flex items-center justify-center text-sm font-black text-[#D4AF37] light:text-[#A98720] overflow-hidden shrink-0">
                <img 
                  src={getSafePublicAvatar(selectedPublication as any, selectedPublication.authorAvatar)} 
                  alt="" 
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                  className="w-full h-full object-cover select-none" 
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-[#171513] dark:text-white leading-none">
                    {getPublicAuthorName(selectedPublication)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 text-[9px] font-mono font-bold">
                    {selectedPublication.mediaType === 'VIDEO' ? '🎥 VIDÉO' : '📷 PHOTO'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-gray-400 light:text-[#7A746E] mt-0.5">
                  <Clock className="w-3 h-3 text-gray-400 light:text-[#7A746E]" />
                  <span>{formatTimeAgo(selectedPublication.createdAt)}</span>
                  <span>•</span>
                  <span className="text-emerald-400 light:text-emerald-700 font-bold uppercase">{selectedPublication.status || 'PUBLIÉ'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedPublication(null)}
              className="min-h-[44px] min-w-[44px] p-2 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-black flex items-center justify-center shrink-0"
              title="Fermer la fiche"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Miniature adaptée au contenu : le média remplit tout le cadre (aucune bande noire ou blanche) */}
          <div
            className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] w-full"
            style={{ aspectRatio: selectedPublication.mediaType === 'PHOTO' ? '4 / 3' : '16 / 10', maxHeight: '11rem' }}
          >
            {selectedPublication.mediaType === 'PHOTO' ? (
              <img
                src={selectedPublication.mediaUrl}
                alt={selectedPublication.caption || 'Photo citoyenne'}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                className="absolute inset-0 w-full h-full object-cover select-none"
                loading="lazy"
              />
            ) : (
              <video
                key={selectedPublication.id}
                src={selectedPublication.mediaUrl.includes('#') ? selectedPublication.mediaUrl : `${selectedPublication.mediaUrl}#t=0.1`}
                poster={selectedPublication.posterUrl}
                autoPlay
                muted
                loop
                controls
                playsInline
                preload="auto"
                controlsList="nodownload noremoteplayback"
                disablePictureInPicture
                onContextMenu={(e) => e.preventDefault()}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
          </div>

          {selectedPublication.caption && (
            <p className="text-xs text-gray-200 light:text-[#57524D] line-clamp-2 leading-relaxed">
              {selectedPublication.caption}
            </p>
          )}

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

          <div className="flex items-center gap-2 pt-1 border-t border-gray-800 light:border-[#E5E0D5]">
            <button
              type="button"
              onClick={() => {
                const lat = selectedPublication.location?.lat ?? selectedPublication.location?.latitude;
                const lng = selectedPublication.location?.lng ?? selectedPublication.location?.longitude;
                if (typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0 && mapInstanceRef.current) {
                  mapInstanceRef.current.flyTo([lat, lng], 17, { duration: 1 });
                }
              }}
              className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 text-gray-200 light:text-[#171513] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-2xs"
            >
              <Navigation className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
              <span>Centrer sur la carte</span>
            </button>

            {onOpenPublication && (
              <button
                type="button"
                id="map-btn-view-full-publication"
                onClick={() => {
                  onOpenPublication(selectedPublication.id);
                  setSelectedPublication(null);
                }}
                className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all"
              >
                <span>Voir la publication</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isFounderAuthorized && (
            <button
              type="button"
              id="map-founder-close-publication"
              onClick={() => handleFounderClose('publication', selectedPublication.id)}
              className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all"
            >
              <span>✅ Clôturer (retirer de la carte)</span>
            </button>
          )}
        </div>
      )}

      {/* 5. FICHE DÉTAILLÉE DU TERRITOIRE SÉLECTIONNÉ (OPEN / LOCKED) */}
      {selectedTerritoryNode && (
        <div className="absolute bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] left-3 right-3 sm:left-auto sm:right-4 sm:w-96 z-[600] p-4 rounded-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border-2 border-[#D4AF37]/50 light:border-[#E5E0D5] text-white light:text-[#171513] shadow-2xl backdrop-blur-lg animate-in slide-in-from-bottom-3 duration-200 space-y-3">
          <div className="flex items-start justify-between gap-2 border-b border-gray-800 light:border-[#E5E0D5] pb-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-black text-[#D4AF37]">
                  {selectedTerritoryNode.type || 'COMMUNE'}
                </span>
                {TerritoryRegistryRepository.isTerritoryOpen(selectedTerritoryNode.id) ? (
                  <span className="text-[9.5px] font-mono font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    OPEN (ACTIF)
                  </span>
                ) : (
                  <span className="text-[9.5px] font-mono font-black px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-400 border border-gray-500/30 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                    {isFounderAuthorized ? 'LOCKED (VERROUILLÉ)' : 'BIENTÔT DISPONIBLE'}
                  </span>
                )}
              </div>
              <h3 className="text-base font-black font-serif text-white light:text-gray-900">
                {selectedTerritoryNode.displayName}
              </h3>
            </div>
            <button
              onClick={() => setSelectedTerritoryNode(null)}
              className="p-1.5 rounded-full bg-gray-900 light:bg-gray-200 text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Informations territoriales */}
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-2 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-gray-200">
              <span className="text-[9px] text-gray-500 uppercase block">Identifiant</span>
              <span className="font-bold text-gray-300 light:text-gray-800 truncate block">
                {selectedTerritoryNode.id}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-gray-200">
              <span className="text-[9px] text-gray-500 uppercase block">Coordonnées GPS</span>
              <span className="font-bold text-[#D4AF37] text-[10.5px]">
                {selectedTerritoryNode.lat?.toFixed(4)}, {selectedTerritoryNode.lng?.toFixed(4)}
              </span>
            </div>
          </div>

          {/* Contrôle Souverain Fondateur vs Information Citoyen */}
          {effectiveMode === 'FOUNDER' ? (
            <div className="space-y-2 pt-1">
              <div className="text-[10px] text-gray-400 font-mono flex items-center gap-1">
                <Crown className="w-3 h-3 text-[#D4AF37]" />
                <span>Console d'administration territoriale Fondateur</span>
              </div>
              <button
                disabled={isTogglingTerritory}
                onClick={async () => {
                  const currentlyOpen = TerritoryRegistryRepository.isTerritoryOpen(selectedTerritoryNode.id);
                  const nextState = currentlyOpen ? 'LOCKED' : 'OPEN';
                  setIsTogglingTerritory(true);
                  try {
                    await TerritoryRegistryRepository.setTerritoryState(selectedTerritoryNode.id, nextState);
                    setSelectedTerritoryNode({ ...selectedTerritoryNode, territoryState: nextState });
                    setGpsNotification(`Territoire ${selectedTerritoryNode.displayName} passé en ${nextState}`);
                    setTimeout(() => setGpsNotification(null), 3000);
                  } catch (e) {
                    console.error("Erreur mise à jour territoire:", e);
                  } finally {
                    setIsTogglingTerritory(false);
                  }
                }}
                className={`w-full py-2.5 px-3 rounded-2xl text-xs font-mono font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-95 cursor-pointer disabled:opacity-50 ${
                  TerritoryRegistryRepository.isTerritoryOpen(selectedTerritoryNode.id)
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {isTogglingTerritory ? (
                  <span>Mise à jour en cours...</span>
                ) : TerritoryRegistryRepository.isTerritoryOpen(selectedTerritoryNode.id) ? (
                  <>
                    <span>🔒</span>
                    <span>Désactiver la commune (LOCKED)</span>
                  </>
                ) : (
                  <>
                    <span>🔓</span>
                    <span>Activer la commune (OPEN)</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-200 light:text-amber-900 text-xs leading-relaxed font-sans">
              {TerritoryRegistryRepository.isTerritoryOpen(selectedTerritoryNode.id) ? (
                <p>
                  ✅ <strong>Zone active :</strong> Les fonctionnalités citoyennes et les signalements d'urgence sont pleinement opérationnels à {selectedTerritoryNode.displayName}.
                </p>
              ) : (
                <p>
                  {isFounderAuthorized
                    ? <>🔒 <strong>Zone verrouillée :</strong> Le réseau AfriSOS n'est pas encore déployé sur cette zone pour le moment (ouvert d'abord au Grand Abidjan).</>
                    : <>🌍 {notDeployedMessage(selectedTerritoryNode.displayName)}</>}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1 border-t border-gray-800 light:border-[#E5E0D5]">
            <button
              onClick={() => {
                if (mapInstanceRef.current && selectedTerritoryNode.lat && selectedTerritoryNode.lng) {
                  mapInstanceRef.current.flyTo([selectedTerritoryNode.lat, selectedTerritoryNode.lng], selectedTerritoryNode.zoomHint || 14, { duration: 1 });
                }
              }}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 light:bg-gray-200 hover:bg-white/20 text-white light:text-gray-900 text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Centrer la vue</span>
            </button>
          </div>
        </div>
      )}

      {/* COPILOT MAP BOTTOM SHEET CONTEXTUEL */}
      {typeof document !== 'undefined' && createPortal(
      <CopilotMapBottomSheet
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        selectedCity={selectedCity}
        currentUser={user as any}
        userLocation={coords ? [coords.latitude, coords.longitude] : null}
        incidents={incidents}
        alerts={AlertRepository.getActive()}
        onFocusTrip={({ destination, origin }) => {
          if (mapInstanceRef.current && destination?.lat && destination?.lng) {
            if (origin?.lat && origin?.lng && (window as any).L?.latLngBounds) {
              const bounds = (window as any).L.latLngBounds(
                [origin.lat, origin.lng],
                [destination.lat, destination.lng]
              );
              mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
            } else {
              mapInstanceRef.current.flyTo([destination.lat, destination.lng], 15, { duration: 1 });
            }
          }
          setActiveTrip(ProtectedTripRepository.getActiveTrip());
        }}
        onFocusLocation={(lat, lng, zoom) => {
          if (mapInstanceRef.current && typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng)) {
            mapInstanceRef.current.flyTo([lat, lng], zoom || 15, { duration: 1 });
          }
        }}
        onSelectIncident={(incident) => {
          setSelectedIncident(incident);
          if (mapInstanceRef.current && incident?.location?.lat && incident?.location?.lng && !isNaN(incident.location.lat) && !isNaN(incident.location.lng)) {
            mapInstanceRef.current.flyTo([incident.location.lat, incident.location.lng], 16, { duration: 1 });
          }
        }}
      />
      , document.body)}

      {/* RACCOURCI TRAJET : petit rond doré qui se déplie (retour à Mon trajet / annuler / où vas-tu ?) */}
      {onOpenMyTrip && !isFormActive && (
        <MapTripShortcut
          open={tripShortcutOpen}
          onClose={() => setTripShortcutOpen(false)}
          activeDestination={activeTrip && activeTrip.status !== 'ARRIVED' && activeTrip.status !== 'CANCELLED' ? (activeTrip.destination?.name || 'ta destination') : null}
          onOpenMyTrip={onOpenMyTrip}
          onCancelTrip={() => {
            ProtectedTripRepository.finishActiveTrip('CANCELLED');
            void FamilyTripAlertService.end('CANCELLED');
            setActiveTrip(null);
          }}
        />
      )}

      {/* ACTIVE TRIP FLOATING BANNER */}
      {!isFormActive && activeTrip && activeTrip.status !== 'ARRIVED' && activeTrip.status !== 'CANCELLED' && activeTrip.destination?.lat && (
        <div data-testid="map-active-trip-banner" className={`absolute ${T20} left-1/2 -translate-x-1/2 z-[410] max-w-sm w-auto px-3.5 py-1.5 rounded-full bg-black/80 dark:bg-black/90 light:bg-white/95 border border-[#D4AF37]/50 shadow-lg backdrop-blur-lg flex items-center gap-2 text-xs`}>
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="font-bold text-[#D4AF37] text-[11px] uppercase tracking-wider">Trajet :</span>
          <span className="text-gray-200 light:text-[#171513] font-semibold truncate max-w-[200px]" title={`${activeTrip.origin?.name} → ${activeTrip.destination?.name}`}>
            {activeTrip.destination.name}
          </span>
          <button
            type="button"
            data-testid="map-stop-trip"
            onClick={() => {
              ProtectedTripRepository.finishActiveTrip('CANCELLED');
              void FamilyTripAlertService.end('CANCELLED');
              setActiveTrip(null);
            }}
            className="ml-1 px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            Arrêter
          </button>
        </div>
      )}

    </div>
  );
};
