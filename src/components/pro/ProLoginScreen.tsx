import React, { useState } from 'react';
import { Mail, Eye, EyeOff, ArrowLeft, Phone, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * Page de connexion de l'Espace Pro : même présentation et même logique de connexion que le pop-up
 * « Compte AfriSOS Requis » de l'application (Google, Apple, e-mail + mot de passe, mot de passe oublié, numéro +225).
 * Mêmes comptes, mêmes règles de sécurité : tout passe par AuthContext.
 */
export const ProLoginScreen: React.FC<{ onOpenApp: () => void }> = ({ onOpenApp }) => {
  const {
    signInWithGoogle, signInWithApple, signInOrSignUpWithEmail, signUpWithEmail, sendPasswordReset,
    sendPhoneOtp, confirmPhoneOtp, authError, setAuthError, systemConfig
  } = useAuth();

  const [view, setView] = useState<'providers' | 'email' | 'phone'>('providers');
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyApple, setBusyApple] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyEmail, setBusyEmail] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [createFallback, setCreateFallback] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<any>(null);
  const [busyPhone, setBusyPhone] = useState(false);

  const googleOff = !!systemConfig && systemConfig.googleLoginEnabled === false;
  const appleOff = !!systemConfig && systemConfig.appleLoginEnabled === false;
  const emailOff = !!systemConfig && systemConfig.emailLoginEnabled === false;
  const phoneOn = !!systemConfig && systemConfig.phoneLoginEnabled === true;

  const goView = (v: 'providers' | 'email' | 'phone') => {
    setAuthError?.(null); setValidationError(null); setNotice(null); setConfirmation(null); setView(v);
  };

  const onGoogle = async () => { if (googleOff || busyGoogle) return; setBusyGoogle(true); try { await signInWithGoogle(); } finally { setBusyGoogle(false); } };
  const onApple = async () => { if (appleOff || busyApple) return; setBusyApple(true); try { await signInWithApple(); } finally { setBusyApple(false); } };

  const onEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = email.trim();
    if (!em) { setValidationError('Veuillez saisir votre adresse e-mail.'); return; }
    if (!password) { setValidationError('Veuillez saisir votre mot de passe.'); return; }
    if (password.length < 8) { setValidationError('Le mot de passe doit comporter au moins 8 caractères.'); return; }
    setValidationError(null); setNotice(null); setCreateFallback(false); setBusyEmail(true);
    try { await signInOrSignUpWithEmail(em, password); }
    catch (err: any) { const m = err?.message || ''; if (m.includes('Identifiants') || m.includes('Aucun compte')) setCreateFallback(true); }
    finally { setBusyEmail(false); }
  };
  const onCreate = async () => {
    if (password.length < 8) { setValidationError('Le mot de passe doit comporter au moins 8 caractères.'); return; }
    setValidationError(null); setBusyEmail(true);
    try { await signUpWithEmail(email.trim(), password); } catch { /* message géré par AuthContext */ } finally { setBusyEmail(false); }
  };
  const onForgot = async () => {
    const em = email.trim();
    if (!em) { setValidationError('Veuillez renseigner votre adresse e-mail ci-dessus puis cliquer sur « Mot de passe oublié ? ».'); return; }
    setValidationError(null);
    try { const r = await sendPasswordReset(em); setNotice(r.message); }
    catch (err: any) { setNotice(err?.message || "Si ce compte existe, un e-mail vient d'être envoyé."); }
  };
  const onSendOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setValidationError(null); setBusyPhone(true);
    try { const c = await sendPhoneOtp(phone.trim(), 'recaptcha-pro-phone-container'); setConfirmation(c); setNotice('Code SMS envoyé ! Saisissez le code à 6 chiffres reçu.'); }
    catch (err: any) { setValidationError(err?.message || "Erreur lors de l'envoi du SMS."); }
    finally { setBusyPhone(false); }
  };
  const onConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault(); if (!confirmation) return; setValidationError(null); setBusyPhone(true);
    try { await confirmPhoneOtp(confirmation, otp.trim()); }
    catch (err: any) { setValidationError(err?.message || 'Code SMS incorrect ou expiré.'); }
    finally { setBusyPhone(false); }
  };

  const inputCls = 'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[var(--gold)]/50 text-xs text-black dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--gold)]';
  const backBtn = (
    <button type="button" onClick={() => goView('providers')} className="inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[10px] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" /><span>Retour</span>
    </button>
  );

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-black" data-testid="pro-login-screen">
      <div className="w-full max-w-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/35 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 text-center">
        <div className="flex justify-center pt-1">
          <img src="/icons/pro-icon-192.png" alt="AfriSOS Pro" width={96} height={96} className="w-24 h-24 rounded-3xl border border-[var(--gold)]/40 shadow-md" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base sm:text-lg font-black font-serif text-[var(--text-primary)]">Compte AfriSOS Requis</h1>
          <p className="text-xs text-[var(--gold)] font-bold">Espace Pro : entreprises et prestataires.</p>
        </div>
        {view === 'providers' && (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed px-1">Connectez-vous avec votre compte AfriSOS pour accéder à votre espace.</p>
        )}
        {(validationError || authError) && (
          <div role="alert" className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium text-left">{validationError || authError}</div>
        )}
        {notice && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium text-left">{notice}</div>
        )}

        {view === 'providers' && (
          <div className="space-y-2.5 pt-1">
            <button type="button" data-testid="pro-login-google" onClick={onGoogle} disabled={busyGoogle || googleOff}
              className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer ${googleOff ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'}`}>
              {busyGoogle ? (<span className="flex items-center gap-2 font-bold"><span className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" /><span>Connexion Google...</span></span>) : (
                <>
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
                  <span className="font-black">{googleOff ? 'Google (Indisponible pour le moment)' : 'Continuer avec Google'}</span>
                </>
              )}
            </button>
            <button type="button" data-testid="pro-login-apple" onClick={onApple} disabled={busyApple || appleOff}
              className={`btn-apple w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 shadow-md border active:scale-[0.98] transition-all cursor-pointer ${appleOff ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 border-gray-200 dark:border-gray-700 cursor-not-allowed' : ''}`}>
              {busyApple ? (<span className="flex items-center gap-2 font-bold"><span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /><span>Connexion Apple...</span></span>) : (
                <>
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/></svg>
                  <span className="font-black">{appleOff ? 'Apple (Bientôt disponible)' : 'Continuer avec Apple'}</span>
                </>
              )}
            </button>
            <button type="button" data-testid="pro-login-email-btn" disabled={emailOff} onClick={() => !emailOff && goView('email')}
              className={`w-full min-h-[44px] py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer ${emailOff ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 border border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-[#F4EFE6] dark:bg-stone-800/80 hover:bg-[#EBE4D8] dark:hover:bg-stone-700/80 text-[var(--text-primary)] border border-[var(--gold)]/50'}`}>
              <Mail className={`w-4 h-4 ${emailOff ? 'opacity-30' : 'text-[var(--gold)]'}`} />
              <span>{emailOff ? 'E-mail (Indisponible)' : 'Se connecter avec e-mail et mot de passe'}</span>
            </button>
            {phoneOn && (
              <button type="button" data-testid="pro-login-phone-btn" onClick={() => goView('phone')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#0F2A1F] text-[#A7F3D0] border border-[#1F6B4A] light:bg-[#E7F6EE] light:text-[#065F46] light:border-[#86D3AE] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer">
                <Phone className="w-4 h-4" /><span>Continuer avec mon numéro (+225)</span>
              </button>
            )}
            <button type="button" onClick={onOpenApp} className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-black/5 dark:bg-white/10 text-[var(--text-primary)] hover:bg-black/10 dark:hover:bg-white/15 font-black text-xs border border-[var(--card-border)] cursor-pointer">
              Ouvrir l'application AfriSOS
            </button>
            <p className="text-[10px] text-[var(--text-secondary)] leading-snug text-center px-1">
              En continuant, vous acceptez les <a href="/terms" className="underline font-bold">Conditions d'utilisation</a> et la <a href="/privacy" className="underline font-bold">Politique de confidentialité</a>.
            </p>
          </div>
        )}

        {view === 'email' && (
          <form onSubmit={onEmail} className="space-y-3 text-left pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--gold)] flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /><span>E-mail & Mot de passe</span></span>
              {backBtn}
            </div>
            <div className="space-y-1">
              <label htmlFor="proEmailInput" className="text-[11px] font-bold text-[var(--text-primary)]">Adresse e-mail</label>
              <input id="proEmailInput" type="email" inputMode="email" autoComplete="email" value={email} required
                onChange={(e) => { setEmail(e.target.value); setValidationError(null); setCreateFallback(false); }} placeholder="ex: citoyen@afrisos.org" className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="proPasswordInput" className="text-[11px] font-bold text-[var(--text-primary)]">Mot de passe</label>
                <button type="button" onClick={onForgot} className="text-[10px] text-[var(--gold)] hover:underline font-bold cursor-pointer">Mot de passe oublié ?</button>
              </div>
              <div className="relative">
                <input id="proPasswordInput" type={showPassword ? 'text' : 'password'} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="current-password"
                  value={password} required onChange={(e) => { setPassword(e.target.value); setValidationError(null); }} placeholder="8 caractères minimum" className={`${inputCls} pl-3.5 pr-10`} />
                <button type="button" tabIndex={-1} onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer p-1">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {createFallback && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-[11px] space-y-1.5">
                <p className="text-amber-800 dark:text-amber-300 font-bold">S'il s'agit de votre première visite, créez votre compte en un clic :</p>
                <button type="button" onClick={onCreate} disabled={busyEmail} className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <CheckCircle2 className="w-3.5 h-3.5" /><span>Créer mon compte avec cet e-mail</span>
                </button>
              </div>
            )}
            <button type="submit" disabled={busyEmail} className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-[var(--gold)] hover:bg-[#E5BE48] text-black font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer">
              {busyEmail ? (<span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />Vérification en cours...</span>) : <span>Se connecter / Inscription</span>}
            </button>
          </form>
        )}

        {view === 'phone' && (
          <div className="space-y-3 text-left pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /><span>Numéro Ivoirien (+225)</span></span>
              {backBtn}
            </div>
            <div id="recaptcha-pro-phone-container" />
            {!confirmation ? (
              <form onSubmit={onSendOtp} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="proPhoneInput" className="text-[11px] font-bold text-[var(--text-primary)]">Numéro de téléphone (+225)</label>
                  <input id="proPhoneInput" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+225 07 12 34 56 78" className={inputCls} required />
                </div>
                <button type="submit" disabled={busyPhone} className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs disabled:opacity-50 cursor-pointer">{busyPhone ? 'Envoi du SMS...' : 'Recevoir le code par SMS'}</button>
              </form>
            ) : (
              <form onSubmit={onConfirmOtp} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="proOtpInput" className="text-[11px] font-bold text-[var(--text-primary)]">Code à 6 chiffres reçu</label>
                  <input id="proOtpInput" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-emerald-500 text-center font-mono tracking-widest text-lg font-bold text-black dark:text-white" required />
                </div>
                <button type="submit" disabled={busyPhone || otp.length < 6} className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs disabled:opacity-50 cursor-pointer">{busyPhone ? 'Validation...' : 'Valider mon numéro'}</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
