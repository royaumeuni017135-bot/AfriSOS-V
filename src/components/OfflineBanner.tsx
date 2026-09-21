import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const OfflineBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="bg-[#1A140B] text-white text-[11px] font-semibold px-3 py-1.5 flex items-center justify-center gap-2 border-b border-[#D4AF37]/40 shadow-sm animate-in fade-in">
      <div className="p-0.5 rounded-md bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0">
        <AfriSOSLogo variant="symbol" size="sm" />
      </div>
      <WifiOff className="w-3.5 h-3.5 text-[#D4AF37]" />
      <span>AfriSOS Mode Hors Connexion — Données locales sécurisées</span>
    </div>
  );
};
