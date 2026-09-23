import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  CheckCircle, 
  Clock, 
  ChevronRight, 
  X, 
  Wifi, 
  AlertTriangle,
  Wallet,
  User,
  MapPin,
  Shield,
  Zap
} from 'lucide-react';
import { NotificationItem, CityPreset } from '../../types';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { NotificationService } from '../../services/NotificationService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { motion, AnimatePresence } from 'motion/react';

interface NotificationsViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: 'sos' | 'alerts' | 'map' | 'trip-protection' | 'family', params?: any) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ selectedCity, onBack, onNavigate }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>(NotificationRepository.getAll());
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);

  useEffect(() => {
    setNotifications(NotificationRepository.getAll());
    const unsubscribe = NotificationService.subscribe((updatedNotifs) => {
      setNotifications(updatedNotifs);
    });
    return () => unsubscribe();
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAsRead = (id: string) => {
    const updated = notifications.map(n => n.id === id ? { ...n, read: true, status: 'READ' as const, readAt: new Date().toISOString() } : n);
    setNotifications(updated);
    NotificationRepository.saveAll(updated);
  };

  const handleOpenDetail = (notif: NotificationItem) => {
    handleMarkAsRead(notif.id);
    // Logic to navigate if deepLink or alertId exists
    if (notif.alertId || notif.incidentId) {
      onNavigate?.('alerts', { alertId: notif.alertId || notif.incidentId });
    } else if (notif.type === 'wallet') {
      // onNavigate?.('wallet'); // Not implemented in prop yet
    } else {
      setSelectedNotif(notif);
    }
  };

  const getNotifIcon = (type: NotificationItem['type'], severity?: string) => {
    switch (type) {
      case 'alert': 
      case 'alert_update': 
        return <ShieldAlert className={`w-4 h-4 ${severity === 'critique' ? 'text-red-500 animate-pulse' : 'text-[#D4AF37]'}`} />;
      case 'alert_resolved': 
        return <CheckCircle className="w-4 h-4 text-emerald-500" />;
      case 'wallet':
        return <Wallet className="w-4 h-4 text-blue-500" />;
      case 'system':
      case 'security':
        return <Shield className="w-4 h-4 text-indigo-500" />;
      case 'activity':
      case 'community':
        return <Zap className="w-4 h-4 text-amber-500" />;
      default: 
        return <Bell className="w-4 h-4 text-[#6B6661]" />;
    }
  };

  const getTimeLabel = (timeStr: string) => {
    return timeStr; // Simplifié pour le mock
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans transition-colors duration-300">
      {/* Header Android-First */}
      <header className="px-4 py-3 bg-[#FFFFFF] dark:bg-[#0E0E0E] border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <AndroidBackButton onClick={onBack} label="Retour" />
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-black font-serif uppercase tracking-tight truncate">
              Notifications
            </h1>
            <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-medium truncate">
              {unreadCount > 0 ? `${unreadCount} nouveaux messages` : 'Aucun nouveau message'}
            </p>
          </div>
        </div>
        {notifications.length > 0 && (
          <button 
            onClick={() => {
              const updated = notifications.map(n => ({ ...n, read: true }));
              setNotifications(updated);
              NotificationRepository.saveAll(updated);
            }}
            className="text-[10px] font-black text-[#D4AF37] uppercase tracking-tighter"
          >
            Tout lire
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-3">
        {notifications.length === 0 ? (
          <div className="py-20 flex flex-col items-center text-center space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="w-20 h-20 rounded-full bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-center shadow-inner">
              <Bell className="w-8 h-8 text-[#D4AF37] opacity-20" />
            </div>
            <div className="space-y-1 px-8">
              <h3 className="text-sm font-black font-serif">C'est le calme plat</h3>
              <p className="text-[11px] text-[#6B6661] dark:text-gray-400 leading-relaxed">
                Vos alertes personnalisées et événements système apparaîtront ici.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((notif) => (
              <button 
                key={notif.id} 
                onClick={() => handleOpenDetail(notif)} 
                className={`w-full p-4 rounded-2xl border text-left transition-all flex items-start gap-3.5 group active:scale-[0.98] ${
                  notif.read 
                    ? 'bg-[#FFFFFF] dark:bg-[#10141D]/50 border-[#E5E0D5] dark:border-gray-900 shadow-sm' 
                    : 'bg-[#FFFFFF] dark:bg-[#10141D] border-[#D4AF37]/35 shadow-md ring-1 ring-[#D4AF37]/10'
                }`}
              >
                <div className={`p-2.5 rounded-xl border shrink-0 transition-colors ${
                  notif.read 
                    ? 'bg-[#FAF7F0] dark:bg-[#1A2234] border-[#E5E0D5] dark:border-gray-800' 
                    : 'bg-[#D4AF37]/10 border-[#D4AF37]/20'
                }`}>
                  {getNotifIcon(notif.type, notif.severity)}
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className={`text-xs font-black truncate leading-tight ${notif.read ? 'text-[#57524D] dark:text-gray-400' : 'text-[#171513] dark:text-white'}`}>
                      {notif.title}
                    </h3>
                    <span className="text-[9px] font-medium text-[#8C867E] dark:text-gray-500 whitespace-nowrap">
                      {getTimeLabel(notif.timeAgo)}
                    </span>
                  </div>
                  <p className={`text-[11px] leading-relaxed line-clamp-2 ${notif.read ? 'text-[#8C867E] dark:text-gray-500' : 'text-[#6B6661] dark:text-gray-300'}`}>
                    {notif.message}
                  </p>
                </div>
                
                {!notif.read && (
                  <div className="w-2 h-2 rounded-full bg-[#D4AF37] self-center shrink-0 shadow-[0_0_8px_rgba(212,175,55,0.5)]" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Detail Modal / Overlay if selected */}
      <AnimatePresence>
        {selectedNotif && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedNotif(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-lg bg-[#FFFFFF] dark:bg-[#0E0E0E] rounded-t-[32px] p-6 shadow-2xl border-t border-[#E5E0D5] dark:border-gray-800 safe-pb"
            >
              <div className="w-12 h-1.5 bg-[#E5E0D5] dark:bg-gray-800 rounded-full mx-auto mb-6" />
              
              <div className="flex items-start gap-4 mb-6">
                <div className="p-3.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 text-[#D4AF37]">
                  {getNotifIcon(selectedNotif.type, selectedNotif.severity)}
                </div>
                <div className="flex-1">
                  <h2 className="text-base font-black font-serif leading-tight mb-1">{selectedNotif.title}</h2>
                  <p className="text-[10px] font-bold text-[#D4AF37] uppercase tracking-wider">{selectedNotif.type}</p>
                </div>
                <button 
                  onClick={() => setSelectedNotif(null)}
                  className="p-2 rounded-full bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] hover:text-[#171513]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900/50 border border-[#E5E0D5] dark:border-gray-800 mb-6">
                <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed font-medium">
                  {selectedNotif.message}
                </p>
                {selectedNotif.body && (
                  <p className="mt-3 text-[11px] text-[#6B6661] dark:text-gray-400">
                    {selectedNotif.body}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#8C867E] mb-6 px-1">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  <span>Reçu {selectedNotif.timeAgo}</span>
                </div>
                {selectedNotif.targetCity && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3" />
                    <span>{selectedNotif.targetCity}</span>
                  </div>
                )}
              </div>

              <button 
                onClick={() => setSelectedNotif(null)}
                className="w-full py-4 rounded-2xl bg-[#171513] dark:bg-[#D4AF37] text-white dark:text-black font-black text-sm uppercase tracking-widest shadow-xl active:scale-[0.98] transition-all"
              >
                Fermer
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
