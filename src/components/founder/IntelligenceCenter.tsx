import React, { useMemo, useState, useEffect } from 'react';
import { 
  Sparkles, 
  TrendingUp, 
  AlertTriangle, 
  ShieldCheck, 
  Cpu, 
  Radio, 
  Users, 
  Activity, 
  Layers, 
  MapPin, 
  CheckCircle2, 
  XCircle, 
  ChevronDown, 
  ChevronUp,
  Search,
  Zap,
  Info,
  Server,
  FileSpreadsheet,
  Clock,
  CheckCircle,
  Database,
  BarChart3,
  Play,
  RotateCcw,
  ShieldAlert,
  HelpCircle
} from 'lucide-react';
import { getStoredIncidents, formatTimeAgo } from '../../utils/storage';
import { 
  correlateIncidentsIntoSituations, 
  calculateZoneIndex,
  calculateTrend,
  detectAnomalies,
  deriveRiskZones,
  ENGINE_VERSION,
  getSimulationScenarios,
  calculateSourceReliability,
  DECISION_POLICY_CONFIG,
  detectSuspiciousCoordinatedActivity,
  evaluateAlert
} from '../../services/IntelligenceService';
import { Situation, Incident } from '../../types';
import { SituationRepository } from '../../repositories/SituationRepository';

export const IntelligenceCenter: React.FC = () => {
  const incidents = useMemo(() => getStoredIncidents(), []);
  
  // Instant calculated situations
  const computedSituations = useMemo(() => correlateIncidentsIntoSituations(incidents), [incidents]);

  // Firestore Real situations state
  const [realSituations, setRealSituations] = useState<Situation[]>([]);
  const [isLoadingReal, setIsLoadingReal] = useState(false);
  const [visionMode, setVisionMode] = useState<'real' | 'diagnostic'>('real');

  const [selectedSituationId, setSelectedSituationId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'critical' | 'active' | 'confirming'>('all');
  const [activeSubTab, setActiveSubTab] = useState<'situations' | 'diagnostics' | 'simulation' | 'reliability'>('situations');

  // Simulation State
  const simulationScenarios = useMemo(() => getSimulationScenarios(), []);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('scenario_single');
  const [simulationResults, setSimulationResults] = useState<{
    situations: Situation[];
    anomalies: { detected: boolean; explanation: string };
    trend: { status: string; explanation: string };
    suspicious: { detected: boolean; reason?: string };
  } | null>(null);

  const activeScenario = useMemo(() => {
    return simulationScenarios.find(s => s.id === selectedScenarioId) || simulationScenarios[0];
  }, [selectedScenarioId, simulationScenarios]);

  // Sync and load situations from Firestore on mount
  useEffect(() => {
    async function loadAndSync() {
      setIsLoadingReal(true);
      try {
        await SituationRepository.syncWithFirestore(computedSituations);
        const fresh = await SituationRepository.getFromFirestore();
        if (fresh && fresh.length > 0) {
          setRealSituations(fresh);
        } else {
          setRealSituations(computedSituations);
        }
      } catch (err) {
        console.warn("Could not sync situations with Firestore, utilizing computed as fallback", err);
        setRealSituations(computedSituations);
      } finally {
        setIsLoadingReal(false);
      }
    }
    loadAndSync();
  }, [incidents, computedSituations]);

  const handleRunSimulation = () => {
    const simIncidents = activeScenario.incidents;
    const simSituations = correlateIncidentsIntoSituations(simIncidents);
    const simAnomalies = detectAnomalies(simIncidents);
    const simTrend = calculateTrend(simIncidents);
    const simSuspicious = detectSuspiciousCoordinatedActivity(simIncidents);

    setSimulationResults({
      situations: simSituations,
      anomalies: simAnomalies,
      trend: simTrend,
      suspicious: simSuspicious
    });
  };

  const handleResetSimulation = () => {
    setSimulationResults(null);
  };

  // Source Reliability Audit State
  const uniqueAuthors = useMemo(() => {
    const authorsMap = new Map<string, { id?: string; name: string; level: string }>();
    incidents.forEach(inc => {
      const key = inc.authorId || (inc.authorName ? inc.authorName.trim().toLowerCase() : null);
      if (key && !authorsMap.has(key)) {
        authorsMap.set(key, {
          id: inc.authorId,
          name: inc.authorName || 'Citoyen AfriSOS',
          level: inc.authorLevel || 'Nouveau'
        });
      }
    });

    if (authorsMap.size === 0) {
      authorsMap.set('moussa_diop', { id: 'usr-1', name: 'Moussa Diop', level: 'Sentinelle' });
      authorsMap.set('awa_kone', { id: 'usr-2', name: 'Awa Koné', level: 'Protecteur' });
      authorsMap.set('koffi_mensah', { id: 'usr-3', name: 'Koffi Mensah', level: 'Éclaireur' });
    }

    return Array.from(authorsMap.values());
  }, [incidents]);

  const authorsTrustData = useMemo(() => {
    return uniqueAuthors.map(author => {
      const trust = calculateSourceReliability(author.name, author.level, incidents, author.id);
      return {
        ...author,
        trustScore: trust.score,
        confirmed: trust.confirmedCount,
        rejected: trust.rejectedCount,
        flag: trust.flag
      };
    }).sort((a, b) => b.trustScore - a.trustScore);
  }, [uniqueAuthors, incidents]);

  // Double Vision selection
  const activeSituationsList = useMemo(() => {
    const list = visionMode === 'real' ? realSituations : computedSituations;
    return (list || []).filter(Boolean);
  }, [visionMode, realSituations, computedSituations]);

  const criticalSituations = activeSituationsList.filter(s => s?.severity === 'critique' || s?.severity === 'eleve');
  const confirmingSituations = activeSituationsList.filter(s => s?.status === 'CONFIRMING' || s?.status === 'DETECTED');
  const mergedCount = activeSituationsList.filter(s => (s?.reportCount || 0) > 1).length;

  const filteredSituations = activeSituationsList.filter(s => {
    if (!s) return false;
    if (filter === 'critical') return s.severity === 'critique' || s.severity === 'eleve';
    if (filter === 'active') return s.status === 'ACTIVE';
    if (filter === 'confirming') return s.status === 'CONFIRMING' || s.status === 'DETECTED';
    return true;
  });

  const districtsToMonitor = ['Cocody', 'Plateau', 'Yopougon', 'Treichville', 'Abobo'];
  const districtIndices = districtsToMonitor.map(d => calculateZoneIndex(d, 'Abidjan', activeSituationsList));

  // Handle fallback or selected situation matching safely
  const selectedSituation = useMemo(() => {
    if (!activeSituationsList || activeSituationsList.length === 0) return null;
    return activeSituationsList.find(s => s && s.id === selectedSituationId) || activeSituationsList[0] || null;
  }, [selectedSituationId, activeSituationsList]);

  // Engine trend & anomaly diagnostics
  const globalTrend = useMemo(() => calculateTrend(incidents), [incidents]);
  const globalAnomaly = useMemo(() => detectAnomalies(incidents), [incidents]);
  const globalSuspicious = useMemo(() => detectSuspiciousCoordinatedActivity(incidents), [incidents]);
  const riskZones = useMemo(() => deriveRiskZones(activeSituationsList), [activeSituationsList]);

  // Gap Audit Analysis (Mode Diagnostic)
  const gapsAnalysis = useMemo(() => {
    const list: string[] = [];
    const computedMap = new Map<string, Situation>(computedSituations.filter(s => s && s.id).map(s => [s.id, s]));
    const realMap = new Map<string, Situation>(realSituations.filter(s => s && s.id).map(s => [s.id, s]));

    computedSituations.forEach(comp => {
      if (!comp || !comp.id) return;
      const compShortId = comp.id.split('_').pop() || comp.id;
      const stored = realMap.get(comp.id);
      if (!stored) {
        list.push(`⚡ Situation [${compShortId}] "${comp.title || 'Situation'}" : Présente uniquement localement. En attente de persistance.`);
      } else {
        if (stored.confidenceScore !== comp.confidenceScore) {
          list.push(`⚖️ Écart Confiance [${compShortId}] : Firestore = ${stored.confidenceScore}%, Instantané = ${comp.confidenceScore}%`);
        }
        if (stored.status !== comp.status) {
          list.push(`🔄 Écart Statut [${compShortId}] : Firestore = ${stored.status}, Instantané = ${comp.status}`);
        }
      }
    });

    realSituations.forEach(stored => {
      if (stored && stored.id && !computedMap.has(stored.id)) {
        const storedShortId = stored.id.split('_').pop() || stored.id;
        list.push(`📁 Archive Firestore [${storedShortId}] "${stored.title || 'Situation'}" : Stockée sur le Cloud, absente des incidents actifs actuels.`);
      }
    });

    if (list.length === 0) {
      list.push("✅ Alignement Parfait : Aucune déviation détectée entre Firestore et le moteur local.");
    }

    return list;
  }, [computedSituations, realSituations]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white font-sans pb-20 select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DE L'INTELLIGENCE CENTER */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Cpu className="w-6 h-6 text-[#D4AF37] animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  SÉCURITÉ & IA
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  THE THRONE • MOTEUR ACTIF {ENGINE_VERSION}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre d'Intelligence Algorithmique
              </h2>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-mono font-bold shrink-0 self-start md:self-auto">
            MOTEUR ACTIF • {ENGINE_VERSION}
          </span>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Supervision du Fondateur des algorithmes d'intelligence souveraine, d'anti-spam, de séparation risque/confiance et d'auditabilité d'AfriSOS.
        </p>

        {/* Sub Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E0D5] dark:border-gray-800/80 pt-3">
          <button
            onClick={() => setActiveSubTab('situations')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
              activeSubTab === 'situations'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm font-black'
                : 'bg-[#FAF7F0] dark:bg-[#0A0A0A] text-[#6B6661] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-gray-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Situations ({activeSituationsList.length})</span>
          </button>

            <button
              onClick={() => setActiveSubTab('diagnostics')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                activeSubTab === 'diagnostics'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-white dark:bg-[#0A0A0A] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Diagnostics du Moteur</span>
            </button>

            <button
              onClick={() => setActiveSubTab('simulation')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                activeSubTab === 'simulation'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-white dark:bg-[#0A0A0A] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Simulation de Crise (Adversarial Tests)</span>
            </button>

            <button
              onClick={() => setActiveSubTab('reliability')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                activeSubTab === 'reliability'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-white dark:bg-[#0A0A0A] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Index de Confiance des Sources</span>
            </button>
          </div>
      </div>

      {activeSubTab === 'situations' && (
        <>
          {/* Double Vision Mode Switcher */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D4AF37] animate-pulse" />
              <span className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wide">
                Double Vision Opérationnelle du Fondateur
              </span>
            </div>
            <div className="flex items-center gap-1.5 bg-[#FAF7F0] dark:bg-black p-1 rounded-xl border border-[#E5E0D5] dark:border-gray-800 self-end sm:self-auto">
              <button
                onClick={() => setVisionMode('real')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                  visionMode === 'real'
                    ? 'bg-[#D4AF37] text-black font-extrabold'
                    : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                Vision Réelle (Firestore)
              </button>
              <button
                onClick={() => setVisionMode('diagnostic')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                  visionMode === 'diagnostic'
                    ? 'bg-amber-500 text-black font-extrabold'
                    : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                Vision Diagnostic (Audit d'Écart)
              </button>
            </div>
          </div>

          {/* Gap Analysis Log (Mode Diagnostic) */}
          {visionMode === 'diagnostic' && (
            <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2 animate-in slide-in-from-top-2 duration-150 shadow-md">
              <div className="flex items-center justify-between border-b border-amber-500/10 pb-1.5">
                <span className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 animate-pulse" />
                  Rapport de Rapprochement d'Écart de l'Audit Moteur
                </span>
                <span className="text-[9px] text-gray-400 font-mono">Dernière vérification : temps réel</span>
              </div>
              <div className="space-y-1 max-h-[140px] overflow-y-auto font-mono text-[10px] text-gray-300 no-scrollbar">
                {gapsAnalysis.map((gap, i) => (
                  <div key={i} className="py-1 border-b border-gray-800/40 last:border-0 leading-tight">
                    {gap}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* District Zone Index Surveillance */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#171513] dark:text-white font-mono uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#D4AF37]" /> Surveillance des Districts
              </span>
              <span className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">Abidjan & Zones Clés</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {districtIndices.map((idx) => (
                <div key={idx.zoneName} className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-center space-y-1">
                  <div className="text-[11px] font-bold text-[#171513] dark:text-gray-200">{idx.zoneName}</div>
                  <div className="text-sm font-black text-[#A98720] dark:text-[#D4AF37] font-mono">{idx.indexScore}/100</div>
                  <div className="text-[9px] text-[#6B6661] dark:text-gray-400">{idx.activeSituationsCount} situation(s)</div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Grid: Situation List & Detail Score Explainer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            
            {/* Left Column: Situations List */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {[
                  { id: 'all', label: 'Toutes' },
                  { id: 'critical', label: 'Critiques' },
                  { id: 'active', label: 'Actives' },
                  { id: 'confirming', label: 'À Confirmer' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id as any)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all border cursor-pointer ${
                      filter === f.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-white dark:bg-[#0A0A0A] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                {isLoadingReal ? (
                  <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#6B6661] dark:text-gray-400 space-y-2 shadow-xs">
                    <Cpu className="w-6 h-6 text-[#D4AF37] animate-spin mx-auto" />
                    <p>Chargement et synchronisation avec Firestore...</p>
                  </div>
                ) : filteredSituations.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#6B6661] dark:text-gray-400 space-y-1 shadow-xs">
                    <p className="font-bold text-[#171513] dark:text-gray-300">Aucune situation détectée.</p>
                    <p className="text-[10px] text-[#8C867E] dark:text-gray-500">Données insuffisantes pour établir une synthèse actuellement.</p>
                  </div>
                ) : (
                  filteredSituations.map(s => {
                    if (!s || !s.id) return null;
                    const isSelected = selectedSituation?.id === s.id;
                    const shortId = s.id ? s.id.split('_').pop() || s.id : 'N/A';
                    const districtName = s.center?.district || s.center?.city || 'Zone non spécifiée';
                    const severityVal = s.severity || 'modere';
                    const confidenceScoreVal = s.confidenceScore ?? 0;
                    const reportCountVal = s.reportCount ?? 0;
                    const sourcesCountVal = s.independentSourcesCount ?? 0;
                    const lastSeenStr = s.lastSeenAt ? formatTimeAgo(s.lastSeenAt) : 'Temps inconnu';

                    return (
                      <div
                        key={s.id}
                        onClick={() => setSelectedSituationId(s.id)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 shadow-xs ${
                          isSelected
                            ? 'bg-[#FAF7F0] dark:bg-[#1A1A1A] border-[#D4AF37] shadow-lg'
                            : 'bg-white dark:bg-[#0A0A0A] border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-[#A98720] dark:text-[#D4AF37] font-bold">
                            #{shortId} • {districtName}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                              severityVal === 'critique' ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400' :
                              severityVal === 'eleve' ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400' :
                              severityVal === 'modere' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' :
                              'bg-gray-500/20 text-gray-500 dark:text-gray-400'
                            }`}>
                              RISQUE {severityVal.toUpperCase()}
                            </span>
                            <span className="text-xs font-extrabold text-[#A98720] dark:text-[#D4AF37] font-mono">
                              Confiance {confidenceScoreVal}/100
                            </span>
                          </div>
                        </div>

                        <h4 className="text-xs font-bold text-[#171513] dark:text-white line-clamp-1">{s.title || 'Situation sans titre'}</h4>

                        <div className="flex items-center justify-between text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">
                          <span>{reportCountVal} rapport(s)</span>
                          <span>{sourcesCountVal} source(s) indép.</span>
                          <span>{lastSeenStr}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Score Inspector & Audit breakdown */}
            <div>
              {selectedSituation ? (
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 sticky top-2 shadow-xs">
                  <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
                    <div>
                      <span className="text-[10px] font-mono text-[#A98720] dark:text-[#D4AF37] font-bold uppercase">
                        SÉPARATION RISQUE / CONFIANCE (CRITIQUE)
                      </span>
                      <h3 className="text-xs font-extrabold text-[#171513] dark:text-white mt-0.5">{selectedSituation.title || 'Situation sélectionnée'}</h3>
                    </div>
                  </div>

                  {/* Dual Score Representation */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-center">
                      <div className="text-[10px] font-mono text-gray-400 light:text-[#57524D] uppercase">RISQUE D'INCIDENT</div>
                      <div className={`text-lg font-mono font-black ${
                        selectedSituation.severity === 'critique' ? 'text-rose-400' :
                        selectedSituation.severity === 'eleve' ? 'text-orange-400' :
                        selectedSituation.severity === 'modere' ? 'text-amber-400' : 'text-gray-400'
                      }`}>
                        {(selectedSituation.severity || 'MODERE').toUpperCase()}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-center">
                      <div className="text-[10px] font-mono text-gray-400 light:text-[#57524D] uppercase">INDICE DE CONFIANCE</div>
                      <div className="text-lg font-mono font-black text-[#D4AF37] light:text-[#8C7322]">
                        {selectedSituation.confidenceScore ?? 0}/100
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="text-[11px] font-mono text-gray-400 light:text-[#57524D] uppercase">
                      Spécifications de confiance ({selectedSituation.confidenceLabel || 'Donnée indisponible'}) :
                    </div>

                    <div className="p-3 rounded-xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5 font-mono text-[11px]">
                      <div className="text-gray-300 light:text-[#171513] font-bold mb-1">Piliers Positifs :</div>
                      {(selectedSituation.explanation?.positiveFactors || []).length > 0 ? (
                        (selectedSituation.explanation?.positiveFactors || []).map((f, i) => (
                          <div key={i} className="text-emerald-400 light:text-emerald-700 flex items-start gap-1.5 leading-tight">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{f}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-gray-500 italic text-[10px]">Aucun facteur positif spécifique.</div>
                      )}

                      <div className="text-gray-300 light:text-[#171513] font-bold mt-3 mb-1">Contre-poids / Risques :</div>
                      {(selectedSituation.explanation?.negativeFactors || []).length > 0 ? (
                        (selectedSituation.explanation?.negativeFactors || []).map((f, i) => (
                          <div key={i} className="text-amber-400 light:text-amber-700 flex items-start gap-1.5 leading-tight">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{f}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-gray-500 italic text-[10px]">Aucun facteur négatif identifié.</div>
                      )}
                    </div>

                    {/* Decisive policy mapping output */}
                    <div className="p-3 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-1.5">
                      <div className="text-[10px] font-mono text-gray-400 uppercase">DÉCISION DU MOTEUR (DECISION_POLICY)</div>
                      {(() => {
                        const alertEval = evaluateAlert(selectedSituation);
                        const policyKey = (alertEval?.level || 'INFO') as keyof typeof DECISION_POLICY_CONFIG;
                        const policy = DECISION_POLICY_CONFIG[policyKey] || DECISION_POLICY_CONFIG.OBSERVE;
                        return (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${policy.color}`}>
                                {policy.label}
                              </span>
                              <span className="text-[10px] text-gray-400 font-mono">Sensibilité : {alertEval.level}</span>
                            </div>
                            <p className="text-[11px] text-gray-300 leading-tight">{policy.description}</p>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs text-[#D4AF37] space-y-1">
                      <div className="font-bold flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5" /> Recommandation Moteur Générée :
                      </div>
                      <p className="text-[11px] leading-relaxed text-gray-200">{selectedSituation.recommendation || 'Observer et suivre la situation.'}</p>
                    </div>

                    {/* Interactive Evolution Timeline & Audit Trail */}
                    <div className="p-3.5 rounded-xl bg-black/40 border border-gray-800/80 space-y-3 mt-3">
                      <div className="text-[10px] font-mono text-gray-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-gray-800/60 pb-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>HISTORIQUE D'ÉVOLUTION & TRACES D'AUDIT SOUVERAIN</span>
                      </div>
                      
                      <div className="relative pl-4 border-l border-gray-800 space-y-4">
                        {/* Step 1: Detection */}
                        <div className="relative">
                          <div className="absolute -left-[21px] mt-0.5 w-2.5 h-2.5 rounded-full bg-[#D4AF37] border-2 border-black" />
                          <div className="text-[11px] font-bold text-white">Détection Spatio-temporelle Initiale</div>
                          <div className="text-[9px] text-gray-400 font-mono mt-0.5">
                            {selectedSituation.firstSeenAt ? new Date(selectedSituation.firstSeenAt).toLocaleString('fr-FR') : 'Date indisponible'}
                          </div>
                          <p className="text-[10px] text-gray-400 mt-1 leading-snug">
                            Corrélation automatique de {selectedSituation.reportCount ?? 0} signalements bruts d'incidents de type <strong className="text-white">{(selectedSituation.type || 'Inconnu').toUpperCase()}</strong>.
                          </p>
                        </div>

                        {/* Step 2: Source Consolidation */}
                        <div className="relative">
                          <div className="absolute -left-[21px] mt-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-black" />
                          <div className="text-[11px] font-bold text-white">Consolidation des Sources Indépendantes</div>
                          <div className="text-[10px] text-gray-300 mt-1 leading-snug">
                            Identifié <span className="text-emerald-400 font-bold">{selectedSituation.independentSourcesCount ?? 0}</span> source(s) d'information indépendante(s).
                          </div>
                        </div>

                        {/* Step 3: Community Voting */}
                        <div className="relative">
                          <div className="absolute -left-[21px] mt-0.5 w-2.5 h-2.5 rounded-full bg-blue-400 border-2 border-black" />
                          <div className="text-[11px] font-bold text-white">Audit des Confirmations & Contestations</div>
                          <div className="text-[10px] text-gray-300 mt-1 leading-snug">
                            Prise en compte de <span className="text-emerald-400 font-bold">{selectedSituation.confirmationCount ?? 0}</span> vote(s) de validation et <span className="text-rose-400 font-bold">{selectedSituation.rejectionCount ?? 0}</span> contestation(s) terrain.
                          </div>
                        </div>

                        {/* Step 4: Stabilisation */}
                        <div className="relative">
                          <div className="absolute -left-[21px] mt-0.5 w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-pulse border-2 border-black" />
                          <div className="text-[11px] font-bold text-[#D4AF37]">État de Stabilisation Courant</div>
                          <div className="text-[9px] text-gray-400 font-mono mt-0.5">
                            Mise à jour : {selectedSituation.updatedAt ? new Date(selectedSituation.updatedAt).toLocaleString('fr-FR') : 'Date indisponible'}
                          </div>
                          <div className="text-[10px] text-gray-300 mt-1 leading-snug">
                            Situation verrouillée sur le statut <strong className="text-[#D4AF37]">{selectedSituation.status || 'STABLE'}</strong> avec une évolution évaluée à <strong className="text-white">{selectedSituation.evolution || 'Stable'}</strong>.
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 text-[10px] text-gray-500 font-mono flex items-center justify-between">
                      <span>ID : {selectedSituation.id || 'N/A'}</span>
                      <span>v{ENGINE_VERSION}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#6B6661] dark:text-gray-400 space-y-2 shadow-xs">
                  <Info className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
                  <p>Données insuffisantes pour établir une synthèse détaillée.</p>
                  <p className="text-[10px] text-[#8C867E] dark:text-gray-500">Sélectionnez une situation ou attendez de nouveaux signalements.</p>
                </div>
              )}
            </div>

          </div>
        </>
      )}

      {activeSubTab === 'diagnostics' && (
        <div className="space-y-4 animate-in fade-in">
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-1 text-center shadow-xs">
              <Database className="w-5 h-5 text-[#D4AF37] mx-auto" />
              <div className="text-xs font-mono uppercase text-[#6B6661] dark:text-gray-400">Rapports Bruts</div>
              <div className="text-2xl font-black text-[#171513] dark:text-white font-mono">{incidents.length}</div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-1 text-center shadow-xs">
              <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="text-xs font-mono uppercase text-[#6B6661] dark:text-gray-400">Situations Corrélées</div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">{activeSituationsList.length}</div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-1 text-center shadow-xs">
              <Activity className="w-5 h-5 text-rose-500 mx-auto animate-pulse" />
              <div className="text-xs font-mono uppercase text-[#6B6661] dark:text-gray-400">Anomalies Actives</div>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-500 font-mono">
                {globalAnomaly.detected ? '1' : '0'}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-1 text-center shadow-xs">
              <ShieldAlert className="w-5 h-5 text-amber-500 mx-auto" />
              <div className="text-xs font-mono uppercase text-[#6B6661] dark:text-gray-400">Abus Coordonnés</div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-500 font-mono">
                {globalSuspicious.detected ? '1' : '0'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Left: Engine Config & Params */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-amber-500/30 dark:border-[#D4AF37]/30 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
                <Server className="w-4 h-4 text-[#D4AF37]" />
                <h4 className="text-xs font-black uppercase">Fiche Technique du Moteur</h4>
              </div>

              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Moteur Actif :</span>
                  <span className="text-white font-bold text-right">AfriSOS Intelligence v{ENGINE_VERSION}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Rayon de Regroupement :</span>
                  <span className="text-[#D4AF37] font-bold text-right">450 mètres (Spatio-temporel)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Fenêtre Temporelle de Corrélation :</span>
                  <span className="text-[#D4AF37] font-bold text-right">60 minutes</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Limite Anti-Spam / Doublons :</span>
                  <span className="text-white font-bold text-right">300 mètres / 30 mins</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Décroissance Temporelle (Transitoire) :</span>
                  <span className="text-white font-bold text-right">Demi-vie de 2h (accident, trafic)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-800/60">
                  <span className="text-gray-400">Décroissance Temporelle (Persistant) :</span>
                  <span className="text-emerald-400 font-bold text-right">Demi-vie de 6h (inondation, incendie)</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-gray-400">Calcul du Trend (Tendance) :</span>
                  <span className="text-white font-bold text-right">Min 3 rapports, RISING / FALLING / STABLE</span>
                </div>
              </div>
            </div>

            {/* Right: Validation & Guardrails Audit Checklist */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h4 className="text-xs font-black uppercase text-[#171513] dark:text-white">Registre d'Audit Souverain</h4>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#171513] dark:text-white">Séparation Totale Risque et Confiance</div>
                    <p className="text-[10px] text-[#6B6661] dark:text-gray-400">Chaque incident est évalué de façon indépendante sur sa dangerosité (gravité) et sa robustesse de preuve (confiance).</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#171513] dark:text-white">Algorithme Déterministe Centralisé</div>
                    <p className="text-[10px] text-[#6B6661] dark:text-gray-400">Aucun calcul critique n'est dispersé dans l'affichage React. Tout passe par l'architecture centrale d'IntelligenceService.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#171513] dark:text-white">Détection Contradictoire (Conflits)</div>
                    <p className="text-[10px] text-[#6B6661] dark:text-gray-400">Identifie activement les litiges communautaires (confirmations équivalentes aux rejections) pour stopper les fausses alertes.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RiskZones Output Sheet */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
              <span className="text-xs font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
                Zones de Risque Abstraites (Moteur Émetteur)
              </span>
              <span className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">Dernier calcul : instantané</span>
            </div>

            {riskZones.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B6661] dark:text-gray-400 italic">
                Aucune zone de risque détectée à cette heure.
              </div>
            ) : (
              <div className="space-y-2">
                {/* Mobile stacked cards (< sm) */}
                <div className="sm:hidden space-y-2">
                  {riskZones.map((z) => (
                    <div key={z.zoneId} className="p-2.5 rounded-xl bg-black/60 border border-gray-800 space-y-1.5 font-mono text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#D4AF37] font-bold">#{z.zoneId ? z.zoneId.split('_').pop() : 'N/A'}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          z.riskScore >= 75 ? 'bg-red-500/20 text-red-400' :
                          z.riskScore >= 45 ? 'bg-amber-500/20 text-amber-300' :
                          'bg-emerald-500/20 text-emerald-400'
                        }`}>
                          Score: {z.riskScore}/100
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-gray-300 text-[11px]">
                        <span className="text-white font-bold">{z.center?.district || z.center?.city || 'Zone non spécifiée'}</span>
                        <span>{z.eventCount} foyer{z.eventCount > 1 ? 's' : ''}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-gray-400 border-t border-gray-900 pt-1">
                        <span>Confiance : <strong className="text-[#D4AF37]">{z.confidence}%</strong></span>
                        <span>{z.updatedAt ? formatTimeAgo(z.updatedAt) : 'Inconnu'}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table (sm+) */}
                <div className="hidden sm:block overflow-x-hidden">
                  <table className="w-full text-[11px] font-mono text-left border-collapse">
                    <thead>
                      <tr className="text-gray-400 border-b border-gray-800 pb-1">
                        <th className="py-1.5 font-bold">Zone ID</th>
                        <th className="py-1.5 font-bold">Secteur</th>
                        <th className="py-1.5 font-bold text-center">Gravité Risque</th>
                        <th className="py-1.5 font-bold text-center">Foyers</th>
                        <th className="py-1.5 font-bold text-center">Indice Confiance</th>
                        <th className="py-1.5 font-bold text-right">Dernier signal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {riskZones.map((z) => (
                        <tr key={z.zoneId} className="border-b border-gray-800/50 hover:bg-black/40">
                          <td className="py-2 text-[#D4AF37] font-bold">#{z.zoneId ? z.zoneId.split('_').pop() : 'N/A'}</td>
                          <td className="py-2 text-white">{z.center?.district || z.center?.city || 'Zone non spécifiée'}</td>
                          <td className="py-2 text-center font-bold">
                            <span className={`px-1.5 py-0.5 rounded ${
                              z.riskScore >= 75 ? 'bg-red-500/20 text-red-400' :
                              z.riskScore >= 45 ? 'bg-amber-500/20 text-amber-300' :
                              'bg-emerald-500/20 text-emerald-400'
                            }`}>
                              {z.riskScore}/100
                            </span>
                          </td>
                          <td className="py-2 text-center text-gray-300">{z.eventCount}</td>
                          <td className="py-2 text-center text-[#D4AF37] font-bold">{z.confidence}%</td>
                          <td className="py-2 text-right text-gray-400">{z.updatedAt ? formatTimeAgo(z.updatedAt) : 'Inconnu'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

        </div>
      )}

      {activeSubTab === 'simulation' && (
        <div className="space-y-4 animate-in fade-in">
          
          <div className="p-4 rounded-3xl bg-[#1E160B] border-2 border-[#D4AF37]/50 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#D4AF37]" />
              <h4 className="text-xs font-black uppercase text-white font-serif">Sovereign Sandboxed Simulation Suite</h4>
            </div>
            <p className="text-xs text-gray-300">
              Testez la résilience du moteur face à des situations d'attaque, de spam intensif ou de signalements coordonnés contradictoires. 
              Les simulations s'exécutent entièrement dans un sandbox sécurisé et ne polluent jamais la base de données réelle.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Scenarios Selector */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
              <div className="text-xs font-mono text-[#6B6661] dark:text-gray-400 uppercase">Sélectionner un Scénario d'Attaque</div>
              
              <div className="space-y-2">
                {simulationScenarios.map(s => {
                  const isSelected = selectedScenarioId === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setSelectedScenarioId(s.id);
                        setSimulationResults(null);
                      }}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-[#FAF7F0] dark:bg-[#1A1A1A] border-[#D4AF37] text-[#171513] dark:text-white shadow-xs' 
                          : 'bg-[#FAF7F0]/50 dark:bg-[#0A0D14] border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-400 hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-[#A98720] dark:text-[#D4AF37] mb-1">{s.name}</div>
                      <p className="text-[10px] leading-snug">{s.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  onClick={handleRunSimulation}
                  className="w-full py-2 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Lancer la Simulation</span>
                </button>
              </div>
            </div>

            {/* Sandbox Simulation Results */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
                <span className="text-xs font-mono font-bold text-[#A98720] dark:text-[#D4AF37] uppercase flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 animate-spin text-amber-500" />
                  CONSOLE DE SORTIE SANDBOX (MODE SIMULATION)
                </span>
                {simulationResults && (
                  <button
                    onClick={handleResetSimulation}
                    className="p-1 rounded-lg bg-[#FAF7F0] dark:bg-gray-800 hover:bg-[#EFECE3] dark:hover:bg-gray-700 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white transition-all cursor-pointer border border-[#E5E0D5] dark:border-gray-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {!simulationResults ? (
                <div className="p-12 text-center text-xs text-[#6B6661] dark:text-gray-500 italic space-y-2">
                  <Info className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
                  <p>Veuillez sélectionner un scénario de test adversarial et cliquer sur "Lancer la Simulation".</p>
                </div>
              ) : (
                <div className="space-y-4 animate-in zoom-in duration-150">
                  
                  {/* Warning tag */}
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono text-amber-400 text-center font-bold uppercase tracking-wider">
                    ⚠️ SIMULATION INTERNE EN CUVE FERMÉE • AUCUNE DONNÉE PUBLIQUE POLLUÉE • v{ENGINE_VERSION}
                  </div>

                  {/* Aggregated results */}
                  <div className="grid grid-cols-2 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-0.5">
                      <div className="text-gray-400 light:text-[#57524D] text-[10px] font-mono uppercase">SITUATIONS EXTRAITES</div>
                      <div className="text-lg font-black font-mono text-emerald-400 light:text-emerald-700">{simulationResults.situations.length}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-0.5">
                      <div className="text-gray-400 light:text-[#57524D] text-[10px] font-mono uppercase">INDICE TENDANCE</div>
                      <div className="text-sm font-black font-mono text-white light:text-[#171513] truncate">{simulationResults.trend.status}</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="text-xs font-mono text-gray-400 light:text-[#57524D] uppercase">Situations Corrélées Diagnostiquées :</div>
                    
                    {simulationResults.situations.length === 0 ? (
                      <div className="p-4 rounded-xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-[11px] text-gray-400 light:text-[#57524D] italic">
                        INSUFFICIENT_DATA : Aucun événement suffisant pour justifier une situation critique.
                      </div>
                    ) : (
                      simulationResults.situations.map((sit, i) => {
                        const alertEval = evaluateAlert(sit);
                        return (
                          <div key={i} className="p-3.5 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] space-y-2">
                            <div className="flex items-center justify-between border-b border-gray-800/80 light:border-[#E5DFD5] pb-1.5">
                              <span className="text-[11px] font-extrabold text-[#D4AF37] light:text-[#8C7322]">{sit.title || 'Situation sans titre'}</span>
                              <span className="text-[10px] font-mono text-gray-400 light:text-[#57524D]">Gravité: {(sit.severity || 'MODERE').toUpperCase()}</span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-[10px] font-mono text-gray-300">
                              <div>• Sources Indépendantes : <span className="text-[#D4AF37] font-bold">{sit.independentSourcesCount ?? 0}</span></div>
                              <div>• Confiance Évaluée : <span className="text-[#D4AF37] font-bold">{sit.confidenceScore ?? 0}/100 ({sit.confidenceLabel || 'N/A'})</span></div>
                              <div>• Votes (Confirm/Contest) : <span className="text-emerald-400 font-bold">{sit.confirmationCount ?? 0}</span> / <span className="text-rose-400 font-bold">{sit.rejectionCount ?? 0}</span></div>
                              <div>• Évolution : <span className="text-white font-bold">{sit.evolution || 'Stable'}</span></div>
                            </div>

                            {/* Reasoning display */}
                            <div className="p-2 rounded bg-gray-900/50 border border-gray-800 space-y-1">
                              <div className="text-[9px] font-mono text-gray-400 uppercase">Piliers de raisonnement :</div>
                              {(sit.explanation?.positiveFactors || []).slice(0, 2).map((pf, pfi) => (
                                <div key={pfi} className="text-[9px] text-emerald-400 font-mono flex items-center gap-1">• {pf}</div>
                              ))}
                              {(sit.explanation?.negativeFactors || []).slice(0, 2).map((nf, nfi) => (
                                <div key={nfi} className="text-[9px] text-amber-400 font-mono flex items-center gap-1">• {nf}</div>
                              ))}
                            </div>

                            {/* Decisions policy match */}
                            <div className="pt-1.5 flex items-center justify-between">
                              <span className="text-[9px] text-gray-400 font-mono">Décision : <strong className="text-white">{alertEval?.level || 'INFO'}</strong></span>
                              <span className="text-[10px] text-gray-300 italic">Recommandation : {sit.recommendation || 'Observer'}</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                </div>
              )}
            </div>

          </div>

        </div>
      )}

      {activeSubTab === 'reliability' && (
        <div className="space-y-4 animate-in fade-in">
          
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-2 shadow-xs">
            <span className="text-xs font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              Index Souverain de Confiance des Sources (SourceReliabilityScore)
            </span>
            <p className="text-xs text-[#6B6661] dark:text-gray-400">
              La fiabilité d'un utilisateur évolue dynamiquement en fonction de la validation ou du rejet de ses signalements par la communauté. 
              Les nouveaux utilisateurs commencent avec une confiance modérée, tandis que les Sentinelles de confiance disposent d'un poids préférentiel. 
              Aucune punition n'est permanente.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 shadow-xs">
            {/* Mobile stacked cards (< sm) */}
            <div className="sm:hidden space-y-2">
              {authorsTrustData.map((a, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 space-y-1.5 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#171513] dark:text-white font-bold">{a.name}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      a.flag === 'TRUSTWORTHY' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' :
                      a.flag === 'SUSPECTED_SPAMMER' ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400 animate-pulse' :
                      'bg-[#EFECE3] dark:bg-gray-800 text-[#57524D] dark:text-gray-400'
                    }`}>
                      {a.flag === 'TRUSTWORTHY' ? 'FIABLE' : a.flag === 'SUSPECTED_SPAMMER' ? 'SUSPECTÉ' : 'STABLE'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#A98720] dark:text-[#D4AF37] font-bold">{a.level}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">+{a.confirmed}</span>
                      <span className="text-red-600 dark:text-rose-400 font-bold">-{a.rejected}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white font-bold">
                        {a.trustScore}/100
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table (sm+) */}
            <div className="hidden sm:block overflow-x-hidden">
              <table className="w-full text-xs font-mono text-left border-collapse">
                <thead>
                  <tr className="text-[#6B6661] dark:text-gray-400 border-b border-[#E5E0D5] dark:border-gray-800 pb-1">
                    <th className="py-2">Contributeur</th>
                    <th className="py-2">Niveau Titulaire</th>
                    <th className="py-2 text-center">Signalements Confirmés</th>
                    <th className="py-2 text-center">Signalements Rejetés</th>
                    <th className="py-2 text-center">Score de Confiance</th>
                    <th className="py-2 text-right">Statut Anti-Abus</th>
                  </tr>
                </thead>
                <tbody>
                  {authorsTrustData.map((a, i) => (
                    <tr key={i} className="border-b border-[#E5E0D5] dark:border-gray-800/60 hover:bg-[#FAF7F0] dark:hover:bg-black/40">
                      <td className="py-2.5 text-[#171513] dark:text-white font-bold">{a.name}</td>
                      <td className="py-2.5 text-[#A98720] dark:text-[#D4AF37] font-bold">{a.level}</td>
                      <td className="py-2.5 text-center text-emerald-600 dark:text-emerald-400 font-bold">+{a.confirmed}</td>
                      <td className="py-2.5 text-center text-red-600 dark:text-rose-400 font-bold">-{a.rejected}</td>
                      <td className="py-2.5 text-center font-extrabold text-[#171513] dark:text-white">
                        <div className="inline-block px-1.5 py-0.5 rounded bg-white dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800">
                          {a.trustScore}/100
                        </div>
                      </td>
                      <td className="py-2.5 text-right">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          a.flag === 'TRUSTWORTHY' ? 'bg-emerald-500/20 text-emerald-400' :
                          a.flag === 'SUSPECTED_SPAMMER' ? 'bg-rose-500/20 text-rose-400 animate-pulse' :
                          'bg-gray-800 text-gray-400'
                        }`}>
                          {a.flag === 'TRUSTWORTHY' ? 'FIABLE' :
                           a.flag === 'SUSPECTED_SPAMMER' ? 'SUSPECTÉ' : 'STABLE'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
