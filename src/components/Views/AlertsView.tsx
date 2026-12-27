import { usePullToRefresh, RefreshRoundButton } from '../../hooks/usePullToRefresh';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Bell, 
  MapPin, 
  Home, 
  Briefcase, 
  GraduationCap, 
  Heart, 
  Plus, 
  AlertTriangle, 
  Check, 
  Trash2,
  Lock,
  ShieldAlert,
  Search,
  Activity,
  CheckCircle2,
  X,
  History,
  TrendingUp,
  ThumbsUp,
  ThumbsDown,
  Eye,
  Info,
  Clock,
  Navigation,
  Share2,
  SlidersHorizontal,
  Flame,
  Radio,
  Sparkles,
  Volume2,
  VolumeX,
  Smartphone,
  ChevronRight,
  ShieldCheck,
  CheckCircle
} from 'lucide-react';
import { FavoritePlace, CityPreset, Alert, AlertStatus, AlertAudit, IncidentType } from '../../types';
import { getStoredFavorites, saveFavorites } from '../../utils/storage';
import { triggerHapticVibration } from '../../utils/haptic';
import { AlertRepository } from '../../repositories/AlertRepository';
import { AlertLifecycle } from '../../services/AlertCommandCenter';
import { calculateDistanceMeters } from '../../services/IntelligenceService';
import { auth } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { useUserPlan } from '../../hooks/useUserPlan';
import { getAlertRadiusKm } from '../../config/businessPlans';
import { filterAlertsForCity } from '../../data/locations';
import { formatAlertTerritory, hasValidCoordinates } from '../../utils/territoryFormatters';
import { isFounderAuthor } from '../../utils/publicIdentity';
import { FounderNameBadge } from '../shared/FounderNameBadge';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';

interface AlertsViewProps {
  selectedCity: CityPreset;
  onNavigateToMap?: (location?: { lat: number; lng: number }) => void;
  focusedAlertId?: string | null;
  onClearFocusedAlert?: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ 
  selectedCity, 
  onNavigateToMap,
  focusedAlertId,
  onClearFocusedAlert
}) => {
  const { user, isAuthenticated, signInWithGoogle } = useAuth();

  // Sub-feature hooks
  const filterSeveritySub = useSubFeature('alerts_filter_severity');
  const officialStreamSub = useSubFeature('alerts_official_stream');
  const localBroadcastSub = useSubFeature('alerts_local_broadcast');

  const [favorites, setFavorites] = useState<FavoritePlace[]>(getStoredFavorites());
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [audits, setAudits] = useState<AlertAudit[]>([]);
  
  // Tabs: 'feed' (Toutes), 'nearby' (À Proximité), 'preferences' (Mes Lieux & Préférences)
  const [activeTab, setActiveTab] = useState<'feed' | 'nearby' | 'preferences'>('feed');
  const [showAddFavModal, setShowAddFavModal] = useState(false);
  
  // Alert feed filters
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critique' | 'eleve' | 'modere' | 'faible'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'RESOLVED' | 'EXPIRED'>('all');
  
  // User live location state
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  // User Alert Preferences
  const [alertRadiusKm, setAlertRadiusKm] = useState<number>(3);
  const [soundVibrationEnabled, setSoundVibrationEnabled] = useState<boolean>(true);
  const [categoryPreferences, setCategoryPreferences] = useState<Record<string, boolean>>({
    accident: true,
    inondation: true,
    incendie: true,
    danger_routier: true,
    route_bloquee: true,
    coupure: true,
    autre: true
  });

  // Selected alert for detail view
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);

  // New favorite form state
  const [newFavLabel, setNewFavLabel] = useState<FavoritePlace['label']>('Maison');
  const [newFavName, setNewFavName] = useState('');
  const [newFavAddress, setNewFavAddress] = useState('');
  const [newFavRadius, setNewFavRadius] = useState(2);

  // Action feedback message
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Load alert data and subscribe to real-time updates
  const loadAlertData = () => {
    const allAlerts = AlertRepository.getAll();
    const visibleAlerts = allAlerts.filter(a => a.status !== 'PENDING_REVIEW' && a.status !== 'CANCELLED');
    setAlerts(visibleAlerts);
    setAudits(AlertRepository.getAudits());
  };

  const [liveReloadKey, setLiveReloadKey] = useState(0);
  useEffect(() => {
    loadAlertData();

    // Subscribe to live Firestore stream
    const unsubscribe = AlertRepository.subscribeToAlerts((liveAlerts) => {
      const visible = liveAlerts.filter(a => a.status !== 'PENDING_REVIEW' && a.status !== 'CANCELLED');
      setAlerts(visible);
      setAudits(AlertRepository.getAudits());
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [liveReloadKey]);

  const { ref: pullRef, indicator: pullIndicator } = usePullToRefresh(() => { setLiveReloadKey(k => k + 1); });

  // Request browser geolocation for proximity calculations
  useEffect(() => {
    if ('geolocation' in navigator) {
      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
          setIsLocating(false);
        },
        () => {
          // Fallback to selected city coordinates
          setUserLocation({
            lat: selectedCity.lat,
            lng: selectedCity.lng
          });
          setIsLocating(false);
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    } else {
      setUserLocation({
        lat: selectedCity.lat,
        lng: selectedCity.lng
      });
    }
  }, [selectedCity]);

  // Automatically select alert if focusedAlertId is passed from parent
  useEffect(() => {
    if (focusedAlertId && alerts.length > 0) {
      const found = alerts.find(a => a.alertId === focusedAlertId || (a as any).id === focusedAlertId || (a as any).incidentId === focusedAlertId);
      if (found) {
        setSelectedAlert(found);
      }
    }
  }, [focusedAlertId, alerts]);

  // Back history handling for closing modal cleanly on Android back gesture
  useEffect(() => {
    const handlePop = () => {
      setSelectedAlert(null);
      onClearFocusedAlert?.();
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [onClearFocusedAlert]);

  const openAlertDetail = (alert: Alert) => {
    window.history.pushState({ modal: 'alert_detail' }, '');
    setSelectedAlert(alert);
  };

  const closeAlertDetail = () => {
    window.history.back();
    setSelectedAlert(null);
    onClearFocusedAlert?.();
  };

  // Distance computation helper
  const getDistanceToAlert = (alert: Alert): { distanceMeters: number; text: string } => {
    const currentLoc = userLocation || { lat: selectedCity.lat, lng: selectedCity.lng };
    const meters = calculateDistanceMeters(
      currentLoc.lat,
      currentLoc.lng,
      alert.location.lat,
      alert.location.lng
    );

    if (meters < 1000) {
      return { distanceMeters: meters, text: `À ${meters} m` };
    }
    const km = (meters / 1000).toFixed(1);
    return { distanceMeters: meters, text: `À ${km} km` };
  };

  // Favorites management
  const toggleFavActive = (id: string) => {
    const updated = favorites.map(f => f.id === id ? { ...f, active: !f.active } : f);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const updateFavRadius = (id: string, radius: number) => {
    const updated = favorites.map(f => f.id === id ? { ...f, alertRadiusKm: radius } : f);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const deleteFav = (id: string) => {
    const updated = favorites.filter(f => f.id !== id);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const handleAddFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    const newFav: FavoritePlace = {
      id: `fav_${Date.now()}`,
      label: newFavLabel,
      customName: newFavName || newFavLabel,
      address: newFavAddress || `${selectedCity.districts[0]}, ${selectedCity.name}`,
      lat: selectedCity.lat,
      lng: selectedCity.lng,
      city: selectedCity.name,
      alertRadiusKm: newFavRadius,
      active: true
    };
    const updated = [...favorites, newFav];
    setFavorites(updated);
    saveFavorites(updated);
    setShowAddFavModal(false);
    setNewFavName('');
    setNewFavAddress('');
  };

  const getFavIcon = (label: FavoritePlace['label']) => {
    switch (label) {
      case 'Maison': return <Home className="w-4 h-4 text-[#D4AF37]" />;
      case 'Travail': return <Briefcase className="w-4 h-4 text-sky-400" />;
      case 'École': return <GraduationCap className="w-4 h-4 text-emerald-400" />;
      default: return <Heart className="w-4 h-4 text-rose-400" />;
    }
  };

  // Community feedback via server endpoints
  const handleAcknowledge = async (alertId: string) => {
    if (!user || user.id === 'guest_user') {
      if (signInWithGoogle) signInWithGoogle();
      return;
    }
    if (!assertEmailVerifiedForAction(user)) {
      setActionSuccessMsg(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      setTimeout(() => setActionSuccessMsg(null), 5000);
      return;
    }

    try {
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch(`/api/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {})
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionSuccessMsg(data.error || "Action temporairement indisponible.");
        setTimeout(() => setActionSuccessMsg(null), 3000);
        return;
      }

      AlertRepository.updateAlert(alertId, {
        acknowledgedCount: data.acknowledgedCount,
        confidenceScore: data.confidenceScore
      });

      loadAlertData();
      if (selectedAlert?.alertId === alertId) {
        setSelectedAlert(prev => prev ? {
          ...prev,
          acknowledgedCount: data.acknowledgedCount,
          confidenceScore: data.confidenceScore
        } : null);
      }
      setActionSuccessMsg("Merci ! Votre confirmation directe renforce l'indice de confiance.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    } catch (err) {
      setActionSuccessMsg("Action temporairement indisponible.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  const handleRejectAlert = async (alertId: string, flag: 'no_longer_exists' | 'incorrect') => {
    if (!user || user.id === 'guest_user') {
      if (signInWithGoogle) signInWithGoogle();
      return;
    }
    if (!assertEmailVerifiedForAction(user)) {
      setActionSuccessMsg(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      setTimeout(() => setActionSuccessMsg(null), 5000);
      return;
    }

    try {
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch(`/api/alerts/${alertId}/doubt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({ reason: flag === 'incorrect' ? 'Information erronée' : 'Problème non constaté' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionSuccessMsg(data.error || "Action temporairement indisponible.");
        setTimeout(() => setActionSuccessMsg(null), 3000);
        return;
      }

      AlertRepository.updateAlert(alertId, {
        acknowledgedCount: data.acknowledgedCount,
        confidenceScore: data.confidenceScore
      });

      loadAlertData();
      if (selectedAlert?.alertId === alertId) {
        setSelectedAlert(prev => prev ? {
          ...prev,
          acknowledgedCount: data.acknowledgedCount,
          confidenceScore: data.confidenceScore
        } : null);
      }
      setActionSuccessMsg("Signalement transmis. Merci, la situation sera réévaluée.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    } catch (err) {
      setActionSuccessMsg("Action temporairement indisponible.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  const handleShareAlert = (alert: Alert) => {
    const text = `🚨 ALERTE AFRISOS : ${alert.title}\n📍 ${alert.location.district || alert.location.city}\nℹ️ ${alert.description}`;
    if (navigator.share) {
      navigator.share({
        title: alert.title,
        text,
        url: window.location.href
      }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setActionSuccessMsg("Lien et résumé de l'alerte copiés dans le presse-papier !");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  // Filtered & Sorted alerts
  const processedAlerts = useMemo(() => {
    // Si l'utilisateur fait une recherche globale, chercher dans tout, sinon filtrer par ville active
    const candidateAlerts = searchQuery.trim().length > 0 
      ? alerts 
      : filterAlertsForCity(alerts, selectedCity);

    const isAlertOfficial = (alert: Alert) => {
      const creator = (alert.createdBy || '').toLowerCase();
      return creator.includes('official') || creator.includes('municipal') || creator.includes('admin') || creator.includes('pref') || creator.includes('government');
    };

    return candidateAlerts
      .filter(alert => {
        const matchesSearch = 
          alert.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          alert.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (alert.location.district || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (alert.location.city || '').toLowerCase().includes(searchQuery.toLowerCase());

        const matchesSeverity = severityFilter === 'all' || alert.severity === severityFilter;
        
        let matchesStatus = true;
        const ageMs = Date.now() - new Date(alert.createdAt).getTime();
        const isOlderThan48h = Number.isFinite(ageMs) && ageMs >= 48 * 3600 * 1000;
        if (statusFilter === 'ACTIVE') {
          matchesStatus = (alert.status === 'ACTIVE' || alert.status === 'ACKNOWLEDGED' || alert.status === 'UPDATED') && !isOlderThan48h;
        } else if (statusFilter === 'RESOLVED') {
          matchesStatus = alert.status === 'RESOLVED' || alert.status === 'EXPIRED' || isOlderThan48h;
        } else if (statusFilter === 'EXPIRED') {
          matchesStatus = alert.status === 'EXPIRED' || isOlderThan48h;
        }

        // Category filter from user preferences
        const matchesCategory = categoryPreferences[alert.type] !== false;

        // Stream visibility rules
        if (!officialStreamSub.visible && isAlertOfficial(alert)) {
          return false;
        }
        if (!localBroadcastSub.visible && !isAlertOfficial(alert)) {
          return false;
        }

        // Nearby filter if in nearby tab
        if (activeTab === 'nearby') {
          const { distanceMeters } = getDistanceToAlert(alert);
          const maxMeters = alertRadiusKm * 1000;
          return matchesSearch && matchesSeverity && matchesStatus && matchesCategory && (distanceMeters <= maxMeters);
        }

        return matchesSearch && matchesSeverity && matchesStatus && matchesCategory;
      })
      .sort((a, b) => {
        // Active and critical alerts first, then most recent
        if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
        if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
        if (a.severity === 'critique' && b.severity !== 'critique') return -1;
        if (b.severity === 'critique' && a.severity !== 'critique') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [alerts, searchQuery, severityFilter, statusFilter, activeTab, alertRadiusKm, categoryPreferences, userLocation, selectedCity, officialStreamSub.visible, localBroadcastSub.visible]);

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'critique':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/40 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping shrink-0" />
            <span>CRITIQUE</span>
          </span>
        );
      case 'eleve':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-orange-500/20 text-orange-400 border border-orange-500/40">
            URGENT
          </span>
        );
      case 'modere':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-amber-500/20 text-[#D4AF37] border border-[#D4AF37]/40">
            ATTENTION
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-sky-500/20 text-sky-400 border border-sky-500/40">
            INFO
          </span>
        );
    }
  };

  const getStatusBadge = (status: AlertStatus) => {
    switch (status) {
      case 'ACTIVE':
      case 'ACKNOWLEDGED':
      case 'UPDATED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-red-600/90 text-white shadow-sm flex items-center gap-1">
            <Radio className="w-2.5 h-2.5 animate-pulse" />
            <span>EN COURS</span>
          </span>
        );
      case 'RESOLVED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-2.5 h-2.5" />
            <span>RÉSOLU</span>
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-gray-800 text-gray-400 border border-gray-700">
            EXPIRÉ
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div ref={pullRef} className="w-full pb-[calc(var(--afrisos-bottom-nav-h,0px)+var(--safe-bottom,0px)+24px)] space-y-4 animate-in fade-in duration-200 font-sans">
      {pullIndicator}
      
      {/* Alert Detail View Overlay (Modal / Fullsheet) */}
      {selectedAlert && (
        <div className="afrisos-safe-header fixed inset-0 z-50 bg-[#070709] light:bg-[#FAF8F5] overflow-y-auto px-4 py-5 flex flex-col font-sans text-[#F5F1E6] light:text-[#171513]">
          
          {/* Header Bar */}
          <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3 mb-4 max-w-lg mx-auto w-full">
            <button 
              onClick={closeAlertDetail}
              className="flex items-center gap-1.5 text-xs font-bold text-gray-300 light:text-[#171513] hover:text-white px-3 py-2 min-w-[44px] min-h-[44px] rounded-xl bg-gray-900 light:bg-[#F2EFE8] border border-gray-800 light:border-[#E5E0D5]"
            >
              <X className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Fermer</span>
            </button>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleShareAlert(selectedAlert)}
                className="p-1.5 rounded-xl bg-gray-900 light:bg-[#F2EFE8] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37]"
                title="Partager l'alerte"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-[#D4AF37] light:text-[#8C6D14] bg-[#D4AF37]/10 light:bg-[#D4AF37]/15 px-2.5 py-1 rounded-full border border-[#D4AF37]/30">
                {selectedAlert.alertId}
              </span>
            </div>
          </div>

          <div className="space-y-4 max-w-lg mx-auto w-full flex-1">
            
            {/* Badges Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {getSeverityBadge(selectedAlert.severity)}
              {getStatusBadge(selectedAlert.status)}
              {isFounderAuthor(selectedAlert) && (
                <FounderNameBadge />
              )}
              {selectedAlert.simulation && (
                <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-600/60">
                  DÉMONSTRATION
                </span>
              )}
              <span className="text-[10px] text-gray-400 font-mono flex items-center gap-1 ml-auto">
                <Clock className="w-3 h-3 text-[#D4AF37]" />
                {new Date(selectedAlert.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {/* Alert Headline & Description */}
            <div className="space-y-2 text-left">
              <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white tracking-tight leading-snug">
                {selectedAlert.title}
              </h2>
              <div className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed bg-[#111114] light:bg-[#FFFFFF] p-4 rounded-2xl border border-gray-800/80 light:border-[#E5E0D5] space-y-2 shadow-xs">
                <p>{selectedAlert.description}</p>
                <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] text-[10px] text-gray-400 light:text-[#7A746E] flex items-center gap-1.5 font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                  <span>Consigne de sécurité : Évitez le périmètre et privilégiez les axes secondaires sécurisés.</span>
                </div>
              </div>
            </div>

            {/* Impact Zone & Geodetic Distance */}
            <div className="p-3.5 bg-[#111114] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] rounded-2xl flex items-start gap-3 text-left shadow-xs">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 flex items-center justify-center shrink-0 border border-[#D4AF37]/30">
                <MapPin className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#171513] dark:text-white">Zone d'Impact & Localisation</h4>
                  <span className="text-[10px] font-mono font-bold text-sky-400 light:text-sky-800 bg-sky-950/40 light:bg-sky-50 px-2 py-0.5 rounded-full border border-sky-800/50 light:border-sky-300">
                    {getDistanceToAlert(selectedAlert).text}
                  </span>
                </div>
                <p className="text-[11px] text-gray-300 light:text-[#57524D] font-medium">
                  {formatAlertTerritory(selectedAlert)}
                </p>
                {hasValidCoordinates(selectedAlert) ? (
                  <div className="flex items-center justify-between pt-1">
                    <p className="text-[10px] font-mono text-gray-400 light:text-[#7A746E]">
                      GPS: {selectedAlert.location.lat.toFixed(4)}, {selectedAlert.location.lng.toFixed(4)} • Rayon: {selectedAlert.radius}m
                    </p>
                    {onNavigateToMap && (
                      <button
                        onClick={() => {
                          const coords = { lat: selectedAlert.location.lat, lng: selectedAlert.location.lng };
                          closeAlertDetail();
                          onNavigateToMap(coords);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-black font-extrabold text-[10px] hover:bg-[#E6C65A] transition-all shrink-0 flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Voir sur la carte</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-[10px] font-mono text-gray-400 light:text-[#7A746E] italic">
                    Position géographique exacte non disponible
                  </p>
                )}
              </div>
            </div>

            {/* Intelligence Engine Evaluation Bar */}
            <div className="p-4 bg-gradient-to-b from-[#141418] to-[#0D0D10] light:from-[#FFFFFF] light:to-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-2xl space-y-3 text-left shadow-xs">
              <div className="flex items-center justify-between border-b border-gray-800/80 light:border-[#E5E0D5] pb-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
                  <h3 className="text-xs font-black text-[#171513] dark:text-white uppercase tracking-wider font-serif">Facteurs de Décision AfriSOS</h3>
                </div>
                <span className="text-[9px] font-mono text-gray-400 light:text-[#7A746E]">
                  {selectedAlert.sourceEventIds.length} source(s)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 bg-black/40 light:bg-[#FAF7F0] p-2.5 rounded-xl border border-gray-800/60 light:border-[#E5E0D5]">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-red-400 light:text-red-700 font-mono">SCORE DE RISQUE</span>
                    <span className="text-[#171513] dark:text-white font-mono font-black">{selectedAlert.riskScore}/100</span>
                  </div>
                  <div className="w-full bg-gray-800 light:bg-gray-200 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-gradient-to-r from-orange-500 to-red-500 h-full rounded-full transition-all" 
                      style={{ width: `${Math.min(100, selectedAlert.riskScore)}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-black/40 light:bg-[#FAF7F0] p-2.5 rounded-xl border border-gray-800/60 light:border-[#E5E0D5]">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-sky-400 light:text-sky-700 font-mono">CONFIANCE INTELLIGENCE</span>
                    <span className="text-[#171513] dark:text-white font-mono font-black">{selectedAlert.confidenceScore}%</span>
                  </div>
                  <div className="w-full bg-gray-800 light:bg-gray-200 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-gradient-to-r from-blue-500 to-sky-400 h-full rounded-full transition-all" 
                      style={{ width: `${Math.min(100, selectedAlert.confidenceScore)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-black/30 light:bg-[#F2EFE8] rounded-xl border border-gray-800/50 light:border-[#E5E0D5] text-[10px] text-gray-400 light:text-[#57524D] flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0 mt-0.5" />
                <span>
                  Cette alerte a été consolidée par l'algorithme AfriSOS à partir des signalements corroborés du secteur.
                </span>
              </div>
            </div>

            {/* Audit & Timeline Events */}
            <div className="space-y-2 text-left">
              <div className="flex items-center gap-1.5 px-1">
                <History className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                <span className="text-[10px] font-bold text-[#171513] dark:text-white uppercase tracking-wider font-mono">Chronologie des faits & Audits</span>
              </div>
              
              <div className="bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-2xl p-3 divide-y divide-gray-800/60 light:divide-[#E5E0D5] max-h-36 overflow-y-auto no-scrollbar font-mono text-[10px] shadow-xs">
                {audits.filter(aud => aud.alertId === selectedAlert.alertId).length === 0 ? (
                  <p className="text-[10px] text-gray-500 light:text-[#7A746E] italic p-2 text-center">Aucun audit historique supplémentaire.</p>
                ) : (
                  audits
                    .filter(aud => aud.alertId === selectedAlert.alertId)
                    .map(aud => (
                      <div key={aud.auditId} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                        <div className="flex justify-between text-gray-400 light:text-[#6B6661]">
                          <span className="font-bold text-[#D4AF37] light:text-[#8C6D14]">[{aud.action}] - {aud.actorRole}</span>
                          <span>{new Date(aud.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className="text-gray-300 light:text-[#57524D]">{aud.reason}</p>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Community Live Feedback Actions */}
            {selectedAlert.status === 'ACTIVE' && (
              <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] space-y-2.5">
                <h3 className="text-xs font-bold text-center text-[#171513] dark:text-white font-serif">Êtes-vous sur place ? Contribuez à la vérification :</h3>
                
                {actionSuccessMsg && (
                  <div className="p-2.5 bg-emerald-500/10 light:bg-emerald-50 border border-emerald-500/30 light:border-emerald-300 text-emerald-300 light:text-emerald-800 text-xs font-bold rounded-xl text-center animate-in fade-in">
                    {actionSuccessMsg}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleAcknowledge(selectedAlert.alertId)}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 light:border-[#D4AF37]/30 text-[#171513] dark:text-white transition-all space-y-1"
                  >
                    <ThumbsUp className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
                    <span className="text-[10px] font-bold">Je confirme</span>
                    <span className="text-[9px] text-gray-400 light:text-[#7A746E] font-mono">+{selectedAlert.acknowledgedCount || 0}</span>
                  </button>

                  <button
                    onClick={() => handleRejectAlert(selectedAlert.alertId, 'no_longer_exists')}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-gray-900 light:bg-[#F2EFE8] hover:bg-gray-800 border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] transition-all space-y-1 text-center"
                  >
                    <Eye className="w-4 h-4 text-sky-400 light:text-sky-600" />
                    <span className="text-[10px] font-bold">Non constaté</span>
                  </button>

                  <button
                    onClick={() => handleRejectAlert(selectedAlert.alertId, 'incorrect')}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-red-950/20 light:bg-red-50 hover:bg-red-950/30 border border-red-500/30 light:border-red-200 text-red-400 light:text-red-700 transition-all space-y-1 text-center"
                  >
                    <ThumbsDown className="w-4 h-4 text-red-500" />
                    <span className="text-[10px] font-bold">Incorrect</span>
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={closeAlertDetail}
              className="w-full py-3 rounded-2xl bg-gray-900 light:bg-[#F2EFE8] hover:bg-gray-800 light:hover:bg-[#E8E4DB] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white font-bold text-xs tracking-wide transition-all mt-4"
            >
              Fermer la fiche d'Alerte
            </button>

          </div>
        </div>
      )}

      {/* Guest Mode Proactive Banner */}
      {!isAuthenticated && (
        <div className="p-3.5 rounded-2xl bg-[#121216] light:bg-[#FFFDF8] border border-[#D4AF37]/30 light:border-[#D4AF37]/40 text-left space-y-2 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <div>
              <h4 className="text-xs font-black text-[#171513] dark:text-white font-serif">Mode Consultation Citoyenne</h4>
              <p className="text-[10px] text-gray-400 light:text-[#57524D]">Connectez-vous avec Google pour activer les alertes push instantanées et mémoriser vos zones personnalisées.</p>
            </div>
          </div>
          <button
            onClick={signInWithGoogle}
            className="w-full py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-sm"
          >
            <span>Connexion Google Sécurisée</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Main Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs shadow-xs">
        <button
          onClick={() => setActiveTab('feed')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'feed'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 light:text-[#171513] font-bold hover:text-white light:hover:text-black'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>Toutes ({alerts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('nearby')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'nearby'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 light:text-[#171513] font-bold hover:text-white light:hover:text-black'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>À Proximité ({processedAlerts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('preferences')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'preferences'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 light:text-[#171513] font-bold hover:text-white light:hover:text-black'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Mes Lieux</span>
        </button>
      </div>

      {/* TAB 1 & 2: ALERTS FEED / NEARBY */}
      {(activeTab === 'feed' || activeTab === 'nearby') && (
        <div className="space-y-3.5">
          
          {/* Search and Filters Drawer */}
          <div className="p-3.5 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800/90 light:border-[#E5E0D5] space-y-3 text-left shadow-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={`Rechercher une alerte (${selectedCity.name}, quartier, incident)...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/90 light:bg-[#F2EFE8] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {/* Severity Quick Filters */}
            {filterSeveritySub.visible && (
              <div className="space-y-1">
                {!filterSeveritySub.active && (
                  <span className="text-[9px] text-amber-500 font-black block mb-1 uppercase tracking-wider font-mono">
                    ⚠️ Filtrage par sévérité temporairement suspendu
                  </span>
                )}
                <div className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 ${!filterSeveritySub.active ? 'opacity-50 pointer-events-none' : ''}`}>
                  {[
                    { id: 'all', label: 'Toutes' },
                    { id: 'critique', label: '🔥 Critiques' },
                    { id: 'eleve', label: '⚠️ Urgentes' },
                    { id: 'modere', label: '⚡ Attention' },
                    { id: 'faible', label: 'ℹ️ Infos' }
                  ].map((s) => (
                    <button
                      key={s.id}
                      disabled={!filterSeveritySub.active}
                      onClick={() => setSeverityFilter(s.id as any)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold whitespace-nowrap border transition-all min-h-[44px] ${
                        severityFilter === s.id
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold shadow-xs'
                          : 'bg-gray-900 light:bg-[#FAF7F0] text-gray-400 light:text-[#171513] border-gray-800 light:border-[#D5CEBF] hover:text-white light:hover:text-black font-bold'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Status Quick Filters */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-gray-800/80 light:border-[#E5E0D5] pt-2 text-[10px] text-gray-400 light:text-[#7A746E] font-mono">
              <span className="shrink-0 font-bold text-gray-500 light:text-[#7A746E]">Statut :</span>
              {[
                { id: 'all', label: 'Tous' },
                { id: 'ACTIVE', label: 'En cours' },
                { id: 'RESOLVED', label: 'Terminées' },
                { id: 'EXPIRED', label: 'Expirées' }
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id as any)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    statusFilter === st.id
                      ? 'bg-gray-800 light:bg-[#E8E4DB] text-[#171513] dark:text-white font-extrabold underline decoration-[#D4AF37] decoration-2 underline-offset-4'
                      : 'hover:text-white light:hover:text-black'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Location Proximity Status Bar */}
          {activeTab === 'nearby' && (
            <div className="p-3 bg-[#111114] light:bg-[#FFFFFF] border border-[#D4AF37]/30 rounded-2xl flex items-center justify-between text-xs text-left shadow-xs">
              <div className="flex items-center gap-2">
                <Navigation className="w-3.5 h-3.5 text-[#D4AF37] animate-pulse" />
                <span className="text-[11px] text-gray-300 light:text-[#57524D]">
                  Périmètre de veille : <strong>{alertRadiusKm} km</strong> autour de {userLocation ? 'votre position GPS' : selectedCity.name}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {[1, 3, 5, 10].map(r => (
                  <button
                    key={r}
                    onClick={() => setAlertRadiusKm(r)}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-mono font-bold border ${
                      alertRadiusKm === r
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-gray-900 light:bg-[#F2EFE8] text-gray-400 light:text-[#57524D] border-gray-800 light:border-[#E5E0D5]'
                    }`}
                  >
                    {r}km
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Alerts List */}
          {(!officialStreamSub.active || !localBroadcastSub.active) && (
            <div className="space-y-2">
              {!officialStreamSub.active && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>Le flux officiel des alertes municipales est momentanément suspendu par la municipalité.</span>
                </div>
              )}
              {!localBroadcastSub.active && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>Les diffusions et signalements de proximité communautaires sont temporairement suspendus.</span>
                </div>
              )}
            </div>
          )}

          {processedAlerts.length === 0 ? (
            <div className="p-10 text-center bg-[#111114] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] text-gray-500 light:text-[#7A746E] space-y-2 shadow-xs">
              <ShieldAlert className="w-8 h-8 text-[#D4AF37] mx-auto opacity-40 animate-pulse" />
              <div className="space-y-0.5">
                <p className="text-xs font-black text-gray-300 light:text-[#171513]">Aucune alerte active dans ce périmètre</p>
                <p className="text-[10px]">La situation est calme. Restez connecté pour recevoir les notifications intelligentes.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {processedAlerts.map((alert) => {
                const distInfo = getDistanceToAlert(alert);
                const isCritical = alert.severity === 'critique' && alert.status === 'ACTIVE';
                const isOfficial = isFounderAuthor(alert);
                const isInactive = (isOfficial && !officialStreamSub.active) || (!isOfficial && !localBroadcastSub.active);

                return (
                  <div
                    key={alert.alertId}
                    onClick={() => {
                      if (isInactive) return;
                      openAlertDetail(alert);
                    }}
                    className={`p-4 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border cursor-pointer transition-all space-y-2.5 text-left active:scale-[0.99] shadow-xs ${
                      isInactive 
                        ? 'opacity-40 pointer-events-none select-none border-gray-800 light:border-gray-200' 
                        : isCritical
                        ? 'border-red-500/50 shadow-md shadow-red-950/30 ring-1 ring-red-500/30'
                        : 'border-gray-800/90 light:border-[#E5E0D5] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {getSeverityBadge(alert.severity)}
                        {getStatusBadge(alert.status)}
                        {alert.simulation && (
                          <span className="text-[9px] font-mono font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-600/60">
                            DÉMONSTRATION
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono font-bold text-sky-400 light:text-sky-800 bg-sky-950/30 light:bg-sky-50 px-2 py-0.5 rounded-full border border-sky-800/40 light:border-sky-300 shrink-0">
                        {distInfo.text}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white leading-snug">
                        {alert.title}
                      </h3>
                      <p className="text-xs text-gray-300 light:text-[#57524D] line-clamp-2 leading-relaxed">
                        {alert.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-[10px] text-gray-400 light:text-[#7A746E] font-mono">
                      <span className="flex items-center gap-1 text-gray-300 light:text-[#57524D] truncate max-w-[65%]">
                        <MapPin className="w-3 h-3 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                        <span className="truncate">{formatAlertTerritory(alert)}</span>
                      </span>
                      {hasValidCoordinates(alert) && onNavigateToMap ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateToMap({ lat: alert.location.lat, lng: alert.location.lng });
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[#D4AF37] text-black font-extrabold text-[9px] hover:bg-[#E6C65A] transition-all shrink-0 flex items-center gap-1"
                        >
                          <MapPin className="w-2.5 h-2.5" />
                          <span>Voir carte</span>
                        </button>
                      ) : (
                        <span className="flex items-center gap-1 text-[#D4AF37] light:text-[#8C6D14]">
                          <TrendingUp className="w-3 h-3" />
                          Confiance : {alert.confidenceScore}%
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      )}

      {/* TAB 3: PREFERENCES & MONITORED PLACES */}
      {activeTab === 'preferences' && (
        <div className="space-y-4 text-left">
          
          {/* Places Section */}
          <div className="p-4 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-2.5">
              <div>
                <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider">Lieux surveillés</h3>
                <p className="text-[10px] text-gray-400 light:text-[#7A746E]">Vos adresses clés, gardées ici comme repères. Pour être alerté automatiquement, ajoutez-les aussi dans Notifications → Lieux surveillés.</p>
              </div>
              <button
                onClick={() => setShowAddFavModal(true)}
                className="flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black hover:bg-[#F3C649]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {favorites.length === 0 ? (
                <div className="p-6 text-center bg-black/40 light:bg-[#FAF7F0] rounded-2xl border border-gray-800 light:border-[#E5E0D5] text-gray-500 light:text-[#7A746E] text-xs">
                  Aucun lieu configuré. Ajoutez votre domicile ou lieu de travail pour une surveillance personnalisée.
                </div>
              ) : (
                favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-gray-900 light:bg-[#F2EFE8] border border-gray-800 light:border-[#E5E0D5]">
                          {getFavIcon(fav.label)}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5">
                            {fav.customName}
                            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-gray-800 light:bg-[#E8E4DB] text-gray-400 light:text-[#57524D]">
                              {fav.label}
                            </span>
                          </h4>
                          <p className="text-[10px] text-gray-400 light:text-[#7A746E] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-[#D4AF37] light:text-[#A98720]" />
                            <span>{fav.address}</span>
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => toggleFavActive(fav.id)}
                        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                          fav.active ? 'bg-emerald-500' : 'bg-gray-800 light:bg-gray-300'
                        }`}
                      >
                        <div className={`w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                          fav.active ? 'translate-x-4.5' : 'translate-x-0'
                        }`} />
                      </button>
                    </div>

                    <div className="pt-2 border-t border-gray-800/60 light:border-[#E5E0D5] flex items-center justify-between text-[10px] text-gray-400 light:text-[#7A746E] font-mono">
                      <span>Rayon : <strong className="text-[#171513] dark:text-white">{fav.alertRadiusKm} km</strong></span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 5].map((r) => (
                          <button
                            key={r}
                            onClick={() => updateFavRadius(fav.id, r)}
                            className={`px-2 py-0.5 rounded-lg border ${
                              fav.alertRadiusKm === r
                                ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                                : 'bg-gray-900 light:bg-[#F2EFE8] text-gray-400 light:text-[#57524D] border-gray-800 light:border-[#E5E0D5]'
                            }`}
                          >
                            {r}km
                          </button>
                        ))}
                        <button
                          onClick={() => deleteFav(fav.id)}
                          className="p-1 text-gray-500 hover:text-red-400 ml-1.5"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Categories Filters Preferences */}
          <div className="p-4 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-xs">
            <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider border-b border-gray-800 light:border-[#E5E0D5] pb-2">
              Types d'alertes autorisés
            </h3>
            
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: 'accident', label: '🚗 Accidents de la route' },
                { id: 'inondation', label: '🌊 Inondations & Crues' },
                { id: 'incendie', label: '🔥 Incendies urbains' },
                { id: 'danger_routier', label: '⚠️ Dangers & Voies bloquées' },
                { id: 'coupure', label: '⚡ Coupures majeures CIE/SODECI' },
                { id: 'autre', label: '📢 Alertes Communautaires' }
              ].map((cat) => {
                const isEnabled = categoryPreferences[cat.id] !== false;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setCategoryPreferences(prev => ({ ...prev, [cat.id]: !isEnabled }))}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                      isEnabled
                        ? 'bg-[#D4AF37]/10 light:bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#171513] dark:text-white'
                        : 'bg-black/40 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-500 light:text-[#7A746E]'
                    }`}
                  >
                    <span className="text-[11px] font-medium leading-tight">{cat.label}</span>
                    <span className={`w-2 h-2 rounded-full ${isEnabled ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-gray-300'}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound & Physical Notification toggles */}
          <div className="p-4 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-gray-900 light:bg-[#F2EFE8] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720]">
                {soundVibrationEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
              </div>
              <div>
                <h4 className="text-xs font-bold text-[#171513] dark:text-white">Vibrations & Alertes Sonores</h4>
                <p className="text-[10px] text-gray-400 light:text-[#7A746E]">Émettre une impulsion haptique pour les urgences critiques.</p>
              </div>
            </div>

            <button
              onClick={() => {
                const next = !soundVibrationEnabled;
                setSoundVibrationEnabled(next);
                if (next) {
                  triggerHapticVibration([150, 50, 150]);
                }
              }}
              className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                soundVibrationEnabled ? 'bg-emerald-500' : 'bg-gray-800 light:bg-gray-300'
              }`}
            >
              <div className={`w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                soundVibrationEnabled ? 'translate-x-4.5' : 'translate-x-0'
              }`} />
            </button>
          </div>

        </div>
      )}

      {/* Add Favorite Place Modal */}
      {showAddFavModal && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 light:bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-[#121216] light:bg-[#FAF8F5] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 space-y-4 text-left shadow-xl">
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif">Ajouter un Lieu Surveillé</h3>
            
            <form onSubmit={handleAddFavorite} className="space-y-3">
              <div>
                <label className="text-[11px] text-gray-400 light:text-[#7A746E] block mb-1">Catégorie</label>
                <select
                  value={newFavLabel}
                  onChange={(e) => setNewFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white"
                >
                  <option value="Maison">Maison</option>
                  <option value="Travail">Travail</option>
                  <option value="École">École / Université</option>
                  <option value="Famille">Famille / Proches</option>
                  <option value="Autre">Autre Lieu</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-gray-400 light:text-[#7A746E] block mb-1">Nom du lieu</label>
                <input
                  type="text"
                  placeholder="Ex: Domicile Cocody, Bureau Plateau..."
                  value={newFavName}
                  onChange={(e) => setNewFavName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 light:text-[#7A746E] block mb-1">Quartier ou Adresse</label>
                <input
                  type="text"
                  placeholder="Ex: Riviera Palmeraie, Rue Ministre..."
                  value={newFavAddress}
                  onChange={(e) => setNewFavAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 light:text-[#7A746E] block mb-1">Rayon de surveillance</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 5].map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setNewFavRadius(r)}
                      className={`flex-1 py-2 rounded-xl text-xs font-mono font-bold border ${
                        newFavRadius === r
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                          : 'bg-gray-900 light:bg-[#F2EFE8] text-gray-400 light:text-[#57524D] border-gray-700 light:border-[#E5E0D5]'
                      }`}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFavModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-800 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] border light:border-[#E5E0D5] text-xs font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-extrabold shadow-sm"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
