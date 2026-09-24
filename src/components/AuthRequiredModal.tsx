import React, { useState } from 'react';
import { X, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const AuthRequiredModal: React.FC = () => {
  const { showAuthModal, authModalReason, closeAuthRequiredModal, signInWithGoogle, signInWithApple, authError } = useAuth();
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSigningInApple, setIsSigningInApple] = useState(false);

  if (!showAuthModal) return null;

  const handleGoogleClick = async () => {
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAppleClick = async () => {
    setIsSigningInApple(true);
    try {
      await signInWithApple();
    } finally {
      setIsSigningInApple(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 dark:bg-black/85 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[#FFFDF8] dark:bg-[#0A0A0A] text-[#171513] dark:text-white border border-[#E5E0D5] dark:border-[#D4AF37]/30 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl relative space-y-4 text-center animate-bottom-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Close Button */}
        <button
          onClick={closeAuthRequiredModal}
          className="absolute top-4 right-4 p-2.5 rounded-full bg-[#F7F4EC] dark:bg-white/10 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Symbol Icon */}
        <div className="flex justify-center pt-2">
          <div className="w-14 h-14 rounded-2xl bg-[#F7F4EC] dark:bg-gradient-to-br dark:from-[#2D220E] dark:via-[#1A160D] dark:to-[#0A0A0A] border border-[#D4AF37]/40 text-[#A98720] dark:text-[#D4AF37] shadow-md flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
        </div>

        {/* Brand & Title */}
        <div className="space-y-1 flex flex-col items-center">
          <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-[#3A3A3A] border border-[#E5E0D5] dark:border-white/10 shadow-xs mx-auto">
            <AfriSOSLogo variant="compact" size="sm" className="justify-center" />
          </div>
          <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white pt-1">
            Compte AfriSOS Requis
          </h2>
          <p className="text-xs text-[#A98720] dark:text-[#D4AF37] font-bold">
            {authModalReason || "Cette fonctionnalité nécessite un compte AfriSOS."}
          </p>
        </div>

        <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed px-1">
          Connectez-vous rapidement avec votre compte Google ou Apple pour publier des alertes, gagner des points de confiance et rejoindre la communauté des Sentinelles.
        </p>

        {/* Error message if any */}
        {authError && (
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
            {authError}
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          {/* Official Google Sign-In Button */}
          <button
            onClick={handleGoogleClick}
            disabled={isSigningInGoogle}
            className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-white text-gray-900 font-black text-xs flex items-center justify-center gap-3 shadow-md hover:bg-gray-50 border border-gray-300 dark:border-gray-700 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
          >
            {isSigningInGoogle ? (
              <span className="flex items-center gap-2 font-bold">
                <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                Connexion Google...
              </span>
            ) : (
              <>
                {/* Official SVG Google G Icon */}
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continuer avec Google</span>
              </>
            )}
          </button>

          {/* Apple Sign-In Button */}
          <button
            onClick={handleAppleClick}
            disabled={isSigningInApple}
            className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-[#171513] dark:bg-white text-white dark:text-black border border-black dark:border-white font-black text-xs flex items-center justify-center gap-3 shadow-md hover:bg-black dark:hover:bg-gray-100 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
          >
            {isSigningInApple ? (
              <span className="flex items-center gap-2 font-bold">
                <span className="w-4 h-4 border-2 border-white dark:border-black border-t-transparent rounded-full animate-spin" />
                Connexion Apple...
              </span>
            ) : (
              <>
                <svg className="w-4 h-4 fill-current shrink-0 text-white dark:text-black" viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                </svg>
                <span>Continuer avec Apple</span>
              </>
            )}
          </button>

          {/* Guest cancel button */}
          <button
            onClick={closeAuthRequiredModal}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#F2EFE8] dark:bg-white/10 text-[#171513] dark:text-gray-200 hover:bg-[#EAE6DC] dark:hover:bg-white/15 font-black text-xs border border-[#D4AF37]/50 dark:border-white/20 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
          >
            Continuer en mode invité
          </button>
        </div>

        <p className="text-[10px] text-[#857F76] dark:text-gray-400 pt-1">
          Vous pourrez également vous connecter à tout moment depuis le profil.
        </p>

      </div>
    </div>
  );
};
