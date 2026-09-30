import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  label: string; 
  strokeColorDark: string; 
  strokeColorLight: string;
  glowColorDark: string;
  glowColorLight: string;
}> = {
  mobility: {
    angleDeg: -90, // Nord (haut)
    label: 'Mobilité & Itinéraires',
    strokeColorDark: '#F59E0B', // Ambre / Or
    strokeColorLight: '#B45309', // Bronze / Or cuivré
    glowColorDark: 'rgba(245,158,11,0.6)',
    glowColorLight: 'rgba(180,83,9,0.25)'
  },
  safety: {
    angleDeg: -18, // Nord-Est
    label: 'Protection & Secours',
    strokeColorDark: '#EF4444', // Rouge Vibranium / Corail
    strokeColorLight: '#B91C1C', // Bronze profond / Terre rouge
    glowColorDark: 'rgba(239,68,68,0.6)',
    glowColorLight: 'rgba(185,28,28,0.25)'
  },
  community: {
    angleDeg: 54, // Sud-Est
    label: 'Communauté & Sentinelles',
    strokeColorDark: '#10B981', // Émeraude / Vert afrofuturiste
    strokeColorLight: '#047857', // Bronze-Vert sombre
    glowColorDark: 'rgba(16,185,129,0.6)',
    glowColorLight: 'rgba(4,120,87,0.25)'
  },
  voice: {
    angleDeg: 126, // Sud-Ouest
    label: 'Voix & Dialogue',
    strokeColorDark: '#8B5CF6', // Violet Vibranium
    strokeColorLight: '#6D28D9', // Violet royal / Bronze pourpre
    glowColorDark: 'rgba(139,92,246,0.6)',
    glowColorLight: 'rgba(109,40,217,0.25)'
  },
  cognition: {
    angleDeg: 198, // Nord-Ouest
    label: 'Cognition & Cérébral',
    strokeColorDark: '#06B6D4', // Cyan technologique
    strokeColorLight: '#0369A1', // Bleu-Or profond
    glowColorDark: 'rgba(6,182,212,0.6)',
    glowColorLight: 'rgba(3,105,161,0.25)'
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

  // Détecter le thème de l'application dynamiquement (Ivoire en clair, Violet de nuit en sombre)
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'light' || document.documentElement.classList.contains('light');
    }
    return false;
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      const isL = document.documentElement.getAttribute('data-theme') === 'light' || document.documentElement.classList.contains('light');
      setIsLightTheme(isL);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => observer.disconnect();
  }, []);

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

  // Génération de particules discrètes en arrière-plan
  const bgParticles = useMemo(() => {
    const list = [];
    const count = 18;
    for (let i = 0; i < count; i++) {
      const angle = (i * (360 / count) * Math.PI) / 180;
      const r = 120 + Math.random() * 380;
      list.push({
        x: Math.round(r * Math.cos(angle)),
        y: Math.round(r * Math.sin(angle)),
        size: 1.5 + Math.random() * 2.5,
        opacity: 0.15 + Math.random() * 0.35,
        delay: `${(Math.random() * 4).toFixed(1)}s`
      });
    }
    return list;
  }, []);

  const renderSkillIcon = (node: RaphaelSkillNode) => {
    const id = node.id;
    if (id === 'raphael_nexus') return <Brain className="w-8 h-8 text-[#D4AF37] animate-pulse" />;
    
    // Déterminer la couleur d'icône selon l'état et la branche
    const isUnlocked = progress.skills[id] === true || id === 'raphael_nexus';
    const colorClass = isLightTheme 
      ? (isUnlocked ? 'text-[#8C7322]' : 'text-stone-500')
      : (isUnlocked ? 'text-[#D4AF37]' : 'text-[#8B5CF6]/60');

    switch (id) {
      // Mobilité
      case 'spatial_intelligence': return <Compass className={`w-6 h-6 ${colorClass}`} />;
      case 'risk_anticipation': return <Shield className={`w-6 h-6 ${colorClass}`} />;
      case 'predictive_rerouting': return <Zap className={`w-6 h-6 ${colorClass}`} />;
      case 'heatmap_zones': return <Flame className={`w-6 h-6 ${colorClass}`} />;
      case 'itinerary_oracle': return <Sparkles className={`w-6 h-6 ${colorClass}`} />;
      
      // Protection
      case 'crisis_communication': return <Shield className={`w-6 h-6 ${colorClass}`} />;
      case 'priority_broadcasting': return <Radio className={`w-6 h-6 ${colorClass}`} />;
      case 'armor_shield':
      case 'citizen_shield': return <Shield className={`w-6 h-6 ${colorClass}`} />;
      case 'family_watch': return <Users className={`w-6 h-6 ${colorClass}`} />;
      case 'night_guard': return <Clock className={`w-6 h-6 ${colorClass}`} />;

      // Communauté
      case 'sentinel_coordination': return <Users className={`w-6 h-6 ${colorClass}`} />;
      case 'citizen_corroboration': return <CheckCircle2 className={`w-6 h-6 ${colorClass}`} />;
      case 'sentinel_call': return <Award className={`w-6 h-6 ${colorClass}`} />;
      case 'neighborhood_report': return <Globe className={`w-6 h-6 ${colorClass}`} />;
      case 'council_of_elders': return <Sparkles className={`w-6 h-6 ${colorClass}`} />;

      // Voix
      case 'voice_listen': return <Mic className={`w-6 h-6 ${colorClass}`} />;
      case 'voice_speak': return <Volume2 className={`w-6 h-6 ${colorClass}`} />;
      case 'voice_live': return <Zap className={`w-6 h-6 ${colorClass}`} />;
      case 'local_languages': return <Globe className={`w-6 h-6 ${colorClass}`} />;
      case 'phone_voice_sos': return <Phone className={`w-6 h-6 ${colorClass}`} />;

      // Cognition
      case 'profile_memory': return <Eye className={`w-6 h-6 ${colorClass}`} />;
      case 'visual_analysis': return <Eye className={`w-6 h-6 ${colorClass}`} />;
      case 'web_grounding': return <Globe className={`w-6 h-6 ${colorClass}`} />;
      case 'daily_brief': return <Clock className={`w-6 h-6 ${colorClass}`} />;
      case 'sovereign_autonomy': return <Brain className={`w-6 h-6 ${colorClass}`} />;

      default: return <Sparkles className={`w-6 h-6 ${colorClass}`} />;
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
    <div className={`relative w-full h-full min-h-[550px] sm:min-h-[650px] flex-1 overflow-hidden select-none font-sans flex flex-col ${
      isLightTheme ? 'bg-[#FAF6F0]' : 'bg-[#05010a]'
    }`}>
      
      {/* STYLE WAKANDA / AFROFUTURISTE : KEYFRAMES POUR LES DÉCRETS ET LES FLUX D'ÉNERGIE */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes energyFlow {
          0% { stroke-dashoffset: 100; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes energyPulse {
          0%, 100% { filter: drop-shadow(0 0 12px var(--pulse-glow, rgba(212,175,55,0.6))); }
          50% { filter: drop-shadow(0 0 28px var(--pulse-glow, rgba(168,85,247,0.9))); }
        }
        @keyframes slowRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes slowRotateCounter {
          0% { transform: rotate(360deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes gentleFloat {
          0%, 100% { transform: translateY(0px) scale(1); opacity: var(--base-opacity); }
          50% { transform: translateY(-15px) scale(1.15); opacity: calc(var(--base-opacity) + 0.25); }
        }
        .energy-path-active {
          stroke-dasharray: 12 10;
          animation: energyFlow 1.8s linear infinite;
        }
        .node-pulse-active {
          animation: energyPulse 3s ease-in-out infinite;
        }
        .tribal-rotate {
          transform-origin: center;
          animation: slowRotate 24s linear infinite;
        }
        .tribal-rotate-counter {
          transform-origin: center;
          animation: slowRotateCounter 30s linear infinite;
        }
        .particle-floating {
          animation: gentleFloat 6s ease-in-out infinite;
        }
      `}} />

      {/* TRIBAL CHEVRON PATTERN BACKGROUND */}
      <div className={`absolute inset-0 pointer-events-none mix-blend-overlay ${
        isLightTheme ? 'opacity-20' : 'opacity-15'
      }`}>
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            {/* Pattern tribal géométrique traditionnel africain (Wakanda chevron / losanges) */}
            <pattern id="tribalChevron" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M 0 30 L 30 0 L 60 30 L 30 60 Z" fill="none" stroke="currentColor" strokeWidth="1" className={isLightTheme ? 'text-[#8C7322]/15' : 'text-purple-600/20'} />
              <path d="M 10 30 L 30 10 L 50 30 L 30 50 Z" fill="none" stroke="currentColor" strokeWidth="0.5" className={isLightTheme ? 'text-amber-800/10' : 'text-purple-500/10'} />
              <circle cx="30" cy="30" r="3" fill="currentColor" className={isLightTheme ? 'text-[#8C7322]/20' : 'text-[#D4AF37]/15'} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#tribalChevron)" />
        </svg>
      </div>

      {/* GRADIENTS LUMINEUX & EFFETS VIBRANIUM */}
      <div className={`absolute inset-0 pointer-events-none ${
        isLightTheme 
          ? 'bg-gradient-to-tr from-[#FAF6F0] via-[#FAF7F0]/90 to-[#FFFDF8]' 
          : 'bg-gradient-to-tr from-[#06010f]/95 via-[#0b031b]/90 to-[#12052b]/95'
      }`} />
      
      {/* Halo de Vibranium central */}
      <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full filter blur-[120px] pointer-events-none ${
        isLightTheme 
          ? 'bg-gradient-to-r from-amber-400/5 to-amber-600/5' 
          : 'bg-gradient-to-r from-purple-800/10 to-yellow-600/5'
      }`} />

      {/* BOUTONS FLOTTANTS : ZOOM (+ / -) ET RECADRER/MAXIMIZE */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2 pointer-events-auto">
        <button 
          onClick={() => setZoom(z => Math.min(1.5, z + 0.15))}
          className={`w-11 h-11 rounded-xl font-black text-lg flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer border ${
            isLightTheme 
              ? 'bg-white border-[#E5DFD5] text-[#8C7322] hover:bg-[#F3EFE6]' 
              : 'bg-[#0E0E12] border-purple-500/40 text-[#D4AF37] hover:bg-purple-900/40'
          }`}
          title="Zoom avant"
        >
          +
        </button>
        <button 
          onClick={() => setZoom(z => Math.max(0.45, z - 0.15))}
          className={`w-11 h-11 rounded-xl font-black text-lg flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer border ${
            isLightTheme 
              ? 'bg-white border-[#E5DFD5] text-[#8C7322] hover:bg-[#F3EFE6]' 
              : 'bg-[#0E0E12] border-purple-500/40 text-[#D4AF37] hover:bg-purple-900/40'
          }`}
          title="Zoom arrière"
        >
          -
        </button>
        <button 
          onClick={handleResetFrame}
          className={`w-11 h-11 rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer border ${
            isLightTheme 
              ? 'bg-white border-[#E5DFD5] text-[#8C7322] hover:bg-[#F3EFE6]' 
              : 'bg-[#0E0E12] border-purple-500/40 text-[#D4AF37] hover:bg-purple-900/40'
          }`}
          title="Recadrer l'arbre complet"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* PAN & ZOOM CONSTELLATION CANVAS */}
      <div 
        className="w-full h-full cursor-grab active:cursor-grabbing relative overflow-hidden flex-1 flex items-center justify-center"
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
          {/* SVG CANVAS : ENERGY LINES AND RADIAL DESIGN */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="-600 -600 1200 1200">
            
            {/* 1. PARTICULES EN ARRIÈRE-PLAN */}
            {bgParticles.map((pt, idx) => (
              <circle
                key={`particle-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={pt.size}
                fill={isLightTheme ? '#B45309' : '#D4AF37'}
                className="particle-floating"
                style={{
                  '--base-opacity': pt.opacity,
                  animationDelay: pt.delay
                } as any}
              />
            ))}

            {/* 2. CERCLES ORBITAUX CONCENTRIQUES (Wakanda Geometrics) */}
            {[180, 275, 370, 465, 560].map((radius, idx) => (
              <circle
                key={`orbital-${idx}`}
                cx="0"
                cy="0"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={idx === 0 ? "1.8" : "1"}
                strokeDasharray={idx % 2 === 0 ? "6 12" : "3 6"}
                className={isLightTheme ? 'text-[#8C7322]/15' : 'text-purple-500/20'}
              />
            ))}

            {/* 3. LIGNES D'ÉNERGIE FLUIDES ENTRE LES NOEUDS */}
            {skillNodes.map(node => {
              const pos = nodeCoordinates[node.id];
              if (!pos) return null;

              return node.prerequisiteSkillIds.map(reqId => {
                const reqPos = nodeCoordinates[reqId];
                if (!reqPos) return null;
                const isUnlocked = progress.skills[node.id] === true;
                const branchCfg = BRANCH_CONFIG[node.branch];
                const isCrossBranch = reqId !== 'raphael_nexus' && skillNodes.find(n => n.id === reqId)?.branch !== node.branch;

                // Liaison inter-branches (arc de cercle)
                if (isCrossBranch) {
                  const pathD = `M ${reqPos.x} ${reqPos.y} Q 0 0 ${pos.x} ${pos.y}`;
                  return (
                    <g key={`${reqId}-${node.id}`}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isLightTheme ? '#B45309' : '#D4AF37'}
                        strokeWidth={isUnlocked ? 2.5 : 1.2}
                        strokeDasharray="4 4"
                        className={isUnlocked ? "opacity-90" : "opacity-25"}
                      />
                      {isUnlocked && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isLightTheme ? '#D4AF37' : '#7c3aed'}
                          strokeWidth="2.5"
                          className="energy-path-active opacity-85"
                        />
                      )}
                    </g>
                  );
                }

                // Ligne de rayon directe
                const strokeColor = branchCfg 
                  ? (isLightTheme ? branchCfg.strokeColorLight : branchCfg.strokeColorDark) 
                  : (isLightTheme ? '#B45309' : '#D4AF37');

                return (
                  <g key={`${reqId}-${node.id}`}>
                    <line
                      x1={reqPos.x}
                      y1={reqPos.y}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={isUnlocked ? strokeColor : 'currentColor'}
                      strokeWidth={isUnlocked ? 3.5 : 1.8}
                      className={isUnlocked ? "opacity-100" : (isLightTheme ? "text-stone-300 opacity-50" : "text-purple-950/60 opacity-40")}
                    />
                    {/* Pulsation d'énergie Wakanda rampante animée */}
                    {isUnlocked && (
                      <line
                        x1={reqPos.x}
                        y1={reqPos.y}
                        x2={pos.x}
                        y2={pos.y}
                        stroke={isLightTheme ? '#FAF7F0' : '#D4AF37'}
                        strokeWidth="2.2"
                        className="energy-path-active opacity-90"
                      />
                    )}
                  </g>
                );
              });
            })}
          </svg>

          {/* NOEUDS EN ÉTOILE CONSTELLATION - MÉDAILLONS LUMINEUX SOUVERAINS */}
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
                {/* Médaillons lumineux avec pulsation d'énergie */}
                <div 
                  className={`relative rounded-full border-2 flex flex-col items-center justify-center transition-transform group-hover:scale-110 active:scale-95 shadow-lg ${
                    isCore ? 'w-24 h-24' : 'w-16 h-16'
                  } ${
                    isCore
                      ? (isLightTheme
                          ? 'bg-gradient-to-br from-[#FAF6F0] via-amber-100 to-[#D4AF37]/20 border-[#8C7322] shadow-[0_0_25px_rgba(212,175,55,0.45)] text-[#8C7322]'
                          : 'bg-gradient-to-br from-[#D4AF37] via-purple-950 to-[#05010a] border-[#F3C649] node-pulse-active shadow-[0_0_35px_rgba(212,175,55,0.9)] text-[#D4AF37]')
                      : isUnlocked 
                      ? (isLightTheme
                          ? 'bg-white border-[#8C7322] shadow-[0_0_15px_rgba(180,83,9,0.15)] text-[#8C7322]'
                          : 'bg-gradient-to-b from-[#160b2d] to-[#05010a] border-[#D4AF37] shadow-[0_0_20px_rgba(139,92,246,0.45)] text-white')
                      : isAvailable 
                      ? (isLightTheme
                          ? 'bg-amber-50 border-[#D4AF37] text-amber-900 animate-pulse'
                          : 'bg-purple-950/80 border-[#D4AF37] text-amber-200 animate-pulse shadow-[0_0_20px_rgba(212,175,55,0.5)]')
                      : isComingSoon
                      ? (isLightTheme
                          ? 'bg-stone-200 border-stone-300 text-stone-500 opacity-60'
                          : 'bg-[#120a21]/20 border-[#2a1d47]/50 text-zinc-500 opacity-60')
                      : (isLightTheme
                          ? 'bg-stone-100 border-stone-200 text-stone-400 opacity-70'
                          : 'bg-[#120a21]/30 border-purple-950/40 text-purple-900/50 opacity-75')
                  }`}
                  style={{
                    '--pulse-glow': isCore 
                      ? 'rgba(212,175,55,0.85)' 
                      : (branchCfg ? (isLightTheme ? branchCfg.glowColorLight : branchCfg.glowColorDark) : 'rgba(139,92,246,0.7)')
                  } as any}
                >
                  
                  {/* Badge de réussite */}
                  {isUnlocked && (
                    <div className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-black shadow-md ${
                      isLightTheme 
                        ? 'bg-[#8C7322] border-white text-white' 
                        : 'bg-[#D4AF37] border-black text-black'
                    }`}>
                      ✓
                    </div>
                  )}

                  {!isUnlocked && isComingSoon && (
                    <div className={`absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full border flex items-center justify-center text-[8px] font-mono font-bold shadow-md ${
                      isLightTheme ? 'bg-amber-700 border-white text-white' : 'bg-purple-800 border-black text-white'
                    }`}>
                      ⏳
                    </div>
                  )}

                  {!isUnlocked && !isComingSoon && !isAvailable && (
                    <div className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full border flex items-center justify-center text-[9px] shadow-md ${
                      isLightTheme 
                        ? 'bg-stone-300 border-stone-400 text-stone-600' 
                        : 'bg-purple-950 border-purple-800 text-purple-300'
                    }`}>
                      <Lock className="w-3 h-3" />
                    </div>
                  )}

                  {/* Symbole central du nœud */}
                  <div className="transition-transform group-hover:scale-110">
                    {renderSkillIcon(node)}
                  </div>
                </div>

                {/* Nom du nœud - Lisibilité parfaite en mode clair/sombre */}
                <span className={`mt-2 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md border shadow-md max-w-[140px] text-center leading-tight truncate block pointer-events-none ${
                  isLightTheme 
                    ? 'text-[#171513] bg-[#FFFDF8] border-[#8C7322]/20' 
                    : 'text-purple-200 bg-purple-950/80 border-purple-500/30'
                }`}>
                  {node.name}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL SHEET DES COMPÉTENCES */}
      {selectedNode && (() => {
        const isCore = selectedNode.id === 'raphael_nexus' || selectedNode.branch === 'core';
        const status = RaphaelProgressService.evaluateSkillStatus(selectedNode, progress);
        const isUnlocked = status === 'UNLOCKED' || isCore;
        const isAvailable = status === 'AVAILABLE' && selectedNode.enabled;
        const isComingSoon = !selectedNode.enabled;
        const branchCfg = BRANCH_CONFIG[selectedNode.branch];

        return (
          <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
            <div className={`w-full sm:max-w-md border-t-4 sm:border-4 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl relative overflow-hidden font-sans ${
              isLightTheme 
                ? 'bg-[#FFFDF8] border-[#8C7322] text-[#171513]' 
                : 'bg-[#0d071a] border-[#D4AF37] text-white'
            }`}>
              
              <div className={`flex items-start justify-between border-b pb-3 ${
                isLightTheme ? 'border-[#E5DFD5]' : 'border-purple-500/20'
              }`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-mono font-black uppercase tracking-widest px-2.5 py-0.5 rounded border ${
                      isLightTheme 
                        ? 'bg-[#8C7322]/10 border-[#8C7322]/20 text-[#8C7322]' 
                        : 'bg-purple-500/20 border-purple-500/30 text-[#D4AF37]'
                    }`}>
                      {branchCfg?.label || 'Noyau Souverain'} • Rang {selectedNode.rank || 0}
                    </span>
                    <span className={`text-[10px] font-mono ${isLightTheme ? 'text-[#57524D]' : 'text-purple-300'}`}>
                      Harmonie Nv.{selectedNode.requiredLevel}
                    </span>
                  </div>
                  <h3 className={`text-lg font-black tracking-tight uppercase italic ${
                    isLightTheme ? 'text-[#171513]' : 'text-white'
                  }`}>
                    {selectedNode.name}
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedNode(null)}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border active:scale-95 cursor-pointer ${
                    isLightTheme 
                      ? 'bg-[#F3EFE6] text-[#171513] border-[#E5DFD5] hover:bg-[#E5DFD5]' 
                      : 'bg-purple-950/60 text-purple-300 border-purple-500/30 hover:text-white'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className={`space-y-3 text-xs leading-relaxed p-4 rounded-2xl border ${
                isLightTheme 
                  ? 'bg-[#FAF7F0] border-[#E5DFD5] text-[#383531]' 
                  : 'bg-purple-950/40 border-purple-500/20 text-purple-200'
              }`}>
                <p><strong>Description :</strong> {selectedNode.description}</p>
                <div className={`pt-2 border-t flex items-center justify-between font-mono text-[11px] ${
                  isLightTheme ? 'border-[#E5DFD5]' : 'border-purple-500/20'
                }`}>
                  <span className={isLightTheme ? 'text-[#57524D]' : 'text-purple-300'}>Coût d'éveil :</span>
                  <span className={`font-bold ${isLightTheme ? 'text-[#8C7322]' : 'text-[#D4AF37]'}`}>
                    {selectedNode.requiredXp > 0 ? `${selectedNode.requiredXp} XP` : 'Inclus d\'office'}
                  </span>
                </div>
              </div>

              {/* Actions et Boutons */}
              <div className="pt-1">
                {isUnlocked ? (
                  <div className={`w-full py-3.5 rounded-2xl border font-black text-xs text-center flex items-center justify-center gap-2 ${
                    isLightTheme 
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800' 
                      : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                  }`}>
                    <CheckCircle2 className="w-4 h-4" /> TECHNIQUE ÉVEILLÉE & MAÎTRISÉE
                  </div>
                ) : isComingSoon ? (
                  <div className={`p-3.5 rounded-2xl border space-y-1 text-center ${
                    isLightTheme ? 'bg-stone-100 border-stone-200' : 'bg-purple-950/40 border-purple-500/20'
                  }`}>
                    <div className={`font-black text-xs flex items-center justify-center gap-1.5 ${
                      isLightTheme ? 'text-amber-800' : 'text-amber-400'
                    }`}>
                      <Clock className="w-4 h-4" /> BIENTÔT DISPONIBLE
                    </div>
                    <p className={`text-[11px] leading-relaxed opacity-95 ${isLightTheme ? 'text-stone-600' : 'text-purple-200'}`}>
                      Cette compétence est en cours de développement sur le réseau. Elle ne peut pas être débloquée pour l'instant.
                    </p>
                  </div>
                ) : isAvailable ? (
                  <button
                    onClick={() => handleUnlockSkill(selectedNode)}
                    disabled={isUnlocking === selectedNode.id}
                    className={`w-full py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 cursor-pointer ${
                      isLightTheme 
                        ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-black shadow-amber-500/25' 
                        : 'bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-[#E6C65A] hover:to-yellow-500 text-black shadow-amber-500/30'
                    }`}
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
                  <div className={`w-full py-3.5 rounded-2xl border font-black text-xs text-center flex items-center justify-center gap-2 ${
                    isLightTheme 
                      ? 'bg-stone-100 border-stone-200 text-stone-600' 
                      : 'bg-purple-950/40 border-purple-500/20 text-purple-400'
                  }`}>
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
