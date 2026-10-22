import React from 'react';

interface AndroidPageLayoutProps {
  header?: React.ReactNode;
  bottomNav?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const AndroidPageLayout: React.FC<AndroidPageLayoutProps> = ({
  header,
  bottomNav,
  children,
  className = '',
}) => {
  return (
    <div 
      className={`w-full max-w-full md:max-w-2xl mx-auto h-[100dvh] flex flex-col relative overflow-hidden bg-[#050505] light:bg-[#FBF9F4] shadow-2xl md:border-x md:border-white/10 light:md:border-[#E5E0D5] ${className}`} 
      id="android-page-layout"
    >
      {header && <header className="shrink-0 z-40 relative">{header}</header>}
      
      <main className="flex-1 w-full relative overflow-hidden flex flex-col z-0">
        {children}
      </main>

      {bottomNav && <footer className="shrink-0 z-20 relative">{bottomNav}</footer>}
    </div>
  );
};
