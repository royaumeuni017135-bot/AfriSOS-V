import React, { useEffect, useRef } from 'react';

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  scrollable?: boolean;
  safeAreaBottom?: boolean; // If true, adds padding to avoid being covered by BottomNav
  restoreScrollKey?: string; // Key to restore scroll position (e.g. for Home view)
  preserveScroll?: boolean; // When true, restores saved scroll position; default false (starts at top)
}

export const resetPageScrollPosition = (restoreScrollKey?: string): void => {
  if (restoreScrollKey && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(`scroll_${restoreScrollKey}`);
    } catch {}
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById(`page-container-${restoreScrollKey || 'generic'}`);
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

export const resetPageContainerScroll = resetPageScrollPosition;

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  className = '',
  scrollable = true,
  safeAreaBottom = true,
  restoreScrollKey,
  preserveScroll = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore scroll position ONLY if preserveScroll is true and restoreScrollKey is provided
  useEffect(() => {
    if (!containerRef.current) return;

    if (preserveScroll && restoreScrollKey && typeof sessionStorage !== 'undefined') {
      try {
        const savedPosition = sessionStorage.getItem(`scroll_${restoreScrollKey}`);
        if (savedPosition) {
          containerRef.current.scrollTop = parseInt(savedPosition, 10);
        }
      } catch {}
    } else {
      containerRef.current.scrollTop = 0;
      if (restoreScrollKey && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.removeItem(`scroll_${restoreScrollKey}`);
        } catch {}
      }
    }

    const handleScroll = () => {
      if (containerRef.current && preserveScroll && restoreScrollKey && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem(`scroll_${restoreScrollKey}`, containerRef.current.scrollTop.toString());
        } catch {}
      }
    };

    const element = containerRef.current;
    element.addEventListener('scroll', handleScroll);
    return () => {
      element.removeEventListener('scroll', handleScroll);
    };
  }, [restoreScrollKey, preserveScroll]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full flex flex-col ${
        scrollable ? 'overflow-y-auto no-scrollbar' : 'overflow-hidden'
      } ${safeAreaBottom ? 'pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]' : ''} ${className}`}
      id={`page-container-${restoreScrollKey || 'generic'}`}
    >
      <div className={`w-full flex-1 flex flex-col ${className.includes('max-w-none') ? '' : 'max-w-lg mx-auto px-3 py-3 space-y-4'}`}>
        {children}
      </div>
    </div>
  );
};
