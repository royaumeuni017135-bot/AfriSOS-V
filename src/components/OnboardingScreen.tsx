import React, { useState } from 'react';
import { Shield, Sparkles, UserCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export const OnboardingScreen: React.FC = () => {
  const { showOnboarding, signInWithGoogle, signInWithApple, continueAsGuest, authError } = useAuth();
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSigningInApple, setIsSigningInApple] = useState(false);

  if (!showOnboarding) return null;

  const handleGoogleSignIn = async () => {
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAppleSignIn = async () => {
    setIsSigningInApple(true);
    try {
      await signInWithApple();
    } finally {
      setIsSigningInApple(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/90 light:bg-black/40 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-300">
      
      {/* Background radial gold glow */}
      <div className="absolute inset-0 bg-radial from-[#D4AF37]/10 via-transparent to-transparent pointer-events-none" />

      <div className="w-full max-w-sm bg-gradient-to-b from-[#1A1A1A] via-[#0E0E0E] to-[#000000] light:from-[#FFFFFF] light:via-[#FAF7F0] light:to-[#FAF7F0] border border-[#D4AF37]/50 light:border-[#D4AF37]/30 rounded-3xl p-6 shadow-2xl relative space-y-6 text-white light:text-[#171513] text-center my-auto animate-bottom-sheet">
        
        {/* Brand Header */}
        <div className="space-y-3 pt-2 flex flex-col items-center">
          <div className="p-4 rounded-2xl bg-[#3A3A3A] light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] shadow-md flex items-center justify-center">
            <AfriSOSLogo variant="full" size="lg" showTagline={false} />
          </div>
          
          <div className="space-y-1">
            <h1 className="text-xl font-black font-serif text-white light:text-[#171513] tracking-wide">
              Bienvenue sur AfriSOS
            </h1>
            <p className="text-xs text-[#D4AF37] font-extrabold uppercase tracking-widest">
              Votre sécurité. Notre communauté.
            </p>
          </div>
        </div>

        {/* Value Proposition Highlights */}
        <div className="p-3.5 rounded-2xl bg-black/50 light:bg-white border border-gray-800 light:border-[#E5E0D5] text-left space-y-2.5 text-xs text-gray-300 light:text-[#57524D]">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Alertes géolocalisées en temps réel</span>
          </div>
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-4 h-4 text-emerald-400 light:text-emerald-700 shrink-0" />
            <span>Réseau de Sentinelles de quartier</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 light:text-amber-700 shrink-0" />
            <span>Assistance intelligente et mode hors-ligne</span>
          </div>
        </div>

        {/* Display Auth Error if any */}
        {authError && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 light:text-red-700 text-[10px] font-medium">
            {authError}
          </div>
        )}

        {/* Action Choice Buttons */}
        <div className="space-y-3">
          
          {/* Primary: Google Sign-In */}
          <button
            onClick={handleGoogleSignIn}
            disabled={isSigningInGoogle}
            className="w-full py-3.5 px-4 rounded-2xl bg-white light:bg-[#FAF7F0] text-gray-900 light:text-[#171513] border border-transparent light:border-[#E5E0D5] font-extrabold text-xs flex items-center justify-center gap-3 shadow-xl hover:bg-gray-100 light:hover:bg-[#E5E0D5] active:scale-98 transition-all disabled:opacity-60"
          >
            {isSigningInGoogle ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-gray-900 light:border-black border-t-transparent rounded-full animate-spin" />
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

          {/* Apple Sign-In Button */}
          <button
            onClick={handleAppleSignIn}
            disabled={isSigningInApple}
            className="w-full py-3.5 px-4 rounded-2xl bg-black light:bg-[#171513] text-white border border-gray-700 light:border-black font-extrabold text-xs flex items-center justify-center gap-3 shadow-xl hover:bg-gray-900 active:scale-98 transition-all disabled:opacity-60"
          >
            {isSigningInApple ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Connexion Apple...
              </span>
            ) : (
              <>
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                </svg>
                <span>Continuer avec Apple</span>
              </>
            )}
          </button>

          {/* Secondary: Guest Mode */}
          <button
            onClick={continueAsGuest}
            className="w-full py-3 px-4 rounded-2xl bg-black/40 light:bg-black/5 hover:bg-gray-900 light:hover:bg-black/10 text-[#D4AF37] border border-[#D4AF37]/50 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-98"
          >
            <span>Continuer en tant qu'invité</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic pt-1">
            Vous pourrez créer votre profil plus tard.
          </p>

        </div>

      </div>
    </div>
  );
};
