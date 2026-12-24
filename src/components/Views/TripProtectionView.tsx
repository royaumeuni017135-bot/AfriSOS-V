import { FamilyTripShare } from '../Family/FamilyTripShare';
import { useEntitlement } from '../../hooks/useEntitlement';
import { ActivePassBanner } from '../common/ActivePassBanner';
import { FamilyTripAlertService, TripAlertChoice } from '../../services/FamilyTripAlertService';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Navigation, 
  MapPin, 
  Flag, 
  ShieldCheck, 
  AlertTriangle, 
  Sparkles, 
  Compass, 
  Clock, 
  Route, 
  Car, 
  ChevronRight, 
  CheckCircle2, 
  X, 
  History, 
  WifiOff, 
  RefreshCw,
  Search,
  Bookmark,
  Home,
  Briefcase,
  GraduationCap,
  ArrowUpDown,
  SlidersHorizontal,
  Info,
  Play,
  Square,
  Trash2,
  Plus,
  AlertOctagon,
  Share2
} from 'lucide-react';
import { 
  CityPreset, 
  Incident, 
  ProtectedTrip, 
  GeographicPoint, 
  TripDecisionAnalysis,
  TripDecisionState,
  RouteSituationImpact,
  RouteAlternative,
  FavoritePlace,
  SavedRoute,
  CitizenPublicationLocation
} from '../../types';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { TripDecisionService } from '../../services/TripDecisionService';
import { TripProtectionService } from '../../services/TripProtectionService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { LocationService } from '../../services/LocationService';
import { formatTimeAgo } from '../../utils/storage';
import { NotificationService } from '../../services/NotificationService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { CITY_PRESETS } from '../../data/locations';
import { calculateDistanceMeters } from '../../services/IntelligenceService';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';

interface TripProtectionViewProps {
  selectedCity?: CityPreset;
  incidents: Incident[];
  onOpenMap: () => void;
  onOpenIntelligence?: () => void;
  onBack?: () => void;
  onTripChange?: (trip: ProtectedTrip | null) => void;
  onOpenFamily?: () => void;
}

export const TripProtectionView: React.FC<TripProtectionViewProps> = ({
  selectedCity,
  incidents,
  onOpenMap,
  onOpenIntelligence,
  onBack,
  onTripChange,
  onOpenFamily
}) => {
  const effectiveCity = selectedCity || CITY_PRESETS[0];

  const getFavPoint = useCallback((fav?: FavoritePlace | null): GeographicPoint => {
    const fallbackName = fav?.customName || fav?.address || fav?.label || 'Lieu favori';
    if (fav?.point && fav.point.name) {
      return {
        ...fav.point,
        name: fav.point.name || fallbackName,
        lat: typeof fav.point.lat === 'number' ? fav.point.lat : (effectiveCity?.lat || 5.3484),
        lng: typeof fav.point.lng === 'number' ? fav.point.lng : (effectiveCity?.lng || -4.0305),
        city: fav.point.city || effectiveCity?.name || 'Abidjan'
      };
    }
    return {
      name: fallbackName,
      lat: typeof fav?.lat === 'number' ? fav.lat : (typeof fav?.point?.lat === 'number' ? fav.point.lat : (effectiveCity?.lat || 5.3484)),
      lng: typeof fav?.lng === 'number' ? fav.lng : (typeof fav?.point?.lng === 'number' ? fav.point.lng : (effectiveCity?.lng || -4.0305)),
      city: fav?.city || fav?.point?.city || effectiveCity?.name || 'Abidjan',
      district: fav?.point?.district || fav?.address?.split(',')?.[0]?.trim() || 'Centre'
    };
  }, [effectiveCity]);

  const { user, firebaseUser, isAuthenticated, signInWithGoogle } = useAuth();
  const { planId: effectivePlanId, isSimulated, realPlanId, clearSimulatedPlan, setSimulatedPlan } = useEffectivePlan();

  // Sub-feature hooks
  const routingSub = useSubFeature('trip_routing');
  const [familyChoice, setFamilyChoice] = useState<TripAlertChoice | null>(null);
  const tripPass = useEntitlement('tripPass');
  // « Tu es arrivé(e) ? » : proposé près de la destination ; on ne ferme jamais le trajet sans la réponse de la personne.
  const [arrivalPrompt, setArrivalPrompt] = useState(false);
  const arrivalSnoozeUntilRef = useRef(0);
  const avoidanceSub = useSubFeature('trip_avoidance');

  const [activeTab, setActiveTab] = useState<'plan' | 'favorites' | 'history'>('plan');

  // Sync active tab based on routing visibility
  useEffect(() => {
    if (!routingSub.visible && activeTab === 'plan') {
      setActiveTab('favorites');
    }
  }, [routingSub.visible, activeTab]);
  const [activeTrip, setActiveTrip] = useState<ProtectedTrip | null>(() => ProtectedTripRepository.getActiveTrip());
  const [historyTrips, setHistoryTrips] = useState<ProtectedTrip[]>(() => ProtectedTripRepository.getTripHistory());
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>(() => ProtectedTripRepository.getSavedRoutes());
  const [favoritePlaces, setFavoritePlaces] = useState<FavoritePlace[]>(() => ProtectedTripRepository.getFavoritePlaces());

  // Search Inputs
  // Lieu choisi depuis la barre de recherche de la carte (« Y aller » / « Partir d'ici »), lu une seule fois.
  const [mapPrefill] = useState<{ role: 'dest' | 'origin'; point: GeographicPoint } | null>(() => {
    try {
      const raw = sessionStorage.getItem('afrisos_trip_prefill');
      if (!raw) return null;
      sessionStorage.removeItem('afrisos_trip_prefill');
      const v = JSON.parse(raw);
      if (v?.point && Number.isFinite(v.point.lat) && Number.isFinite(v.point.lng) && (v.role === 'dest' || v.role === 'origin')) return v;
    } catch { /* ignoré */ }
    return null;
  });
  const [originQuery, setOriginQuery] = useState(() => (mapPrefill?.role === 'origin' ? mapPrefill.point.name : activeTrip?.origin?.name || ''));
  const [destQuery, setDestQuery] = useState(() => (mapPrefill?.role === 'dest' ? mapPrefill.point.name : activeTrip?.destination?.name || ''));
  
  const [selectedOrigin, setSelectedOrigin] = useState<GeographicPoint | null>(() => (mapPrefill?.role === 'origin' ? mapPrefill.point : activeTrip?.origin || null));
  const [selectedDest, setSelectedDest] = useState<GeographicPoint | null>(() => (mapPrefill?.role === 'dest' ? mapPrefill.point : activeTrip?.destination || null));

  const [showOriginDropdown, setShowOriginDropdown] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  
  // Corridor & Analysis Parameters
  const [corridorRadiusKm, setCorridorRadiusKm] = useState<number>(1.5);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<TripDecisionAnalysis | null>(null);
  const [selectedAlternativeId, setSelectedAlternativeId] = useState<string | null>(null);

  const resultSectionRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to results when analysis completes successfully
  useEffect(() => {
    if (analysisResult && !isAnalyzing) {
      setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, [analysisResult, isAnalyzing]);

  // Live Tracking & GPS Mode State
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsUnavailable, setGpsUnavailable] = useState(false);
  // Le suivi reprend après un retour sur la page si un vrai trajet est en cours (pas un simple aperçu)
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(() => {
    const t = ProtectedTripRepository.getActiveTrip();
    return Boolean(t && !String(t.id).startsWith('trip_preview'));
  });
  const [currentGpsPoint, setCurrentGpsPoint] = useState<GeographicPoint | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [mapPickerTarget, setMapPickerTarget] = useState<'origin' | 'dest' | 'fav' | null>(null);

  // New Favorite Modal State
  const [isAddFavModalOpen, setIsAddFavModalOpen] = useState(false);
  const [newFavLabel, setNewFavLabel] = useState('');
  const [newFavType, setNewFavType] = useState<'HOME' | 'WORK' | 'SCHOOL' | 'OTHER'>('HOME');
  const [newFavAddress, setNewFavAddress] = useState('');
  const [selectedFavPoint, setSelectedFavPoint] = useState<GeographicPoint | null>(null);
  const [showFavDropdown, setShowFavDropdown] = useState(false);

  // Auto-locate user's real GPS position on mount for default departure
  useEffect(() => {
    let cancelled = false;
    if (activeTrip?.origin) {
      if (activeTrip.origin.isGpsPosition) {
        setCurrentGpsPoint(activeTrip.origin);
      }
      return;
    }
    setIsLocatingGps(true);
    GeographicSearchService.getGpsPoint(effectiveCity)
      .then((gpsPt) => {
        if (cancelled) return;
        if (gpsPt) {
          setCurrentGpsPoint(gpsPt);
          setGpsUnavailable(false);
          setSelectedOrigin((prev) => prev || gpsPt);
          setOriginQuery((prev) => prev || gpsPt.name || '📍 Ma position GPS actuelle');
        } else {
          setGpsUnavailable(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGpsUnavailable(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLocatingGps(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Handle View on Map: Requires explicitly selected origin & destination (never invents or auto-selects [0])
  const handleViewOnMap = async () => {
    const dest = selectedDest || (isLiveTracking ? activeTrip?.destination : null) || null;
    const orig = selectedOrigin || (isLiveTracking ? activeTrip?.origin : null) || null;
    if (!orig || !dest) {
      return;
    }

    // L'analyse n'est utilisée que si elle correspond bien au départ et à la destination choisis
    // (sinon la carte tracerait l'ancien trajet entre les nouveaux points).
    const sameSpot = (a?: { lat: number; lng: number } | null, b?: { lat: number; lng: number } | null) =>
      Boolean(a && b && Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lng - b.lng) < 0.0005);
    let analysis: TripDecisionAnalysis | null =
      analysisResult && sameSpot(analysisResult.origin, orig) && sameSpot(analysisResult.destination, dest) ? analysisResult : null;

    // Pas d'analyse prête : on la calcule pour que la carte trace la vraie route et pas une ligne droite
    if (!analysis && routingSub.active) {
      try {
        analysis = await TripDecisionService.analyzeTrip(orig, dest, incidents, corridorRadiusKm);
      } catch (err) {
        console.warn('[TripProtection] Analyse indisponible, trajet direct affiché :', err);
      }
    }

    const distKm = Math.round(calculateDistanceMeters(orig.lat, orig.lng, dest.lat, dest.lng) / 100) / 10;
    const estMin = Math.round((distKm / 30) * 60) || 10;
    const tempTrip: ProtectedTrip = {
      id: `trip_preview_${Date.now()}`,
      origin: orig,
      destination: dest,
      status: 'PROTECTED',
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      distanceKm: analysis?.distanceKm || distKm,
      estimatedMinutes: analysis?.estimatedMinutes || estMin,
      activeImpacts: [],
      corridorRadiusKm,
      routeIndex: analysis?.routeIndex || 92,
      confidenceScore: analysis?.confidenceScore || 85,
      decisionState: analysis?.state || 'CALME',
      analysis: analysis || undefined,
      alternativeRoute: null,
      mode: 'NORMAL',
      waypoints: [orig, dest]
    };
    ProtectedTripRepository.saveActiveTrip(tempTrip);
    setActiveTrip(tempTrip);
    onOpenMap();
  };

  // Search Results (Local + Async Nominatim oriented to user's real GPS)
  const localOriginResults = useMemo(() => {
    return GeographicSearchService.searchPlaces(originQuery, effectiveCity);
  }, [originQuery, effectiveCity]);

  const [asyncOriginRaw, setAsyncOriginResults] = useState<{ q: string; res: GeographicPoint[] } | null>(null);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);

  useEffect(() => {
    const q = originQuery.trim();
    if (selectedOrigin || q.length < 2) {
      setAsyncOriginResults(null);
      setIsSearchingOrigin(false);
      return;
    }
    let cancelled = false;
    setIsSearchingOrigin(true);
    const timer = setTimeout(() => {
      GeographicSearchService.searchPlacesAsync(q, effectiveCity, currentGpsPoint)
        .then((res) => {
          if (!cancelled) setAsyncOriginResults({ q, res });
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsSearchingOrigin(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [originQuery, effectiveCity, currentGpsPoint, selectedOrigin]);

  // Résultats async seulement s'ils correspondent au texte actuel (sinon une ancienne liste s'affiche et on choisit un autre lieu)
  const asyncOriginResults = asyncOriginRaw && asyncOriginRaw.q === originQuery.trim() ? asyncOriginRaw.res : null;
  const originResults = asyncOriginResults ?? localOriginResults;

  const localDestResults = useMemo(() => {
    return GeographicSearchService.searchPlaces(destQuery, effectiveCity);
  }, [destQuery, effectiveCity]);

  const [asyncDestRaw, setAsyncDestResults] = useState<{ q: string; res: GeographicPoint[] } | null>(null);
  const [isSearchingDest, setIsSearchingDest] = useState(false);

  useEffect(() => {
    const q = destQuery.trim();
    if (selectedDest || q.length < 2) {
      setAsyncDestResults(null);
      setIsSearchingDest(false);
      return;
    }
    let cancelled = false;
    setIsSearchingDest(true);
    const timer = setTimeout(() => {
      GeographicSearchService.searchPlacesAsync(q, effectiveCity, currentGpsPoint)
        .then((res) => {
          if (!cancelled) setAsyncDestResults({ q, res });
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsSearchingDest(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [destQuery, effectiveCity, currentGpsPoint, selectedDest]);

  // Résultats async seulement s'ils correspondent au texte actuel (sinon une ancienne liste s'affiche et on choisit un autre lieu)
  const asyncDestResults = asyncDestRaw && asyncDestRaw.q === destQuery.trim() ? asyncDestRaw.res : null;
  const destResults = asyncDestResults ?? localDestResults;

  const localFavResults = useMemo(() => {
    return GeographicSearchService.searchPlaces(newFavAddress, effectiveCity);
  }, [newFavAddress, effectiveCity]);

  const [asyncFavResults, setAsyncFavResults] = useState<GeographicPoint[] | null>(null);
  const [isSearchingFav, setIsSearchingFav] = useState(false);

  useEffect(() => {
    const q = newFavAddress.trim();
    if (selectedFavPoint || q.length < 2) {
      setAsyncFavResults(null);
      setIsSearchingFav(false);
      return;
    }
    let cancelled = false;
    setIsSearchingFav(true);
    const timer = setTimeout(() => {
      GeographicSearchService.searchPlacesAsync(q, effectiveCity, currentGpsPoint)
        .then((res) => {
          if (!cancelled) setAsyncFavResults(res);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsSearchingFav(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [newFavAddress, effectiveCity, currentGpsPoint, selectedFavPoint]);

  const favResults = asyncFavResults ?? localFavResults;

  // Network offline listener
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

  // Suivi en direct : les valeurs changeantes passent par des « refs » pour que le minuteur ne soit
  // PAS recréé à chaque mise à jour du trajet (sinon : boucle GPS + calcul d'itinéraire sans fin, page qui rame).
  const activeTripRef = useRef<ProtectedTrip | null>(activeTrip);
  const selectedDestRef = useRef<GeographicPoint | null>(selectedDest);
  const incidentsRef = useRef(incidents);
  const syncInFlightRef = useRef(false);
  activeTripRef.current = activeTrip;
  selectedDestRef.current = selectedDest;
  incidentsRef.current = incidents;

  // Periodic Live Follower GPS tracking
  useEffect(() => {
    let intervalId: any = null;
    let stopped = false;
    // Signal de vie pour les proches (sans position) : au plus une fois par minute.
    let anchor: { lat: number; lng: number } | null = null;
    let lastPingAt = 0;
    let movedSincePing = false;
    let nearDestReadings = 0;
    const metersBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
      const R = 6371000, rad = Math.PI / 180;
      const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    };

    if (isLiveTracking && navigator.geolocation) {
      const updateLocation = () => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (stopped) return;
            const pt: GeographicPoint = {
              name: '📍 Position actuelle en mouvement',
              city: effectiveCity.name,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              isGpsPosition: true
            };
            setCurrentGpsPoint(pt);

            // Près de la destination (moins de 100 m, deux relevés de suite) : on demande « Tu es arrivé(e) ? ».
            const destPt = activeTripRef.current?.destination;
            if (destPt && Number.isFinite(destPt.lat) && Number.isFinite(destPt.lng)) {
              const accuracy = Number(pos.coords.accuracy);
              const dist = metersBetween({ lat: pt.lat, lng: pt.lng }, { lat: destPt.lat, lng: destPt.lng });
              if (dist <= 100 && (!Number.isFinite(accuracy) || accuracy <= 100)) {
                nearDestReadings += 1;
                if (nearDestReadings >= 2 && Date.now() >= arrivalSnoozeUntilRef.current) {
                  arrivalSnoozeUntilRef.current = Date.now() + 10 * 60_000;
                  setArrivalPrompt(true);
                  NotificationService.dispatchNotification({
                    type: 'alert',
                    title: '🏁 Tu es arrivé(e) ?',
                    message: 'Tu es près de ta destination. Ouvre AfriSOS pour confirmer ton arrivée.',
                    severity: 'faible'
                  });
                }
              } else {
                nearDestReadings = 0;
              }
            }

            if (FamilyTripAlertService.getActiveTripId()) {
              const here = { lat: pt.lat, lng: pt.lng };
              if (!anchor) anchor = here;
              else if (metersBetween(anchor, here) >= 60) { movedSincePing = true; anchor = here; }
              if (Date.now() - lastPingAt >= 60000) {
                lastPingAt = Date.now();
                void FamilyTripAlertService.ping(movedSincePing);
                movedSincePing = false;
              }
            }

            // Re-evaluate active trip against current position (une seule évaluation à la fois)
            if (activeTripRef.current && selectedDestRef.current && !syncInFlightRef.current) {
              syncInFlightRef.current = true;
              TripProtectionService.syncActiveTripWithIncidents(incidentsRef.current)
                .then((updated) => {
                  if (stopped || !updated) return;
                  const prev = activeTripRef.current;
                  const changed =
                    !prev ||
                    prev.routeIndex !== updated.routeIndex ||
                    prev.status !== updated.status ||
                    prev.decisionState !== updated.decisionState ||
                    (prev.activeImpacts?.length || 0) !== (updated.activeImpacts?.length || 0);
                  if (changed) {
                    setActiveTrip(updated);
                    if (updated.analysis) setAnalysisResult(updated.analysis);
                  }
                })
                .catch((err) => console.warn('[TripFollower] Synchronisation impossible :', err))
                .finally(() => { syncInFlightRef.current = false; });
            }
          },
          (err) => {
            console.warn('[TripFollower] Geolocation warning:', err);
            // Position refusée : on n'affiche plus « suivi actif » alors que rien n'est suivi
            if (err && err.code === 1) {
              setIsLiveTracking(false);
              setGpsUnavailable(true);
            }
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
        );
      };

      updateLocation();
      intervalId = setInterval(updateLocation, 15000); // 15 secondes
    }

    return () => {
      stopped = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [isLiveTracking, effectiveCity]);

  // Garde l'écran allumé pendant le suivi (le navigateur ne suit pas la position écran éteint)
  useEffect(() => {
    if (!isLiveTracking) return;
    let lock: any = null;
    let released = false;
    const request = async () => {
      try {
        if ((navigator as any).wakeLock?.request && document.visibilityState === 'visible') {
          lock = await (navigator as any).wakeLock.request('screen');
        }
      } catch { /* non pris en charge ou refusé : le rappel à l'écran suffit */ }
    };
    const onVisible = () => { if (!released && document.visibilityState === 'visible') void request(); };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisible);
      try { lock?.release?.(); } catch { /* ignoré */ }
    };
  }, [isLiveTracking]);

  // Run Decision Analysis whenever origin, destination or corridor changes
  const runAnalysis = useCallback(async (
    orig: GeographicPoint,
    dest: GeographicPoint,
    radius: number
  ) => {
    if (!routingSub.active) {
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await TripDecisionService.analyzeTrip(orig, dest, incidents, radius);
      setAnalysisResult(res);
      setSelectedAlternativeId(null);
    } catch (err) {
      console.error('[TripProtection] Error running analysis:', err);
    } finally {
      setIsAnalyzing(false);
    }
  }, [incidents, routingSub.active]);

  // Trigger analysis when origin and destination are both selected, clear when either is unselected
  useEffect(() => {
    if (selectedOrigin && selectedDest) {
      runAnalysis(selectedOrigin, selectedDest, corridorRadiusKm);
    } else {
      setAnalysisResult(null);
    }
  }, [selectedOrigin, selectedDest, corridorRadiusKm, runAnalysis]);

  // Une alternative choisie n'a de sens que pour le trajet analysé : on repart de l'itinéraire initial si le départ/l'arrivée change.
  useEffect(() => { setSelectedAlternativeId(null); }, [selectedOrigin?.lat, selectedOrigin?.lng, selectedDest?.lat, selectedDest?.lng]);

  // Re-sync with incidents when they update
  useEffect(() => {
    if (selectedOrigin && selectedDest && !isAnalyzing) {
      runAnalysis(selectedOrigin, selectedDest, corridorRadiusKm);
    }
  }, [incidents]);

  // Handle GPS location for departure
  const handleUseGpsOrigin = async () => {
    setIsLocatingGps(true);
    try {
      const gpsPt = await GeographicSearchService.getGpsPoint(effectiveCity);
      if (gpsPt) {
        setCurrentGpsPoint(gpsPt);
        setGpsUnavailable(false);
        setSelectedOrigin(gpsPt);
        setOriginQuery(gpsPt.name || 'Position GPS');
        setShowOriginDropdown(false);
      } else {
        setGpsUnavailable(true);
      }
    } catch (e) {
      console.error('[TripProtection] GPS error:', e);
      setGpsUnavailable(true);
    } finally {
      setIsLocatingGps(false);
    }
  };

  // Swap Origin and Destination
  const handleSwapPoints = () => {
    const tempOrigin = selectedOrigin;
    const tempQuery = originQuery;

    setSelectedOrigin(selectedDest);
    setOriginQuery(destQuery);

    setSelectedDest(tempOrigin);
    setDestQuery(tempQuery);
  };

  // Start "Suivre mon trajet" (Active live protection session)
  const handleStartLiveTracking = async () => {
    if (!routingSub.active) return;
    const dest = selectedDest;
    const orig = selectedOrigin;
    if (!orig || !dest) return;

    let trip: ProtectedTrip;
    try {
      trip = await TripProtectionService.startProtectedTrip(
        orig,
        dest,
        incidents,
        corridorRadiusKm,
        selectedAlternativeId
      );
    } catch (err) {
      console.warn('[TripFollower] Impossible de démarrer le trajet protégé:', err);
      window.alert("Impossible de démarrer le suivi du trajet pour le moment. Réessaie dans un instant.");
      return;
    }

    setActiveTrip(trip);
    if (trip.analysis) setAnalysisResult(trip.analysis);
    setIsLiveTracking(true);
    if (onTripChange) onTripChange(trip);
    setHistoryTrips(ProtectedTripRepository.getTripHistory());

    // Protection des proches : ne bloque jamais le trajet, mais dit honnêtement si ça n'a pas marché.
    if (familyChoice && familyChoice.recipientIds.length > 0) {
      const oName = (orig.name || 'Départ').split('(')[0].trim();
      const dName = (dest.name || 'Destination').split('(')[0].trim();
      FamilyTripAlertService.start(familyChoice, oName, dName, trip.estimatedMinutes).then((r) => {
        NotificationService.dispatchNotification({
          type: 'alert',
          title: r.ok ? '🛡️ Proches prévenus' : '⚠️ Proches non prévenus',
          message: r.ok
            ? `${r.notified} proche${(r.notified || 0) > 1 ? 's' : ''} prévenu${(r.notified || 0) > 1 ? 's' : ''}.${r.skipped ? ` ${r.skipped} n'a pas pu l'être (alertes de trajet coupées).` : ''}`
            : (r.error || 'Tes proches n\'ont pas été prévenus.'),
          severity: r.ok ? 'faible' : 'modere'
        });
      });
    }

    // Le suivi démarre → on ouvre la carte pour voir le trajet en direct (action visible)
    onOpenMap();
  };

  // Stop Live Tracking
  const handleStopLiveTracking = (status: 'ARRIVED' | 'CANCELLED' = 'ARRIVED') => {
    ProtectedTripRepository.finishActiveTrip(status);
    void FamilyTripAlertService.end(status);
    arrivalSnoozeUntilRef.current = 0;
    setArrivalPrompt(false);
    setActiveTrip(null);
    setIsLiveTracking(false);
    setSelectedDest(null);
    setDestQuery('');
    if (onTripChange) onTripChange(null);
    setHistoryTrips(ProtectedTripRepository.getTripHistory());

    NotificationService.dispatchNotification({
      type: 'alert',
      title: status === 'ARRIVED' ? '🏁 TRAJET TERMINÉ' : '🛑 SUIVI DE TRAJET ARRÊTÉ',
      message: status === 'ARRIVED' ? 'Vous êtes bien arrivé à destination.' : 'La session de surveillance est terminée.',
      severity: 'faible'
    });
  };

  // Save current route to user saved routes
  const handleSaveCurrentRoute = async () => {
    if (!selectedOrigin || !selectedDest || !analysisResult) return;

    const origName = (selectedOrigin.name || 'Départ').split('(')[0].trim();
    const destName = (selectedDest.name || 'Destination').split('(')[0].trim();
    const newSaved: SavedRoute = {
      id: `route_${Date.now()}`,
      userId: firebaseUser?.uid,
      name: `${origName} → ${destName}`,
      origin: selectedOrigin,
      destination: selectedDest,
      lastAnalyzedAt: new Date().toISOString(),
      lastRouteIndex: analysisResult.routeIndex,
      lastState: analysisResult.state,
      distanceKm: analysisResult.distanceKm,
      estimatedMinutes: analysisResult.estimatedMinutes,
      createdAt: new Date().toISOString()
    };

    const updated = await ProtectedTripRepository.saveRoute(newSaved, firebaseUser?.uid);
    setSavedRoutes(updated);

    NotificationService.dispatchNotification({
      type: 'alert',
      title: '⭐ TRAJET ENREGISTRÉ',
      message: `L'itinéraire "${newSaved.name}" a été ajouté à vos favoris.`,
      severity: 'faible'
    });
  };

  // Select a preset / favorite location for origin or destination
  const handleSelectPreset = (point?: GeographicPoint, isDestination: boolean = true) => {
    if (!point || !point.name) return;
    if (isDestination) {
      setSelectedDest(point);
      setDestQuery(point.name);
      setShowDestDropdown(false);
    } else {
      setSelectedOrigin(point);
      setOriginQuery(point.name);
      setShowOriginDropdown(false);
    }
  };

  // Add Favorite Place: requires an explicitly selected place from list or map picker
  const handleAddFavoritePlace = async () => {
    if (!selectedFavPoint) return;

    const newFav: FavoritePlace = {
      id: `fav_${Date.now()}`,
      userId: firebaseUser?.uid,
      type: newFavType,
      label: newFavLabel.trim() || (newFavType === 'HOME' ? 'Maison' : (newFavType === 'WORK' ? 'Travail' : (newFavType === 'SCHOOL' ? 'École' : 'Autre lieu'))),
      point: selectedFavPoint,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const updated = await ProtectedTripRepository.saveFavoritePlace(newFav, firebaseUser?.uid);
    setFavoritePlaces(updated);
    setIsAddFavModalOpen(false);
    setNewFavLabel('');
    setNewFavAddress('');
    setSelectedFavPoint(null);
  };

  const handleDeleteFavorite = async (id: string) => {
    const updated = await ProtectedTripRepository.deleteFavoritePlace(id, firebaseUser?.uid);
    setFavoritePlaces(updated);
  };

  const handleDeleteSavedRoute = async (id: string) => {
    const updated = await ProtectedTripRepository.deleteSavedRoute(id, firebaseUser?.uid);
    setSavedRoutes(updated);
  };

  // State color mapping
  const getStateBadge = (state: TripDecisionState) => {
    switch (state) {
      case 'CALME':
        return {
          icon: '🟢',
          badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
          title: 'CALME',
          desc: 'Aucune situation importante récemment signalée sur votre trajet.'
        };
      case 'PERTURBE':
        return {
          icon: '🟠',
          badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
          title: 'PERTURBÉ',
          desc: '1 ou plusieurs situations actives détectées à proximité de votre itinéraire.'
        };
      case 'FORTEMENT_PERTURBE':
        return {
          icon: '🔴',
          badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
          title: 'FORTEMENT PERTURBÉ',
          desc: 'Plusieurs situations importantes détectées sur ce trajet.'
        };
      case 'CRITIQUE':
        return {
          icon: '🔴',
          badgeClass: 'bg-red-600/20 text-red-400 border-red-500/40 animate-pulse',
          title: 'CRITIQUE',
          desc: 'Danger immédiat ou perturbation majeure sur cet axe.'
        };
      case 'INFORMATION_INSUFFISANTE':
      default:
        return {
          icon: '⚪',
          badgeClass: 'bg-zinc-800/80 text-zinc-300 border-zinc-700',
          title: 'INFORMATIONS INSUFFISANTES',
          desc: "Nous n'avons actuellement pas assez de données récentes pour évaluer cette zone."
        };
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-none bg-[#050505] light:bg-[#FBF9F4] text-[#171513] dark:text-white overflow-y-auto [&>*]:shrink-0 pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] safe-pb animate-in fade-in space-y-2">
      {/* Founder Simulation Banner */}

      {/* 1. ANDROID-FIRST TOP BAR */}
      <PageHeader

        title="Protection de Trajet"
        subtitle={`📍 ${effectiveCity.name} • Aide au déplacement sécurisé`}
        icon={Navigation}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={
          isOffline ? (
            <div className="flex items-center gap-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/20">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Hors-ligne</span>
            </div>
          ) : undefined
        }
      />

      {/* 2. NAVIGATION TABS (Android Touch Segment Control) */}
      <div className="px-2.5 sm:px-4 pt-2.5 pb-1 w-full">
        <div className={`grid gap-1 p-1 bg-[#0A0A0A] light:bg-[#FFFFFF] rounded-2xl border border-gray-800/80 light:border-[#E5E0D5] ${routingSub.visible ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {routingSub.visible && (
            <button
              onClick={() => setActiveTab('plan')}
              className={`py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all min-h-[44px] ${
                activeTab === 'plan'
                  ? 'bg-[#D4AF37] text-black shadow-md font-black'
                  : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>Planifier</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('favorites')}
            className={`py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all min-h-[44px] ${
              activeTab === 'favorites'
                ? 'bg-[#D4AF37] text-black shadow-md font-black'
                : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>Favoris</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all min-h-[44px] ${
              activeTab === 'history'
                ? 'bg-[#D4AF37] text-black shadow-md font-black'
                : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Historique</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PLANIFIER UN TRAJET */}
      {activeTab === 'plan' && (
        <div className="px-2.5 sm:px-4 py-3 space-y-5 w-full afrisos-keyboard-scroll-pad">
          {!routingSub.active && (
            <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5 font-sans">
              <X className="w-5 h-5 shrink-0" />
              <span>Le calcul d'itinéraires et l'aide au déplacement sont temporairement suspendus par l'administration locale.</span>
            </div>
          )}
          
          <div className={!routingSub.active ? 'opacity-50 pointer-events-none select-none' : ''}>
          {/* Pass Trajet actif : dit ce que le pass change ici (rien d'autre que ce que le serveur fait vraiment) */}
          {tripPass.active && (
            <ActivePassBanner name="Pass Trajet" expiresAt={tripPass.expiresAt} testId="trip-pass-active">
              {(() => {
                const hasFamilyTrip = !!(activeTrip && isLiveTracking && FamilyTripAlertService.getActiveTripId());
                if (hasFamilyTrip && activeTrip) {
                  const eta = Date.parse(activeTrip.startedAt || '') + (Number(activeTrip.estimatedMinutes) || 0) * 60_000;
                  const hhmm = Number.isFinite(eta) ? new Date(eta).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
                  return `Tes proches sont prévenus une seule fois si tu n'es pas arrivé(e)${hhmm ? ` à ${hhmm}` : ' à l\'heure prévue'} (+ 15 min).`;
                }
                return "Choisis tes proches avant de partir : suivi jusqu'à 72 h et alerte si tu es en retard.";
              })()}
            </ActivePassBanner>
          )}
          {/* Active Live Tracking Banner if trip in progress */}
          {activeTrip && isLiveTracking && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-[#D4AF37]/20 via-[#0A0A0A] to-[#0A0A0A] border-2 border-[#D4AF37] shadow-xl space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">
                    🛰️ SUIVI EN TEMPS RÉEL ACTIF
                  </span>
                </div>
                <button
                  onClick={() => handleStopLiveTracking('ARRIVED')}
                  className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 shadow"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Arrivé</span>
                </button>
              </div>

              <div className="text-xs text-gray-200 light:text-[#171513]">
                <div className="font-bold truncate">{activeTrip.origin?.name || 'Départ'} → {activeTrip.destination?.name || 'Destination'}</div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  Surveillance continue du corridor ({activeTrip.corridorRadiusKm || 1.5} km) • Indice: {activeTrip.routeIndex || 85}/100
                </div>
                {activeTrip.followedAlternativeName && (
                  <div className="text-[11px] text-emerald-400 light:text-emerald-700 mt-0.5" data-testid="followed-alternative">
                    Itinéraire suivi : {activeTrip.followedAlternativeName}
                  </div>
                )}
                <div className="text-[10px] text-amber-400 light:text-amber-700 mt-1">
                  Garde l'écran ouvert : le suivi s'arrête si le téléphone se verrouille.
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleViewOnMap}
                  className="flex-1 py-2 rounded-xl bg-black/50 light:bg-[#FAF7F0] border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Route className="w-4 h-4" />
                  <span>Voir sur la carte</span>
                </button>
                <button
                  onClick={() => handleStopLiveTracking('CANCELLED')}
                  className="px-3 py-2 rounded-xl bg-red-600/20 text-red-400 hover:bg-red-600/30 border border-red-500/30 font-bold text-xs flex items-center justify-center gap-1"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Arrêter</span>
                </button>
              </div>
            </div>
          )}

          {/* INPUTS DE TRAJET (Départ & Destination) */}
          <div className="p-4.5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-md space-y-3 relative">
            
            {/* Swap Button */}
            <button
              onClick={handleSwapPoints}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-[#171513] light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-[#D4AF37] hover:scale-105 active:scale-95 flex items-center justify-center shadow-lg transition-all"
              title="Inverser départ et destination"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>

            {/* 1. DÉPART */}
            <div className="relative pr-10">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Point de départ</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUseGpsOrigin}
                    disabled={isLocatingGps}
                    className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-bold hover:underline flex items-center gap-0.5"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>{isLocatingGps ? 'Localisation...' : 'Ma position GPS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapPickerTarget('origin')}
                    className="text-[10px] text-gray-400 light:text-[#6B6661] hover:text-[#D4AF37] font-bold hover:underline flex items-center gap-0.5"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>Sur la carte</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={originQuery}
                  onChange={(e) => {
                    setOriginQuery(e.target.value);
                    setShowOriginDropdown(true);
                    setSelectedOrigin(null);
                  }}
                  onFocus={() => setShowOriginDropdown(true)}
                  placeholder="Ex: Cocody, Yopougon, Grand-Bassam..."
                  className="w-full pl-3 pr-8 py-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs font-semibold text-[#171513] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37] transition-all"
                />
                {originQuery && (
                  <button 
                    type="button"
                    onClick={() => { setOriginQuery(''); setSelectedOrigin(null); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {gpsUnavailable && !selectedOrigin && !originQuery.trim() && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-400 light:text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-xl px-2.5 py-1.5">
                  <span>Position GPS indisponible : choisissez un lieu de départ dans la liste ou sur la carte.</span>
                  <button
                    type="button"
                    onClick={() => setMapPickerTarget('origin')}
                    className="shrink-0 font-bold underline text-[#D4AF37] light:text-[#A98720]"
                  >
                    Placer sur la carte
                  </button>
                </div>
              )}

              {originQuery.trim().length > 0 && !selectedOrigin && (
                originResults.length > 0 ? (
                  <p className="mt-1 text-[11px] font-bold text-amber-400 light:text-amber-700">
                    Choisissez un lieu dans la liste
                  </p>
                ) : !isSearchingOrigin ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-400 light:text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-xl px-2.5 py-1.5">
                    <span>Lieu introuvable, précisez le nom ou placez le point sur la carte</span>
                    <button
                      type="button"
                      onClick={() => setMapPickerTarget('origin')}
                      className="shrink-0 font-bold underline text-[#D4AF37] light:text-[#A98720]"
                    >
                      Placer sur la carte
                    </button>
                  </div>
                ) : null
              )}

              {/* Origin Dropdown */}
              {showOriginDropdown && originResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] rounded-2xl shadow-2xl max-h-48 overflow-y-auto">
                  {originResults.map((pt, idx) => (
                    <div
                      key={`${pt.name}-${pt.lat}-${pt.lng}-${idx}`}
                      onClick={() => {
                        setSelectedOrigin(pt);
                        setOriginQuery(pt.name);
                        setShowOriginDropdown(false);
                      }}
                      className="px-3 py-2.5 text-xs text-gray-200 light:text-[#171513] hover:bg-[#D4AF37]/15 cursor-pointer border-b border-gray-800/40 last:border-0 flex items-center justify-between"
                    >
                      <div className="truncate">
                        <span className="font-bold">{pt.name}</span>
                        {pt.district && <span className="text-[10px] text-gray-400 block">{pt.district}, {pt.city}</span>}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="w-full border-t border-gray-800/60 light:border-[#E5E0D5]" />

            {/* 2. DESTINATION */}
            <div className="relative pr-10">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-1">
                  <Flag className="w-3.5 h-3.5 text-red-400" />
                  <span>Destination</span>
                </label>
                <button
                  type="button"
                  onClick={() => setMapPickerTarget('dest')}
                  className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-bold hover:underline flex items-center gap-0.5"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Sur la carte</span>
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => {
                    setDestQuery(e.target.value);
                    setShowDestDropdown(true);
                    setSelectedDest(null);
                  }}
                  onFocus={() => setShowDestDropdown(true)}
                  placeholder="Ex: Plateau, Aéroport, Zone 4..."
                  className="w-full pl-3 pr-8 py-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs font-semibold text-[#171513] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37] transition-all"
                />
                {destQuery && (
                  <button 
                    type="button"
                    onClick={() => { setDestQuery(''); setSelectedDest(null); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {destQuery.trim().length > 0 && !selectedDest && (
                destResults.length > 0 ? (
                  <p className="mt-1 text-[11px] font-bold text-amber-400 light:text-amber-700">
                    Choisissez un lieu dans la liste
                  </p>
                ) : !isSearchingDest ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-400 light:text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-xl px-2.5 py-1.5">
                    <span>Lieu introuvable, précisez le nom ou placez le point sur la carte</span>
                    <button
                      type="button"
                      onClick={() => setMapPickerTarget('dest')}
                      className="shrink-0 font-bold underline text-[#D4AF37] light:text-[#A98720]"
                    >
                      Placer sur la carte
                    </button>
                  </div>
                ) : null
              )}

              {/* Destination Dropdown */}
              {showDestDropdown && destResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] rounded-2xl shadow-2xl max-h-48 overflow-y-auto">
                  {destResults.map((pt, idx) => (
                    <div
                      key={`${pt.name}-${pt.lat}-${pt.lng}-${idx}`}
                      onClick={() => {
                        setSelectedDest(pt);
                        setDestQuery(pt.name);
                        setShowDestDropdown(false);
                      }}
                      className="px-3 py-2.5 text-xs text-gray-200 light:text-[#171513] hover:bg-[#D4AF37]/15 cursor-pointer border-b border-gray-800/40 last:border-0 flex items-center justify-between"
                    >
                      <div className="truncate">
                        <span className="font-bold">{pt.name}</span>
                        {pt.district && <span className="text-[10px] text-gray-400 block">{pt.district}, {pt.city}</span>}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* QUICK FAVORITE CHIPS */}
            {favoritePlaces && favoritePlaces.length > 0 && (
              <div className="pt-1 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <span className="text-[10px] text-gray-400 font-bold uppercase shrink-0">Favoris :</span>
                {favoritePlaces.filter(Boolean).map((fav, fIdx) => {
                  const pt = getFavPoint(fav);
                  const label = fav.label || fav.customName || pt?.name || 'Favori';
                  return (
                    <button
                      key={fav.id || `fav_chip_${fIdx}`}
                      onClick={() => handleSelectPreset(pt, true)}
                      className="px-2.5 py-1 rounded-full bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[10px] font-bold text-gray-300 light:text-[#171513] hover:border-[#D4AF37] shrink-0 flex items-center gap-1 active:scale-95"
                    >
                      <span>{fav.type === 'HOME' ? '🏠' : (fav.type === 'WORK' ? '💼' : (fav.type === 'SCHOOL' ? '🎓' : '📍'))}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

          </div>

          {/* 3. CORRIDOR DE SÉCURITÉ (PARAMÉTRABLE) */}
          {avoidanceSub.visible && (
            <div className={`p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] space-y-2.5 relative overflow-hidden`}>
              {!avoidanceSub.active && (
                <div className="absolute inset-0 bg-black/60 light:bg-white/60 z-10 flex flex-col items-center justify-center p-4 text-center">
                  <span className="text-amber-500 font-bold text-[11px] mb-1">⚠️ Analyse de corridor désactivée</span>
                  <span className="text-[10px] text-gray-400 light:text-gray-600">Reconfiguration temporairement indisponible.</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="text-xs font-black uppercase text-gray-300 light:text-[#171513] tracking-wider">
                    Corridor de sécurité virtuel
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720] bg-[#D4AF37]/10 px-2 py-0.5 rounded-md border border-[#D4AF37]/20">
                  ± {corridorRadiusKm} km
                </span>
              </div>
              
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {[0.5, 1.0, 1.5, 3.0].map(r => (
                  <button
                    key={r}
                    onClick={() => setCorridorRadiusKm(r)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                      corridorRadiusKm === r
                        ? 'bg-[#D4AF37] text-black font-black shadow-sm'
                        : 'bg-black/30 light:bg-[#EFECE3] text-gray-400 light:text-[#171513] border border-gray-800/80 light:border-[#D5CEBF] font-bold hover:bg-black/50 light:hover:bg-[#E5E0D5]'
                    }`}
                  >
                    {r} km {r === 1.5 && '(Conseillé)'}
                  </button>
                ))}
              </div>

              <p className="text-[10px] text-gray-400 light:text-[#6B6661] leading-relaxed">
                Rayon virtuel calculé autour du tracé. Tous les incidents et situations dans cette zone sont analysés pour votre décision.
              </p>
            </div>
          )}

          {/* 4. RÉSULTATS DE L'ANALYSE DÉCISIONNELLE */}
          {isAnalyzing ? (
            <div className="p-8 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-[#D4AF37] animate-spin mx-auto" />
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-200 light:text-[#171513]">
                Analyse du corridor en cours...
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
                Croisement du trajet avec les situations B4 et alertes B5 actives.
              </p>
            </div>
          ) : analysisResult ? (
            <div ref={resultSectionRef} className="space-y-5 animate-in fade-in">
              
              {/* CARTE SCORE D'INDICE & ÉTAT DU TRAJET */}
              <div className="p-5 rounded-3xl bg-gradient-to-br from-[#0A0A0A] via-[#111111] to-[#050505] light:from-[#FFFFFF] light:via-[#FAF7F0] light:to-[#F5F2EB] border border-[#D4AF37]/35 light:border-[#D4AF37]/40 shadow-xl space-y-4">
                
                {/* Header Score */}
                <div className="flex items-center justify-between border-b border-gray-800/80 light:border-[#E5E0D5] pb-3">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-widest block font-mono">
                      INDICE AFRISOS DU TRAJET
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-3xl font-serif font-black text-[#D4AF37] light:text-[#A98720] leading-none">
                        {analysisResult.hasInsufficientData ? '—' : `${analysisResult.routeIndex}/100`}
                      </span>
                      <span className="text-[10px] text-gray-500 light:text-[#57524D] font-bold">
                        {analysisResult.distanceKm} km • ~{analysisResult.estimatedMinutes} min
                      </span>
                    </div>
                  </div>

                  {/* Separate Confidence Gauge */}
                  <div className="text-right">
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block">
                      CONFIANCE INFOS
                    </span>
                    <span className="text-sm font-mono font-black text-emerald-400 light:text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20 inline-block mt-1">
                      {analysisResult.confidenceScore}/100
                    </span>
                  </div>
                </div>

                {/* État du Trajet Badge */}
                {(() => {
                  const badge = getStateBadge(analysisResult.state);
                  return (
                    <div className="space-y-2">
                      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl border text-xs font-black uppercase tracking-wide ${badge.badgeClass}`}>
                        <span>{badge.icon}</span>
                        <span>{badge.title}</span>
                      </div>
                      <p className="text-xs text-gray-300 light:text-[#171513] font-medium leading-relaxed">
                        {badge.desc}
                      </p>
                    </div>
                  );
                })()}

                {/* Recommandation Prudente AfriSOS */}
                <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-xs text-gray-300 light:text-[#171513] space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-[#D4AF37] light:text-[#A98720]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Recommandation AfriSOS</span>
                  </div>
                  <p className="leading-relaxed text-[11px]">
                    {analysisResult.recommendation}
                  </p>
                </div>

                {/* Routing Engine Indicator */}
                <div className="flex items-center justify-between text-[10px] text-gray-400 light:text-[#6B6661] pt-1">
                  <span>Moteur de routage :</span>
                  <span className={`font-mono font-bold ${analysisResult.routingServiceStatus === 'REAL_ROUTING' ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}`}>
                    {analysisResult.routingServiceStatus === 'REAL_ROUTING' 
                      ? '✓ Itinéraire routier réel (OSRM)' 
                      : '⚠️ Routage réel indisponible (Mode Corridor direct)'}
                  </span>
                </div>

                {/* DISCLAIMER OBLIGATOIRE (No absolute safety claim) */}
                <div className="text-[9px] text-gray-500 light:text-[#8C867E] italic border-t border-gray-800/60 light:border-[#E5E0D5] pt-2">
                  * Indice basé sur les informations AfriSOS disponibles en temps réel. AfriSOS n'assume aucune sécurité absolue et ne remplace pas votre vigilance.
                </div>

                <FamilyTripShare onChange={setFamilyChoice} onOpenFamily={onOpenFamily} />

                {/* ACTIONS BOUTONS */}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={handleStartLiveTracking}
                    disabled={!selectedOrigin || !selectedDest}
                    className="py-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] disabled:opacity-50 disabled:cursor-not-allowed text-black font-serif font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>Suivre mon trajet</span>
                  </button>

                  <button
                    onClick={handleViewOnMap}
                    disabled={!selectedOrigin || !selectedDest}
                    className="py-3.5 rounded-2xl bg-[#171513] light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] hover:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed text-gray-200 light:text-[#171513] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Route className="w-4 h-4 text-[#D4AF37]" />
                    <span>Voir sur la carte</span>
                  </button>
                </div>

                {/* Save Route Button */}
                <button
                  onClick={handleSaveCurrentRoute}
                  className="w-full py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-gray-300 light:text-[#6B6661] font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Enregistrer cet itinéraire</span>
                </button>

              </div>

              {/* 5. SITUATIONS SUR LE TRAJET (Détails B4 / B5) */}
              {avoidanceSub.visible && (
                <div className={`space-y-5 ${!avoidanceSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                  {!avoidanceSub.active && (
                    <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5 font-sans pointer-events-auto select-text">
                      <X className="w-5 h-5 shrink-0" />
                      <span>L'analyse d'évitement des risques et les alternatives de trajet sont temporairement indisponibles.</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase text-gray-300 light:text-[#171513] tracking-wider flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Situations détectées ({analysisResult.situationsOnRoute.length + analysisResult.situationsInCorridor.length})</span>
                      </span>
                    </div>

                    {analysisResult.situationsOnRoute.length === 0 && analysisResult.situationsInCorridor.length === 0 ? (
                      <div className="p-4 rounded-3xl bg-black/30 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-1">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto" />
                        <h5 className="text-xs font-bold text-gray-200 light:text-[#171513]">Aucune perturbation majeure signalée</h5>
                        <p className="text-[10px] text-gray-400">Le corridor ne présente aucun incident actif répertorié.</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {[...analysisResult.situationsOnRoute, ...analysisResult.situationsInCorridor].map((sit) => (
                          <div
                            key={sit.id}
                            className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                    sit.severity === 'critique' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                    sit.severity === 'eleve' ? 'bg-orange-500/10 text-orange-400 border-orange-500/30' :
                                    'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                  }`}>
                                    {sit.type.toUpperCase()} • {sit.severity.toUpperCase()}
                                  </span>
                                  <span className="text-[10px] font-mono text-gray-400">
                                    {formatTimeAgo(sit.detectedAt)}
                                  </span>
                                </div>
                                <h4 className="text-xs font-black text-[#171513] dark:text-white mt-1 truncate">
                                  {sit.title}
                                </h4>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-[10px] font-mono font-bold text-[#D4AF37] block">
                                  Confiance {sit.confidenceScore}%
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 text-[11px] font-bold text-gray-300 light:text-[#6B6661]">
                              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                              <span>{sit.distanceFormatted}</span>
                            </div>

                            <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-relaxed">
                              {sit.recommendation}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 6. ZONES À SURVEILLER */}
                  {analysisResult.watchZones.length > 0 && (
                    <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] space-y-2.5">
                      <div className="flex items-center gap-1.5">
                        <AlertOctagon className="w-3.5 h-3.5 text-orange-400" />
                        <span className="text-xs font-black uppercase text-gray-300 light:text-[#171513] tracking-wider">
                          Zones & Carrefours à surveiller
                        </span>
                      </div>

                      <div className="space-y-2 pt-1">
                        {analysisResult.watchZones.map((zone, idx) => (
                          <div key={idx} className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold text-[#171513] dark:text-white block">{zone.name}</span>
                              <span className="text-[10px] text-gray-400">{zone.issue}</span>
                            </div>
                            <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
                              ~{zone.distanceKmFromOrigin} km
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 7. COMPARAISON D'ALTERNATIVES SI DISPONIBLES */}
                  {analysisResult.alternatives.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-gray-300 light:text-[#171513] tracking-wider flex items-center gap-1.5">
                          <Route className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Alternatives de trajet</span>
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {/* Primary Route Card */}
                        <div onClick={() => setSelectedAlternativeId(null)} className={`p-4 rounded-3xl border cursor-pointer transition-all ${
                          selectedAlternativeId === null 
                            ? 'bg-[#111111] light:bg-[#FAF7F0] border-[#D4AF37] shadow-md' 
                            : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5]'
                        }`}>
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-xs font-black text-[#171513] dark:text-white">
                                Trajet A (Itinéraire Initial)
                              </span>
                              <span className="text-[10px] text-gray-500 light:text-[#57524D] block mt-0.5">
                                {analysisResult.distanceKm} km • {analysisResult.estimatedMinutes} min
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-serif font-black text-[#D4AF37]">
                                {analysisResult.routeIndex}/100
                              </span>
                              <span className="text-[9px] text-gray-400 block">Indice AfriSOS</span>
                            </div>
                          </div>
                        </div>

                        {/* Secondary Alternatives */}
                        {analysisResult.alternatives.map(alt => (
                          <div
                            key={alt.id}
                            onClick={() => setSelectedAlternativeId(alt.id)}
                            className={`p-4 rounded-3xl border cursor-pointer transition-all ${
                              selectedAlternativeId === alt.id
                                ? 'bg-[#111111] light:bg-[#FAF7F0] border-[#D4AF37] shadow-md'
                                : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] hover:border-gray-700'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-xs font-black text-[#171513] dark:text-white">
                                  {alt.name}
                                </span>
                                <span className="text-[10px] text-gray-500 light:text-[#57524D] block mt-0.5">
                                  {alt.distanceKm} km • {alt.estimatedMinutes} min (+{alt.delayDifferenceMinutes} min)
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-sm font-serif font-black text-emerald-400">
                                  {alt.routeIndex}/100
                                </span>
                                <span className="text-[9px] text-gray-400 block">Indice AfriSOS</span>
                              </div>
                            </div>
                            <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                              {alt.description}
                            </p>
                          </div>
                        ))}
                      </div>

                      <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic px-1">
                        💡 Touche un itinéraire pour le choisir : c'est celui-là qui sera évalué et suivi quand tu démarres. Le choix t'appartient toujours.
                      </p>
                    </div>
                  )}
                </div>
              )}

            </div>
          ) : (
            <div className="p-6 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] text-center space-y-4">
              <Compass className="w-10 h-10 text-[#D4AF37] mx-auto opacity-70" />
              <div className="space-y-1">
                <h4 className="text-sm font-black text-[#171513] dark:text-white">
                  Planifiez votre prochain trajet
                </h4>
                <p className="text-xs text-gray-400 light:text-[#6B6661] max-w-xs mx-auto leading-relaxed">
                  Sélectionnez votre départ et votre destination dans la liste ou sur la carte pour lancer l'analyse du trajet.
                </p>
              </div>
              <FamilyTripShare onChange={setFamilyChoice} onOpenFamily={onOpenFamily} />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleStartLiveTracking}
                  disabled={!selectedOrigin || !selectedDest}
                  className="py-3 rounded-2xl bg-[#D4AF37] disabled:opacity-40 disabled:cursor-not-allowed text-black font-serif font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                >
                  <Play className="w-4 h-4 fill-black" />
                  <span>Suivre mon trajet</span>
                </button>
                <button
                  type="button"
                  onClick={handleViewOnMap}
                  disabled={!selectedOrigin || !selectedDest}
                  className="py-3 rounded-2xl bg-[#171513] light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] disabled:opacity-40 disabled:cursor-not-allowed text-gray-200 light:text-[#171513] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <Route className="w-4 h-4 text-[#D4AF37]" />
                  <span>Voir sur la carte</span>
                </button>
              </div>
            </div>
          )}

          {/* GUEST SIGN-IN BANNER (If not authenticated) */}
          {!isAuthenticated && (
            <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#171513] dark:text-white block">
                  Mode Invité Actif
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">
                  Connectez-vous pour enregistrer vos trajets et sauvegarder vos lieux favoris.
                </span>
              </div>
              <button
                onClick={signInWithGoogle}
                className="px-3.5 py-2 rounded-xl bg-[#D4AF37] text-black font-bold text-xs shrink-0 active:scale-95"
              >
                Connexion
              </button>
            </div>
          )}

          </div>
        </div>
      )}

      {/* TAB 2: FAVORIS (Maison, Travail, École, etc.) */}
      {activeTab === 'favorites' && (
        <div className="px-2.5 sm:px-4 py-3 space-y-5 w-full">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-[#171513] dark:text-white">Lieux Favoris</h3>
              <p className="text-[11px] text-gray-400">Raccourcis pour planifier vos déplacements quotidiens.</p>
            </div>
            <button
              onClick={() => setIsAddFavModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-bold text-xs flex items-center gap-1 shadow active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          {/* Favorites List */}
          {favoritePlaces.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 text-center space-y-3">
              <Bookmark className="w-8 h-8 text-gray-600 mx-auto" />
              <h4 className="text-xs font-bold text-gray-300">Aucun lieu favori enregistré</h4>
              <p className="text-[11px] text-gray-500">Ajoutez votre domicile, bureau ou école pour un accès rapide.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {favoritePlaces.filter(Boolean).map((fav, fIdx) => {
                const pt = getFavPoint(fav);
                const displayName = fav.label || fav.customName || pt?.name || 'Lieu favori';
                const addressText = pt?.name || fav.address || displayName;
                return (
                  <div
                    key={fav.id || `fav_card_${fIdx}`}
                    className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] flex items-center justify-between"
                  >
                    <div 
                      onClick={() => {
                        setSelectedDest(pt);
                        setDestQuery(pt?.name || displayName);
                        setActiveTab('plan');
                      }}
                      className="flex items-center gap-3 cursor-pointer min-w-0 flex-1"
                    >
                      <div className="w-10 h-10 rounded-2xl bg-black/50 light:bg-[#FAF7F0] border border-gray-700 flex items-center justify-center text-lg shrink-0">
                        {fav.type === 'HOME' ? '🏠' : (fav.type === 'WORK' ? '💼' : (fav.type === 'SCHOOL' ? '🎓' : '📍'))}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-black text-[#171513] dark:text-white truncate">{displayName}</h4>
                        <p className="text-[10px] text-gray-400 truncate">{addressText}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setSelectedDest(pt);
                          setDestQuery(pt?.name || displayName);
                          setActiveTab('plan');
                        }}
                        className="p-2 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37]/25 font-bold text-xs"
                        title="Utiliser comme destination"
                      >
                        <Navigation className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteFavorite(fav.id)}
                        className="p-2 rounded-xl text-gray-500 hover:text-red-400"
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Saved Routes List */}
          <div className="pt-3 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-gray-300 light:text-[#171513]">
              Trajets Enregistrés ({savedRoutes.length})
            </h3>

            {savedRoutes.length === 0 ? (
              <p className="text-[11px] text-gray-500">Aucun itinéraire enregistré pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {savedRoutes.map(route => {
                  const origName = route.origin?.name || 'Départ';
                  const dstName = route.destination?.name || 'Destination';
                  const routeTitle = route.name || `${origName} → ${dstName}`;
                  return (
                    <div
                      key={route.id}
                      className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] flex items-center justify-between"
                    >
                      <div
                        onClick={() => {
                          if (route.origin) {
                            setSelectedOrigin(route.origin);
                            setOriginQuery(origName);
                          }
                          if (route.destination) {
                            setSelectedDest(route.destination);
                            setDestQuery(dstName);
                          }
                          setActiveTab('plan');
                        }}
                        className="min-w-0 cursor-pointer flex-1 pr-2"
                      >
                        <h4 className="text-xs font-black text-[#171513] dark:text-white truncate">{routeTitle}</h4>
                        <p className="text-[10px] text-gray-500 light:text-[#57524D] mt-0.5">
                          {route.distanceKm || 0} km • {route.estimatedMinutes || 0} min • Enregistré le {route.createdAt ? new Date(route.createdAt).toLocaleDateString() : 'récemment'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            if (route.origin) {
                              setSelectedOrigin(route.origin);
                              setOriginQuery(origName);
                            }
                            if (route.destination) {
                              setSelectedDest(route.destination);
                              setDestQuery(dstName);
                            }
                            setActiveTab('plan');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-bold text-[11px]"
                        >
                          Calculer
                        </button>
                        <button
                          onClick={() => handleDeleteSavedRoute(route.id)}
                          className="p-1.5 text-gray-500 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      )}

      {/* TAB 3: HISTORIQUE DES TRAJETS */}
      {activeTab === 'history' && (
        <div className="px-2.5 sm:px-4 py-3 space-y-5 w-full">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-[#171513] dark:text-white">Historique des Trajets</h3>
              <p className="text-[11px] text-gray-400">Derniers trajets analysés ou effectués.</p>
            </div>
          </div>

          {historyTrips.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 text-center space-y-2">
              <History className="w-8 h-8 text-gray-600 mx-auto" />
              <h4 className="text-xs font-bold text-gray-300">Aucun historique disponible</h4>
              <p className="text-[11px] text-gray-500">Vos déplacements surveillés apparaîtront ici.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyTrips.map(trip => {
                const origName = trip.origin?.name || 'Départ';
                const dstName = trip.destination?.name || 'Destination';
                const origLabel = origName.split('(')[0]?.trim() || origName;
                const dstLabel = dstName.split('(')[0]?.trim() || dstName;
                return (
                  <div
                    key={trip.id}
                    onClick={() => {
                      if (trip.origin) {
                        setSelectedOrigin(trip.origin);
                        setOriginQuery(origName);
                      }
                      if (trip.destination) {
                        setSelectedDest(trip.destination);
                        setDestQuery(dstName);
                      }
                      setActiveTab('plan');
                    }}
                    className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] cursor-pointer hover:border-[#D4AF37]/40 transition-all space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#171513] dark:text-white truncate">
                        {origLabel} → {dstLabel}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        trip.status === 'ARRIVED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                        trip.status === 'CANCELLED' ? 'bg-zinc-800 text-zinc-400 border-zinc-700' :
                        'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30'
                      }`}>
                        {trip.status === 'ARRIVED' ? 'Arrivé' : (trip.status === 'CANCELLED' ? 'Annulé' : 'Actif')}
                      </span>
                    </div>

                  <div className="flex items-center justify-between text-[10px] text-gray-500 light:text-[#57524D]">
                    <span>{trip.distanceKm} km • ~{trip.estimatedMinutes} min</span>
                    <span>{formatTimeAgo(trip.startedAt)}</span>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: AJOUTER UN LIEU FAVORIS */}
      {isAddFavModalOpen && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-3xl p-5 space-y-4 shadow-2xl animate-bottom-sheet">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">
                Nouveau Lieu Favori
              </h3>
              <button onClick={() => setIsAddFavModalOpen(false)} className="text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Type selector */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'HOME', label: 'Maison', icon: '🏠' },
                { id: 'WORK', label: 'Travail', icon: '💼' },
                { id: 'SCHOOL', label: 'École', icon: '🎓' },
                { id: 'OTHER', label: 'Autre', icon: '📍' }
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setNewFavType(t.id as any)}
                  className={`py-2 rounded-2xl text-xs font-bold flex flex-col items-center gap-1 border transition-all cursor-pointer ${
                    newFavType === t.id 
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black' 
                      : 'bg-black/40 light:bg-[#FAF7F0] text-gray-300 light:text-[#171513] border-gray-800 light:border-[#E5E0D5]'
                  }`}
                >
                  <span className="text-base">{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Label input */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase">Nom du lieu</label>
              <input
                type="text"
                value={newFavLabel}
                onChange={e => setNewFavLabel(e.target.value)}
                placeholder="Ex: Mon Domicile, Bureau Plateau..."
                className="w-full px-3 py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Address input */}
            <div className="space-y-1 relative">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold text-gray-400 light:text-[#57524D] uppercase">Quartier ou Adresse</label>
                <button
                  type="button"
                  onClick={() => setMapPickerTarget('fav')}
                  className="text-[10px] text-[#D4AF37] font-bold hover:underline flex items-center gap-0.5"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Sur la carte</span>
                </button>
              </div>
              <input
                type="text"
                value={newFavAddress}
                onChange={e => {
                  setNewFavAddress(e.target.value);
                  setSelectedFavPoint(null);
                  setShowFavDropdown(true);
                }}
                onFocus={() => setShowFavDropdown(true)}
                placeholder="Ex: Cocody Angré 8ème Tranche..."
                className="w-full px-3 py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:outline-none focus:border-[#D4AF37]"
              />
              {newFavAddress.trim().length > 0 && !selectedFavPoint && (
                favResults.length > 0 ? (
                  <p className="text-[11px] font-bold text-amber-400 light:text-amber-700">
                    Choisissez un lieu dans la liste
                  </p>
                ) : !isSearchingFav ? (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-amber-400 light:text-amber-700">
                    <span>Lieu introuvable, précisez le nom ou placez le point sur la carte</span>
                    <button
                      type="button"
                      onClick={() => setMapPickerTarget('fav')}
                      className="shrink-0 font-bold underline text-[#D4AF37]"
                    >
                      Placer sur la carte
                    </button>
                  </div>
                ) : null
              )}
              {showFavDropdown && favResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] rounded-2xl shadow-2xl max-h-40 overflow-y-auto">
                  {favResults.map((pt, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setSelectedFavPoint(pt);
                        setNewFavAddress(pt.name);
                        setShowFavDropdown(false);
                      }}
                      className="px-3 py-2 text-xs text-gray-200 light:text-[#171513] hover:bg-[#D4AF37]/15 cursor-pointer border-b border-gray-800/40 last:border-0 flex items-center justify-between"
                    >
                      <div className="truncate">
                        <span className="font-bold">{pt.name}</span>
                        {pt.district && <span className="text-[10px] text-gray-400 block">{pt.district}, {pt.city}</span>}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 flex gap-2">
              <button
                onClick={() => setIsAddFavModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5E0D5] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={handleAddFavoritePlace}
                disabled={!selectedFavPoint}
                className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] disabled:opacity-50 text-black text-xs font-bold cursor-pointer shadow"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SÉLECTEUR SUR CARTE (Départ / Destination / Favori) */}
      <LocationMapPickerModal
        isOpen={mapPickerTarget !== null}
        selectedCity={effectiveCity}
        initialLocation={
          mapPickerTarget === 'origin' && (selectedOrigin || currentGpsPoint)
            ? {
                city: (selectedOrigin || currentGpsPoint)!.city,
                district: (selectedOrigin || currentGpsPoint)!.district || '',
                addressName: (selectedOrigin || currentGpsPoint)!.name,
                latitude: (selectedOrigin || currentGpsPoint)!.lat,
                longitude: (selectedOrigin || currentGpsPoint)!.lng,
                isGpsConfirmed: Boolean((selectedOrigin || currentGpsPoint)!.isGpsPosition)
              }
            : mapPickerTarget === 'dest' && (selectedDest || currentGpsPoint)
            ? {
                city: (selectedDest || currentGpsPoint)!.city,
                district: (selectedDest || currentGpsPoint)!.district || '',
                addressName: selectedDest?.name || destQuery.trim() || effectiveCity.name,
                latitude: (selectedDest || currentGpsPoint)!.lat,
                longitude: (selectedDest || currentGpsPoint)!.lng,
                isGpsConfirmed: false
              }
            : currentGpsPoint
            ? {
                city: currentGpsPoint.city,
                district: currentGpsPoint.district || '',
                addressName: currentGpsPoint.name,
                latitude: currentGpsPoint.lat,
                longitude: currentGpsPoint.lng,
                isGpsConfirmed: true
              }
            : null
        }
        onClose={() => setMapPickerTarget(null)}
        onConfirm={(loc: CitizenPublicationLocation) => {
          const lat = loc.latitude ?? loc.lat ?? effectiveCity.lat;
          const lng = loc.longitude ?? loc.lng ?? effectiveCity.lng;
          const name = loc.addressName || loc.district || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
          const pt: GeographicPoint = {
            name,
            city: loc.city || effectiveCity.name,
            district: loc.district || loc.city || effectiveCity.name,
            lat,
            lng,
            isGpsPosition: Boolean(loc.isGpsConfirmed)
          };
          if (mapPickerTarget === 'origin') {
            setSelectedOrigin(pt);
            setOriginQuery(pt.name);
            setShowOriginDropdown(false);
          } else if (mapPickerTarget === 'dest') {
            setSelectedDest(pt);
            setDestQuery(pt.name);
            setShowDestDropdown(false);
          } else if (mapPickerTarget === 'fav') {
            setSelectedFavPoint(pt);
            setNewFavAddress(pt.name);
            setShowFavDropdown(false);
          }
          setMapPickerTarget(null);
        }}
      />

      {arrivalPrompt && activeTrip && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-lg px-4 pb-6" role="dialog" aria-modal="true" aria-labelledby="arrival-title" data-testid="arrival-prompt">
          <div className="w-full max-w-sm rounded-3xl bg-[#0A0A0A] light:bg-white border border-[#D4AF37]/60 p-5 space-y-3 shadow-2xl">
            <h3 id="arrival-title" className="text-base font-black text-white light:text-[#171513]">🏁 Tu es arrivé(e) ?</h3>
            <p className="text-xs text-gray-300 light:text-[#44403C]">
              Tu es à moins de 100 m de {(activeTrip.destination?.name || 'ta destination').split('(')[0].trim()}.
              {FamilyTripAlertService.getActiveTripId() ? ' Si tu confirmes, tes proches sont prévenus que tu es bien arrivé(e).' : ''}
            </p>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => handleStopLiveTracking('ARRIVED')} className="flex-1 min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs">Oui, je suis arrivé(e)</button>
              <button type="button" onClick={() => setArrivalPrompt(false)} className="flex-1 min-h-[44px] rounded-2xl border border-gray-600 text-gray-200 light:text-[#171513] font-bold text-xs">Pas encore</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
