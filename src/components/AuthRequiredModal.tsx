import React, { useState } from 'react';
import { X, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const AuthRequiredModal: React.FC = () => {
  const { showAuthModal, authModalReason, closeAuthRequiredModal, signInWithGoogle, signInWithApple, authError, systemConfig } = useAuth();
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSigningInApple, setIsSigningInApple] = useState(false);

  if (!showAuthModal) return null;

  const isGoogleDisabled = systemConfig && systemConfig.googleLoginEnabled === false;
  const isAppleDisabled = systemConfig && systemConfig.appleLoginEnabled === false;

  const handleGoogleClick = async () => {
    if (isGoogleDisabled) return;
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAppleClick = async () => {
    if (isAppleDisabled) return;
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
        className="w-full max-w-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/35 light:border-[var(--card-border)] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl relative space-y-4 text-center animate-bottom-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Close Button */}
        <button
          onClick={closeAuthRequiredModal}
          className="absolute top-4 right-4 p-2.5 rounded-full bg-white/5 light:bg-black/5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--card-border)] min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Symbol Icon */}
        <div className="flex justify-center pt-2">
          <div className="w-14 h-14 rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/40 text-[var(--gold)] shadow-md flex items-center justify-center">
            <Lock className="w-7 h-7 text-[var(--gold)]" />
          </div>
        </div>

        {/* Brand & Title */}
        <div className="space-y-1 flex flex-col items-center">
          <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--card-border)] shadow-xs mx-auto">
            <AfriSOSLogo variant="compact" size="sm" className="justify-center" />
          </div>
          <h2 className="text-base sm:text-lg font-black font-serif text-[var(--text-primary)] pt-1">
            Compte AfriSOS Requis
          </h2>
          <p className="text-xs text-[var(--gold)] font-bold">
            {authModalReason || "Cette fonctionnalité nécessite un compte AfriSOS."}
          </p>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed px-1">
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
          {/* Official Google Sign-In Button (Blanc, Texte noir, Logo 4 couleurs officiel) */}
          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={isSigningInGoogle || isGoogleDisabled}
            className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer ${
              isGoogleDisabled 
                ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-700 cursor-not-allowed' 
                : 'bg-white text-gray-900 border-gray-300 dark:border-gray-200 hover:bg-gray-50'
            }`}
          >
            {isSigningInGoogle ? (
              <span className="flex items-center gap-2 font-bold text-gray-900">
                <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                <span>Connexion Google...</span>
              </span>
            ) : (
              <>
                {/* Official SVG Google G Icon */}
                <svg className={`w-4 h-4 shrink-0 ${isGoogleDisabled ? 'opacity-30' : ''}`} viewBox="0 0 24 24">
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
                <span className="font-black">
                  {isGoogleDisabled ? 'Google (Indisponible pour le moment)' : 'Continuer avec Google'}
                </span>
              </>
            )}
          </button>

          {/* Official Apple Sign-In Button */}
          <button
            type="button"
            onClick={handleAppleClick}
            disabled={isSigningInApple || isAppleDisabled}
            className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer ${
              isAppleDisabled
                ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-700 cursor-not-allowed'
                : 'bg-black dark:bg-white text-white dark:text-black border-black dark:border-gray-200'
            }`}
          >
            {isSigningInApple ? (
              <span className="flex items-center gap-2 font-bold">
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                <span>Connexion Apple...</span>
              </span>
            ) : (
              <>
                <svg className={`w-4 h-4 shrink-0 fill-current text-current`} viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                </svg>
                <span className="font-black">
                  {isAppleDisabled ? 'Apple (Indisponible pour le moment)' : 'Continuer avec Apple'}
                </span>
              </>
            )}
          </button>

          {/* Guest cancel button */}
          <button
            type="button"
            onClick={closeAuthRequiredModal}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-black/5 dark:bg-white/10 text-[var(--text-primary)] hover:bg-black/10 dark:hover:bg-white/15 font-black text-xs border border-[var(--card-border)] active:scale-[0.98] transition-all cursor-pointer shadow-xs"
          >
            Continuer en mode invité
          </button>
        </div>

        <p className="text-[10px] text-[var(--text-muted)] pt-1">
          Vous pourrez également vous connecter à tout moment depuis le profil.
        </p>

      </div>
    </div>
  );
};
