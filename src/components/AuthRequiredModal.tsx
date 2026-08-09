import React, { useState } from 'react';
import { X, ShieldAlert, Lock, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const AuthRequiredModal: React.FC = () => {
  const { showAuthModal, authModalReason, closeAuthRequiredModal, signInWithGoogle, authError } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);

  if (!showAuthModal) return null;

  const handleGoogleClick = async () => {
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-gradient-to-b from-[#141A26] via-[#0F141F] to-[#0A0E17] border border-[#D4AF37]/60 rounded-3xl p-5 shadow-2xl relative space-y-4 text-white text-center">
        
        {/* Close Button */}
        <button
          onClick={closeAuthRequiredModal}
          className="absolute top-4 right-4 p-2 rounded-full bg-black/40 text-gray-400 hover:text-white border border-gray-800"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Symbol Icon */}
        <div className="flex justify-center pt-2">
          <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-[#D4AF37] shadow-lg">
            <Lock className="w-8 h-8" />
          </div>
        </div>

        {/* Brand & Title */}
        <div className="space-y-1">
          <AfriSOSLogo variant="compact" size="sm" className="justify-center" />
          <h2 className="text-base font-extrabold font-serif text-white pt-1">
            Compte AfriSOS Requis
          </h2>
          <p className="text-xs text-[#D4AF37] font-semibold">
            {authModalReason || "Cette fonctionnalité nécessite un compte AfriSOS."}
          </p>
        </div>

        <p className="text-[11px] text-gray-300 leading-relaxed px-2">
          Connectez-vous rapidement avec votre compte Google pour publier des alertes, gagner des points de confiance et rejoindre la communauté des Sentinelles.
        </p>

        {/* Error message if any */}
        {authError && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-medium">
            {authError}
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          {/* Official Google Sign-In Button */}
          <button
            onClick={handleGoogleClick}
            disabled={isSigningIn}
            className="w-full py-3 px-4 rounded-2xl bg-white text-gray-900 font-extrabold text-xs flex items-center justify-center gap-3 shadow-lg hover:bg-gray-100 active:scale-98 transition-all disabled:opacity-60"
          >
            {isSigningIn ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                Connexion en cours...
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

          {/* Guest cancel button */}
          <button
            onClick={closeAuthRequiredModal}
            className="w-full py-2.5 rounded-2xl bg-black/40 text-gray-400 hover:text-white font-bold text-xs border border-gray-800 transition-all"
          >
            Annuler (Rester Invité)
          </button>
        </div>

        <p className="text-[10px] text-gray-500 pt-1">
          Vous pourrez également vous connecter à tout moment depuis le profil.
        </p>

      </div>
    </div>
  );
};
