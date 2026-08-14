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
      {header && <div className="shrink-0 z-20">{header}</div>}
      
      <main className="flex-1 w-full relative overflow-hidden flex flex-col">
        {children}
      </main>

      {bottomNav && <div className="shrink-0 z-20">{bottomNav}</div>}
    </div>
  );
};
