import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { MapPin, Navigation, Check, X, AlertTriangle, Search, Sparkles, Loader2, ChevronRight } from 'lucide-react';
import { CityPreset, CitizenPublicationLocation, GeographicPoint } from '../../types';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';

interface LocationMapPickerModalProps {
  isOpen: boolean;
  selectedCity: CityPreset;
  initialLocation?: CitizenPublicationLocation | null;
  onClose: () => void;
  onConfirm: (location: CitizenPublicationLocation) => void;
}

const POPULAR_SUGGESTIONS = [
  'Carrefour Duncan',
  'Riviera Palmeraie',
  'Cocody Angré',
  'CHU de Cocody',
  'Boulevard Mitterrand'
];

export const LocationMapPickerModal: React.FC<LocationMapPickerModalProps> = ({
  isOpen,
  selectedCity,
  initialLocation,
  onClose,
  onConfirm
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Tab state: 'gps' (default) or 'search'
  const [activeTab, setActiveTab] = useState<'gps' | 'search'>('gps');

  // Coordonnées et étiquettes actuelles
  const initialLatRaw = initialLocation?.latitude ?? initialLocation?.lat;
  const initialLngRaw = initialLocation?.longitude ?? initialLocation?.lng;
  const initialLat = (typeof initialLatRaw === 'number' && initialLatRaw !== 0) ? initialLatRaw : selectedCity.lat;
  const initialLng = (typeof initialLngRaw === 'number' && initialLngRaw !== 0) ? initialLngRaw : selectedCity.lng;
  const initialLabel = initialLocation?.addressName || initialLocation?.district || selectedCity.districts?.[0] || selectedCity.name;

  const [currentLat, setCurrentLat] = useState<number>(initialLat);
  const [currentLng, setCurrentLng] = useState<number>(initialLng);
  const [customLabel, setCustomLabel] = useState<string>(initialLabel);
  const [isGpsLoading, setIsGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isGpsConfirmed, setIsGpsConfirmed] = useState<boolean>(
    initialLocation?.isGpsConfirmed ?? false
  );

  // Recherche intégrée
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeographicPoint[]>([]);
  const [isSearchingAsync, setIsSearchingAsync] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const debounceTimerRef = useRef<any>(null);

  // Focus recherche si l'onglet change
  useEffect(() => {
    if (activeTab === 'search') {
      const initial = GeographicSearchService.searchPlaces(searchQuery, selectedCity);
      setSearchResults(initial);
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [activeTab, selectedCity]);

  // Synchronisation à l'ouverture du modal
  useEffect(() => {
    if (isOpen) {
      setActiveTab('gps');
      const latRaw = initialLocation?.latitude ?? initialLocation?.lat;
      const lngRaw = initialLocation?.longitude ?? initialLocation?.lng;
      const lat = (typeof latRaw === 'number' && latRaw !== 0) ? latRaw : selectedCity.lat;
      const lng = (typeof lngRaw === 'number' && lngRaw !== 0) ? lngRaw : selectedCity.lng;
      const label = initialLocation?.addressName || initialLocation?.district || selectedCity.districts?.[0] || selectedCity.name;
      
      setCurrentLat(lat);
      setCurrentLng(lng);
      setCustomLabel(label);
      setIsGpsConfirmed(initialLocation?.isGpsConfirmed ?? false);
      setGpsError(null);
      setSearchQuery('');
    }
  }, [isOpen, initialLocation, selectedCity]);

  // Déplacement fluide de la carte et du marqueur vers de nouvelles coordonnées
  const updateMapPosition = useCallback((lat: number, lng: number, label?: string, isGps = false) => {
    setCurrentLat(lat);
    setCurrentLng(lng);
    setIsGpsConfirmed(isGps);
    if (label) {
      setCustomLabel(label);
    }

    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.flyTo([lat, lng], 16, { animate: true });
      markerRef.current.setLatLng([lat, lng]);
    }
  }, []);

  // Recherche interactive avec recherche locale immédiate + Nominatim différé (800ms)
  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);

    // Recherche locale synchrone immédiate
    const local = GeographicSearchService.searchPlaces(val, selectedCity);
    setSearchResults(local);

    // Annuler le timer précédent
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    // Nominatim uniquement après 800ms de pause dans la frappe
    if (val.trim().length >= 3 && typeof navigator !== 'undefined' && navigator.onLine) {
      setIsSearchingAsync(true);
      debounceTimerRef.current = setTimeout(async () => {
        try {
          const asyncResults = await GeographicSearchService.searchPlacesAsync(val, selectedCity);
          setSearchResults(asyncResults);
        } catch (err) {
          // Conserver les résultats locaux en cas d'erreur réseau
        } finally {
          setIsSearchingAsync(false);
        }
      }, 800);
    } else {
      setIsSearchingAsync(false);
    }
  };

  // Soumission manuelle de recherche (ENTER) -> exécution immédiate
  const handleSearchSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    setIsSearchingAsync(true);
    try {
      const asyncResults = await GeographicSearchService.searchPlacesAsync(searchQuery, selectedCity);
      setSearchResults(asyncResults);
      if (asyncResults.length > 0) {
        handleSelectPoint(asyncResults[0]);
      }
    } catch {
      // Ignorer
    } finally {
      setIsSearchingAsync(false);
    }
  };

  const handleSelectPoint = (point: GeographicPoint) => {
    const lat = point.lat;
    const lng = point.lng;
    const label = point.name || point.district || selectedCity.name;
    updateMapPosition(lat, lng, label, Boolean(point.isGpsPosition));
  };

  // Initialisation et mise à jour de la carte Leaflet
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const latToUse = (typeof currentLat === 'number' && currentLat !== 0) ? currentLat : selectedCity.lat;
    const lngToUse = (typeof currentLng === 'number' && currentLng !== 0) ? currentLng : selectedCity.lng;
    const initialCenter: [number, number] = [latToUse, lngToUse];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 15,
      zoomControl: false
    });

    const osmTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    });

    osmTile.addTo(map);

    // Marqueur interactif personnalisé
    const markerIcon = L.divIcon({
      html: `
        <div style="
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #D4AF37;
          border: 3px solid #000000;
          box-shadow: 0 0 20px rgba(212, 175, 55, 0.8);
          color: #000000;
          font-weight: 900;
          font-size: 18px;
        ">
          📍
        </div>
      `,
      className: 'location-picker-marker',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });

    const marker = L.marker(initialCenter, {
      icon: markerIcon,
      draggable: true
    }).addTo(map);

    markerRef.current = marker;
    mapInstanceRef.current = map;

    // Déplacement par drag du marqueur
    marker.on('dragend', async () => {
      const pos = marker.getLatLng();
      setCurrentLat(pos.lat);
      setCurrentLng(pos.lng);
      setIsGpsConfirmed(false);
      const detected = await GeographicSearchService.reverseGeocode(pos.lat, pos.lng, selectedCity);
      setCustomLabel(detected);
    });

    // Déplacement par clic sur la carte
    map.on('click', async (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      setCurrentLat(e.latlng.lat);
      setCurrentLng(e.latlng.lng);
      setIsGpsConfirmed(false);
      const detected = await GeographicSearchService.reverseGeocode(e.latlng.lat, e.latlng.lng, selectedCity);
      setCustomLabel(detected);
    });

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(timer);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [isOpen]);

  // Recalcul de la taille de la carte lors des changements d'onglet
  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 100);
    }
  }, [activeTab]);

  if (!isOpen) return null;

  // Utiliser la géolocalisation native réelle
  const handleUseDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('La géolocalisation n\'est pas supportée sur cet appareil.');
      return;
    }

    setIsGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setIsGpsLoading(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const detectedName = await GeographicSearchService.reverseGeocode(lat, lng, selectedCity);
        updateMapPosition(lat, lng, detectedName, true);
      },
      (err) => {
        setIsGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Accès GPS refusé. Vous pouvez chercher un lieu ou pointer la carte manuellement.');
        } else {
          setGpsError('Signal GPS introuvable. Veuillez chercher un lieu ou pointer la carte.');
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Confirmation finale de position avec résolution du quartier et garantie de coordonnées non nulles
  const handleConfirmLocation = () => {
    // 1. Déterminer les lat/lng valides
    const lat = (typeof currentLat === 'number' && currentLat !== 0) ? currentLat : selectedCity.lat;
    const lng = (typeof currentLng === 'number' && currentLng !== 0) ? currentLng : selectedCity.lng;

    // 2. Résolution du quartier / zone via la base locale et TerritoryRegistryRepository
    const territoryNode = TerritoryRegistryRepository.getTerritoryForCoordinates(lat, lng);
    const resolvedDistrict = customLabel || territoryNode?.displayName || selectedCity.districts?.[0] || selectedCity.name;
    const resolvedZone = territoryNode?.displayName || selectedCity.name;
    const addressName = customLabel || `Position (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    const loc: CitizenPublicationLocation = {
      lat,
      lng,
      latitude: lat,
      longitude: lng,
      city: selectedCity.name,
      district: resolvedDistrict,
      zone: resolvedZone,
      addressName,
      isGpsConfirmed
    };

    onConfirm(loc);
    onClose();
  };

  return (
    <div 
      id="location-map-picker-modal"
      data-desktop-overlay="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="w-full max-w-lg afrisos-modal-container overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-bottom-sheet bg-[#0F0F12] border border-gray-800 rounded-3xl">
        
        {/* Header */}
        <div className="p-3.5 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
              <MapPin className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                Choisir la position du signalement
              </h3>
              <p className="text-[10px] text-gray-400">
                {selectedCity.name} · Sélection sur carte ou recherche
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2 ONGLETS : Ma position (GPS) & Rechercher */}
        <div className="grid grid-cols-2 p-1.5 bg-black/40 border-b border-gray-800 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('gps')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] ${
              activeTab === 'gps'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'bg-transparent text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>📍 Ma position (GPS)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] ${
              activeTab === 'search'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'bg-transparent text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>🔎 Rechercher</span>
          </button>
        </div>

        {/* CONTENU ONGLET GPS */}
        {activeTab === 'gps' && (
          <div className="p-3 bg-black/20 space-y-2 border-b border-gray-800">
            <button
              type="button"
              onClick={handleUseDeviceGps}
              disabled={isGpsLoading}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all cursor-pointer min-h-[44px]"
            >
              <Navigation className={`w-4 h-4 text-black ${isGpsLoading ? "animate-spin" : ""}`} />
              <span>{isGpsLoading ? "Géolocalisation en cours..." : "📍 Choisir ma position (GPS actuel)"}</span>
            </button>

            {gpsError && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span className="truncate">{gpsError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('search')}
                  className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-bold whitespace-nowrap hover:bg-[#D4AF37] hover:text-black transition-all"
                >
                  Rechercher par nom →
                </button>
              </div>
            )}
          </div>
        )}

        {/* CONTENU ONGLET RECHERCHER */}
        {activeTab === 'search' && (
          <div className="p-3 bg-black/30 border-b border-gray-800 space-y-2 max-h-[200px] overflow-y-auto">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={handleSearchInputChange}
                placeholder="Ex: Carrefour Duncan, Riviera Palmeraie..."
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/50 border border-gray-700 text-xs font-semibold text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none transition-all shadow-sm"
              />
              {isSearchingAsync ? (
                <Loader2 className="absolute right-3.5 w-4 h-4 text-[#D4AF37] animate-spin" />
              ) : searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults(GeographicSearchService.searchPlaces('', selectedCity));
                  }}
                  className="absolute right-2 p-1.5 text-gray-400 hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </form>

            {/* Repères rapides */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <span className="text-[10px] text-gray-400 font-mono shrink-0 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D4AF37]" /> Repères :
              </span>
              {POPULAR_SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    setSearchQuery(sug);
                    const local = GeographicSearchService.searchPlaces(sug, selectedCity);
                    setSearchResults(local);
                    if (local.length > 0) {
                      handleSelectPoint(local[0]);
                    }
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 transition-all border ${
                    searchQuery.toLowerCase() === sug.toLowerCase()
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-white/5 text-gray-300 border-gray-800 hover:border-[#D4AF37]/50'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>

            {/* Liste des résultats de recherche */}
            <div className="space-y-1 max-h-[110px] overflow-y-auto divide-y divide-gray-800/50">
              {searchResults.length === 0 ? (
                <p className="text-[10px] text-gray-400 py-2 text-center">Aucun lieu correspondant. Vous pouvez pointer sur la carte.</p>
              ) : (
                searchResults.slice(0, 5).map((item, idx) => (
                  <button
                    key={`${item.name}-${item.lat}-${item.lng}-${idx}`}
                    type="button"
                    onClick={() => handleSelectPoint(item)}
                    className="w-full p-2 rounded-xl bg-transparent hover:bg-[#D4AF37]/15 border border-transparent hover:border-[#D4AF37]/30 transition-all flex items-center justify-between gap-2 text-left group min-h-[36px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.name}</div>
                        <div className="text-[9px] text-gray-400 truncate">{item.district || item.city}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* CONTENEUR CARTE LEAFLET (Toujours visible et interactif) */}
        <div className="relative flex-1 min-h-[240px] bg-black">
          <div ref={mapContainerRef} className="w-full h-full min-h-[240px]" />
          
          <button
            type="button"
            onClick={handleUseDeviceGps}
            disabled={isGpsLoading}
            className="absolute bottom-3 right-3 z-[400] px-3 py-2 rounded-2xl bg-[#0A0A0A] border border-[#D4AF37] text-white text-xs font-bold shadow-xl flex items-center gap-2 active:scale-95 transition-all min-h-[40px]"
          >
            <Navigation className={`w-4 h-4 text-[#D4AF37] ${isGpsLoading ? 'animate-spin' : ''}`} />
            <span>{isGpsLoading ? 'Recherche GPS...' : 'Ma position GPS'}</span>
          </button>
        </div>

        {/* PIED DE MODAL ET FORMULAIRE DES COORDONNÉES */}
        <div className="p-3.5 border-t border-gray-800 bg-[#0A0A0A] space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-gray-400">Coordonnées GPS retenues :</span>
            <span className="font-mono font-bold text-[#D4AF37]">
              {currentLat.toFixed(5)}, {currentLng.toFixed(5)}
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase text-gray-400">
              Nom du lieu / Repère (ex: Carrefour, Rue, Quartier)
            </label>
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Ex: Carrefour Duncan, Boulevard Latrille..."
              className="w-full p-2.5 rounded-xl bg-black/40 border border-gray-800 text-xs text-white focus:border-[#D4AF37] outline-none shadow-sm"
            />
          </div>

          {/* Boutons d'action */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-4 rounded-2xl bg-white/5 border border-gray-700 text-white font-bold text-xs flex items-center justify-center min-h-[44px] transition-all active:scale-95 cursor-pointer"
            >
              Annuler
            </button>

            <button
              type="button"
              onClick={handleConfirmLocation}
              className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-98 transition-all min-h-[44px] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Valider la position</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
