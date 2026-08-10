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
  Info
} from 'lucide-react';
import { Incident, Alert, AlertStatus, AlertAudit, SentinelRole } from '../../types';
import { AlertRepository } from '../../repositories/AlertRepository';
import { AlertLifecycle, AlertPolicy } from '../../services/AlertCommandCenter';

interface FounderAlertsCenterProps {
  incidents: Incident[];
  globalCrisisMode: boolean;
}

export const FounderAlertsCenter: React.FC<FounderAlertsCenterProps> = ({
  incidents,
  globalCrisisMode
}) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [audits, setAudits] = useState<AlertAudit[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'pending' | 'active' | 'resolved' | 'expired'>('active');
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  
  // Modals / Action states
  const [showActionModal, setShowActionModal] = useState<'approve' | 'reject' | 'resolve' | 'cancel' | 'update_confidence' | null>(null);
  const [justification, setJustification] = useState('');
  const [customConfidence, setCustomConfidence] = useState(70);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Load all alerts & audits from AlertRepository
  const refreshAllData = () => {
    setAlerts(AlertRepository.getAll());
    setAudits(AlertRepository.getAudits());
  };

  useEffect(() => {
    refreshAllData();
  }, [incidents]);

  // Statistics counters (9 — DASHBOARD FOUNDER with precise, real math)
  const countCritical = alerts.filter(a => a.severity === 'critique').length;
  const countHigh = alerts.filter(a => a.severity === 'eleve').length;
  const countMedium = alerts.filter(a => a.severity === 'modere').length;
  const countLow = alerts.filter(a => a.severity === 'faible').length;
  const countPending = alerts.filter(a => a.status === 'PENDING_REVIEW').length;

  // Filter list based on selected state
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
      case 'ACTIVE': return 'bg-red-600 text-white animate-pulse';
      case 'PENDING_REVIEW': return 'bg-orange-500 text-black font-extrabold animate-pulse';
      case 'RESOLVED': return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'EXPIRED': return 'bg-gray-700/30 text-gray-400 border border-gray-600/30';
      case 'CANCELLED': return 'bg-gray-900 text-gray-500 border border-gray-800';
      default: return 'bg-yellow-600/20 text-yellow-400 border border-yellow-600/30';
    }
  };

  // Human validation execution actions
  const handleExecuteAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlert) return;

    const actorId = 'founder_account_1';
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
      // Direct slider adjustment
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
      
      // Update local state if displaying detail
      if (result.alert) {
        setSelectedAlert(result.alert);
      } else if (showActionModal === 'update_confidence') {
        setSelectedAlert(prev => prev ? { ...prev, confidenceScore: customConfidence } : null);
      }

      setTimeout(() => {
        setSuccessMessage(null);
        setShowActionModal(null);
        setJustification('');
      }, 2000);
    } else {
      alert(result.message);
    }
  };

  const triggerAcknowledge = (alertId: string) => {
    const { success, count } = AlertLifecycle.acknowledgeAlert(alertId, 'founder_account_1');
    if (success) {
      refreshAllData();
      setSelectedAlert(prev => prev ? { ...prev, acknowledgedCount: count } : null);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Sovereign Header */}
      <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
        <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#D4AF37]" />
          <span>Centre de Commandement d'Urgence (Command Center)</span>
        </h3>
        <p className="text-[11px] text-gray-400">
          Supervisez l'Intelligence Engine AfriSOS, validez les alertes sensibles, gérez leur cycle de vie et inspectez les pistes d'audit en temps réel.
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
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        
        {/* CRITICAL */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-red-950/40 to-[#121212] border border-red-900/60 space-y-1">
          <span className="text-[9px] font-bold text-red-400 uppercase font-mono">Critiques</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white font-mono">{countCritical}</span>
            <span className="text-[9px] font-mono text-emerald-400 font-bold">Actives</span>
          </div>
          <div className="w-full bg-red-950/80 h-1 rounded-full overflow-hidden">
            <div className="bg-red-500 h-full rounded-full w-full" />
          </div>
        </div>

        {/* HIGH */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-orange-950/40 to-[#121212] border border-orange-900/60 space-y-1">
          <span className="text-[9px] font-bold text-orange-400 uppercase font-mono">Élevées</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white font-mono">{countHigh}</span>
            <span className="text-[9px] font-mono text-gray-400 font-bold">Stable</span>
          </div>
          <div className="w-full bg-orange-950/80 h-1 rounded-full overflow-hidden">
            <div className="bg-orange-500 h-full rounded-full w-3/4" />
          </div>
        </div>

        {/* MEDIUM */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-yellow-950/20 to-[#121212] border border-yellow-900/40 space-y-1">
          <span className="text-[9px] font-bold text-[#D4AF37] uppercase font-mono">Moyennes</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white font-mono">{countMedium}</span>
            <span className="text-[9px] font-mono text-gray-400 font-bold">Stable</span>
          </div>
          <div className="w-full bg-yellow-950/50 h-1 rounded-full overflow-hidden">
            <div className="bg-[#D4AF37] h-full rounded-full w-1/2" />
          </div>
        </div>

        {/* LOW */}
        <div className="p-3.5 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
          <span className="text-[9px] font-bold text-gray-400 uppercase font-mono">Faibles</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white font-mono">{countLow}</span>
            <span className="text-[9px] font-mono text-gray-500 font-bold">Clôturées</span>
          </div>
          <div className="w-full bg-gray-900 h-1 rounded-full overflow-hidden">
            <div className="bg-gray-600 h-full rounded-full w-1/4" />
          </div>
        </div>

        {/* PENDING REVIEW */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-orange-900/20 to-[#121212] border-2 border-orange-500/50 space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[9px] font-black text-orange-400 uppercase font-mono flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping shrink-0" />
            En attente
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white font-mono">{countPending}</span>
            <span className="text-[9px] font-mono text-orange-400 font-bold animate-pulse">Modération</span>
          </div>
          <div className="w-full bg-gray-950 h-1 rounded-full overflow-hidden">
            <div className="bg-orange-500 h-full rounded-full w-full" />
          </div>
        </div>

      </div>

      {/* Sub-Tabs Selector */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-gray-800 pb-2 text-xs">
        {[
          { id: 'active', label: `🔴 Actives (${alerts.filter(a => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED').length})` },
          { id: 'pending', label: `⏳ En Attente (${countPending})` },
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
            className={`px-3.5 py-2 rounded-xl font-mono font-bold whitespace-nowrap transition-all ${
              activeSubTab === tab.id
                ? 'bg-[#D4AF37] text-black font-extrabold shadow'
                : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800/80'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* LEFT COLUMN: Alerts Feed */}
        <div className={`space-y-2.5 ${selectedAlert ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
          {filteredAlerts.length === 0 ? (
            <div className="p-8 text-center bg-[#121212] rounded-2xl border border-gray-800 text-gray-500 text-xs">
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
                className={`p-4 rounded-2xl bg-[#121212] border text-left cursor-pointer transition-all space-y-3 relative ${
                  selectedAlert?.alertId === alert.alertId
                    ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30 shadow-lg bg-[#161616]'
                    : 'border-gray-800/80 hover:border-gray-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getSeverityBadgeColor(alert.severity)}`}>
                        {alert.severity}
                      </span>
                      <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getStatusBadgeColor(alert.status)}`}>
                        {alert.status}
                      </span>
                      <span className="text-[10px] text-gray-400 flex items-center gap-1 ml-auto font-mono">
                        <MapPin className="w-3 h-3 text-[#D4AF37]" />
                        {alert.location.district}
                      </span>
                    </div>
                    <h4 className="text-xs font-black text-white">{alert.title}</h4>
                  </div>
                </div>

                <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed">{alert.description}</p>

                <div className="flex items-center justify-between text-[10px] text-gray-500 font-mono pt-2 border-t border-gray-800/50">
                  <span>Confiance: <strong className="text-sky-400">{alert.confidenceScore}%</strong> • Risque: <strong className="text-red-400">{alert.riskScore}/100</strong></span>
                  <span>{new Date(alert.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* RIGHT COLUMN: Selected Alert Actions & Audit details (24 & 25) */}
        {selectedAlert && (
          <div className="lg:col-span-7 bg-[#121212] border border-gray-800 rounded-3xl p-5 space-y-4 animate-in slide-in-from-right duration-200">
            
            {/* Header / Dismiss */}
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div>
                <h3 className="text-xs font-black text-[#D4AF37] font-serif uppercase tracking-wider">Console d'Alerte Souveraine</h3>
                <p className="text-[9px] text-gray-400 font-mono">Alerte ID: {selectedAlert.alertId}</p>
              </div>
              <button 
                onClick={() => setSelectedAlert(null)}
                className="p-1 rounded-lg bg-gray-900 border border-gray-800 text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Alert Header Block */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getSeverityBadgeColor(selectedAlert.severity)}`}>
                  {selectedAlert.severity}
                </span>
                <span className={`px-2 py-0.2 rounded font-mono text-[9px] font-black uppercase ${getStatusBadgeColor(selectedAlert.status)}`}>
                  {selectedAlert.status}
                </span>
                <span className="text-[10px] text-gray-400 ml-auto font-mono flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(selectedAlert.createdAt).toLocaleDateString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <h4 className="text-sm font-black text-white">{selectedAlert.title}</h4>
              <p className="text-xs text-gray-300 bg-black/40 p-3.5 rounded-xl border border-gray-900 leading-relaxed whitespace-pre-wrap">
                {selectedAlert.description}
              </p>
            </div>

            {/* 25 — "Pourquoi cette alerte ?" RELATION AVEC INTELLIGENCE */}
            <div className="p-4 bg-[#0F0F0F] border border-gray-800/80 rounded-2xl space-y-3">
              <h4 className="text-[10px] font-bold text-sky-400 uppercase font-mono flex items-center gap-1.5 border-b border-gray-800/80 pb-1.5">
                <Activity className="w-4 h-4 text-[#D4AF37]" />
                <span>Pourquoi cette alerte ? (Réseau de Preuves)</span>
              </h4>

              <div className="grid grid-cols-2 gap-4 text-left">
                <div className="space-y-1">
                  <span className="text-[9px] text-gray-400 font-mono font-bold block">SCORE DE RISQUE</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-white font-mono">{selectedAlert.riskScore}/100</span>
                    <span className="text-[9px] px-1.5 py-0.2 bg-red-950 text-red-400 border border-red-900/50 rounded font-bold font-mono">
                      {selectedAlert.riskScore >= 80 ? 'CRITIQUE' : 'ÉLEVÉ'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[9px] text-gray-400 font-mono font-bold block">INDICE DE CONFIANCE</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-white font-mono">{selectedAlert.confidenceScore}%</span>
                    <span className="text-[9px] px-1.5 py-0.2 bg-sky-950 text-sky-400 border border-sky-900/50 rounded font-bold font-mono">
                      {selectedAlert.confidenceScore >= 70 ? 'ÉLEVÉ' : 'MODÉRÉ'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Source Events Aggregation */}
              <div className="space-y-1.5 pt-1.5 border-t border-gray-800/50">
                <span className="text-[9px] font-mono font-bold text-gray-400 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Signalements Agrégés ({selectedAlert.sourceEventIds.length})</span>
                </span>
                
                <div className="space-y-1 max-h-24 overflow-y-auto no-scrollbar">
                  {selectedAlert.sourceEventIds.map((id, index) => (
                    <div key={id} className="text-[10px] p-2 rounded-lg bg-black/60 border border-gray-900 flex justify-between items-center text-gray-300">
                      <span>Rapport #{index + 1} ({id.substring(0, 10)}...)</span>
                      <span className="font-mono text-[9px] text-gray-500">📍 Zone {selectedAlert.location.district}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Audit History Timeline */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-0.5 text-gray-400">
                <History className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="text-[10px] font-bold text-white uppercase font-mono">Piste d'Audit Interne (Sécurité)</span>
              </div>
              
              <div className="bg-black/30 border border-gray-900 rounded-2xl p-3 divide-y divide-gray-900 max-h-32 overflow-y-auto no-scrollbar text-left">
                {audits.filter(aud => aud.alertId === selectedAlert.alertId).length === 0 ? (
                  <p className="text-[9px] text-gray-500 italic text-center py-2">Aucun audit pour cette alerte.</p>
                ) : (
                  audits
                    .filter(aud => aud.alertId === selectedAlert.alertId)
                    .map(aud => (
                      <div key={aud.auditId} className="py-2 first:pt-0 last:pb-0 text-[10px] space-y-0.5">
                        <div className="flex justify-between font-mono text-gray-400">
                          <span className="font-bold text-white">[{aud.action}] - {aud.actorRole} ({aud.actorId.substring(0, 10)})</span>
                          <span>{new Date(aud.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className="text-gray-300">{aud.reason}</p>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* ACTION FORMS & BUTTONS MODAL TRIGGER (24) */}
            <div className="pt-2 border-t border-gray-800 space-y-3">
              <div className="flex flex-wrap gap-2 justify-end">
                
                {/* Acknowledge (Alerte lue / enregistrée) */}
                <button
                  onClick={() => triggerAcknowledge(selectedAlert.alertId)}
                  className="px-3.5 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-xs font-bold text-gray-300 border border-gray-800 flex items-center gap-1"
                >
                  <ThumbsUp className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Acknowledge ({selectedAlert.acknowledgedCount || 0})</span>
                </button>

                {/* Adjust Confidence Score (C5.1 / C5.2 Override) */}
                <button
                  onClick={() => {
                    setCustomConfidence(selectedAlert.confidenceScore);
                    setShowActionModal('update_confidence');
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-xs font-bold text-gray-300 border border-gray-800 flex items-center gap-1"
                >
                  <Sliders className="w-3.5 h-3.5 text-sky-400" />
                  <span>Ajuster Confiance</span>
                </button>

                {/* Action when state is PENDING_REVIEW */}
                {selectedAlert.status === 'PENDING_REVIEW' && (
                  <>
                    <button
                      onClick={() => setShowActionModal('approve')}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-xs font-extrabold text-black flex items-center gap-1 shadow-lg"
                    >
                      <Check className="w-4 h-4" />
                      <span>Approuver Alerte</span>
                    </button>
                    <button
                      onClick={() => setShowActionModal('reject')}
                      className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white flex items-center gap-1 shadow-lg"
                    >
                      <X className="w-4 h-4" />
                      <span>Rejeter</span>
                    </button>
                  </>
                )}

                {/* Action when state is ACTIVE */}
                {(selectedAlert.status === 'ACTIVE' || selectedAlert.status === 'ACKNOWLEDGED') && (
                  <>
                    <button
                      onClick={() => setShowActionModal('resolve')}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 text-xs font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Marquer Résolu</span>
                    </button>
                    <button
                      onClick={() => setShowActionModal('cancel')}
                      className="px-4 py-2.5 rounded-xl bg-red-950/20 text-red-400 border border-red-500/20 hover:bg-red-950/30 text-xs font-bold flex items-center gap-1"
                    >
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      <span>Annuler l'Alerte</span>
                    </button>
                  </>
                )}

              </div>
            </div>

          </div>
        )}

      </div>

      {/* MODAL WINDOW FOR FOUNDER ACTION MOTIVATION */}
      {showActionModal && selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-4 font-sans text-[#F5F1E6]">
          <div className="w-full max-w-md bg-[#121212] border-2 border-[#D4AF37]/60 rounded-3xl p-6 space-y-4">
            
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h4 className="text-sm font-black font-serif text-white uppercase tracking-wider flex items-center gap-1.5">
                <AlertOctagon className="w-5 h-5 text-[#D4AF37]" />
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
                className="p-1 rounded-lg bg-gray-900 text-gray-400 hover:text-white"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {successMessage ? (
              <div className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold text-center animate-pulse">
                {successMessage}
              </div>
            ) : (
              <form onSubmit={handleExecuteAction} className="space-y-4">
                
                {showActionModal === 'update_confidence' && (
                  <div className="space-y-2">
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

                <div className="space-y-1.5">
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

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowActionModal(null)}
                    className="px-4 py-2.5 rounded-xl bg-gray-900 border border-gray-800 text-xs font-bold text-gray-400"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs"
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
