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
  Maximize2,
  Info,
  ChevronRight
} from 'lucide-react';
import { RaphaelProgress, RaphaelSkillNode } from '../../types/raphaelProgress';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { PublicationService } from '../../services/PublicationService';

interface MangaSkillTreeViewProps {
  progress: RaphaelProgress;
  skillNodes: RaphaelSkillNode[];
  onProgressUpdated: () => void;
}

// Configuration trigonométrique exacte des 5 branches en étoile (72° entre chaque axe)
const BRANCH_CONFIG: Record<string, { 
  angleDeg: number; 
  label: string; 
  shortLabel: string;
  strokeColorDark: string; 
  strokeColorLight: string;
  glowColorDark: string;
  glowColorLight: string;
}> = {
  mobility: {
    angleDeg: -90, // Nord (haut)
    label: 'Mobilité & Itinéraires',
    shortLabel: 'Mobilité',
    strokeColorDark: '#F59E0B', // Ambre / Or
    strokeColorLight: '#B45309', // Bronze / Or cuivré
    glowColorDark: 'rgba(245,158,11,0.6)',
    glowColorLight: 'rgba(180,83,9,0.25)'
  },
  safety: {
    angleDeg: -18, // Nord-Est
    label: 'Protection & Secours',
    shortLabel: 'Protection',
    strokeColorDark: '#EF4444', // Rouge Vibranium / Corail
    strokeColorLight: '#B91C1C', // Bronze profond / Terre rouge
    glowColorDark: 'rgba(239,68,68,0.6)',
    glowColorLight: 'rgba(185,28,28,0.25)'
  },
  community: {
    angleDeg: 54, // Sud-Est
    label: 'Communauté & Sentinelles',
    shortLabel: 'Communauté',
    strokeColorDark: '#10B981', // Émeraude / Vert afrofuturiste
    strokeColorLight: '#047857', // Bronze-Vert sombre
    glowColorDark: 'rgba(16,185,129,0.6)',
    glowColorLight: 'rgba(4,120,87,0.25)'
  },
  voice: {
    angleDeg: 126, // Sud-Ouest
    label: 'Voix & Dialogue',
    shortLabel: 'Voix',
    strokeColorDark: '#8B5CF6', // Violet Vibranium
    strokeColorLight: '#6D28D9', // Violet royal / Bronze pourpre
    glowColorDark: 'rgba(139,92,246,0.6)',
    glowColorLight: 'rgba(109,40,217,0.25)'
  },
  cognition: {
    angleDeg: 198, // Nord-Ouest
    label: 'Cognition & Cérébral',
    shortLabel: 'Cognition',
    strokeColorDark: '#06B6D4', // Cyan technologique
    strokeColorLight: '#0369A1', // Bleu-Or profond
    glowColorDark: 'rgba(6,182,212,0.6)',
    glowColorLight: 'rgba(3,105,161,0.25)'
  }
};

type BranchFilterType = 'all' | 'mobility' | 'safety' | 'community' | 'voice' | 'cognition';

// Générateur d'arc de secteur SVG (secteur annulaire)
function describeSectorArc(
  x: number, 
  y: number, 
  rInner: number, 
  rOuter: number, 
  startAngleDeg: number, 
  endAngleDeg: number
): string {
  const startRad = (startAngleDeg * Math.PI) / 180;
  const endRad = (endAngleDeg * Math.PI) / 180;
  const largeArcFlag = (endAngleDeg - startAngleDeg) <= 180 ? 0 : 1;

  const p1 = { x: Math.round(x + rOuter * Math.cos(startRad)), y: Math.round(y + rOuter * Math.sin(startRad)) };
  const p2 = { x: Math.round(x + rOuter * Math.cos(endRad)), y: Math.round(y + rOuter * Math.sin(endRad)) };
  const p3 = { x: Math.round(x + rInner * Math.cos(endRad)), y: Math.round(y + rInner * Math.sin(endRad)) };
  const p4 = { x: Math.round(x + rInner * Math.cos(startRad)), y: Math.round(y + rInner * Math.sin(startRad)) };

  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 ${largeArcFlag} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 ${largeArcFlag} 0 ${p4.x} ${p4.y} Z`;
}

export const MangaSkillTreeView: React.FC<MangaSkillTreeViewProps> = ({
  progress,
  skillNodes,
  onProgressUpdated
}) => {
  const { user, firebaseUser } = useAuth();
  const { isSuperFounder } = useModuleRegistry();
  const userEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isFounderUser = isSuperFounder || PublicationService.isFounder(userEmail, user) || user?.role === 'FOUNDER' || (user as any)?.isFounder === true;

  const [selectedNode, setSelectedNode] = useState<RaphaelSkillNode | null>(null);
  const [bubbleNode, setBubbleNode] = useState<RaphaelSkillNode | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<string | null>(null);
  const [activeBranchFilter, setActiveBranchFilter] = useState<BranchFilterType>('all');
  
  // Cadrage d'ouverture confortable pour afficher l'ensemble de la constellation
  const [zoom, setZoom] = useState<number>(0.52);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Références d'interaction tactile et souris (Pan / Pinch-to-zoom)
  const isDragging = useRef<boolean>(false);
  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragDistance = useRef<number>(0);
  const initialPinchDistance = useRef<number | null>(null);
  const initialPinchZoom = useRef<number>(0.52);
  const isPinching = useRef<boolean>(false);

  // Détection du thème de l'application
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

  // Gestionnaire natif de la molette pour zoom fluide
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom(prevZoom => Math.min(2.5, Math.max(0.25, prevZoom * zoomFactor)));
    };

    container.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheelNative);
    };
  }, []);

  const getTouchDistance = (t1: React.Touch | Touch, t2: React.Touch | Touch): number => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const getTouchCenter = (t1: React.Touch | Touch, t2: React.Touch | Touch): { x: number; y: number } => {
    return {
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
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
      isPinching.current = true;
      isDragging.current = false;
      initialPinchDistance.current = getTouchDistance(e.touches[0], e.touches[1]);
      initialPinchZoom.current = zoom;
      const center = getTouchCenter(e.touches[0], e.touches[1]);
      dragStart.current = { x: center.x - pan.x, y: center.y - pan.y };
    } else if (e.touches.length === 1) {
      isPinching.current = false;
      isDragging.current = true;
      dragDistance.current = 0;
      dragStart.current = { x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && isPinching.current && initialPinchDistance.current) {
      const currentDistance = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = currentDistance / initialPinchDistance.current;
      const targetZoom = Math.min(2.5, Math.max(0.25, initialPinchZoom.current * ratio));
      setZoom(targetZoom);

      const center = getTouchCenter(e.touches[0], e.touches[1]);
      setPan({
        x: center.x - dragStart.current.x,
        y: center.y - dragStart.current.y
      });
      dragDistance.current += 10;
    } else if (e.touches.length === 1 && isDragging.current) {
      const newX = e.touches[0].clientX - dragStart.current.x;
      const newY = e.touches[0].clientY - dragStart.current.y;
      dragDistance.current += Math.abs(newX - pan.x) + Math.abs(newY - pan.y);
      setPan({ x: newX, y: newY });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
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
    setActiveBranchFilter('all');
    setZoom(0.52);
    setPan({ x: 0, y: 0 });
    setBubbleNode(null);
  };

  // Sélection d'une branche dans le filtre : zoome dessus et centre
  const handleSelectBranchFilter = (branch: BranchFilterType) => {
    setActiveBranchFilter(branch);
    setBubbleNode(null);
    if (branch === 'all') {
      setZoom(0.52);
      setPan({ x: 0, y: 0 });
    } else {
      const cfg = BRANCH_CONFIG[branch];
      if (!cfg) return;
      const rad = (cfg.angleDeg * Math.PI) / 180;
      const targetDist = 480;
      const tx = targetDist * Math.cos(rad);
      const ty = targetDist * Math.sin(rad);
      const targetZoom = 0.88;
      setZoom(targetZoom);
      setPan({
        x: -Math.round(tx * targetZoom),
        y: -Math.round(ty * targetZoom)
      });
    }
  };

  // Calcul mathématique des coordonnées garantissant distance minimale >= 70 px
  // 5 secteurs exclusifs de 72° avec marge de 8° (span utile ±28°, marge 16°)
  const nodeCoordinates = useMemo(() => {
    const coords: Record<string, { x: number; y: number; labelOffsetY: number; angleDeg: number; radius: number }> = {};
    coords['raphael_nexus'] = { x: 0, y: 0, labelOffsetY: 28, angleDeg: 0, radius: 0 };

    const branchRankGroups: Record<string, RaphaelSkillNode[]> = {};

    skillNodes.forEach((node) => {
      if (node.id === 'raphael_nexus' || node.branch === 'core') return;
      const key = `${node.branch}_${node.rank || 1}`;
      if (!branchRankGroups[key]) {
        branchRankGroups[key] = [];
      }
      branchRankGroups[key].push(node);
    });

    Object.keys(branchRankGroups).forEach((key) => {
      const group = branchRankGroups[key];
      group.sort((a, b) => (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id));
      const count = group.length;

      group.forEach((node, idx) => {
        const branchCfg = BRANCH_CONFIG[node.branch];
        const baseAngleDeg = branchCfg ? branchCfg.angleDeg : 0;
        const rank = node.rank || 1;

        let effRank = rank;
        let angleOffset = 0;
        let labelOffsetY = 24;

        if (count === 1) {
          angleOffset = 0;
          effRank = rank;
          labelOffsetY = 24;
        } else if (count === 2) {
          angleOffset = idx === 0 ? -18 : 18;
          effRank = rank === 1 ? (idx === 0 ? 0.95 : 1.35) : rank;
          labelOffsetY = idx % 2 === 0 ? 24 : 36;
        } else if (count === 3) {
          if (idx === 1) {
            angleOffset = 0;
            effRank = rank + 0.28;
            labelOffsetY = 24;
          } else {
            angleOffset = idx === 0 ? -22 : 22;
            effRank = rank;
            labelOffsetY = idx === 0 ? 24 : 36;
          }
        } else if (count >= 4) {
          const offsets = [-24, -8, 8, 24];
          const rankDeltas = [0, 0.3, 0.3, 0];
          angleOffset = offsets[idx % offsets.length];
          effRank = rank + rankDeltas[idx % rankDeltas.length];
          labelOffsetY = idx % 2 === 0 ? 24 : 38;
        }

        // Clamping strict dans le secteur exclusif (marge assurée)
        const clampedOffset = Math.max(-28, Math.min(28, angleOffset));
        const finalAngleDeg = baseAngleDeg + clampedOffset;
        const radius = 150 + effRank * 130;
        const rad = (finalAngleDeg * Math.PI) / 180;

        coords[node.id] = {
          x: Math.round(radius * Math.cos(rad)),
          y: Math.round(radius * Math.sin(rad)),
          labelOffsetY,
          angleDeg: finalAngleDeg,
          radius
        };
      });
    });

    return coords;
  }, [skillNodes]);

  // Constellation d'étoiles cosmiques en arrière-plan
  const cosmosStars = useMemo(() => {
    const list = [];
    const count = 52;
    for (let i = 0; i < count; i++) {
      const seed1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const seed2 = Math.cos(i * 4.898 + 23.411) * 23421.631;
      const r1 = seed1 - Math.floor(seed1);
      const r2 = seed2 - Math.floor(seed2);
      
      const angle = (i * (360 / count) * Math.PI) / 180;
      const radius = 80 + r1 * 850;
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

  const renderSkillIcon = (node: RaphaelSkillNode, isSmall: boolean) => {
    const id = node.id;
    if (id === 'raphael_nexus') return <Brain className="w-9 h-9 text-[#FFD700] animate-pulse drop-shadow-[0_0_15px_rgba(255,215,0,0.95)]" />;
    
    const isUnlocked = progress.skills[id] === true || id === 'raphael_nexus';
    const colorClass = isLightTheme 
      ? (isUnlocked ? 'text-[#92400E] font-extrabold drop-shadow-[0_1px_3px_rgba(0,0,0,0.2)]' : 'text-stone-500')
      : (isUnlocked ? 'text-[#FFD700] font-extrabold drop-shadow-[0_0_12px_rgba(255,215,0,0.85)]' : 'text-purple-300/80');

    const iconSize = isSmall ? 'w-5 h-5' : 'w-6 h-6';

    switch (id) {
      // Mobilité
      case 'spatial_intelligence': return <Compass className={`${iconSize} ${colorClass}`} />;
      case 'risk_anticipation': return <Shield className={`${iconSize} ${colorClass}`} />;
      case 'predictive_rerouting': return <Zap className={`${iconSize} ${colorClass}`} />;
      case 'heatmap_zones': return <Flame className={`${iconSize} ${colorClass}`} />;
      case 'itinerary_oracle': return <Sparkles className={`${iconSize} ${colorClass}`} />;
      
      // Protection
      case 'crisis_communication': return <Shield className={`${iconSize} ${colorClass}`} />;
      case 'priority_broadcasting': return <Radio className={`${iconSize} ${colorClass}`} />;
      case 'armor_shield':
      case 'citizen_shield': return <Shield className={`${iconSize} ${colorClass}`} />;
      case 'family_watch': return <Users className={`${iconSize} ${colorClass}`} />;
      case 'night_guard': return <Clock className={`${iconSize} ${colorClass}`} />;

      // Communauté
      case 'sentinel_coordination': return <Users className={`${iconSize} ${colorClass}`} />;
      case 'citizen_corroboration': return <CheckCircle2 className={`${iconSize} ${colorClass}`} />;
      case 'sentinel_call': return <Award className={`${iconSize} ${colorClass}`} />;
      case 'neighborhood_report': return <Globe className={`${iconSize} ${colorClass}`} />;
      case 'council_of_elders': return <Sparkles className={`${iconSize} ${colorClass}`} />;

      // Voix
      case 'voice_listen': return <Mic className={`${iconSize} ${colorClass}`} />;
      case 'voice_speak': return <Volume2 className={`${iconSize} ${colorClass}`} />;
      case 'voice_live': return <Zap className={`${iconSize} ${colorClass}`} />;
      case 'local_languages': return <Globe className={`${iconSize} ${colorClass}`} />;
      case 'phone_voice_sos': return <Phone className={`${iconSize} ${colorClass}`} />;

      // Cognition
      case 'profile_memory': return <Eye className={`${iconSize} ${colorClass}`} />;
      case 'visual_analysis': return <Eye className={`${iconSize} ${colorClass}`} />;
      case 'web_grounding': return <Globe className={`${iconSize} ${colorClass}`} />;
      case 'daily_brief': return <Clock className={`${iconSize} ${colorClass}`} />;
      case 'sovereign_autonomy': return <Brain className={`${iconSize} ${colorClass}`} />;

      default: return <Sparkles className={`${iconSize} ${colorClass}`} />;
    }
  };

  const handleUnlockSkill = async (node: RaphaelSkillNode) => {
    if (!node.enabled) return;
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
      setBubbleNode(null);
    }
  };

  // Liste ordonnée des filtres
  const filterList: Array<{ id: BranchFilterType; label: string; icon: any }> = [
    { id: 'all', label: 'Toutes', icon: Sparkles },
    { id: 'mobility', label: 'Mobilité', icon: Compass },
    { id: 'safety', label: 'Protection', icon: Shield },
    { id: 'community', label: 'Communauté', icon: Users },
    { id: 'voice', label: 'Voix', icon: Mic },
    { id: 'cognition', label: 'Cognition', icon: Brain }
  ];

  return (
    <div className={`relative w-full h-full min-h-[550px] sm:min-h-[650px] flex-1 overflow-hidden select-none font-sans flex flex-col ${
      isLightTheme ? 'bg-[#FAF6F0]' : 'bg-[#05010a]'
    }`}>
      
      {/* KEYFRAMES FLUX D'ÉNERGIE AFROFUTURISTE */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes energyFlow {
          0% { stroke-dashoffset: 100; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes energyPulse {
          0%, 100% { filter: drop-shadow(0 0 10px var(--pulse-glow, rgba(212,175,55,0.6))); }
          50% { filter: drop-shadow(0 0 24px var(--pulse-glow, rgba(168,85,247,0.85))); }
        }
        @keyframes slowRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes gentleFloat {
          0%, 100% { transform: translateY(0px) scale(1); opacity: var(--base-opacity); }
          50% { transform: translateY(-12px) scale(1.1); opacity: calc(var(--base-opacity) + 0.2); }
        }
        .energy-path-active {
          stroke-dasharray: 12 10;
          animation: energyFlow 1.8s linear infinite;
        }
        .node-pulse-active {
          animation: energyPulse 3s ease-in-out infinite;
        }
        .particle-floating {
          animation: gentleFloat 6s ease-in-out infinite;
        }
      `}} />

      {/* FOND HARMONIEUX : COSMOS & CONSTELLATION */}
      <div className={`absolute inset-0 pointer-events-none ${
        isLightTheme ? 'bg-[#FAF8F5]' : 'bg-[#080312]'
      }`}>
        <div className={`absolute inset-0 ${
          isLightTheme
            ? 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-100/40 via-[#FAF8F5]/80 to-[#F5EFEB]'
            : 'bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-purple-950/30 via-[#0B0418] to-[#04010A]'
        }`} />
        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full filter blur-[120px] pointer-events-none ${
          isLightTheme ? 'bg-amber-400/10' : 'bg-[#D4AF37]/5'
        }`} />
      </div>

      {/* BARRE DE FILTRES EN HAUT (POINT 7) */}
      <div className="absolute top-3 left-0 right-0 z-30 flex items-center justify-center px-3 pointer-events-none">
        <div className="flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl bg-white/95 dark:bg-[#0E071A]/95 backdrop-blur-xl border border-gray-200/80 dark:border-purple-500/30 shadow-xl overflow-x-auto max-w-full pointer-events-auto no-scrollbar">
          {filterList.map((f) => {
            const Icon = f.icon;
            const isSelected = activeBranchFilter === f.id;
            const branchCfg = f.id !== 'all' ? BRANCH_CONFIG[f.id] : null;
            const accentColor = branchCfg ? (isLightTheme ? branchCfg.strokeColorLight : branchCfg.strokeColorDark) : '#D4AF37';

            return (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectBranchFilter(f.id)}
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'text-black shadow-md'
                    : 'text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                style={isSelected ? { backgroundColor: accentColor } : {}}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{f.label}</span>
              </button>
            );
          })}

          {/* BOUTON DÉBLOCAGE IMMÉDIAT FONDATEUR SUR LA CONSTELLATION */}
          {isFounderUser && (
            <button
              type="button"
              onClick={async () => {
                await RaphaelProgressService.unlockAllSkillsForFounder();
                onProgressUpdated();
              }}
              className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:from-amber-400 hover:to-[#E5BF47] text-black font-mono font-extrabold text-xs shadow-md active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              title="Débloquer immédiatement toutes les compétences de Raphaël (Option Fondateur)"
            >
              <Zap className="w-3.5 h-3.5 fill-current text-black" />
              <span>Débloquer tout</span>
            </button>
          )}
        </div>
      </div>

      {/* BOUTONS FLOTTANTS : ZOOM (+ / -) ET RECADRER */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2 pointer-events-auto">
        <button 
          type="button"
          onClick={() => setZoom(z => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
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
          type="button"
          onClick={() => setZoom(z => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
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
          type="button"
          onClick={handleResetFrame}
          className={`w-11 h-11 rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer border ${
            isLightTheme 
              ? 'bg-white border-[#E5DFD5] text-[#8C7322] hover:bg-[#F3EFE6]' 
              : 'bg-[#0E0E12] border-purple-500/40 text-[#D4AF37] hover:bg-purple-900/40'
          }`}
          title="Recadrer la constellation complète"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* CANVAS INTERACTIF AVEC PAN / PINCH ZOOM */}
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
        onClick={() => setBubbleNode(null)}
      >
        <div 
          className="absolute flex items-center justify-center pointer-events-none will-change-transform"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            width: '2200px',
            height: '2200px'
          }}
        >
          {/* SVG CANVAS : SECTEURS, ORBITES ET LIGNES D'ÉNERGIE */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="-1100 -1100 2200 2200">
            
            {/* 1. PARTICULES COSMIQUES */}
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

            {/* 2. ARCS DE FOND PAR SECTEUR EXCLUSIF (POINT 5) */}
            {Object.entries(BRANCH_CONFIG).map(([bKey, bCfg]) => {
              const isCurrent = activeBranchFilter === 'all' || activeBranchFilter === bKey;
              const sectorPath = describeSectorArc(0, 0, 110, 890, bCfg.angleDeg - 32, bCfg.angleDeg + 32);
              const strokeColor = isLightTheme ? bCfg.strokeColorLight : bCfg.strokeColorDark;

              const labelRad = (bCfg.angleDeg * Math.PI) / 180;
              const badgeRadius = 875;
              const bx = Math.round(badgeRadius * Math.cos(labelRad));
              const by = Math.round(badgeRadius * Math.sin(labelRad));

              return (
                <g key={`sector-bg-${bKey}`} className="transition-opacity duration-300" opacity={isCurrent ? 1 : 0.15}>
                  {/* Fond de secteur doux */}
                  <path
                    d={sectorPath}
                    fill={strokeColor}
                    fillOpacity={isCurrent ? (isLightTheme ? 0.08 : 0.07) : 0.02}
                    stroke={strokeColor}
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                    strokeOpacity={isCurrent ? 0.35 : 0.1}
                  />

                  {/* Badge titre de la branche sur l'arc extérieur */}
                  <g transform={`translate(${bx}, ${by})`}>
                    <rect
                      x="-85"
                      y="-14"
                      width="170"
                      height="28"
                      rx="14"
                      fill={isLightTheme ? '#FFFFFF' : '#0B0418'}
                      stroke={strokeColor}
                      strokeWidth="1.5"
                      fillOpacity="0.95"
                      strokeOpacity={isCurrent ? 0.8 : 0.25}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={strokeColor}
                      fontSize="9.5"
                      fontWeight="900"
                      fontFamily="monospace"
                      letterSpacing="0.8px"
                    >
                      {bCfg.label.toUpperCase()}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* 3. CERCLES ORBITAUX RADIAUX ÉLARGIS (150 + RANG * 130) */}
            {[280, 410, 540, 670, 800].map((radius, idx) => (
              <circle
                key={`orbital-${idx}`}
                cx="0"
                cy="0"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={idx === 0 ? "1.5" : "0.9"}
                strokeDasharray={idx % 2 === 0 ? "6 12" : "3 6"}
                className={isLightTheme ? 'text-[#8C7322]/15' : 'text-purple-500/20'}
              />
            ))}

            {/* 4. COLONNES VERTÉBRALES DES 5 BRANCHES (Axes radiaux directeurs pour structure nette) */}
            {Object.entries(BRANCH_CONFIG).map(([bKey, bCfg]) => {
              const isCurrent = activeBranchFilter === 'all' || activeBranchFilter === bKey;
              const rad = (bCfg.angleDeg * Math.PI) / 180;
              const strokeColor = isLightTheme ? bCfg.strokeColorLight : bCfg.strokeColorDark;
              const x1 = Math.round(95 * Math.cos(rad));
              const y1 = Math.round(95 * Math.sin(rad));
              const x2 = Math.round(820 * Math.cos(rad));
              const y2 = Math.round(820 * Math.sin(rad));

              return (
                <g key={`backbone-${bKey}`} opacity={isCurrent ? 1 : 0.15}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={strokeColor}
                    strokeWidth="3.5"
                    strokeOpacity={isLightTheme ? 0.22 : 0.25}
                    strokeDasharray="8 6"
                  />
                </g>
              );
            })}

            {/* 5. LIGNES DE LIAISON HAUTE CLARTÉ ENTRE NŒUDS */}
            {skillNodes.map(node => {
              const pos = nodeCoordinates[node.id];
              if (!pos) return null;
              const isCurrentBranch = activeBranchFilter === 'all' || activeBranchFilter === node.branch || node.branch === 'core';

              return node.prerequisiteSkillIds.map(reqId => {
                const reqPos = nodeCoordinates[reqId];
                if (!reqPos) return null;
                const isUnlocked = progress.skills[node.id] === true;
                const branchCfg = BRANCH_CONFIG[node.branch];
                const isCrossBranch = reqId !== 'raphael_nexus' && skillNodes.find(n => n.id === reqId)?.branch !== node.branch;

                if (isCrossBranch) {
                  const pathD = `M ${reqPos.x} ${reqPos.y} Q 0 0 ${pos.x} ${pos.y}`;
                  return (
                    <g key={`${reqId}-${node.id}`} opacity={isCurrentBranch ? 1 : 0.15}>
                      {/* Halo d'arrière-plan pour visibilité inter-branches */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isLightTheme ? '#78350F' : '#3B0764'}
                        strokeWidth={isUnlocked ? 6 : 4}
                        strokeOpacity={0.25}
                      />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isLightTheme ? '#B45309' : '#D4AF37'}
                        strokeWidth={isUnlocked ? 3.5 : 2.2}
                        strokeDasharray="6 4"
                        className={isUnlocked ? "opacity-100" : "opacity-75"}
                      />
                      {isUnlocked && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isLightTheme ? '#D4AF37' : '#C084FC'}
                          strokeWidth="2.5"
                          className="energy-path-active opacity-90"
                        />
                      )}
                    </g>
                  );
                }

                const strokeColor = branchCfg 
                  ? (isLightTheme ? branchCfg.strokeColorLight : branchCfg.strokeColorDark) 
                  : (isLightTheme ? '#B45309' : '#D4AF37');

                const haloColor = isLightTheme
                  ? (branchCfg?.strokeColorLight || '#B45309')
                  : (branchCfg?.strokeColorDark || '#D4AF37');

                return (
                  <g key={`${reqId}-${node.id}`} opacity={isCurrentBranch ? 1 : 0.15}>
                    {/* 1. Ligne de halo / contraste pour détacher nettement le trait du fond cosmique */}
                    <line
                      x1={reqPos.x}
                      y1={reqPos.y}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={haloColor}
                      strokeWidth={isUnlocked ? 8 : 5.5}
                      strokeOpacity={isUnlocked ? (isLightTheme ? 0.35 : 0.45) : (isLightTheme ? 0.22 : 0.28)}
                      strokeLinecap="round"
                    />

                    {/* 2. Trait net et lumineux avec couleur franche de la branche */}
                    <line
                      x1={reqPos.x}
                      y1={reqPos.y}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={strokeColor}
                      strokeWidth={isUnlocked ? 4.5 : 2.8}
                      strokeOpacity={isUnlocked ? 1.0 : (isLightTheme ? 0.8 : 0.75)}
                      strokeLinecap="round"
                    />

                    {/* 3. Fil d'énergie central éclatant pour les compétences débloquées */}
                    {isUnlocked && (
                      <line
                        x1={reqPos.x}
                        y1={reqPos.y}
                        x2={pos.x}
                        y2={pos.y}
                        stroke={isLightTheme ? '#FAF7F0' : '#FFFBEB'}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        className="energy-path-active opacity-95"
                      />
                    )}
                  </g>
                );
              });
            })}
          </svg>

          {/* 5. NŒUDS DE COMPÉTENCES & ÉTIQUETTES ANTI-COLLISION */}
          {skillNodes.map(node => {
            const pos = nodeCoordinates[node.id] || { x: 0, y: 0, labelOffsetY: 24, angleDeg: 0, radius: 0 };
            const status = RaphaelProgressService.evaluateSkillStatus(node, progress);
            const isCore = node.id === 'raphael_nexus' || node.branch === 'core';
            const isUnlocked = status === 'UNLOCKED' || isCore;
            const isAvailable = status === 'AVAILABLE' && node.enabled;
            const isComingSoon = !node.enabled;
            const isBranchActive = activeBranchFilter === 'all' || activeBranchFilter === node.branch || isCore;
            const branchCfg = BRANCH_CONFIG[node.branch];

            // Troncature étiquette : 1 ligne max, "…" au-delà de 14 caractères (POINT 4)
            const truncatedName = isCore 
              ? 'NEXUS' 
              : (node.name.length > 14 ? `${node.name.slice(0, 13)}…` : node.name);

            // Nœuds inactifs/verrouillés : plus petits et estompés (POINT 6)
            const isSmallNode = !isUnlocked && !isCore;

            return (
              <div
                key={node.id}
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragDistance.current < 12) {
                    setBubbleNode(node);
                  }
                }}
                className={`absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer pointer-events-auto group flex flex-col items-center justify-center transition-all duration-300 select-none ${
                  isBranchActive ? 'opacity-100' : 'opacity-20 pointer-events-none grayscale'
                }`}
                style={{
                  left: `calc(50% + ${pos.x}px)`,
                  top: `calc(50% + ${pos.y}px)`
                }}
              >
                {/* Médaillon central */}
                <div 
                  className={`relative rounded-full border-2.5 flex flex-col items-center justify-center transition-transform group-hover:scale-110 active:scale-95 shadow-xl ${
                    isCore 
                      ? 'w-20 h-20' 
                      : isUnlocked 
                      ? 'w-15 h-15' 
                      : isAvailable 
                      ? 'w-14 h-14' 
                      : 'w-11 h-11'
                  } ${
                    isCore
                      ? (isLightTheme
                          ? 'bg-gradient-to-br from-white via-amber-100 to-amber-200 border-amber-600 shadow-[0_0_30px_rgba(217,119,6,0.6)] text-amber-800'
                          : 'bg-gradient-to-br from-[#FFD700] via-purple-900 to-[#0B0418] border-[#FFD700] node-pulse-active shadow-[0_0_45px_rgba(255,215,0,0.95)] text-[#FFD700]')
                      : isUnlocked 
                      ? (isLightTheme
                          ? 'bg-gradient-to-b from-white via-amber-50 to-amber-100/90 border-amber-600 shadow-[0_0_22px_rgba(217,119,6,0.4)] text-amber-900'
                          : 'bg-gradient-to-b from-[#22124a] via-[#14082b] to-[#080214] border-[#FFD700] shadow-[0_0_28px_rgba(255,215,0,0.65)] text-white')
                      : isAvailable 
                      ? (isLightTheme
                          ? 'bg-amber-50 border-amber-500 text-amber-900 animate-pulse shadow-[0_0_18px_rgba(217,119,6,0.4)]'
                          : 'bg-purple-950/90 border-[#FFD700] text-amber-200 animate-pulse shadow-[0_0_25px_rgba(255,215,0,0.6)]')
                      : isComingSoon
                      ? (isLightTheme
                          ? 'bg-stone-200/90 border-stone-300 text-stone-500 opacity-60 scale-90'
                          : 'bg-[#120a21]/50 border-purple-900/50 text-zinc-400 opacity-60 scale-90')
                      : (isLightTheme
                          ? 'bg-stone-100/90 border-stone-200 text-stone-400 opacity-65 scale-90'
                          : 'bg-[#120a21]/50 border-purple-950/50 text-purple-400/60 opacity-65 scale-90')
                  }`}
                  style={{
                    '--pulse-glow': isCore 
                      ? 'rgba(212,175,55,0.85)' 
                      : (branchCfg ? (isLightTheme ? branchCfg.glowColorLight : branchCfg.glowColorDark) : 'rgba(139,92,246,0.7)')
                  } as any}
                >
                  
                  {/* Badge de réussite */}
                  {isUnlocked && !isCore && (
                    <div className={`absolute -top-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center text-[9px] font-black shadow-md ${
                      isLightTheme 
                        ? 'bg-[#8C7322] border-white text-white' 
                        : 'bg-[#D4AF37] border-black text-black'
                    }`}>
                      ✓
                    </div>
                  )}

                  {/* Badge Partenariat requis (cadenas - POINT 6) */}
                  {!isUnlocked && node.partnershipRequired && (
                    <div className={`absolute -top-1 -right-1 p-0.5 rounded-full border flex items-center justify-center shadow-md ${
                      isLightTheme ? 'bg-amber-600 border-white text-white' : 'bg-amber-700 border-black text-amber-200'
                    }`} title={node.partnerName ? `Partenariat requis : ${node.partnerName}` : "Partenariat requis"}>
                      <Lock className="w-2.5 h-2.5" />
                    </div>
                  )}

                  {/* Badge Bientôt disponible */}
                  {!isUnlocked && isComingSoon && !node.partnershipRequired && (
                    <div className={`absolute -top-1 -right-1 px-1 rounded-full border flex items-center justify-center text-[7px] font-mono font-bold shadow-md ${
                      isLightTheme ? 'bg-amber-700 border-white text-white' : 'bg-purple-800 border-black text-white'
                    }`}>
                      ⏳
                    </div>
                  )}

                  {/* Badge Verrou classique */}
                  {!isUnlocked && !isComingSoon && !node.partnershipRequired && !isAvailable && (
                    <div className={`absolute -top-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center text-[8px] shadow-md ${
                      isLightTheme 
                        ? 'bg-stone-300 border-stone-400 text-stone-600' 
                        : 'bg-purple-950 border-purple-800 text-purple-300'
                    }`}>
                      <Lock className="w-2.5 h-2.5" />
                    </div>
                  )}

                  {/* Symbole central */}
                  <div className="transition-transform group-hover:scale-110">
                    {renderSkillIcon(node, isSmallNode)}
                  </div>
                </div>

                {/* ÉTIQUETTE 1 LIGNE TRONQUÉE (POINT 4) AVEC DÉCALAGE ANTI-COLLISION */}
                <div 
                  className="pointer-events-none text-center"
                  style={{ marginTop: `${pos.labelOffsetY}px` }}
                >
                  <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shadow-sm max-w-[110px] block truncate ${
                    isCore
                      ? (isLightTheme ? 'bg-amber-100 border-[#8C7322] text-[#8C7322]' : 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]')
                      : isUnlocked
                      ? (isLightTheme ? 'bg-white border-[#8C7322]/30 text-[#171513]' : 'bg-purple-950/80 border-[#D4AF37]/40 text-amber-200')
                      : (isLightTheme ? 'bg-[#FFFDF8]/90 border-stone-200 text-stone-600' : 'bg-[#0E071A]/90 border-purple-900/40 text-purple-300/80')
                  }`}>
                    {truncatedName}
                  </span>
                </div>
              </div>
            );
          })}

          {/* BULLE FLOTTANTE AU TOUCHER / CLIC (POINT 4) */}
          {bubbleNode && (() => {
            const bPos = nodeCoordinates[bubbleNode.id] || { x: 0, y: 0 };
            const bStatus = RaphaelProgressService.evaluateSkillStatus(bubbleNode, progress);
            const bCore = bubbleNode.id === 'raphael_nexus' || bubbleNode.branch === 'core';
            const bUnlocked = bStatus === 'UNLOCKED' || bCore;
            const bAvailable = bStatus === 'AVAILABLE' && bubbleNode.enabled;
            const bCfg = BRANCH_CONFIG[bubbleNode.branch];
            const accentColor = bCfg ? (isLightTheme ? bCfg.strokeColorLight : bCfg.strokeColorDark) : '#D4AF37';

            return (
              <div
                className="absolute z-40 transform -translate-x-1/2 -translate-y-full mb-3 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
                style={{
                  left: `calc(50% + ${bPos.x}px)`,
                  top: `calc(50% + ${bPos.y - 20}px)`
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={`w-[260px] sm:w-[290px] rounded-2xl p-3.5 shadow-2xl border-2 backdrop-blur-xl space-y-2 text-left font-sans ${
                  isLightTheme 
                    ? 'bg-[#FFFDF8]/95 border-[#8C7322] text-[#171513]' 
                    : 'bg-[#100720]/95 border-[#D4AF37] text-white shadow-[0_0_30px_rgba(212,175,55,0.35)]'
                }`}>
                  {/* En-tête bulle */}
                  <div className="flex items-start justify-between gap-2 border-b pb-2" style={{ borderColor: `${accentColor}30` }}>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 rounded" style={{ backgroundColor: `${accentColor}25`, color: accentColor }}>
                          {bCfg?.shortLabel || 'Noyau'} • Rang {bubbleNode.rank || 0}
                        </span>
                        {bubbleNode.partnershipRequired && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> Partenaire
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-xs mt-1 uppercase tracking-tight">
                        {bubbleNode.name}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBubbleNode(null)}
                      className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-1 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Description complète */}
                  <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300 line-clamp-3">
                    {bubbleNode.description}
                  </p>

                  {/* Statut & Coût */}
                  <div className="flex items-center justify-between text-[10px] font-mono pt-1">
                    <span className="text-gray-500 dark:text-gray-400">
                      Harmonie Nv.{bubbleNode.requiredLevel}
                    </span>
                    <span className="font-bold" style={{ color: accentColor }}>
                      {bUnlocked ? 'Éveillé ✓' : (bubbleNode.requiredXp > 0 ? `${bubbleNode.requiredXp} XP` : 'Inclus')}
                    </span>
                  </div>

                  {/* Bouton d'action */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNode(bubbleNode);
                      setBubbleNode(null);
                    }}
                    className="w-full py-2 rounded-xl font-bold text-xs text-center flex items-center justify-center gap-1 transition cursor-pointer"
                    style={{ backgroundColor: accentColor, color: '#000000' }}
                  >
                    <span>Détails & Éveil</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })()}

        </div>
      </div>

      {/* MODAL SHEET DÉTAILLÉE DU NŒUD (LORS DE L'ÉVEIL / CONSULTATION COMPLÈTE) */}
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
                  type="button"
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
                    type="button"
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
