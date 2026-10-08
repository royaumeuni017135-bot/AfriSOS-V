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
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Références d'interaction tactile et souris (Android & Desktop)
  const isDragging = useRef<boolean>(false);
  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragDistance = useRef<number>(0);
  const initialPinchDistance = useRef<number | null>(null);
  const initialPinchZoom = useRef<number>(0.72);
  const isPinching = useRef<boolean>(false);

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

  // Gestionnaire natif de la molette / touchpad (zoom progressif centré)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom(prevZoom => Math.min(2.8, Math.max(0.3, prevZoom * zoomFactor)));
    };

    container.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheelNative);
    };
  }, []);

  // Détection distance entre 2 doigts pour le pincement (Pinch-to-Zoom)
  const getTouchDistance = (t1: React.Touch | Touch, t2: React.Touch | Touch): number => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // Centre entre 2 doigts
  const getTouchCenter = (t1: React.Touch | Touch, t2: React.Touch | Touch): { x: number; y: number } => {
    return {
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2
    };
  };

  // Événements tactiles et souris fluides
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Clic gauche uniquement
    isDragging.current = true;
    dragDistance.current = 0;
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const newX = e.clientX - dragStart.current.x;
    const newY = e.clientY - dragStart.current.y;
    dragDistance.current += Math.abs(newX - pan.x) + Math.abs(newY - pan.y);
    setPan({ x: newX, y: newY });
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      // Démarrage du pincement à deux doigts (Pinch)
      isPinching.current = true;
      isDragging.current = false;
      initialPinchDistance.current = getTouchDistance(e.touches[0], e.touches[1]);
      initialPinchZoom.current = zoom;
      const center = getTouchCenter(e.touches[0], e.touches[1]);
      dragStart.current = { x: center.x - pan.x, y: center.y - pan.y };
    } else if (e.touches.length === 1) {
      // Démarrage glissement à un doigt (Pan)
      isPinching.current = false;
      isDragging.current = true;
      dragDistance.current = 0;
      dragStart.current = { x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && isPinching.current && initialPinchDistance.current) {
      // Zoom progressif fluide à deux doigts
      const currentDistance = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = currentDistance / initialPinchDistance.current;
      const targetZoom = Math.min(2.8, Math.max(0.3, initialPinchZoom.current * ratio));
      setZoom(targetZoom);

      // Pan simultané lors du pincement
      const center = getTouchCenter(e.touches[0], e.touches[1]);
      setPan({
        x: center.x - dragStart.current.x,
        y: center.y - dragStart.current.y
      });
      dragDistance.current += 10;
    } else if (e.touches.length === 1 && isDragging.current) {
      // Glissement continu dans toutes les directions sans butée artificielle
      const newX = e.touches[0].clientX - dragStart.current.x;
      const newY = e.touches[0].clientY - dragStart.current.y;
      dragDistance.current += Math.abs(newX - pan.x) + Math.abs(newY - pan.y);
      setPan({ x: newX, y: newY });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      // Si un doigt reste posé, basculer en glissement
      isPinching.current = false;
      isDragging.current = true;
      dragStart.current = { x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y };
    } else if (e.touches.length === 0) {
      isDragging.current = false;
      isPinching.current = false;
      initialPinchDistance.current = null;
    }
  };

  const handleResetFrame = () => {
    setZoom(0.72);
    setPan({ x: 0, y: 0 });
  };

  // Calcul automatique de coordonnées trigonométriques pour chaque nœud
  const nodeCoordinates = useMemo(() => {
    const coords: Record<string, { x: number; y: number }> = {};
    
    // Regrouper les nœuds par branche et rang pour répartir angulairement les doublons
    const branchRankGroups: Record<string, RaphaelSkillNode[]> = {};

    skillNodes.forEach((node) => {
      if (node.id === 'raphael_nexus' || node.branch === 'core') {
        coords[node.id] = { x: 0, y: 0 };
        return;
      }
      const key = `${node.branch}_${node.rank || 1}`;
      if (!branchRankGroups[key]) {
        branchRankGroups[key] = [];
      }
      branchRankGroups[key].push(node);
    });

    Object.keys(branchRankGroups).forEach((key) => {
      const group = branchRankGroups[key];
      // Trier par order puis nom/id pour un agencement stable et prédictible
      group.sort((a, b) => (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id));
      const count = group.length;

      group.forEach((node, idx) => {
        const branchCfg = BRANCH_CONFIG[node.branch];
        const baseAngleDeg = branchCfg ? branchCfg.angleDeg : 0;
        const rank = node.rank || 1;
        const baseRadius = 85 + rank * 95;

        // Si 1 seul nœud sur ce rang/branche (cas des 26 nœuds actuels) : décalage strictement nul (formule d'origine conservée)
        // Si plusieurs nœuds sur le même rang/branche (~50 nœuds) : décalage angulaire centré et léger étagement radial
        let finalAngleDeg = baseAngleDeg;
        let finalRadius = baseRadius;

        if (count > 1) {
          const offsetIndex = idx - (count - 1) / 2;
          // Décalage centré autour de l'angle de la branche, offset de ±7.5° par nœud, limité à ±30°
          const rawOffset = offsetIndex * 7.5;
          const clampedOffset = Math.max(-30, Math.min(30, rawOffset));
          finalAngleDeg = baseAngleDeg + clampedOffset;
          // Étagement radial léger si trop de nœuds pour éviter la superposition
          finalRadius = baseRadius + Math.abs(offsetIndex) * 12;
        }

        const angleRad = (finalAngleDeg * Math.PI) / 180;
        coords[node.id] = {
          x: Math.round(finalRadius * Math.cos(angleRad)),
          y: Math.round(finalRadius * Math.sin(angleRad))
        };
      });
    });

    return coords;
  }, [skillNodes]);

  // Génération de la constellation d'étoiles d'ambiance cosmologique (thème Manga / Constellation)
  const cosmosStars = useMemo(() => {
    const list = [];
    const count = 48;
    for (let i = 0; i < count; i++) {
      // Distribution pseudo-aléatoire stable
      const seed1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const seed2 = Math.cos(i * 4.898 + 23.411) * 23421.631;
      const r1 = seed1 - Math.floor(seed1);
      const r2 = seed2 - Math.floor(seed2);
      
      const angle = (i * (360 / count) * Math.PI) / 180;
      const radius = 60 + r1 * 500;
      list.push({
        x: Math.round(radius * Math.cos(angle)),
        y: Math.round(radius * Math.sin(angle)),
        size: 1 + r2 * 2.2,
        opacity: 0.2 + r1 * 0.5,
        twinkleDuration: `${(2.5 + r2 * 3).toFixed(1)}s`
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

      {/* FOND HARMONIEUX : COSMOS & CONSTELLATION SOUVERAINE RAPHAËL */}
      {/* 1. Étoiles filantes et nébuleuses subtiles */}
      <div className={`absolute inset-0 pointer-events-none ${
        isLightTheme 
          ? 'bg-[#FAF8F5]' 
          : 'bg-[#080312]'
      }`}>
        {/* Dégradés d'ambiance interstellaire */}
        <div className={`absolute inset-0 ${
          isLightTheme
            ? 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-100/50 via-[#FAF8F5]/80 to-[#F5EFEB]'
            : 'bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-purple-950/40 via-[#0B0418] to-[#04010A]'
        }`} />

        {/* Nébuleuse dorée au centre */}
        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full filter blur-[100px] pointer-events-none ${
          isLightTheme 
            ? 'bg-amber-400/10' 
            : 'bg-[#D4AF37]/5'
        }`} />
      </div>

      {/* BOUTONS FLOTTANTS : ZOOM (+ / -) ET RECADRER/MAXIMIZE */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2 pointer-events-auto">
        <button 
          onClick={() => setZoom(z => Math.min(2.8, Number((z + 0.18).toFixed(2))))}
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
          onClick={() => setZoom(z => Math.max(0.3, Number((z - 0.18).toFixed(2))))}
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

      {/* PAN & ZOOM CONSTELLATION CANVAS (Android first: touch-action: none pour isolation stricte du scroll parent) */}
      <div 
        ref={containerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing relative overflow-hidden flex-1 flex items-center justify-center touch-none overscroll-none"
        style={{ touchAction: 'none' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div 
          className="absolute flex items-center justify-center pointer-events-none will-change-transform"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            width: '1200px',
            height: '1200px'
          }}
        >
          {/* SVG CANVAS : ENERGY LINES AND RADIAL DESIGN */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="-600 -600 1200 1200">
            
            {/* 1. PARTICULES ET ÉTOILES DU THÈME CONSTELLATION */}
            {cosmosStars.map((star, idx) => (
              <circle
                key={`cosmos-star-${idx}`}
                cx={star.x}
                cy={star.y}
                r={star.size}
                fill={isLightTheme ? '#8C7322' : '#D4AF37'}
                className="particle-floating"
                style={{
                  '--base-opacity': star.opacity,
                  animationDuration: star.twinkleDuration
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
                onClick={(e) => {
                  e.stopPropagation();
                  // Ne déclencher l'ouverture que si ce n'était pas un glissement intentionnel
                  if (dragDistance.current < 12) {
                    setSelectedNode(node);
                  }
                }}
                className="absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer pointer-events-auto group flex flex-col items-center justify-center transition-all duration-300 select-none"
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

                  {!isUnlocked && !isComingSoon && node.partnershipRequired && (
                    <div className={`absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full border flex items-center justify-center text-[8px] font-mono font-bold shadow-md gap-0.5 ${
                      isLightTheme ? 'bg-amber-600 border-white text-white' : 'bg-amber-700 border-black text-amber-200'
                    }`} title={node.partnerName ? `Partenariat requis : ${node.partnerName}` : "Partenariat requis"}>
                      <Lock className="w-2.5 h-2.5" />
                    </div>
                  )}

                  {!isUnlocked && !isComingSoon && !node.partnershipRequired && !isAvailable && (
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
                ) : selectedNode.partnershipRequired ? (
                  <div className={`p-4 rounded-2xl border space-y-2 text-center ${
                    isLightTheme ? 'bg-amber-50 border-amber-300' : 'bg-amber-950/40 border-amber-500/40'
                  }`}>
                    <div className={`font-black text-xs flex items-center justify-center gap-1.5 ${
                      isLightTheme ? 'text-amber-800' : 'text-amber-300'
                    }`}>
                      <Lock className="w-4 h-4" /> PARTENARIAT REQUIS
                    </div>
                    <p className={`text-[11px] leading-relaxed ${isLightTheme ? 'text-amber-900/90' : 'text-amber-200/90'}`}>
                      {selectedNode.partnerName
                        ? `Cette compétence nécessite un accord et une intégration officielle avec : « ${selectedNode.partnerName} ». Elle ne peut ni être achetée ni éveillée sans ce partenariat.`
                        : `Cette compétence nécessite un accord de partenariat officiel préalable avant d'être activée sur le réseau.`}
                    </p>
                    <div className={`w-full py-2.5 rounded-xl border font-mono font-bold text-[11px] flex items-center justify-center gap-1.5 ${
                      isLightTheme ? 'bg-amber-100/80 border-amber-300 text-amber-900' : 'bg-amber-900/30 border-amber-700/50 text-amber-300'
                    }`}>
                      <Lock className="w-3.5 h-3.5" /> VERROU PARTENARIAT ACTIF
                    </div>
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
