import { checkNewPassword } from '../utils/passwordStrength';
import React, { useState } from 'react';
import { Shield, Sparkles, UserCheck, ArrowRight, Mail, Lock, Eye, EyeOff, ArrowLeft, Phone, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';
import { acceptLegalConsent } from '../services/legalDocumentsService';

interface OnboardingScreenProps {
  onOpenLegalTexts?: (tab?: 'privacy' | 'terms') => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onOpenLegalTexts }) => {
  const { 
    showOnboarding, 
    signInWithGoogle, 
    signInWithApple, 
    signInOrSignUpWithEmail,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    sendPhoneOtp,
    confirmPhoneOtp,
    continueAsGuest, 
    authError, 
    setAuthError,
    systemConfig, 
    firebaseUser 
  } = useAuth();

  const [authView, setAuthView] = useState<'providers' | 'email' | 'phone'>('providers');
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSigningInApple, setIsSigningInApple] = useState(false);

  // Email form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [showCreateAccountFallback, setShowCreateAccountFallback] = useState(false);

  // Phone form state (SMS OTP)
  const [phone, setPhone] = useState('');
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] = useState<any>(null);
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);
  const [isConfirmingPhoneOtp, setIsConfirmingPhoneOtp] = useState(false);

  // Case de consentement : uniquement pour l'inscription par e-mail (jamais mémorisée, jamais à la reconnexion)
  const [emailMode, setEmailMode] = useState<'signup' | 'login'>('signup');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const showConsentCheckbox = authView === 'email' && emailMode === 'signup';
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!showOnboarding) return null;

  const isGoogleDisabled = systemConfig && systemConfig.googleLoginEnabled === false;
  const isAppleDisabled = systemConfig && systemConfig.appleLoginEnabled === false;
  const isEmailDisabled = systemConfig && systemConfig.emailLoginEnabled === false;
  const isPhoneLoginEnabled = systemConfig && systemConfig.phoneLoginEnabled === true;

  const checkConsent = (): boolean => {
    if (!acceptedTerms) {
      setValidationError("Veuillez accepter la Politique de confidentialité et les Conditions d'utilisation pour continuer.");
      return false;
    }
    setValidationError(null);
    return true;
  };

  const handleGoogleSignIn = async () => {
        if (isGoogleDisabled) return;
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
      if (firebaseUser) {
        try {
          await acceptLegalConsent(firebaseUser);
        } catch (e) {
          console.error("Consent recording failed (will retry):", e);
        }
      }
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAppleSignIn = async () => {
        if (isAppleDisabled) return;
    setIsSigningInApple(true);
    try {
      await signInWithApple();
      if (firebaseUser) {
        try {
          await acceptLegalConsent(firebaseUser);
        } catch (e) {
          console.error("Consent recording failed (will retry):", e);
        }
      }
    } finally {
      setIsSigningInApple(false);
    }
  };

  const handleGuest = async () => {
        continueAsGuest();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailMode === 'signup' && !checkConsent()) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setValidationError("Veuillez saisir votre adresse e-mail.");
      return;
    }
    if (!password) {
      setValidationError("Veuillez saisir votre mot de passe.");
      return;
    }
    if (password.length < 8) {
      setValidationError("Le mot de passe doit comporter au moins 8 caractères.");
      return;
    }
    if (emailMode === 'signup') {
      const chk = checkNewPassword(password, trimmedEmail);
      if (!chk.ok) {
        setValidationError(chk.message);
        return;
      }
    }

    setValidationError(null);
    setEmailNotice(null);
    setShowCreateAccountFallback(false);
    setIsSubmittingEmail(true);

    try {
      const res = emailMode === 'login'
        ? { user: await signInWithEmail(trimmedEmail, password) }
        : await signInOrSignUpWithEmail(trimmedEmail, password);
      if (res && res.user && emailMode === 'signup') {
        try {
          await acceptLegalConsent(res.user);
        } catch (err) {
          console.warn("Consent save error:", err);
        }
      }
    } catch (err: any) {
      const msg = err?.message || '';
      if (emailMode === 'login' && msg.includes("Aucun compte")) {
        setEmailMode('signup');
        setEmailNotice("Aucun compte avec cet e-mail : crée ton compte (case à cocher ci-dessous).");
      } else if (msg.includes("Identifiants") || msg.includes("Aucun compte")) {
        setShowCreateAccountFallback(true);
      }
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  const handleDirectSignUp = async () => {
    if (!checkConsent()) return;
    const chkDirect = checkNewPassword(password, email.trim());
    if (!chkDirect.ok) {
      setValidationError(chkDirect.message);
      return;
    }
    setValidationError(null);
    setIsSubmittingEmail(true);
    try {
      const user = await signUpWithEmail(email.trim(), password);
      if (user) {
        try {
          await acceptLegalConsent(user);
        } catch (err) {
          console.warn("Consent save error:", err);
        }
      }
    } catch (err: any) {
      // Error is set in AuthContext
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setValidationError("Veuillez renseigner votre adresse e-mail ci-dessus puis cliquer sur « Mot de passe oublié ? ».");
      return;
    }
    setValidationError(null);
    try {
      const res = await sendPasswordReset(trimmedEmail);
      setEmailNotice(res.message);
    } catch (err: any) {
      setEmailNotice(err?.message || "Si ce compte existe, un e-mail vient d'être envoyé.");
    }
  };

  // Phone OTP Handlers
  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
        setValidationError(null);
    setIsSendingPhoneOtp(true);
    try {
      const confirmation = await sendPhoneOtp(phone.trim(), 'recaptcha-phone-container');
      setPhoneConfirmation(confirmation);
      setEmailNotice("Code SMS envoyé ! Saisissez le code à 6 chiffres reçu.");
    } catch (err: any) {
      setValidationError(err?.message || "Erreur lors de l'envoi du SMS.");
    } finally {
      setIsSendingPhoneOtp(false);
    }
  };

  const handleConfirmPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneConfirmation) return;
    setValidationError(null);
    setIsConfirmingPhoneOtp(true);
    try {
      const user = await confirmPhoneOtp(phoneConfirmation, phoneOtpCode.trim());
      if (user) {
        try {
          await acceptLegalConsent(user);
        } catch (err) {
          console.warn("Consent save error:", err);
        }
      }
    } catch (err: any) {
      setValidationError(err?.message || "Code SMS incorrect ou expiré.");
    } finally {
      setIsConfirmingPhoneOtp(false);
    }
  };

  return (
    <div className="fixed inset-0 w-full h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh z-50 flex items-center justify-center bg-black/75 dark:bg-black/90 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-300">
      {/* Background radial gold glow */}
      <div className="absolute inset-0 bg-radial from-[#D4AF37]/10 via-transparent to-transparent pointer-events-none" />

      <div className="w-full max-w-sm bg-[#FFFDF8] dark:bg-gradient-to-b dark:from-[#1A1A1A] dark:via-[#0E0E0E] dark:to-[#000000] border border-[#D4AF37]/50 dark:border-[#D4AF37]/30 rounded-3xl p-6 shadow-2xl relative space-y-4 text-[#171513] dark:text-white text-center my-auto animate-bottom-sheet max-h-[92vh] max-h-[92dvh] overflow-y-auto no-scrollbar">
        
        {/* Brand Header */}
        <div className="space-y-2 pt-1 flex flex-col items-center">
          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#3A3A3A] border border-[#E5E0D5] dark:border-white/10 shadow-md flex items-center justify-center">
            <AfriSOSLogo variant="full" size="lg" showTagline={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-xl font-black font-serif text-[#171513] dark:text-white tracking-wide">
              Bienvenue sur AfriSOS
            </h1>
            <p className="text-[11px] text-[#A98720] dark:text-[#D4AF37] font-extrabold uppercase tracking-widest">
              Votre sécurité. Notre communauté.
            </p>
          </div>
        </div>

        {/* Value Proposition Highlights (Only on main options to save screen real estate on mobile keyboard) */}
        {authView === 'providers' && (
          <div className="p-3 rounded-2xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-left space-y-2 text-xs text-[#57524D] dark:text-gray-300 shadow-xs">
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
              <span>Alertes géolocalisées en temps réel</span>
            </div>
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Réseau citoyen solidaire</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Assistance intelligente et mode hors-ligne</span>
            </div>
          </div>
        )}

        {/* Mandatory Legal Acceptance Checkbox (Reused once) */}
        {showConsentCheckbox ? (
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-left space-y-1.5">
            <div className="flex items-start space-x-2.5">
              <input
                type="checkbox"
                id="onboardingLegalConsent"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (e.target.checked) setValidationError(null);
                }}
                className="mt-0.5 w-4 h-4 rounded text-[#D4AF37] focus:ring-[#D4AF37] cursor-pointer"
              />
              <label htmlFor="onboardingLegalConsent" className="text-[11px] text-gray-700 dark:text-gray-300 leading-snug select-none cursor-pointer">
                J'accepte la{' '}
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); if (onOpenLegalTexts) onOpenLegalTexts('privacy'); }}
                  className="text-[#A98720] dark:text-[#D4AF37] underline font-bold cursor-pointer"
                >
                  Politique de confidentialité
                </button>{' '}
                et les{' '}
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); if (onOpenLegalTexts) onOpenLegalTexts('terms'); }}
                  className="text-[#A98720] dark:text-[#D4AF37] underline font-bold cursor-pointer"
                >
                  Conditions d'utilisation
                </button>. <span className="text-red-500 font-bold">*</span>
              </label>
            </div>
          </div>
        ) : (
          <div className="p-2.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-left space-y-1">
            <p className="text-[11px] text-gray-700 dark:text-gray-300 leading-snug">
              En continuant, vous acceptez la{' '}
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); if (onOpenLegalTexts) onOpenLegalTexts('privacy'); }}
                className="text-[#A98720] dark:text-[#D4AF37] underline font-bold cursor-pointer"
              >
                Politique de confidentialité
              </button>{' '}
              et les{' '}
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); if (onOpenLegalTexts) onOpenLegalTexts('terms'); }}
                className="text-[#A98720] dark:text-[#D4AF37] underline font-bold cursor-pointer"
              >
                Conditions d'utilisation
              </button>.
            </p>
          </div>
        )}

        {/* Validation or Auth Error */}
        {(validationError || authError) && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-[11px] font-medium text-left">
            {validationError || authError}
          </div>
        )}

        {/* Neutral Information / Password Reset Notice */}
        {emailNotice && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium text-left">
            {emailNotice}
          </div>
        )}

        {/* ============================================================== */}
        {/* VIEW 1: MAIN PROVIDERS LIST                                   */}
        {/* ============================================================== */}
        {authView === 'providers' && (
          <div className="space-y-2.5 pt-1">
            {/* Primary: Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSigningInGoogle || isGoogleDisabled}
              className={`w-full py-3 px-4 rounded-2xl font-extrabold text-xs flex items-center justify-center gap-3 shadow-md active:scale-98 transition-all disabled:opacity-60 cursor-pointer ${
                isGoogleDisabled 
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700 cursor-not-allowed shadow-none'
                  : 'bg-white text-gray-900 border border-gray-300 dark:border-gray-700 hover:bg-gray-50'
              }`}
            >
              {isSigningInGoogle ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                  Connexion Google...
                </span>
              ) : (
                <>
                  <svg className={`w-4 h-4 shrink-0 ${isGoogleDisabled ? 'opacity-30' : ''}`} viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                  </svg>
                  <span className="font-black">
                    {isGoogleDisabled ? 'Google (Indisponible)' : 'Continuer avec Google'}
                  </span>
                </>
              )}
            </button>

            {/* Apple Sign-In Button */}
            <button
              type="button"
              onClick={handleAppleSignIn}
              disabled={isSigningInApple || isAppleDisabled}
              className={`btn-apple w-full py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md active:scale-98 transition-all cursor-pointer ${
                isAppleDisabled
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700 cursor-not-allowed shadow-none'
                  : ''
              }`}
            >
              {isSigningInApple ? (
                <span className="flex items-center gap-2 font-bold">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Connexion Apple...</span>
                </span>
              ) : (
                <>
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                  </svg>
                  <span className="font-black">
                    {isAppleDisabled ? 'Apple (Bientôt disponible)' : 'Continuer avec Apple'}
                  </span>
                </>
              )}
            </button>

            {/* Email + Password Sign-In Button */}
            <button
              type="button"
              data-testid="continue-with-email-btn"
              disabled={isEmailDisabled}
              onClick={() => {
                if (isEmailDisabled) return;
                setAuthError(null);
                setValidationError(null);
                setAuthView('email');
              }}
              className={`w-full py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2.5 shadow-sm active:scale-98 transition-all cursor-pointer ${
                isEmailDisabled
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700 cursor-not-allowed shadow-none'
                  : 'bg-[#F4EFE6] dark:bg-stone-800/80 hover:bg-[#EBE4D8] dark:hover:bg-stone-700/80 text-[#171513] dark:text-white border border-[#D4AF37]/50'
              }`}
            >
              <Mail className={`w-4 h-4 ${isEmailDisabled ? 'opacity-30' : 'text-[#A98720] dark:text-[#D4AF37]'}`} />
              <span>{isEmailDisabled ? 'E-mail (Indisponible)' : 'Se connecter avec e-mail et mot de passe'}</span>
            </button>

            {/* Phone OTP Button (only if phoneLoginEnabled is true) */}
            {isPhoneLoginEnabled && (
              <button
                type="button"
                data-testid="continue-with-phone-btn"
                onClick={() => {
                  setAuthError(null);
                  setValidationError(null);
                  setAuthView('phone');
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/60 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
              >
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Continuer avec mon numéro (+225)</span>
              </button>
            )}

            {/* Secondary: Guest Mode */}
            <button
              type="button"
              onClick={handleGuest}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#F2EFE8] dark:bg-black/40 text-[#171513] dark:text-[#D4AF37] border border-[#D4AF37]/60 dark:border-[#D4AF37]/50 font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-98 hover:bg-[#EAE6DC] dark:hover:bg-gray-900 cursor-pointer shadow-xs"
            >
              <span>Continuer en tant qu'invité</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            
            <p className="text-[10px] text-[#857F76] dark:text-gray-400 italic pt-0.5">
              Vous pourrez créer votre profil plus tard.
            </p>
          </div>
        )}

        {/* ============================================================== */}
        {/* VIEW 2: EMAIL + PASSWORD SINGLE MOBILE SCREEN                  */}
        {/* ============================================================== */}
        {authView === 'email' && (
          <form onSubmit={handleEmailSubmit} className="space-y-3 pt-1 text-left">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#A98720] dark:text-[#D4AF37] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>{emailMode === 'signup' ? 'Inscription' : 'Connexion'}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setValidationError(null);
                  setAuthView('providers');
                }}
                className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] text-[11px] leading-[14px] text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white cursor-pointer font-bold shrink-0"
              >
                <ArrowLeft className="w-[14px] h-[14px] shrink-0" />
                <span>Retour</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
              {(['signup', 'login'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`email-mode-${m}`}
                  onClick={() => { setEmailMode(m); setValidationError(null); setShowCreateAccountFallback(false); }}
                  className={`py-1.5 rounded-lg text-[11px] font-black cursor-pointer ${emailMode === m ? 'bg-[#D4AF37] text-black' : 'text-[#6B6661] dark:text-gray-400'}`}
                >
                  {m === 'signup' ? "Créer un compte" : 'Se connecter'}
                </button>
              ))}
            </div>

            {/* Champ E-mail */}
            <div className="space-y-1">
              <label htmlFor="onboardingEmailInput" className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                Adresse e-mail
              </label>
              <div className="relative">
                <input
                  id="onboardingEmailInput"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setValidationError(null);
                    setShowCreateAccountFallback(false);
                  }}
                  placeholder="ex: citoyen@afrisos.org"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/50 dark:border-[#D4AF37]/30 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  required
                />
              </div>
            </div>

            {/* Champ Mot de passe avec bouton œil */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="onboardingPasswordInput" className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[10px] text-[#A98720] dark:text-[#D4AF37] hover:underline font-bold cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="relative">
                <input
                  id="onboardingPasswordInput"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder="8 caractères minimum"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/50 dark:border-[#D4AF37]/30 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  required
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {emailMode === 'signup' && password.length > 0 && (() => {
                const c = checkNewPassword(password, email.trim());
                const colors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-500'];
                return (
                  <div className="mt-1.5" data-testid="password-strength">
                    <div className="flex gap-1">
                      {[1, 2, 3].map(i => (
                        <span key={i} className={`h-1 flex-1 rounded-full ${c.level >= i ? colors[c.level] : 'bg-gray-300 dark:bg-white/10'}`} />
                      ))}
                    </div>
                    <p className={`text-[10px] mt-1 ${c.ok ? 'text-green-600 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'}`}>{c.message}</p>
                  </div>
                );
              })()}
            </div>

            {/* Option directe de création si identifiants non trouvés */}
            {showCreateAccountFallback && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-[11px] space-y-1.5">
                <p className="text-amber-800 dark:text-amber-300 font-bold">
                  S'il s'agit de votre première visite, créez votre compte en un clic :
                </p>
                <button
                  type="button"
                  onClick={handleDirectSignUp}
                  disabled={isSubmittingEmail}
                  className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Créer mon compte avec cet e-mail</span>
                </button>
              </div>
            )}

            {/* Bouton Continuer (Détection automatique connexion ou création) */}
            <button
              type="submit"
              disabled={isSubmittingEmail}
              data-testid="email-auth-submit-btn"
              className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#E5BE48] text-black font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isSubmittingEmail ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  Vérification en cours...
                </span>
              ) : (
                <>
                  <span>Continuer</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <p className="text-[10px] text-center text-[#857F76] dark:text-gray-400 italic">
              Détection automatique. Un e-mail de confirmation vous sera envoyé lors de l'inscription.
            </p>
          </form>
        )}

        {/* ============================================================== */}
        {/* VIEW 3: PHONE OTP (SMS) SCREEN (Disabled by default)           */}
        {/* ============================================================== */}
        {authView === 'phone' && (
          <div className="space-y-3 pt-1 text-left">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                <span>Numéro Ivoirien (+225)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setValidationError(null);
                  setPhoneConfirmation(null);
                  setAuthView('providers');
                }}
                className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] text-[11px] leading-[14px] text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white cursor-pointer font-bold shrink-0"
              >
                <ArrowLeft className="w-[14px] h-[14px] shrink-0" />
                <span>Retour</span>
              </button>
            </div>

            {/* Invisible reCAPTCHA container */}
            <div id="recaptcha-phone-container" />

            {!phoneConfirmation ? (
              <form onSubmit={handleSendPhoneOtp} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="onboardingPhoneInput" className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                    Numéro de téléphone (+225)
                  </label>
                  <input
                    id="onboardingPhoneInput"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+225 07 12 34 56 78"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/50 dark:border-[#D4AF37]/30 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                    required
                  />
                  <p className="text-[10px] text-gray-500 dark:text-gray-400">
                    Format 10 chiffres (01, 05, 07...). Limité à 1 envoi/min et 5/jour.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSendingPhoneOtp}
                  className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSendingPhoneOtp ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Envoi du SMS...
                    </span>
                  ) : (
                    <span>Recevoir le code par SMS</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmPhoneOtp} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="onboardingOtpInput" className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                    Code à 6 chiffres reçu
                  </label>
                  <input
                    id="onboardingOtpInput"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={phoneOtpCode}
                    onChange={(e) => setPhoneOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-emerald-500 text-center font-mono tracking-widest text-lg font-bold text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isConfirmingPhoneOtp || phoneOtpCode.length < 6}
                  className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isConfirmingPhoneOtp ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Validation...
                    </span>
                  ) : (
                    <span>Valider mon numéro</span>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

