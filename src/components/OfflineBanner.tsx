import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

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
    <div className="bg-amber-600/90 backdrop-blur text-white text-[11px] font-semibold px-3 py-1.5 flex items-center justify-center gap-2 border-b border-amber-500/50 shadow-sm animate-in fade-in">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Mode Hors Connexion — Données locales sauvegardées actives</span>
    </div>
  );
};
