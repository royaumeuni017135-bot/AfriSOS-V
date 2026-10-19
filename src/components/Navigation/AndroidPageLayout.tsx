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
    <div className={`w-full max-w-lg mx-auto h-[100dvh] flex flex-col relative overflow-hidden bg-[#050505] light:bg-[#FBF9F4] ${className}`} id="android-page-layout">
      {header && <header className="shrink-0 z-40 relative">{header}</header>}
      
      <main className="flex-1 w-full relative overflow-hidden flex flex-col z-0">
        {children}
      </main>

      {bottomNav && <footer className="shrink-0 z-20 relative">{bottomNav}</footer>}
    </div>
  );
};
