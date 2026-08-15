import React, { useState } from 'react';
import { 
  Bot, 
  Sparkles, 
  AlertOctagon, 
  ShieldAlert, 
  Info as InfoIcon, 
  ChevronRight, 
  Zap,
  CheckCircle2
} from 'lucide-react';
import { Incident } from '../../types';
import { FounderCopilotService, PriorityInsight } from '../../services/founder/copilotService';
import { FounderTab } from './founderTypes';

interface FounderCopilotProps {
  founderName: string;
  incidents: Incident[];
  sentinelsList?: any[];
  globalCrisisMode: boolean;
  onNavigateTab: (tab: FounderTab) => void;
}

export const FounderCopilot: React.FC<FounderCopilotProps> = ({
  founderName,
  incidents,
  sentinelsList = [],
  globalCrisisMode,
  onNavigateTab
}) => {
  const [filterLevel, setFilterLevel] = useState<'ALL' | 'CRITIQUE' | 'ATTENTION' | 'INFO'>('ALL');

  const analysis = FounderCopilotService.analyzeFounderPriorities({
    founderName,
    incidents,
    sentinelsList,
    globalCrisisMode
  });

  const allInsights: PriorityInsight[] = [
    ...analysis.critical,
    ...analysis.attention,
    ...analysis.info
  ];

  const filteredInsights = allInsights.filter(item => {
    if (filterLevel === 'ALL') return true;
    return item.level === filterLevel;
  });

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#0B0F1A] via-[#090C14] to-[#121826] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/40 light:border-[#D4AF37]/30 shadow-2xl space-y-4 relative overflow-hidden">
      
      {/* Background Glow */}
      <div className="absolute top-0 right-0 w-72 h-72 bg-[#D4AF37]/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800/80 light:border-gray-200 pb-3 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.3)] shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black font-serif text-white light:text-[#171513] tracking-wide uppercase">
                FOUNDER COPILOT
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-extrabold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                <span>IA DE COMMANDEMENT</span>
              </span>
            </div>
            <p className="text-xs text-gray-300 light:text-[#6B6661] font-medium mt-0.5">
              {analysis.summaryText}
            </p>
          </div>
        </div>

        {/* Priority Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 sm:pt-0">
          <button
            onClick={() => setFilterLevel('ALL')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold transition-all min-h-[36px] ${
              filterLevel === 'ALL'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'bg-black/40 light:bg-gray-100 text-gray-400 light:text-[#6B6661] hover:text-white'
            }`}
          >
            Tous ({allInsights.length})
          </button>

          <button
            onClick={() => setFilterLevel('CRITIQUE')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold transition-all min-h-[36px] flex items-center gap-1.5 ${
              filterLevel === 'CRITIQUE'
                ? 'bg-red-600 text-white shadow-md'
                : 'bg-red-950/20 light:bg-red-50 text-red-400 light:text-red-700 hover:bg-red-900/30'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            <span>Critique ({analysis.critical.length})</span>
          </button>

          <button
            onClick={() => setFilterLevel('ATTENTION')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold transition-all min-h-[36px] ${
              filterLevel === 'ATTENTION'
                ? 'bg-amber-500 text-black shadow-md'
                : 'bg-amber-950/20 light:bg-amber-50 text-amber-400 light:text-amber-800 hover:bg-amber-900/30'
            }`}
          >
            Attention ({analysis.attention.length})
          </button>

          <button
            onClick={() => setFilterLevel('INFO')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold transition-all min-h-[36px] ${
              filterLevel === 'INFO'
                ? 'bg-emerald-500 text-black shadow-md'
                : 'bg-emerald-950/20 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 hover:bg-emerald-900/30'
            }`}
          >
            Info ({analysis.info.length})
          </button>
        </div>
      </div>

      {/* Insights List */}
      <div className="space-y-2.5 relative z-10">
        {filteredInsights.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-1">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
            <p className="text-xs font-bold text-gray-300 light:text-[#171513]">
              Aucun élément dans cette catégorie.
            </p>
            <p className="text-[11px] text-gray-500">
              Le réseau fonctionne dans un état nominal.
            </p>
          </div>
        ) : (
          filteredInsights.map((insight) => (
            <div
              key={insight.id}
              className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                insight.level === 'CRITIQUE'
                  ? 'bg-red-950/25 light:bg-red-50 border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.15)]'
                  : insight.level === 'ATTENTION'
                  ? 'bg-amber-950/20 light:bg-amber-50 border-amber-500/40'
                  : 'bg-[#101420] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                  insight.level === 'CRITIQUE'
                    ? 'bg-red-500/20 text-red-400'
                    : insight.level === 'ATTENTION'
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-emerald-500/20 text-emerald-400'
                }`}>
                  {insight.level === 'CRITIQUE' ? (
                    <AlertOctagon className="w-4 h-4 animate-bounce" />
                  ) : insight.level === 'ATTENTION' ? (
                    <ShieldAlert className="w-4 h-4" />
                  ) : (
                    <InfoIcon className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                      insight.level === 'CRITIQUE'
                        ? 'bg-red-500/30 text-red-300 border border-red-500/50'
                        : insight.level === 'ATTENTION'
                        ? 'bg-amber-500/30 text-amber-300 border border-amber-500/50'
                        : 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50'
                    }`}>
                      {insight.level}
                    </span>
                    <h3 className="text-xs font-bold text-white light:text-[#171513] truncate">
                      {insight.title}
                    </h3>
                  </div>

                  <p className="text-[11px] text-gray-300 light:text-[#6B6661] leading-relaxed">
                    {insight.description}
                  </p>
                </div>
              </div>

              {insight.actionTab && (
                <button
                  onClick={() => onNavigateTab(insight.actionTab as FounderTab)}
                  className="px-3 py-1.5 rounded-xl bg-black/60 light:bg-white hover:bg-[#D4AF37] hover:text-black text-xs font-mono font-bold text-[#D4AF37] border border-[#D4AF37]/40 shrink-0 flex items-center gap-1 transition-all active:scale-95 min-h-[36px]"
                >
                  <span>Consulter</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>

    </div>
  );
};
