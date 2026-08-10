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
  Info
} from 'lucide-react';
import { getStoredIncidents, formatTimeAgo } from '../../utils/storage';
import { correlateIncidentsIntoSituations, calculateZoneIndex } from '../../services/IntelligenceService';
import { Situation } from '../../types';

export const IntelligenceCenter: React.FC = () => {
  const incidents = useMemo(() => getStoredIncidents(), []);
  const situations = useMemo(() => correlateIncidentsIntoSituations(incidents), [incidents]);

  const [selectedSituationId, setSelectedSituationId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'critical' | 'active' | 'confirming'>('all');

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

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Intelligence Center Header */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#1E160B] via-[#111722] to-[#0A0D14] border border-[#D4AF37]/40 space-y-3 shadow-xl relative overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <Cpu className="w-5 h-5 animate-pulse" />
            <h3 className="text-sm font-black text-white font-serif uppercase tracking-wider">
              The Throne — Intelligence Center (Moteur Phase B4)
            </h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-mono font-bold">
            Moteur Actif • Corrélation Temps Réel
          </span>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed">
          Supervision Fondateur des clusters d'incidents, de la corrélation spatio-temporelle, des indices de confiance et des zones sous surveillance.
        </p>

        {/* Top Key Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2">
          <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-center">
            <div className="text-[10px] text-gray-400 font-mono uppercase">Situations Actives</div>
            <div className="text-lg font-black text-white font-mono mt-0.5">{situations.length}</div>
          </div>
          <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-center">
            <div className="text-[10px] text-gray-400 font-mono uppercase">Alerte(s) Critique(s)</div>
            <div className="text-lg font-black text-red-400 font-mono mt-0.5">{criticalSituations.length}</div>
          </div>
          <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-center">
            <div className="text-[10px] text-gray-400 font-mono uppercase">Clusters/Doublons Fusionnés</div>
            <div className="text-lg font-black text-[#D4AF37] font-mono mt-0.5">{mergedCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-center">
            <div className="text-[10px] text-gray-400 font-mono uppercase">Signalements Bruts</div>
            <div className="text-lg font-black text-emerald-400 font-mono mt-0.5">{incidents.length}</div>
          </div>
        </div>
      </div>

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
                      <span className="text-xs font-extrabold text-[#D4AF37] font-mono">
                        Confiance {s.confidenceScore}/100
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-white line-clamp-1">{s.title}</h4>

                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                      <span>{s.reportCount} signalement(s)</span>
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
                  <span className="text-[10px] font-mono text-[#D4AF37] font-bold">
                    INSPECTEUR DE SCORE #SITUATION
                  </span>
                  <h3 className="text-xs font-extrabold text-white mt-0.5">{selectedSituation.title}</h3>
                </div>
                <span className="px-2 py-1 rounded-xl bg-black border border-gray-800 text-xs font-mono font-black text-[#D4AF37]">
                  {selectedSituation.confidenceScore}/100
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="text-[11px] font-mono text-gray-400 uppercase">
                  Pourquoi ce score de {selectedSituation.confidenceScore}/100 ({selectedSituation.confidenceLabel}) ?
                </div>

                <div className="p-3 rounded-xl bg-black/60 border border-gray-800 space-y-1.5 font-mono text-[11px]">
                  <div className="text-gray-300 font-bold mb-1">Facteurs Positifs :</div>
                  {selectedSituation.explanation.positiveFactors.map((f, i) => (
                    <div key={i} className="text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{f}</span>
                    </div>
                  ))}

                  <div className="text-gray-300 font-bold mt-3 mb-1">Facteurs Modérateurs / Négatifs :</div>
                  {selectedSituation.explanation.negativeFactors.map((f, i) => (
                    <div key={i} className="text-amber-400 flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs text-[#D4AF37] space-y-1">
                  <div className="font-bold flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> Recommandation Moteur Générée :
                  </div>
                  <p className="text-[11px] leading-relaxed text-gray-200">{selectedSituation.recommendation}</p>
                </div>

                <div className="pt-2 text-[10px] text-gray-500 font-mono">
                  ID Interne : {selectedSituation.id} • Mis à jour : {new Date(selectedSituation.updatedAt).toLocaleTimeString()}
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

    </div>
  );
};
