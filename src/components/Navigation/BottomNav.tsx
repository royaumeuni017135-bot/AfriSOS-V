import { useBarSlot } from '../../hooks/useBarSlot';
import { NAV_SLOT_OPTIONS } from '../../config/navSlot';
import { NAV_SLOT_ICONS } from './navSharedIcons';
import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { isSupremeFounder } from '../../config/founder';
import {
  HomeStudioService,
  DEFAULT_HOME_STUDIO_CONFIG,
  HomeNavigationConfig
} from '../../services/HomeStudioService';
import {
  NavigationConfigService,
  NavBarStyle
} from '../../services/NavigationConfigService';
import {
  NAV_TAB_ICONS,
  NAV_COLLAPSE_ICONS,
  NAV_TAB_ACTIVE_CLASS,
  NAV_TAB_INACTIVE_CLASS,
  getNavTabIconClass,
  NAV_UNREAD_BADGE_CLASS
} from './navSharedIcons';
import { FounderReportChoiceMenu } from './FounderReportChoiceMenu';

export type MainTab = 'home' | 'map' | 'report' | 'sentinel' | 'alerts' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  unreadAlertsCount?: number;
  isSuperFounder?: boolean;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
  overrideNavConfig?: HomeNavigationConfig;
  /** Ouvre la page favorite choisie pour l'emplacement libre (hors Sentinelles) */
  onOpenNavSlot?: (target: string) => void;
  /** La page favorite est actuellement ouverte (son bouton est mis en avant) */
  slotActive?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount = 0,
  isSuperFounder = false,
  onOpenSovereignSignal,
  overrideNavConfig,
  onOpenNavSlot,
  slotActive = false
}) => {
  const { isModuleVisible, getModuleStatus, isSuperFounder: registryIsSuperFounder } = useModuleRegistry();
  const authCtx = useAuth() as {
    user?: any;
    firebaseUser?: any;
    isSuperFounder?: boolean;
    systemConfig?: any;
    updateSystemConfig?: (partial: any) => void;
  };
  const { user, firebaseUser, isSuperFounder: authIsSuperFounder, systemConfig, updateSystemConfig } = authCtx;
  const founderModeActive = useFounderModeActive();
  const isFounder = Boolean(
    founderModeActive && (
    isSuperFounder ||
    authIsSuperFounder ||
    registryIsSuperFounder ||
    isSupremeFounder(firebaseUser || user) ||
    user?.role === 'FOUNDER' ||
    user?.role === 'SUPER_ADMIN')
  );
  // Même règle que le menu latéral (useBarSlot) : jamais Sentinelles pour qui n'y a pas droit
  const chosenSlot = useBarSlot();
  const slotOption = NAV_SLOT_OPTIONS.find(o => o.id === chosenSlot) || NAV_SLOT_OPTIONS[0];
  const slotUsable = chosenSlot !== 'sentinel' && !!onOpenNavSlot;
  const sentinelStatus = typeof getModuleStatus === 'function' ? getModuleStatus('sentinel') : 'ACTIVE';
  const isSovereignSignalEnabled = systemConfig?.sovereignSignalEnabled !== false;
  const [showFounderMenu, setShowFounderMenu] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  // Comme sur les réseaux sociaux : la barre s'efface quand on fait défiler vers le bas, et revient dès qu'on remonte.
  const [scrollHidden, setScrollHidden] = useState(false);
  const [isCircleCollapsed, setIsCircleCollapsed] = useState(false);
  // Vrai juste après l'ouverture depuis le cercle : la barre se déploie vers la droite depuis le bord gauche.
  const [barReveal, setBarReveal] = useState(false);
  const revealBar = () => {
    setBarReveal(true);
    window.setTimeout(() => setBarReveal(false), 450);
  };
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    currentX: number;
    lockedAxis: 'x' | 'y' | null;
    source: 'bar' | 'circle';
    moved: boolean;
  } | null>(null);
  const suppressClickSourceRef = useRef<'bar' | 'circle' | null>(null);
  const suppressTimerRef = useRef<number | null>(null);
  const [isPopupBlockingNav, setIsPopupBlockingNav] = useState(false);
  const [studioNavConfig, setStudioNavConfig] = useState<HomeNavigationConfig>(
    DEFAULT_HOME_STUDIO_CONFIG.navigation
  );
  const [userNavStyle, setUserNavStyle] = useState<NavBarStyle>(() =>
    NavigationConfigService.getInitialStyle()
  );

  useEffect(() => {
    const unsub = HomeStudioService.subscribeConfig((cfg) => {
      if (cfg?.navigation) {
        setStudioNavConfig(cfg.navigation);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubStyle = NavigationConfigService.subscribeBarStyle((style) => {
      setUserNavStyle(style);
    });
    return () => unsubStyle();
  }, []);

  useEffect(() => {
    const lastTop = new WeakMap<EventTarget, number>();
    const onScroll = (e: Event) => {
      const t = e.target as any;
      const isDoc = t === document || t === document.documentElement || t === document.body;
      const el: HTMLElement | null = isDoc ? null : (t as HTMLElement);
      // On ne suit que le grand défilement de la page (pas les petites listes horizontales ou les zones de texte)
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

  const activeNavConfig = overrideNavConfig || studioNavConfig;
  // Par défaut, la barre est collée au bas de l'écran ; 'floating' seulement si l'utilisateur le choisit dans les Paramètres
  const effectiveMode = overrideNavConfig?.mode || userNavStyle || 'fixed';
  const navMode = effectiveMode === 'floating' ? 'floating' : 'fixed';
  const isFixedMode = navMode === 'fixed';
  // Seule la barre flottante est pliable et dépliable ; lorsqu'elle est collée au bas (fixed), aucun bouton de pliage n'est affiché
  const showCollapseToggle = !isFixedMode;

  // Si la barre passe en mode collée au bas (fixed) ou si le pliage est désactivé, s'assurer qu'elle reste dépliée
  useEffect(() => {
    if ((isFixedMode || !showCollapseToggle) && (isCollapsed || isCircleCollapsed || isDraggingBar || dragOffsetX !== 0)) {
      setIsCollapsed(false);
      setIsCircleCollapsed(false);
      setIsDraggingBar(false);
      setDragOffsetX(0);
      gestureRef.current = null;
    }
  }, [isFixedMode, showCollapseToggle, isCollapsed, isCircleCollapsed, isDraggingBar, dragOffsetX]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  // Synchroniser les variables CSS --afrisos-bottom-nav-h et --bottom-nav-h pour éviter tout chevauchement avec SOS et le contenu
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const targetH = isPopupBlockingNav
      ? '0px'
      : isFixedMode
      ? '68px'
      : isCircleCollapsed
      ? '66px'
      : isCollapsed
      ? '36px'
      : '80px';
    // Bouton SOS : au même niveau que la barre flottante (à droite) ; au-dessus de la barre si elle est collée au bas
    const sosShift = isPopupBlockingNav || isFixedMode ? '0px' : `${Math.max(0, parseInt(targetH, 10) - 15)}px`;

    if (root.style.getPropertyValue('--afrisos-bottom-nav-h') !== targetH) {
      root.style.setProperty('--afrisos-bottom-nav-h', targetH);
      root.style.setProperty('--bottom-nav-h', targetH);
    }
    if (root.style.getPropertyValue('--afrisos-sos-shift') !== sosShift) {
      root.style.setProperty('--afrisos-sos-shift', sosShift);
    }
  }, [navMode, isFixedMode, isCollapsed, isCircleCollapsed, showCollapseToggle, isPopupBlockingNav]);

  // Remettre la hauteur à 0px uniquement au démontage réel de BottomNav (ex: passage en mode "top")
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--afrisos-bottom-nav-h', '0px');
        document.documentElement.style.setProperty('--bottom-nav-h', '0px');
        document.documentElement.style.setProperty('--afrisos-sos-shift', '0px');
      }
    };
  }, []);

  useEffect(() => {
    const handlePopupToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ isOpen?: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.isOpen === 'boolean') {
        setIsPopupBlockingNav(customEvent.detail.isOpen);
      }
    };
    window.addEventListener('afrisos:popup-toggle', handlePopupToggle);
    return () => window.removeEventListener('afrisos:popup-toggle', handlePopupToggle);
  }, []);

  // Les 5 éléments de la barre de navigation du bas : Accueil, Carte, Signaler, Sentinelle(s), Notifications
  const showHome = isModuleVisible('home', 'nav') || true;
  const showMap = isModuleVisible('map', 'nav') || true;
  const showReport = isModuleVisible('report', 'nav') || true;
  const showSentinel = isModuleVisible('sentinel', 'nav') || true;
  const showAlerts = isModuleVisible('alerts', 'nav') || true;
  const showProfileFallback = false;

  if (isPopupBlockingNav) {
    return null;
  }

  const HomeIcon = NAV_TAB_ICONS.home;
  const MapIcon = NAV_TAB_ICONS.map;
  const ReportIcon = NAV_TAB_ICONS.report;
  const SentinelIcon = NAV_TAB_ICONS.sentinel;
  const AlertsIcon = NAV_TAB_ICONS.alerts;
  const ProfileIcon = NAV_TAB_ICONS.profile;

  const CollapseDownIcon = NAV_COLLAPSE_ICONS.down;
  const CollapseUpIcon = NAV_COLLAPSE_ICONS.up;

  const handleReportAction = () => {
    if (isSuperFounder && onOpenSovereignSignal && isSovereignSignalEnabled) {
      setShowFounderMenu(prev => !prev);
    } else {
      onTabChange('report');
    }
  };

  const armClickSuppress = (source: 'bar' | 'circle') => {
    suppressClickSourceRef.current = source;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickSourceRef.current = null;
      suppressTimerRef.current = null;
    }, 180);
  };

  const handleFloatingPointerDown = (source: 'bar' | 'circle') => (e: React.PointerEvent<HTMLElement>) => {
    // Geste exclusivement réservé à la barre flottante
    if (isFixedMode || !showCollapseToggle) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      lockedAxis: null,
      source,
      moved: false
    };
  };

  const handleFloatingPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || isFixedMode) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    g.currentX = e.clientX;

    if (!g.lockedAxis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      g.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (g.lockedAxis === 'x') {
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Environnements sans pointer capture (ex: tests)
        }
        setIsDraggingBar(true);
      }
    }

    if (g.lockedAxis !== 'x') return;

    if (g.source === 'bar') {
      const clamped = Math.max(-160, Math.min(0, dx));
      if (Math.abs(dx) >= 12) g.moved = true;
      setDragOffsetX(clamped);
    } else {
      const clamped = Math.max(0, Math.min(160, dx));
      if (Math.abs(dx) >= 12) g.moved = true;
      setDragOffsetX(clamped);
    }
  };

  const finishFloatingGesture = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;

    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignorer si la capture n'était pas active
    }

    if (g.moved) {
      armClickSuppress(g.source);
    }

    if (!isFixedMode && g.lockedAxis === 'x') {
      if (g.source === 'bar' && dx <= -56) {
        setShowFounderMenu(false);
        setIsCollapsed(false);
        setIsCircleCollapsed(true);
      } else if (g.source === 'circle' && dx >= 52) {
        setShowFounderMenu(false);
        revealBar();
        setIsCircleCollapsed(false);
        setIsCollapsed(false);
      }
    }

    gestureRef.current = null;
    setIsDraggingBar(false);
    setDragOffsetX(0);
  };

  const handleFloatingClickCapture = (source: 'bar' | 'circle') => (e: React.MouseEvent<HTMLElement>) => {
    if (suppressClickSourceRef.current === source) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickSourceRef.current = null;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    }
  };

  const barDragProgress = !isFixedMode && !isCircleCollapsed ? Math.min(1, Math.abs(Math.min(0, dragOffsetX)) / 140) : 0;
  const circleDragProgress = !isFixedMode && isCircleCollapsed ? Math.min(1, Math.max(0, dragOffsetX) / 110) : 0;

  return (
    <div
      data-testid="bottom-nav"
      className={`fixed bottom-0 left-0 right-0 z-20 flex flex-col ${isFixedMode ? 'items-center' : 'items-start'} ${
        !isFixedMode && isCircleCollapsed ? 'pointer-events-none' : ''
      } ${isFixedMode ? 'transition-all duration-300' : 'transition-none'} desktop:hidden ${
        isCollapsed
          ? 'pb-[max(0.75rem,var(--safe-bottom,0px))]'
          : isCircleCollapsed
          ? 'pb-[calc(var(--safe-bottom,0px)+31px)]'
          : isFixedMode
          ? 'pb-0'
          : 'pb-[max(0.35rem,var(--safe-bottom,0px))]'
      }`}
      data-nav-mode={navMode}
      data-nav-scroll-hidden={scrollHidden && !showFounderMenu && !isPopupBlockingNav ? 'true' : 'false'}
      style={scrollHidden && !showFounderMenu && !isPopupBlockingNav ? { transform: 'translateY(110%)', transition: 'transform 250ms ease', pointerEvents: 'none' } : { transform: 'translateY(0)', transition: 'transform 250ms ease' }}
      data-nav-collapsed={!isFixedMode && isCircleCollapsed ? 'circle' : !isFixedMode && isCollapsed ? 'arrow' : 'false'}
    >
      {/* Menu popup Founder partagé (si géré localement) */}
      {!isCollapsed && onOpenSovereignSignal && (
        <div className={!isFixedMode && isCircleCollapsed ? 'pointer-events-auto' : ''}>
          <FounderReportChoiceMenu
            isOpen={showFounderMenu}
            isSuperFounder={isSuperFounder}
            sovereignSignalEnabled={isSovereignSignalEnabled}
            onClose={() => setShowFounderMenu(false)}
            onSelectIncidentReport={() => onTabChange('report')}
            onSelectSovereignSignal={onOpenSovereignSignal}
            onDisableSovereignSignal={
              updateSystemConfig
                ? () => updateSystemConfig({ sovereignSignalEnabled: false })
                : undefined
            }
            mode="popover-bottom"
          />
        </div>
      )}

      {/* En mode collé au bas (fixed), aucun bouton de pliage n'est affiché (masqué pour ne pas gêner le bouton Signaler) */}
      {false && showCollapseToggle && isFixedMode && !isCollapsed && (
        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          className="px-3 py-0.5 rounded-t-xl bg-[#080A10] light:bg-[#FBF9F4] border-t border-x border-gray-800 light:border-[#D5CEBF] text-[#D4AF37] flex items-center justify-center shadow-md active:scale-95 transition-all -mb-px z-10 cursor-pointer"
          title="Réduire la barre"
          aria-label="Réduire la barre de navigation"
        >
          <CollapseDownIcon className="w-3.5 h-3.5" />
        </button>
      )}

      {/* État replié en cercle : bouton Signaler aligné à la même taille et sur la même ligne que SOS, flèche placée à côté sans chevauchement */}
      {!isFixedMode && isCircleCollapsed ? (
        <div
          data-testid="bottom-nav-circle-container"
          onPointerDown={handleFloatingPointerDown('circle')}
          onPointerMove={handleFloatingPointerMove}
          onPointerUp={finishFloatingGesture}
          onPointerCancel={finishFloatingGesture}
          onClickCapture={handleFloatingClickCapture('circle')}
          className="ml-4 pointer-events-auto flex items-center gap-1 select-none animate-in fade-in zoom-in-75 slide-in-from-left-4 duration-300"
          style={{
            touchAction: 'pan-y',
            transform: `scale(${1 + circleDragProgress * 0.05})`,
            transition: isDraggingBar
              ? 'none'
              : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          <button
            type="button"
            data-testid="nav-report-button"
            data-collapsed-circle="true"
            onClick={handleReportAction}
            className={`relative flex items-center justify-center w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-[#D4AF37] text-black shadow-[0_0_22px_rgba(212,175,55,0.42)] border-2 border-[#050505] light:border-[#FBF9F4] active:scale-95 hover:bg-[#E6C65A] transition-colors cursor-pointer shrink-0 ${
              activeTab === 'report' ? 'ring-2 ring-[#D4AF37]' : ''
            }`}
            title="Signaler (glisser vers la droite pour rouvrir la barre)"
            aria-label="Signaler — glisser vers la droite pour ouvrir la barre de navigation"
          >
            <ReportIcon className="w-6 h-6 stroke-[2.2] shrink-0" />
          </button>
          <button
            type="button"
            data-testid="bottom-nav-circle-expand"
            onClick={() => {
              setShowFounderMenu(false);
              revealBar();
              setIsCircleCollapsed(false);
              setIsCollapsed(false);
            }}
            className={`relative before:content-[''] before:absolute before:-inset-2 flex items-center justify-center w-5 h-7 p-0 bg-transparent border-0 shadow-none text-[#D4AF37] hover:opacity-80 active:scale-95 transition-transform cursor-pointer shrink-0 ${
              isDraggingBar && dragOffsetX > 12 ? 'translate-x-1 scale-110' : ''
            }`}
            title="Rouvrir la barre de navigation"
            aria-label="Ouvrir la barre de navigation"
          >
            <ChevronRight className="w-4 h-4 stroke-[2.8]" />
          </button>
        </div>
      ) : (
      <div
        className={
          isFixedMode
            ? 'w-full flex flex-col items-center'
            : `ml-3 sm:ml-5 w-auto max-w-[calc(100vw-5.5rem)] flex flex-col items-center select-none ${barReveal ? 'animate-in fade-in slide-in-from-left-4 duration-300' : ''}`
        }
        onPointerDown={!isFixedMode && !isCollapsed ? handleFloatingPointerDown('bar') : undefined}
        onPointerMove={!isFixedMode && !isCollapsed ? handleFloatingPointerMove : undefined}
        onPointerUp={!isFixedMode && !isCollapsed ? finishFloatingGesture : undefined}
        onPointerCancel={!isFixedMode && !isCollapsed ? finishFloatingGesture : undefined}
        onClickCapture={!isFixedMode ? handleFloatingClickCapture('bar') : undefined}
        style={
          !isFixedMode && !isCollapsed
            ? {
                touchAction: 'pan-y',
                transform: `translateX(${dragOffsetX}px) scale(${1 - barDragProgress * 0.1})`,
                opacity: 1 - barDragProgress * 0.35,
                transformOrigin: 'left center',
                transition: isDraggingBar
                  ? 'none'
                  : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease'
              }
            : undefined
        }
      >
        {/* Barre de navigation : Mode Fixe en bas vs Mode Flottant */}
        <nav
          aria-label="Barre de navigation inférieure"
          className={
            isFixedMode
              ? `w-full max-w-full bg-[#050505] light:bg-[#FBF9F4] border-t border-gray-800/90 light:border-[#E5E0D5] pt-1.5 pb-[max(0.4rem,var(--safe-bottom,0px))] pl-[max(0.5rem,var(--safe-left,0px))] pr-[max(0.5rem,var(--safe-right,0px))] sm:px-6 shadow-[0_-6px_25px_rgba(0,0,0,0.45)] transition-colors duration-200 ${
                  isCollapsed ? 'hidden' : 'flex justify-center'
                }`
              : `w-full max-w-full bg-[#050505] light:bg-[#FBF9F4] border border-gray-800/80 light:border-[#E5E0D5] rounded-full py-1 px-1.5 sm:px-2 shadow-xl transition-colors duration-200 ${
                  isCollapsed ? 'hidden' : 'block'
                }`
          }
        >
          <div
            className={
              isFixedMode
                ? 'flex items-center justify-between w-full max-w-md mx-auto relative min-h-[48px] h-12 px-0.5'
                : 'flex items-center justify-center gap-0.5 sm:gap-1 w-auto relative min-h-[44px] h-11'
            }
          >
            {/* Groupe gauche : Accueil + Carte */}
            <div className="contents">
              {/* 1. Accueil */}
              {showHome && (
                <button
                  type="button"
                  data-testid="bottom-tab-home"
                  aria-label="Accueil"
                  onClick={() => onTabChange('home')}
                  className={`${
                    isFixedMode
                      ? 'flex-[0.9] min-w-0 min-h-[48px] h-12 py-1'
                      : 'flex-none px-2 sm:px-2.5 min-w-[38px] min-h-[44px] h-11 py-0.5'
                  } flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    activeTab === 'home' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
                  }`}
                >
                  <HomeIcon className={getNavTabIconClass(activeTab === 'home')} />
                  {(isFixedMode || activeTab === 'home') && (
                    <span className="text-[10px] leading-[1.1] mt-0.5 font-bold tracking-tight whitespace-nowrap text-center">
                      Accueil
                    </span>
                  )}
                </button>
              )}
              {/* 2. Carte */}
              {showMap && (
                <button
                  type="button"
                  data-testid="bottom-tab-map"
                  aria-label="Carte"
                  onClick={() => onTabChange('map')}
                  className={`${
                    isFixedMode
                      ? 'flex-[0.9] min-w-0 min-h-[48px] h-12 py-1'
                      : 'flex-none px-2 sm:px-2.5 min-w-[38px] min-h-[44px] h-11 py-0.5'
                  } flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    activeTab === 'map' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
                  }`}
                >
                  <MapIcon className={getNavTabIconClass(activeTab === 'map')} />
                  {(isFixedMode || activeTab === 'map') && (
                    <span className="text-[10px] leading-[1.1] mt-0.5 font-bold tracking-tight whitespace-nowrap text-center">
                      Carte
                    </span>
                  )}
                </button>
              )}
            </div>
            {/* 3. Signaler (Bouton central mis en relief, rond doré légèrement sorti de la barre — strictement centré en mode flottant) */}
            {showReport ? (
              <div className={`relative -top-5 flex flex-col items-center w-14 shrink-0 ${isFixedMode ? '' : 'mx-0.5'}`}>
                <button
                  type="button"
                  data-testid="nav-report-button"
                  onClick={handleReportAction}
                  className={`flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 min-w-[52px] min-h-[52px] rounded-full bg-[#D4AF37] text-black shadow-lg shadow-black/40 border-4 border-[#050505] light:border-[#FBF9F4] transition-colors active:scale-95 hover:bg-[#E6C65A] cursor-pointer ${
                    activeTab === 'report' ? 'ring-2 ring-[#D4AF37]' : ''
                  }`}
                  title="Publier un signalement"
                  aria-label="Signaler"
                >
                  <ReportIcon className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.2] shrink-0" />
                </button>
                <span
                  className={`text-[10px] font-bold -mt-0.5 leading-[1.1] ${
                    activeTab === 'report'
                      ? 'text-[#D4AF37] light:text-[#A98720]'
                      : 'text-gray-200 light:text-[#171513]'
                  }`}
                >
                  Signaler
                </span>
              </div>
            ) : !isFixedMode ? (
              <div />
            ) : null}
            {/* Groupe droit : Personnes disparues / favori + Notifications */}
            <div className="contents">
              {/* 4. Sentinelles (uniquement si le module sentinel est ACTIVE) */}
              {showSentinel && (
                <button
                  type="button"
                  data-testid="bottom-tab-sentinel"
                  data-nav-slot={slotUsable ? chosenSlot : 'sentinel'}
                  aria-label={chosenSlot !== 'sentinel' ? slotOption.label : 'Personnes disparues'}
                  onClick={() => (slotUsable ? onOpenNavSlot!(slotOption.target) : onTabChange('sentinel'))}
                  className={`${
                    isFixedMode
                      ? 'flex-1 min-w-0 min-h-[48px] h-12 py-1'
                      : 'flex-none px-1.5 sm:px-2 min-w-[36px] min-h-[44px] h-11 py-0.5'
                  } flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    (slotUsable ? slotActive : activeTab === 'sentinel') ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
                  }`}
                >
                  {(() => { const SlotIcon = slotUsable ? (NAV_SLOT_ICONS[chosenSlot] || SentinelIcon) : SentinelIcon; return <SlotIcon className={getNavTabIconClass(slotUsable ? slotActive : activeTab === 'sentinel')} />; })()}
                  {(isFixedMode || (slotUsable ? slotActive : activeTab === 'sentinel')) && (
                    <span className={`text-[10px] leading-[1.1] mt-0.5 font-bold tracking-tight text-center ${isFixedMode ? 'whitespace-normal break-words max-w-full' : 'truncate max-w-[66px]'}`}>
                      {chosenSlot !== 'sentinel' ? slotOption.label : 'Personnes disparues'}
                    </span>
                  )}
                </button>
              )}
              {/* 5. Notifications */}
              {showAlerts && (
                <button
                  type="button"
                  data-testid="bottom-tab-alerts"
                  aria-label={unreadAlertsCount > 0 ? `Notifications (${unreadAlertsCount} non lues)` : 'Notifications'}
                  onClick={() => onTabChange('alerts')}
                  className={`${
                    isFixedMode
                      ? 'flex-[1.25] min-w-0 min-h-[48px] h-12 py-1'
                      : 'flex-none px-1.5 sm:px-2 min-w-[36px] min-h-[44px] h-11 py-0.5'
                  } flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
                    activeTab === 'alerts' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
                  }`}
                >
                  <AlertsIcon className={getNavTabIconClass(activeTab === 'alerts')} />
                  {unreadAlertsCount > 0 && (
                    <span data-testid="bottom-tab-alerts-badge" className={NAV_UNREAD_BADGE_CLASS} />
                  )}
                  {(isFixedMode || activeTab === 'alerts') && (
                    <span className={`text-[10px] leading-[1.1] mt-0.5 font-bold tracking-tight text-center ${isFixedMode ? 'whitespace-nowrap' : 'truncate max-w-[66px]'}`}>
                      Notifications
                    </span>
                  )}
                </button>
              )}
              {/* 6. Profil (affiché comme 4e onglet lorsque Sentinelles n'est pas ACTIVE) */}
              {showProfileFallback && (
                <button
                  type="button"
                  data-testid="bottom-tab-profile"
                  aria-label="Profil"
                  onClick={() => onTabChange('profile')}
                  className={`${
                    isFixedMode
                      ? 'flex-1 min-w-[48px] min-h-[48px] h-12 py-1'
                      : 'flex-none px-1.5 sm:px-2 min-w-[36px] min-h-[44px] h-11 py-0.5'
                  } flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    activeTab === 'profile' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
                  }`}
                >
                  <ProfileIcon className={getNavTabIconClass(activeTab === 'profile')} />
                  {(isFixedMode || activeTab === 'profile') && (
                    <span className="text-[10px] leading-[1.1] mt-0.5 font-bold tracking-tight whitespace-nowrap text-center">
                      Profil
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </nav>

        {/* Bouton de contrôle (Pliage/Dépliage disponible uniquement en mode flottant) */}
        {!isFixedMode && showCollapseToggle && (
          <div className="w-full flex justify-center">
            <button
              type="button"
              data-testid="bottom-nav-collapse-toggle"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="relative before:content-[''] before:absolute before:-inset-x-4 before:-inset-y-3 px-4 h-5 rounded-full bg-[#0A0A0A]/80 light:bg-[#FBF9F4] border border-gray-800 light:border-[#D5CEBF] text-[#D4AF37] flex items-center justify-center active:scale-95 transition-all mt-0.5 cursor-pointer"
              title={isCollapsed ? "Ouvrir la barre de navigation" : "Réduire la barre de navigation"}
              aria-label={isCollapsed ? "Ouvrir la barre de navigation" : "Réduire la barre de navigation"}
            >
              {isCollapsed ? <CollapseUpIcon className="w-3 h-3" /> : <CollapseDownIcon className="w-3 h-3" />}
            </button>
          </div>
        )}
      </div>
      )}
    </div>
  );
};


