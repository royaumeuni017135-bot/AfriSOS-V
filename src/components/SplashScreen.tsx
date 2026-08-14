import React, { useEffect, useState } from 'react';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

interface SplashScreenProps {
  onFinish?: () => void;
  minDurationMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ 
  onFinish, 
  minDurationMs = 1200 
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setIsFading(true);
    }, minDurationMs);

    const finishTimer = setTimeout(() => {
      setIsVisible(false);
      if (onFinish) onFinish();
    }, minDurationMs + 300);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(finishTimer);
    };
  }, [minDurationMs, onFinish]);

  if (!isVisible) return null;

  return (
    <div 
      className={`fixed inset-0 z-[9999] bg-[#050505] flex flex-col items-center justify-center p-6 transition-opacity duration-500 select-none ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative space-y-7 text-center flex flex-col items-center">
        {/* Subtle Background Radial Glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-[#D4AF37]/10 rounded-full blur-3xl pointer-events-none animate-pulse" />

        {/* Centered Animated Royal Emblem */}
        <div className="relative transform transition-all duration-700 ease-out animate-in fade-in slide-in-from-bottom-4">
          <AfriSOSLogo
            variant="full"
            theme="dark"
            size="xl"
            showTagline={true}
            animated={false}
          />
        </div>

        {/* Security Infrastructure Sub-label */}
        <div className="space-y-2 animate-in fade-in duration-500 delay-200">
          <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#D4AF37]/90 block">
            Infrastructure & Renseignement Territorial
          </span>
          
          {/* Subtle Progress Track */}
          <div className="w-36 h-1 bg-white/10 rounded-full mx-auto overflow-hidden border border-[#D4AF37]/20">
            <div className="h-full bg-gradient-to-r from-[#D4AF37] via-[#FFF5D0] to-[#A98720] rounded-full w-full animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
};
