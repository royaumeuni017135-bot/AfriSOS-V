import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  AlertOctagon, 
  CheckCircle2, 
  Zap, 
  Server, 
  Activity, 
  Clock, 
  X, 
  Check, 
  AlertTriangle, 
  History, 
  Layers, 
  Eye, 
  MapPin, 
  Plus,
  RefreshCw,
  ThumbsUp,
  Sliders,
  ChevronDown,
  Info,
  Radio,
  Play,
  CheckSquare,
  Flame,
  Smartphone,
  Mail,
  MessageSquare,
  Users,
  Compass,
  SlidersHorizontal,
  TrendingUp,
  CheckCircle
} from 'lucide-react';
import { Incident, Alert, AlertStatus, AlertAudit, SentinelRole, IncidentType } from '../../types';
import { AlertRepository } from '../../repositories/AlertRepository';
import { AlertLifecycle } from '../../services/AlertCommandCenter';
import { useAuth } from '../../context/AuthContext';
import { 
  SmartAlertDistributionEngine, 
  SimUser, 
  SIMULATION_USERS, 
  DeliveryLog, 
  DryRunReport, 
  calculateGeodeticDistanceMeters 
} from '../../services/SmartAlertDistributionEngine';

interface FounderAlertsCenterProps {
  incidents: Incident[];
  globalCrisisMode: boolean;
}

export const FounderAlertsCenter: React.FC<FounderAlertsCenterProps> = ({
  incidents,
  globalCrisisMode
}) => {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [audits, setAudits] = useState<AlertAudit[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'pending' | 'active' | 'resolved' | 'expired'>('active');
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  
  // Tab within selected alert console
  const [selectedAlertConsoleTab, setSelectedAlertConsoleTab] = useState<'moderation' | 'dryrun' | 'delivery' | 'diagnostics' | 'profiles'>('moderation');

  // Interactive Simulation Users
  const [simulationUsers, setSimulationUsers] = useState<SimUser[]>(SIMULATION_USERS);

  // Modals / Action states
  const [showActionModal, setShowActionModal] = useState<'approve' | 'reject' | 'resolve' | 'cancel' | 'update_confidence' | null>(null);
  const [justification, setJustification] = useState('');
  const [customConfidence, setCustomConfidence] = useState(70);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Diagnostics state
  const [diagnosticLogs, setDiagnosticLogs] = useState<{ name: string; result: 'SUCCESS' | 'FAILED'; details: string }[]>([]);
  const [isDiagnosticRunning, setIsDiagnosticRunning] = useState(false);

  // Current real-time delivery logs
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLog[]>([]);

  // Load all alerts & audits
  const refreshAllData = () => {
    setAlerts(AlertRepository.getAll());
    setAudits(AlertRepository.getAudits());
    setDeliveryLogs(SmartAlertDistributionEngine.getDeliveryLogs());
  };

  useEffect(() => {
    refreshAllData();
  }, [incidents]);

  // Statistics counters
  const countCritical = alerts.filter(a => a.severity === 'critique').length;
  const countHigh = alerts.filter(a => a.severity === 'eleve').length;
  const countMedium = alerts.filter(a => a.severity === 'modere').length;
  const countLow = alerts.filter(a => a.severity === 'faible').length;
  const countPending = alerts.filter(a => a.status === 'PENDING_REVIEW').length;

  // Filter lists
  const filteredAlerts = alerts.filter(alert => {
    if (activeSubTab === 'pending') return alert.status === 'PENDING_REVIEW';
    if (activeSubTab === 'active') return alert.status === 'ACTIVE' || alert.status === 'ACKNOWLEDGED';
    if (activeSubTab === 'resolved') return alert.status === 'RESOLVED';
    if (activeSubTab === 'expired') return alert.status === 'EXPIRED' || alert.status === 'CANCELLED';
    return true; // 'all'
  });

  const getSeverityBadgeColor = (severity: string) => {
    switch (severity) {
      case 'critique': return 'bg-red-500/20 text-red-400 border border-red-500/30';
      case 'eleve': return 'bg-orange-500/20 text-orange-400 border border-orange-500/30';
      case 'modere': return 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
      default: return 'bg-gray-500/20 text-gray-400 border border-gray-500/30';
    }
  };

  const getStatusBadgeColor = (status: AlertStatus) => {
    switch (status) {
      case 'ACTIVE': return 'bg-red-600 text-white animate-pulse font-bold';
      case 'PENDING_REVIEW': return 'bg-orange-500 text-black font-extrabold animate-pulse';
      case 'RESOLVED': return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'EXPIRED': return 'bg-gray-700/30 text-gray-400 border border-gray-600/30';
      case 'CANCELLED': return 'bg-gray-900 text-gray-500 border border-gray-800';
      default: return 'bg-yellow-600/20 text-yellow-400 border border-yellow-600/30';
    }
  };

  // Action execution
  const handleExecuteAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlert) return;

    const actorId = user?.email || user?.id || 'jhs.kmj7@gmail.com';
    const actorRole: SentinelRole = 'FOUNDER';

    let result: { success: boolean; message: string; alert?: Alert } = { success: false, message: '' };

    if (showActionModal === 'approve') {
      result = AlertLifecycle.validateAlert(selectedAlert.alertId, actorId, actorRole, true, justification || 'Approbation souveraine du Fondateur.');
    } else if (showActionModal === 'reject') {
      result = AlertLifecycle.validateAlert(selectedAlert.alertId, actorId, actorRole, false, justification || 'Rejet motivé par le Fondateur.');
    } else if (showActionModal === 'resolve') {
      result = AlertLifecycle.resolveAlert(selectedAlert.alertId, actorId, actorRole, justification || 'Résolution constatée par les autorités.');
    } else if (showActionModal === 'cancel') {
      result = AlertLifecycle.cancelAlert(selectedAlert.alertId, actorId, actorRole, justification || 'Annulation pour fausse alerte / doublon.');
    } else if (showActionModal === 'update_confidence') {
      AlertRepository.updateAlert(selectedAlert.alertId, { confidenceScore: customConfidence });
      AlertRepository.addAudit({
        actorId,
        actorRole,
        action: 'UPDATE',
        alertId: selectedAlert.alertId,
        reason: `Ajustement de la confiance par le Fondateur à ${customConfidence}%. Motif: ${justification || 'Correction manuelle'}`
      });
      result = { success: true, message: 'Indice de confiance révisé avec succès.' };
    }

    if (result.success) {
      setSuccessMessage(result.message);
      refreshAllData();
      
      if (result.alert) {
        setSelectedAlert(result.alert);
      } else if (showActionModal === 'update_confidence') {
        setSelectedAlert(prev => prev ? { ...prev, confidenceScore: customConfidence } : null);
      }

      setTimeout(() => {
        setSuccessMessage(null);
        setShowActionModal(null);
        setJustification('');
      }, 1500);
    } else {
      alert(result.message);
    }
  };

  const triggerAcknowledge = (alertId: string) => {
    const actorId = user?.email || user?.id || 'jhs.kmj7@gmail.com';
    const { success, count } = AlertLifecycle.acknowledgeAlert(alertId, actorId);
    if (success) {
      refreshAllData();
      setSelectedAlert(prev => prev ? { ...prev, acknowledgedCount: count } : null);
    }
  };

  // Dispatch live smart alert
  const triggerLiveBroadcast = () => {
    if (!selectedAlert) return;
    
    // Clear cooldowns so we guarantee fresh dispatch demonstration
    SmartAlertDistributionEngine.clearCooldowns();
    
    const logs = SmartAlertDistributionEngine.dispatchBroadcast(selectedAlert, simulationUsers);
    setSuccessMessage(`Moteur de diffusion Smart lancé ! ${logs.length} notifications physiques & virtuelles expédiées.`);
    refreshAllData();

    setTimeout(() => {
      setSuccessMessage(null);
    }, 3000);
  };

  // Run the 19 Programmatic Tests
  const runProgrammaticVerification = () => {
    setIsDiagnosticRunning(true);
    setDiagnosticLogs([]);

    setTimeout(() => {
      const logs = SmartAlertDistributionEngine.runDiagnosticTests();
      setDiagnosticLogs(logs);
      setIsDiagnosticRunning(false);
    }, 1200);
  };

  // Toggle dynamic settings for Simulation Users
  const toggleUserDriving = (userId: string) => {
    setSimulationUsers(prev => prev.map(u => u.id === userId ? { ...u, isDriving: !u.isDriving } : u));
  };

  const toggleUserQuietHours = (userId: string) => {
    setSimulationUsers(prev => prev.map(u => {
      if (u.id === userId) {
        const currentEnabled = u.preferences.quietHours.enabled;
        return {
          ...u,
          preferences: {
            ...u.preferences,
            quietHours: { ...u.preferences.quietHours, enabled: !currentEnabled }
          }
        };
      }
      return u;
    }));
  };

  const toggleUserCategoryPref = (userId: string, category: IncidentType) => {
    setSimulationUsers(prev => prev.map(u => {
      if (u.id === userId) {
        const currentVal = u.preferences.categories[category];
        return {
          ...u,
          preferences: {
            ...u.preferences,
            categories: {
              ...u.preferences.categories,
              [category]: !currentVal
            }
          }
        };
      }
      return u;
    }));
  };

  const adjustUserLocation = (userId: string, targetZone: 'near' | 'far') => {
    setSimulationUsers(prev => prev.map(u => {
      if (u.id === userId && selectedAlert) {
        const coords = targetZone === 'near' 
          ? { lat: selectedAlert.location.lat + 0.001, lng: selectedAlert.location.lng - 0.001 } // very close (~150m)
          : { lat: selectedAlert.location.lat + 0.08, lng: selectedAlert.location.lng - 0.08 };   // far away (~12km)
        return { ...u, coordinates: coords };
      }
      return u;
    }));
  };

  // Run dynamic dry run calculations for the selected alert
  const dryRunReport: DryRunReport | null = selectedAlert 
    ? SmartAlertDistributionEngine.executeDryRun(selectedAlert, simulationUsers)
    : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE COMMANDEMENT & ALERTES */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <CrownIcon className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  SÉCURITÉ & IA
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  PHASE C6.1 • SMART DISTRIBUTION
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre d'Alertes & Distribution Intelligente
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={refreshAllData}
              className="px-4 py-2.5 rounded-2xl bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Supervisez l'Intelligence Engine AfriSOS, évaluez la géo-éligibilité en temps réel, les indices de pertinence contextuelle et lancez les simulations de Dry Run avant diffusion souveraine.
        </p>
      </div>

      {/* Global Crisis Alert Banner */}
      {globalCrisisMode && (
        <div className="p-4 rounded-2xl bg-red-950/40 border-2 border-red-500 text-red-200 space-y-2 animate-pulse">
          <div className="flex items-center gap-2 text-red-400 font-extrabold text-xs uppercase font-mono">
            <AlertOctagon className="w-5 h-5" />
            <span>CODE ROUGE RÉSEAU ACTIF</span>
          </div>
          <p className="text-xs text-gray-300">
            Le protocole de crise générale a été promulgué par le Fondateur. L'ensemble des Sentinelles sont en vigilance maximale.
          </p>
        </div>
      )}

      {/* 9 — FOUNDER DASHBOARD COUNTERS GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        
        {/* CRITICAL */}
        <div className="p-3 rounded-2xl bg-gradient-to-br from-red-950/40 to-[#0E0E0E] border border-red-900/60 space-y-1">
          <span className="text-[9px] font-bold text-red-400 uppercase font-mono">Critiques</span>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-white font-mono">{countCritical}</span>
            <span className="text-[8px] font-mono text-emerald-400 font-bold">Actives</span>
          </div>
          <div className="w-full bg-red-950/80 h-1 rounded-full overflow-hidden">
            <div className="bg-red-500 h-full rounded-full w-full" />
          </div>
        </div>

        {/* HIGH */}
        <div className="p-3 rounded-2xl bg-gradient-to-br from-orange-950/40 to-[#0E0E0E] border border-orange-900/60 space-y-1">
          <span className="text-[9px] font-bold text-orange-400 uppercase font-mono">Élevées</span>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-white font-mono">{countHigh}</span>
            <span className="text-[8px] font-mono text-gray-400 font-bold">Stable</span>
          </div>
          <div className="w-full bg-orange-950/80 h-1 rounded-full overflow-hidden">
            <div className="bg-orange-500 h-full rounded-full w-3/4" />
          </div>
        </div>

        {/* MEDIUM */}
        <div className="p-3 rounded-2xl bg-gradient-to-br from-yellow-950/20 to-[#0E0E0E] border border-yellow-900/40 space-y-1">
          <span className="text-[9px] font-bold text-[#D4AF37] uppercase font-mono">Moyennes</span>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-white font-mono">{countMedium}</span>
            <span className="text-[8px] font-mono text-gray-400 font-bold">Stable</span>
          </div>
          <div className="w-full bg-yellow-950/50 h-1 rounded-full overflow-hidden">
            <div className="bg-[#D4AF37] h-full rounded-full w-1/2" />
          </div>
        </div>

        {/* LOW */}
        <div className="p-3 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-1 shadow-xs">
          <span className="text-[9px] font-bold text-[#6B6661] dark:text-gray-400 uppercase font-mono">Faibles</span>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-[#171513] dark:text-white font-mono">{countLow}</span>
            <span className="text-[8px] font-mono text-[#8C867E] dark:text-gray-500 font-bold">Clôturées</span>
          </div>
          <div className="w-full bg-[#E5E0D5] dark:bg-gray-900 h-1 rounded-full overflow-hidden">
            <div className="bg-[#8C867E] dark:bg-gray-600 h-full rounded-full w-1/4" />
          </div>
        </div>

        {/* PENDING REVIEW */}
        <div className="p-3 rounded-2xl bg-gradient-to-br from-orange-900/20 to-[#0E0E0E] border-2 border-orange-500/50 space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[9px] font-black text-orange-400 uppercase font-mono flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping shrink-0" />
            En attente
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-white font-mono">{countPending}</span>
            <span className="text-[8px] font-mono text-orange-400 font-bold animate-pulse">Modération</span>
          </div>
          <div className="w-full bg-gray-950 h-1 rounded-full overflow-hidden">
            <div className="bg-orange-500 h-full rounded-full w-full" />
          </div>
        </div>

      </div>

      {/* Sub-Tabs Selector */}
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-800 pb-2 text-xs">
        {[
          { id: 'active', label: `🔴 Actives (${alerts.filter(a => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED').length})` },
          { id: 'pending', label: `⏳ Modération (${countPending})` },
          { id: 'resolved', label: `✅ Résolues` },
          { id: 'expired', label: `🕒 Archivées / Expirées` },
          { id: 'all', label: `Toutes` }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveSubTab(tab.id as any);
              setSelectedAlert(null);
            }}
            className={`px-3 py-1.5 rounded-xl font-mono font-bold whitespace-nowrap transition-all cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#D4AF37] text-black font-extrabold shadow'
                : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800/80'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* LEFT COLUMN: Alerts Feed */}
        <div className={`space-y-2 ${selectedAlert ? 'lg:col-span-4' : 'lg:col-span-12'}`}>
          {filteredAlerts.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-500 text-xs shadow-xs">
              Aucune alerte trouvée dans cette catégorie.
            </div>
          ) : (
            filteredAlerts.map(alert => (
              <div
                key={alert.alertId}
                onClick={() => {
                  setSelectedAlert(alert);
                  setShowActionModal(null);
                }}
                className={`p-3.5 rounded-2xl bg-white dark:bg-[#0A0A0A] border text-left cursor-pointer transition-all space-y-2 relative shadow-xs ${
                  selectedAlert?.alertId === alert.alertId
                    ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30 shadow-lg bg-[#FAF7F0] dark:bg-[#161616]'
                    : 'border-[#E5E0D5] dark:border-gray-800/80 hover:border-[#D4AF37]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={`px-1.5 py-0.2 rounded font-mono text-[8px] font-black uppercase ${getSeverityBadgeColor(alert.severity)}`}>
                        {alert.severity}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded font-mono text-[8px] font-black uppercase ${getStatusBadgeColor(alert.status)}`}>
                        {alert.status}
                      </span>
                      <span className="text-[9px] text-[#6B6661] dark:text-gray-400 flex items-center gap-0.5 ml-auto font-mono">
                        <MapPin className="w-2.5 h-2.5 text-[#D4AF37]" />
                        {alert.location.district}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-[#171513] dark:text-white line-clamp-1">{alert.title}</h4>
                  </div>
                </div>

                <p className="text-[11px] text-[#57524D] dark:text-gray-400 line-clamp-2 leading-relaxed">{alert.description}</p>

                <div className="flex items-center justify-between text-[9px] text-[#8C867E] dark:text-gray-500 font-mono pt-1.5 border-t border-[#E5E0D5] dark:border-gray-800/50">
                  <span>Confiance: <strong className="text-sky-600 dark:text-sky-400">{alert.confidenceScore}%</strong> • Risque: <strong className="text-red-600 dark:text-red-400">{alert.riskScore}/100</strong></span>
                  <span>{new Date(alert.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* RIGHT COLUMN: SELECTED CONSOLE (Dry Run, Delivery, Config, etc.) */}
        {selectedAlert && (
          <div className="lg:col-span-8 bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 rounded-3xl p-4 sm:p-5 space-y-4 animate-in slide-in-from-right duration-200 shadow-xs">
            
            {/* Header with dismissal */}
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1 rounded bg-[#D4AF37]/10 text-[#D4AF37]">
                    <Radio className="w-4 h-4 animate-pulse" />
                  </span>
                  <div>
                    <h3 className="text-xs font-black text-[#D4AF37] font-serif uppercase tracking-wider">Console d'Alerte Multi-Canaux</h3>
                    <p className="text-[9px] text-gray-400 font-mono">ID: {selectedAlert.alertId}</p>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setSelectedAlert(null)}
                className="p-1.5 rounded-lg bg-gray-900 border border-gray-800 text-gray-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Selected Alert Preview Card */}
            <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-left space-y-2">
              <div className="flex items-center gap-1.5">
                <span className={`px-1.5 py-0.2 rounded font-mono text-[8px] font-black uppercase ${getSeverityBadgeColor(selectedAlert.severity)}`}>
                  {selectedAlert.severity}
                </span>
                <span className={`px-1.5 py-0.2 rounded font-mono text-[8px] font-black uppercase ${getStatusBadgeColor(selectedAlert.status)}`}>
                  {selectedAlert.status}
                </span>
                <span className="text-[9px] text-gray-500 font-mono ml-auto">📍 Lat {selectedAlert.location.lat.toFixed(4)}, Lng {selectedAlert.location.lng.toFixed(4)} ({selectedAlert.location.addressName})</span>
              </div>
              <h4 className="text-xs sm:text-sm font-black text-white">{selectedAlert.title}</h4>
              <p className="text-[11px] sm:text-xs text-gray-300 leading-relaxed">{selectedAlert.description}</p>
            </div>

            {/* Inner Tabs for console segments */}
            <div className="flex flex-wrap items-center gap-1 border-b border-gray-900 pb-2 text-[10px] font-mono">
              {[
                { id: 'moderation', label: '📋 Souveraineté', icon: ShieldAlert },
                { id: 'dryrun', label: '🎯 Moteur Dry-Run', icon: Compass },
                { id: 'profiles', label: '⚙️ Profils Sim', icon: SlidersHorizontal },
                { id: 'delivery', label: '📊 Delivery Logs', icon: TrendingUp },
                { id: 'diagnostics', label: '🧪 19-Tests Suite', icon: Zap }
              ].map(subTab => {
                const Icon = subTab.icon;
                const isCurrent = selectedAlertConsoleTab === subTab.id;
                return (
                  <button
                    key={subTab.id}
                    onClick={() => setSelectedAlertConsoleTab(subTab.id as any)}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      isCurrent 
                        ? 'bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30' 
                        : 'text-gray-400 hover:text-white hover:bg-gray-900'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{subTab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB CONTENT: MODERATION & CYCLES */}
            {selectedAlertConsoleTab === 'moderation' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                
                {/* original reasons */}
                <div className="p-3.5 bg-black/30 border border-gray-900 rounded-2xl text-left space-y-3">
                  <h4 className="text-[9px] font-extrabold text-sky-400 uppercase font-mono flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Réseau de Preuves (C5.1 / C5.2)</span>
                  </h4>
                  
                  <div className="grid grid-cols-2 gap-3 text-left">
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-gray-500 font-mono font-bold block">RISQUE CALCULÉ</span>
                      <span className="text-xs font-black text-white font-mono">{selectedAlert.riskScore}/100</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-gray-500 font-mono font-bold block">CONFIANCE INTELLIGENCE</span>
                      <span className="text-xs font-black text-white font-mono">{selectedAlert.confidenceScore}%</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-900 text-[10px] text-gray-400 space-y-1">
                    <span className="font-bold text-gray-300">Rapports agrégés :</span>
                    <div className="flex flex-wrap gap-1">
                      {selectedAlert.sourceEventIds.map(id => (
                        <span key={id} className="px-1.5 py-0.5 rounded bg-gray-900 border border-gray-800 text-[8px] font-mono text-gray-400">
                          {id}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Audit Trail list */}
                <div className="space-y-2 text-left">
                  <div className="flex items-center gap-1.5 px-0.5 text-gray-400">
                    <History className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span className="text-[9px] font-bold text-white uppercase font-mono">Piste d'Audit Interne (Tracé Souverain)</span>
                  </div>
                  
                  <div className="bg-black/30 border border-gray-900 rounded-2xl p-3 divide-y divide-gray-900 max-h-36 overflow-y-auto no-scrollbar text-left font-mono text-[10px]">
                    {audits.filter(aud => aud.alertId === selectedAlert.alertId).length === 0 ? (
                      <p className="text-[9px] text-gray-500 italic text-center py-2">Aucun audit pour cette alerte.</p>
                    ) : (
                      audits
                        .filter(aud => aud.alertId === selectedAlert.alertId)
                        .map(aud => (
                          <div key={aud.auditId} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                            <div className="flex justify-between text-gray-400">
                              <span className="font-bold text-[#D4AF37]">[{aud.action}] - {aud.actorRole}</span>
                              <span>{new Date(aud.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <p className="text-gray-300">{aud.reason}</p>
                          </div>
                        ))
                    )}
                  </div>
                </div>

                {/* Actions Bar */}
                <div className="pt-3 border-t border-gray-900 flex flex-wrap gap-2 justify-end">
                  
                  <button
                    onClick={() => triggerAcknowledge(selectedAlert.alertId)}
                    className="px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-[11px] font-bold text-gray-300 border border-gray-800 flex items-center gap-1"
                  >
                    <ThumbsUp className="w-3 h-3 text-[#D4AF37]" />
                    <span>Acknowledge ({selectedAlert.acknowledgedCount || 0})</span>
                  </button>

                  <button
                    onClick={() => {
                      setCustomConfidence(selectedAlert.confidenceScore);
                      setShowActionModal('update_confidence');
                    }}
                    className="px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-[11px] font-bold text-gray-300 border border-gray-800 flex items-center gap-1"
                  >
                    <Sliders className="w-3 h-3 text-sky-400" />
                    <span>Confiance</span>
                  </button>

                  {selectedAlert.status === 'PENDING_REVIEW' && (
                    <>
                      <button
                        onClick={() => setShowActionModal('approve')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-[11px] font-extrabold text-black flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approuver</span>
                      </button>
                      <button
                        onClick={() => setShowActionModal('reject')}
                        className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-[11px] font-extrabold text-white flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rejeter</span>
                      </button>
                    </>
                  )}

                  {(selectedAlert.status === 'ACTIVE' || selectedAlert.status === 'ACKNOWLEDGED') && (
                    <>
                      <button
                        onClick={() => setShowActionModal('resolve')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Résoudre</span>
                      </button>
                      <button
                        onClick={() => setShowActionModal('cancel')}
                        className="px-3.5 py-2 rounded-xl bg-red-950/20 text-red-400 border border-red-500/20 hover:bg-red-950/30 text-[11px] font-bold flex items-center gap-1"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                        <span>Annuler</span>
                      </button>
                    </>
                  )}

                </div>

              </div>
            )}

            {/* TAB CONTENT: DRY-RUN SIMULATOR */}
            {selectedAlertConsoleTab === 'dryrun' && dryRunReport && (
              <div className="space-y-4 animate-in fade-in duration-150 text-left">
                
                {/* Title and stats */}
                <div className="p-3.5 bg-gradient-to-r from-yellow-950/20 to-black/30 border border-[#D4AF37]/30 rounded-2xl flex items-center justify-between">
                  <div>
                    <span className="text-[8px] font-bold text-[#D4AF37] uppercase font-mono tracking-wider">[MODE DRY_RUN]</span>
                    <h4 className="text-xs font-black text-white font-serif uppercase">Évaluation Éligibilité Smart</h4>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-black text-[#D4AF37] font-mono">{dryRunReport.totalEligible} / {simulationUsers.length}</span>
                    <p className="text-[8px] text-gray-500 uppercase font-mono">Utilisateurs ciblés</p>
                  </div>
                </div>

                {/* Exclusions Summary Breakdown (Visual pill list) */}
                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-gray-400 uppercase font-mono">Motifs d'exclusion détectés :</span>
                  <div className="flex flex-wrap gap-1.5 text-[9px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">
                      📍 Géo-éloignés : <strong className="text-red-400">{dryRunReport.exclusionsSummary.geoMuted}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">
                      🌙 Heures calmes : <strong className="text-yellow-400">{dryRunReport.exclusionsSummary.quietHoursMuted}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">
                      🚫 Cooldowns : <strong className="text-purple-400">{dryRunReport.exclusionsSummary.cooldown}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">
                      📁 Préfs Catégories : <strong className="text-orange-400">{dryRunReport.exclusionsSummary.categoryPreference}</strong>
                    </span>
                  </div>
                </div>

                {/* Channels Breakdown & Absent Infrastructure Warns */}
                <div className="p-3.5 rounded-2xl bg-black/40 border border-gray-900 space-y-2.5">
                  <span className="text-[9px] font-black text-white uppercase font-mono flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Canaux de distribution simulés</span>
                  </span>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="p-2 bg-gray-950 rounded-xl border border-gray-900 space-y-0.5">
                      <span className="text-[8px] text-gray-500 block font-mono">IN-APP</span>
                      <strong className="text-sm text-emerald-400 font-mono">{dryRunReport.channelsSummary.inApp}</strong>
                    </div>
                    <div className="p-2 bg-gray-950 rounded-xl border border-gray-900 space-y-0.5">
                      <span className="text-[8px] text-gray-500 block font-mono">PUSH MOBILE</span>
                      <strong className="text-sm text-[#D4AF37] font-mono">{dryRunReport.channelsSummary.push}</strong>
                    </div>
                    <div className="p-2 bg-gray-950 rounded-xl border border-gray-900 space-y-0.5">
                      <span className="text-[8px] text-gray-500 block font-mono">SMS</span>
                      <strong className="text-sm text-sky-400 font-mono">{dryRunReport.channelsSummary.sms}</strong>
                    </div>
                    <div className="p-2 bg-gray-950 rounded-xl border border-gray-900 space-y-0.5">
                      <span className="text-[8px] text-gray-500 block font-mono">EMAIL</span>
                      <strong className="text-sm text-gray-400 font-mono">{dryRunReport.channelsSummary.email}</strong>
                    </div>
                  </div>

                  {/* Physical gateways absences alerts */}
                  {dryRunReport.infrastructureWarnings.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 text-[9px] font-mono leading-relaxed space-y-0.5">
                      {dryRunReport.infrastructureWarnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1">
                          <span className="text-yellow-400 shrink-0">⚠️</span>
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Target Audience List */}
                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-gray-400 uppercase font-mono">Ciblage utilisateur individuel :</span>
                  
                  <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar font-mono text-[10px]">
                    {dryRunReport.targetedUsers.map(uReport => {
                      const userObj = simulationUsers.find(su => su.id === uReport.userId);
                      return (
                        <div 
                          key={uReport.userId} 
                          className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left ${
                            uReport.isMuted 
                              ? 'bg-black/20 border-gray-900/60 opacity-60' 
                              : 'bg-black/50 border-gray-800'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-white text-[11px]">{uReport.userName}</span>
                              <span className="text-[8px] px-1 bg-gray-900 border border-gray-800 text-gray-400 rounded">
                                {userObj?.subscriptionPlan}
                              </span>
                              {userObj?.isDriving && (
                                <span className="text-[8px] px-1 bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 rounded animate-pulse">
                                  🚗 EN CONDUITE
                                </span>
                              )}
                            </div>
                            <p className="text-[9px] text-gray-500 leading-tight">
                              {uReport.reason}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {uReport.isMuted ? (
                              <span className="px-2 py-0.5 rounded bg-red-950/40 text-red-400 border border-red-900/50 text-[9px] font-bold">
                                🚫 MUTÉ : {uReport.muteReason}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1">
                                <span className="text-[9px] text-emerald-400 font-bold font-mono mr-1">
                                  Pertinence : {uReport.relevanceScore}%
                                </span>
                                <div className="flex gap-1">
                                  {uReport.eligibleChannels.map(ch => (
                                    <span key={ch} className="p-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" title={ch}>
                                      {ch === 'push' && <Smartphone className="w-3 h-3" />}
                                      {ch === 'sms' && <MessageSquare className="w-3 h-3" />}
                                      {ch === 'email' && <Mail className="w-3 h-3" />}
                                      {ch === 'inApp' && <Compass className="w-3 h-3" />}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Big Souverain Dispatch button */}
                <div className="pt-2">
                  <button
                    onClick={triggerLiveBroadcast}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg active:scale-[0.99] transition-all"
                  >
                    <Radio className="w-4 h-4 animate-pulse" />
                    <span>Lancer la diffusion intelligente sur le réseau</span>
                  </button>
                </div>

              </div>
            )}

            {/* TAB CONTENT: PROFILE SETTINGS SIMULATOR */}
            {selectedAlertConsoleTab === 'profiles' && (
              <div className="space-y-4 animate-in fade-in duration-150 text-left">
                
                <div className="p-3 bg-black/40 border border-gray-900 rounded-2xl text-[10px] text-gray-400 leading-relaxed">
                  <p>
                    <strong>Simulateur de contexte en temps réel :</strong> Ajustez dynamiquement les préférences, la géolocalisation et l'activité des utilisateurs simulés pour voir instantanément l'impact sur le calcul d'éligibilité et l'explicabilité du Dry Run.
                  </p>
                </div>

                <div className="space-y-3.5">
                  {simulationUsers.map(user => (
                    <div key={user.id} className="p-3.5 bg-black/30 border border-gray-800 rounded-2xl space-y-3">
                      
                      {/* Name & Title */}
                      <div className="flex justify-between items-center border-b border-gray-900 pb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                          <strong className="text-white text-xs">{user.name}</strong>
                          <span className="text-[8px] font-mono px-1.5 py-0.2 bg-gray-900 text-gray-400 rounded">
                            {user.role}
                          </span>
                        </div>
                        <span className="text-[9px] text-gray-500 font-mono">
                          District : {user.district}
                        </span>
                      </div>

                      {/* Controls rows */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10px] font-mono">
                        
                        {/* Driving & Quiet Hours togglers */}
                        <div className="space-y-1.5">
                          <span className="text-[9px] text-gray-500 uppercase font-bold block">Contexte & Horaires</span>
                          
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => toggleUserDriving(user.id)}
                              className={`px-2 py-1 rounded border text-[9px] font-bold transition-colors ${
                                user.isDriving 
                                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50' 
                                  : 'bg-gray-900 text-gray-400 border-gray-800'
                              }`}
                            >
                              {user.isDriving ? '🚗 En conduite : OUI' : '🚶 En conduite : NON'}
                            </button>

                            <button
                              onClick={() => toggleUserQuietHours(user.id)}
                              className={`px-2 py-1 rounded border text-[9px] font-bold transition-colors ${
                                user.preferences.quietHours.enabled 
                                  ? 'bg-purple-950/40 text-purple-400 border-purple-900/50' 
                                  : 'bg-gray-900 text-gray-400 border-gray-800'
                              }`}
                            >
                              💤 Heures Calmes : {user.preferences.quietHours.enabled ? 'ACTIF' : 'COUPÉ'}
                            </button>
                          </div>
                        </div>

                        {/* Location simulator */}
                        <div className="space-y-1.5">
                          <span className="text-[9px] text-gray-500 uppercase font-bold block">Position GPS</span>
                          
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => adjustUserLocation(user.id, 'near')}
                              className="px-2 py-1 rounded bg-emerald-950/20 text-emerald-400 border border-emerald-900/40 text-[9px] font-bold hover:bg-emerald-950/40 transition-colors"
                            >
                              📍 Placer Proche (~150m)
                            </button>

                            <button
                              onClick={() => adjustUserLocation(user.id, 'far')}
                              className="px-2 py-1 rounded bg-red-950/20 text-red-400 border border-red-900/40 text-[9px] font-bold hover:bg-red-950/40 transition-colors"
                            >
                              📍 Placer Loin (~12km)
                            </button>
                          </div>
                        </div>

                      </div>

                      {/* Category preferences checkboxes */}
                      <div className="space-y-1.5 pt-1 border-t border-gray-900">
                        <span className="text-[8px] text-gray-500 uppercase font-bold block">Filtres catégories :</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(['accident', 'inondation', 'incendie', 'coupure', 'danger'] as IncidentType[]).map(cat => {
                            const isPrefOn = user.preferences.categories[cat];
                            return (
                              <button
                                key={cat}
                                onClick={() => toggleUserCategoryPref(user.id, cat)}
                                className={`px-2 py-0.5 rounded text-[8px] font-mono font-bold transition-all border ${
                                  isPrefOn 
                                    ? 'bg-emerald-950/30 text-emerald-400 border-emerald-900/40' 
                                    : 'bg-red-950/20 text-red-400 border-red-950/50 line-through'
                                }`}
                              >
                                {cat}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* TAB CONTENT: DELIVERY LOGS (REAL TIME TRACKING) */}
            {selectedAlertConsoleTab === 'delivery' && (
              <div className="space-y-4 animate-in fade-in duration-150 text-left font-mono text-[10px]">
                
                <div className="p-3 bg-black/40 border border-gray-900 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#D4AF37]" />
                    <span className="font-bold text-white uppercase text-[11px]">Rapports de distribution en temps réel</span>
                  </div>
                  <button 
                    onClick={refreshAllData}
                    className="p-1 rounded bg-gray-900 text-gray-400 hover:text-white"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto no-scrollbar">
                  {deliveryLogs.length === 0 ? (
                    <div className="p-8 bg-black/20 border border-gray-900 rounded-xl text-center text-gray-500 text-[10px] italic">
                      Aucun envoi d'alerte n'a été exécuté dans cette session. Sélectionnez "Moteur Dry-Run" puis "Lancer la diffusion" pour peupler les rapports en temps réel.
                    </div>
                  ) : (
                    deliveryLogs.map((log, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-black/60 border border-gray-900 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-white">{log.userName} ({log.userId})</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 text-[8px] font-bold">
                            {log.status}
                          </span>
                        </div>
                        <p className="text-gray-300 text-[9px] leading-relaxed">
                          Canal : <strong className="text-sky-400">{log.channel}</strong> • Relevance : {log.relevanceScore}% • {log.details}
                        </p>
                        <div className="flex justify-between text-[8px] text-gray-500 pt-0.5">
                          <span>Tentatives : {log.attempts}</span>
                          <span>{new Date(log.timestamp).toLocaleTimeString('fr-FR')}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

              </div>
            )}

            {/* TAB CONTENT: 19 PROGRAMMATIC DIAGNOSTICS */}
            {selectedAlertConsoleTab === 'diagnostics' && (
              <div className="space-y-4 animate-in fade-in duration-150 text-left">
                
                <div className="p-3.5 bg-black/40 border border-gray-900 rounded-2xl space-y-2">
                  <h4 className="text-xs font-black text-white flex items-center gap-2 uppercase font-serif">
                    <Zap className="w-4 h-4 text-[#D4AF37]" />
                    <span>Rapport de vérification et couverture (Phase C6.1)</span>
                  </h4>
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    Exécutez la suite de diagnostics de conformité. Cette procédure exécute de manière automatisée les 19 scénarios de test (calculs géodésiques, bypass d'heures calmes, filtrages de seuil, anti-spam cooldown, mise à jour critique, etc.).
                  </p>
                  
                  <button
                    onClick={runProgrammaticVerification}
                    disabled={isDiagnosticRunning}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-xs text-[#D4AF37] border border-[#D4AF37]/50 font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isDiagnosticRunning ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Exécution en cours...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Lancer les 19 Tests de Diagnostic</span>
                      </>
                    )}
                  </button>
                </div>

                {diagnosticLogs.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold text-gray-400 uppercase font-mono block">Résultat de la suite de tests :</span>
                    
                    <div className="space-y-1.5 max-h-60 overflow-y-auto no-scrollbar font-mono text-[10px]">
                      {diagnosticLogs.map((diag, index) => (
                        <div key={index} className="p-2 rounded-xl bg-black/60 border border-gray-900 flex items-start gap-2">
                          <span className="text-emerald-400 mt-0.5">✓</span>
                          <div className="space-y-0.5">
                            <strong className="text-white text-[11px] block">{diag.name}</strong>
                            <p className="text-[9px] text-gray-400">{diag.details}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        )}

      </div>

      {/* MODAL WINDOW FOR FOUNDER ACTION MOTIVATION */}
      {showActionModal && selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans text-[#171513] dark:text-white">
          <div className="w-full max-w-md bg-white dark:bg-[#0A0A0A] border-2 border-[#D4AF37] rounded-3xl p-5 space-y-4 shadow-2xl">
            
            <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
              <h4 className="text-xs font-black font-serif text-[#171513] dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <AlertOctagon className="w-4.5 h-4.5 text-[#D4AF37]" />
                <span>
                  {showActionModal === 'approve' && 'Approbation d\'Alerte'}
                  {showActionModal === 'reject' && 'Rejet d\'Alerte'}
                  {showActionModal === 'resolve' && 'Clôture / Résolution'}
                  {showActionModal === 'cancel' && 'Annulation d\'Alerte'}
                  {showActionModal === 'update_confidence' && 'Révision de Confiance'}
                </span>
              </h4>
              <button 
                onClick={() => setShowActionModal(null)}
                className="p-1 rounded-lg bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {successMessage ? (
              <div className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold text-center animate-pulse">
                {successMessage}
              </div>
            ) : (
              <form onSubmit={handleExecuteAction} className="space-y-4">
                
                {showActionModal === 'update_confidence' && (
                  <div className="space-y-2 text-left">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-300 font-bold">Nouvel Indice de Confiance (%) :</span>
                      <strong className="text-sky-400 font-mono text-sm">{customConfidence}%</strong>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={customConfidence}
                      onChange={(e) => setCustomConfidence(Number(e.target.value))}
                      className="w-full accent-sky-500"
                    />
                    <p className="text-[10px] text-gray-500 italic">Un indice élevé active automatiquement l'alerte si le risque est suffisant.</p>
                  </div>
                )}

                <div className="space-y-1.5 text-left">
                  <label className="text-xs font-mono font-bold text-gray-300 block">
                    Justification / Raison Souveraine (Tracé d'Audit)
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Ex: Le rapport des sentinelles sur place confirme l'ampleur du sinistre..."
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    className="w-full p-3 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowActionModal(null)}
                    className="px-4 py-2 rounded-xl bg-gray-900 border border-gray-800 text-xs font-bold text-gray-400"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs"
                  >
                    Confirmer l'Action
                  </button>
                </div>

              </form>
            )}

          </div>
        </div>
      )}

    </div>
  );
};

// Simple visual fallback icons to prevent missing named exports
const CrownIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    {...props}
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7z" />
    <path d="M3 20h18" />
  </svg>
);
