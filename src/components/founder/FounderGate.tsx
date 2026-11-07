import React, { useState, useEffect } from 'react';
import { Crown, ShieldAlert, KeyRound, Lock, ArrowLeft, RefreshCw, AlertOctagon } from 'lucide-react';
import { verifyFounderPin, recordFailedAttempt, resetSecurityState, getSecurityState } from './founderSecurity';
import { createFounderSession } from './founderSession';

interface FounderGateProps {
  founderEmail: string;
  onSuccess: () => void;
  onBack: () => void;
  onAddAuditLog?: (action: string, category: 'security') => void;
}

export const FounderGate: React.FC<FounderGateProps> = ({
  founderEmail,
  onSuccess,
  onBack,
  onAddAuditLog
}) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [secState, setSecState] = useState(getSecurityState());
  const [lockoutTimer, setLockoutTimer] = useState<number>(0);

  // Update lockout countdown timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (secState.isLocked && secState.lockoutEndTime) {
      interval = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((secState.lockoutEndTime! - Date.now()) / 1000));
        setLockoutTimer(remaining);
        if (remaining === 0) {
          setSecState(getSecurityState());
          setErrorMsg(null);
        }
      }, 1000);
    } else {
      setLockoutTimer(0);
    }
    return () => clearInterval(interval);
  }, [secState.isLocked, secState.lockoutEndTime]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (secState.isLocked) return;

    if (!pinInput.trim()) {
      setErrorMsg('Veuillez saisir votre code de sécurité.');
      return;
    }

    setIsVerifying(true);
    setErrorMsg(null);

    try {
      const isValid = await verifyFounderPin(pinInput);

      if (isValid) {
        resetSecurityState();
        createFounderSession(founderEmail);
        if (onAddAuditLog) {
          onAddAuditLog(`Déverrouillage réso-souverain réussi pour ${founderEmail}`, 'security');
        }
        setIsVerifying(false);
        onSuccess();
      } else {
        const updatedState = recordFailedAttempt();
        setSecState(updatedState);
        setIsVerifying(false);
        setPinInput('');

        if (updatedState.isLocked) {
          setErrorMsg('Trois tentatives infructueuses. Verrouillage temporaire de 60 secondes.');
          if (onAddAuditLog) {
            onAddAuditLog(`Verrouillage temporaire du Trône suite à 3 échecs pour ${founderEmail}`, 'security');
          }
        } else {
          const remaining = 3 - updatedState.failedAttempts;
          setErrorMsg(`Code incorrect. ${remaining} tentative${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}.`);
          if (onAddAuditLog) {
            onAddAuditLog(`Saisie d'un code incorrect pour le Trône par ${founderEmail}`, 'security');
          }
        }
      }
    } catch (err) {
      setIsVerifying(false);
      setErrorMsg('Erreur de vérification réseau.');
    }
  };

  return (
    <div className="w-full h-[100vh] h-[100dvh] afrisos-dvh afrisos-ios-dvh flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans overflow-y-auto selection:bg-[#D4AF37]/30 z-50">
      {/* Background Decorative Aura */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#D4AF37]/15 via-[#030509]/90 to-[#030509] pointer-events-none" />

      <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#1C160B] via-[#111722] to-[#080B12] border-2 border-[#D4AF37] shadow-[0_0_50px_rgba(212,175,55,0.35)] text-center space-y-6 relative overflow-hidden z-10 animate-in fade-in duration-300">
        
        {/* Blason Royal */}
        <div className="relative inline-block">
          <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#D4AF37] shadow-[0_0_30px_rgba(212,175,55,0.5)]">
            {secState.isLocked ? (
              <Lock className="w-9 h-9 text-red-500 animate-pulse" />
            ) : (
              <Crown className="w-10 h-10 text-[#D4AF37] animate-pulse" />
            )}
          </div>
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-black font-mono font-black text-[9px] tracking-widest uppercase shadow">
            {secState.isLocked ? 'VERROUILLÉ' : 'FOUNDER GATE'}
          </span>
        </div>

        {/* Header Texts */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-mono font-black tracking-widest text-[#D4AF37] uppercase bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
            CENTRALE SOUVERAINE AFRISOS
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-serif text-white tracking-widest uppercase">
            THE THRONE
          </h1>
          <p className="text-xs font-mono text-gray-300 font-semibold">
            Vérification Founder requise
          </p>
        </div>

        {/* Active Session Info */}
        <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 text-left text-xs space-y-1">
          <div className="flex items-center justify-between text-gray-400 font-mono text-[11px]">
            <span>Identité vérifiée :</span>
            <span className="font-bold text-[#D4AF37]">{founderEmail}</span>
          </div>
        </div>

        {/* Error / Lockout Banner */}
        {errorMsg && (
          <div className={`p-3.5 rounded-2xl border text-xs text-left font-semibold flex items-center gap-2.5 ${
            secState.isLocked 
              ? 'bg-red-950/40 border-red-500/80 text-red-300' 
              : 'bg-amber-950/40 border-amber-500/80 text-amber-300'
          }`}>
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <div>
              <p>{errorMsg}</p>
              {secState.isLocked && lockoutTimer > 0 && (
                <span className="text-[10px] font-mono text-red-400 block pt-1 font-bold">
                  Déverrouillage automatique dans {lockoutTimer}s...
                </span>
              )}
            </div>
          </div>
        )}

        {/* PIN Entry Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1 text-left">
            <label className="text-[10px] font-mono font-bold text-gray-400 uppercase tracking-wider block">
              Code de sécurité souverain
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                placeholder="Saisissez le code PIN..."
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                disabled={secState.isLocked || isVerifying}
                autoFocus
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-gray-900/90 border border-gray-700 text-sm font-mono text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all disabled:opacity-50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={secState.isLocked || isVerifying}
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] text-black font-black text-xs uppercase tracking-wider hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_0_20px_rgba(212,175,55,0.4)] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isVerifying ? (
              <>
                <RefreshCw className="w-4 h-4 text-black animate-spin" />
                <span>Vérification...</span>
              </>
            ) : (
              <>
                <Crown className="w-4 h-4 text-black" />
                <span>Déverrouiller</span>
              </>
            )}
          </button>
        </form>

        {/* Back Link */}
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
