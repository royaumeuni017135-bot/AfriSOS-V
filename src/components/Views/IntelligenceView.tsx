import React, { useState, useMemo } from 'react';
import { 
  Sparkles, 
  ShieldCheck, 
  AlertTriangle, 
  TrendingUp, 
  Filter, 
  MapPin, 
  Clock, 
  Users, 
  ChevronDown, 
  ChevronUp, 
  Info, 
  Bot, 
  Send, 
  Radio, 
  Flame, 
  CloudRain, 
  AlertCircle, 
  Car, 
  Construction,
  ShieldAlert
} from 'lucide-react';
import { Incident, Situation, IncidentType, CityPreset } from '../../types';
import { correlateIncidentsIntoSituations, calculateZoneIndex } from '../../services/IntelligenceService';
import { formatTimeAgo } from '../../utils/storage';

interface IntelligenceViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onOpenFounderDashboard?: () => void;
  onSelectIncident?: (incidentId: string) => void;
}

export const IntelligenceView: React.FC<IntelligenceViewProps> = ({
  incidents,
  selectedCity,
  onOpenFounderDashboard,
  onSelectIncident
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'near' | 'critical' | 'accident' | 'trafic' | 'inondation' | 'route_bloquee'>('all');
  const [expandedSituationId, setExpandedSituationId] = useState<string | null>(null);
  
  // Assistant query state
  const [query, setQuery] = useState('');
  const [assistantResponse, setAssistantResponse] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  // Derive situations from real raw incidents
  const situations = useMemo(() => {
    return correlateIncidentsIntoSituations(incidents);
  }, [incidents]);

  // Derive district zone index for selected city
  const activeDistrict = selectedCity.districts[0] || selectedCity.name;
  const zoneIndex = useMemo(() => {
    return calculateZoneIndex(activeDistrict, selectedCity.name, situations);
  }, [activeDistrict, selectedCity.name, situations]);

  // Filter situations
  const filteredSituations = useMemo(() => {
    return situations.filter(s => {
      if (activeFilter === 'critical') return s.severity === 'critique' || s.severity === 'eleve';
      if (activeFilter === 'accident') return s.type === 'accident';
      if (activeFilter === 'trafic') return s.type === 'trafic';
      if (activeFilter === 'inondation') return s.type === 'inondation';
      if (activeFilter === 'route_bloquee') return s.type === 'route_bloquee';
      return true;
    });
  }, [situations, activeFilter]);

  // Assistant Query Handler (Strict Zero Hallucination)
  const handleAskAssistant = (userQuestion?: string) => {
    const q = userQuestion || query;
    if (!q.trim()) return;

    setIsAsking(true);
    setTimeout(() => {
      if (situations.length === 0) {
        setAssistantResponse(
          `Informations insuffisantes pour la zone de ${selectedCity.name}. Aucun incident ou situation active n'est actuellement enregistré dans notre base de données temps réel.`
        );
      } else {
        const criticals = situations.filter(s => s.severity === 'critique' || s.severity === 'eleve');
        const summary = situations.slice(0, 3).map(s => 
          `• ${s.title} (${s.center.district}) — Confiance ${s.confidenceLabel} (${s.confidenceScore}/100)`
        ).join('\n');

        setAssistantResponse(
          `Analyse temps réel AfriSOS pour ${selectedCity.name} :\n\n` +
          `Actuellement, ${situations.length} situation(s) détectée(s), dont ${criticals.length} alerte(s) critique(s).\n\n` +
          `${summary}\n\n` +
          `Recommandation : Observez les indices de confiance et les confirmations des Sentinelles avant tout déplacement.`
        );
      }
      setIsAsking(false);
    }, 400);
  };

  const getStatusBadge = (status: Situation['status'], evolution: Situation['evolution']) => {
    if (evolution === 'AGGRAVATING') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-extrabold flex items-center gap-1 animate-pulse">
          <Flame className="w-3 h-3" /> AGGRAVATION
        </span>
      );
    }
    if (evolution === 'STABLE') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1">
          <Radio className="w-3 h-3" /> STABLE
        </span>
      );
    }
    if (evolution === 'IMPROVING' || status === 'RESOLVED') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
          <ShieldCheck className="w-3 h-3" /> EN RÉSOLUTION
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-bold flex items-center gap-1">
        <TrendingUp className="w-3 h-3" /> ACTIVE
      </span>
    );
  };

  const getTypeIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident': return <Car className="w-4 h-4 text-red-400" />;
      case 'inondation': return <CloudRain className="w-4 h-4 text-blue-400" />;
      case 'incendie': return <Flame className="w-4 h-4 text-orange-400" />;
      case 'route_bloquee': return <Construction className="w-4 h-4 text-amber-400" />;
      default: return <AlertTriangle className="w-4 h-4 text-yellow-400" />;
    }
  };

  return (
    <div className="space-y-4 pb-20 animate-in fade-in duration-300 max-w-3xl mx-auto">
      
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#1F190B] via-[#121212] to-[#000000] border border-[#D4AF37]/40 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
          <Sparkles className="w-32 h-32 text-[#D4AF37]" />
        </div>

        <div className="relative z-10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
                <Sparkles className="w-5 h-5 animate-spin-slow" />
              </div>
              <div>
                <h1 className="text-base font-black text-white font-serif uppercase tracking-wider">
                  AfriSOS Intelligence
                </h1>
                <p className="text-[11px] text-[#D4AF37] font-mono">Moteur de Corrélation & Analyse Temps Réel</p>
              </div>
            </div>

            {onOpenFounderDashboard && (
              <button
                onClick={onOpenFounderDashboard}
                className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all text-xs font-black flex items-center gap-1.5"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>The Throne</span>
              </button>
            )}
          </div>

          <p className="text-xs text-gray-300 leading-relaxed">
            AfriSOS regroupe et valide automatiquement les signalements indépendants pour fournir des recommandations claires, vérifiées et sans hallucination.
          </p>
        </div>
      </div>

      {/* Zone Situation Index Widget */}
      <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-black text-white uppercase tracking-wide">
              Indice de Situation — Zone {activeDistrict} ({selectedCity.name})
            </span>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
            zoneIndex.levelLabel === 'Critique' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
            zoneIndex.levelLabel === 'Perturbée' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
            zoneIndex.levelLabel === 'Vigilance' ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30' :
            'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          }`}>
            {zoneIndex.levelLabel}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-center px-4 py-2 rounded-xl bg-black/40 border border-gray-800 min-w-[90px]">
            <div className="text-xl font-black text-[#D4AF37] font-mono">{zoneIndex.indexScore}/100</div>
            <div className="text-[9px] text-gray-400 uppercase tracking-wider font-semibold">Indice Zone</div>
          </div>

          <div className="flex-1 space-y-1.5">
            <div className="flex justify-between text-[11px] text-gray-300 font-medium">
              <span>{zoneIndex.activeSituationsCount} situation(s) active(s)</span>
              <span>{zoneIndex.criticalSituationsCount} critique(s)</span>
            </div>
            <div className="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
              <div 
                className="h-full transition-all duration-500 rounded-full"
                style={{
                  width: `${zoneIndex.indexScore}%`,
                  backgroundColor: zoneIndex.indexScore >= 75 ? '#EF4444' : zoneIndex.indexScore >= 45 ? '#F59E0B' : '#10B981'
                }}
              />
            </div>
            <p className="text-[10px] text-gray-400 italic">
              ℹ️ Indice calculé uniquement sur les incidents réels récents disponibles.
            </p>
          </div>
        </div>
      </div>

      {/* Assistant Query Box */}
      <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#D4AF37]/30 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-[#D4AF37] uppercase tracking-wide">
          <Bot className="w-4 h-4" />
          <span>Assistant de Déplacement AfriSOS</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleAskAssistant('Que se passe-t-il autour de moi ?')}
            className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37] hover:text-black transition-all flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Que se passe-t-il autour de moi ?
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAskAssistant()}
            placeholder="Posez une question sur la situation routière..."
            className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-gray-800 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37]"
          />
          <button
            onClick={() => handleAskAssistant()}
            disabled={isAsking}
            className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black font-bold text-xs hover:brightness-110 transition-all disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>

        {assistantResponse && (
          <div className="p-3 rounded-xl bg-black/80 border border-gray-800 text-xs text-gray-200 whitespace-pre-line leading-relaxed animate-in fade-in">
            {assistantResponse}
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <Filter className="w-4 h-4 text-gray-400 shrink-0 ml-1" />
        {[
          { id: 'all', label: 'Toutes' },
          { id: 'critical', label: '⚠️ Critiques' },
          { id: 'accident', label: 'Accidents' },
          { id: 'trafic', label: 'Trafic' },
          { id: 'inondation', label: 'Inondations' },
          { id: 'route_bloquee', label: 'Routes Bloquées' }
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setActiveFilter(f.id as any)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
              activeFilter === f.id
                ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-md'
                : 'bg-[#1A1A1A] text-gray-300 border-gray-800 hover:border-gray-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Situations List */}
      <div className="space-y-3">
        {filteredSituations.length === 0 ? (
          <div className="p-8 rounded-3xl bg-[#121212] border border-gray-800 text-center space-y-3">
            <Info className="w-8 h-8 text-gray-500 mx-auto" />
            <h3 className="text-sm font-bold text-white">Informations insuffisantes</h3>
            <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
              Aucune situation ou incident correspondant aux critères n'est actuellement détecté dans la base de données.
            </p>
          </div>
        ) : (
          filteredSituations.map((sit) => {
            const isExpanded = expandedSituationId === sit.id;

            return (
              <div 
                key={sit.id}
                className="p-4 rounded-2xl bg-[#121212] border border-gray-800 hover:border-gray-700 transition-all space-y-3 shadow-md"
              >
                {/* Situation Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-black/60 border border-gray-800 mt-0.5">
                      {getTypeIcon(sit.type)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase">
                          SITUATION #{sit.id.split('_').pop()}
                        </span>
                        {getStatusBadge(sit.status, sit.evolution)}
                      </div>
                      <h3 className="text-sm font-extrabold text-white mt-0.5 leading-snug">
                        {sit.title}
                      </h3>
                      <div className="flex items-center gap-3 text-[11px] text-gray-400 mt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#D4AF37]" /> {sit.center.district}, {sit.center.city}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gray-400" /> {formatTimeAgo(sit.lastSeenAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-[#D4AF37] font-mono">
                      {sit.confidenceScore}/100
                    </div>
                    <div className="text-[9px] text-gray-400 uppercase font-semibold">
                      Confiance {sit.confidenceLabel}
                    </div>
                  </div>
                </div>

                {/* Metrics & Sources Row */}
                <div className="grid grid-cols-3 gap-2 py-2 px-3 rounded-xl bg-black/40 border border-gray-800/80 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-gray-400">Signalements</div>
                    <div className="font-bold text-white font-mono">{sit.reportCount}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-400">Sources Indépendantes</div>
                    <div className="font-bold text-[#D4AF37] font-mono flex items-center justify-center gap-1">
                      <Users className="w-3 h-3" /> {sit.independentSourcesCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-400">Confirmations</div>
                    <div className="font-bold text-emerald-400 font-mono">+{sit.confirmationCount}</div>
                  </div>
                </div>

                {/* Recommendation Box */}
                <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs text-[#D4AF37] font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{sit.recommendation}</span>
                </div>

                {/* Expandable Score Breakdown ("Pourquoi ce score ?") */}
                <button
                  onClick={() => setExpandedSituationId(isExpanded ? null : sit.id)}
                  className="w-full pt-1 flex items-center justify-between text-[11px] text-gray-400 hover:text-white transition-colors border-t border-gray-800/60"
                >
                  <span className="font-mono text-[#D4AF37]">
                    {isExpanded ? 'Masquer le détail de l\'évaluation' : 'Explication du score de confiance'}
                  </span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {isExpanded && (
                  <div className="p-3 rounded-xl bg-black/60 border border-gray-800 space-y-2 text-xs animate-in fade-in">
                    <div className="font-bold text-gray-300 text-[11px] uppercase tracking-wider font-mono">
                      Calcul de la confiance :
                    </div>
                    <div className="space-y-1">
                      {sit.explanation.positiveFactors.map((f, i) => (
                        <div key={i} className="text-emerald-400 font-mono text-[11px] flex items-center gap-1.5">
                          <span>✓</span>
                          <span>{f}</span>
                        </div>
                      ))}
                      {sit.explanation.negativeFactors.map((f, i) => (
                        <div key={i} className="text-amber-400 font-mono text-[11px] flex items-center gap-1.5">
                          <span>•</span>
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

    </div>
  );
};
