import React from 'react';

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
  return (
    <div className="w-full h-[100dvh] flex justify-center bg-[#050505] light:bg-[#F5F1E8] overflow-hidden">
      {/* 1. Colonne Gauche Desktop (Menu latéral fixe, width >= 900px && height >= 600px) */}
      {sidebar && (
        <div className="hidden desktop:flex shrink-0 w-72 xl:w-80 h-[100dvh] z-30">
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

        {/* Barre inférieure (affichée uniquement hors mode PC) */}
        {bottomNav && <footer className="shrink-0 z-20 relative desktop:hidden">{bottomNav}</footer>}
      </div>

      {/* 3. Colonne Droite Desktop (Carte en direct, alertes & SOS fixe en bas, width >= 1280px && height >= 600px) */}
      {rightPanel && (
        <div className="hidden desktop-xl:flex shrink-0 w-80 xl:w-96 h-[100dvh] z-30">
          {rightPanel}
        </div>
      )}
    </div>
  );
};
