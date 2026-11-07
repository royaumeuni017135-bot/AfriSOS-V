import React, { useRef, useLayoutEffect, useEffect } from 'react';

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

export const resetViewScrollPosition = (viewKey: string): void => {
  scrollPositionMap.set(viewKey, 0);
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
    if (!isActive || !containerRef.current || !scrollable) {
      prevIsActiveRef.current = isActive;
      return;
    }

    const wasInactive = !prevIsActiveRef.current;
    prevIsActiveRef.current = isActive;

    const targetPosition = preserveScroll ? (scrollPositionMap.get(viewKey) || 0) : 0;

    if (!preserveScroll && wasInactive) {
      scrollPositionMap.set(viewKey, 0);
    }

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

  // Ensure scroll position is saved on unmount if preserveScroll is true, or reset if not
  useEffect(() => {
    return () => {
      if (containerRef.current && scrollable) {
        if (preserveScroll) {
          scrollPositionMap.set(viewKey, containerRef.current.scrollTop);
        } else {
          scrollPositionMap.set(viewKey, 0);
        }
      }
    };
  }, [viewKey, scrollable, preserveScroll]);

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className={`h-full min-h-0 max-h-full w-full ${
        scrollable ? 'overflow-y-auto overflow-x-hidden no-scrollbar' : 'overflow-hidden'
      } ${padding ? 'px-3 py-3' : ''} ${isActive ? 'block' : 'hidden'} ${className}`}
      id={`view-scroll-container-${viewKey}`}
    >
      {children}
    </div>
  );
};
