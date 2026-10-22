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
  ArrowLeft,
  StopCircle,
  Navigation
} from 'lucide-react';
import { SharedLocation } from '../../types';
import { ShareLocationRepository } from '../../repositories/ShareLocationRepository';
import { ShareLocationService, sanitizeFirstNameOnly } from '../../services/ShareLocationService';
import { auth } from '../../config/firebase';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { Lock } from 'lucide-react';

/**
 * Extraction stricte et sécurisée du shareId depuis l'URL (/s/:shareId ou /position-partagee/:shareId).
 * Ne lit JAMAIS de coordonnées GPS dans l'URL.
 */
function extractShareIdFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname;
  const match = pathname.match(/^\/(?:s|position-partagee)(?:\/([^/?#]+))?/i);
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
  firstName?: string;
}> = ({ lat, lng, accuracy, firstName }) => {
  const radarSub = useSubFeature('shared_position_radar');
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const popupContent = `
      <div style="font-family: sans-serif; font-size: 12px; line-height: 1.4; color: #171513; padding: 4px;">
        <div style="font-weight: 800; color: #A98720; margin-bottom: 2px;">
          Position en direct AfriSOS
        </div>
        ${firstName ? `<div style="font-weight: 600; margin-bottom: 2px;">Prénom : ${firstName}</div>` : ''}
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

    // Si la carte est déjà initialisée, mettre à jour la position en direct sans recréer la carte
    if (mapInstanceRef.current && markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setPopupContent(popupContent);
      if (circleRef.current && typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
        circleRef.current.setLatLng([lat, lng]);
        circleRef.current.setRadius(accuracy);
      }
      mapInstanceRef.current.panTo([lat, lng], { animate: true });
      return;
    }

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
    markerRef.current = marker;

    // Cercle de précision GPS certifiée si disponible et valide
    if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
      circleRef.current = L.circle([lat, lng], {
        radius: accuracy,
        color: '#D4AF37',
        fillColor: '#D4AF37',
        fillOpacity: 0.15,
        weight: 1.5
      }).addTo(map);
    }

    marker.bindPopup(popupContent);

    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {}
    }, 250);

    return () => {
      clearTimeout(timer);
    };
  }, [lat, lng, accuracy, firstName]);

  useEffect(() => {
    return () => {
      try {
        mapInstanceRef.current?.remove();
      } catch {}
      mapInstanceRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  const handleRecenter = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 17, { animate: true });
    }
  };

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
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={handleRecenter}
          className="px-2.5 py-1 rounded-full bg-black/80 hover:bg-black text-[#D4AF37] text-[10px] font-bold border border-[#D4AF37]/40 flex items-center gap-1 shadow cursor-pointer"
        >
          <Navigation className="w-3 h-3" />
          <span>Recentrer</span>
        </button>
        <div className="px-2.5 py-1 rounded-full bg-black/75 backdrop-blur text-white text-[10px] font-bold border border-white/20 flex items-center gap-1.5 shadow pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>En direct</span>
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
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [isRevoking, setIsRevoking] = useState<boolean>(false);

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
      const result = await ShareLocationRepository.getByShareId(id);
      setShare(result);
    } catch (err: any) {
      setError(err?.message || 'Erreur réseau lors de la récupération de la position.');
      setShare(null);
    } finally {
      setLoading(false);
    }
  };

  // Chargement initial + souscription temps réel Firestore (onSnapshot)
  useEffect(() => {
    const id = extractShareIdFromUrl();
    setShareId(id);
    if (!id) {
      setShare(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    loadShare();

    const unsubscribe = ShareLocationRepository.subscribeByShareId(id, (liveShare) => {
      if (!mounted) return;
      setShare(liveShare);
      setLoading(false);
    });

    // Horloge chaque seconde pour vérifier expiresAt en temps réel
    const clock = setInterval(() => {
      if (mounted) setNowTick(Date.now());
    }, 1000);

    return () => {
      mounted = false;
      unsubscribe();
      clearInterval(clock);
    };
  }, []);

  const handleStopShare = async () => {
    if (!share || !auth?.currentUser || isRevoking) return;
    setIsRevoking(true);
    try {
      const res = await ShareLocationService.revokeShare(share.shareId, auth.currentUser.uid);
      if (res.success) {
        setShare({ ...share, status: 'REVOKED' });
      }
    } finally {
      setIsRevoking(false);
    }
  };

  // Détermination de l'état du partage (avec respect strict de expiresAt en temps réel)
  const isExpired = Boolean(
    share && (
      share.status === 'EXPIRED' || 
      (share.expiresAt && !isNaN(new Date(share.expiresAt).getTime()) && new Date(share.expiresAt).getTime() <= nowTick)
    )
  );

  const isRevoked = Boolean(share && share.status === 'REVOKED');
  const isNotFound = !loading && !error && (!share || !shareId);
  const publicFirstName = sanitizeFirstNameOnly(share?.userName);
  const lastUpdateIso = share?.updatedAt || share?.createdAt;
  const isOwner = Boolean(auth?.currentUser && share && auth.currentUser.uid === share.userId);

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
      id="shared-position-view-overlay"
      className="fixed inset-0 z-50 flex flex-col items-center justify-start bg-[#030303] light:bg-[#ECE8DF] text-[#171513] dark:text-[#FFFFFF] overflow-y-auto overscroll-contain transition-colors"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      <div className="w-full max-w-full md:max-w-2xl min-h-[100dvh] md:min-h-[92vh] md:my-auto bg-[#FBF9F4] dark:bg-[#050505] shadow-2xl md:border-x md:border-white/10 light:md:border-[#E5E0D5] md:rounded-3xl flex flex-col relative overflow-hidden">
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

              {/* Prénom uniquement (aucune autre donnée personnelle affichée) */}
              {publicFirstName && (
                <div className="flex items-center gap-2 text-xs font-bold text-[#171513] dark:text-white pt-1">
                  <User className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Prénom : {publicFirstName}</span>
                </div>
              )}

              {/* Métadonnées temporelles : Heure de dernière mise à jour + Expiration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#E5E0D5] dark:border-gray-800 text-[11px] text-[#57524D] dark:text-gray-400">
                <div className="flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Dernière mise à jour : <strong className="text-[#171513] dark:text-white">{lastUpdateIso ? formatDateTime(lastUpdateIso) : formatDateTime(share.createdAt)}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>Expire : <strong className="text-[#171513] dark:text-white">{formatDateTime(share.expiresAt)}</strong></span>
                </div>
              </div>

              {/* Précision GPS réelle (uniquement si réellement présente et valide) */}
              {hasValidAccuracy && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F7F4EC] dark:bg-[#151515] text-[11px] font-semibold text-[#171513] dark:text-gray-300">
                  <div className="flex items-center gap-2">
                    <Crosshair className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                    <span>Précision GPS : ±{Math.round(accuracy)} m</span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 uppercase font-bold">
                    Statut : Actif
                  </span>
                </div>
              )}

              {/* Bouton d'arrêt immédiat si l'utilisateur connecté est l'émetteur */}
              {isOwner && (
                <div className="pt-2 border-t border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#57524D] dark:text-gray-400">
                    Vous êtes l'émetteur de ce partage.
                  </span>
                  <button
                    type="button"
                    onClick={handleStopShare}
                    disabled={isRevoking}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>{isRevoking ? 'Arrêt...' : 'Arrêter le partage'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Carte Leaflet officielle AfriSOS */}
            <div className="space-y-2">
              <CertifiedLocationMap 
                lat={lat} 
                lng={lng} 
                accuracy={hasValidAccuracy ? accuracy : undefined} 
                firstName={publicFirstName} 
              />

              {/* Barre secondaire : coordonnées + bouton « Itinéraire » vers Google Maps en option secondaire */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 shadow-sm text-xs">
                <div className="flex items-center gap-2 text-[11px] text-[#57524D] dark:text-gray-400 font-mono truncate">
                  <Compass className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
                  <span>{lat.toFixed(6)}, {lng.toFixed(6)}</span>
                </div>

                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl border border-[#E5E0D5] dark:border-gray-700 bg-[#F7F4EC] dark:bg-[#171717] text-[#171513] dark:text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 hover:border-[#D4AF37] transition-colors shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#A98720] dark:text-[#D4AF37]" />
                  <span>Itinéraire (Google Maps)</span>
                </a>
              </div>
            </div>

            {/* Mention de sécurité souveraine */}
            <div className="p-3 rounded-xl bg-[#F7F4EC] dark:bg-[#121215] border border-[#E5E0D5] dark:border-gray-800 text-[10px] text-[#57524D] dark:text-gray-400 text-center leading-relaxed">
              Position transmise en direct sur la carte AfriSOS. Aucune donnée personnelle autre que le prénom n'est partagée.
            </div>

          </div>
        )}

      </main>
      </div>
    </div>
  );
};
