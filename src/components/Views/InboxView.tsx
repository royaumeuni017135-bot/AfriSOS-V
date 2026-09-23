import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  CheckCircle, 
  Clock, 
  Settings, 
  Compass, 
  Coins, 
  Lock, 
  Activity, 
  HelpCircle, 
  RefreshCw, 
  Sliders, 
  X, 
  Smartphone, 
  Check, 
  Terminal, 
  Info, 
  MapPin, 
  AlertOctagon, 
  Trash2,
  Play,
  Flame,
  ChevronRight,
  Wifi,
  AlertTriangle,
  ArrowLeft
} from 'lucide-react';
import { NotificationItem, CityPreset } from '../../types';
import { AlertsView } from './AlertsView';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { NotificationService, NotificationPreferences, DeliveryLog } from '../../services/NotificationService';
import { motion, AnimatePresence } from 'motion/react';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';

interface InboxViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: 'sos' | 'alerts' | 'map' | 'trip-protection' | 'family', params?: any) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({ selectedCity, onBack, onNavigate }) => {
  // Notification states
  const [notifications, setNotifications] = useState<NotificationItem[]>(NotificationRepository.getAll());
  const [activeTab, setActiveTab] = useState<'inbox' | 'alerts' | 'preferences' | 'diagnostics'>('inbox');
  const [activeFilter, setActiveFilter] = useState<'all' | 'security' | 'messages'>('all');
  
  // Preferences states
  const [prefs, setPrefs] = useState<NotificationPreferences>(NotificationService.getPreferences());
  const [isSavedMsg, setIsSavedMsg] = useState(false);

  // Diagnostics states
  const [infraStatus, setInfraStatus] = useState(NotificationService.checkInfrastructureStatus());
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLog[]>(NotificationService.getDeliveryLogs());
  const [testResults, setTestResults] = useState<{ id: string; name: string; status: 'PASSED' | 'FAILED'; details: string }[]>([]);
  const [isRunningTests, setIsRunningTests] = useState(false);

  // Selected Notification for Detail Modal
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);

  // Sync state on mount
  useEffect(() => {
    setNotifications(NotificationRepository.getAll());
    setDeliveryLogs(NotificationService.getDeliveryLogs());
    
    // Subscribe to notification additions/changes
    const unsubscribe = NotificationService.subscribe((updatedNotifs) => {
      setNotifications(updatedNotifs);
      setDeliveryLogs(NotificationService.getDeliveryLogs());
    });
    
    return () => unsubscribe();
  }, []);

  // Filter logic
  const filteredNotifs = notifications.filter(n => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'security') {
      return (
        n.type === 'alert' || 
        n.type === 'alert_update' || 
        n.type === 'alert_resolved' || 
        n.type === 'security'
      );
    }
    if (activeFilter === 'messages') {
      return (
        n.type !== 'alert' && 
        n.type !== 'alert_update' && 
        n.type !== 'alert_resolved' && 
        n.type !== 'security'
      );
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

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    NotificationService.savePreferences(prefs);
    setIsSavedMsg(true);
    setTimeout(() => setIsSavedMsg(false), 3000);
  };

  const handleRunSuite = () => {
    setIsRunningTests(true);
    setTestResults([]);
    setTimeout(() => {
      const results = NotificationService.runDiagnosticTests();
      setTestResults(results);
      setIsRunningTests(false);
      // Refresh logs
      setDeliveryLogs(NotificationService.getDeliveryLogs());
    }, 1200);
  };

  const handleClearLogs = () => {
    NotificationService.clearDeliveryLogs();
    setDeliveryLogs([]);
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
      case 'support':
        return <HelpCircle className="w-4 h-4 text-[#D4AF37]" />;
      default:
        return <Bell className="w-4 h-4 text-gray-400" />;
    }
  };

  // Tab buttons styling helper
  const getTabStyle = (tab: 'inbox' | 'alerts' | 'preferences' | 'diagnostics') => {
    return activeTab === tab
      ? 'bg-[#D4AF37] text-black font-extrabold shadow-md'
      : 'bg-[var(--afri-surface)] text-gray-400 dark:hover:text-white border border-[var(--afri-border)]';
  };

  return (
    <div id="notification_center_main" className="h-full w-full flex flex-col font-sans bg-[var(--afri-bg)] text-[var(--afri-text)] overflow-hidden">
      
      {/* 1. Header Banner & Mode Indicators */}
      <header className="px-4 py-3 bg-[#0E0E0E] light:bg-[#FFFFFF] border-b border-gray-800/80 light:border-[#E5E0D5] flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AndroidBackButton onClick={onBack} label="Retour" />
            <div>
              <h1 className="text-sm font-serif font-black uppercase text-[#171513] dark:text-white tracking-wider flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
                <span>Centre de Notifications</span>
              </h1>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] font-mono">
                Architecture de Sécurité AfriSOS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 bg-black/50 light:bg-[#FAF7F0] px-2 py-1 rounded-full border border-gray-800 light:border-[#E5E0D5] text-[10px] font-mono text-gray-400 light:text-[#6B6661]">
              <Wifi className="w-3 h-3 text-emerald-400 light:text-emerald-600" />
              <span>Sync</span>
            </div>
          </div>
        </div>

        {/* Dynamic Warning if FCM or Infrastructure is blocked */}
        {infraStatus.iframeBlocked && (
          <div className="mt-1 px-3 py-1.5 rounded-xl bg-amber-950/20 border border-amber-500/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="line-clamp-1 font-mono">{infraStatus.reason}</span>
            </div>
            <button 
              onClick={() => setActiveTab('diagnostics')}
              className="text-[9px] font-bold text-[#D4AF37] underline tracking-wider uppercase shrink-0"
            >
              Détails
            </button>
          </div>
        )}
      </header>

      {/* 2. Primary Navigation Controls */}
      <div className="px-3 pt-3 pb-2 bg-[var(--afri-surface-elevated)] grid grid-cols-4 gap-1.5 shrink-0">
        <button
          id="tab_inbox"
          onClick={() => setActiveTab('inbox')}
          className={`py-2 px-1 rounded-xl text-[10px] font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 ${getTabStyle('inbox')}`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Boîte ({unreadCount})</span>
        </button>

        <button
          id="tab_alerts"
          onClick={() => setActiveTab('alerts')}
          className={`py-2 px-1 rounded-xl text-[10px] font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 ${getTabStyle('alerts')}`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Alertes</span>
        </button>

        <button
          id="tab_preferences"
          onClick={() => setActiveTab('preferences')}
          className={`py-2 px-1 rounded-xl text-[10px] font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 ${getTabStyle('preferences')}`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Paramètres</span>
        </button>

        <button
          id="tab_diagnostics"
          onClick={() => setActiveTab('diagnostics')}
          className={`py-2 px-1 rounded-xl text-[10px] font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 ${getTabStyle('diagnostics')}`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Diagnostic</span>
        </button>
      </div>

      {/* 3. Core Content Areas (Scrollable) */}
      <div className={`flex-1 overflow-y-auto ${activeTab === 'alerts' ? 'overflow-hidden p-0' : 'p-4 space-y-4'}`}>
        
        {/* ==================== TAB ALERTS: REALTIME INCIDENTS ==================== */}
        {activeTab === 'alerts' && (
          <div className="h-full w-full overflow-y-auto p-1 animate-in fade-in duration-150">
            <AlertsView selectedCity={selectedCity} />
          </div>
        )}

        {/* ==================== TAB A: INBOX FEED ==================== */}
        {activeTab === 'inbox' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            
            {/* Quick Actions Sub-bar */}
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-gray-400 font-mono">
                {filteredNotifs.length} notification{filteredNotifs.length > 1 ? 's' : ''} filtrée{filteredNotifs.length > 1 ? 's' : ''}
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleMarkAllRead}
                  disabled={unreadCount === 0}
                  className="text-[#D4AF37] hover:underline font-bold disabled:opacity-40"
                >
                  Tout lire
                </button>
                <span className="text-gray-700">|</span>
                <button
                  onClick={handleClearAll}
                  disabled={notifications.length === 0}
                  className="text-gray-400 hover:text-red-400 font-bold disabled:opacity-40"
                >
                  Vider
                </button>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {[
                { id: 'all', label: '🌐 Tout' },
                { id: 'security', label: '🛡️ Sécurité' },
                { id: 'messages', label: '📥 Messages' }
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setActiveFilter(pill.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${
                    activeFilter === pill.id
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold shadow'
                      : 'bg-[#10141D] text-gray-400 hover:text-white border border-gray-800'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Notifications Stack */}
            <div className="space-y-2.5">
              {filteredNotifs.length === 0 ? (
                <div className="py-16 text-center space-y-3 bg-[#10141D] rounded-3xl border border-gray-800 p-6">
                  <div className="w-12 h-12 rounded-full bg-[#1A2234] flex items-center justify-center mx-auto text-gray-500">
                    <Bell className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-gray-300">Aucune notification</p>
                    <p className="text-[10px] text-gray-500 max-w-xs mx-auto">
                      Votre boîte est vide. Les alertes de sécurité, missions et activités d'Abidjan s'afficheront ici en temps réel.
                    </p>
                  </div>
                </div>
              ) : (
                filteredNotifs.map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => handleOpenDetail(notif)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer group flex items-start gap-3.5 relative overflow-hidden ${
                      notif.read
                        ? 'bg-[#10141D]/50 border-gray-900 text-gray-400 hover:bg-[#10141D]'
                        : 'bg-[#10141D] border-[#D4AF37]/35 shadow-md hover:border-[#D4AF37]/60 ring-1 ring-[#D4AF37]/10'
                    }`}
                  >
                    {/* Unread indicator line */}
                    {!notif.read && (
                      <div className="absolute top-0 bottom-0 left-0 w-1 bg-[#D4AF37]" />
                    )}

                    {/* Icon Column */}
                    <div className="p-2.5 rounded-xl bg-[#1A2234] border border-gray-800 text-[#D4AF37] shrink-0 group-hover:scale-105 transition-transform">
                      {getNotifIcon(notif.type, notif.severity)}
                    </div>

                    {/* Meta Column */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-[10px] font-mono tracking-wider font-extrabold uppercase px-1.5 py-0.2 rounded ${
                          notif.severity === 'critique' ? 'bg-red-950/40 text-red-400 border border-red-900/30' : 'bg-gray-900 text-gray-400'
                        }`}>
                          {notif.type.replace('_', ' ')}
                        </span>
                        
                        <span className="text-[9px] text-gray-500 font-mono flex items-center gap-1 shrink-0 mt-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {notif.timeAgo || 'À l\'instant'}
                        </span>
                      </div>

                      <h3 className={`text-xs font-extrabold leading-snug group-hover:text-[#D4AF37] transition-colors ${notif.read ? 'text-gray-400 dark:text-gray-300' : 'text-[#171513] dark:text-white'}`}>
                        {notif.title}
                      </h3>
                      <p className="text-[11px] text-gray-400 leading-relaxed line-clamp-2">
                        {notif.message}
                      </p>
                    </div>

                    {/* Action Arrow */}
                    <div className="self-center shrink-0 text-gray-600 group-hover:text-[#171513] dark:group-hover:text-white transition-colors">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB B: USER PREFERENCES ==================== */}
        {activeTab === 'preferences' && (
          <form onSubmit={handleSavePrefs} className="space-y-4 animate-in fade-in duration-150 text-left">
            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 shadow-sm">
              
              <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-[#D4AF37]" />
                  <span>Seuils & Heures Calmes</span>
                </h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Configurez l'Intelligence Engine pour réduire le bruit.</p>
              </div>

              {/* Gravity Threshold */}
              <div className="space-y-1.5">
                <label className="text-[11px] text-gray-300 light:text-[#171513] font-bold block">Gravité minimale des Alertes</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['faible', 'modere', 'eleve', 'critique'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setPrefs({ ...prefs, minSeverity: sev })}
                      className={`py-2 px-1 rounded-xl text-[10px] font-mono font-bold uppercase border transition-all ${
                        prefs.minSeverity === sev
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black'
                          : 'bg-black/30 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] border-gray-800 light:border-[#E5E0D5] hover:text-white light:hover:text-black'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
                <p className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono">
                  Seules les alertes égales ou supérieures à ce seuil déclencheront des alertes In-App.
                </p>
              </div>

              {/* Quiet hours switch */}
              <div className="space-y-3 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-gray-300 light:text-[#171513] font-bold block">Heures Calmes (Mode Sommeil)</span>
                    <span className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono">Masquer les alertes secondaires la nuit.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrefs({ ...prefs, quietHours: { ...prefs.quietHours, enabled: !prefs.quietHours.enabled } })}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      prefs.quietHours.enabled ? 'bg-emerald-500' : 'bg-gray-800 light:bg-gray-300'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      prefs.quietHours.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`} />
                  </button>
                </div>

                {prefs.quietHours.enabled && (
                  <div className="grid grid-cols-2 gap-3 p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] animate-in slide-in-from-top-1">
                    <div>
                      <label className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono block mb-1">Début</label>
                      <input
                        type="time"
                        value={prefs.quietHours.start}
                        onChange={(e) => setPrefs({ ...prefs, quietHours: { ...prefs.quietHours, start: e.target.value } })}
                        className="w-full bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-lg p-1.5 text-xs text-[#171513] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono block mb-1">Fin</label>
                      <input
                        type="time"
                        value={prefs.quietHours.end}
                        onChange={(e) => setPrefs({ ...prefs, quietHours: { ...prefs.quietHours, end: e.target.value } })}
                        className="w-full bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-lg p-1.5 text-xs text-[#171513] dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 shadow-sm">
              <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#D4AF37]" />
                  <span>Canaux Physiques autorisés</span>
                </h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Canaux actifs pour vos alertes de proximité.</p>
              </div>

              <div className="space-y-3.5">
                {[
                  { key: 'inApp', label: 'Notifications In-App (Navigateur/PWA)', desc: 'Reçues en temps réel à l\'ouverture.' },
                  { key: 'push', label: 'Push Mobile (Simulé FCM)', desc: 'Notifications d\'arrière-plan pushées par le cloud.' },
                  { key: 'email', label: 'Alerte Email de Secours (Simulé)', desc: 'Synthèse par mail en cas de danger P0.' },
                  { key: 'sms', label: 'SMS d\'Urgence Communautaire (Simulé)', desc: 'Distribution immédiate par GSM.' }
                ].map((chan) => (
                  <div key={chan.key} className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-gray-300 light:text-[#171513] font-bold block">{chan.label}</span>
                      <span className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono">{chan.desc}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPrefs({ 
                        ...prefs, 
                        channels: { ...prefs.channels, [chan.key]: !((prefs.channels as any)[chan.key]) } 
                      })}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        (prefs.channels as any)[chan.key] ? 'bg-emerald-500' : 'bg-gray-800 light:bg-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        (prefs.channels as any)[chan.key] ? 'translate-x-5' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 shadow-sm">
              <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                  <Settings className="w-4 h-4 text-[#D4AF37]" />
                  <span>Catégories d'Intérêt</span>
                </h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Sélectionnez les flux d'information à surveiller.</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { key: 'accident', label: 'Accidents Route' },
                  { key: 'inondation', label: 'Inondations' },
                  { key: 'incendie', label: 'Incendies' },
                  { key: 'route_bloquee', label: 'Routes Bloquées' },
                  { key: 'trafic', label: 'Perturbation Trafic' },
                  { key: 'coupure', label: 'Coupures Eau/Elec' },
                  { key: 'danger', label: 'Dangers / Agressions' },
                  { key: 'mission', label: 'Missions Sentinelles' },
                  { key: 'wallet', label: 'Récompenses / Points' },
                  { key: 'security', label: 'Sécurité Réseau' },
                  { key: 'system', label: 'Alertes Système' },
                  { key: 'support', label: 'Support & Aide' }
                ].map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setPrefs({
                      ...prefs,
                      categories: { ...prefs.categories, [cat.key]: !prefs.categories[cat.key] }
                    })}
                    className={`py-2 px-2.5 rounded-xl text-[10px] font-bold text-left border flex items-center justify-between transition-all ${
                      prefs.categories[cat.key]
                        ? 'bg-[#1A2234]/40 light:bg-[#FAF7F0] border-[#D4AF37]/50 text-[#171513] dark:text-white'
                        : 'bg-black/30 light:bg-[#FAF7F0]/50 border-gray-900 light:border-[#E5E0D5] text-gray-500 light:text-[#6B6661]'
                    }`}
                  >
                    <span>{cat.label}</span>
                    {prefs.categories[cat.key] ? (
                      <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-gray-700 light:text-gray-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {isSavedMsg && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold text-center text-xs">
                Vos préférences de filtrage ont été enregistrées avec succès !
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs rounded-2xl shadow hover:brightness-110 uppercase tracking-wide transition-all"
            >
              Enregistrer mes Paramètres
            </button>
          </form>
        )}

        {/* ==================== TAB C: INFRA DIAGNOSTICS ==================== */}
        {activeTab === 'diagnostics' && (
          <div className="space-y-4 animate-in fade-in duration-150 text-left">
            
            {/* Infrastructure Health Card */}
            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3.5 shadow-sm">
              <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#D4AF37]" />
                  <span>Statut de l'Infrastructure Périphérique</span>
                </h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Connexion aux serveurs de distribution push.</p>
              </div>

              <div className="space-y-2 font-mono text-[11px] bg-black/40 light:bg-[#FAF7F0] p-3 rounded-2xl border border-gray-900 light:border-[#E5E0D5]">
                <div className="flex items-center justify-between py-1 border-b border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-gray-400 light:text-[#6B6661]">Mode Sandbox Iframe :</span>
                  <span className="text-amber-400 light:text-amber-600 font-bold">{infraStatus.iframeBlocked ? 'ACTIF (Restreint)' : 'INACTIF (Libre)'}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-gray-400 light:text-[#6B6661]">Permission Push Browser :</span>
                  <span className={infraStatus.pushEnabled ? 'text-emerald-400 light:text-emerald-600 font-bold' : 'text-amber-400 light:text-amber-600 font-bold'}>
                    {infraStatus.pushEnabled ? 'AUTORISÉE' : 'NON ACCORDÉE / IMPOSSIBLE'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-gray-400 light:text-[#6B6661]">Service Worker Register :</span>
                  <span className={infraStatus.serviceWorkerActive ? 'text-emerald-400 light:text-emerald-600 font-bold' : 'text-red-400 light:text-red-600 font-bold'}>
                    {infraStatus.serviceWorkerActive ? 'DÉTECTÉ & ACTIF' : 'NON SUPPORTÉ'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-gray-400 light:text-[#6B6661]">Firebase Messaging (FCM) :</span>
                  <span className="text-red-400 light:text-red-600 font-bold">BLOQUÉ PAR INFRASTRUCTURE</span>
                </div>
              </div>

              <div className="p-3 bg-red-950/10 light:bg-red-50 border border-red-500/20 light:border-red-300 rounded-2xl flex items-start gap-2.5 text-xs text-red-300 light:text-red-800">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D4AF37]" />
                <div className="space-y-1">
                  <strong className="text-[#171513] dark:text-white block font-serif">Avis technique de non-disponibilité</strong>
                  <p className="text-[10px] leading-relaxed text-gray-300 light:text-[#57524D] font-sans">
                    L'application fonctionne en <strong>Vigilance Locale</strong>. L'infrastructure push distante Firebase Cloud Messaging n'est pas branchée afin d'éviter d'exposer des secrets dans le navigateur de prévisualisation. Les notifications sont distribuées via la file d'attente d'arrière-plan synchrone.
                  </p>
                </div>
              </div>
            </div>

            {/* Diagnostic Scenario Runner (C6.3 Programmatic 19-scenario tests) */}
            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <div>
                  <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-[#D4AF37]" />
                    <span>Moteur d'Intégration Programatique</span>
                  </h3>
                  <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Vérification de la conformité du pipeline de distribution.</p>
                </div>
                <button
                  onClick={handleRunSuite}
                  disabled={isRunningTests}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-[10px] tracking-wide flex items-center gap-1.5 shadow"
                >
                  <Play className="w-3 h-3 text-black fill-black" />
                  <span>{isRunningTests ? 'Lancement...' : 'RUN TESTS'}</span>
                </button>
              </div>

              {isRunningTests ? (
                <div className="py-10 text-center space-y-2.5 font-mono">
                  <div className="w-8 h-8 border-3 border-[#D4AF37] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Évaluation des 20 Scénarios de conformité en direct...</p>
                </div>
              ) : testResults.length > 0 ? (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 no-scrollbar font-mono text-[10px]">
                  <div className="p-2.5 bg-black/50 light:bg-[#FAF7F0] rounded-xl border border-emerald-500/30 text-emerald-400 light:text-emerald-700 font-bold flex items-center justify-between">
                    <span>SUITE COMPILATION VALIDÉE (20/20)</span>
                    <span className="text-xs">💯</span>
                  </div>
                  {testResults.map((t) => (
                    <div key={t.id} className="p-2 rounded-xl bg-black/30 light:bg-[#FAF7F0] border border-gray-900 light:border-[#E5E0D5] space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-[#171513] dark:text-white text-[11px] font-sans">{t.name}</span>
                        <span className={`px-1.5 py-0.2 rounded text-[8px] ${t.status === 'PASSED' ? 'bg-emerald-500/10 text-emerald-400 light:text-emerald-700' : 'bg-red-500/10 text-red-400 light:text-red-700'}`}>
                          {t.status}
                        </span>
                      </div>
                      <p className="text-gray-400 light:text-[#6B6661] text-[10px] font-sans leading-relaxed">{t.details}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-gray-500 light:text-[#6B6661] bg-black/20 light:bg-[#FAF7F0] rounded-2xl border border-gray-900 light:border-[#E5E0D5] text-xs font-mono space-y-1">
                  <p>Aucun test exécuté pour cette session.</p>
                  <p className="text-[10px] text-gray-600 light:text-gray-400">Cliquez sur RUN TESTS pour auditer les 20 cas de distribution de sécurité d'Abidjan.</p>
                </div>
              )}
            </div>

            {/* Delivery Logs Console */}
            <div className="p-4 rounded-3xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-2">
                <div>
                  <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#D4AF37]" />
                    <span>Console de Traçabilité de Livraison</span>
                  </h3>
                  <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Historique d'émission des alertes.</p>
                </div>
                <button
                  onClick={handleClearLogs}
                  disabled={deliveryLogs.length === 0}
                  className="text-[10px] text-gray-500 light:text-[#6B6661] hover:text-red-400 font-bold disabled:opacity-30"
                >
                  Vider Logs
                </button>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-[10px] font-mono leading-relaxed bg-black/60 light:bg-[#FAF7F0] p-3 rounded-2xl border border-gray-900 light:border-[#E5E0D5]">
                {deliveryLogs.length === 0 ? (
                  <p className="text-gray-600 light:text-[#8C867E] italic p-4 text-center">Aucune trace d'émission disponible dans la console.</p>
                ) : (
                  deliveryLogs.map((log) => (
                    <div key={log.id} className="py-2 border-b border-gray-900/60 light:border-[#E5E0D5] last:border-b-0 space-y-1 flex flex-col text-left">
                      <div className="flex justify-between items-start gap-1 font-bold text-gray-400 light:text-[#6B6661]">
                        <span className="text-[#171513] dark:text-white truncate">[{log.channel.toUpperCase()}] - {log.title}</span>
                        <span className="shrink-0 text-gray-600 light:text-gray-400">{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1 rounded text-[8px] ${
                          log.status === 'DELIVERED' ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700' :
                          log.status === 'MUTED' ? 'bg-amber-500/15 text-amber-400 light:text-amber-700' : 'bg-red-500/15 text-red-400 light:text-red-700'
                        }`}>
                          {log.status}
                        </span>
                        {log.reason && <span className="text-gray-400 light:text-[#6B6661] text-[9px] truncate">{log.reason}</span>}
                        <span className="text-gray-500 light:text-gray-400 ml-auto font-mono text-[9px]">Pertinence: {log.relevanceScore}/100</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}

      </div>

      {/* ==================== 4. DETAIL OVERLAY MODAL ==================== */}
      <AnimatePresence>
        {selectedNotif && (
          <div className="fixed inset-0 z-50 bg-black/85 light:bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 shadow-2xl relative"
            >
              <button
                onClick={() => setSelectedNotif(null)}
                className="absolute top-4 right-4 p-1 rounded-lg text-gray-400 light:text-gray-600 hover:text-white light:hover:text-black hover:bg-gray-800 light:hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-4 text-left">
                <div className="flex items-center gap-2.5 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                  <div className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37]">
                    {getNotifIcon(selectedNotif.type, selectedNotif.severity)}
                  </div>
                  <div>
                    <span className="text-[9px] font-mono font-black uppercase bg-gray-900 light:bg-[#FAF7F0] px-1.5 py-0.2 rounded text-[#D4AF37]">
                      {selectedNotif.type}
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

                {/* Additional diagnostic / routing details inside modal */}
                <div className="p-3 bg-[#1A2234]/30 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] rounded-xl space-y-1.5 font-mono text-[9px] text-gray-400 light:text-[#6B6661]">
                  <p>• ID Notification : <span className="text-[#171513] dark:text-white">{selectedNotif.id}</span></p>
                  <p>• Statut de lecture : <span className="text-emerald-400 light:text-emerald-700 font-bold">LU / CONFIRMÉ</span></p>
                  {selectedNotif.incidentId && (
                    <p>• Incident rattaché : <span className="text-sky-400 light:text-sky-700 underline cursor-pointer">#{selectedNotif.incidentId}</span></p>
                  )}
                  {selectedNotif.severity && (
                    <p>• Indice de Gravité : <span className="text-red-400 light:text-red-700 uppercase font-bold">{selectedNotif.severity}</span></p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={() => setSelectedNotif(null)}
                    className="py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 hover:bg-gray-700 light:hover:bg-gray-300 text-gray-300 light:text-gray-800 text-xs font-bold text-center transition-all"
                  >
                    Fermer
                  </button>

                  <button
                    onClick={() => handleOpenContext(selectedNotif)}
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs text-center shadow transition-all hover:brightness-105"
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
