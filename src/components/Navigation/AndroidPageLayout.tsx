import React, { useEffect, useRef } from 'react';

interface AndroidPageLayoutProps {
  header?: React.ReactNode;
  bottomNav?: React.ReactNode;
  sidebar?: React.ReactNode;
  rightPanel?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const AndroidPageLayout: React.FC<AndroidPageLayoutProps> = ({
  header,
  bottomNav,
  sidebar,
  rightPanel,
  children,
  className = '',
}) => {
  const sidebarContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sidebarContainerRef.current;
    if (!el) {
      document.documentElement.style.setProperty('--afrisos-sidebar-w', '0px');
      return;
    }

    const updateWidth = () => {
      // getBoundingClientRect reflects the real rendered pixels (288px on desktop, 320px on xl desktop, 0px on mobile)
      const rect = el.getBoundingClientRect();
      const realWidth = rect.width > 0 ? Math.round(rect.width) : 0;
      document.documentElement.style.setProperty('--afrisos-sidebar-w', `${realWidth}px`);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.contentRect ? Math.round(entry.contentRect.width) : 0;
          const rectWidth = el.getBoundingClientRect().width;
          const finalWidth = rectWidth > 0 ? Math.round(rectWidth) : width;
          document.documentElement.style.setProperty('--afrisos-sidebar-w', `${finalWidth}px`);
        }
      });

      ro.observe(el);

      return () => {
        ro.disconnect();
        document.documentElement.style.setProperty('--afrisos-sidebar-w', '0px');
      };
    }

    return () => {
      document.documentElement.style.setProperty('--afrisos-sidebar-w', '0px');
    };
  }, [sidebar]);

  return (
    <div className="w-full h-[100dvh] flex justify-center bg-[#050505] light:bg-[#F5F1E8] overflow-hidden">
      {/* 1. Colonne Gauche Desktop (Menu latéral fixe, width >= 1100px && height >= 700px) */}
      {sidebar && (
        <div ref={sidebarContainerRef} className="hidden desktop:flex shrink-0 w-72 xl:w-80 h-[100dvh] z-30">
          {sidebar}
        </div>
      )}

      {/* 2. Colonne Centrale (Vue actuelle, défile seule, max 820px sur desktop) */}
      <div 
        className={`w-full max-w-full md:max-w-2xl desktop:max-w-[820px] h-[100dvh] flex flex-col relative overflow-hidden bg-[#050505] light:bg-[#FBF9F4] shadow-2xl md:border-x md:border-white/10 light:md:border-[#E5E0D5] ${className}`} 
        id="android-page-layout"
      >
        {header && <header className="shrink-0 z-40 relative">{header}</header>}
        
        <main className="flex-1 w-full relative overflow-hidden flex flex-col z-0">
          {children}
        </main>

        {/* Barre inférieure (affichée uniquement hors mode PC, width < 1100px OU height < 700px) */}
        {bottomNav && <footer className="shrink-0 z-20 relative desktop:hidden">{bottomNav}</footer>}
      </div>

      {/* 3. Colonne Droite Desktop (Carte en direct, alertes & SOS fixe en bas, width >= 1380px && height >= 700px) */}
      {rightPanel && (
        <div className="hidden desktop-xl:flex shrink-0 w-80 xl:w-96 h-[100dvh] z-30">
          {rightPanel}
        </div>
      )}
    </div>
  );
};
