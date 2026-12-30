import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import {
  Crown,
  AlertOctagon,
  ShieldCheck,
  MessageSquare,
  MoreHorizontal,
  X,
  ArrowLeft,
  Eye,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  List,
  Compass,
  ArrowUpDown,
  LogOut,
  Activity,
  Rocket,
  Cpu,
  ShieldAlert,
  Music,
  Search
} from 'lucide-react';
import {
  FOUNDER_MODULES,
  FOUNDER_WHEEL_POLES,
  FounderPoleId,
  FounderModuleItem,
  getModulePoleId,
  sortFounderModules
} from './founderModules';
import { FounderTab } from './founderTypes';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { isSupremeFounder, useSupremeFounderClaim } from '../../config/founder';
import { isFounderOrCofounder } from '../../utils/publicIdentity';
import { useFounderBottomBarStyle } from '../../utils/founderNavStyle';

interface FounderModulesProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount: number;
  pendingModerationCount: number;
  pendingSentinelsCount: number;
  onBack?: () => void;
  onSignOut?: () => void;
}

function triggerLightHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  } catch {
    // Ignore if vibration API is blocked or unsupported
  }
}

export const FounderModulesNav: React.FC<FounderModulesProps> = ({
  activeTab,
  setActiveTab,
  onBack,
  onSignOut
}) => {
  const [bottomBarStyle] = useFounderBottomBarStyle();
  const isDockedBar = bottomBarStyle === 'docked';
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  // Loupe : recherche rapide dans « Tous les Modules » (nom, description, identifiant), sans tenir compte des accents.
  const [moduleSearchOpen, setModuleSearchOpen] = useState(false);
  const [moduleQuery, setModuleQuery] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  // La barre du bas se cache quand on descend dans la page et revient quand on remonte (comme la barre de l'appli)
  const [scrollHidden, setScrollHidden] = useState(false);
  useEffect(() => {
    const lastTop = new WeakMap<EventTarget, number>();
    const onScroll = (e: Event) => {
      const t = e.target as any;
      const isDoc = t === document || t === document.documentElement || t === document.body;
      const el: HTMLElement | null = isDoc ? null : (t as HTMLElement);
      if (el && (el.clientHeight < window.innerHeight * 0.4 || el.scrollHeight - el.clientHeight < 120)) return;
      const top = el ? el.scrollTop : (window.scrollY || document.documentElement.scrollTop || 0);
      const key: EventTarget = el || document;
      const prev = lastTop.get(key) ?? top;
      const delta = top - prev;
      if (top <= 24) { setScrollHidden(false); lastTop.set(key, top); return; }
      if (delta > 10) { setScrollHidden(true); lastTop.set(key, top); }
      else if (delta < -10) { setScrollHidden(false); lastTop.set(key, top); }
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true } as any);
  }, []);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'governance' | 'security' | 'territory' | 'support' | 'finance'>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'alpha'>('priority');

  // Interrupteur « Liste / Roue » (la vue Liste reste la vue par défaut et intacte)
  const [drawerViewMode, setDrawerViewMode] = useState<'list' | 'wheel'>('list');
  const [wheelPoleIndex, setWheelPoleIndex] = useState<number>(0);
  const [wheelAngle, setWheelAngle] = useState<number>(0);
  const [isDraggingWheel, setIsDraggingWheel] = useState<boolean>(false);

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const dragStartAngleRef = useRef<number>(0);
  const wheelBaseAngleRef = useRef<number>(0);
  const lastStepIndexRef = useRef<number>(0);
  const poleModulesListRef = useRef<HTMLDivElement | null>(null);

  const { counts } = useFounderPendingCounts();

  // Vérification Fondateur (UID / email / custom claim)
  let authUser: any = null;
  let authFirebaseUser: any = null;
  try {
    const authCtx = useAuth();
    authUser = authCtx?.user;
    authFirebaseUser = authCtx?.firebaseUser;
  } catch {
    // Safe fallback when rendered in unit tests outside AuthProvider
  }
  const hasSupremeClaim = useSupremeFounderClaim();

  // useModuleRegistry ne plante jamais hors fournisseur (il renvoie un registre par défaut) : pas de try/catch autour d'un hook.
  const registryCtx: ReturnType<typeof useModuleRegistry> | null = useModuleRegistry();

  const isFounderVerified = useMemo(() => {
    if (hasSupremeClaim) return true;
    if (authFirebaseUser && (isSupremeFounder(authFirebaseUser) || isFounderOrCofounder(authFirebaseUser))) return true;
    if (authUser && (isSupremeFounder(authUser) || isFounderOrCofounder(authUser))) return true;
    if (registryCtx?.isSuperFounder) return true;
    // Dans l'environnement de test ou derrière FounderGate déjà authentifié
    return !authUser && !authFirebaseUser;
  }, [hasSupremeClaim, authFirebaseUser, authUser, registryCtx?.isSuperFounder]);

  const getBadgeCount = useCallback((key?: string): number => {
    if (!counts) return 0;
    if (key === 'critical' || key === 'emergency') return counts.emergency || 0;
    if (key === 'moderation') return counts.moderation || 0;
    if (key === 'sentinels') return counts.sentinels || 0;
    if (key === 'finance') return counts.finance || 0;
    if (key === 'services') return counts.services || 0;
    if (key === 'feedback' || key === 'support') return counts.feedback || 0;
    if (key === 'business') return counts.business || 0;
    return 0;
  }, [counts]);

  // Récupère l'état réel du module depuis le registre (Actif, Bientôt, Caché, Maintenance) sans rien dupliquer
  const getModuleStateBadge = useCallback((item: FounderModuleItem): { label: string; className: string } => {
    const mod = item.registryModuleId && registryCtx ? registryCtx.getModule(item.registryModuleId) : undefined;
    if (!mod) {
      return {
        label: 'Actif',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
      };
    }
    if (mod.status === 'HIDDEN' || mod.isCitizenVisible === false) {
      return {
        label: 'Caché',
        className: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30'
      };
    }
    if (mod.status === 'COMING_SOON') {
      return {
        label: 'Bientôt',
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
      };
    }
    if (mod.status === 'MAINTENANCE') {
      return {
        label: 'Maintenance',
        className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30'
      };
    }
    return {
      label: 'Actif',
      className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
    };
  }, [registryCtx]);

  const sortedAllModules = useMemo(
    () => sortFounderModules(FOUNDER_MODULES, sortBy),
    [sortBy]
  );

  const filteredModules = useMemo(() => {
    const fold = (t: string) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = fold(moduleQuery.trim());
    return sortedAllModules.filter(item => {
      if (q && !fold(`${item.label} ${item.desc} ${item.id}`).includes(q)) return false;
      if (selectedCategory === 'all') return true;
      return getModulePoleId(item) === selectedCategory;
    });
  }, [sortedAllModules, selectedCategory, moduleQuery]);

  // Liste classée par familles (pôles) quand « Tous » est choisi ; un seul bloc sans titre pour un filtre précis.
  const drawerGroups = useMemo(() => {
    if (selectedCategory !== 'all') {
      return [{ key: 'filtered', title: '', emoji: '', items: filteredModules }];
    }
    const groups = FOUNDER_WHEEL_POLES.map((pole) => ({
      key: String(pole.id),
      title: pole.shortLabel,
      emoji: pole.emoji,
      items: filteredModules.filter((m) => getModulePoleId(m) === pole.id)
    })).filter((g) => g.items.length > 0);
    const placed = new Set(groups.flatMap((g) => g.items.map((m) => m.id)));
    const rest = filteredModules.filter((m) => !placed.has(m.id));
    if (rest.length > 0) groups.push({ key: 'autres', title: 'Autres', emoji: '📁', items: rest });
    return groups;
  }, [filteredModules, selectedCategory]);

  // Pôle sélectionné sur la roue
  const activeWheelPole = FOUNDER_WHEEL_POLES[wheelPoleIndex] || FOUNDER_WHEEL_POLES[0];

  const wheelPoleModules = useMemo(() => {
    return sortedAllModules.filter(item => getModulePoleId(item) === activeWheelPole.id);
  }, [sortedAllModules, activeWheelPole.id]);

  const getPolePendingTotal = useCallback((poleId: FounderPoleId): number => {
    return FOUNDER_MODULES
      .filter(m => getModulePoleId(m) === poleId)
      .reduce((sum, m) => sum + getBadgeCount(m.badgeKey), 0);
  }, [getBadgeCount]);

  // Rotation d'un cran vers un pôle précis
  const selectWheelPoleByIndex = useCallback((nextIdx: number) => {
    const count = FOUNDER_WHEEL_POLES.length;
    const normalized = ((nextIdx % count) + count) % count;
    const stepDeg = 360 / count;
    setWheelPoleIndex(normalized);
    setWheelAngle(-normalized * stepDeg);
    lastStepIndexRef.current = normalized;
    triggerLightHaptic();
  }, []);

  const handleStepPole = useCallback((delta: number) => {
    selectWheelPoleByIndex(wheelPoleIndex + delta);
  }, [wheelPoleIndex, selectWheelPoleByIndex]);

  // Calcul de l'angle du pointeur (en degrés) par rapport au centre de la roue
  const computePointerAngleDeg = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Si l'utilisateur clique sur un bouton de pôle direct ou le centre, laisser le onClick agir
    if ((e.target as HTMLElement).closest('[data-wheel-node="true"]')) {
      return;
    }
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsDraggingWheel(true);
    dragStartAngleRef.current = computePointerAngleDeg(e.clientX, e.clientY);
    wheelBaseAngleRef.current = wheelAngle;
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingWheel) return;
    e.stopPropagation();
    const currentPointerDeg = computePointerAngleDeg(e.clientX, e.clientY);
    let delta = currentPointerDeg - dragStartAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    const nextAngle = wheelBaseAngleRef.current + delta;
    setWheelAngle(nextAngle);

    const count = FOUNDER_WHEEL_POLES.length;
    const stepDeg = 360 / count; // 72°
    const rawIndex = Math.round(-nextAngle / stepDeg);
    const normalizedIndex = ((rawIndex % count) + count) % count;

    if (normalizedIndex !== lastStepIndexRef.current) {
      lastStepIndexRef.current = normalizedIndex;
      setWheelPoleIndex(normalizedIndex);
      triggerLightHaptic();
    }
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingWheel) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setIsDraggingWheel(false);
    // Aimantation douce sur le cran du pôle sélectionné
    const count = FOUNDER_WHEEL_POLES.length;
    const stepDeg = 360 / count;
    setWheelAngle(-wheelPoleIndex * stepDeg);
  };

  return (
    <>
      {/* MOBILE HORIZONTALLY SCROLLABLE TAB BAR (< md) — LISTE DIRECTE DE TOUS LES MODULES EN HAUT */}
      <div
        data-testid="founder-mobile-tabbar"
        role="tablist"
        aria-label="Navigation rapide Centre Fondateur"
        className="md:hidden w-full bg-[#FAF7F0] dark:bg-[#060911] border-b border-[#E5E0D5] dark:border-[#D4AF37]/30 px-2.5 py-1.5 shrink-0 flex items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x no-scrollbar whitespace-nowrap transition-colors shadow-[0_6px_18px_-8px_rgba(0,0,0,0.45)]"
      >
        {/* 1. Sélecteur complet (Liste / Roue) */}
        <button
          type="button"
          role="tab"
          aria-selected={isPlusMenuOpen}
          data-testid="founder-modules-drawer-tab"
          onClick={() => setIsPlusMenuOpen(true)}
          className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-mono font-extrabold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all border shadow-sm ${
            isPlusMenuOpen
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061]'
              : 'bg-white dark:bg-[#101624] border-[#D4AF37]/45 text-[#8A6A12] dark:text-[#D4AF37]'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Modules</span>
        </button>

        {/* 2. Pôles */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'poles'}
          data-testid="founder-poles-tab"
          onClick={() => setActiveTab(activeTab === 'poles' ? 'overview' : 'poles')}
          className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-mono font-bold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all border shadow-sm ${
            activeTab === 'poles'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold'
              : 'bg-white dark:bg-[#101624] border-[#D4AF37]/35 text-[#8A6A12] dark:text-[#D4AF37]'
          }`}
        >
          {activeTab === 'poles' ? (
            <>
              <ArrowLeft className="w-3.5 h-3.5 text-black shrink-0" />
              <span>Accueil</span>
            </>
          ) : (
            <span>Pôles</span>
          )}
        </button>

        {/* 3. Œil de Dieu */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gods-eye'}
          data-testid="founder-godseye-tab"
          onClick={() => setActiveTab('gods-eye')}
          className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-mono font-bold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all border shadow-sm ${
            activeTab === 'gods-eye'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold'
              : 'bg-white dark:bg-[#101624] border-[#D4AF37]/35 text-[#8A6A12] dark:text-[#D4AF37]'
          }`}
        >
          <Eye className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'gods-eye' ? 'text-black' : 'text-[#8A6A12] dark:text-[#D4AF37]'}`} />
          <span>Œil de Dieu</span>
        </button>

        {/* 4. Tous les modules listés en boutons scrollables (accès direct en un geste dès l'accueil) */}
        {sortedAllModules.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id && !isPlusMenuOpen;
          const badgeCount = getBadgeCount(tab.badgeKey);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={isActive ? 'founder-active-module-tab' : `founder-top-tab-${tab.id}`}
              onClick={() => {
                setActiveTab(tab.id);
                setIsPlusMenuOpen(false);
              }}
              className={`min-h-[34px] px-2.5 py-1 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer border active:scale-95 shadow-sm ${
                isActive
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-[0_6px_16px_-4px_rgba(212,175,55,0.5)]'
                  : 'bg-white dark:bg-[#101624] text-[#171513] dark:text-gray-200 border-[#E5E0D5] dark:border-[#D4AF37]/20 hover:border-[#D4AF37]'
              }`}
            >
              <Icon
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: isActive ? '#000000' : tab.colorHex }}
              />
              <span>{tab.label}</span>
              {Boolean(badgeCount > 0) && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono shrink-0 ${
                    isActive ? 'bg-black text-[#D4AF37]' : 'bg-red-500 text-white shadow-sm'
                  }`}
                >
                  {formatPendingBadge(badgeCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TABLET / COMPACT DESKTOP HORIZONTALLY SCROLLABLE MODULE BAR (md+) — RESPECTS LIGHT & DARK THEMES */}
      <div
        data-testid="founder-md-tabbar"
        className="hidden md:flex w-full bg-[#FAF7F0] dark:bg-[#060911] border-b border-[#E5E0D5] dark:border-[#D4AF37]/35 px-3 py-1.5 shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap transition-colors"
      >
        {/* Bouton « Trois points / Modules (Liste & Roue) » aussi disponible sur tablette/PC */}
        <button
          type="button"
          onClick={() => setIsPlusMenuOpen(true)}
          className={`min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer border ${
            isPlusMenuOpen
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-xs'
              : 'bg-white dark:bg-[#101624] text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/40 hover:border-[#D4AF37]'
          }`}
          title="Ouvrir le sélecteur de modules (Liste / Volant Roue)"
        >
          <MoreHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Modules</span>
        </button>

        {activeTab === 'poles' ? (
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-black bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)] flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-black shrink-0" />
            <span>Accueil</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('poles')}
            className="min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37] hover:border-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer bg-white dark:bg-[#101624]"
          >
            <span>🧭 Pôles</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('gods-eye')}
          className={`min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer border ${
            activeTab === 'gods-eye'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-[0_0_12px_rgba(212,175,55,0.35)]'
              : 'text-[#8A6A12] dark:text-[#D4AF37] hover:border-[#D4AF37] border-[#D4AF37]/40 bg-white dark:bg-[#101624]'
          }`}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>Œil de Dieu</span>
        </button>

        {/* TRI INTELLIGENT (Priorité / A-Z) */}
        <button
          type="button"
          onClick={() => setSortBy(prev => (prev === 'priority' ? 'alpha' : 'priority'))}
          className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap bg-white dark:bg-[#101624] text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 hover:border-[#D4AF37]"
          title="Changer l'ordre de classement des modules (Importance vs Alphabétique A-Z)"
        >
          <ArrowUpDown className="w-3 h-3" />
          <span>{sortBy === 'priority' ? 'Tri : Priorité' : 'Tri : A → Z'}</span>
        </button>

        {/* CATEGORY FILTER CHIPS */}
        <div className="flex items-center gap-1 py-0.5 border-r border-[#D4AF37]/25 pr-2 mr-1 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#57524D] dark:text-gray-300 hover:text-black dark:hover:text-white bg-white dark:bg-[#101624] border border-[#E5E0D5] dark:border-white/10'
            }`}
          >
            Tous ({FOUNDER_MODULES.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('governance')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'governance'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#8A6A12] dark:text-[#D4AF37] hover:text-black dark:hover:text-white bg-white dark:bg-[#101624] border border-[#D4AF37]/30'
            }`}
          >
            <span>🏛️</span>
            <span>Gouvernance</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('security')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'security'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#57524D] dark:text-gray-300 hover:text-black dark:hover:text-white bg-white dark:bg-[#101624] border border-[#E5E0D5] dark:border-white/10'
            }`}
          >
            <span>🛡️</span>
            <span>Sécurité</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('territory')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'territory'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#57524D] dark:text-gray-300 hover:text-black dark:hover:text-white bg-white dark:bg-[#101624] border border-[#E5E0D5] dark:border-white/10'
            }`}
          >
            <span>🗺️</span>
            <span>Territoire</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('support')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'support'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#57524D] dark:text-gray-300 hover:text-black dark:hover:text-white bg-white dark:bg-[#101624] border border-[#E5E0D5] dark:border-white/10'
            }`}
          >
            <span>💬</span>
            <span>Support</span>
          </button>
        </div>

        {filteredModules.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badgeCount = getBadgeCount(tab.badgeKey);

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[36px] py-1 px-2.5 sm:px-3 rounded-lg font-mono text-xs font-extrabold transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 relative cursor-pointer border ${
                isActive 
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)]' 
                  : 'text-[#171513] dark:text-gray-200 hover:text-[#8A6A12] dark:hover:text-white bg-white dark:bg-[#101624] border-[#E5E0D5] dark:border-[#D4AF37]/20 hover:border-[#D4AF37]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-black' : ''}`} style={{ color: isActive ? '#000000' : tab.colorHex }} />
              <span>{tab.label}</span>
              {Boolean(badgeCount > 0) && (
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono shrink-0 ${
                  isActive ? 'bg-black text-[#D4AF37]' : 'bg-red-500 text-white shadow-sm'
                }`}>
                  {formatPendingBadge(badgeCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (< md) : COLLÉE FINE PAR DÉFAUT (OPTION FLOTTANTE DANS LES PARAMÈTRES) */}
      <div
        data-testid="founder-bottom-nav"
        data-founder-bar-style={bottomBarStyle}
        style={scrollHidden && !isPlusMenuOpen ? { transform: 'translateY(120%)', transition: 'transform 250ms ease', pointerEvents: 'none' } : { transform: 'translateY(0)', transition: 'transform 250ms ease' }}
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 flex flex-col items-center touch-pan-x overscroll-x-contain transition-all duration-200 ${
          isDockedBar ? 'pb-0' : isCollapsed ? 'pb-3' : 'pb-1.5'
        }`}
      >
        <nav
          aria-label="Barre inférieure Centre Fondateur"
          className={
            isDockedBar
              ? 'w-full bg-white/95 dark:bg-[#06080E]/95 backdrop-blur-xl border-t border-[#E5E0D5] dark:border-[#D4AF37]/25 px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] shadow-[0_-6px_22px_rgba(0,0,0,0.45)] flex items-center gap-1 overflow-x-auto overscroll-x-contain touch-pan-x no-scrollbar whitespace-nowrap'
              : `w-[calc(100%-0.5rem)] max-w-xl bg-white/95 dark:bg-[#080B12]/95 backdrop-blur-xl border border-[#E5E0D5] dark:border-[#D4AF37]/35 rounded-full py-1 px-2.5 shadow-[0_14px_45px_rgba(0,0,0,0.85)] transition-all duration-200 overflow-x-auto overscroll-x-contain touch-pan-x no-scrollbar whitespace-nowrap ${
                  isCollapsed ? 'hidden' : 'flex items-center gap-1 h-[60px]'
                }`
          }
        >
          {(
            [
              { id: 'overview', label: 'Vue', icon: Crown },
              { id: 'emergency', label: 'Incidents', icon: AlertOctagon, badgeKey: 'critical' },
              { id: 'command', label: 'Direct', icon: Activity },
              { id: 'deployment', label: 'Déploiement', icon: Rocket },
              { id: 'engine', label: 'IA', icon: Cpu },
              { id: 'sentinels', label: 'Sentinelles', icon: ShieldCheck, badgeKey: 'sentinels' },
              { id: 'moderation', label: 'Modération', icon: ShieldAlert, badgeKey: 'moderation' },
              { id: 'support', label: 'Support', icon: MessageSquare, badgeKey: 'feedback' },
              { id: 'audio-studio', label: 'Audio', icon: Music }
            ] as Array<{ id: FounderTab; label: string; icon: React.ComponentType<{ className?: string }>; badgeKey?: string }>
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && !isPlusMenuOpen;
            const bCount = getBadgeCount(item.badgeKey);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setIsPlusMenuOpen(false);
                }}
                className={`relative shrink-0 flex items-center gap-1 rounded-lg font-mono font-bold transition-all cursor-pointer active:scale-95 ${
                  isDockedBar ? 'h-10 px-3 text-[12px]' : 'h-11 px-3.5 text-[12px]'
                } ${
                  isActive
                    ? 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/50 font-extrabold'
                    : 'text-[#57524D] dark:text-gray-300 border border-transparent hover:text-[#171513] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {Boolean(bCount > 0) && (
                  <span className="px-1 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-500 text-white leading-none">
                    {formatPendingBadge(bCount)}
                  </span>
                )}
              </button>
            );
          })}

          {/* Plus (« Trois points » : accès complet aux modules + Vue roue) */}
          <button
            type="button"
            onClick={() => setIsPlusMenuOpen(!isPlusMenuOpen)}
            className={`shrink-0 flex items-center gap-1 rounded-lg font-mono font-bold transition-all cursor-pointer active:scale-95 ${
              isDockedBar ? 'h-10 px-3 text-[12px]' : 'h-11 px-3.5 text-[12px]'
            } ${
              isPlusMenuOpen
                ? 'bg-[#D4AF37] text-black border border-[#D4AF37]'
                : 'text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30'
            }`}
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" />
            <span>Plus</span>
          </button>

          {/* Bouton Se déconnecter à la fin de la barre */}
          {onSignOut && (
            <button
              type="button"
              data-testid="founder-bottom-signout-btn"
              onClick={onSignOut}
              className={`shrink-0 flex items-center gap-1 rounded-lg font-mono font-bold transition-all cursor-pointer active:scale-95 border border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300 ml-1 ${
                isDockedBar ? 'h-10 px-3 text-[12px]' : 'h-11 px-3.5 text-[12px]'
              }`}
              aria-label="Se déconnecter"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Déconnexion</span>
            </button>
          )}
        </nav>

        {/* Bouton replier/déplier affiché uniquement si le mode flottant est choisi dans les Paramètres */}
        {!isDockedBar && (
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1.5 rounded-full bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center shadow-lg active:scale-95 transition-all mt-1 cursor-pointer"
            title={isCollapsed ? 'Déplier la barre de navigation' : 'Replier la barre de navigation'}
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* SECTION DES MODULES (MENU « TROIS POINTS » : INTERRUPTEUR « LISTE / ROUE ») */}
      {isPlusMenuOpen && (
        <div
          data-testid="founder-modules-drawer-modal"
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-lg flex flex-col justify-end md:items-center md:justify-center md:p-4 animate-in fade-in"
        >
          <div
            onClick={() => setIsPlusMenuOpen(false)}
            className="flex-1 w-full md:fixed md:inset-0"
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full md:max-w-2xl bg-[#FAF7F0] dark:bg-[#0C0F17] border-t-2 md:border-2 border-[#D4AF37] rounded-t-3xl md:rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-[0_-20px_65px_rgba(0,0,0,0.92)] md:shadow-[0_26px_90px_rgba(0,0,0,0.96)] animate-in slide-in-from-bottom duration-200 max-h-[90vh] flex flex-col text-[#171513] dark:text-white"
          >
            {/* En-tête du menu des modules + Interrupteur « Liste / Roue » réservé au Fondateur */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DCD2] dark:border-gray-800 pb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black font-serif text-[#171513] dark:text-white uppercase truncate">
                    THE THRONE — Tous les Modules ({FOUNDER_MODULES.length})
                  </h3>
                  <p className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                    Classés par {sortBy === 'priority' ? 'ordre de priorité opérationnelle' : 'ordre alphabétique A → Z'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {/* Interrupteur « Liste / Roue » réservé au Fondateur */}
                {isFounderVerified && (
                  <div
                    role="group"
                    aria-label="Mode d'affichage des modules"
                    data-testid="founder-view-mode-switch"
                    className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-gray-900 border border-[#D4AF37]/40 shadow-2xs"
                  >
                    <button
                      type="button"
                      data-testid="founder-mode-list-btn"
                      onClick={() => setDrawerViewMode('list')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-extrabold flex items-center gap-1 transition-all cursor-pointer ${
                        drawerViewMode === 'list'
                          ? 'bg-[#D4AF37] text-black shadow-2xs'
                          : 'text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
                      }`}
                    >
                      <List className="w-3 h-3" />
                      <span>Liste</span>
                    </button>
                    <button
                      type="button"
                      data-testid="founder-mode-wheel-btn"
                      onClick={() => setDrawerViewMode('wheel')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-extrabold flex items-center gap-1 transition-all cursor-pointer ${
                        drawerViewMode === 'wheel'
                          ? 'bg-[#D4AF37] text-black shadow-2xs'
                          : 'text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
                      }`}
                    >
                      <Compass className="w-3 h-3" />
                      <span>Vue roue</span>
                    </button>
                  </div>
                )}

                {/* Loupe : recherche rapide d'un module */}
                <button
                  type="button"
                  onClick={() => { setModuleSearchOpen((o) => { if (o) setModuleQuery(''); return !o; }); }}
                  data-testid="founder-modules-search-btn"
                  aria-label="Chercher un module"
                  aria-pressed={moduleSearchOpen}
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${moduleSearchOpen ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'bg-white dark:bg-gray-900 border-[#E2DCD2] dark:border-gray-800 text-[#8A6A12] dark:text-[#D4AF37]'}`}
                >
                  <Search className="w-4 h-4" />
                </button>

                {/* Bouton Tri rapide Priorité / A-Z */}
                <button
                  type="button"
                  onClick={() => setSortBy(prev => (prev === 'priority' ? 'alpha' : 'priority'))}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2DCD2] dark:border-gray-800 text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-1 hover:border-[#D4AF37] transition-all cursor-pointer"
                  title="Basculer entre le tri par importance et le tri de A à Z"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>{sortBy === 'priority' ? 'Priorité' : 'A–Z'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlusMenuOpen(false)}
                  className="p-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2DCD2] dark:border-gray-800 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white cursor-pointer"
                  title="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* =================================================================== */}
            {/* MODE 1 (PAR DÉFAUT) : VUE LISTE CLASSIQUE INTACTE                   */}
            {/* =================================================================== */}
            {drawerViewMode === 'list' && (
              <>
                {moduleSearchOpen && (
                  <div className="relative shrink-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37] pointer-events-none" />
                    <input
                      type="search"
                      autoFocus
                      value={moduleQuery}
                      onChange={(e) => setModuleQuery(e.target.value)}
                      placeholder="Chercher un module… (ex : pharmacie, finance)"
                      data-testid="founder-modules-search-input"
                      className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-gray-900 text-[#171513] dark:text-white text-sm outline-none focus:border-[#D4AF37]"
                    />
                    {moduleQuery && (
                      <button type="button" onClick={() => setModuleQuery('')} aria-label="Effacer la recherche" className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#57524D] dark:text-gray-400 cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
                {moduleQuery.trim() && filteredModules.length === 0 && (
                  <p className="text-sm text-[#57524D] dark:text-gray-400 px-1 shrink-0" data-testid="founder-modules-search-empty">Aucun module ne correspond à « {moduleQuery.trim()} ».</p>
                )}

                {/* Category Filter Chips for Drawer */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all cursor-pointer border ${
                      selectedCategory === 'all'
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                        : 'bg-white dark:bg-gray-800/80 text-[#57524D] dark:text-gray-300 border-[#E2DCD2] dark:border-gray-700'
                    }`}
                  >
                    Tous ({FOUNDER_MODULES.length})
                  </button>
                  {FOUNDER_WHEEL_POLES.map((pole) => (
                    <button
                      key={pole.id}
                      type="button"
                      onClick={() => setSelectedCategory(pole.id)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all flex items-center gap-1 cursor-pointer border ${
                        selectedCategory === pole.id
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                          : 'bg-white dark:bg-gray-800/80 text-[#57524D] dark:text-gray-300 border-[#E2DCD2] dark:border-gray-700'
                      }`}
                    >
                      <span>{pole.emoji}</span>
                      <span>{pole.shortLabel}</span>
                    </button>
                  ))}
                </div>

                <div className="space-y-4 overflow-y-auto pr-1 flex-1 min-h-0" data-testid="founder-modules-grouped">
                  {drawerGroups.map((group) => (
                  <section key={group.key} data-testid={`founder-modules-group-${group.key}`} className="space-y-2">
                    {group.title && (
                      <h4 className="sticky top-0 z-10 flex items-center gap-2 px-1 py-1.5 text-[12px] font-black font-mono uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37] bg-[#FAF7F0] dark:bg-[#0C0F17] border-b border-[#D4AF37]/30">
                        <span>{group.emoji}</span>
                        <span>{group.title}</span>
                        <span className="ml-auto text-[11px] font-bold text-[#57524D] dark:text-gray-400">{group.items.length}</span>
                      </h4>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {group.items.map((item) => {
                    const idx = filteredModules.indexOf(item);
                    const Icon = item.icon;
                    const isItemActive = activeTab === item.id;
                    const badgeCount = getBadgeCount(item.badgeKey);
                    const stateBadge = getModuleStateBadge(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setIsPlusMenuOpen(false);
                        }}
                        className={`p-3 rounded-2xl border text-left space-y-1.5 transition-all min-h-[64px] overflow-hidden min-w-0 cursor-pointer shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)] light:shadow-[0_10px_22px_-10px_rgba(23,21,19,0.16)] ${
                          isItemActive
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#171513] dark:text-white shadow-[0_12px_28px_-8px_rgba(212,175,55,0.45)]'
                            : 'bg-white dark:bg-gray-900/90 border-[#E2DCD2] dark:border-gray-800 text-[#171513] dark:text-gray-200 hover:border-[#D4AF37]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon className="w-4 h-4 shrink-0" style={{ color: item.colorHex }} />
                            <span className="font-extrabold text-xs leading-tight truncate">{item.label}</span>
                          </div>
                          {Boolean(badgeCount > 0) ? (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-500 text-white shadow-sm shrink-0">
                              {formatPendingBadge(badgeCount)}
                            </span>
                          ) : (
                            <span className="text-[9px] font-mono text-[#8A6A12] dark:text-[#D4AF37]/80 font-bold shrink-0">
                              #{idx + 1}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col gap-1 pt-0.5 min-w-0">
                          <span className="text-[11px] leading-snug text-[#57524D] dark:text-gray-400 block font-mono line-clamp-2 break-words min-w-0">{item.desc}</span>
                          <span className={`self-start text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase border shrink-0 ${stateBadge.className}`}>
                            {stateBadge.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                    </div>
                  </section>
                  ))}
                </div>
              </>
            )}

            {/* =================================================================== */}
            {/* MODE 2 : VUE ROUE (VOLANT ROTATIF TACTILE & SOURIS + BOUTONS)       */}
            {/* =================================================================== */}
            {drawerViewMode === 'wheel' && isFounderVerified && (
              <div
                data-testid="founder-wheel-view"
                className="flex flex-col space-y-3 overflow-y-auto pr-1 flex-1 min-h-0"
              >
                {/* Zone du Volant Rotatif (touch-action: none uniquement sur la roue) */}
                <div className="flex flex-col items-center justify-center bg-white dark:bg-[#080B12] border border-[#E2DCD2] dark:border-gray-800 rounded-2xl p-3 sm:p-4 shrink-0">
                  <div className="w-full flex items-center justify-between gap-2 mb-1">
                    <button
                      type="button"
                      data-testid="founder-wheel-prev-btn"
                      onClick={() => handleStepPole(-1)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#D4AF37]/40 hover:border-[#D4AF37] text-xs font-mono font-bold text-[#171513] dark:text-[#D4AF37] flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                      aria-label="Pôle précédent"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Précédent</span>
                    </button>

                    <div className="text-center">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37] font-bold block">
                        Volant des Pôles ({wheelPoleIndex + 1}/{FOUNDER_WHEEL_POLES.length})
                      </span>
                      <span className="text-[10px] text-[#57524D] dark:text-gray-400">
                        Tournez la roue au doigt ou à la souris
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="founder-wheel-next-btn"
                      onClick={() => handleStepPole(1)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#D4AF37]/40 hover:border-[#D4AF37] text-xs font-mono font-bold text-[#171513] dark:text-[#D4AF37] flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                      aria-label="Pôle suivant"
                    >
                      <span>Suivant</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Repère fixe à 12h (Flèche d'or) */}
                  <div className="flex flex-col items-center -mb-1.5 z-20 pointer-events-none">
                    <div className="w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[9px] border-t-[#D4AF37] drop-shadow" />
                  </div>

                  {/* Roue / Volant rotatif */}
                  <div
                    ref={wheelRef}
                    data-testid="founder-interactive-wheel"
                    onPointerDown={handleWheelPointerDown}
                    onPointerMove={handleWheelPointerMove}
                    onPointerUp={handleWheelPointerUp}
                    onPointerCancel={handleWheelPointerUp}
                    style={{ touchAction: 'none' }}
                    className={`relative w-56 h-56 sm:w-64 sm:h-64 rounded-full select-none flex items-center justify-center ${
                      isDraggingWheel ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                  >
                    {/* Couronne extérieure du volant qui tourne */}
                    <div
                      style={{
                        transform: `rotate(${wheelAngle}deg)`,
                        transition: isDraggingWheel ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
                      }}
                      className="absolute inset-0 rounded-full border-[10px] border-[#E5E0D5] dark:border-[#161F33] bg-gradient-to-br from-[#FAF7F0] via-white to-[#EFEAE1] dark:from-[#0E1422] dark:via-[#090D16] dark:to-[#12192B] shadow-[inset_0_0_24px_rgba(212,175,55,0.18)]"
                    >
                      {/* Rayons décoratifs du volant (3 branches) */}
                      <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute left-1/2 top-3 bottom-3 w-[2px] -translate-x-1/2 bg-[#D4AF37]/25" />
                        <div className="absolute top-1/2 left-3 right-3 h-[2px] -translate-y-1/2 bg-[#D4AF37]/25" />
                      </div>

                      {/* Les 5 pôles disposés en cercle sur la couronne */}
                      {FOUNDER_WHEEL_POLES.map((pole, idx) => {
                        const count = FOUNDER_WHEEL_POLES.length;
                        const angleDeg = idx * (360 / count) - 90; // 0 = 12h (-90°)
                        const angleRad = (angleDeg * Math.PI) / 180;
                        const radiusPct = 36; // distance du centre en %
                        const leftPct = 50 + radiusPct * Math.cos(angleRad);
                        const topPct = 50 + radiusPct * Math.sin(angleRad);
                        const isSelected = idx === wheelPoleIndex;
                        const polePending = getPolePendingTotal(pole.id);

                        return (
                          <button
                            key={pole.id}
                            type="button"
                            data-wheel-node="true"
                            data-testid={`founder-wheel-pole-${pole.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              selectWheelPoleByIndex(idx);
                            }}
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              transform: `translate(-50%, -50%) rotate(${-wheelAngle}deg)`
                            }}
                            className={`absolute w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border flex flex-col items-center justify-center p-1 transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-gradient-to-br from-[#D4AF37] to-[#F5D061] text-black border-white shadow-[0_0_16px_rgba(212,175,55,0.6)] scale-110 z-10 font-black'
                                : 'bg-white/95 dark:bg-[#101624]/95 text-[#171513] dark:text-gray-200 border-[#D4AF37]/40 hover:border-[#D4AF37]'
                            }`}
                          >
                            <span className="text-base leading-none">{pole.emoji}</span>
                            <span className="text-[8px] font-mono font-extrabold tracking-tight leading-tight text-center truncate w-full mt-0.5">
                              {pole.shortLabel}
                            </span>
                            {polePending > 0 && (
                              <span className="absolute -top-1 -right-1 px-1 rounded-full bg-red-600 text-white text-[8px] font-mono font-black">
                                {formatPendingBadge(polePending)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Moyeu central du volant : toucher le pôle sélectionné fait défiler/focus la liste juste en dessous */}
                    <button
                      type="button"
                      data-wheel-node="true"
                      data-testid="founder-wheel-center-hub"
                      onClick={() => {
                        triggerLightHaptic();
                        poleModulesListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }}
                      className="relative z-20 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white dark:bg-[#0B0F19] border-2 border-[#D4AF37] shadow-lg flex flex-col items-center justify-center p-2 text-center cursor-pointer active:scale-95 transition-transform"
                      title="Toucher pour voir les modules de ce pôle"
                    >
                      <span className="text-xl leading-none">{activeWheelPole.emoji}</span>
                      <span className="text-[10px] font-serif font-black text-[#171513] dark:text-white leading-tight mt-1 line-clamp-2">
                        {activeWheelPole.shortLabel}
                      </span>
                      <span className="text-[9px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] mt-0.5">
                        {wheelPoleModules.length} modules
                      </span>
                    </button>
                  </div>
                </div>

                {/* Liste des modules du pôle sélectionné juste en dessous */}
                <div ref={poleModulesListRef} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <h4 className="text-xs font-black font-mono uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-1.5">
                        <span>{activeWheelPole.emoji}</span>
                        <span>{activeWheelPole.label}</span>
                        <span>({wheelPoleModules.length})</span>
                      </h4>
                      <p className="text-[10px] text-[#57524D] dark:text-gray-400">
                        {activeWheelPole.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {wheelPoleModules.map((item) => {
                      const Icon = item.icon;
                      const isItemActive = activeTab === item.id;
                      const badgeCount = getBadgeCount(item.badgeKey);
                      const stateBadge = getModuleStateBadge(item);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`founder-wheel-module-${item.id}`}
                          onClick={() => {
                            setActiveTab(item.id);
                            setIsPlusMenuOpen(false);
                          }}
                          className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-all min-h-[60px] cursor-pointer ${
                            isItemActive
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#171513] dark:text-white shadow-sm'
                              : 'bg-white dark:bg-gray-900/80 border-[#E2DCD2] dark:border-gray-800 text-[#171513] dark:text-gray-200 hover:border-[#D4AF37]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className="w-9 h-9 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E2DCD2] dark:border-gray-800 flex items-center justify-center shrink-0"
                              style={{ color: item.colorHex }}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-extrabold text-xs truncate">{item.label}</span>
                                {Boolean(badgeCount > 0) && (
                                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-500 text-white shrink-0">
                                    {formatPendingBadge(badgeCount)}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-[#57524D] dark:text-gray-400 font-mono truncate mt-0.5">
                                {item.desc}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded uppercase border ${stateBadge.className}`}>
                              {stateBadge.label}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Large full-width gold Back Button inside Plus modules drawer */}
            <div className="pt-2 border-t border-[#E2DCD2] dark:border-gray-800 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsPlusMenuOpen(false);
                  if (onBack) onBack();
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/10 transition-all active:scale-95 cursor-pointer min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4 text-black shrink-0" />
                <span>Retour à l'application AfriSOS</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
