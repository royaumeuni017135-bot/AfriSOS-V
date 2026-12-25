import React, { useEffect, useState } from 'react';
import { X, Lock, Mail, Eye, EyeOff, ArrowLeft, Phone, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AfriSOSLogo } from './branding/AfriSOSLogo';
import { GUEST_LOGIN_PROMPT } from '../config/guestPrompt';

export const AuthRequiredModal: React.FC = () => {
  const { 
    showAuthModal, 
    authModalReason, 
    closeAuthRequiredModal, 
    signInWithGoogle, 
    signInWithApple, 
    signInOrSignUpWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    sendPhoneOtp,
    confirmPhoneOtp,
    authError, 
    setAuthError,
    systemConfig,
    isGuest,
    loading,
    showOnboarding,
    triggerAuthRequiredModal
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
  const [validationError, setValidationError] = useState<string | null>(null);

  // Phone form state
  const [phone, setPhone] = useState('');
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] = useState<any>(null);
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);
  const [isConfirmingPhoneOtp, setIsConfirmingPhoneOtp] = useState(false);

  // Invité : le pop-up de connexion revient quelques secondes après sa fermeture (réglable dans config/guestPrompt.ts)
  useEffect(() => {
    if (!GUEST_LOGIN_PROMPT.ENABLED || !isGuest || loading || showOnboarding || showAuthModal) return;
    const t = window.setTimeout(() => triggerAuthRequiredModal(GUEST_LOGIN_PROMPT.REASON), GUEST_LOGIN_PROMPT.REAPPEAR_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [isGuest, loading, showOnboarding, showAuthModal, triggerAuthRequiredModal]);

  useEffect(() => {
    const handleViewRequest = (e: Event) => {
      const detail = (e as CustomEvent<{ view?: 'providers' | 'email' | 'phone' }>).detail;
      if (detail?.view && ['providers', 'email', 'phone'].includes(detail.view)) {
        setAuthError(null);
        setValidationError(null);
        setPhoneConfirmation(null);
        setAuthView(detail.view);
      }
    };
    window.addEventListener('afrisos:auth-modal-view', handleViewRequest);
    return () => window.removeEventListener('afrisos:auth-modal-view', handleViewRequest);
  }, [setAuthError]);

  useEffect(() => {
    if (!showAuthModal) {
      setAuthView('providers');
      setValidationError(null);
      setPhoneConfirmation(null);
    }
  }, [showAuthModal]);

  if (!showAuthModal) return null;

  const isGoogleDisabled = systemConfig && systemConfig.googleLoginEnabled === false;
  const isAppleDisabled = systemConfig && systemConfig.appleLoginEnabled === false;
  const isEmailDisabled = systemConfig && systemConfig.emailLoginEnabled === false;
  const isPhoneLoginEnabled = systemConfig && systemConfig.phoneLoginEnabled === true;

  const handleGoogleClick = async () => {
    if (isGoogleDisabled) return;
    setIsSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleAppleClick = async () => {
    if (isAppleDisabled) return;
    setIsSigningInApple(true);
    try {
      await signInWithApple();
    } finally {
      setIsSigningInApple(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setValidationError(null);
    setEmailNotice(null);
    setShowCreateAccountFallback(false);
    setIsSubmittingEmail(true);

    try {
      await signInOrSignUpWithEmail(trimmedEmail, password);
      closeAuthRequiredModal();
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes("Identifiants") || msg.includes("Aucun compte")) {
        setShowCreateAccountFallback(true);
      }
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  const handleDirectSignUp = async () => {
    if (password.length < 8) {
      setValidationError("Le mot de passe doit comporter au moins 8 caractères.");
      return;
    }
    setValidationError(null);
    setIsSubmittingEmail(true);
    try {
      await signUpWithEmail(email.trim(), password);
      closeAuthRequiredModal();
    } catch (err: any) {
      // Handled in AuthContext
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

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setIsSendingPhoneOtp(true);
    try {
      const confirmation = await sendPhoneOtp(phone.trim(), 'recaptcha-phone-modal-container');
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
      await confirmPhoneOtp(phoneConfirmation, phoneOtpCode.trim());
      closeAuthRequiredModal();
    } catch (err: any) {
      setValidationError(err?.message || "Code SMS incorrect ou expiré.");
    } finally {
      setIsConfirmingPhoneOtp(false);
    }
  };

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 dark:bg-black/85 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/35 light:border-[var(--card-border)] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl relative space-y-4 text-center animate-bottom-sheet afrisos-desktop-modal max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Close Button */}
        <button
          onClick={closeAuthRequiredModal}
          className="absolute top-4 right-4 p-2.5 rounded-full bg-white/5 light:bg-black/5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--card-border)] min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Symbol Icon */}
        <div className="flex justify-center pt-2">
          <div className="w-14 h-14 rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/40 text-[var(--gold)] shadow-md flex items-center justify-center">
            <Lock className="w-7 h-7 text-[var(--gold)]" />
          </div>
        </div>

        {/* Brand & Title */}
        <div className="space-y-1 flex flex-col items-center">
          <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--card-border)] shadow-xs mx-auto">
            <AfriSOSLogo variant="compact" size="sm" className="justify-center" />
          </div>
          <h2 className="text-base sm:text-lg font-black font-serif text-[var(--text-primary)] pt-1">
            Compte AfriSOS Requis
          </h2>
          <p className="text-xs text-[var(--gold)] font-bold">
            {authModalReason || "Cette fonctionnalité nécessite un compte AfriSOS."}
          </p>
        </div>

        {authView === 'providers' && (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed px-1">
            Connectez-vous pour publier des alertes, participer au réseau citoyen et débloquer vos fonctionnalités.
          </p>
        )}

        {/* Error message if any */}
        {(validationError || authError) && (
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium text-left">
            {validationError || authError}
          </div>
        )}

        {/* Information / Password Reset Notice */}
        {emailNotice && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium text-left">
            {emailNotice}
          </div>
        )}

        {/* VIEW 1: MAIN PROVIDERS LIST */}
        {authView === 'providers' && (
          <div className="space-y-2.5 pt-1">
            {/* Official Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={isSigningInGoogle || isGoogleDisabled}
              className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer ${
                isGoogleDisabled 
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-700 cursor-not-allowed' 
                  : 'bg-white text-gray-900 border-gray-300 dark:border-gray-200 hover:bg-gray-50'
              }`}
            >
              {isSigningInGoogle ? (
                <span className="flex items-center gap-2 font-bold text-gray-900">
                  <span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                  <span>Connexion Google...</span>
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
                    {isGoogleDisabled ? 'Google (Indisponible pour le moment)' : 'Continuer avec Google'}
                  </span>
                </>
              )}
            </button>

            {/* Official Apple Sign-In Button */}
            <button
              type="button"
              onClick={handleAppleClick}
              disabled={isSigningInApple || isAppleDisabled}
              className={`btn-apple w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all cursor-pointer ${
                isAppleDisabled
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-700 cursor-not-allowed'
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

            {/* Button: Se connecter avec e-mail et mot de passe */}
            <button
              type="button"
              data-testid="modal-email-login-btn"
              disabled={isEmailDisabled}
              onClick={() => {
                if (isEmailDisabled) return;
                setAuthError(null);
                setValidationError(null);
                setAuthView('email');
              }}
              className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer ${
                isEmailDisabled
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700 cursor-not-allowed'
                  : 'bg-[#F4EFE6] dark:bg-stone-800/80 hover:bg-[#EBE4D8] dark:hover:bg-stone-700/80 text-[var(--text-primary)] border border-[var(--gold)]/50'
              }`}
            >
              <Mail className={`w-4 h-4 ${isEmailDisabled ? 'opacity-30' : 'text-[var(--gold)]'}`} />
              <span>{isEmailDisabled ? 'E-mail (Indisponible)' : 'Se connecter avec e-mail et mot de passe'}</span>
            </button>

            {/* Phone OTP Button (if phoneLoginEnabled is true) */}
            {isPhoneLoginEnabled && (
              <button
                type="button"
                data-testid="modal-phone-login-btn"
                onClick={() => {
                  setAuthError(null);
                  setValidationError(null);
                  setAuthView('phone');
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#0F2A1F] text-[#A7F3D0] border border-[#1F6B4A] light:bg-[#E7F6EE] light:text-[#065F46] light:border-[#86D3AE] font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
              >
                <Phone className="w-4 h-4 text-[#34D399] light:text-[#047857]" />
                <span>Continuer avec mon numéro (+225)</span>
              </button>
            )}

            {/* Guest cancel button */}
            <button
              type="button"
              onClick={closeAuthRequiredModal}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-black/5 dark:bg-white/10 text-[var(--text-primary)] hover:bg-black/10 dark:hover:bg-white/15 font-black text-xs border border-[var(--card-border)] active:scale-[0.98] transition-all cursor-pointer shadow-xs"
            >
              Continuer en mode invité
            </button>

            <p className="text-[10px] text-[var(--text-secondary)] leading-snug text-center px-1">
              En continuant, tu acceptes les{' '}
              <button type="button" className="underline font-bold cursor-pointer" onClick={() => { closeAuthRequiredModal(); window.dispatchEvent(new CustomEvent('afrisos:open-legal')); }}>Conditions d'utilisation</button>
              {' '}et la{' '}
              <button type="button" className="underline font-bold cursor-pointer" onClick={() => { closeAuthRequiredModal(); window.dispatchEvent(new CustomEvent('afrisos:open-legal')); }}>Politique de confidentialité</button>.
            </p>
          </div>
        )}

        {/* VIEW 2: EMAIL FORM IN MODAL */}
        {authView === 'email' && (
          <form onSubmit={handleEmailSubmit} className="space-y-3 text-left pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--gold)] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>E-mail & Mot de passe</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setValidationError(null);
                  setAuthView('providers');
                }}
                className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] text-[11px] leading-[14px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer font-bold shrink-0"
              >
                <ArrowLeft className="w-[14px] h-[14px] shrink-0" />
                <span>Retour</span>
              </button>
            </div>

            {/* Email Field */}
            <div className="space-y-1">
              <label htmlFor="modalEmailInput" className="text-[11px] font-bold text-[var(--text-primary)]">
                Adresse e-mail
              </label>
              <input
                id="modalEmailInput"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setValidationError(null);
                  setShowCreateAccountFallback(false);
                }}
                placeholder="ex: citoyen@afrisos.org"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[var(--gold)]/50 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--gold)]"
                required
              />
            </div>

            {/* Password Field with Eye Toggle & Forgot Link */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="modalPasswordInput" className="text-[11px] font-bold text-[var(--text-primary)]">
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[10px] text-[var(--gold)] hover:underline font-bold cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="relative">
                <input
                  id="modalPasswordInput"
                  type={showPassword ? 'text' : 'password'}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder="8 caractères minimum"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[var(--gold)]/50 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--gold)]"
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
            </div>

            {/* Fallback create account button if not registered */}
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

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmittingEmail}
              className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-[var(--gold)] hover:bg-[#E5BE48] text-black font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isSubmittingEmail ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  Vérification en cours...
                </span>
              ) : (
                <span>Se connecter / Inscription</span>
              )}
            </button>
          </form>
        )}

        {/* VIEW 3: PHONE FORM IN MODAL */}
        {authView === 'phone' && (
          <div className="space-y-3 text-left pt-1">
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
                className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] text-[11px] leading-[14px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer font-bold shrink-0"
              >
                <ArrowLeft className="w-[14px] h-[14px] shrink-0" />
                <span>Retour</span>
              </button>
            </div>

            <div id="recaptcha-phone-modal-container" />

            {!phoneConfirmation ? (
              <form onSubmit={handleSendPhoneOtp} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="modalPhoneInput" className="text-[11px] font-bold text-[var(--text-primary)]">
                    Numéro de téléphone (+225)
                  </label>
                  <input
                    id="modalPhoneInput"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+225 07 12 34 56 78"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[var(--gold)]/50 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--gold)]"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSendingPhoneOtp}
                  className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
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
                  <label htmlFor="modalOtpInput" className="text-[11px] font-bold text-[var(--text-primary)]">
                    Code à 6 chiffres reçu
                  </label>
                  <input
                    id="modalOtpInput"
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
                  className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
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

        <p className="text-[10px] text-[var(--text-muted)] pt-1">
          Vous pourrez également vous connecter à tout moment depuis le profil.
        </p>

      </div>
    </div>
  );
};
