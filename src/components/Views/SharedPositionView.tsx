import React, { useEffect, useState, useRef } from 'react';
import L from 'leaflet';
import { 
  MapPin, 
  Clock, 
  ShieldAlert, 
  AlertTriangle, 
  Calendar, 
  User, 
  ExternalLink, 
  RefreshCw, 
  Compass, 
  Crosshair, 
  CheckCircle2, 
  XCircle, 
  ArrowLeft 
} from 'lucide-react';
import { SharedLocation } from '../../types';
import { ShareLocationRepository } from '../../repositories/ShareLocationRepository';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { Lock } from 'lucide-react';

/**
 * Extraction stricte et sécurisée du shareId depuis l'URL.
 * Ne lit JAMAIS de coordonnées GPS dans l'URL.
 */
function extractShareIdFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname;
  // Format attendu : /position-partagee/{shareId} ou /position-partagee/{shareId}/
  const match = pathname.match(/^\/position-partagee(?:\/([^/?#]+))?/i);
  if (!match || !match[1]) return '';
  return decodeURIComponent(match[1]).trim();
}

/**
 * Formate une date ISO en chaîne lisible locale (fr-FR).
 */
function formatDateTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return dateStr;
  }
}

/**
 * Carte Leaflet dédiée à l'affichage de la position certifiée.
 * Reutilise le système Leaflet existant.
 * Lecture seule, ne modifie rien, centrée strictement sur lat/lng du partage.
 */
const CertifiedLocationMap: React.FC<{
  lat: number;
  lng: number;
  accuracy?: number;
  userName?: string;
}> = ({ lat, lng, accuracy, userName }) => {
  const radarSub = useSubFeature('shared_position_radar');
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Initialisation stricte sur les coordonnées certifiées
    const map = L.map(mapContainerRef.current, {
      center: [lat, lng],
      zoom: 16,
      zoomControl: true,
      scrollWheelZoom: false
    });

    mapInstanceRef.current = map;

    // Fond OpenStreetMap standard (Sans clé API requise)
    const osmTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    });

    osmTile.addTo(map);

    // Marqueur visuel or AfriSOS
    const markerIcon = L.divIcon({
      className: 'afrisos-shared-marker',
      html: `
        <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 40px; height: 40px; border-radius: 50%; background: rgba(212, 175, 55, 0.35); animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 34px; height: 34px; border-radius: 50%; background: #D4AF37; border: 3px solid #050505; box-shadow: 0 4px 14px rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; font-size: 16px;">
            📍
          </div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });

    const marker = L.marker([lat, lng], {
      icon: markerIcon,
      interactive: true
    }).addTo(map);

    // Cercle de précision GPS certifiée si disponible et valide
    if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
      L.circle([lat, lng], {
        radius: accuracy,
        color: '#D4AF37',
        fillColor: '#D4AF37',
        fillOpacity: 0.15,
        weight: 1.5
      }).addTo(map);
    }

    const popupContent = `
      <div style="font-family: sans-serif; font-size: 12px; line-height: 1.4; color: #171513; padding: 4px;">
        <div style="font-weight: 800; color: #A98720; margin-bottom: 2px;">
          Position certifiée AfriSOS
        </div>
        ${userName ? `<div style="font-weight: 600; margin-bottom: 2px;">Émetteur : ${userName}</div>` : ''}
        <div style="font-family: monospace; font-size: 11px; color: #57524D;">
          ${lat.toFixed(6)}, ${lng.toFixed(6)}
        </div>
        ${typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 ? `
          <div style="font-size: 10px; color: #857F76; margin-top: 2px;">
            Précision : ±${Math.round(accuracy)} m
          </div>
        ` : ''}
      </div>
    `;

    marker.bindPopup(popupContent);

    // Réajustement de la taille du conteneur après le rendu DOM
    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {}
    }, 250);

    return () => {
      clearTimeout(timer);
      try {
        map.remove();
      } catch {}
      mapInstanceRef.current = null;
    };
  }, [lat, lng, accuracy, userName]);

  if (!radarSub.visible) {
    return (
      <div className="p-6 text-center text-xs text-gray-400 bg-black/40 rounded-2xl border border-gray-800">
        ⚠️ Le radar de position partagée est temporairement masqué.
      </div>
    );
  }

  return (
    <div className={`w-full relative rounded-2xl overflow-hidden border border-[#E5E0D5] dark:border-gray-800 shadow-sm bg-[#F7F4EC] dark:bg-[#121215] ${!radarSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
      {!radarSub.active && (
        <div className="p-3 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0 text-amber-500" />
          <span>Le radar de position partagée est suspendu.</span>
        </div>
      )}
      <div 
        ref={mapContainerRef} 
        id="shared-position-leaflet-map"
        className="w-full h-72 sm:h-96 z-0" 
      />
      <div className="absolute top-3 right-3 z-10 pointer-events-none">
        <div className="px-2.5 py-1 rounded-full bg-black/75 backdrop-blur text-white text-[10px] font-bold border border-white/20 flex items-center gap-1.5 shadow">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Point certifié</span>
        </div>
      </div>
    </div>
  );
};

interface SharedPositionViewProps {
  onBackToApp?: () => void;
}

export const SharedPositionView: React.FC<SharedPositionViewProps> = ({ onBackToApp }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<SharedLocation | null>(null);
  const [shareId, setShareId] = useState<string>('');

  const loadShare = async () => {
    const id = extractShareIdFromUrl();
    setShareId(id);

    if (!id) {
      setShare(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Appel strict au repository officiel existant
      const result = await ShareLocationRepository.getByShareId(id);
      setShare(result);
    } catch (err: any) {
      setError(err?.message || 'Erreur réseau lors de la récupération de la position.');
      setShare(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShare();
  }, []);

  // Détermination de l'état du partage
  const isExpired = Boolean(
    share && (
      share.status === 'EXPIRED' || 
      (share.expiresAt && !isNaN(new Date(share.expiresAt).getTime()) && new Date(share.expiresAt).getTime() <= Date.now())
    )
  );

  const isRevoked = Boolean(share && share.status === 'REVOKED');
  const isNotFound = !loading && !error && (!share || !shareId);

  // Validation stricte des coordonnées pour affichage
  const lat = share?.coordinates?.lat;
  const lng = share?.coordinates?.lng;
  const accuracy = share?.coordinates?.accuracy;

  const hasValidCoords = Boolean(
    share &&
    typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
    typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180 &&
    !(lat === 0 && lng === 0)
  );

  const hasValidAccuracy = Boolean(
    typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0
  );

  const isActive = Boolean(share && share.status === 'ACTIVE' && !isExpired && hasValidCoords);

  return (
    <div 
      id="shared-position-view-container"
      className="fixed inset-0 z-50 flex flex-col bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#FFFFFF] overflow-y-auto overscroll-contain transition-colors"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {/* En-tête officiel AfriSOS */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/90 dark:bg-[#0A0A0A]/90 backdrop-blur border-b border-[#E5E0D5] dark:border-gray-800 px-4 py-3 shrink-0">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1 rounded-lg bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
              <AfriSOSLogo variant="symbol" size="sm" animated={false} />
            </div>
            <div>
              <div className="text-sm font-black tracking-tight text-[#171513] dark:text-white">
                AfriSOS
              </div>
              <div className="text-[10px] font-semibold text-[#A98720] dark:text-[#D4AF37] uppercase tracking-wider">
                Partage Sécurisé
              </div>
            </div>
          </div>

          {onBackToApp && (
            <button
              onClick={onBackToApp}
              className="px-3 py-1.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-[#F7F4EC] dark:bg-[#151515] text-[#171513] dark:text-white text-xs font-bold flex items-center gap-1.5 transition-colors hover:border-[#D4AF37]"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37]" />
              <span>Ouvrir AfriSOS</span>
            </button>
          )}
        </div>
      </header>

      {/* Contenu principal - Android-First Scrollable */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-5 space-y-4">
        
        {/* ÉTAT 1 : CHARGEMENT */}
        {loading && (
          <div className="p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-3 shadow-sm my-auto">
            <RefreshCw className="w-8 h-8 text-[#A98720] dark:text-[#D4AF37] animate-spin mx-auto" />
            <div className="text-sm font-bold text-[#171513] dark:text-white">
              Chargement de la position partagée...
            </div>
            <p className="text-xs text-[#57524D] dark:text-gray-400">
              Vérification des coordonnées certifiées AfriSOS.
            </p>
          </div>
        )}

        {/* ÉTAT 2 : ERREUR RÉSEAU */}
        {!loading && error && (
          <div className="p-5 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-red-200 dark:border-red-900/40 text-left space-y-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-sm font-black">Erreur de chargement</h2>
            </div>
            <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed">
              {error}
            </p>
            <button
              onClick={loadShare}
              className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center gap-2 shadow hover:bg-[#c5a030] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Réessayer</span>
            </button>
          </div>
        )}

        {/* ÉTAT 3 : PARTAGE INTROUVABLE */}
        {!loading && !error && isNotFound && (
          <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 text-[#A98720] dark:text-[#D4AF37] flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6" />
            </div>
            <h2 className="text-base font-black text-[#171513] dark:text-white">
              Position partagée introuvable.
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              Le lien de partage est invalide, incomplet ou a été supprimé. Aucune coordonnée ne peut être affichée.
            </p>
          </div>
        )}

        {/* ÉTAT 4 : PARTAGE EXPIRÉ */}
        {!loading && !error && share && isExpired && (
          <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-amber-200 dark:border-amber-900/40 text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <h2 className="text-base font-black text-[#171513] dark:text-white">
              Ce partage de position a expiré.
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              La durée de validité définie par l'émetteur est écoulée. Pour des raisons de confidentialité et de sécurité, les coordonnées ne sont plus accessibles.
            </p>
            {share.createdAt && (
              <div className="pt-2 text-[11px] text-[#857F76] dark:text-gray-500">
                Créé le {formatDateTime(share.createdAt)}
              </div>
            )}
          </div>
        )}

        {/* ÉTAT 5 : PARTAGE RÉVOQUÉ */}
        {!loading && !error && share && isRevoked && (
          <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-red-200 dark:border-red-900/40 text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <XCircle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-black text-[#171513] dark:text-white">
              Ce partage de position a été arrêté.
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              L'émetteur a mis fin manuellement à ce partage de position. Les coordonnées géographiques ne sont plus diffusées.
            </p>
            {share.createdAt && (
              <div className="pt-2 text-[11px] text-[#857F76] dark:text-gray-500">
                Créé le {formatDateTime(share.createdAt)}
              </div>
            )}
          </div>
        )}

        {/* ÉTAT 6 : PARTAGE VALIDE (ACTIVE ET NON EXPIRÉ AVEC COORDONNÉES VALIDES) */}
        {!loading && !error && share && isActive && lat !== undefined && lng !== undefined && (
          <div className="space-y-4">
            
            {/* Carte d'en-tête de la position */}
            <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                  <h1 className="text-base font-black text-[#171513] dark:text-white">
                    Position partagée
                  </h1>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  En direct
                </span>
              </div>

              {/* Nom de l'émetteur (uniquement s'il existe réellement) */}
              {share.userName && share.userName.trim().length > 0 && (
                <div className="flex items-center gap-2 text-xs font-bold text-[#171513] dark:text-white pt-1">
                  <User className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Émetteur : {share.userName.trim()}</span>
                </div>
              )}

              {/* Métadonnées temporelles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-[#E5E0D5] dark:border-gray-800 text-[11px] text-[#57524D] dark:text-gray-400">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Partagé : {formatDateTime(share.createdAt)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Expire : {formatDateTime(share.expiresAt)}</span>
                </div>
              </div>

              {/* Précision GPS réelle (uniquement si réellement présente et valide) */}
              {hasValidAccuracy && (
                <div className="flex items-center gap-2 p-2 rounded-xl bg-[#F7F4EC] dark:bg-[#151515] text-[11px] font-semibold text-[#171513] dark:text-gray-300">
                  <Crosshair className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Précision GPS : ±{Math.round(accuracy)} m</span>
                </div>
              )}
            </div>

            {/* Carte Leaflet officielle */}
            <div className="space-y-2">
              <CertifiedLocationMap 
                lat={lat} 
                lng={lng} 
                accuracy={hasValidAccuracy ? accuracy : undefined} 
                userName={share.userName} 
              />

              {/* Barre d'action d'orientation vers les coordonnées certifiées */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 shadow-sm text-xs">
                <div className="flex items-center gap-2 text-[11px] text-[#57524D] dark:text-gray-400 font-mono truncate">
                  <Compass className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>{lat.toFixed(6)}, {lng.toFixed(6)}</span>
                </div>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow hover:bg-[#c5a030] transition-colors shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ouvrir dans Google Maps</span>
                </a>
              </div>
            </div>

            {/* Mention de sécurité souveraine */}
            <div className="p-3 rounded-xl bg-[#F7F4EC] dark:bg-[#121215] border border-[#E5E0D5] dark:border-gray-800 text-[10px] text-[#57524D] dark:text-gray-400 text-center leading-relaxed">
              Position transmise sous protocole sécurisé AfriSOS. Ce lien est en lecture seule pour votre protection et celle de l'émetteur.
            </div>

          </div>
        )}

      </main>
    </div>
  );
};
