import React, { useState, useEffect, useCallback } from 'react';
import { 
  ShieldAlert, 
  ShieldCheck, 
  KeyRound, 
  ScanFace, 
  Fingerprint, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  CheckCircle2, 
  Loader2, 
  Lock,
  Sun,
  Moon,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FounderCenter } from './FounderCenter';
import { EnsureFounderAudioProvider } from '../../context/FounderAudioContext';
import { FounderEntryAnimation } from './FounderEntryAnimation';
import { applyThemeSynchronously } from '../../utils/theme';
import { getStoredTheme } from '../../utils/storage';
import { FounderSecurityModal } from './FounderSecurityModal';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FOUNDER_EMAIL } from '../../services/SentinelService';
import { isSupremeFounder } from '../../config/founder';
import { FounderTab } from './founderTypes';

interface FounderStandalonePageProps {
  onBack?: () => void;
  initialTab?: FounderTab;
  initialDeploymentTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
  targetFeedbackId?: string | null;
  skipAnimation?: boolean;
  appOnly?: boolean;
  /** Adresse Fondateur : Google + énigmes sont déjà passés dans l'application, on ne redemande pas un code local. */
  skipLocalPasscode?: boolean;
}

type AuthStage = 
  | 'checking' 
  | 'create_passcode' 
  | 'biometric_prompt_after_create'
  | 'enter_passcode' 
  | 'google_auth' 
  | 'access_denied' 
  | 'transition_animation' 
  | 'dashboard';

export const FounderStandalonePage: React.FC<FounderStandalonePageProps> = ({
  onBack,
  initialTab = 'overview',
  initialDeploymentTab = 'preview',
  targetFeedbackId,
  skipAnimation = false,
  appOnly = false,
  skipLocalPasscode = false
}) => {
  const { user, firebaseUser, loading: authLoading, signInWithGoogle, signOutUser, authError } = useAuth();
  
  // Theme state: Light by default (high-tech premium official), with localStorage persistence
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('afrisos_founder_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light'; // Official default: Light Theme
  });

  const isDark = theme === 'dark';

  // Sync documentElement on mount & theme change, and listen to theme changes from FounderCenter
  useEffect(() => {
    applyThemeSynchronously(theme as any, false);
  }, [theme]);

  useEffect(() => {
    const handleFounderThemeEvent = (e: Event) => {
      const next = (e as CustomEvent).detail;
      if (next === 'dark' || next === 'light') {
        setTheme(next);
      }
    };
    window.addEventListener('afrisos_founder_theme_changed', handleFounderThemeEvent);
    return () => {
      window.removeEventListener('afrisos_founder_theme_changed', handleFounderThemeEvent);
      // Restore citizen application theme on leaving Founder Standalone Page
      applyThemeSynchronously(getStoredTheme(), false);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('afrisos_founder_theme', next);
    applyThemeSynchronously(next as any, false);
    setTheme(next);
    window.dispatchEvent(new CustomEvent('afrisos_founder_theme_changed', { detail: next }));
  };

  const [stage, setStage] = useState<AuthStage>('checking');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [showConfirmPasscode, setShowConfirmPasscode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  
  // Biometrics
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);

  // Security modal inside dashboard
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  const AUTHORIZED_EMAIL = FOUNDER_EMAIL.toLowerCase().trim();

  // Initial Security Check: Déterminer si un code existe déjà
  useEffect(() => {
    if (skipLocalPasscode) {
      setStage(skipAnimation ? 'dashboard' : 'transition_animation');
      return;
    }
    const hasCode = FounderSecurityService.hasFounderPasscode();
    FounderSecurityService.isBiometricsSupported().then(supported => {
      setBioSupported(supported);
      setBioEnabled(FounderSecurityService.isBiometricsEnabled());
    });

    if (!hasCode) {
      setStage('create_passcode');
    } else {
      setStage('enter_passcode');
    }
  }, []);

  // Vérifie si l'étape Google Auth est déjà satisfaite
  const checkGoogleAuthStep = useCallback(() => {
    if (authLoading) return;

    const authenticated = Boolean(firebaseUser || user);
    if (authenticated) {
      const isAuthorized = isSupremeFounder(firebaseUser) || isSupremeFounder(user) || (user?.role === 'FOUNDER' || (user as any)?.isFounder === true);
      if (isAuthorized) {
        if (skipAnimation) {
          setStage('dashboard');
        } else {
          setStage('transition_animation');
        }
      } else {
        setStage('access_denied');
        setTimeout(() => {
          signOutUser();
        }, 3000);
      }
    } else {
      setStage('google_auth');
    }
  }, [authLoading, firebaseUser, user, skipAnimation, signOutUser]);

  // Si on est à l'étape google_auth et que l'utilisateur s'authentifie
  useEffect(() => {
    if (stage === 'google_auth' || stage === 'access_denied') {
      const authenticated = Boolean(firebaseUser || user);
      if (authenticated) {
        const isAuthorized = isSupremeFounder(firebaseUser) || isSupremeFounder(user) || (user?.role === 'FOUNDER' || (user as any)?.isFounder === true);
        if (isAuthorized) {
          if (skipAnimation) {
            setStage('dashboard');
          } else {
            setStage('transition_animation');
          }
        } else {
          setStage('access_denied');
          setTimeout(() => {
            signOutUser();
          }, 3000);
        }
      }
    }
  }, [firebaseUser, user, stage, skipAnimation, signOutUser]);

  // Création du premier code d'accès
  const handleCreatePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (passcode.trim().length < 6) {
      setErrorMsg("Le code d'accès doit comporter au minimum 6 caractères alphanumériques.");
      return;
    }

    if (passcode !== confirmPasscode) {
      setErrorMsg("La confirmation ne correspond pas au code saisi.");
      return;
    }

    setVerifying(true);
    try {
      const res = await FounderSecurityService.setupFounderPasscode(passcode);
      if (!res.success) {
        setErrorMsg(res.error || "Échec de l'enregistrement sécurisé du code.");
        setVerifying(false);
        return;
      }

      // Marque la session comme validée
      FounderSecurityService.setSession2FAAuthenticated(true);

      // Si biométrie supportée, propose de l'activer
      if (bioSupported) {
        setStage('biometric_prompt_after_create');
      } else {
        checkGoogleAuthStep();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Une erreur est survenue lors de la création.");
    } finally {
      setVerifying(false);
    }
  };

  // Enrôlement biométrique après création du code
  const handleEnrollBiometricsAfterCreate = async () => {
    setBioLoading(true);
    try {
      await FounderSecurityService.registerBiometrics();
      setBioEnabled(FounderSecurityService.isBiometricsEnabled());
    } finally {
      setBioLoading(false);
      checkGoogleAuthStep();
    }
  };

  // Validation du code d'accès
  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!passcode.trim()) {
      setErrorMsg("Veuillez saisir votre code d'accès.");
      return;
    }

    setVerifying(true);
    try {
      const isValid = await FounderSecurityService.verifyFounderPasscode(passcode);
      if (isValid) {
        FounderSecurityService.setSession2FAAuthenticated(true);
        checkGoogleAuthStep();
      } else {
        setErrorMsg("Code d'accès incorrect. Vérifiez votre saisie.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de la vérification du code.");
    } finally {
      setVerifying(false);
    }
  };

  // Déverrouillage biométrique rapide
  const handleBiometricUnlock = async () => {
    setErrorMsg(null);
    setBioLoading(true);
    try {
      const success = await FounderSecurityService.verifyBiometrics();
      if (success) {
        FounderSecurityService.setSession2FAAuthenticated(true);
        checkGoogleAuthStep();
      } else {
        setErrorMsg("Vérification biométrique non confirmée. Veuillez utiliser votre code d'accès.");
      }
    } catch (err) {
      setErrorMsg("Biométrie non validée. Veuillez saisir votre code d'accès.");
    } finally {
      setBioLoading(false);
    }
  };

  // Connexion Google (Étape 3)
  const handleGoogleLogin = async () => {
    try {
      setVerifying(true);
      await signInWithGoogle();
    } catch (err) {
      console.error('Google login failed:', err);
    } finally {
      setVerifying(false);
    }
  };

  // Top Bar Helper for Theme & Back navigation
  const renderTopControls = () => (
    <div className="fixed desktop:absolute top-3 left-3 right-3 sm:top-5 sm:left-6 sm:right-6 z-30 flex items-center justify-between pointer-events-none">
      <div className="pointer-events-auto">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border transition-all flex items-center gap-1.5 shadow-sm text-xs font-mono font-bold cursor-pointer active:scale-95 ${
              isDark 
                ? 'bg-black/80 border-white/15 text-gray-300 hover:text-[#D4AF37]' 
                : 'bg-white border-[#E5E0D5] text-[#171513] hover:text-[#8A6A12]'
            }`}
            title="Retour à l'application citoyenne"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Retour AfriSOS</span>
          </button>
        )}
      </div>

      <div className="pointer-events-auto">
        <button
          type="button"
          onClick={toggleTheme}
          className={`p-2 sm:px-3 sm:py-2 rounded-xl border transition-all flex items-center gap-1.5 shadow-sm text-xs font-mono font-bold cursor-pointer active:scale-95 ${
            isDark 
              ? 'bg-black/80 border-white/15 text-[#D4AF37] hover:border-[#D4AF37]' 
              : 'bg-white border-[#E5E0D5] text-[#171513] hover:border-[#D4AF37]'
          }`}
          title={isDark ? 'Passer au thème clair (officiel)' : 'Passer au thème sombre'}
          aria-label="Basculer le thème"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-[#D4AF37]" />
          ) : (
            <Moon className="w-4 h-4 text-[#8A6A12]" />
          )}
          <span className="hidden sm:inline">
            {isDark ? 'Thème Sombre' : 'Thème Clair'}
          </span>
        </button>
      </div>
    </div>
  );

  // ==================== RENDUS SELON L'ÉTAPE ====================

  // Écran d'attente initial
  if (stage === 'checking' || (authLoading && stage === 'dashboard')) {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center space-y-4 transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        <Loader2 className={`w-12 h-12 animate-spin ${isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12]'}`} />
        <p className={`font-mono text-xs uppercase tracking-widest animate-pulse font-bold ${
          isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12]'
        }`}>
          Vérification de sécurité souveraine...
        </p>
      </div>
    );
  }

  // ÉTAPE 1 : PREMIER ACCÈS — CRÉATION DU CODE PAR LE FONDATEUR
  if (stage === 'create_passcode') {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full py-8">
          <div className={`w-full p-6 sm:p-8 rounded-3xl border transition-all ${
            isDark 
              ? 'bg-[#0B101B] border-[#D4AF37]/30 text-white shadow-2xl shadow-black/80' 
              : 'bg-white border-[#E5E0D5] text-[#171513] shadow-xl shadow-stone-200/50'
          }`}>
            {/* Logo & Emblème */}
            <div className="mb-6 flex flex-col items-center text-center">
              <div className={`w-16 h-16 rounded-3xl border-2 flex items-center justify-center shadow-[0_0_25px_rgba(212,175,55,0.2)] mb-4 ${
                isDark 
                  ? 'bg-[#1A2234] border-[#D4AF37]/60 text-[#D4AF37]' 
                  : 'bg-[#FAF7F0] border-[#D4AF37]/60 text-[#8A6A12]'
              }`}>
                <KeyRound className="w-8 h-8" />
              </div>
              <span className={`px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase border mb-2 font-bold ${
                isDark 
                  ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30' 
                  : 'bg-[#D4AF37]/15 text-[#8A6A12] border-[#D4AF37]/40'
              }`}>
                Premier Accès Sécurisé
              </span>
              <h1 className={`text-xl font-black font-serif tracking-tight ${
                isDark ? 'text-white' : 'text-[#171513]'
              }`}>
                Créez votre Code d'Accès
              </h1>
              <p className={`text-xs mt-1.5 leading-relaxed ${
                isDark ? 'text-gray-400' : 'text-[#57524D]'
              }`}>
                Définissez votre code secret d'administration souverain. Minimum 6 caractères alphanumériques.
              </p>
            </div>

            <form onSubmit={handleCreatePasscode} className="space-y-4">
              {/* Code */}
              <div>
                <label className={`block text-[10px] font-mono uppercase mb-1.5 tracking-wider font-bold ${
                  isDark ? 'text-gray-400' : 'text-[#57524D]'
                }`}>
                  Code d'accès secret
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? "text" : "password"}
                    value={passcode}
                    onChange={e => setPasscode(e.target.value)}
                    placeholder="Ex: Sylv94Admin"
                    autoFocus
                    required
                    className={`w-full px-4 py-3.5 rounded-2xl border text-sm focus:outline-none focus:border-[#D4AF37] transition-all ${
                      isDark 
                        ? 'bg-black/60 border-white/15 text-white placeholder-gray-500 focus:bg-black' 
                        : 'bg-[#F5F2EB] border-[#D8D2C5] text-[#171513] placeholder-[#857F76] focus:bg-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode(!showPasscode)}
                    className={`absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                      isDark ? 'text-gray-400 hover:text-white' : 'text-stone-500 hover:text-[#171513]'
                    }`}
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirmation */}
              <div>
                <label className={`block text-[10px] font-mono uppercase mb-1.5 tracking-wider font-bold ${
                  isDark ? 'text-gray-400' : 'text-[#57524D]'
                }`}>
                  Confirmez le code d'accès
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPasscode ? "text" : "password"}
                    value={confirmPasscode}
                    onChange={e => setConfirmPasscode(e.target.value)}
                    placeholder="Répétez le code"
                    required
                    className={`w-full px-4 py-3.5 rounded-2xl border text-sm focus:outline-none focus:border-[#D4AF37] transition-all ${
                      isDark 
                        ? 'bg-black/60 border-white/15 text-white placeholder-gray-500 focus:bg-black' 
                        : 'bg-[#F5F2EB] border-[#D8D2C5] text-[#171513] placeholder-[#857F76] focus:bg-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPasscode(!showConfirmPasscode)}
                    className={`absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                      isDark ? 'text-gray-400 hover:text-white' : 'text-stone-500 hover:text-[#171513]'
                    }`}
                  >
                    {showConfirmPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                isDark 
                  ? 'bg-white/[0.03] border-white/10 text-gray-400' 
                  : 'bg-[#F5F2EB] border-[#E5E0D5] text-[#57524D]'
              }`}>
                <div className={`flex items-center gap-1.5 ${isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12]'}`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="font-semibold">Sécurité Cryptographique PBKDF2</span>
                </div>
                <p className={`text-[10px] ${isDark ? 'text-gray-500' : 'text-[#78716C]'}`}>
                  Ce code est chiffré par dérivation SHA-256 (100k itérations). Il n'est jamais stocké en clair.
                </p>
              </div>

              {errorMsg && (
                <div className={`p-3 rounded-xl border text-xs text-center font-medium ${
                  isDark ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-red-50 border-red-200 text-red-700'
                }`}>
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/20 transition-all active:scale-[0.98] cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                ) : (
                  <Lock className="w-4 h-4 text-black" />
                )}
                <span className="text-black font-black">Enregistrer & Activer la Protection</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // PROPOSITION WEBAUTHN APRÈS CRÉATION DU CODE
  if (stage === 'biometric_prompt_after_create') {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center p-4 sm:p-6 transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        {renderTopControls()}

        <div className={`relative z-10 flex flex-col items-center max-w-sm w-full text-center p-6 sm:p-8 rounded-3xl border transition-all ${
          isDark 
            ? 'bg-[#0B101B] border-[#D4AF37]/30 text-white shadow-2xl shadow-black/80' 
            : 'bg-white border-[#E5E0D5] text-[#171513] shadow-xl shadow-stone-200/50'
        }`}>
          <div className={`w-16 h-16 rounded-3xl border flex items-center justify-center mb-6 ${
            isDark 
              ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400' 
              : 'bg-cyan-50 border-cyan-200 text-cyan-700'
          }`}>
            <ScanFace className="w-8 h-8" />
          </div>
          <h2 className={`text-xl font-black font-serif mb-2 ${isDark ? 'text-white' : 'text-[#171513]'}`}>
            Activer Face ID / Empreinte ?
          </h2>
          <p className={`text-xs mb-6 max-w-xs leading-relaxed ${isDark ? 'text-gray-400' : 'text-[#57524D]'}`}>
            Pour vos prochaines connexions, vous pourrez déverrouiller le portail d'un simple regard ou toucher biométrique (API standard WebAuthn).
          </p>

          <div className="w-full space-y-3">
            <button
              type="button"
              onClick={handleEnrollBiometricsAfterCreate}
              disabled={bioLoading}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              {bioLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <Fingerprint className="w-4 h-4 text-black" />
              )}
              <span className="text-black font-black">Activer la biométrie maintenant</span>
            </button>

            <button
              type="button"
              onClick={() => checkGoogleAuthStep()}
              className={`w-full py-3 px-6 rounded-2xl bg-transparent font-mono text-xs uppercase tracking-wider transition-all cursor-pointer ${
                isDark 
                  ? 'text-gray-400 hover:text-white hover:bg-white/5' 
                  : 'text-[#57524D] hover:text-[#171513] hover:bg-black/5'
              }`}
            >
              Passer pour le moment
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ÉTAPE 1 & 2 : PAGE DE LA CLÉ (SAISIE DU CODE D'ACCÈS OU FACE ID)
  if (stage === 'enter_passcode') {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full py-8">
          <div className={`w-full p-6 sm:p-8 rounded-3xl border transition-all ${
            isDark 
              ? 'bg-[#0B101B] border-[#D4AF37]/30 text-white shadow-2xl shadow-black/80' 
              : 'bg-white border-[#E5E0D5] text-[#171513] shadow-xl shadow-stone-200/50'
          }`}>
            {/* Header / Symbole de la Clé */}
            <div className="mb-6 flex flex-col items-center text-center">
              <div className={`w-16 h-16 rounded-3xl border-2 flex items-center justify-center shadow-[0_0_25px_rgba(212,175,55,0.2)] mb-3.5 ${
                isDark 
                  ? 'bg-[#1A2234] border-[#D4AF37]/60 text-[#D4AF37]' 
                  : 'bg-[#FAF7F0] border-[#D4AF37]/60 text-[#8A6A12]'
              }`}>
                <KeyRound className="w-8 h-8" />
              </div>
              <span className={`px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase border mb-2 font-bold ${
                isDark 
                  ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30' 
                  : 'bg-[#D4AF37]/15 text-[#8A6A12] border-[#D4AF37]/40'
              }`}>
                Contrôle Fondateur — Étape 1/3
              </span>
              <h1 className={`text-xl font-black font-serif tracking-tight ${
                isDark ? 'text-white' : 'text-[#171513]'
              }`}>
                Code d'Accès Souverain
              </h1>
              <p className={`text-xs mt-1 leading-relaxed ${
                isDark ? 'text-gray-400' : 'text-[#57524D]'
              }`}>
                Saisissez votre code secret alphanumérique ou déverrouillez par biométrie.
              </p>
            </div>

            <div className="w-full space-y-4">
              {/* Si Face ID / Biométrie activée : alternative rapide */}
              {bioEnabled && (
                <button
                  type="button"
                  onClick={handleBiometricUnlock}
                  disabled={bioLoading}
                  className={`w-full py-4 px-6 rounded-2xl border font-black text-xs uppercase tracking-wider flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-sm cursor-pointer ${
                    isDark 
                      ? 'bg-cyan-950/30 border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/40' 
                      : 'bg-cyan-50 border-cyan-300 text-cyan-900 hover:bg-cyan-100'
                  }`}
                >
                  {bioLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ScanFace className={`w-5 h-5 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
                  )}
                  <span>Déverrouiller avec Face ID</span>
                </button>
              )}

              {/* Formulaire Code d'Accès (toujours disponible en premier ou secours) */}
              <form onSubmit={handleVerifyPasscode} className="space-y-4">
                <div className="relative">
                  <input
                    type={showPasscode ? "text" : "password"}
                    value={passcode}
                    onChange={e => setPasscode(e.target.value)}
                    placeholder="Code d'accès secret..."
                    autoFocus={!bioEnabled}
                    className={`w-full px-4 py-4 rounded-2xl border text-sm tracking-widest font-mono focus:outline-none focus:border-[#D4AF37] transition-all text-center ${
                      isDark 
                        ? 'bg-black/60 border-white/15 text-white placeholder-gray-500 focus:bg-black' 
                        : 'bg-[#F5F2EB] border-[#D8D2C5] text-[#171513] placeholder-[#857F76] focus:bg-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode(!showPasscode)}
                    className={`absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer ${
                      isDark ? 'text-gray-400 hover:text-white' : 'text-stone-500 hover:text-[#171513]'
                    }`}
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {errorMsg && (
                  <div className={`p-3 rounded-xl border text-xs text-center font-medium ${
                    isDark ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-red-50 border-red-200 text-red-700'
                  }`}>
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-between group transition-all active:scale-[0.98] shadow-lg shadow-[#D4AF37]/20 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {verifying ? (
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                    ) : (
                      <KeyRound className="w-4 h-4 text-black" />
                    )}
                    <span className="text-black font-black">Valider l'Accès</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-black group-hover:translate-x-1 transition-transform" />
                </button>
              </form>

              <div className="pt-2 text-center">
                <p className={`text-[10px] font-mono ${isDark ? 'text-gray-500' : 'text-[#78716C]'}`}>
                  Portail réservé au Fondateur AfriSOS. Accès strictement confidentiel.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ÉCRAN ACCÈS REFUSÉ (Email non conforme)
  if (stage === 'access_denied') {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center p-6 text-center transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        <div className="w-20 h-20 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 mb-6">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <h1 className={`text-2xl font-black font-serif mb-2 uppercase tracking-tight ${
          isDark ? 'text-white' : 'text-[#171513]'
        }`}>
          Accès Refusé
        </h1>
        <p className={`text-xs max-w-xs mb-8 ${isDark ? 'text-gray-400' : 'text-[#57524D]'}`}>
          Votre compte Google ({firebaseUser?.email || user?.email || 'inconnu'}) n'a pas les privilèges Fondateur requis.
        </p>
        <div className={`w-full max-w-xs h-1 rounded-full overflow-hidden ${
          isDark ? 'bg-gray-900' : 'bg-gray-200'
        }`}>
          <div className="h-full bg-red-500 animate-progress-fast" />
        </div>
        <p className={`mt-4 text-[10px] font-mono ${isDark ? 'text-gray-500' : 'text-[#78716C]'}`}>
          DÉCONNEXION DE SÉCURITÉ EN COURS...
        </p>
      </div>
    );
  }

  // ÉTAPE 3 : VÉRIFICATION STRICTE DE L'EMAIL GOOGLE (SUPREME_FOUNDER)
  if (stage === 'google_auth') {
    return (
      <div className={`fixed inset-0 desktop:static desktop:w-full desktop:h-full flex flex-col items-center justify-center p-4 sm:p-6 transition-colors select-none ${
        isDark ? 'bg-[#070A0F] text-white' : 'bg-[#FAF7F0] text-[#171513]'
      }`}>
        {renderTopControls()}

        <div className={`relative z-10 flex flex-col items-center max-w-sm w-full p-6 sm:p-8 rounded-3xl border transition-all ${
          isDark 
            ? 'bg-[#0B101B] border-[#D4AF37]/30 text-white shadow-2xl shadow-black/80' 
            : 'bg-white border-[#E5E0D5] text-[#171513] shadow-xl shadow-stone-200/50'
        }`}>
          <div className="mb-8 flex flex-col items-center text-center">
            <div className={`p-4 rounded-3xl border mb-4 shadow-sm ${
              isDark ? 'bg-white/5 border-white/10' : 'bg-[#FAF7F0] border-[#E5E0D5]'
            }`}>
              <AfriSOSLogo variant="symbol" size="lg" />
            </div>
            <span className="px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 mb-2 flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="w-3 h-3" />
              <span>Code 2FA validé — Étape 2/3</span>
            </span>
            <h1 className={`text-xl sm:text-2xl font-black font-serif tracking-tight ${
              isDark ? 'text-white' : 'text-[#171513]'
            }`}>
              Connexion Fondateur
            </h1>
            <p className={`text-xs mt-1.5 max-w-xs ${isDark ? 'text-gray-400' : 'text-[#57524D]'}`}>
              Vérification stricte de l'identité officielle.
            </p>
          </div>

          <div className="w-full space-y-3">
            {authError && (
              <div className={`p-3 rounded-xl border text-[10px] text-center font-medium ${
                isDark ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-red-50 border-red-200 text-red-700'
              }`}>
                {authError}
              </div>
            )}

            <button
              onClick={handleGoogleLogin}
              disabled={verifying}
              className={`w-full py-4 px-6 rounded-2xl font-black flex items-center justify-between group transition-all active:scale-95 shadow-md border cursor-pointer ${
                isDark 
                  ? 'bg-white text-black border-transparent hover:bg-gray-100' 
                  : 'bg-white text-[#171513] border-[#E5E0D5] hover:border-[#D4AF37]'
              }`}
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

            <p className={`text-center text-[10px] font-medium pt-2 ${
              isDark ? 'text-gray-500' : 'text-[#78716C]'
            }`}>
              Seul le compte Fondateur est habilité à ouvrir ce portail.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ÉTAPE 4 : ANIMATION DE TRANSITION RESTAURÉE
  if (stage === 'transition_animation') {
    return <FounderEntryAnimation onComplete={() => setStage('dashboard')} />;
  }

  // ÉTAPE 5 : TABLEAU DE BORD FONDATEUR
  return (
    <div className={`fixed inset-0 z-50 desktop:static desktop:z-auto desktop:w-full desktop:h-full ${theme === 'dark' ? 'dark bg-[#050505] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} overflow-hidden transition-colors`}>
      <EnsureFounderAudioProvider>
      <FounderCenter 
        onBack={onBack || (() => {
          window.location.href = '/';
        })}
        initialTab={initialTab}
        initialDeploymentTab={initialDeploymentTab}
        targetFeedbackId={targetFeedbackId}
        appOnly={appOnly}
        onOpenSecurity={() => setIsSecurityModalOpen(true)}
      />
      </EnsureFounderAudioProvider>

      {/* Modal de changement de code d'accès et gestion Face ID */}
      <FounderSecurityModal 
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </div>
  );
};
