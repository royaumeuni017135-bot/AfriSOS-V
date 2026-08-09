import React, { useState } from 'react';
import { Shield, Sparkles, UserCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const OnboardingScreen: React.FC = () => {
  const { showOnboarding, signInWithGoogle, continueAsGuest, authError } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);

  if (!showOnboarding) return null;

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000] p-4 overflow-y-auto animate-in fade-in duration-300">
      
      {/* Background radial gold glow */}
      <div className="absolute inset-0 bg-radial from-[#D4AF37]/10 via-transparent to-transparent pointer-events-none" />

      <div className="w-full max-w-sm bg-gradient-to-b from-[#141B28] via-[#0F141F] to-[#000000] border border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl relative space-y-6 text-white text-center my-auto">
        
        {/* Brand Header */}
        <div className="space-y-3 pt-2">
          <AfriSOSLogo variant="full" size="lg" showTagline={false} />
          
          <div className="space-y-1">
            <h1 className="text-xl font-black font-serif text-white tracking-wide">
              Bienvenue sur AfriSOS
            </h1>
            <p className="text-xs text-[#D4AF37] font-extrabold uppercase tracking-widest">
              Votre sécurité. Notre communauté.
            </p>
          </div>
        </div>

        {/* Value Proposition Highlights */}
        <div className="p-3.5 rounded-2xl bg-black/50 border border-gray-800 text-left space-y-2.5 text-xs text-gray-300">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Alertes géolocalisées en temps réel</span>
          </div>
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Réseau de Sentinelles de quartier</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Assistance intelligente et mode hors-ligne</span>
          </div>
        </div>

        {/* Display Auth Error if any */}
        {authError && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-medium">
            {authError}
          </div>
        )}

        {/* Action Choice Buttons */}
        <div className="space-y-3">
          
          {/* Primary: Google Sign-In */}
          <button
            onClick={handleGoogleSignIn}
            disabled={isSigningIn}
            className="w-full py-3.5 px-4 rounded-2xl bg-white text-gray-900 font-extrabold text-xs flex items-center justify-center gap-3 shadow-xl hover:bg-gray-100 active:scale-98 transition-all disabled:opacity-60"
          >
            {isSigningIn ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                Connexion Google...
              </span>
            ) : (
              <>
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

          {/* Secondary: Guest Mode */}
          <button
            onClick={continueAsGuest}
            className="w-full py-3 px-4 rounded-2xl bg-black/40 hover:bg-gray-900 text-[#D4AF37] border border-[#D4AF37]/50 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-98"
          >
            <span>Continuer en tant qu'invité</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <p className="text-[10px] text-gray-400 italic pt-1">
            Vous pourrez créer votre profil plus tard.
          </p>

        </div>

      </div>
    </div>
  );
};
