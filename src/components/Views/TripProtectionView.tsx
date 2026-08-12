import React, { useState, useEffect, useMemo } from 'react';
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
  Volume2, 
  VolumeX, 
  WifiOff, 
  RefreshCw,
  Search,
  ExternalLink
} from 'lucide-react';
import { 
  CityPreset, 
  Incident, 
  ProtectedTrip, 
  GeographicPoint, 
  RouteImpact 
} from '../../types';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { TripProtectionService } from '../../services/TripProtectionService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { PageContainer } from '../Navigation/PageContainer';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';

interface TripProtectionViewProps {
  selectedCity: CityPreset;
  incidents: Incident[];
  onOpenMap: () => void;
  onOpenIntelligence?: () => void;
  onBack?: () => void;
  onTripChange?: (trip: ProtectedTrip | null) => void;
}

export const TripProtectionView: React.FC<TripProtectionViewProps> = ({
  selectedCity,
  incidents,
  onOpenMap,
  onOpenIntelligence,
  onBack,
  onTripChange
}) => {
  const [activeTab, setActiveTab] = useState<'protect' | 'history'>('protect');
  const [activeTrip, setActiveTrip] = useState<ProtectedTrip | null>(() => ProtectedTripRepository.getActiveTrip());
  const [historyTrips, setHistoryTrips] = useState<ProtectedTrip[]>(() => ProtectedTripRepository.getTripHistory());

  // Search Inputs
  const [originQuery, setOriginQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  
  const [selectedOrigin, setSelectedOrigin] = useState<GeographicPoint | null>(null);
  const [selectedDest, setSelectedDest] = useState<GeographicPoint | null>(null);

  const [showOriginDropdown, setShowOriginDropdown] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isDriveMode, setIsDriveMode] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Search Results
  const originResults = useMemo(() => {
    return GeographicSearchService.searchPlaces(originQuery, selectedCity);
  }, [originQuery, selectedCity]);

  const destResults = useMemo(() => {
    return GeographicSearchService.searchPlaces(destQuery, selectedCity);
  }, [destQuery, selectedCity]);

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

  // Sync trip with incidents periodically
  useEffect(() => {
    if (activeTrip) {
      const updated = TripProtectionService.syncActiveTripWithIncidents(incidents);
      if (updated) {
        setActiveTrip(updated);
        if (onTripChange) onTripChange(updated);
      }
    }
  }, [incidents]);

  // Handle GPS location for departure
  const handleUseGpsOrigin = async () => {
    setIsLocatingGps(true);
    try {
      const gpsPt = await GeographicSearchService.getGpsPoint(selectedCity);
      setSelectedOrigin(gpsPt);
      setOriginQuery(gpsPt.name);
      setShowOriginDropdown(false);
    } catch (e) {
      console.error('[TripProtection] GPS error:', e);
    } finally {
      setIsLocatingGps(false);
    }
  };

  // Start Protection
  const handleStartTrip = () => {
    const origin = selectedOrigin || {
      name: originQuery || `Position (${selectedCity.name})`,
      city: selectedCity.name,
      district: selectedCity.districts[0] || 'Centre',
      lat: selectedCity.lat,
      lng: selectedCity.lng
    };

    const dest = selectedDest || {
      name: destQuery || `Destination (${selectedCity.name})`,
      city: selectedCity.name,
      district: selectedCity.districts[1] || 'Sud',
      lat: selectedCity.lat + 0.025,
      lng: selectedCity.lng + 0.025
    };

    const trip = TripProtectionService.startProtectedTrip(origin, dest, incidents);
    setActiveTrip(trip);
    if (onTripChange) onTripChange(trip);
    setHistoryTrips(ProtectedTripRepository.getTripHistory());
  };

  // Switch to Alternative Route
  const handleSelectAlternativeRoute = () => {
    if (!activeTrip || !activeTrip.alternativeRoute) return;

    const alt = activeTrip.alternativeRoute;
    const updatedTrip: ProtectedTrip = {
      ...activeTrip,
      status: 'PROTECTED',
      distanceKm: alt.distanceKm,
      estimatedMinutes: alt.estimatedMinutes,
      activeImpacts: [], // Bypassed
      waypoints: alt.waypoints,
      updatedAt: new Date().toISOString()
    };

    ProtectedTripRepository.saveActiveTrip(updatedTrip);
    setActiveTrip(updatedTrip);
    if (onTripChange) onTripChange(updatedTrip);
  };

  // Finish or Cancel Trip
  const handleEndTrip = (status: 'ARRIVED' | 'CANCELLED') => {
    ProtectedTripRepository.finishActiveTrip(status);
    setActiveTrip(null);
    if (onTripChange) onTripChange(null);
    setHistoryTrips(ProtectedTripRepository.getTripHistory());
  };

  return (
    <PageContainer>
      <div className="space-y-4 pb-20 max-w-2xl mx-auto px-1 sm:px-2">
        <AndroidBackButton onBack={onBack} defaultTab="home" />

        {/* HEADER TITLE */}
        <div className="flex items-center justify-between bg-[#121215] light:bg-white p-3.5 rounded-2xl border border-gray-800 light:border-gray-200 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-black text-white light:text-gray-900 tracking-tight flex items-center gap-2">
                Protection du Trajet
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-mono font-bold">
                  v2.0
                </span>
              </h1>
              <p className="text-xs text-gray-400 light:text-gray-600">
                Surveillance géofencée & alertes en temps réel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOffline ? (
              <span className="text-[10px] px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 font-mono">
                <WifiOff className="w-3 h-3" />
                HORS LIGNE
              </span>
            ) : (
              <span className="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                TEMPS RÉEL
              </span>
            )}
          </div>
        </div>

        {/* SUB NAVIGATION TABS */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-200">
          <button
            onClick={() => setActiveTab('protect')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'protect'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-gray-400 hover:text-white light:text-gray-600'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            Trajet Actif {activeTrip && <span className="w-2 h-2 rounded-full bg-sky-400" />}
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'history'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-gray-400 hover:text-white light:text-gray-600'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Mes Trajets ({historyTrips.length})
          </button>
        </div>

        {/* TAB 1: ACTIVE TRIP / CREATE TRIP */}
        {activeTab === 'protect' && (
          <div className="space-y-4">
            {/* IF NO TRIP ACTIVE -> CREATE FORM */}
            {!activeTrip ? (
              <div className="p-4 rounded-2xl bg-[#121215] light:bg-white border border-gray-800 light:border-gray-200 space-y-4 shadow-md">
                <div className="flex items-center justify-between border-b border-gray-800/80 light:border-gray-200 pb-3">
                  <span className="text-xs font-extrabold uppercase text-gray-300 light:text-gray-800 flex items-center gap-2 font-mono">
                    <Navigation className="w-4 h-4 text-[#D4AF37]" />
                    Définir votre itinéraire
                  </span>
                  <span className="text-[10px] text-gray-400 font-mono">
                    {selectedCity.flag} {selectedCity.name}
                  </span>
                </div>

                {/* DEPARTURE INPUT */}
                <div className="relative space-y-1">
                  <label className="text-[11px] font-bold text-gray-400 light:text-gray-600 flex items-center justify-between">
                    <span>📍 Point de Départ</span>
                    <button
                      type="button"
                      onClick={handleUseGpsOrigin}
                      disabled={isLocatingGps}
                      className="text-[10px] text-sky-400 hover:text-sky-300 font-extrabold flex items-center gap-1 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/30 active:scale-95 transition-transform"
                    >
                      <MapPin className="w-3 h-3" />
                      {isLocatingGps ? 'GPS en cours...' : 'Ma position GPS'}
                    </button>
                  </label>

                  <div className="relative">
                    <input
                      type="text"
                      value={originQuery}
                      onChange={(e) => {
                        setOriginQuery(e.target.value);
                        setSelectedOrigin(null);
                        setShowOriginDropdown(true);
                      }}
                      onFocus={() => setShowOriginDropdown(true)}
                      placeholder="Ex: Yopougon, Abidjan, Bouaké..."
                      className="w-full bg-black/60 light:bg-gray-50 border border-gray-700 light:border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                    />
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-3" />
                  </div>

                  {/* ORIGIN DROPDOWN */}
                  {showOriginDropdown && originResults.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-[#1A1A1E] light:bg-white border border-gray-700 light:border-gray-300 rounded-xl shadow-2xl max-h-48 overflow-y-auto divide-y divide-gray-800 light:divide-gray-100">
                      {originResults.map((pt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSelectedOrigin(pt);
                            setOriginQuery(pt.name);
                            setShowOriginDropdown(false);
                          }}
                          className="w-full p-2.5 text-left hover:bg-white/5 light:hover:bg-gray-100 transition-colors flex items-center gap-2 text-xs"
                        >
                          <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="font-bold text-white light:text-gray-900 block truncate">
                              {pt.name}
                            </span>
                            <span className="text-[10px] text-gray-400 block">
                              {pt.district ? `${pt.district}, ` : ''}{pt.city}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* DESTINATION INPUT */}
                <div className="relative space-y-1">
                  <label className="text-[11px] font-bold text-gray-400 light:text-gray-600">
                    🏁 Destination
                  </label>

                  <div className="relative">
                    <input
                      type="text"
                      value={destQuery}
                      onChange={(e) => {
                        setDestQuery(e.target.value);
                        setSelectedDest(null);
                        setShowDestDropdown(true);
                      }}
                      onFocus={() => setShowDestDropdown(true)}
                      placeholder="Ex: Cocody Riviera, Bingerville, Yamoussoukro..."
                      className="w-full bg-black/60 light:bg-gray-50 border border-gray-700 light:border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                    />
                    <Flag className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-3" />
                  </div>

                  {/* DESTINATION DROPDOWN */}
                  {showDestDropdown && destResults.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-[#1A1A1E] light:bg-white border border-gray-700 light:border-gray-300 rounded-xl shadow-2xl max-h-48 overflow-y-auto divide-y divide-gray-800 light:divide-gray-100">
                      {destResults.map((pt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSelectedDest(pt);
                            setDestQuery(pt.name);
                            setShowDestDropdown(false);
                          }}
                          className="w-full p-2.5 text-left hover:bg-white/5 light:hover:bg-gray-100 transition-colors flex items-center gap-2 text-xs"
                        >
                          <Flag className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="font-bold text-white light:text-gray-900 block truncate">
                              {pt.name}
                            </span>
                            <span className="text-[10px] text-gray-400 block">
                              {pt.district ? `${pt.district}, ` : ''}{pt.city}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* ACTIVATE PROTECTION BUTTON */}
                <button
                  type="button"
                  onClick={handleStartTrip}
                  disabled={!originQuery.trim() || !destQuery.trim()}
                  className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-lg active:scale-95 ${
                    originQuery.trim() && destQuery.trim()
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89028] text-black hover:brightness-110'
                      : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  ACTIVER LA PROTECTION DU TRAJET
                </button>
              </div>
            ) : (
              /* ACTIVE PROTECTED TRIP DISPLAY */
              <div className="space-y-4">
                {/* ACTIVE STATUS BAR */}
                <div className={`p-4 rounded-2xl border shadow-lg space-y-3 transition-all ${
                  activeTrip.status === 'ALERT'
                    ? 'bg-red-950/40 border-red-500/60 text-red-100'
                    : activeTrip.status === 'WARNING'
                    ? 'bg-amber-950/40 border-amber-500/60 text-amber-100'
                    : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                }`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${
                        activeTrip.status === 'ALERT' ? 'bg-red-500 animate-ping' :
                        activeTrip.status === 'WARNING' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                      }`} />
                      <span className="text-xs font-black uppercase tracking-wider font-mono">
                        {activeTrip.status === 'ALERT' ? '🚨 IMPACT MAJEUR DÉTECTÉ' :
                         activeTrip.status === 'WARNING' ? '⚠️ PERTURBATION DÉTECTÉE' : '🟢 TRAJET PROTÉGÉ'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setIsDriveMode(!isDriveMode)}
                        className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-all flex items-center gap-1 ${
                          isDriveMode ? 'bg-sky-500 text-black border-sky-400 font-extrabold' : 'bg-black/40 text-gray-300 border-gray-700'
                        }`}
                      >
                        <Car className="w-3 h-3" />
                        Mode Conduite
                      </button>

                      <button
                        onClick={onOpenMap}
                        className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1 active:scale-95"
                      >
                        <Route className="w-3 h-3" />
                        Carte
                      </button>
                    </div>
                  </div>

                  {/* ORIGIN -> DESTINATION BADGE */}
                  <div className="p-3 rounded-xl bg-black/60 border border-gray-800 flex items-center justify-between text-xs font-mono">
                    <div className="min-w-0 pr-2">
                      <span className="text-gray-400 text-[10px] block">Départ</span>
                      <span className="font-extrabold text-white truncate block">{activeTrip.origin.name}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <div className="min-w-0 pl-2 text-right">
                      <span className="text-gray-400 text-[10px] block">Destination</span>
                      <span className="font-extrabold text-white truncate block">{activeTrip.destination.name}</span>
                    </div>
                  </div>

                  {/* METRICS ROW */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                    <div className="p-2 rounded-xl bg-black/40 border border-gray-800">
                      <span className="text-[9px] text-gray-400 block uppercase">Distance</span>
                      <span className="font-extrabold text-white">{activeTrip.distanceKm} km</span>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-gray-800">
                      <span className="text-[9px] text-gray-400 block uppercase">Temps Estimé</span>
                      <span className="font-extrabold text-sky-300">~{activeTrip.estimatedMinutes} min</span>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-gray-800">
                      <span className="text-[9px] text-gray-400 block uppercase">Incidents</span>
                      <span className={`font-extrabold ${activeTrip.activeImpacts.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {activeTrip.activeImpacts.length}
                      </span>
                    </div>
                  </div>

                  {/* STATUS TEXT */}
                  <p className="text-xs text-gray-300 leading-relaxed font-sans">
                    {activeTrip.activeImpacts.length === 0
                      ? "AfriSOS surveille votre itinéraire en continu. Aucune perturbation majeure détectée sur votre axe direct."
                      : `AfriSOS a identifié ${activeTrip.activeImpacts.length} événement(s) pertinent(s) pouvant perturber votre trajet.`}
                  </p>
                </div>

                {/* DRIVE MODE CARRIER DISPLAY */}
                {isDriveMode && (
                  <div className="p-4 rounded-2xl bg-black border-2 border-sky-500/80 space-y-3 text-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                      <div className="flex items-center gap-2 text-sky-400 font-mono font-extrabold text-xs">
                        <Car className="w-4 h-4 animate-bounce" />
                        MODE CONDUITE (SÉCURITÉ OPTIMISÉE)
                      </div>

                      <button
                        onClick={() => setIsAudioEnabled(!isAudioEnabled)}
                        className="p-1.5 rounded-lg bg-white/10 text-gray-300"
                      >
                        {isAudioEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
                      </button>
                    </div>

                    <div className="text-center py-2 space-y-1">
                      <span className="text-[10px] uppercase text-gray-400 font-mono">Prochaine Étape / Direction</span>
                      <h2 className="text-lg font-black text-[#D4AF37]">{activeTrip.destination.name}</h2>
                      <p className="text-xs text-gray-300 font-mono">Axe Principal • Restez sur la voie de droite</p>
                    </div>

                    <div className="p-3 rounded-xl bg-gray-900 border border-gray-800 flex items-center justify-around text-center font-mono">
                      <div>
                        <span className="text-[9px] text-gray-400 block">RESTA</span>
                        <span className="text-base font-extrabold text-white">{activeTrip.distanceKm} KM</span>
                      </div>
                      <div className="h-6 w-px bg-gray-800" />
                      <div>
                        <span className="text-[9px] text-gray-400 block">DURÉE</span>
                        <span className="text-base font-extrabold text-sky-300">~{activeTrip.estimatedMinutes} MIN</span>
                      </div>
                      <div className="h-6 w-px bg-gray-800" />
                      <div>
                        <span className="text-[9px] text-gray-400 block">ÉTAT</span>
                        <span className={`text-base font-extrabold ${activeTrip.status === 'PROTECTED' ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {activeTrip.status === 'PROTECTED' ? 'DÉGAGÉ' : 'ATTENTION'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* DETECTED IMPACTS LIST */}
                {activeTrip.activeImpacts.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase text-gray-300 light:text-gray-800 tracking-wider font-mono flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      Impacts Détectés sur l'Itinéraire ({activeTrip.activeImpacts.length})
                    </h3>

                    <div className="space-y-2">
                      {activeTrip.activeImpacts.map((impact, idx) => (
                        <div 
                          key={idx}
                          className="p-3.5 rounded-2xl bg-[#18181C] light:bg-white border border-amber-500/40 space-y-2 shadow-md"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                                🚨 IMPACT ESTIMÉ : +{impact.estimatedDelayMinutes} MIN
                              </span>
                              <h4 className="text-xs font-extrabold text-white light:text-gray-900 mt-1">
                                {impact.title}
                              </h4>
                              <p className="text-[11px] text-gray-400 light:text-gray-600">
                                📍 Localisation : {impact.locationName}
                              </p>
                            </div>

                            <span className="text-xs font-bold px-2 py-1 rounded bg-black/40 text-[#D4AF37] border border-gray-800 shrink-0 font-mono">
                              {impact.level.toUpperCase()}
                            </span>
                          </div>

                          <p className="text-[11px] text-gray-300 light:text-gray-700 bg-black/30 p-2 rounded-lg border border-gray-800/80">
                            💡 {impact.recommendation}
                          </p>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={onOpenMap}
                              className="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1 active:scale-95"
                            >
                              <MapPin className="w-3 h-3" />
                              Voir sur la carte
                            </button>

                            {onOpenIntelligence && (
                              <button
                                onClick={onOpenIntelligence}
                                className="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center gap-1 active:scale-95"
                              >
                                <Sparkles className="w-3 h-3" />
                                Analyser avec Intelligence
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ALTERNATIVE ROUTE PROPOSAL */}
                {activeTrip.alternativeRoute && (
                  <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-emerald-300 text-xs font-black uppercase font-mono">
                        <CheckCircle2 className="w-4 h-4" />
                        Itinéraire Alternatif Disponible
                      </div>
                      <span className="text-[10px] text-emerald-400 font-mono font-bold">
                        +{activeTrip.alternativeRoute.delayDifferenceMinutes} min
                      </span>
                    </div>

                    <p className="text-xs text-emerald-100">
                      {activeTrip.alternativeRoute.name} : Permet d'éviter la zone d'incident majeure.
                    </p>

                    <button
                      onClick={handleSelectAlternativeRoute}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-500 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-md hover:bg-emerald-400 active:scale-95"
                    >
                      <Route className="w-3.5 h-3.5" />
                      CHOISIR CET ITINÉRAIRE B
                    </button>
                  </div>
                )}

                {/* ACTIONS BUTTONS */}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={() => handleEndTrip('ARRIVED')}
                    className="py-2.5 px-3 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold text-xs flex items-center justify-center gap-2 active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Arrivé à Destination
                  </button>

                  <button
                    onClick={() => handleEndTrip('CANCELLED')}
                    className="py-2.5 px-3 rounded-xl bg-red-500/20 text-red-300 border border-red-500/40 font-bold text-xs flex items-center justify-center gap-2 active:scale-95"
                  >
                    <X className="w-4 h-4" />
                    Terminer le Trajet
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRIP HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <h2 className="text-xs font-black uppercase text-gray-300 light:text-gray-800 tracking-wider font-mono">
              Historique des Trajets Protégés ({historyTrips.length})
            </h2>

            {historyTrips.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[#121215] light:bg-white border border-gray-800 light:border-gray-200 text-gray-400">
                <History className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                <p className="text-xs font-bold">Aucun trajet enregistré</p>
                <p className="text-[10px] text-gray-500">
                  Vos trajets récents s'afficheront ici avec le bilan des incidents.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {historyTrips.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-[#121215] light:bg-white border border-gray-800 light:border-gray-200 space-y-2 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <div className="min-w-0 pr-2">
                        <span className="font-bold text-white light:text-gray-900 block truncate">
                          {t.origin.name} ➔ {t.destination.name}
                        </span>
                        <span className="text-[10px] text-gray-400 block">
                          {new Date(t.startedAt).toLocaleDateString('fr-FR')} • {t.distanceKm} km
                        </span>
                      </div>

                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        t.status === 'ARRIVED' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-800 text-gray-400'
                      }`}>
                        {t.status === 'ARRIVED' ? 'Terminé (Arrivé)' : 'Annulé'}
                      </span>
                    </div>

                    <div className="text-[11px] text-gray-400 flex items-center justify-between">
                      <span>Perturbations rencontrées : {t.activeImpacts.length}</span>
                      <span className="text-[10px] font-mono text-gray-500">
                        {t.endedAt ? new Date(t.endedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
};
