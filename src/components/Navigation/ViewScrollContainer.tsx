import React, { useRef, useLayoutEffect, useEffect } from 'react';

interface ViewScrollContainerProps {
  viewKey: string;
  isActive: boolean;
  scrollable?: boolean;
  padding?: boolean;
  className?: string;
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

export const getSavedScrollPosition = (viewKey: string): number => {
  return scrollPositionMap.get(viewKey) || 0;
};

export const ViewScrollContainer: React.FC<ViewScrollContainerProps> = ({
  viewKey,
  isActive,
  scrollable = true,
  padding = true,
  className = '',
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore scroll position when this view becomes active
  useLayoutEffect(() => {
    if (isActive && containerRef.current && scrollable) {
      const savedPosition = scrollPositionMap.get(viewKey) || 0;

      // Use requestAnimationFrame to restore scroll after DOM layout update
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          if (containerRef.current) {
            containerRef.current.scrollTop = savedPosition;
          }
        });
        return () => cancelAnimationFrame(raf2);
      });

      return () => cancelAnimationFrame(raf1);
    }
  }, [isActive, viewKey, scrollable]);

  // Save scroll position on scroll
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (isActive && scrollable) {
      scrollPositionMap.set(viewKey, e.currentTarget.scrollTop);
    }
  };

  // Ensure scroll position is saved on unmount
  useEffect(() => {
    return () => {
      if (containerRef.current && scrollable) {
        scrollPositionMap.set(viewKey, containerRef.current.scrollTop);
      }
    };
  }, [viewKey, scrollable]);

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className={`h-full w-full ${
        scrollable ? 'overflow-y-auto overflow-x-hidden no-scrollbar' : 'overflow-hidden'
      } ${padding ? 'px-3 py-3' : ''} ${isActive ? 'block' : 'hidden'} ${className}`}
      id={`view-scroll-container-${viewKey}`}
    >
      {children}
    </div>
  );
};
