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
      className={`fixed inset-0 z-[9999] bg-[#000000] flex flex-col items-center justify-center p-6 transition-opacity duration-300 ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="space-y-6 animate-in zoom-in-95 duration-300 text-center">
        {/* Centered Animated Logo */}
        <AfriSOSLogo
          variant="full"
          theme="dark"
          size="xl"
          showTagline={true}
          animated={true}
        />

        {/* Subtle Progress Bar */}
        <div className="w-32 h-1 bg-gray-800 rounded-full mx-auto overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] animate-pulse rounded-full w-full" />
        </div>
      </div>
    </div>
  );
};
