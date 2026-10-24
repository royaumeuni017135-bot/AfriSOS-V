import React, { useEffect, useRef } from 'react';

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  scrollable?: boolean;
  safeAreaBottom?: boolean; // If true, adds padding to avoid being covered by BottomNav
  restoreScrollKey?: string; // Key to restore scroll position (e.g. for Home view)
}

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  className = '',
  scrollable = true,
  safeAreaBottom = true,
  restoreScrollKey,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore scroll position if restoreScrollKey is provided
  useEffect(() => {
    if (!restoreScrollKey || !containerRef.current) return;

    const savedPosition = sessionStorage.getItem(`scroll_${restoreScrollKey}`);
    if (savedPosition) {
      containerRef.current.scrollTop = parseInt(savedPosition, 10);
    }

    const handleScroll = () => {
      if (containerRef.current) {
        sessionStorage.setItem(`scroll_${restoreScrollKey}`, containerRef.current.scrollTop.toString());
      }
    };

    const element = containerRef.current;
    element.addEventListener('scroll', handleScroll);
    return () => {
      element.removeEventListener('scroll', handleScroll);
    };
  }, [restoreScrollKey]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full flex flex-col ${
        scrollable ? 'overflow-y-auto scroll-smooth' : 'overflow-hidden'
      } ${safeAreaBottom ? 'pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]' : ''} ${className}`}
      id={`page-container-${restoreScrollKey || 'generic'}`}
    >
      <div className={`w-full flex-1 flex flex-col ${className.includes('max-w-none') ? '' : 'max-w-lg mx-auto px-3 py-3 space-y-4'}`}>
        {children}
      </div>
    </div>
  );
};
