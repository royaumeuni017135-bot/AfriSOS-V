import React, { useMemo, useState } from 'react';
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

export const IntelligenceCenter: React.FC = () => {
  const incidents = useMemo(() => getStoredIncidents(), []);
  const situations = useMemo(() => correlateIncidentsIntoSituations(incidents), [incidents]);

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
    const authorsMap = new Map<string, { name: string; level: string }>();
    
    // Add real incidents authors
    incidents.forEach(inc => {
      if (inc.authorName) {
        authorsMap.set(inc.authorName.trim().toLowerCase(), {
          name: inc.authorName,
          level: inc.authorLevel || 'Nouveau'
        });
      }
    });

    // Fallbacks if list is empty to provide real sample structures
    if (authorsMap.size === 0) {
      authorsMap.set('moussa_diop', { name: 'Moussa Diop', level: 'Sentinelle' });
      authorsMap.set('awa_kone', { name: 'Awa Koné', level: 'Protecteur' });
      authorsMap.set('koffi_mensah', { name: 'Koffi Mensah', level: 'Éclaireur' });
    }

    return Array.from(authorsMap.values());
  }, [incidents]);

  const authorsTrustData = useMemo(() => {
    return uniqueAuthors.map(author => {
      const trust = calculateSourceReliability(author.name, author.level, incidents);
      return {
        ...author,
        trustScore: trust.score,
        confirmed: trust.confirmedCount,
        rejected: trust.rejectedCount,
        flag: trust.flag
      };
    }).sort((a, b) => b.trustScore - a.trustScore);
  }, [uniqueAuthors, incidents]);

  const criticalSituations = situations.filter(s => s.severity === 'critique' || s.severity === 'eleve');
  const confirmingSituations = situations.filter(s => s.status === 'CONFIRMING' || s.status === 'DETECTED');
  const mergedCount = situations.filter(s => s.reportCount > 1).length;

  const filteredSituations = situations.filter(s => {
    if (filter === 'critical') return s.severity === 'critique' || s.severity === 'eleve';
    if (filter === 'active') return s.status === 'ACTIVE';
    if (filter === 'confirming') return s.status === 'CONFIRMING' || s.status === 'DETECTED';
    return true;
  });

  const districtsToMonitor = ['Cocody', 'Plateau', 'Yopougon', 'Treichville', 'Abobo'];
  const districtIndices = districtsToMonitor.map(d => calculateZoneIndex(d, 'Abidjan', situations));

  const selectedSituation = situations.find(s => s.id === selectedSituationId) || situations[0];

  // Engine trend & anomaly diagnostics
  const globalTrend = useMemo(() => calculateTrend(incidents), [incidents]);
  const globalAnomaly = useMemo(() => detectAnomalies(incidents), [incidents]);
  const globalSuspicious = useMemo(() => detectSuspiciousCoordinatedActivity(incidents), [incidents]);
  const riskZones = useMemo(() => deriveRiskZones(situations), [situations]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200 text-white font-sans pb-20">
      
      {/* Intelligence Center Header */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#1A1A1A] via-[#121212] to-[#000000] border-2 border-[#D4AF37]/50 space-y-3 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Cpu className="w-40 h-40 text-[#D4AF37]" />
        </div>

        <div className="relative z-10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Cpu className="w-5 h-5 animate-pulse" />
              <h3 className="text-sm font-black text-white font-serif uppercase tracking-wider">
                The Throne — Intelligence Center
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-mono font-bold">
              MOTEUR ACTIF • {ENGINE_VERSION}
            </span>
          </div>

          <p className="text-xs text-gray-300 leading-relaxed">
            Supervision du Fondateur des algorithmes d'intelligence souveraine, d'anti-spam, de séparation risque/confiance et d'auditabilité d'AfriSOS.
          </p>

          {/* Sub Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-800/80 pt-3">
            <button
              onClick={() => setActiveSubTab('situations')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                activeSubTab === 'situations'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#121212] text-gray-400 border-gray-800 hover:border-gray-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Situations Réelles ({situations.length})</span>
            </button>

            <button
              onClick={() => setActiveSubTab('diagnostics')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                activeSubTab === 'diagnostics'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#121212] text-gray-400 border-gray-800 hover:border-gray-700'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Diagnostics du Moteur</span>
            </button>

            <button
              onClick={() => setActiveSubTab('simulation')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                activeSubTab === 'simulation'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#121212] text-gray-400 border-gray-800 hover:border-gray-700'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Simulation de Crise (Adversarial Tests)</span>
            </button>

            <button
              onClick={() => setActiveSubTab('reliability')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                activeSubTab === 'reliability'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#121212] text-gray-400 border-gray-800 hover:border-gray-700'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Index de Confiance des Sources</span>
            </button>
          </div>
        </div>
      </div>

      {activeSubTab === 'situations' && (
        <>
          {/* District Zone Index Surveillance */}
          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white font-mono uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#D4AF37]" /> Surveillance des Districts
              </span>
              <span className="text-[10px] text-gray-400 font-mono">Abidjan & Zones Clés</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {districtIndices.map((idx) => (
                <div key={idx.zoneName} className="p-2.5 rounded-xl bg-black/60 border border-gray-800 text-center space-y-1">
                  <div className="text-[11px] font-bold text-gray-200">{idx.zoneName}</div>
                  <div className="text-sm font-black text-[#D4AF37] font-mono">{idx.indexScore}/100</div>
                  <div className="text-[9px] text-gray-400">{idx.activeSituationsCount} situation(s)</div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Grid: Situation List & Detail Score Explainer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            
            {/* Left Column: Situations List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1">
                {[
                  { id: 'all', label: 'Toutes' },
                  { id: 'critical', label: 'Critiques' },
                  { id: 'active', label: 'Actives' },
                  { id: 'confirming', label: 'À Confirmer' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id as any)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all border ${
                      filter === f.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-[#121212] text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {filteredSituations.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-[#121212] border border-gray-800 text-xs text-gray-400">
                    Aucune situation ne correspond à ce filtre.
                  </div>
                ) : (
                  filteredSituations.map(s => {
                    const isSelected = selectedSituation?.id === s.id;

                    return (
                      <div
                        key={s.id}
                        onClick={() => setSelectedSituationId(s.id)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-[#1A1A1A] border-[#D4AF37] shadow-lg'
                            : 'bg-[#121212] border-gray-800 hover:border-gray-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-[#D4AF37] font-bold">
                            #{s.id.split('_').pop()} • {s.center.district}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                              s.severity === 'critique' ? 'bg-rose-500/20 text-rose-400' :
                              s.severity === 'eleve' ? 'bg-orange-500/20 text-orange-400' :
                              s.severity === 'modere' ? 'bg-amber-500/20 text-amber-300' :
                              'bg-gray-500/20 text-gray-400'
                            }`}>
                              RISQUE {s.severity.toUpperCase()}
                            </span>
                            <span className="text-xs font-extrabold text-[#D4AF37] font-mono">
                              Confiance {s.confidenceScore}/100
                            </span>
                          </div>
                        </div>

                        <h4 className="text-xs font-bold text-white line-clamp-1">{s.title}</h4>

                        <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                          <span>{s.reportCount} rapport(s)</span>
                          <span>{s.independentSourcesCount} source(s) indép.</span>
                          <span>{formatTimeAgo(s.lastSeenAt)}</span>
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
                <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3 sticky top-2">
                  <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                    <div>
                      <span className="text-[10px] font-mono text-[#D4AF37] font-bold uppercase">
                        SÉPARATION RISQUE / CONFIANCE (CRITIQUE)
                      </span>
                      <h3 className="text-xs font-extrabold text-white mt-0.5">{selectedSituation.title}</h3>
                    </div>
                  </div>

                  {/* Dual Score Representation */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-black border border-gray-800 text-center">
                      <div className="text-[10px] font-mono text-gray-400 uppercase">RISQUE D'INCIDENT</div>
                      <div className={`text-lg font-mono font-black ${
                        selectedSituation.severity === 'critique' ? 'text-rose-400' :
                        selectedSituation.severity === 'eleve' ? 'text-orange-400' :
                        selectedSituation.severity === 'modere' ? 'text-amber-400' : 'text-gray-400'
                      }`}>
                        {selectedSituation.severity.toUpperCase()}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black border border-gray-800 text-center">
                      <div className="text-[10px] font-mono text-gray-400 uppercase">INDICE DE CONFIANCE</div>
                      <div className="text-lg font-mono font-black text-[#D4AF37]">
                        {selectedSituation.confidenceScore}/100
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="text-[11px] font-mono text-gray-400 uppercase">
                      Spécifications de confiance ({selectedSituation.confidenceLabel}) :
                    </div>

                    <div className="p-3 rounded-xl bg-black/60 border border-gray-800 space-y-1.5 font-mono text-[11px]">
                      <div className="text-gray-300 font-bold mb-1">Piliers Positifs :</div>
                      {selectedSituation.explanation.positiveFactors.map((f, i) => (
                        <div key={i} className="text-emerald-400 flex items-start gap-1.5 leading-tight">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{f}</span>
                        </div>
                      ))}

                      <div className="text-gray-300 font-bold mt-3 mb-1">Contre-poids / Risques :</div>
                      {selectedSituation.explanation.negativeFactors.map((f, i) => (
                        <div key={i} className="text-amber-400 flex items-start gap-1.5 leading-tight">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>

                    {/* Decisive policy mapping output */}
                    <div className="p-3 rounded-xl bg-black border border-gray-800 space-y-1.5">
                      <div className="text-[10px] font-mono text-gray-400 uppercase">DÉCISION DU MOTEUR (DECISION_POLICY)</div>
                      {(() => {
                        const alertEval = evaluateAlert(selectedSituation);
                        const policy = DECISION_POLICY_CONFIG[alertEval.level as keyof typeof DECISION_POLICY_CONFIG] || DECISION_POLICY_CONFIG.OBSERVE;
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
                      <p className="text-[11px] leading-relaxed text-gray-200">{selectedSituation.recommendation}</p>
                    </div>

                    <div className="pt-2 text-[10px] text-gray-500 font-mono flex items-center justify-between">
                      <span>ID : {selectedSituation.id}</span>
                      <span>v{ENGINE_VERSION}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center rounded-2xl bg-[#121212] border border-gray-800 text-xs text-gray-400">
                  Sélectionnez une situation pour inspecter son score de confiance.
                </div>
              )}
            </div>

          </div>
        </>
      )}

      {activeSubTab === 'diagnostics' && (
        <div className="space-y-4 animate-in fade-in">
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 text-center">
              <Database className="w-5 h-5 text-[#D4AF37] mx-auto" />
              <div className="text-xs font-mono uppercase text-gray-400">Rapports Bruts</div>
              <div className="text-2xl font-black text-white font-mono">{incidents.length}</div>
            </div>

            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 text-center">
              <Layers className="w-5 h-5 text-emerald-400 mx-auto" />
              <div className="text-xs font-mono uppercase text-gray-400">Situations Corrélées</div>
              <div className="text-2xl font-black text-emerald-400 font-mono">{situations.length}</div>
            </div>

            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 text-center">
              <Activity className="w-5 h-5 text-rose-500 mx-auto animate-pulse" />
              <div className="text-xs font-mono uppercase text-gray-400">Anomalies Actives</div>
              <div className="text-2xl font-black text-rose-500 font-mono">
                {globalAnomaly.detected ? '1' : '0'}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 text-center">
              <ShieldAlert className="w-5 h-5 text-amber-500 mx-auto" />
              <div className="text-xs font-mono uppercase text-gray-400">Abus Coordonnés</div>
              <div className="text-2xl font-black text-amber-500 font-mono">
                {globalSuspicious.detected ? '1' : '0'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Left: Engine Config & Params */}
            <div className="p-4 rounded-2xl bg-[#121212] border border-[#D4AF37]/30 space-y-3">
              <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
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
            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
              <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h4 className="text-xs font-black uppercase">Registre d'Audit Souverain</h4>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">Séparation Totale Risque et Confiance</div>
                    <p className="text-[10px] text-gray-400">Chaque incident est évalué de façon indépendante sur sa dangerosité (gravité) et sa robustesse de preuve (confiance).</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">Algorithme Déterministe Centralisé</div>
                    <p className="text-[10px] text-gray-400">Aucun calcul critique n'est dispersé dans l'affichage React. Tout passe par l'architecture centrale d'IntelligenceService.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">Détection Contradictoire (Conflits)</div>
                    <p className="text-[10px] text-gray-400">Identifie activement les litiges communautaires (confirmations équivalentes aux rejections) pour stopper les fausses alertes.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RiskZones Output Sheet */}
          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <span className="text-xs font-black uppercase text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
                Zones de Risque Abstraites (Moteur Émetteur)
              </span>
              <span className="text-[10px] text-gray-400 font-mono">Dernier calcul : instantané</span>
            </div>

            {riskZones.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-400 italic">
                Aucune zone de risque détectée à cette heure.
              </div>
            ) : (
              <div className="space-y-2 overflow-x-auto">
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
                        <td className="py-2 text-[#D4AF37] font-bold">#{z.zoneId.split('_').pop()}</td>
                        <td className="py-2 text-white">{z.center.district}</td>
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
                        <td className="py-2 text-right text-gray-400">{formatTimeAgo(z.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
            <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
              <div className="text-xs font-mono text-gray-400 uppercase">Sélectionner un Scénario d'Attaque</div>
              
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
                          ? 'bg-[#1A1A1A] border-[#D4AF37] text-white' 
                          : 'bg-[#0A0D14] border-gray-800 text-gray-400 hover:border-gray-700'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-[#D4AF37] mb-1">{s.name}</div>
                      <p className="text-[10px] leading-snug">{s.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  onClick={handleRunSimulation}
                  className="w-full py-2 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-[#bfa032] transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Lancer la Simulation</span>
                </button>
              </div>
            </div>

            {/* Sandbox Simulation Results */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                <span className="text-xs font-mono font-bold text-[#D4AF37] uppercase flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 animate-spin text-amber-500" />
                  CONSOLE DE SORTIE SANDBOX (MODE SIMULATION)
                </span>
                {simulationResults && (
                  <button
                    onClick={handleResetSimulation}
                    className="p-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {!simulationResults ? (
                <div className="p-12 text-center text-xs text-gray-500 italic space-y-2">
                  <Info className="w-8 h-8 text-gray-600 mx-auto" />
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
                    <div className="p-2.5 rounded-xl bg-black border border-gray-800 space-y-0.5">
                      <div className="text-gray-400 text-[10px] font-mono uppercase">SITUATIONS EXTRAITES</div>
                      <div className="text-lg font-black font-mono text-emerald-400">{simulationResults.situations.length}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black border border-gray-800 space-y-0.5">
                      <div className="text-gray-400 text-[10px] font-mono uppercase">INDICE TENDANCE</div>
                      <div className="text-sm font-black font-mono text-white truncate">{simulationResults.trend.status}</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="text-xs font-mono text-gray-400 uppercase">Situations Corrélées Diagnostiquées :</div>
                    
                    {simulationResults.situations.length === 0 ? (
                      <div className="p-4 rounded-xl bg-black/60 border border-gray-800 text-[11px] text-gray-400 italic">
                        INSUFFICIENT_DATA : Aucun événement suffisant pour justifier une situation critique.
                      </div>
                    ) : (
                      simulationResults.situations.map((sit, i) => {
                        const alertEval = evaluateAlert(sit);
                        return (
                          <div key={i} className="p-3.5 rounded-xl bg-black border border-gray-800 space-y-2">
                            <div className="flex items-center justify-between border-b border-gray-800/80 pb-1.5">
                              <span className="text-[11px] font-extrabold text-[#D4AF37]">{sit.title}</span>
                              <span className="text-[10px] font-mono text-gray-400">Gravité: {sit.severity.toUpperCase()}</span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-[10px] font-mono text-gray-300">
                              <div>• Sources Indépendantes : <span className="text-[#D4AF37] font-bold">{sit.independentSourcesCount}</span></div>
                              <div>• Confiance Evaluée : <span className="text-[#D4AF37] font-bold">{sit.confidenceScore}/100 ({sit.confidenceLabel})</span></div>
                              <div>• Votes (Confirm/Contest) : <span className="text-emerald-400 font-bold">{sit.confirmationCount}</span> / <span className="text-rose-400 font-bold">{sit.rejectionCount}</span></div>
                              <div>• Évolution : <span className="text-white font-bold">{sit.evolution}</span></div>
                            </div>

                            {/* Reasoning display */}
                            <div className="p-2 rounded bg-gray-900/50 border border-gray-800 space-y-1">
                              <div className="text-[9px] font-mono text-gray-400 uppercase">Piliers de raisonnement :</div>
                              {sit.explanation.positiveFactors.slice(0, 2).map((pf, pfi) => (
                                <div key={pfi} className="text-[9px] text-emerald-400 font-mono flex items-center gap-1">• {pf}</div>
                              ))}
                              {sit.explanation.negativeFactors.slice(0, 2).map((nf, nfi) => (
                                <div key={nfi} className="text-[9px] text-amber-400 font-mono flex items-center gap-1">• {nf}</div>
                              ))}
                            </div>

                            {/* Decisions policy match */}
                            <div className="pt-1.5 flex items-center justify-between">
                              <span className="text-[9px] text-gray-400 font-mono">Décision : <strong className="text-white">{alertEval.level}</strong></span>
                              <span className="text-[10px] text-gray-300 italic">Recommandation : {sit.recommendation}</span>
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
          
          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-2">
            <span className="text-xs font-black uppercase text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              Index Souverain de Confiance des Sources (SourceReliabilityScore)
            </span>
            <p className="text-xs text-gray-400">
              La fiabilité d'un utilisateur évolue dynamiquement en fonction de la validation ou du rejet de ses signalements par la communauté. 
              Les nouveaux utilisateurs commencent avec une confiance modérée, tandis que les Sentinelles de confiance disposent d'un poids préférentiel. 
              Aucune punition n'est permanente.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800">
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono text-left border-collapse">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-800 pb-1">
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
                    <tr key={i} className="border-b border-gray-800/60 hover:bg-black/40">
                      <td className="py-2.5 text-white font-bold">{a.name}</td>
                      <td className="py-2.5 text-[#D4AF37] font-bold">{a.level}</td>
                      <td className="py-2.5 text-center text-emerald-400 font-bold">+{a.confirmed}</td>
                      <td className="py-2.5 text-center text-rose-400 font-bold">-{a.rejected}</td>
                      <td className="py-2.5 text-center font-extrabold text-white">
                        <div className="inline-block px-1.5 py-0.5 rounded bg-gray-900 border border-gray-800">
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
