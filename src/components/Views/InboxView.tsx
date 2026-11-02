import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  CheckCircle, 
  Clock, 
  Lock, 
  Activity, 
  X, 
  MapPin, 
  Plus, 
  Flame, 
  ChevronRight, 
  Compass,
  Coins
} from 'lucide-react';
import { NotificationItem, CityPreset, FavoritePlace } from '../../types';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { NotificationService } from '../../services/NotificationService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { CITY_PRESETS } from '../../data/locations';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { motion, AnimatePresence } from 'motion/react';

interface InboxViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: 'sos' | 'alerts' | 'map' | 'trip-protection' | 'family', params?: any) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({ selectedCity, onBack, onNavigate }) => {
  // Sub-feature hooks
  const broadcastsSub = useSubFeature('inbox_broadcasts');
  const activitySub = useSubFeature('inbox_activity');

  // Notification states
  const [notifications, setNotifications] = useState<NotificationItem[]>(NotificationRepository.getAll());
  const [activeFilter, setActiveFilter] = useState<'all' | 'places' | 'security'>('all');
  
  // Monitored Places states
  const [monitoredPlaces, setMonitoredPlaces] = useState<FavoritePlace[]>(() => {
    const existing = ProtectedTripRepository.getFavoritePlaces();
    if (existing.length > 0) return existing;
    const defaults: FavoritePlace[] = [
      {
        id: 'fav_home',
        label: 'Domicile (Cocody)',
        customName: 'Domicile (Cocody)',
        address: 'Cocody Riviera, Abidjan',
        lat: 5.3599,
        lng: -3.9808,
        type: 'HOME',
        createdAt: new Date().toISOString()
      },
      {
        id: 'fav_work',
        label: 'Bureau (Plateau)',
        customName: 'Bureau (Plateau)',
        address: 'Plateau, Abidjan',
        lat: 5.3261,
        lng: -4.0210,
        type: 'WORK',
        createdAt: new Date().toISOString()
      }
    ];
    try {
      localStorage.setItem('afrisos_favorite_places_v1', JSON.stringify(defaults));
    } catch {}
    return defaults;
  });

  // Modal for adding a place
  const [isAddPlaceOpen, setIsAddPlaceOpen] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState('');
  const [newPlaceDistrict, setNewPlaceDistrict] = useState('Cocody');

  // Selected Notification for Detail Modal
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);

  // Sync notifications on mount and subscribe
  useEffect(() => {
    setNotifications(NotificationRepository.getAll());
    NotificationService.syncCitizenNotifications();

    const unsubscribe = NotificationService.subscribe((updatedNotifs) => {
      setNotifications(updatedNotifs);
    });

    return () => unsubscribe();
  }, []);

  // Filter logic
  const filteredNotifs = notifications.filter(n => {
    // Check sub-feature visibility
    const isBroadcast = ['alert', 'alert_update', 'alert_resolved', 'security'].includes(n.type);
    const isActivity = ['mission', 'sentinel', 'wallet', 'system'].includes(n.type);

    if (isBroadcast && !broadcastsSub.visible) return false;
    if (isActivity && !activitySub.visible) return false;

    if (activeFilter === 'all') return true;
    if (activeFilter === 'security') {
      return (
        n.type === 'alert' || 
        n.type === 'alert_update' || 
        n.type === 'alert_resolved' || 
        n.type === 'security' ||
        n.severity === 'critique' ||
        n.severity === 'eleve'
      );
    }
    if (activeFilter === 'places') {
      const text = `${n.title} ${n.message}`.toLowerCase();
      return monitoredPlaces.some(p => {
        const placeNameLower = (p.customName || p.label || '').toLowerCase();
        const addressLower = (p.address || '').toLowerCase();
        return text.includes(placeNameLower) || (addressLower && text.includes(addressLower.split(',')[0]));
      });
    }
    return true;
  });

  const unreadCount = notifications.filter(n => !n.read).length;

  // Actions
  const handleMarkAsRead = (id: string) => {
    const updated = notifications.map(n => {
      if (n.id === id) {
        return { ...n, read: true, status: 'READ' as const, readAt: new Date().toISOString() };
      }
      return n;
    });
    setNotifications(updated);
    NotificationRepository.saveAll(updated);
  };

  const handleMarkAllRead = () => {
    const updated = NotificationRepository.markAllRead();
    setNotifications(updated);
  };

  const handleClearAll = () => {
    NotificationRepository.saveAll([]);
    setNotifications([]);
  };

  const handleOpenDetail = (notif: NotificationItem) => {
    handleMarkAsRead(notif.id);
    setSelectedNotif(notif);
  };

  const handleOpenContext = (notif: NotificationItem) => {
    setSelectedNotif(null);
    if (!onNavigate) {
      onBack();
      return;
    }
    
    const titleUpper = (notif.title || '').toUpperCase();
    const msgUpper = (notif.message || '').toUpperCase();
    
    if (notif.type === 'security' && (titleUpper.includes('SOS') || msgUpper.includes('SOS'))) {
      onNavigate('sos');
    } else if (notif.alertId || notif.type === 'alert' || notif.type === 'alert_update' || notif.type === 'alert_resolved') {
      onNavigate('alerts', { alertId: notif.alertId });
    } else if (titleUpper.includes('TRAJET') || msgUpper.includes('TRAJET') || msgUpper.includes('ITINÉRAIRE') || titleUpper.includes('SUIVI')) {
      onNavigate('trip-protection');
    } else if (titleUpper.includes('CERCLE') || msgUpper.includes('CERCLE') || titleUpper.includes('FAMILIAL') || msgUpper.includes('FAMILIAL') || titleUpper.includes('FAMILLE')) {
      onNavigate('family');
    } else {
      onNavigate('map');
    }
  };

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaceName.trim()) return;

    const newPlace: FavoritePlace = {
      id: `fav_${Date.now()}`,
      label: newPlaceName.trim(),
      customName: newPlaceName.trim(),
      address: `${newPlaceDistrict}, ${selectedCity.name}`,
      lat: selectedCity.lat,
      lng: selectedCity.lng,
      city: selectedCity.name,
      type: 'OTHER',
      createdAt: new Date().toISOString()
    };

    const updated = await ProtectedTripRepository.saveFavoritePlace(newPlace);
    setMonitoredPlaces(updated);
    setNewPlaceName('');
    setIsAddPlaceOpen(false);
  };

  const handleDeletePlace = async (placeId: string) => {
    const updated = await ProtectedTripRepository.deleteFavoritePlace(placeId);
    setMonitoredPlaces(updated);
  };

  // Icon renderer based on type
  const getNotifIcon = (type: NotificationItem['type'], severity?: string) => {
    if (severity === 'critique') {
      return <Flame className="w-4 h-4 text-red-500 animate-pulse" />;
    }
    switch (type) {
      case 'alert':
      case 'alert_update':
        return <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />;
      case 'alert_resolved':
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'mission':
        return <Compass className="w-4 h-4 text-sky-400" />;
      case 'sentinel':
        return <Activity className="w-4 h-4 text-amber-500" />;
      case 'wallet':
        return <Coins className="w-4 h-4 text-[#D4AF37]" />;
      case 'security':
        return <Lock className="w-4 h-4 text-rose-400" />;
      case 'system':
        return <Activity className="w-4 h-4 text-gray-400" />;
      default:
        return <Bell className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div id="notification_center_main" className="h-full w-full flex flex-col font-sans bg-[var(--afri-bg)] text-[var(--afri-text)] overflow-hidden">
      
      {/* Scrollable Content (No Internal Header, No Back Button) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* 1. MODULE : LIEUX SURVEILLÉS */}
        <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-sm text-left">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider">
                  Lieux Surveillés
                </h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
                  Zones sous votre vigilance personnelle
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddPlaceOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black text-[11px] font-black flex items-center gap-1 transition-all shadow-xs shrink-0 cursor-pointer min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un lieu</span>
            </button>
          </div>

          {/* List of Monitored Places */}
          <div className="flex flex-wrap gap-2 pt-1">
            {monitoredPlaces.length === 0 ? (
              <p className="text-[10px] text-gray-500 italic">Aucun lieu surveillé configuré.</p>
            ) : (
              monitoredPlaces.map((place) => (
                <div 
                  key={place.id}
                  className="px-2.5 py-1.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center gap-2 text-xs"
                >
                  <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                  <span className="font-bold text-[#171513] dark:text-white text-[11px]">{place.customName || place.label}</span>
                  <button
                    type="button"
                    onClick={() => handleDeletePlace(place.id)}
                    className="p-0.5 text-gray-500 hover:text-red-400 transition-colors cursor-pointer ml-1"
                    title="Supprimer ce lieu"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 2. BARRE D'ACTIONS ET FILTRES */}
        <div className="space-y-2 text-left">
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="text-gray-400 font-mono text-[11px]">
              {filteredNotifs.length} notification{filteredNotifs.length > 1 ? 's' : ''} {unreadCount > 0 && `• ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0}
                className="text-[#D4AF37] light:text-[#A98720] hover:underline font-bold text-xs disabled:opacity-40 cursor-pointer"
              >
                Tout marquer comme lu
              </button>
              <span className="text-gray-700">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={notifications.length === 0}
                className="text-gray-400 hover:text-red-400 font-bold text-xs disabled:opacity-40 cursor-pointer"
              >
                Vider
              </button>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'all', label: '🌐 Toutes' },
              { id: 'places', label: '📍 Mes Lieux' },
              { id: 'security', label: '🚨 Sécurité & Urgences' }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveFilter(pill.id as any)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  activeFilter === pill.id
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold shadow-sm'
                    : 'bg-[#10141D] light:bg-[#FFFFFF] text-gray-400 light:text-[#6B6661] hover:text-white border border-gray-800 light:border-[#E5E0D5]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. FIL DE NOTIFICATIONS DE SÉCURITÉ */}
        <div className="space-y-2.5 text-left">
          {!broadcastsSub.active && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 light:text-amber-700 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Les diffusions d'urgence sont temporairement suspendues.</span>
            </div>
          )}
          {!activitySub.active && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 light:text-amber-700 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Le flux d'activité du réseau est temporairement suspendu.</span>
            </div>
          )}

          {filteredNotifs.length === 0 ? (
            <div className="py-12 text-center space-y-3 bg-[#10141D] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] p-6 shadow-xs">
              <div className="w-12 h-12 rounded-full bg-[#1A2234] light:bg-[#FAF7F0] flex items-center justify-center mx-auto text-gray-500">
                <Bell className="w-6 h-6 text-[#D4AF37]" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#171513] dark:text-gray-300">Aucune notification de sécurité</p>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661] max-w-xs mx-auto">
                  Vos alertes d'urgence, perturbations et événements concernant vos lieux surveillés s'afficheront ici.
                </p>
              </div>
            </div>
          ) : (
            filteredNotifs.map((notif) => {
              const isBroadcast = ['alert', 'alert_update', 'alert_resolved', 'security'].includes(notif.type);
              const isActivity = ['mission', 'sentinel', 'wallet', 'system'].includes(notif.type);
              const isNotifDisabled = (isBroadcast && !broadcastsSub.active) || (isActivity && !activitySub.active);

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (isNotifDisabled) return;
                    handleOpenDetail(notif);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden ${
                    isNotifDisabled ? 'opacity-40 pointer-events-none select-none' : 'cursor-pointer group'
                  } ${
                    notif.read
                      ? 'bg-[#10141D]/50 light:bg-[#FFFFFF]/70 border-gray-900 light:border-[#E5E0D5] text-gray-400 hover:bg-[#10141D]'
                      : 'bg-[#10141D] light:bg-[#FFFFFF] border-[#D4AF37]/35 light:border-[#D4AF37]/50 shadow-md hover:border-[#D4AF37] ring-1 ring-[#D4AF37]/10'
                  }`}
                >
                {/* Unread indicator bar */}
                {!notif.read && (
                  <div className="absolute top-0 bottom-0 left-0 w-1 bg-[#D4AF37]" />
                )}

                {/* Icon Column */}
                <div className="p-2.5 rounded-xl bg-[#1A2234] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] shrink-0 group-hover:scale-105 transition-transform">
                  {getNotifIcon(notif.type, notif.severity)}
                </div>

                {/* Meta Column */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-[9px] font-mono tracking-wider font-extrabold uppercase px-1.5 py-0.2 rounded ${
                      notif.severity === 'critique' ? 'bg-red-950/40 text-red-400 border border-red-900/30' : 
                      notif.severity === 'eleve' ? 'bg-amber-950/40 text-amber-400 border border-amber-900/30' :
                      'bg-gray-900 light:bg-gray-200 text-gray-400 light:text-gray-700'
                    }`}>
                      {notif.severity || notif.type.replace('_', ' ')}
                    </span>
                    
                    <span className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono flex items-center gap-1 shrink-0 mt-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      {notif.timeAgo || 'À l\'instant'}
                    </span>
                  </div>

                  <h3 className={`text-xs font-extrabold leading-snug group-hover:text-[#D4AF37] transition-colors ${notif.read ? 'text-gray-400 dark:text-gray-300' : 'text-[#171513] dark:text-white'}`}>
                    {notif.title}
                  </h3>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-relaxed line-clamp-2">
                    {notif.message}
                  </p>
                </div>

                {/* Action Arrow */}
                <div className="self-center shrink-0 text-gray-600 group-hover:text-[#171513] dark:group-hover:text-white transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>
              );
            })
          )}
        </div>

      </div>

      {/* MODAL : AJOUTER UN LIEU SURVEILLÉ */}
      <AnimatePresence>
        {isAddPlaceOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setIsAddPlaceOpen(false)}
                className="absolute top-4 right-4 p-1 rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <form onSubmit={handleAddPlace} className="space-y-4">
                <div className="flex items-center gap-2.5 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                  <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white">
                      Ajouter un lieu surveillé
                    </h3>
                    <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
                      Mettez une zone sous votre vigilance personnelle
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-gray-300 light:text-[#171513] block mb-1">
                      Nom du lieu
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Domicile, Bureau, Riviera 3..."
                      value={newPlaceName}
                      onChange={(e) => setNewPlaceName(e.target.value)}
                      className="w-full bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-xl p-2.5 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-300 light:text-[#171513] block mb-1">
                      Commune / Quartier
                    </label>
                    <select
                      value={newPlaceDistrict}
                      onChange={(e) => setNewPlaceDistrict(e.target.value)}
                      className="w-full bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-xl p-2.5 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none"
                    >
                      {CITY_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.name} className="bg-[#10141D] text-white">
                          {preset.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddPlaceOpen(false)}
                    className="py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 text-gray-300 light:text-gray-800 text-xs font-bold text-center cursor-pointer"
                  >
                    Annuler
                  </button>

                  <button
                    type="submit"
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs text-center shadow transition-all hover:brightness-105 cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DETAIL OVERLAY MODAL (0 TECHNICAL IDS) */}
      <AnimatePresence>
        {selectedNotif && (
          <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="absolute top-4 right-4 p-1 rounded-lg text-gray-400 light:text-gray-600 hover:text-white light:hover:text-black transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-4">
                <div className="flex items-center gap-2.5 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                  <div className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37]">
                    {getNotifIcon(selectedNotif.type, selectedNotif.severity)}
                  </div>
                  <div>
                    <span className="text-[9px] font-mono font-black uppercase bg-gray-900 light:bg-[#FAF7F0] px-1.5 py-0.2 rounded text-[#D4AF37]">
                      {selectedNotif.severity || selectedNotif.type.replace('_', ' ')}
                    </span>
                    <h4 className="text-[10px] text-gray-500 light:text-[#6B6661] font-mono mt-0.5">
                      {selectedNotif.timeAgo || 'À l\'instant'}
                    </h4>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white leading-snug">
                    {selectedNotif.title}
                  </h3>
                  <p className="text-xs text-gray-300 light:text-[#4A4642] leading-relaxed whitespace-pre-wrap bg-black/40 light:bg-[#FAF7F0] p-3.5 rounded-xl border border-gray-900 light:border-[#E5E0D5]">
                    {selectedNotif.message}
                  </p>
                </div>

                {/* Clean human metadata without technical IDs */}
                <div className="p-3 bg-[#1A2234]/30 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] rounded-xl space-y-1.5 text-xs text-gray-400 light:text-[#6B6661]">
                  {selectedNotif.severity && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold">Niveau de gravité :</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        selectedNotif.severity === 'critique' ? 'bg-red-950/60 text-red-400 border border-red-800/40' :
                        selectedNotif.severity === 'eleve' ? 'bg-amber-950/60 text-amber-400 border border-amber-800/40' :
                        'bg-gray-800 text-gray-300'
                      }`}>
                        {selectedNotif.severity}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold">Zone concernée :</span>
                    <span className="text-gray-200 light:text-gray-800 font-semibold">{selectedCity?.name || 'Abidjan'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedNotif(null)}
                    className="py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 hover:bg-gray-700 light:hover:bg-gray-300 text-gray-300 light:text-gray-800 text-xs font-bold text-center transition-all cursor-pointer"
                  >
                    Fermer
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenContext(selectedNotif)}
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs text-center shadow transition-all hover:brightness-105 cursor-pointer"
                  >
                    Ouvrir Contexte
                  </button>
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
