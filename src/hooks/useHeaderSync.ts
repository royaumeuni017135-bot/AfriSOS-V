import { useState, useEffect, useRef, useMemo } from 'react';
import { IVORIAN_COMMUNES_AND_CITIES } from '../data/locations';
import { OFFICIAL_COMMUNES_LIST } from '../data/officialCommunes';
import { AlertRepository } from '../repositories/AlertRepository';
import { IncidentRepository } from '../repositories/IncidentRepository';
import { isIncidentExpired } from '../services/IncidentExpirationService';
import { Alert } from '../types';
import { TerritoryRegistryRepository, TerritoryHierarchyChain } from '../repositories/TerritoryRegistryRepository';

interface WeatherInfo {
  temp: number;
  weathercode: number;
  icon: string;
  label: string;
  isStale?: boolean;
}

export interface HeaderSyncData {
  // Localisation
  locationStatus: 'INITIALIZING' | 'LOCATING' | 'AVAILABLE' | 'DENIED' | 'UNAVAILABLE' | 'UNIDENTIFIED' | 'TIMEOUT' | 'ERROR';
  locationText: string;
  coords: { latitude: number; longitude: number } | null;
  detectedCommune: string | null;
  detectedMetropole: string | null;
  territoryChain: TerritoryHierarchyChain | null;

  // Météo
  weatherStatus: 'LOADING' | 'AVAILABLE' | 'UNAVAILABLE';
  weatherText: string;
  weatherData: WeatherInfo | null;

  // Heure locale
  localTimeStr: string;

  // Alertes
  alertsStatus: 'LOADING' | 'AVAILABLE' | 'UNAVAILABLE';
  alertsText: string;
  activeAlertsCount: number;
  criticalAlertsCount: number;
}

// Formule Haversine pour calculer la distance en km
function calculateHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Rayon de la Terre en km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Convertisseur de code météo Open-Meteo vers icône & libellé
function getWeatherLabelAndIcon(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: '☀️', label: 'Ensoleillé' };
  if (code === 1 || code === 2) return { icon: '🌤️', label: 'Partiellement ensoleillé' };
  if (code === 3) return { icon: '☁️', label: 'Nuageux' };
  if (code === 45 || code === 48) return { icon: '🌫️', label: 'Brume' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', label: 'Bruine' };
  if (code >= 61 && code <= 67) return { icon: '🌧️', label: 'Pluie' };
  if (code >= 80 && code <= 82) return { icon: '🌧️', label: 'Averses' };
  if (code >= 95) return { icon: '⚡', label: 'Orage' };
  return { icon: '🌤️', label: 'Météo calme' };
}

export function useHeaderSync(): HeaderSyncData {
  // 1. États Géolocalisation
  const [locationStatus, setLocationStatus] = useState<HeaderSyncData['locationStatus']>('INITIALIZING');
  const [locationText, setLocationText] = useState<string>('Localisation en cours…');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [detectedCommune, setDetectedCommune] = useState<string | null>(null);
  const [detectedMetropole, setDetectedMetropole] = useState<string | null>(null);
  const [territoryChain, setTerritoryChain] = useState<TerritoryHierarchyChain | null>(null);

  // 2. États Météo
  const [weatherStatus, setWeatherStatus] = useState<HeaderSyncData['weatherStatus']>('LOADING');
  const [weatherText, setWeatherText] = useState<string>('Météo indisponible');
  const [weatherData, setWeatherData] = useState<WeatherInfo | null>(null);

  // Cache météo
  const lastFetchedCoordsRef = useRef<{ lat: number; lng: number; time: number } | null>(null);

  // 3. État Heure Locale
  const [localTimeStr, setLocalTimeStr] = useState<string>(() => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });

  // 4. États Alertes
  const [alertsStatus, setAlertsStatus] = useState<HeaderSyncData['alertsStatus']>('LOADING');
  const [alertsText, setAlertsText] = useState<string>('État des alertes indisponible');
  const [activeAlertsCount, setActiveAlertsCount] = useState<number>(0);
  const [criticalAlertsCount, setCriticalAlertsCount] = useState<number>(0);

  // =========================================================================
  // A. HEURE LOCALE SANS RECHARGEMENT (Mise à jour chaque seconde)
  // =========================================================================
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const nextTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLocalTimeStr(prev => (prev !== nextTime ? nextTime : prev));
    };

    updateTime();
    const interval = setInterval(updateTime, 10000);

    return () => clearInterval(interval);
  }, []);

  // =========================================================================
  // B. ÉTAT RÉEL DES ALERTES (Synchronisé depuis AlertRepository)
  // =========================================================================
  useEffect(() => {
    let isMounted = true;

    const updateAlertsSummary = (alertsList: Alert[]) => {
      if (!isMounted) return;
      try {
        const nowMs = Date.now();
        const activeList = (alertsList || []).filter((a) => {
          if (a.simulation) return false;
          if (a.status === 'RESOLVED' || a.status === 'EXPIRED' || a.status === 'CANCELLED') return false;
          if (a.expiresAt) {
            const expMs = new Date(a.expiresAt).getTime();
            if (!isNaN(expMs) && expMs <= nowMs) return false;
          }
          return a.status === 'ACTIVE' || a.status === 'PENDING_REVIEW';
        });

        const criticalList = activeList.filter(
          (a) => a.severity === 'critique' || a.severity === 'eleve'
        );

        // Deduplicate: find incident IDs that are already covered by active alerts
        const coveredIncidentIds = new Set<string>();
        activeList.forEach(a => {
          if (Array.isArray(a.sourceEventIds)) {
            a.sourceEventIds.forEach(id => coveredIncidentIds.add(id));
          }
        });

        let criticalIncidentsCount = 0;
        try {
          const activeIncidents = IncidentRepository.getActive();
          criticalIncidentsCount = activeIncidents.filter(inc => {
            if (isIncidentExpired(inc)) return false;
            if (coveredIncidentIds.has(inc.id)) return false;
            return inc.severity === 'critique' || inc.type === 'incendie' || (inc.confirmationsCount || 0) >= 3;
          }).length;
        } catch {
          // ignore
        }

        const totalCritical = criticalList.length + criticalIncidentsCount;
        setActiveAlertsCount(activeList.length);
        setCriticalAlertsCount(totalCritical);
        setAlertsStatus('AVAILABLE');

        if (activeList.length === 0 && criticalIncidentsCount === 0) {
          setAlertsText('Aucune alerte majeure');
        } else if (totalCritical > 0) {
          setAlertsText(
            `${totalCritical} alerte${totalCritical > 1 ? 's' : ''} critique${totalCritical > 1 ? 's' : ''} à proximité`
          );
        } else {
          setAlertsText(
            `${activeList.length} alerte${activeList.length > 1 ? 's' : ''} active${activeList.length > 1 ? 's' : ''} à proximité`
          );
        }
      } catch (err) {
        if (isMounted) {
          setAlertsStatus('UNAVAILABLE');
          setAlertsText('État des alertes indisponible');
        }
      }
    };

    // Premier chargement
    try {
      const initialAlerts = AlertRepository.getAll();
      updateAlertsSummary(initialAlerts);
    } catch {
      setAlertsStatus('UNAVAILABLE');
      setAlertsText('État des alertes indisponible');
    }

    // Abonnement en temps réel
    const unsubscribe = AlertRepository.subscribeToAlerts((updatedAlerts) => {
      updateAlertsSummary(updatedAlerts);
    });

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Helper pour appliquer le nom de commune et de métropole résolus
  const applyResolvedTerritory = (communeName: string, defaultMetro?: string) => {
    const chain = TerritoryRegistryRepository.getHierarchyChain(communeName);
    setTerritoryChain(chain);

    const comm = chain.targetNode ? chain.targetNode.displayName : communeName;
    let metro: string | null = null;

    if (chain.department) {
      metro = chain.department.displayName.replace(/^Département d'|^Département de /i, '');
    } else if (chain.region) {
      metro = chain.region.displayName.replace(/^Région du |^Région de /i, '');
    } else if (defaultMetro) {
      metro = defaultMetro;
    }

    setDetectedCommune(comm);
    setDetectedMetropole(metro);
    setLocationStatus('AVAILABLE');
    setLocationText(metro ? `📍 ${comm} · ${metro}` : `📍 ${comm}`);
  };

  // =========================================================================
  // C. RESOLUTION DE LA COMMUNE À PARTIR DES COORDONNÉES GPS RÉELLES
  // =========================================================================
  const resolveCommuneFromCoords = async (lat: number, lng: number) => {
    // 1. Recherche par proximité dans le référentiel territorial local
    const candidates = IVORIAN_COMMUNES_AND_CITIES.filter((c) => c.category !== 'metro');

    let closestCandidate: (typeof candidates)[0] | null = null;
    let minDistance = Infinity;

    for (const cand of candidates) {
      if (cand.lat && cand.lng) {
        const dist = calculateHaversineKm(lat, lng, cand.lat, cand.lng);
        if (dist < minDistance) {
          minDistance = dist;
          closestCandidate = cand;
        }
      }
    }

    // Si la distance est inférieure ou égale à 25km d'une commune de Côte d'Ivoire
    if (closestCandidate && minDistance <= 25) {
      applyResolvedTerritory(closestCandidate.name, closestCandidate.regionName || undefined);
      return;
    }

    // 2. Tenter une géolocalisation inversée Nominatim avec timeout
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      if (resp.ok) {
        const data = await resp.json();
        const address = data?.address || {};
        const rawName =
          address.suburb ||
          address.neighbourhood ||
          address.city_district ||
          address.town ||
          address.city ||
          address.municipality ||
          address.village;

        if (rawName && typeof rawName === 'string') {
          // Vérifier si rawName correspond à nos communes officielles
          const normalized = rawName.trim().toLowerCase();
          const matchedOfficial = OFFICIAL_COMMUNES_LIST.find(
            (c) => c.toLowerCase() === normalized
          );

          const finalName = matchedOfficial || rawName.trim();
          const defaultMetro = address.city || address.state || undefined;
          applyResolvedTerritory(finalName, defaultMetro);
          return;
        }
      }
    } catch {
      // Échec silencieux du reverse geocoding
    }

    // Si les coordonnées sont fournies mais qu'aucune commune fiable ne peut être déterminée
    setDetectedCommune(null);
    setDetectedMetropole(null);
    setTerritoryChain(null);
    setLocationStatus('UNIDENTIFIED');
    setLocationText('📍 Zone non identifiée');
  };

  // =========================================================================
  // D. MÉTÉO RÉELLE EN TEMPS RÉEL (Open-Meteo)
  // =========================================================================
  const fetchWeatherForCoords = async (lat: number, lng: number) => {
    const now = Date.now();
    const last = lastFetchedCoordsRef.current;

    // Gestion du cache : si déplacement < 1km et < 15 min, réutiliser la donnée sans requête réseau
    if (last) {
      const dist = calculateHaversineKm(lat, lng, last.lat, last.lng);
      const isRecent = now - last.time < 15 * 60 * 1000;
      if (dist < 1.0 && isRecent && weatherData) {
        return;
      }
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      if (!res.ok) throw new Error('Météo API indisponible');

      const data = await res.json();
      if (data && data.current_weather) {
        const temp = Math.round(data.current_weather.temperature);
        const code = data.current_weather.weathercode;
        const info = getWeatherLabelAndIcon(code);

        const newWeather: WeatherInfo = {
          temp,
          weathercode: code,
          icon: info.icon,
          label: info.label,
          isStale: false,
        };

        setWeatherData(newWeather);
        setWeatherStatus('AVAILABLE');
        setWeatherText(`${info.icon} ${temp}°C • ${info.label}`);
        lastFetchedCoordsRef.current = { lat, lng, time: now };
      } else {
        throw new Error('Données météo invalides');
      }
    } catch (err) {
      if (weatherData) {
        // En cas de coupure réseau, conserver la dernière donnée valide avec indication de fraîcheur
        setWeatherData({ ...weatherData, isStale: true });
        setWeatherStatus('AVAILABLE');
        setWeatherText(`${weatherData.icon} ${weatherData.temp}°C • ${weatherData.label} (hors-ligne)`);
      } else {
        setWeatherStatus('UNAVAILABLE');
        setWeatherText('Météo indisponible');
      }
    }
  };

  // =========================================================================
  // E. SURVEILLANCE GPS EN TEMPS RÉEL (navigator.geolocation.watchPosition)
  // =========================================================================
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setLocationStatus('UNAVAILABLE');
      setLocationText('📍 Position indisponible');
      setWeatherStatus('UNAVAILABLE');
      setWeatherText('Météo indisponible');
      return;
    }

    setLocationStatus('LOCATING');
    setLocationText('📍 Localisation en cours…');

    let watchId: number | null = null;

    const handleSuccess = (position: GeolocationPosition) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;

      if ((lat === 0 && lng === 0) || !lat || !lng) {
        setCoords(null);
        setDetectedCommune(null);
        setDetectedMetropole(null);
        setTerritoryChain(null);
        setLocationStatus('UNAVAILABLE');
        setLocationText('📍 Position indisponible');
        setWeatherStatus('UNAVAILABLE');
        setWeatherText('Météo indisponible');
        return;
      }

      setCoords(prev => {
        if (prev && Math.abs(prev.latitude - lat) < 0.0001 && Math.abs(prev.longitude - lng) < 0.0001) {
          return prev;
        }
        return { latitude: lat, longitude: lng };
      });

      // Résolution de la commune et de la météo
      resolveCommuneFromCoords(lat, lng);
      fetchWeatherForCoords(lat, lng);
    };

    const handleError = (error: GeolocationPositionError) => {
      setCoords(null);
      setDetectedCommune(null);
      setDetectedMetropole(null);
      setTerritoryChain(null);

      if (error.code === error.PERMISSION_DENIED) {
        setLocationStatus('DENIED');
        setLocationText('📍 Accès GPS refusé');
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        setLocationStatus('UNAVAILABLE');
        setLocationText('📍 GPS indisponible');
      } else if (error.code === error.TIMEOUT) {
        setLocationStatus('TIMEOUT');
        setLocationText('📍 Délai GPS dépassé');
      } else {
        setLocationStatus('ERROR');
        setLocationText('📍 Erreur de localisation');
      }
      setWeatherStatus('UNAVAILABLE');
      setWeatherText('Météo indisponible');
    };

    try {
      watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      });
    } catch (err) {
      setCoords(null);
      setDetectedCommune(null);
      setDetectedMetropole(null);
      setTerritoryChain(null);
      setLocationStatus('ERROR');
      setLocationText('📍 Position indisponible');
      setWeatherStatus('UNAVAILABLE');
      setWeatherText('Météo indisponible');
    }

    // Nettoyage impératif du watcher au démontage
    return () => {
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, []);

  return useMemo(() => ({
    locationStatus,
    locationText,
    coords,
    detectedCommune,
    detectedMetropole,
    territoryChain,
    weatherStatus,
    weatherText,
    weatherData,
    localTimeStr,
    alertsStatus,
    alertsText,
    activeAlertsCount,
    criticalAlertsCount,
  }), [
    locationStatus,
    locationText,
    coords,
    detectedCommune,
    detectedMetropole,
    territoryChain,
    weatherStatus,
    weatherText,
    weatherData,
    localTimeStr,
    alertsStatus,
    alertsText,
    activeAlertsCount,
    criticalAlertsCount,
  ]);
}
