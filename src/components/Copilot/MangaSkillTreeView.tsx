import React, { useState, useRef, useMemo } from 'react';
import { 
  Sparkles, 
  Lock, 
  Zap, 
  Shield, 
  Radio, 
  Mic, 
  Volume2, 
  Eye, 
  Globe, 
  Compass, 
  CheckCircle2, 
  X, 
  Phone, 
  Users, 
  Flame, 
  Clock, 
  Award, 
  Brain, 
  Maximize2 
} from 'lucide-react';
import { RaphaelProgress, RaphaelSkillNode } from '../../types/raphaelProgress';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';

interface MangaSkillTreeViewProps {
  progress: RaphaelProgress;
  skillNodes: RaphaelSkillNode[];
  onProgressUpdated: () => void;
}

// Configuration trigonométrique exacte des 5 branches en étoile (72° entre chaque axe)
const BRANCH_CONFIG: Record<string, { 
  angleDeg: number; 
  auraColor: string; 
  lightAuraColor: string; 
  label: string; 
  strokeColor: string; 
  strokeColorLight: string;
}> = {
  mobility: {
    angleDeg: -90, // Nord (haut)
    auraColor: 'from-amber-400 to-orange-500 shadow-[0_0_25px_rgba(245,158,11,0.6)] border-amber-300 text-amber-300',
    lightAuraColor: 'light:from-amber-400/90 light:to-yellow-500/90 light:shadow-[0_0_20px_rgba(245,158,11,0.25)] light:border-amber-600 light:text-amber-950',
    label: 'Mobilité & Itinéraires',
    strokeColor: '#F59E0B',
    strokeColorLight: '#B45309'
  },
  safety: {
    angleDeg: -18, // Nord-Est
    auraColor: 'from-rose-500 to-red-600 shadow-[0_0_25px_rgba(244,63,94,0.6)] border-rose-400 text-rose-300',
    lightAuraColor: 'light:from-rose-400/90 light:to-red-500/90 light:shadow-[0_0_20px_rgba(244,63,94,0.25)] light:border-rose-600 light:text-rose-950',
    label: 'Protection & Secours',
    strokeColor: '#EF4444',
    strokeColorLight: '#B91C1C'
  },
  community: {
    angleDeg: 54, // Sud-Est
    auraColor: 'from-emerald-400 to-teal-600 shadow-[0_0_25px_rgba(16,185,129,0.6)] border-emerald-400 text-emerald-300',
    lightAuraColor: 'light:from-emerald-400/90 light:to-teal-500/90 light:shadow-[0_0_20px_rgba(16,185,129,0.25)] light:border-emerald-600 light:text-emerald-950',
    label: 'Communauté & Sentinelles',
    strokeColor: '#10B981',
    strokeColorLight: '#047857'
  },
  voice: {
    angleDeg: 126, // Sud-Ouest
    auraColor: 'from-purple-500 to-indigo-600 shadow-[0_0_25px_rgba(168,85,247,0.6)] border-purple-400 text-purple-300',
    lightAuraColor: 'light:from-purple-400/90 light:to-indigo-500/90 light:shadow-[0_0_20px_rgba(168,85,247,0.25)] light:border-purple-600 light:text-purple-950',
    label: 'Voix & Dialogue',
    strokeColor: '#8B5CF6',
    strokeColorLight: '#6D28D9'
  },
  cognition: {
    angleDeg: 198, // Nord-Ouest
    auraColor: 'from-cyan-400 to-blue-600 shadow-[0_0_25px_rgba(6,182,212,0.6)] border-cyan-300 text-cyan-300',
    lightAuraColor: 'light:from-cyan-400/90 light:to-blue-500/90 light:shadow-[0_0_20px_rgba(6,182,212,0.25)] light:border-cyan-600 light:text-cyan-950',
    label: 'Cognition & Cérébral',
    strokeColor: '#06B6D4',
    strokeColorLight: '#0369A1'
  }
};

export const MangaSkillTreeView: React.FC<MangaSkillTreeViewProps> = ({
  progress,
  skillNodes,
  onProgressUpdated
}) => {
  const [selectedNode, setSelectedNode] = useState<RaphaelSkillNode | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<string | null>(null);
  
  // Cadrage d'ouverture équilibré pour afficher les 5 branches radiales
  const [zoom, setZoom] = useState<number>(0.72);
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

  const handleResetFrame = () => {
    setZoom(0.72);
    setPan({ x: 0, y: 0 });
  };

  // Calcul automatique de coordonnées trigonométriques pour chaque nœud
  const nodeCoordinates = useMemo(() => {
    const coords: Record<string, { x: number; y: number }> = {};
    
    skillNodes.forEach((node) => {
      if (node.id === 'raphael_nexus' || node.branch === 'core') {
        coords[node.id] = { x: 0, y: 0 };
        return;
      }

      const branchCfg = BRANCH_CONFIG[node.branch];
      const angleDeg = branchCfg ? branchCfg.angleDeg : 0;
      const angleRad = (angleDeg * Math.PI) / 180;
      const rank = node.rank || 1;
      
      // Rayon radial automatique : Rang 1 près du centre, Rang 5 à l'extrémité
      const radius = 85 + rank * 95;
      coords[node.id] = {
        x: Math.round(radius * Math.cos(angleRad)),
        y: Math.round(radius * Math.sin(angleRad))
      };
    });

    return coords;
  }, [skillNodes]);

  const renderSkillIcon = (node: RaphaelSkillNode) => {
    const id = node.id;
    if (id === 'raphael_nexus') return <Brain className="w-8 h-8 text-[#D4AF37] animate-pulse" />;
    
    switch (id) {
      // Mobilité
      case 'spatial_intelligence': return <Compass className="w-6 h-6 text-amber-400" />;
      case 'risk_anticipation': return <Shield className="w-6 h-6 text-amber-400" />;
      case 'predictive_rerouting': return <Zap className="w-6 h-6 text-amber-300" />;
      case 'heatmap_zones': return <Flame className="w-6 h-6 text-amber-400" />;
      case 'itinerary_oracle': return <Sparkles className="w-6 h-6 text-amber-300" />;
      
      // Protection
      case 'crisis_communication': return <Shield className="w-6 h-6 text-rose-400" />;
      case 'priority_broadcasting': return <Radio className="w-6 h-6 text-rose-400" />;
      case 'armor_shield':
      case 'citizen_shield': return <Shield className="w-6 h-6 text-rose-400" />;
      case 'family_watch': return <Users className="w-6 h-6 text-rose-300" />;
      case 'night_guard': return <Clock className="w-6 h-6 text-rose-300" />;

      // Communauté
      case 'sentinel_coordination': return <Users className="w-6 h-6 text-emerald-400" />;
      case 'citizen_corroboration': return <CheckCircle2 className="w-6 h-6 text-emerald-400" />;
      case 'sentinel_call': return <Award className="w-6 h-6 text-emerald-400" />;
      case 'neighborhood_report': return <Globe className="w-6 h-6 text-emerald-300" />;
      case 'council_of_elders': return <Sparkles className="w-6 h-6 text-emerald-300" />;

      // Voix
      case 'voice_listen': return <Mic className="w-6 h-6 text-purple-400" />;
      case 'voice_speak': return <Volume2 className="w-6 h-6 text-purple-400" />;
      case 'voice_live': return <Zap className="w-6 h-6 text-purple-300" />;
      case 'local_languages': return <Globe className="w-6 h-6 text-purple-300" />;
      case 'phone_voice_sos': return <Phone className="w-6 h-6 text-purple-300" />;

      // Cognition
      case 'profile_memory': return <Eye className="w-6 h-6 text-cyan-400" />;
      case 'visual_analysis': return <Eye className="w-6 h-6 text-cyan-400" />;
      case 'web_grounding': return <Globe className="w-6 h-6 text-cyan-300" />;
      case 'daily_brief': return <Clock className="w-6 h-6 text-cyan-300" />;
      case 'sovereign_autonomy': return <Brain className="w-6 h-6 text-cyan-300" />;

      default: return <Sparkles className="w-6 h-6 text-[#D4AF37]" />;
    }
  };

  const handleUnlockSkill = async (node: RaphaelSkillNode) => {
    if (!node.enabled) return; // Non déblocable si 'Bientôt disponible'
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
    <div className="relative w-full h-[660px] rounded-3xl bg-[#09090b] light:bg-[#F3EFE6] border-4 border-[#27272a] light:border-[#E5DFD5] overflow-hidden select-none font-sans shadow-[0_0_50px_rgba(0,0,0,0.8)] light:shadow-xl">
      
      {/* MANGA HALFTONE DOT BACKGROUND & RADIAL ENERGY */}
      <div className="absolute inset-0 bg-[radial-gradient(#27272a_1.5px,transparent_1.5px)] light:bg-[radial-gradient(#D5CFC5_1.5px,transparent_1.5px)] [background-size:24px_24px] opacity-40 light:opacity-60 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/50 to-black/90 light:via-[#FAF7F0]/60 light:to-[#FAF7F0] pointer-events-none" />

      {/* TOP HUD HEADER */}
      <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-auto bg-black/80 light:bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border-2 border-[#3f3f46] light:border-[#E5DFD5] shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D4AF37] to-amber-600 p-0.5 shadow-[0_0_15px_rgba(212,175,55,0.5)] flex items-center justify-center font-black text-black">
            {progress.level}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest text-[#D4AF37] light:text-[#8C7322] uppercase font-bold">Stade d'Éveil</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#D4AF37]/20 light:bg-[#8C7322]/15 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/40 light:border-[#8C7322]/40 font-black">
                {progress.evolution}
              </span>
            </div>
            <h3 className="text-sm font-black text-white light:text-[#171513] tracking-wide uppercase">
              Constellation Cognitive des 5 Branches
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Bouton Tout voir (recadrage) */}
          <button
            onClick={handleResetFrame}
            className="px-3 py-1.5 rounded-xl bg-[#18181b] light:bg-[#FAF7F0] border border-[#3f3f46] light:border-[#E5DFD5] text-xs font-bold text-gray-200 light:text-[#171513] hover:text-[#D4AF37] light:hover:text-[#8C7322] flex items-center gap-1.5 active:scale-95 shadow-sm"
            title="Recadrer l'arbre complet au centre"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tout voir</span>
          </button>

          <div className="flex items-center gap-1.5 bg-[#18181b] light:bg-[#FAF7F0] px-3 py-1.5 rounded-xl border border-[#3f3f46] light:border-[#E5DFD5]">
            <span className="text-[#D4AF37] light:text-[#8C7322] animate-pulse text-sm">⚡</span>
            <span className="font-mono text-xs font-black text-white light:text-[#171513]">{progress.xp} XP</span>
          </div>
        </div>
      </div>

      {/* ZOOM & CONTROLS */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2">
        <button 
          onClick={() => setZoom(z => Math.min(1.5, z + 0.15))}
          className="w-10 h-10 rounded-xl bg-[#18181b] light:bg-white border-2 border-[#3f3f46] light:border-[#E5DFD5] text-white light:text-[#171513] font-black text-lg flex items-center justify-center hover:bg-[#27272a] light:hover:bg-[#F3EFE6] shadow-lg active:scale-95 cursor-pointer"
          title="Zoom avant"
        >
          +
        </button>
        <button 
          onClick={() => setZoom(z => Math.max(0.45, z - 0.15))}
          className="w-10 h-10 rounded-xl bg-[#18181b] light:bg-white border-2 border-[#3f3f46] light:border-[#E5DFD5] text-white light:text-[#171513] font-black text-lg flex items-center justify-center hover:bg-[#27272a] light:hover:bg-[#F3EFE6] shadow-lg active:scale-95 cursor-pointer"
          title="Zoom arrière"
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
            width: '1200px',
            height: '1200px'
          }}
        >
          {/* SVG LIGNES DE PRÉREQUIS DIRECTS (AUCUN CROISEMENT) */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="-600 -600 1200 1200">
            {/* Cercles orbitaux concentriques (style manga radar) */}
            {[180, 275, 370, 465, 560].map((radius, idx) => (
              <circle
                key={`orbital-${idx}`}
                cx="0"
                cy="0"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="3 6"
                className="text-gray-800 light:text-[#D5CFC5] opacity-40"
              />
            ))}

            {/* Lignes directes parent -> enfant */}
            {skillNodes.map(node => {
              const pos = nodeCoordinates[node.id];
              if (!pos) return null;

              return node.prerequisiteSkillIds.map(reqId => {
                const reqPos = nodeCoordinates[reqId];
                if (!reqPos) return null;
                const isUnlocked = progress.skills[node.id] === true;
                const branchCfg = BRANCH_CONFIG[node.branch];
                const isCrossBranch = reqId !== 'raphael_nexus' && skillNodes.find(n => n.id === reqId)?.branch !== node.branch;

                if (isCrossBranch) {
                  // Arc géodésique distinct pour liaison inter-branches
                  const pathD = `M ${reqPos.x} ${reqPos.y} Q 0 0 ${pos.x} ${pos.y}`;
                  return (
                    <path
                      key={`${reqId}-${node.id}`}
                      d={pathD}
                      fill="none"
                      stroke="#D4AF37"
                      strokeWidth={isUnlocked ? 2.5 : 1.5}
                      strokeDasharray="4 4"
                      className={isUnlocked ? "opacity-90 drop-shadow-[0_0_8px_rgba(212,175,55,0.6)]" : "opacity-35"}
                    />
                  );
                }

                // Ligne de rayon directe
                const strokeColor = branchCfg ? (isUnlocked ? branchCfg.strokeColor : '#666666') : '#D4AF37';

                return (
                  <line
                    key={`${reqId}-${node.id}`}
                    x1={reqPos.x}
                    y1={reqPos.y}
                    x2={pos.x}
                    y2={pos.y}
                    stroke={strokeColor}
                    strokeWidth={isUnlocked ? 3.5 : 2}
                    strokeDasharray={isUnlocked ? "none" : "4 4"}
                    className={isUnlocked ? "drop-shadow-[0_0_10px_rgba(212,175,55,0.8)]" : "opacity-45"}
                  />
                );
              });
            })}
          </svg>

          {/* NOEUDS EN ÉTOILE AUTOMATIQUE */}
          {skillNodes.map(node => {
            const pos = nodeCoordinates[node.id] || { x: 0, y: 0 };
            const status = RaphaelProgressService.evaluateSkillStatus(node, progress);
            const isCore = node.id === 'raphael_nexus' || node.branch === 'core';
            const isUnlocked = status === 'UNLOCKED' || isCore;
            const isAvailable = status === 'AVAILABLE' && node.enabled;
            const isComingSoon = !node.enabled;
            const branchCfg = BRANCH_CONFIG[node.branch];

            return (
              <div
                key={node.id}
                onClick={() => setSelectedNode(node)}
                className="absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer group flex flex-col items-center justify-center transition-all duration-300"
                style={{
                  left: `calc(50% + ${pos.x}px)`,
                  top: `calc(50% + ${pos.y}px)`
                }}
              >
                {/* Boîte du nœud (minimum 64px, et 80px pour le noyau central) */}
                <div className={`relative ${isCore ? 'w-20 h-20' : 'w-16 h-16'} rounded-2xl border-2 flex flex-col items-center justify-center transition-transform group-hover:scale-110 active:scale-95 shadow-md ${
                  isCore
                    ? 'bg-gradient-to-br from-[#D4AF37] via-amber-500 to-[#101010] border-[#F3C649] shadow-[0_0_35px_rgba(212,175,55,0.8)] light:shadow-[0_0_25px_rgba(212,175,55,0.4)] text-black'
                    : isUnlocked 
                    ? `${branchCfg?.auraColor || 'border-cyan-400'} ${branchCfg?.lightAuraColor || ''} bg-black light:bg-white` 
                    : isAvailable 
                    ? 'from-amber-500/80 to-yellow-600/80 light:from-amber-400/90 light:to-yellow-500/90 border-amber-300 light:border-amber-500 text-amber-200 light:text-amber-900 animate-pulse shadow-[0_0_25px_rgba(245,158,11,0.7)]'
                    : isComingSoon
                    ? 'bg-zinc-900/80 light:bg-stone-200 border-zinc-700 light:border-stone-400 text-zinc-500 light:text-stone-600 opacity-60'
                    : 'bg-zinc-800/80 light:bg-stone-100 border-zinc-700 light:border-stone-300 text-zinc-400 light:text-stone-600 opacity-80'
                }`}>
                  
                  {/* Badge statut déporté en haut à droite (sans chevaucher le nom) */}
                  {isUnlocked && (
                    <div className="absolute -top-2 -right-2 w-6 h-6 bg-emerald-500 rounded-full border-2 border-black light:border-white flex items-center justify-center text-xs text-black font-black shadow-md">
                      ✓
                    </div>
                  )}

                  {!isUnlocked && isComingSoon && (
                    <div className="absolute -top-2 -right-2 px-1.5 py-0.5 bg-amber-600 light:bg-amber-700 rounded-full border border-black light:border-white flex items-center justify-center text-[9px] text-white font-mono font-bold shadow-md">
                      ⏳
                    </div>
                  )}

                  {!isUnlocked && !isComingSoon && !isAvailable && (
                    <div className="absolute -top-2 -right-2 w-6 h-6 bg-zinc-800 light:bg-stone-300 rounded-full border-2 border-zinc-600 light:border-stone-400 flex items-center justify-center text-[10px] text-zinc-300 light:text-stone-700 shadow-md">
                      <Lock className="w-3 h-3" />
                    </div>
                  )}

                  <div className="transition-transform group-hover:scale-110">
                    {renderSkillIcon(node)}
                  </div>
                </div>

                {/* Cartouche du Nom (≥ 11px font-black, lisible, sous le nœud) */}
                <span className="mt-2 text-[11px] font-black uppercase tracking-wider text-white light:text-[#171513] bg-black/85 light:bg-[#FAF7F0] px-2.5 py-1 rounded-lg border border-[#3f3f46] light:border-[#E5DFD5] shadow-lg max-w-[140px] text-center leading-tight truncate block pointer-events-none">
                  {node.name}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* MANGA SKILL DETAIL SHEET MODAL */}
      {selectedNode && (() => {
        const isCore = selectedNode.id === 'raphael_nexus' || selectedNode.branch === 'core';
        const status = RaphaelProgressService.evaluateSkillStatus(selectedNode, progress);
        const isUnlocked = status === 'UNLOCKED' || isCore;
        const isAvailable = status === 'AVAILABLE' && selectedNode.enabled;
        const isComingSoon = !selectedNode.enabled;
        const branchCfg = BRANCH_CONFIG[selectedNode.branch];

        return (
          <div className="absolute inset-0 z-50 bg-black/80 light:bg-black/45 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
            <div className="w-full sm:max-w-md bg-[#121216] light:bg-[#FFFDF8] border-t-4 sm:border-4 border-[#D4AF37] light:border-[#8C7322] rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-[0_0_50px_rgba(212,175,55,0.3)] light:shadow-2xl relative overflow-hidden font-sans">
              
              <div className="flex items-start justify-between border-b border-zinc-800 light:border-[#E5DFD5] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322] bg-[#D4AF37]/10 light:bg-[#8C7322]/15 px-2.5 py-0.5 rounded border border-[#D4AF37]/30 light:border-[#8C7322]/30">
                      {branchCfg?.label || 'Noyau Souverain'} • Rang {selectedNode.rank || 0}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 light:text-[#57524D]">
                      Harmonie Nv.{selectedNode.requiredLevel}
                    </span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight text-white light:text-[#171513] uppercase italic">
                    {selectedNode.name}
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedNode(null)}
                  className="w-9 h-9 rounded-xl bg-zinc-800 light:bg-[#F3EFE6] text-zinc-400 light:text-[#171513] hover:text-white light:hover:text-black flex items-center justify-center border border-zinc-700 light:border-[#E5DFD5] active:scale-95 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-zinc-300 light:text-[#383531] leading-relaxed bg-[#1a1a20] light:bg-[#FAF7F0] p-4 rounded-2xl border border-zinc-800 light:border-[#E5DFD5]">
                <p><strong>Description :</strong> {selectedNode.description}</p>
                <div className="pt-2 border-t border-zinc-800/80 light:border-[#E5DFD5] flex items-center justify-between font-mono text-[11px]">
                  <span className="text-zinc-400 light:text-[#57524D]">Coût d'éveil :</span>
                  <span className="text-[#D4AF37] light:text-[#8C7322] font-bold">
                    {selectedNode.requiredXp > 0 ? `${selectedNode.requiredXp} XP` : 'Inclus d\'office'}
                  </span>
                </div>
              </div>

              {/* Status and Action Container */}
              <div className="pt-1">
                {isUnlocked ? (
                  <div className="w-full py-3.5 rounded-2xl bg-emerald-500/20 light:bg-emerald-50 border border-emerald-500/50 light:border-emerald-300 text-emerald-400 light:text-emerald-800 font-black text-xs text-center flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> TECHNIQUE ÉVEILLÉE & MAÎTRISÉE
                  </div>
                ) : isComingSoon ? (
                  <div className="p-3.5 rounded-2xl bg-zinc-800/90 light:bg-stone-200 border border-zinc-700 light:border-stone-300 text-zinc-400 light:text-stone-700 space-y-1 text-center">
                    <div className="font-black text-xs flex items-center justify-center gap-1.5 text-amber-400 light:text-amber-800">
                      <Clock className="w-4 h-4" /> BIENTÔT DISPONIBLE
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      Cette compétence est en cours de développement sur le réseau. Elle ne peut pas être débloquée pour l'instant.
                    </p>
                  </div>
                ) : isAvailable ? (
                  <button
                    onClick={() => handleUnlockSkill(selectedNode)}
                    disabled={isUnlocking === selectedNode.id}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/30 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 cursor-pointer"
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
                  <div className="w-full py-3.5 rounded-2xl bg-zinc-900 light:bg-stone-100 border border-zinc-800 light:border-stone-200 text-zinc-500 light:text-stone-600 font-black text-xs text-center flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4" /> PRÉREQUIS DIRECT NON SATISFAIT
                  </div>
                )}
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
};
