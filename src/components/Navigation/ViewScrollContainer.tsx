import React, { useRef, useLayoutEffect } from 'react';

interface ViewScrollContainerProps {
  viewKey: string;
  isActive: boolean;
  scrollable?: boolean;
  padding?: boolean;
  className?: string;
  preserveScroll?: boolean;
  children: React.ReactNode;
}

// Global scroll position memory map for all views
const scrollPositionMap = new Map<string, number>();

// Mémoire du défilement INTERNE des écrans qui défilent dans un de leurs éléments (Paramètres, Aide, Services…)
const innerScrollMap = new Map<string, number>();

// Demandes « au retour, remets la page exactement où elle était » (valables quelques secondes)
const pendingRestore = new Map<string, number>();
const PENDING_RESTORE_TTL_MS = 3000;

/**
 * À appeler quand on REVIENT (bouton Retour) vers une page : à sa prochaine apparition,
 * elle retrouvera sa position de défilement exacte au lieu de repartir tout en haut.
 */
export const requestScrollRestore = (viewKey: string): void => {
  pendingRestore.set(viewKey, Date.now());
};

// Lecture sans suppression (robuste aux doubles exécutions) ; la demande expire seule après quelques secondes
const peekScrollRestore = (viewKey: string): boolean => {
  const at = pendingRestore.get(viewKey);
  if (at === undefined) return false;
  if (Date.now() - at > PENDING_RESTORE_TTL_MS) {
    pendingRestore.delete(viewKey);
    return false;
  }
  return true;
};

/** Trouve l'élément qui défile réellement à l'intérieur d'un écran non défilant par lui-même. */
const findMainInnerScroller = (root: HTMLElement): HTMLElement | null => {
  const rootHeight = root.clientHeight || 0;
  const candidates = root.querySelectorAll<HTMLElement>('[class*="overflow-y-auto"], [class*="overflow-auto"]');
  for (const el of Array.from(candidates)) {
    if (el.scrollHeight > el.clientHeight && el.clientHeight >= rootHeight * 0.5) return el;
  }
  return null;
};

export const resetViewScrollPosition = (viewKey: string): void => {
  scrollPositionMap.set(viewKey, 0);
  innerScrollMap.set(viewKey, 0);
  pendingRestore.delete(viewKey);
  if (typeof document !== 'undefined') {
    const el = document.getElementById(`view-scroll-container-${viewKey}`);
    if (el) {
      el.scrollTop = 0;
      if (typeof el.scrollTo === 'function') {
        try {
          el.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        } catch {
          el.scrollTop = 0;
        }
      }
    }
  }
};

export const resetAllViewScrollPositions = (exceptKeys: string[] = []): void => {
  const exceptSet = new Set(exceptKeys);
  for (const key of scrollPositionMap.keys()) {
    if (!exceptSet.has(key)) {
      resetViewScrollPosition(key);
    }
  }
};

export const getSavedScrollPosition = (viewKey: string): number => {
  return scrollPositionMap.get(viewKey) || 0;
};

export const setSavedScrollPosition = (viewKey: string, pos: number): void => {
  scrollPositionMap.set(viewKey, pos);
};

export const ViewScrollContainer: React.FC<ViewScrollContainerProps> = ({
  viewKey,
  isActive,
  scrollable = true,
  padding = true,
  className = '',
  preserveScroll = false,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prevIsActiveRef = useRef<boolean>(isActive);

  // Restore scroll position when this view becomes active
  useLayoutEffect(() => {
    if (!isActive || !containerRef.current) {
      prevIsActiveRef.current = isActive;
      return;
    }

    prevIsActiveRef.current = isActive;

    // Retour (bouton Retour) ou préservation demandée : on retrouve la position exacte. Sinon : en haut.
    const restoreRequested = peekScrollRestore(viewKey);
    const shouldRestore = preserveScroll || restoreRequested;

    if (!shouldRestore) {
      scrollPositionMap.set(viewKey, 0);
      innerScrollMap.set(viewKey, 0);
    }

    // Écran qui ne défile pas lui-même : on remet le défilement de son élément interne principal
    if (!scrollable) {
      const innerTarget = shouldRestore ? (innerScrollMap.get(viewKey) || 0) : 0;
      if (!innerTarget) return;
      const timers: Array<ReturnType<typeof setTimeout>> = [];
      let done = false;
      const tryRestore = () => {
        if (done || !containerRef.current) return;
        const scroller = findMainInnerScroller(containerRef.current);
        if (scroller && scroller.scrollHeight - scroller.clientHeight >= innerTarget) {
          scroller.scrollTop = innerTarget;
          done = true;
        }
      };
      // Le contenu peut arriver un peu après l'affichage : on réessaie brièvement
      [0, 60, 160, 350, 700].forEach((delay) => timers.push(setTimeout(tryRestore, delay)));
      return () => {
        done = true;
        timers.forEach((t) => clearTimeout(t));
      };
    }

    const targetPosition = shouldRestore ? (scrollPositionMap.get(viewKey) || 0) : 0;

    const applyScroll = () => {
      if (containerRef.current) {
        containerRef.current.scrollTop = targetPosition;
      }
    };

    applyScroll();

    // Use requestAnimationFrame to restore scroll after DOM layout update
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(applyScroll);
      return () => cancelAnimationFrame(raf2);
    });

    return () => cancelAnimationFrame(raf1);
  }, [isActive, viewKey, scrollable, preserveScroll]);

  // Save scroll position on scroll
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (isActive && scrollable) {
      scrollPositionMap.set(viewKey, e.currentTarget.scrollTop);
    }
  };

  // Écrans non défilants : on mémorise le défilement de leur élément interne principal
  const handleInnerScrollCapture = (e: React.UIEvent<HTMLDivElement>) => {
    if (!isActive || scrollable) return;
    const target = e.target as HTMLElement;
    const root = containerRef.current;
    if (!root || target === root) return;
    if (target.clientHeight >= (root.clientHeight || 0) * 0.5) {
      innerScrollMap.set(viewKey, target.scrollTop);
    }
  };

  // NB : la position n'est plus remise à zéro à la fermeture de l'écran : elle est mémorisée à chaque
  // défilement et utilisée seulement si on REVIENT (requestScrollRestore). Une ouverture normale repart en haut.

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      onScrollCapture={handleInnerScrollCapture}
      className={`h-full min-h-0 max-h-full w-full ${
        scrollable ? 'overflow-y-auto overflow-x-hidden overscroll-y-contain no-scrollbar' : 'overflow-hidden'
      } ${padding ? 'px-3 py-3' : ''} ${isActive ? 'block' : 'hidden'} ${className}`}
      style={{ ['--page-pad' as any]: padding ? '12px' : '0px' }}
      id={`view-scroll-container-${viewKey}`}
    >
      {children}
    </div>
  );
};
