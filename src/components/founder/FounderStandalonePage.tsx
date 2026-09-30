import React, { useState, useEffect } from 'react';
import { ShieldAlert, Crown, LogOut, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SuperFounderDashboardView } from '../Views/SuperFounderDashboardView';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FOUNDER_EMAIL } from '../../services/SentinelService';

export const FounderStandalonePage: React.FC = () => {
  const { user, firebaseUser, loading, signInWithGoogle, signOutUser } = useAuth();
  const [accessRefused, setAccessRefused] = useState(false);
  const [verifying, setVerifying] = useState(false);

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

  const handleLogin = async () => {
    setVerifying(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Login failed:', err);
    } finally {
      setVerifying(false);
    }
  };

  if (loading || verifying) {
    return (
      <div className="fixed inset-0 bg-[#050505] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-12 h-12 text-[#D4AF37] animate-spin" />
        <p className="text-[#D4AF37] font-mono text-xs uppercase tracking-widest animate-pulse">
          Vérification des privilèges souverains...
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
          Votre identité ne correspond pas aux privilèges requis pour accéder au Trône de Sylvester.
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
            <h1 className="text-3xl font-black text-white text-center font-serif tracking-tight">
              The Throne
            </h1>
            <p className="text-[#D4AF37] font-mono text-[10px] uppercase tracking-[0.3em] mt-1">
              Sylvester Founder Access
            </p>
          </div>

          <div className="w-full space-y-4">
            <button
              onClick={handleLogin}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black flex items-center justify-between group hover:shadow-[0_0_30px_rgba(212,175,55,0.3)] transition-all active:scale-95"
            >
              <div className="flex items-center gap-3">
                <Crown className="w-5 h-5" />
                <span className="text-sm">S'AUTHENTIFIER</span>
              </div>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>

            <p className="text-center text-[10px] text-gray-500 font-medium">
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
