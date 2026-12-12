import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { HomeStudioService, PcRightDrawerDefaultMode } from '../../services/HomeStudioService';

interface AndroidPageLayoutProps {
  header?: React.ReactNode;
  bottomNav?: React.ReactNode;
  sidebar?: React.ReactNode;
  rightPanel?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  wideContent?: boolean;
  /** Fond d'écran équipé (boutique de style) : affiché derrière la vue, jamais devant. */
  backdrop?: React.ReactNode;
  /** Appelé dès qu'on clique dans le menu latéral (PC) : permet de fermer les pages ouvertes par-dessus (abonnement, paramètres…). */
  onSidebarInteract?: () => void;
}

function setCssVarIfChanged(name: string, val: string): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    const current = document.documentElement.style.getPropertyValue(name);
    if (current.trim() !== val.trim()) {
      document.documentElement.style.setProperty(name, val);
    }
  }
}

export const AndroidPageLayout: React.FC<AndroidPageLayoutProps> = ({
  backdrop,
  header,
  bottomNav,
  sidebar,
  rightPanel,
  children,
  className = '',
  wideContent = false,
  onSidebarInteract,
}) => {
  const sidebarContainerRef = useRef<HTMLDivElement>(null);
  const rightPanelContainerRef = useRef<HTMLDivElement>(null);
  const topChromeRef = useRef<HTMLElement>(null);
  const userToggledRightRef = useRef<boolean>(false);
  const [pcRightDrawerDefault, setPcRightDrawerDefault] = useState<PcRightDrawerDefaultMode>('auto');

  // Sur téléphone en "Mode PC" (largeur ~980px < 1280px), le tiroir carte de droite démarre plié
  // pour ne jamais écraser le fil central. Sur grand écran PC (>= 1280px), il démarre déplié.
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1280 && window.innerHeight >= 600;
    }
    return false;
  });

  useEffect(() => {
    const unsub = HomeStudioService.subscribeConfig((cfg) => {
      const mode = cfg?.navigation?.pcRightDrawerDefault || 'auto';
      setPcRightDrawerDefault(mode);
      if (!userToggledRightRef.current && typeof window !== 'undefined') {
        if (mode === 'open') {
          setIsRightPanelOpen(window.innerWidth >= 900 && window.innerHeight >= 600);
        } else if (mode === 'collapsed') {
          setIsRightPanelOpen(false);
        } else {
          setIsRightPanelOpen(window.innerWidth >= 1280 && window.innerHeight >= 600);
        }
      }
    });
    return () => unsub();
  }, []);

  // Carte agrandie : se superpose à la page (au plus la moitié de l'écran), la page reste visible derrière.
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  useEffect(() => {
    if (!isMapExpanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMapExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMapExpanded]);

  const handleToggleRightPanel = (nextState?: boolean) => {
    if (nextState === false) setIsMapExpanded(false);
    userToggledRightRef.current = true;
    setIsRightPanelOpen(prev => (typeof nextState === 'boolean' ? nextState : !prev));
  };

  useEffect(() => {
    const updateWidths = () => {
      const el = sidebarContainerRef.current;
      if (!el) {
        setCssVarIfChanged('--afrisos-sidebar-w', '0px');
      } else {
        const rect = el.getBoundingClientRect();
        const realRight = rect.width > 0 ? Math.round(rect.right) : 0;
        setCssVarIfChanged('--afrisos-sidebar-w', `${realRight}px`);
      }

      const rightEl = rightPanelContainerRef.current;
      if (!rightEl || !isRightPanelOpen || window.innerWidth < 1280) {
        setCssVarIfChanged('--afrisos-right-panel-w', '0px');
      } else {
        const rRect = rightEl.getBoundingClientRect();
        const rWidth = rRect.width > 0 ? Math.round(window.innerWidth - rRect.left) : 0;
        setCssVarIfChanged('--afrisos-right-panel-w', `${Math.max(0, rWidth)}px`);
      }

      const topEl = topChromeRef.current;
      if (!topEl) {
        setCssVarIfChanged('--afrisos-top-chrome-h', '53px');
      } else {
        const tRect = topEl.getBoundingClientRect();
        const tHeight = tRect.height > 0 ? Math.round(tRect.height) : 53;
        setCssVarIfChanged('--afrisos-top-chrome-h', `${tHeight}px`);
      }
    };

    const handleWindowResize = () => {
      updateWidths();

      if (!userToggledRightRef.current) {
        if (pcRightDrawerDefault === 'open') {
          const nextState = window.innerWidth >= 900 && window.innerHeight >= 600;
          setIsRightPanelOpen(prev => (prev !== nextState ? nextState : prev));
        } else if (pcRightDrawerDefault === 'collapsed') {
          setIsRightPanelOpen(prev => (prev ? false : prev));
        } else {
          const shouldOpen = window.innerWidth >= 1280 && window.innerHeight >= 600;
          setIsRightPanelOpen(prev => (prev !== shouldOpen ? shouldOpen : prev));
        }
      }
    };

    updateWidths();
    window.addEventListener('resize', handleWindowResize);

    const el = sidebarContainerRef.current;
    const rightEl = rightPanelContainerRef.current;
    const topEl = topChromeRef.current;
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    let rafId: number | null = null;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          handleWindowResize();
        });
      });
      if (el) ro.observe(el);
      if (rightEl) ro.observe(rightEl);
      if (topEl) ro.observe(topEl);
      if (docEl) ro.observe(docEl);
    }
    if (vv) {
      vv.addEventListener('resize', handleWindowResize);
    }

    return () => {
      window.removeEventListener('resize', handleWindowResize);
      if (vv) {
        vv.removeEventListener('resize', handleWindowResize);
      }
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) {
        ro.disconnect();
      }
    };
  }, [isRightPanelOpen, pcRightDrawerDefault, Boolean(sidebar), Boolean(rightPanel)]);

  const enhancedRightPanel = React.isValidElement(rightPanel)
    ? React.cloneElement(rightPanel as React.ReactElement<any>, {
        onCollapse: () => handleToggleRightPanel(false),
        isExpanded: isMapExpanded,
        onToggleExpand: () => setIsMapExpanded(v => !v),
      })
    : rightPanel;

  return (
    <div
      data-testid="android-page-outer-frame"
      className="w-full flex-1 min-h-0 h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh flex items-stretch justify-center bg-[#050505] light:bg-[#FBF9F4] overflow-hidden relative"
    >
      {/* 1. Colonne Gauche Desktop (Menu latéral fixe) - Même plan et même hauteur exacte que le fil central */}
      {sidebar && (
        <div ref={sidebarContainerRef} onClickCapture={onSidebarInteract} className="hidden desktop:flex shrink-0 w-64 lg:w-72 xl:w-80 h-full">
          {sidebar}
        </div>
      )}

      {/* 2. Colonne Centrale (Vue actuelle, défile seule, max 820px sur desktop, ou pleine largeur si wideContent)
          IMPORTANT : Aucun z-index ni shadow sur desktop pour rester exactement sur le même plan que le menu latéral */}
      <div 
        className={`${backdrop ? 'afri-has-wallpaper ' : ''}flex-1 min-w-0 min-h-0 w-full ${wideContent ? 'max-w-full desktop:max-w-none' : 'max-w-full md:max-w-2xl desktop:max-w-[820px]'} h-full max-h-full flex flex-col overflow-hidden bg-[#050505] light:bg-[#FBF9F4] shadow-2xl desktop:shadow-none md:border-x desktop:border-l-0 ${wideContent ? 'desktop:border-r-0' : 'desktop:border-r'} border-gray-800/80 light:border-[#E5E0D5] ${className}`} 
        id="android-page-layout"
        data-testid="android-page-layout"
      >
        {backdrop}
        {header && (
          <header ref={topChromeRef} id="afrisos-top-chrome" className="shrink-0 z-30 sticky top-0 relative">
            {header}
          </header>
        )}
        
        <main className="flex-1 min-h-0 w-full overflow-hidden flex flex-col">
          {children}
        </main>

        {/* Barre inférieure (affichée uniquement hors mode PC) */}
        {bottomNav && <footer className="shrink-0 z-20 relative desktop:hidden">{bottomNav}</footer>}
      </div>

      {/* 3. Tiroir Droite Desktop (Carte en direct & alertes — pliable et dépliable à droite) */}
      {rightPanel && (
        <>
          {/* Poignée flottante à droite quand le tiroir carte est plié */}
          {!isRightPanelOpen && (
            <button
              type="button"
              onClick={() => { handleToggleRightPanel(true); if (React.isValidElement(rightPanel) && (rightPanel as React.ReactElement<any>).props?.mapSlot) setIsMapExpanded(true); }}
              className="hidden desktop:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 py-3.5 px-2 rounded-l-2xl bg-[#050505] light:bg-[#FBF9F4] border-l border-y border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8C7322] shadow-2xl hover:px-3 transition-colors cursor-pointer group"
              title="Déplier le tiroir Carte & Alertes"
              aria-label="Déplier le tiroir Carte & Alertes"
            >
              <span className="relative flex h-2 w-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <ChevronLeft className="w-4 h-4" />
              <MapPin className="w-4 h-4" />
              <span className="text-[9px] font-black uppercase tracking-widest [writing-mode:vertical-rl] rotate-180">
                Carte
              </span>
            </button>
          )}

          {/* Conteneur du tiroir carte lorsqu'il est déplié */}
          {isRightPanelOpen && (
            <div
              ref={rightPanelContainerRef}
              className="hidden desktop:flex shrink-0 w-72 xl:w-80 2xl:w-96 h-full relative max-xl:fixed max-xl:right-0 max-xl:top-0 max-xl:bottom-0 max-xl:z-30 max-xl:shadow-[0_0_50px_rgba(0,0,0,0.85)]"
            >
              {/* Languette latérale sur le bord gauche du tiroir pour le plier vers la droite en 1 clic */}
              {!isMapExpanded && <button
                type="button"
                onClick={() => handleToggleRightPanel(false)}
                className="absolute -left-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-14 rounded-l-xl bg-[#050505] light:bg-[#FBF9F4] border border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8C7322] shadow-lg flex items-center justify-center hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer"
                title="Plier la carte vers la droite"
                aria-label="Plier la carte vers la droite"
              >
                <ChevronRight className="w-4 h-4" />
              </button>}

              {/* Le panneau garde sa place dans la page ; agrandi, il se superpose sur la moitié droite de l'écran au plus */}
              <div
                data-testid="right-panel-slot"
                className={isMapExpanded
                  ? 'fixed right-0 top-0 bottom-0 w-[50vw] max-w-[50vw] z-40 shadow-[0_0_50px_rgba(0,0,0,0.85)]'
                  : 'w-full h-full'}
              >
                {enhancedRightPanel}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
