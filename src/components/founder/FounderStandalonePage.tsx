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
import { FounderEntryAnimation } from './FounderEntryAnimation';
import { FounderSecurityModal } from './FounderSecurityModal';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FOUNDER_EMAIL } from '../../services/SentinelService';
import { FounderTab } from './founderTypes';

interface FounderStandalonePageProps {
  onBack?: () => void;
  initialTab?: FounderTab;
  initialDeploymentTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
  skipAnimation?: boolean;
  appOnly?: boolean;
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
  skipAnimation = false,
  appOnly = false
}) => {
  const { user, firebaseUser, loading: authLoading, signInWithGoogle, signOutUser, authError } = useAuth();
  
  // Theme state: Light by default (high-tech premium official), with localStorage persistence
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('afrisos_founder_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  // Sync documentElement on mount & theme change
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('afrisos_founder_theme', next);
    const root = document.documentElement;
    if (next === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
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

    const currentEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
    if (currentEmail) {
      if (currentEmail === AUTHORIZED_EMAIL) {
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
  }, [authLoading, firebaseUser?.email, user?.email, AUTHORIZED_EMAIL, skipAnimation, signOutUser]);

  // Si on est à l'étape google_auth et que l'utilisateur s'authentifie
  useEffect(() => {
    if (stage === 'google_auth' || stage === 'access_denied') {
      const currentEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
      if (currentEmail) {
        if (currentEmail === AUTHORIZED_EMAIL) {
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
  }, [firebaseUser?.email, user?.email, stage, AUTHORIZED_EMAIL, skipAnimation, signOutUser]);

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
    <div className="fixed top-3 left-3 right-3 sm:top-5 sm:left-6 sm:right-6 z-30 flex items-center justify-between pointer-events-none">
      <div className="pointer-events-auto">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white/90 dark:bg-black/60 border border-[#E5E0D5] dark:border-white/10 text-[#171513] dark:text-gray-300 hover:text-[#8A6A12] dark:hover:text-[#D4AF37] transition-all flex items-center gap-1.5 shadow-sm text-xs font-mono font-bold cursor-pointer active:scale-95"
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
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white/90 dark:bg-black/60 border border-[#E5E0D5] dark:border-white/10 text-[#171513] dark:text-[#D4AF37] hover:border-[#D4AF37] transition-all flex items-center gap-1.5 shadow-sm text-xs font-mono font-bold cursor-pointer active:scale-95"
          title={theme === 'light' ? 'Passer au thème sombre' : 'Passer au thème clair (officiel)'}
          aria-label="Basculer le thème"
        >
          {theme === 'light' ? (
            <Moon className="w-4 h-4 text-[#8A6A12]" />
          ) : (
            <Sun className="w-4 h-4 text-[#D4AF37]" />
          )}
          <span className="hidden sm:inline">
            {theme === 'light' ? 'Thème Sombre' : 'Thème Clair'}
          </span>
        </button>
      </div>
    </div>
  );

  // ==================== RENDUS SELON L'ÉTAPE ====================

  // Écran d'attente initial
  if (stage === 'checking' || (authLoading && stage === 'dashboard')) {
    return (
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center space-y-4 transition-colors`}>
        <Loader2 className="w-12 h-12 text-[#8A6A12] dark:text-[#D4AF37] animate-spin" />
        <p className="text-[#8A6A12] dark:text-[#D4AF37] font-mono text-xs uppercase tracking-widest animate-pulse font-bold">
          Vérification de sécurité souveraine...
        </p>
      </div>
    );
  }

  // ÉTAPE 1 : PREMIER ACCÈS — CRÉATION DU CODE PAR LE FONDATEUR
  if (stage === 'create_passcode') {
    return (
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto transition-colors`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full py-8">
          <div className="w-full p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0B101B] border border-[#E5E0D5] dark:border-[#D4AF37]/30 shadow-xl dark:shadow-2xl">
            {/* Logo & Emblème */}
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-3xl bg-[#FAF7F0] dark:bg-[#1A2234] border-2 border-[#D4AF37]/60 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.2)] mb-4">
                <KeyRound className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 mb-2 font-bold">
                Premier Accès Sécurisé
              </span>
              <h1 className="text-xl font-black font-serif text-[#171513] dark:text-white tracking-tight">
                Créez votre Code d'Accès
              </h1>
              <p className="text-[#57524D] dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                Définissez votre code secret d'administration souverain. Minimum 6 caractères alphanumériques.
              </p>
            </div>

            <form onSubmit={handleCreatePasscode} className="space-y-4">
              {/* Code */}
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#57524D] dark:text-gray-400 mb-1.5 tracking-wider font-bold">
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
                    className="w-full px-4 py-3.5 rounded-2xl bg-[#F5F2EB] dark:bg-black/60 border border-[#D8D2C5] dark:border-white/15 text-[#171513] dark:text-white placeholder-gray-500 dark:placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] focus:bg-white dark:focus:bg-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode(!showPasscode)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirmation */}
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#57524D] dark:text-gray-400 mb-1.5 tracking-wider font-bold">
                  Confirmez le code d'accès
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPasscode ? "text" : "password"}
                    value={confirmPasscode}
                    onChange={e => setConfirmPasscode(e.target.value)}
                    placeholder="Répétez le code"
                    required
                    className="w-full px-4 py-3.5 rounded-2xl bg-[#F5F2EB] dark:bg-black/60 border border-[#D8D2C5] dark:border-white/15 text-[#171513] dark:text-white placeholder-gray-500 dark:placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] focus:bg-white dark:focus:bg-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPasscode(!showConfirmPasscode)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white"
                  >
                    {showConfirmPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F2EB] dark:bg-white/[0.03] border border-[#E5E0D5] dark:border-white/10 text-[11px] text-[#57524D] dark:text-gray-400 space-y-1">
                <div className="flex items-center gap-1.5 text-[#8A6A12] dark:text-[#D4AF37]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="font-semibold">Sécurité Cryptographique PBKDF2</span>
                </div>
                <p className="text-[10px] text-[#78716C] dark:text-gray-500">
                  Ce code est chiffré par dérivation SHA-256 (100k itérations). Il n'est jamais stocké en clair.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs text-center font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/20 transition-all active:scale-[0.98] cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                Enregistrer & Activer la Protection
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
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center p-4 sm:p-6 transition-colors`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full text-center p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0B101B] border border-[#E5E0D5] dark:border-[#D4AF37]/30 shadow-xl dark:shadow-2xl">
          <div className="w-16 h-16 rounded-3xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 mb-6">
            <ScanFace className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black font-serif text-[#171513] dark:text-white mb-2">
            Activer Face ID / Empreinte ?
          </h2>
          <p className="text-[#57524D] dark:text-gray-400 text-xs mb-6 max-w-xs leading-relaxed">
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
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Fingerprint className="w-4 h-4" />
              )}
              Activer la biométrie maintenant
            </button>

            <button
              type="button"
              onClick={() => checkGoogleAuthStep()}
              className="w-full py-3 px-6 rounded-2xl bg-transparent hover:bg-black/5 dark:hover:bg-white/5 text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white font-mono text-xs uppercase tracking-wider transition-all cursor-pointer"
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
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto transition-colors`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full py-8">
          <div className="w-full p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0B101B] border border-[#E5E0D5] dark:border-[#D4AF37]/30 shadow-xl dark:shadow-2xl">
            {/* Header / Symbole de la Clé */}
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-3xl bg-[#FAF7F0] dark:bg-[#1A2234] border-2 border-[#D4AF37]/60 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.2)] mb-3.5">
                <KeyRound className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 mb-2 font-bold">
                Contrôle Fondateur — Étape 1/3
              </span>
              <h1 className="text-xl font-black font-serif text-[#171513] dark:text-white tracking-tight">
                Code d'Accès Souverain
              </h1>
              <p className="text-[#57524D] dark:text-gray-400 text-xs mt-1 leading-relaxed">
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
                  className="w-full py-4 px-6 rounded-2xl bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-300 dark:border-cyan-500/40 text-cyan-800 dark:text-cyan-300 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-3 hover:bg-cyan-100 dark:hover:bg-cyan-900/40 transition-all active:scale-[0.98] shadow-sm cursor-pointer"
                >
                  {bioLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ScanFace className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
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
                    className="w-full px-4 py-4 rounded-2xl bg-[#F5F2EB] dark:bg-black/60 border border-[#D8D2C5] dark:border-white/15 text-[#171513] dark:text-white placeholder-gray-500 dark:placeholder-gray-600 text-sm tracking-widest font-mono focus:outline-none focus:border-[#D4AF37] focus:bg-white dark:focus:bg-black transition-all text-center"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode(!showPasscode)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs text-center font-medium">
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
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    <span>Valider l'Accès</span>
                  </div>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </form>

              <div className="pt-2 text-center">
                <p className="text-[10px] text-[#78716C] dark:text-gray-500 font-mono">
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
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center p-6 text-center transition-colors`}>
        <div className="w-20 h-20 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 mb-6">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-black font-serif text-[#171513] dark:text-white mb-2 uppercase tracking-tight">Accès Refusé</h1>
        <p className="text-[#57524D] dark:text-gray-400 text-xs max-w-xs mb-8">
          Votre compte Google ({firebaseUser?.email || user?.email || 'inconnu'}) n'a pas les privilèges Fondateur requis ({AUTHORIZED_EMAIL}).
        </p>
        <div className="w-full max-w-xs h-1 bg-gray-200 dark:bg-gray-900 rounded-full overflow-hidden">
          <div className="h-full bg-red-500 animate-progress-fast" />
        </div>
        <p className="mt-4 text-[10px] text-[#78716C] dark:text-gray-500 font-mono">DÉCONNEXION DE SÉCURITÉ EN COURS...</p>
      </div>
    );
  }

  // ÉTAPE 3 : VÉRIFICATION STRICTE DE L'EMAIL GOOGLE (jhs.kmj7@gmail.com)
  if (stage === 'google_auth') {
    return (
      <div className={`fixed inset-0 ${theme === 'dark' ? 'dark bg-[#070A0F] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} flex flex-col items-center justify-center p-4 sm:p-6 transition-colors`}>
        {renderTopControls()}

        <div className="relative z-10 flex flex-col items-center max-w-sm w-full p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0B101B] border border-[#E5E0D5] dark:border-[#D4AF37]/30 shadow-xl dark:shadow-2xl">
          <div className="mb-8 flex flex-col items-center text-center">
            <div className="p-4 rounded-3xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-white/10 mb-4 shadow-sm">
              <AfriSOSLogo variant="symbol" size="lg" />
            </div>
            <span className="px-3 py-1 rounded-full text-[9px] font-mono tracking-widest uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 mb-2 flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="w-3 h-3" />
              <span>Code 2FA validé — Étape 2/3</span>
            </span>
            <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-tight">
              Connexion Fondateur
            </h1>
            <p className="text-[#57524D] dark:text-gray-400 text-xs mt-1.5 max-w-xs">
              Vérification stricte de l'identité officielle ({AUTHORIZED_EMAIL}).
            </p>
          </div>

          <div className="w-full space-y-3">
            {authError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-[10px] text-center font-medium">
                {authError}
              </div>
            )}

            <button
              onClick={handleGoogleLogin}
              disabled={verifying}
              className="w-full py-4 px-6 rounded-2xl bg-white dark:bg-white text-black font-black flex items-center justify-between group transition-all active:scale-95 shadow-md border border-[#E5E0D5] dark:border-transparent cursor-pointer"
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

            <p className="text-center text-[10px] text-[#78716C] dark:text-gray-500 font-medium pt-2">
              Seule l'adresse {AUTHORIZED_EMAIL} est habilitée à ouvrir ce portail.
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
    <div className={`fixed inset-0 z-50 ${theme === 'dark' ? 'dark bg-[#050505] text-white' : 'light bg-[#FAF7F0] text-[#171513]'} overflow-hidden transition-colors`}>
      <FounderCenter 
        onBack={onBack || (() => {
          window.location.href = '/';
        })}
        initialTab={initialTab}
        initialDeploymentTab={initialDeploymentTab}
        appOnly={appOnly}
        onOpenSecurity={() => setIsSecurityModalOpen(true)}
      />

      {/* Modal de changement de code d'accès et gestion Face ID */}
      <FounderSecurityModal 
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </div>
  );
};
