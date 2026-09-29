import React, { useState, useRef } from 'react';
import { Sparkles, Lock, Zap, Shield, Radio, Mic, Eye, Globe, Compass, ArrowUpCircle, CheckCircle2, Info, X } from 'lucide-react';
import { RaphaelProgress, RaphaelSkillNode } from '../../types/raphaelProgress';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';

interface MangaSkillTreeViewProps {
  progress: RaphaelProgress;
  skillNodes: RaphaelSkillNode[];
  onProgressUpdated: () => void;
}

export const MangaSkillTreeView: React.FC<MangaSkillTreeViewProps> = ({
  progress,
  skillNodes,
  onProgressUpdated
}) => {
  const [selectedNode, setSelectedNode] = useState<RaphaelSkillNode | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDragging = useRef<boolean>(false);
  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
    isDragging.current = true;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    dragStart.current = { x: clientX - pan.x, y: clientY - pan.y };
  };

  const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging.current) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    setPan({
      x: clientX - dragStart.current.x,
      y: clientY - dragStart.current.y
    });
  };

  const handleTouchEnd = () => {
    isDragging.current = false;
  };

  const getBranchAuraColor = (branch: string) => {
    switch (branch) {
      case 'core': return 'from-cyan-500 to-blue-600 shadow-[0_0_20px_rgba(6,182,212,0.6)] border-cyan-400 text-cyan-300';
      case 'mobility': return 'from-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.6)] border-amber-300 text-amber-300';
      case 'safety': return 'from-rose-500 to-red-600 shadow-[0_0_20px_rgba(244,63,94,0.6)] border-rose-400 text-rose-300';
      case 'community': return 'from-purple-500 to-indigo-600 shadow-[0_0_20px_rgba(168,85,247,0.6)] border-purple-400 text-purple-300';
      case 'voice': return 'from-emerald-400 to-teal-600 shadow-[0_0_20px_rgba(52,211,153,0.6)] border-emerald-300 text-emerald-300';
      case 'cognition': return 'from-[#D4AF37] to-amber-600 shadow-[0_0_20px_rgba(212,175,55,0.6)] border-[#F3C649] text-[#F3C649]';
      default: return 'from-gray-600 to-gray-800 shadow-[0_0_15px_rgba(156,163,175,0.4)] border-gray-500 text-gray-300';
    }
  };

  const renderSkillIcon = (id: string) => {
    switch (id) {
      case 'core_consciousness': return <Sparkles className="w-6 h-6 text-cyan-400" />;
      case 'spatial_intelligence': return <Compass className="w-6 h-6 text-amber-400" />;
      case 'risk_anticipation': return <Shield className="w-6 h-6 text-rose-400" />;
      case 'predictive_rerouting': return <Shield className="w-6 h-6 text-amber-300" />;
      case 'sentinel_coordination': return <Radio className="w-6 h-6 text-purple-400" />;
      case 'priority_broadcasting': return <Radio className="w-6 h-6 text-purple-400" />;
      case 'armor_shield': return <Shield className="w-6 h-6 text-rose-400" />;
      case 'citizen_corroboration': return <CheckCircle2 className="w-6 h-6 text-purple-400" />;
      case 'voice_listen':
      case 'voice_speak':
      case 'voice_live': return <Mic className="w-6 h-6 text-emerald-400" />;
      case 'profile_memory': return <Eye className="w-6 h-6 text-amber-400" />;
      case 'visual_analysis':
      case 'web_grounding': return <Globe className="w-6 h-6 text-amber-400" />;
      default: return <Sparkles className="w-6 h-6 text-white" />;
    }
  };

  // Constellation coordinate mapping for nodes around center (0,0)
  const nodeCoordinates: Record<string, { x: number; y: number }> = {
    'core_consciousness': { x: 0, y: 0 },
    'spatial_intelligence': { x: -140, y: -100 },
    'risk_anticipation': { x: 140, y: -100 },
    'predictive_rerouting': { x: -220, y: -200 },
    'sentinel_coordination': { x: 0, y: -180 },
    'priority_broadcasting': { x: 220, y: -200 },
    'armor_shield': { x: -160, y: 120 },
    'citizen_corroboration': { x: 160, y: 120 },
    'voice_listen': { x: -260, y: 20 },
    'voice_speak': { x: -280, y: 140 },
    'voice_live': { x: -240, y: 260 },
    'profile_memory': { x: 260, y: 20 },
    'visual_analysis': { x: 280, y: 140 },
    'web_grounding': { x: 240, y: 260 }
  };

  const handleUnlockSkill = async (node: RaphaelSkillNode) => {
    setIsUnlocking(node.id);
    try {
      const success = await RaphaelProgressService.unlockSkill(node.id);
      if (success) {
        onProgressUpdated();
      }
    } catch (err) {
      console.error('Unlock skill error', err);
    } finally {
      setIsUnlocking(null);
      setSelectedNode(null);
    }
  };

  return (
    <div className="relative w-full h-[620px] rounded-3xl bg-[#09090b] border-4 border-[#27272a] overflow-hidden select-none font-sans shadow-[0_0_50px_rgba(0,0,0,0.8)]">
      
      {/* MANGA HALFTONE DOT BACKGROUND & SPEED LINES */}
      <div className="absolute inset-0 bg-[radial-gradient(#27272a_1.5px,transparent_1.5px)] [background-size:24px_24px] opacity-40 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/60 to-black pointer-events-none" />

      {/* TOP HUD HEADER */}
      <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-auto bg-black/80 backdrop-blur-md p-3.5 rounded-2xl border-2 border-[#3f3f46] shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D4AF37] to-amber-600 p-0.5 shadow-[0_0_15px_rgba(212,175,55,0.5)] flex items-center justify-center font-black text-black">
            {progress.level}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest text-[#D4AF37] uppercase font-bold">Stade d'Éveil</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-black">
                {progress.evolution}
              </span>
            </div>
            <h3 className="text-sm font-black text-white tracking-wide">CONSTELLATION COGNITIVE</h3>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-[#18181b] px-3 py-1.5 rounded-xl border border-[#3f3f46]">
          <span className="text-[#D4AF37] animate-pulse text-sm">⚡</span>
          <span className="font-mono text-xs font-black text-white">{progress.xp} XP</span>
        </div>
      </div>

      {/* ZOOM CONTROLS */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2">
        <button 
          onClick={() => setZoom(z => Math.min(1.6, z + 0.2))}
          className="w-10 h-10 rounded-xl bg-[#18181b] border-2 border-[#3f3f46] text-white font-black text-lg flex items-center justify-center hover:bg-[#27272a] shadow-lg active:scale-95"
        >
          +
        </button>
        <button 
          onClick={() => setZoom(z => Math.max(0.6, z - 0.2))}
          className="w-10 h-10 rounded-xl bg-[#18181b] border-2 border-[#3f3f46] text-white font-black text-lg flex items-center justify-center hover:bg-[#27272a] shadow-lg active:scale-95"
        >
          -
        </button>
      </div>

      {/* PAN & ZOOM CONSTELLATION CANVAS */}
      <div 
        className="w-full h-full cursor-grab active:cursor-grabbing relative overflow-hidden flex items-center justify-center"
        onMouseDown={handleTouchStart}
        onMouseMove={handleTouchMove}
        onMouseUp={handleTouchEnd}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div 
          className="absolute transition-transform duration-100 ease-out flex items-center justify-center"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            width: '800px',
            height: '800px'
          }}
        >
          {/* SVG GLOWING CONNECTION LINES */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="-400 -400 800 800">
            {skillNodes.map(node => {
              const pos = nodeCoordinates[node.id] || { x: 0, y: 0 };
              return node.prerequisiteSkillIds.map(reqId => {
                const reqPos = nodeCoordinates[reqId];
                if (!reqPos) return null;
                const isUnlocked = progress.skills[node.id] === true;
                return (
                  <line
                    key={`${reqId}-${node.id}`}
                    x1={reqPos.x}
                    y1={reqPos.y}
                    x2={pos.x}
                    y2={pos.y}
                    stroke={isUnlocked ? "#D4AF37" : "#3f3f46"}
                    strokeWidth={isUnlocked ? 3 : 1.5}
                    strokeDasharray={isUnlocked ? "none" : "4 4"}
                    className={isUnlocked ? "drop-shadow-[0_0_8px_rgba(212,175,55,0.8)]" : ""}
                  />
                );
              });
            })}
          </svg>

          {/* CONSTELLATION NODES */}
          {skillNodes.map(node => {
            const pos = nodeCoordinates[node.id] || { x: 0, y: 0 };
            const status = RaphaelProgressService.evaluateSkillStatus(node, progress);
            const isUnlocked = status === 'UNLOCKED';
            const isAvailable = status === 'AVAILABLE';
            const isDisabled = status === 'DISABLED' || !node.enabled;
            const auraClass = getBranchAuraColor(node.branch);

            return (
              <div
                key={node.id}
                onClick={() => setSelectedNode(node)}
                className="absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer group transition-all duration-300"
                style={{
                  left: `calc(50% + ${pos.x}px)`,
                  top: `calc(50% + ${pos.y}px)`
                }}
              >
                <div className={`relative w-16 h-16 rounded-2xl bg-gradient-to-br border-2 flex flex-col items-center justify-center transition-transform hover:scale-110 active:scale-95 ${
                  isUnlocked 
                    ? `${auraClass} bg-black` 
                    : isAvailable 
                    ? 'from-amber-500/80 to-yellow-600/80 border-amber-300 text-amber-200 animate-pulse shadow-[0_0_25px_rgba(245,158,11,0.8)]'
                    : isDisabled
                    ? 'from-gray-800 to-gray-900 border-gray-700 text-gray-500 opacity-60'
                    : 'from-zinc-800 to-zinc-900 border-zinc-700 text-zinc-400 opacity-80'
                }`}>
                  
                  {isUnlocked && (
                    <div className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-black flex items-center justify-center text-[10px] text-black font-black shadow-md">
                      ✓
                    </div>
                  )}

                  {!isUnlocked && isDisabled && (
                    <div className="absolute -top-1 -right-1 w-5 h-5 bg-amber-600 rounded-full border-2 border-black flex items-center justify-center text-[9px] text-white font-black">
                      ⏳
                    </div>
                  )}

                  {!isUnlocked && !isDisabled && !isAvailable && (
                    <div className="absolute -top-1 -right-1 w-5 h-5 bg-zinc-800 rounded-full border-2 border-zinc-600 flex items-center justify-center text-[10px] text-zinc-300">
                      <Lock className="w-2.5 h-2.5" />
                    </div>
                  )}

                  <div className="transition-transform group-hover:scale-110">
                    {renderSkillIcon(node.id)}
                  </div>

                  <span className="absolute -bottom-6 whitespace-nowrap text-[10px] font-black uppercase tracking-wider text-white bg-black/90 px-2 py-0.5 rounded-md border border-[#3f3f46] shadow-lg">
                    {node.name}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MANGA SKILL DETAIL SHEET MODAL */}
      {selectedNode && (() => {
        const status = RaphaelProgressService.evaluateSkillStatus(selectedNode, progress);
        const isUnlocked = status === 'UNLOCKED';
        const isAvailable = status === 'AVAILABLE';
        const isDisabled = status === 'DISABLED' || !selectedNode.enabled;

        return (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
            <div className="w-full sm:max-w-md bg-[#121216] border-t-4 sm:border-4 border-[#D4AF37] rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-[0_0_50px_rgba(212,175,55,0.3)] relative overflow-hidden font-sans">
              
              {/* Manga Speed Lines watermark */}
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-[#D4AF37]/10 rounded-full blur-2xl pointer-events-none" />

              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-widest text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-0.5 rounded border border-[#D4AF37]/30">
                      Branche : {selectedNode.branch}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">Harmonie Nv.{selectedNode.requiredLevel}</span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight text-white uppercase italic">
                    {selectedNode.name}
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedNode(null)}
                  className="w-9 h-9 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center border border-zinc-700 active:scale-95"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-zinc-300 leading-relaxed bg-[#1a1a20] p-4 rounded-2xl border border-zinc-800">
                <p><strong>Description :</strong> {selectedNode.description}</p>
                <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-zinc-400">Coût d'éveil :</span>
                  <span className="text-[#D4AF37] font-bold">{selectedNode.requiredXp} XP</span>
                </div>
              </div>

              {/* What the skill actually changes */}
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Impact Réel sur Raphaël :</span>
                </div>
                <p className="text-[11px] opacity-90">
                  {isUnlocked 
                    ? "Cette technique est pleinement éveillée et active dans le comportement tactique de Raphaël."
                    : "Une fois éveillée, cette compétence confère à Raphaël de nouvelles capacités analytiques et débloque des actions automatiques sur le terrain."}
                </p>
              </div>

              {/* Action Button */}
              <div className="pt-2">
                {isUnlocked ? (
                  <div className="w-full py-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 font-black text-xs text-center flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> TECHNIQUE DÉBLOQUÉE & MAÎTRISÉE
                  </div>
                ) : isDisabled ? (
                  <div className="w-full py-3.5 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-400 font-black text-xs text-center flex items-center justify-center gap-2">
                    ⏳ BIENTÔT DISPONIBLE
                  </div>
                ) : isAvailable ? (
                  <button
                    onClick={() => handleUnlockSkill(selectedNode)}
                    disabled={isUnlocking === selectedNode.id}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/30 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                  >
                    {isUnlocking === selectedNode.id ? (
                      <>Éveil en cours...</>
                    ) : (
                      <>
                        <span>⚡</span> Éveiller la Technique ({selectedNode.requiredXp} XP)
                      </>
                    )}
                  </button>
                ) : (
                  <div className="w-full py-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-500 font-black text-xs text-center flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4" /> PRÉREQUIS NON SATISFAITS
                  </div>
                )}
              </div>

            </div>
          </div>
        );
      })}

    </div>
  );
};
