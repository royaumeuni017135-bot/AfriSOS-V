import React, { useState, useEffect } from 'react';
import { ShieldAlert, Crown, LogOut, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SuperFounderDashboardView } from '../Views/SuperFounderDashboardView';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FOUNDER_EMAIL } from '../../services/SentinelService';

export const FounderStandalonePage: React.FC = () => {
  const { user, firebaseUser, loading, signInWithGoogle, signInWithApple, signOutUser, authError } = useAuth();
  const [accessRefused, setAccessRefused] = useState(false);
  const [localVerifying, setLocalVerifying] = useState(false);

  const AUTHORIZED_EMAIL = FOUNDER_EMAIL;

  useEffect(() => {
    // Check access when auth changes
    if (firebaseUser || user?.email) {
      const email = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
      if (email === AUTHORIZED_EMAIL) {
        setAccessRefused(false);
      } else {
        setAccessRefused(true);
        // Automatic logout as requested: "déconnecte la session"
        setTimeout(() => {
          signOutUser();
        }, 3000);
      }
    } else {
      setAccessRefused(false);
    }
  }, [firebaseUser, user?.email, signOutUser]);

  const handleGoogleLogin = async () => {
    try {
      setLocalVerifying(true);
      await signInWithGoogle();
    } catch (err) {
      console.error('Google login failed:', err);
    } finally {
      setLocalVerifying(false);
    }
  };

  const handleAppleLogin = async () => {
    try {
      setLocalVerifying(true);
      await signInWithApple();
    } catch (err) {
      console.error('Apple login failed:', err);
    } finally {
      setLocalVerifying(false);
    }
  };

  if (loading || localVerifying) {
    return (
      <div className="fixed inset-0 bg-[#050505] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-12 h-12 text-[#D4AF37] animate-spin" />
        <p className="text-[#D4AF37] font-mono text-xs uppercase tracking-widest animate-pulse">
          Authentification...
        </p>
      </div>
    );
  }

  // If unauthorized email
  if (accessRefused) {
    return (
      <div className="fixed inset-0 bg-[#050505] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 mb-6">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter">Accès refusé</h1>
        <p className="text-gray-400 text-sm max-w-xs mb-8">
          Votre identité ne correspond pas aux privilèges requis pour accéder à cet espace d'administration.
        </p>
        <div className="w-full max-w-xs h-1 bg-gray-900 rounded-full overflow-hidden">
          <div className="h-full bg-red-500 animate-progress-fast" />
        </div>
        <p className="mt-4 text-[10px] text-gray-600 font-mono">DÉCONNEXION AUTOMATIQUE EN COURS...</p>
      </div>
    );
  }

  // If not logged in
  if (!firebaseUser && !user?.email) {
    return (
      <div className="fixed inset-0 bg-[#050505] flex flex-col items-center justify-center p-6">
        {/* Cinematic Entrance */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
          <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[150%] aspect-square bg-gradient-radial from-[#D4AF37]/20 to-transparent blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full">
          <div className="mb-12 flex flex-col items-center">
            <div className="p-4 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl mb-6 shadow-2xl">
              <AfriSOSLogo variant="symbol" size="lg" />
            </div>
            <h1 className="text-2xl font-black text-white text-center tracking-tighter">
              Admin Portal
            </h1>
            <p className="text-gray-500 font-mono text-[9px] uppercase tracking-[0.2em] mt-1">
              Restricted Access Layer
            </p>
          </div>

          <div className="w-full space-y-3">
            {authError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] text-center font-medium mb-2">
                {authError}
              </div>
            )}
            <button
              onClick={handleGoogleLogin}
              className="w-full py-4 px-6 rounded-2xl bg-white text-black font-black flex items-center justify-between group transition-all active:scale-95 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span className="text-xs uppercase tracking-wider">Continuer avec Google</span>
              </div>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              onClick={handleAppleLogin}
              className="w-full py-4 px-6 rounded-2xl bg-[#D4AF37] text-black font-black flex items-center justify-between group transition-all active:scale-95 shadow-lg shadow-[#D4AF37]/10"
            >
              <div className="flex items-center gap-3">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                </svg>
                <span className="text-xs uppercase tracking-wider">Continuer avec Apple</span>
              </div>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            <p className="text-center text-[10px] text-gray-500 font-medium pt-2">
              Accès strictement réservé. Toute tentative d'intrusion non autorisée sera journalisée.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // If logged in and authorized
  return (
    <div className="fixed inset-0 z-50 bg-[#050505] text-white overflow-hidden">
      <SuperFounderDashboardView 
        onBack={() => {
          // In standalone mode, back button could just redirect to root or logout
          window.location.href = '/';
        }}
        initialTab="overview"
        initialDeploymentTab="preview"
        skipAnimation={true}
        appOnly={false}
      />
    </div>
  );
};
