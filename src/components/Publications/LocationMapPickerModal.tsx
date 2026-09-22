import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, Navigation, Check, X, AlertTriangle } from 'lucide-react';
import { CityPreset, CitizenPublicationLocation } from '../../types';

interface LocationMapPickerModalProps {
  isOpen: boolean;
  selectedCity: CityPreset;
  initialLocation?: CitizenPublicationLocation | null;
  onClose: () => void;
  onConfirm: (location: CitizenPublicationLocation) => void;
}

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

  const initialLat = initialLocation?.latitude ?? initialLocation?.lat ?? selectedCity.lat;
  const initialLng = initialLocation?.longitude ?? initialLocation?.lng ?? selectedCity.lng;
  const initialLabel = initialLocation?.addressName || initialLocation?.district || selectedCity.districts?.[0] || selectedCity.name;

  const [currentLat, setCurrentLat] = useState<number>(initialLat);
  const [currentLng, setCurrentLng] = useState<number>(initialLng);
  const [customLabel, setCustomLabel] = useState<string>(initialLabel);
  const [isGpsLoading, setIsGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isGpsConfirmed, setIsGpsConfirmed] = useState<boolean>(
    initialLocation?.isGpsConfirmed ?? false
  );

  // Synchronisation lors de l'ouverture
  useEffect(() => {
    if (isOpen) {
      const lat = initialLocation?.latitude ?? initialLocation?.lat ?? selectedCity.lat;
      const lng = initialLocation?.longitude ?? initialLocation?.lng ?? selectedCity.lng;
      const label = initialLocation?.addressName || initialLocation?.district || selectedCity.districts?.[0] || selectedCity.name;
      setCurrentLat(lat);
      setCurrentLng(lng);
      setCustomLabel(label);
      setIsGpsConfirmed(initialLocation?.isGpsConfirmed ?? false);
    }
  }, [isOpen, initialLocation, selectedCity]);

  // Initialisation et mise à jour de la carte Leaflet
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const latToUse = initialLocation?.latitude ?? initialLocation?.lat ?? currentLat;
    const lngToUse = initialLocation?.longitude ?? initialLocation?.lng ?? currentLng;
    const initialCenter: [number, number] = [latToUse, lngToUse];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 15,
      zoomControl: false
    });

    const cartoTile = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19
    });

    cartoTile.addTo(map);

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
    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setCurrentLat(pos.lat);
      setCurrentLng(pos.lng);
      setIsGpsConfirmed(false);
    });

    // Déplacement par clic sur la carte
    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      setCurrentLat(e.latlng.lat);
      setCurrentLng(e.latlng.lng);
      setIsGpsConfirmed(false);
    });

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Utiliser la géolocalisation native réelle
  const handleUseDeviceGps = () => {
    if (!navigator.geolocation) {
      setGpsError('La géolocalisation n\'est pas supportée sur cet appareil.');
      return;
    }

    setIsGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsGpsLoading(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCurrentLat(lat);
        setCurrentLng(lng);
        setIsGpsConfirmed(true);

        if (mapInstanceRef.current && markerRef.current) {
          mapInstanceRef.current.flyTo([lat, lng], 16);
          markerRef.current.setLatLng([lat, lng]);
        }
      },
      (err) => {
        setIsGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Accès GPS refusé. Vous pouvez déplacer le marqueur manuellement sur la carte.');
        } else {
          setGpsError('Signal GPS introuvable. Veuillez pointer votre position sur la carte.');
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleConfirmLocation = () => {
    const loc: CitizenPublicationLocation = {
      lat: currentLat,
      lng: currentLng,
      latitude: currentLat,
      longitude: currentLng,
      city: selectedCity.name,
      district: customLabel || selectedCity.districts?.[0] || selectedCity.name,
      zone: customLabel || selectedCity.name,
      addressName: customLabel || `Position (${currentLat.toFixed(4)}, ${currentLng.toFixed(4)})`,
      isGpsConfirmed
    };
    onConfirm(loc);
    onClose();
  };

  return (
    <div 
      id="location-map-picker-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#0F0F0F] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-bottom-sheet">
        
        {/* Header */}
        <div className="p-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
              <MapPin className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white light:text-[#171513]">
                Choisir sur la carte
              </h3>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
                Touchez la carte ou déplacez le repère pour pointer le lieu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message d'erreur GPS */}
        {gpsError && (
          <div className="mx-3.5 mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 light:text-amber-800 text-[11px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            <span className="flex-1">{gpsError}</span>
          </div>
        )}

        {/* Conteneur Carte Leaflet */}
        <div className="relative flex-1 min-h-[260px] bg-black">
          <div ref={mapContainerRef} className="w-full h-full min-h-[260px]" />
          
          {/* Bouton flottant GPS */}
          <button
            type="button"
            onClick={handleUseDeviceGps}
            disabled={isGpsLoading}
            className="absolute bottom-3 right-3 z-[400] px-3 py-2 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37] text-white light:text-[#171513] text-xs font-bold shadow-lg flex items-center gap-1.5 active:scale-95 transition-all min-h-[44px]"
          >
            <Navigation className={`w-4 h-4 text-[#D4AF37] ${isGpsLoading ? 'animate-spin' : ''}`} />
            <span>{isGpsLoading ? 'Recherche GPS...' : 'Ma position GPS'}</span>
          </button>
        </div>

        {/* Panneau de validation des coordonnées */}
        <div className="p-3.5 border-t border-gray-800 light:border-[#E5E0D5] bg-[#0A0A0A] light:bg-[#FAF7F0] space-y-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-gray-400 light:text-[#6B6661]">Coordonnées GPS réelles :</span>
            <span className="font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
              {currentLat.toFixed(5)}, {currentLng.toFixed(5)}
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase text-gray-400 light:text-[#6B6661]">
              Nom du lieu / Repère (ex: Carrefour, Rue, Établissement)
            </label>
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Ex: Carrefour Duncan, Boulevard Latrille..."
              className="w-full p-2.5 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
            />
          </div>

          {/* Boutons d'action */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-4 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] font-bold text-xs flex items-center justify-center min-h-[44px]"
            >
              Annuler
            </button>

            <button
              type="button"
              onClick={handleConfirmLocation}
              className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-98 transition-all min-h-[44px]"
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
