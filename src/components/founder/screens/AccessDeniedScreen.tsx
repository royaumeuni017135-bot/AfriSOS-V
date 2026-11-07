import React from 'react';
import { Crown, ShieldAlert, LogOut, ArrowLeft } from 'lucide-react';

interface AccessDeniedScreenProps {
  isUserLoggedIn: boolean;
  currentUserEmail: string;
  SUPER_FOUNDER_EMAIL: string;
  signInWithGoogle: () => void;
  signOutUser: (onConfirmedCallback?: () => void) => void;
  onBack: () => void;
}

export const AccessDeniedScreen: React.FC<AccessDeniedScreenProps> = ({
  isUserLoggedIn,
  currentUserEmail,
  SUPER_FOUNDER_EMAIL,
  signInWithGoogle,
  signOutUser,
  onBack
}) => {
  return (
    <div className="w-full h-[100vh] h-[100dvh] afrisos-dvh afrisos-ios-dvh flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans overflow-y-auto selection:bg-[#D4AF37]/30">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#D4AF37]/10 via-[#030509]/90 to-[#030509] pointer-events-none" />

      <div className="w-full max-w-lg p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#1C160B] via-[#111722] to-[#080B12] border-2 border-[#D4AF37] shadow-[0_0_50px_rgba(212,175,55,0.25)] text-center space-y-6 relative overflow-hidden z-10 animate-in fade-in duration-300">
        
        <div className="relative inline-block">
          <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.4)]">
            {isUserLoggedIn ? (
              <ShieldAlert className="w-10 h-10 text-red-500 animate-bounce" />
            ) : (
              <Crown className="w-10 h-10 text-[#D4AF37] animate-pulse" />
            )}
          </div>
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-black font-mono font-black text-[9px] tracking-widest uppercase shadow">
            {isUserLoggedIn ? 'INTERDIT' : 'SÉCURISÉ'}
          </span>
        </div>

        <div className="space-y-2">
          <span className="text-[10px] font-mono font-black tracking-widest text-[#D4AF37] uppercase bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
            Centre de contrôle AfriSOS
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-serif text-white tracking-wide">
            {isUserLoggedIn ? '⛔ ACCÈS REFUSÉ' : '🔐 THE THRONE'}
          </h1>
          <p className="text-xs text-gray-300 leading-relaxed max-w-sm mx-auto font-medium">
            {isUserLoggedIn 
              ? `Ce centre est réservé exclusivement au Fondateur AfriSOS (${SUPER_FOUNDER_EMAIL}).`
              : `Authentification requise avec le compte Fondateur officiel (${SUPER_FOUNDER_EMAIL}).`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-black/70 border border-gray-800 text-left text-xs space-y-2">
          <div className="flex items-center justify-between text-gray-400 font-mono text-[11px]">
            <span>Session active :</span>
            <span className={`font-bold ${isUserLoggedIn ? 'text-amber-400' : 'text-gray-400'}`}>
              {currentUserEmail || 'Non connecté'}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 italic pt-1">
            Connexion Firebase officielle requise avec l'adresse du Fondateur ({SUPER_FOUNDER_EMAIL}).
          </p>
        </div>

        <div className="space-y-3 pt-1">
          {!isUserLoggedIn ? (
            <button
              onClick={signInWithGoogle}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-white via-gray-100 to-white hover:opacity-95 text-gray-900 font-black text-xs flex items-center justify-center gap-2.5 shadow-xl transition-all active:scale-[0.99]"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>CONTINUER AVEC GOOGLE</span>
            </button>
          ) : (
            <button
              onClick={() => {
                signOutUser(signInWithGoogle);
              }}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-xl hover:brightness-110 transition-all active:scale-[0.99]"
            >
              <LogOut className="w-4 h-4" />
              <span>SE CONNECTER AVEC LE COMPTE FONDATEUR</span>
            </button>
          )}
        </div>

        <button
          onClick={onBack}
          className="text-xs text-gray-400 hover:text-white flex items-center justify-center gap-1.5 mx-auto pt-2 group transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>Quitter et retourner à l'application citoyenne</span>
        </button>
      </div>
    </div>
  );
};
