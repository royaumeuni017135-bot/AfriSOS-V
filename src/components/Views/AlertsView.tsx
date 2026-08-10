import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  MapPin, 
  Home, 
  Briefcase, 
  GraduationCap, 
  Heart, 
  Plus, 
  Sliders, 
  AlertTriangle, 
  Check, 
  Trash2,
  ShieldAlert,
  Search,
  Activity,
  CheckCircle,
  X,
  History,
  TrendingUp,
  ThumbsUp,
  ThumbsDown,
  Eye,
  Info,
  Clock
} from 'lucide-react';
import { FavoritePlace, NotificationItem, CityPreset, Alert, AlertStatus, AlertAudit } from '../../types';
import { getStoredFavorites, saveFavorites, getStoredNotifications, saveNotifications } from '../../utils/storage';
import { AlertRepository } from '../../repositories/AlertRepository';
import { AlertLifecycle } from '../../services/AlertCommandCenter';

interface AlertsViewProps {
  selectedCity: CityPreset;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ selectedCity }) => {
  const [favorites, setFavorites] = useState<FavoritePlace[]>(getStoredFavorites());
  const [notifications, setNotifications] = useState<NotificationItem[]>(getStoredNotifications());
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [audits, setAudits] = useState<AlertAudit[]>([]);
  const [activeTab, setActiveTab] = useState<'notifs' | 'alerts_feed' | 'favorites'>('alerts_feed');
  const [showAddFavModal, setShowAddFavModal] = useState(false);
  
  // Alert feed filters
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critique' | 'eleve' | 'modere' | 'faible'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'RESOLVED' | 'EXPIRED' | 'PENDING_REVIEW'>('all');
  
  // Selected alert for detail view
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);

  // New favorite form state
  const [newFavLabel, setNewFavLabel] = useState<FavoritePlace['label']>('Maison');
  const [newFavName, setNewFavName] = useState('');
  const [newFavAddress, setNewFavAddress] = useState('');
  const [newFavRadius, setNewFavRadius] = useState(2);

  // Feedback action state
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Load alerts and audits on mount and when changes occur
  const loadAlertData = () => {
    // Only fetch alerts that are visible to normal users (e.g. not PENDING_REVIEW or CANCELLED, unless they were creator)
    const allAlerts = AlertRepository.getAll();
    const visibleAlerts = allAlerts.filter(a => a.status !== 'PENDING_REVIEW' && a.status !== 'CANCELLED');
    setAlerts(visibleAlerts);
    setAudits(AlertRepository.getAudits());
  };

  useEffect(() => {
    loadAlertData();
  }, []);

  // Back history popstate handling for closing detail views
  useEffect(() => {
    const handlePop = () => {
      setSelectedAlert(null);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const openAlertDetail = (alert: Alert) => {
    window.history.pushState({ modal: 'alert_detail' }, '');
    setSelectedAlert(alert);
  };

  const closeAlertDetail = () => {
    window.history.back();
    setSelectedAlert(null);
  };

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

  // Feedback responses to alert
  const handleAcknowledge = (alertId: string) => {
    const { success, count } = AlertLifecycle.acknowledgeAlert(alertId, 'user_guest_1');
    if (success) {
      loadAlertData();
      if (selectedAlert?.alertId === alertId) {
        setSelectedAlert(prev => prev ? { ...prev, acknowledgedCount: count } : null);
      }
      setActionSuccessMsg("Merci ! Votre confirmation a bien été prise en compte par l'Intelligence Engine.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  // Reject / No longer happening / False alarm feedback
  const handleRejectAlert = (alertId: string, flag: 'no_longer_exists' | 'incorrect') => {
    // Adds an audit log and simulates updating confidence
    const alert = AlertRepository.getAll().find(a => a.alertId === alertId);
    if (alert) {
      const currentConf = alert.confidenceScore || 50;
      // Drop confidence
      const newConf = Math.max(10, currentConf - 12);
      AlertRepository.updateAlert(alertId, { confidenceScore: newConf });
      AlertRepository.addAudit({
        actorId: 'user_guest_1',
        actorRole: 'USER',
        action: 'UPDATE',
        alertId,
        reason: `Signalement utilisateur : ${flag === 'incorrect' ? 'Information Incorrecte' : 'Problème non constaté'}. Impact Confiance (-12%)`
      });
      loadAlertData();
      if (selectedAlert?.alertId === alertId) {
        setSelectedAlert(prev => prev ? { ...prev, confidenceScore: newConf } : null);
      }
      setActionSuccessMsg("Signalement envoyé. Nos analystes et Sentinelles Or vérifient l'information.");
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  // Filtering alerts
  const filteredAlerts = alerts.filter(alert => {
    const matchesSearch = 
      alert.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      alert.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (alert.location.district || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesSeverity = severityFilter === 'all' || alert.severity === severityFilter;
    const matchesStatus = statusFilter === 'all' || alert.status === statusFilter;

    return matchesSearch && matchesSeverity && matchesStatus;
  });

  const getSeverityStyle = (severity: string) => {
    switch (severity) {
      case 'critique':
        return 'bg-red-500/10 text-red-400 border border-red-500/30';
      case 'eleve':
        return 'bg-orange-500/10 text-orange-400 border border-orange-500/30';
      case 'modere':
        return 'bg-yellow-500/10 text-[#D4AF37] border border-yellow-500/30';
      default:
        return 'bg-gray-500/10 text-gray-400 border border-gray-500/30';
    }
  };

  const getStatusStyle = (status: AlertStatus) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-red-500 text-white animate-pulse';
      case 'RESOLVED':
        return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'EXPIRED':
        return 'bg-gray-500/20 text-gray-400 border border-gray-500/20';
      default:
        return 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30';
    }
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Alert Detail View Overlay */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 bg-[#000000] overflow-y-auto px-4 py-6 flex flex-col font-sans text-[#F5F1E6]">
          <div className="flex items-center justify-between border-b border-gray-800 pb-4 mb-4">
            <button 
              onClick={closeAlertDetail}
              className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white"
            >
              <X className="w-4 h-4" />
              <span>Retour au flux</span>
            </button>
            <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-1 rounded-full border border-[#D4AF37]/30">
              ID: {selectedAlert.alertId}
            </span>
          </div>

          <div className="space-y-5 max-w-lg mx-auto w-full flex-1">
            
            {/* Severity and Status Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider ${getSeverityStyle(selectedAlert.severity)}`}>
                {selectedAlert.severity}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider ${getStatusStyle(selectedAlert.status)}`}>
                {selectedAlert.status}
              </span>
              <span className="text-[10px] text-gray-400 font-mono flex items-center gap-1 ml-auto">
                <Clock className="w-3 h-3" />
                {new Date(selectedAlert.createdAt).toLocaleDateString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {/* Title & Desc */}
            <div className="space-y-2">
              <h2 className="text-lg font-black font-serif text-white tracking-tight leading-snug">
                {selectedAlert.title}
              </h2>
              <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap bg-[#121212] p-4 rounded-2xl border border-gray-800">
                {selectedAlert.description}
              </p>
            </div>

            {/* Location block */}
            <div className="p-3.5 bg-[#121212] border border-gray-800 rounded-2xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-white">Zone Impactée</h4>
                <p className="text-[11px] text-gray-300">
                  {selectedAlert.location.addressName || 'Secteur Indiqué'} • {selectedAlert.location.district}, {selectedAlert.location.city}
                </p>
                <p className="text-[10px] font-mono text-gray-400">
                  Coordonnées: {selectedAlert.location.lat.toFixed(4)}, {selectedAlert.location.lng.toFixed(4)} • Rayon d'impact: {selectedAlert.radius}m
                </p>
              </div>
            </div>

            {/* C5.1 & C5.2 INTELLIGENCE SCORES CARD */}
            <div className="p-4 bg-gradient-to-b from-[#121212] to-[#0A0A0A] border border-gray-800 rounded-2xl space-y-3.5">
              <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
                <Activity className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-xs font-black text-white uppercase tracking-wider font-serif">Facteurs de Décision (AfriSOS AI Engine)</h3>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-red-400">SCORE DE RISQUE</span>
                    <span className="text-white font-mono font-black">{selectedAlert.riskScore}/100</span>
                  </div>
                  <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-red-500 h-full rounded-full transition-all" 
                      style={{ width: `${selectedAlert.riskScore}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-sky-400">INDICE DE CONFIANCE</span>
                    <span className="text-white font-mono font-black">{selectedAlert.confidenceScore}%</span>
                  </div>
                  <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-sky-500 h-full rounded-full transition-all" 
                      style={{ width: `${selectedAlert.confidenceScore}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-black/40 rounded-xl border border-gray-900 text-[11px] text-gray-400 leading-relaxed flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Évaluation d'origine :</strong> {selectedAlert.engineVersion} • Cette alerte regroupe <strong>{selectedAlert.sourceEventIds.length} signalements</strong> de sources différentes à proximité.
                </span>
              </div>
            </div>

            {/* Audit Logs of the Alert */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-1">
                <History className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="text-[11px] font-bold text-white uppercase tracking-wider font-mono">Historique des Audits Souverains</span>
              </div>
              
              <div className="bg-[#121212] border border-gray-800 rounded-2xl p-3 divide-y divide-gray-800/60 max-h-36 overflow-y-auto no-scrollbar">
                {audits.filter(aud => aud.alertId === selectedAlert.alertId).length === 0 ? (
                  <p className="text-[10px] text-gray-500 italic p-2 text-center">Aucune trace d'audit enregistrée.</p>
                ) : (
                  audits
                    .filter(aud => aud.alertId === selectedAlert.alertId)
                    .map(aud => (
                      <div key={aud.auditId} className="py-2 first:pt-0 last:pb-0 text-[10px] space-y-0.5">
                        <div className="flex justify-between text-gray-400 font-mono">
                          <span className="font-bold text-white">[{aud.action}] - {aud.actorRole} ({aud.actorId.substring(0, 10)})</span>
                          <span>{new Date(aud.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className="text-gray-300">{aud.reason}</p>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Interactive Feedback Actions for Communities */}
            {selectedAlert.status === 'ACTIVE' && (
              <div className="pt-2 border-t border-gray-800 space-y-3">
                <h3 className="text-xs font-bold text-center text-white font-serif">Aidez à calibrer l'Intelligence en direct :</h3>
                
                {actionSuccessMsg && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold rounded-xl text-center">
                    {actionSuccessMsg}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleAcknowledge(selectedAlert.alertId)}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-white transition-all space-y-1"
                  >
                    <ThumbsUp className="w-4 h-4 text-[#D4AF37]" />
                    <span className="text-[10px] font-bold">Je confirme</span>
                    <span className="text-[9px] text-gray-400 font-mono">+{selectedAlert.acknowledgedCount || 0}</span>
                  </button>

                  <button
                    onClick={() => handleRejectAlert(selectedAlert.alertId, 'no_longer_exists')}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-gray-300 transition-all space-y-1 text-center"
                  >
                    <Eye className="w-4 h-4 text-sky-400" />
                    <span className="text-[10px] font-bold">Non constaté</span>
                  </button>

                  <button
                    onClick={() => handleRejectAlert(selectedAlert.alertId, 'incorrect')}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-red-950/10 hover:bg-red-950/20 border border-red-500/20 text-red-400 transition-all space-y-1 text-center"
                  >
                    <ThumbsDown className="w-4 h-4 text-red-500" />
                    <span className="text-[10px] font-bold">Incorrect</span>
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={closeAlertDetail}
              className="w-full py-3.5 rounded-2xl bg-gray-900 hover:bg-gray-800 border border-gray-800 text-white font-bold text-xs tracking-wide transition-all mt-6"
            >
              Fermer la fiche d'Alerte
            </button>

          </div>
        </div>
      )}

      {/* Top Toggle Pills */}
      <div className="flex p-1 rounded-2xl bg-[#121212] border border-gray-800">
        <button
          onClick={() => setActiveTab('alerts_feed')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'alerts_feed'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          🚨 Alertes Officielles ({filteredAlerts.length})
        </button>

        <button
          onClick={() => setActiveTab('notifs')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'notifs'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          🔔 Notifications
        </button>

        <button
          onClick={() => setActiveTab('favorites')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'favorites'
              ? 'bg-[#D4AF37] text-black shadow font-extrabold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          📍 Mes Lieux ({favorites.length})
        </button>
      </div>

      {/* Tab 0: OFFICIAL ALERT FEED */}
      {activeTab === 'alerts_feed' && (
        <div className="space-y-4">
          
          {/* Filters & Search Block */}
          <div className="p-4 rounded-3xl bg-[#121212] border border-gray-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrer les alertes d'Abidjan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {[
                { id: 'all', label: 'Toutes' },
                { id: 'critique', label: '🔥 Critiques' },
                { id: 'eleve', label: '⚠️ Élevées' },
                { id: 'modere', label: '⚡ Moyennes' }
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSeverityFilter(s.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold whitespace-nowrap border transition-all ${
                    severityFilter === s.id
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
                      : 'bg-gray-900 text-gray-400 border-gray-800 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-gray-800/80 pt-2 text-[10px] text-gray-400 font-mono">
              <span className="shrink-0 font-bold">Statut :</span>
              {[
                { id: 'all', label: 'Tout' },
                { id: 'ACTIVE', label: 'Actives' },
                { id: 'RESOLVED', label: 'Résolues' },
                { id: 'EXPIRED', label: 'Expirées' }
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id as any)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    statusFilter === st.id
                      ? 'bg-gray-800 text-white font-extrabold underline decoration-[#D4AF37] decoration-2 underline-offset-4'
                      : 'hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alerts Feed */}
          {filteredAlerts.length === 0 ? (
            <div className="p-10 text-center bg-[#121212] rounded-3xl border border-gray-800 text-gray-500 space-y-2">
              <ShieldAlert className="w-8 h-8 text-[#D4AF37] mx-auto opacity-40 animate-pulse" />
              <div className="space-y-0.5">
                <p className="text-xs font-black text-gray-400">Aucune alerte correspondante</p>
                <p className="text-[10px]">Restez vigilant, la vigilance collective protège vos proches.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.alertId}
                  onClick={() => openAlertDetail(alert)}
                  className="p-4 rounded-2xl bg-[#121212] border border-gray-800 hover:border-[#D4AF37]/50 cursor-pointer transition-all space-y-3 text-left animate-in fade-in duration-100"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getSeverityStyle(alert.severity)}`}>
                          {alert.severity}
                        </span>
                        <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getStatusStyle(alert.status)}`}>
                          {alert.status}
                        </span>
                        <span className="text-[10px] text-gray-400 ml-auto flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#D4AF37]" />
                          {alert.location.district}
                        </span>
                      </div>
                      <h3 className="text-xs font-black text-white leading-snug">
                        {alert.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs text-gray-300 line-clamp-2">
                    {alert.description}
                  </p>

                  <div className="pt-2 border-t border-gray-800/80 flex items-center justify-between text-[10px] text-gray-400 font-mono">
                    <span className="flex items-center gap-1 text-[#D4AF37]">
                      <TrendingUp className="w-3 h-3" />
                      Confiance : {alert.confidenceScore}%
                    </span>
                    <span>{new Date(alert.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>
      )}

      {/* Tab 1: Notifications */}
      {activeTab === 'notifs' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white tracking-wide font-serif">
              Notifications de Proximité ({selectedCity.name})
            </h2>
            <button
              onClick={() => {
                const cleared = notifications.map(n => ({ ...n, read: true }));
                setNotifications(cleared);
                saveNotifications(cleared);
              }}
              className="text-[11px] text-[#D4AF37] hover:underline"
            >
              Tout marquer comme lu
            </button>
          </div>

          <div className="space-y-2">
            {notifications.length === 0 ? (
              <div className="p-8 text-center bg-[#121212] rounded-2xl border border-gray-800 text-gray-500 text-xs">
                Aucune notification reçue.
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-3.5 rounded-2xl border transition-all text-left ${
                    notif.read
                      ? 'bg-[#121212]/60 border-gray-800/80'
                      : 'bg-[#1A1A1A] border-[#D4AF37]/40 ring-1 ring-[#D4AF37]/20'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-gray-800 border border-gray-700 shrink-0 text-[#D4AF37]">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-white leading-snug">
                          {notif.title}
                        </h3>
                        <span className="text-[10px] text-gray-400 shrink-0">{notif.timeAgo || 'À l\'instant'}</span>
                      </div>
                      <p className="text-xs text-gray-300 mt-1">
                        {notif.message}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Favorites & Radius Config */}
      {activeTab === 'favorites' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="text-sm font-extrabold text-white tracking-wide font-serif">
                Lieux Surveillés
              </h2>
              <p className="text-[11px] text-gray-400">Recevez des alertes si un incident survient dans votre rayon.</p>
            </div>

            <button
              onClick={() => setShowAddFavModal(true)}
              className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black hover:bg-[#F3C649]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          <div className="space-y-3">
            {favorites.length === 0 ? (
              <div className="p-8 text-center bg-[#121212] rounded-2xl border border-gray-800 text-gray-500 text-xs">
                Aucun lieu favori configuré. Cliquez sur Ajouter pour surveiller un quartier.
              </div>
            ) : (
              favorites.map((fav) => (
                <div
                  key={fav.id}
                  className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3 text-left"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-gray-800 border border-gray-700">
                        {getFavIcon(fav.label)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          {fav.customName}
                          <span className="text-[10px] font-mono px-2 py-0.2 rounded-full bg-gray-800 text-gray-400">
                            {fav.label}
                          </span>
                        </h3>
                        <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-[#D4AF37]" />
                          <span>{fav.address}</span>
                        </p>
                      </div>
                    </div>

                    {/* Active Toggle Switch */}
                    <button
                      onClick={() => toggleFavActive(fav.id)}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                        fav.active ? 'bg-emerald-500' : 'bg-gray-800'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        fav.active ? 'translate-x-5' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>

                  {/* Radius Slider */}
                  <div className="pt-2 border-t border-gray-800 flex items-center justify-between text-xs text-gray-300">
                    <span className="text-[11px]">Rayon d'alerte : <strong>{fav.alertRadiusKm} km</strong></span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 5].map((r) => (
                        <button
                          key={r}
                          onClick={() => updateFavRadius(fav.id, r)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                            fav.alertRadiusKm === r
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                              : 'bg-gray-800 text-gray-400 border-gray-700'
                          }`}
                        >
                          {r}km
                        </button>
                      ))}
                      <button
                        onClick={() => deleteFav(fav.id)}
                        className="p-1 text-gray-500 hover:text-red-400 ml-2"
                        title="Supprimer lieu"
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
      )}

      {/* Add Favorite Modal */}
      {showAddFavModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#121212] border border-[#D4AF37]/50 rounded-3xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white font-serif text-left">Ajouter un Lieu Favori</h3>
            
            <form onSubmit={handleAddFavorite} className="space-y-3">
              <div className="text-left">
                <label className="text-[11px] text-gray-400 block mb-1">Type de lieu</label>
                <select
                  value={newFavLabel}
                  onChange={(e) => setNewFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                >
                  <option value="Maison">Maison</option>
                  <option value="Travail">Travail</option>
                  <option value="École">École</option>
                  <option value="Famille">Famille</option>
                  <option value="Autre">Autre Lieu</option>
                </select>
              </div>

              <div className="text-left">
                <label className="text-[11px] text-gray-400 block mb-1">Nom personnalisé</label>
                <input
                  type="text"
                  placeholder="Ex: Maison de Campagne..."
                  value={newFavName}
                  onChange={(e) => setNewFavName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                />
              </div>

              <div className="text-left">
                <label className="text-[11px] text-gray-400 block mb-1">Adresse / Quartier</label>
                <input
                  type="text"
                  placeholder="Ex: Cocody Angré 8è Tranche..."
                  value={newFavAddress}
                  onChange={(e) => setNewFavAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFavModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-bold hover:bg-[#F3C649]"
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
