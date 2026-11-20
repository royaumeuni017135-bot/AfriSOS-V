import React, { useState, useEffect, useRef } from 'react';
import {
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
  checkActionCode
} from 'firebase/auth';
import { auth } from '../config/firebase';
import { CheckCircle2, AlertTriangle, Lock, Eye, EyeOff, Loader2, ArrowLeft, ShieldCheck } from 'lucide-react';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export interface AuthActionViewProps {
  onGoHome?: () => void;
  onOpenAuthModal?: () => void;
}

export type AuthActionStatus =
  | 'checking'
  | 'verify_success'
  | 'reset_form'
  | 'reset_success'
  | 'recover_success'
  | 'error';

/**
  * Valide et assainit l'URL de redirection finale continueUrl.
  * Seul le domaine officiel https://afrisos.online (et l'origine courante) sont autorisés.
  * Toute URL externe ou invalide est remplacée par '/'.
  */
export function sanitizeContinueUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '/';

  // Chemin relatif local sur la même origine
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const allowedHostnames = ['afrisos.online', 'www.afrisos.online'];
    if (typeof window !== 'undefined' && window.location?.hostname) {
      const currentHost = window.location.hostname.toLowerCase();
      if (!allowedHostnames.includes(currentHost)) {
        allowedHostnames.push(currentHost);
      }
    }
    if (allowedHostnames.includes(parsed.hostname.toLowerCase())) {
      return parsed.toString();
    }
  } catch {
    // Structure d'URL invalide
  }

  return '/';
}

/**
  * Traduit les erreurs Firebase Auth Action en français clair et convivial.
  */
export function translateAuthActionError(err: any, mode?: string): string {
  const code = err?.code || '';
  const msg = (err?.message || '').toLowerCase();

  if (code === 'auth/expired-action-code' || msg.includes('expired-action-code')) {
    if (mode === 'verifyEmail') {
      return "Ce lien de confirmation a expiré. Demandez un nouvel e-mail de confirmation depuis la bande jaune de l'application.";
    }
    if (mode === 'resetPassword') {
      return "Ce lien de réinitialisation a expiré. Veuillez soumettre une nouvelle demande de mot de passe oublié.";
    }
    return "Ce lien de sécurité a expiré. Veuillez refaire une demande.";
  }

  if (code === 'auth/invalid-action-code' || msg.includes('invalid-action-code')) {
    return "Ce lien a déjà été utilisé ou n'est plus valide.";
  }

  if (
    code === 'auth/network-request-failed' ||
    msg.includes('network') ||
    msg.includes('offline') ||
    msg.includes('failed to fetch')
  ) {
    return "Pas de connexion Internet, vérifiez votre réseau et réessayez.";
  }

  return "Une erreur est survenue lors du traitement du lien.";
}

export const AuthActionView: React.FC<AuthActionViewProps> = ({ onGoHome, onOpenAuthModal }) => {
  const [status, setStatus] = useState<AuthActionStatus>('checking');
  const [mode, setMode] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [continueUrl, setContinueUrl] = useState<string>('/');

  // Formulaire réinitialisation mot de passe
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);

  // Clé d'action stockée uniquement en mémoire volatile pour l'exécution du formulaire resetPassword
  const savedOobCodeRef = useRef<string | null>(null);
  const hasProcessedRef = useRef<boolean>(false);

  useEffect(() => {
    if (hasProcessedRef.current) return;
    hasProcessedRef.current = true;

    const urlParams = new URLSearchParams(window.location.search);
    const parsedMode = urlParams.get('mode') || '';
    const oobCode = urlParams.get('oobCode') || urlParams.get('apiKey') || '';
    const rawContinueUrl = urlParams.get('continueUrl');
    const safeContinueUrl = sanitizeContinueUrl(rawContinueUrl);

    setMode(parsedMode);
    setContinueUrl(safeContinueUrl);

    // Sécurité : Retirer immédiatement les paramètres oobCode de la barre d'adresse
    if (window.location.search && typeof window.history?.replaceState === 'function') {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (!oobCode || !parsedMode) {
      setStatus('error');
      setErrorMessage("Lien invalide ou paramètres manquants.");
      return;
    }

    savedOobCodeRef.current = oobCode;

    const processAction = async () => {
      try {
        if (parsedMode === 'verifyEmail') {
          if (auth) {
            await applyActionCode(auth, oobCode);
            if (auth.currentUser) {
              try {
                if (typeof auth.currentUser.getIdToken === 'function') {
                  await auth.currentUser.getIdToken(true);
                }
                if (typeof auth.currentUser.reload === 'function') {
                  await auth.currentUser.reload();
                }
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('afrisos:email-verified'));
                }
              } catch (rErr) {
                console.warn('[AuthAction] Impossible de rafraîchir le statut emailVerified:', rErr);
              }
            }
          }
          setStatus('verify_success');
        } else if (parsedMode === 'resetPassword') {
          if (auth) {
            await verifyPasswordResetCode(auth, oobCode);
          }
          setStatus('reset_form');
        } else if (parsedMode === 'recoverEmail') {
          if (auth) {
            await checkActionCode(auth, oobCode);
            await applyActionCode(auth, oobCode);
          }
          setStatus('recover_success');
        } else {
          setStatus('error');
          setErrorMessage("Type d'action non reconnu.");
        }
      } catch (err: any) {
        setStatus('error');
        setErrorMessage(translateAuthActionError(err, parsedMode));
      }
    };

    processAction();
  }, []);

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!newPassword || newPassword.length < 8) {
      setFormError("Le mot de passe doit comporter au moins 8 caractères.");
      return;
    }

    if (!savedOobCodeRef.current) {
      setFormError("Code de vérification introuvable. Veuillez cliquer à nouveau sur le lien de votre e-mail.");
      return;
    }

    if (!auth) {
      setFormError("Service indisponible pour le moment. Réessaie dans un instant.");
      return;
    }

    setIsSubmittingReset(true);
    try {
      await confirmPasswordReset(auth, savedOobCodeRef.current, newPassword);
      setStatus('reset_success');
    } catch (err: any) {
      setFormError(translateAuthActionError(err, 'resetPassword'));
    } finally {
      setIsSubmittingReset(false);
    }
  };

  const handleNavigateHome = () => {
    if (continueUrl && continueUrl !== '/' && continueUrl !== window.location.href) {
      window.location.href = continueUrl;
    } else if (onGoHome) {
      onGoHome();
    } else {
      window.location.href = '/';
    }
  };

  return (
    <div className="h-[100vh] h-[100dvh] min-h-[100vh] min-h-[100dvh] afrisos-dvh afrisos-ios-dvh afrisos-min-dvh afrisos-ios-min-dvh overflow-y-auto w-full bg-[#050505] light:bg-[#FBF9F4] text-white light:text-[#171513] flex flex-col items-center justify-center p-4 select-none">
      {/* En-tête / Logo Brand */}
      <div className="mb-6 flex flex-col items-center gap-2">
        <AfriSOSLogo variant="full" size="md" />
        <span className="text-xs font-serif italic text-[#D4AF37] light:text-[#7A6200]">
          Sécurité &amp; Solidarité
        </span>
      </div>

      {/* Carte Principale */}
      <div className="w-full max-w-md p-6 rounded-3xl bg-[#0F0F10] light:bg-[#FFFDF8] border border-gray-800/85 light:border-[#E5E0D5] shadow-2xl space-y-5">
        
        {/* State 1: Verification / Loading */}
        {status === 'checking' && (
          <div className="py-8 flex flex-col items-center text-center space-y-4">
            <Loader2 className="w-10 h-10 text-[#D4AF37] animate-spin" />
            <div className="space-y-1">
              <h2 className="text-base font-bold">Vérification en cours…</h2>
              <p className="text-xs text-gray-400 light:text-[#5A5248]">
                Veuillez patienter pendant le traitement de votre lien de sécurité.
              </p>
            </div>
          </div>
        )}

        {/* State 2: verify_success */}
        {status === 'verify_success' && (
          <div className="py-4 flex flex-col items-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center ring-4 ring-emerald-500/10">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white light:text-[#171513]">
                Adresse e-mail confirmée ! 🟢
              </h2>
              <p className="text-xs text-gray-300 light:text-[#5A5248] leading-relaxed">
                Ton adresse e-mail est confirmée. Tu peux maintenant profiter de toutes les fonctionnalités d&apos;AfriSOS en toute sérénité.
              </p>
            </div>
            <button
              type="button"
              onClick={handleNavigateHome}
              className="w-full mt-2 py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wide transition-all active:scale-95 shadow-md cursor-pointer"
            >
              Ouvrir Afri SOS
            </button>
          </div>
        )}

        {/* State 3: reset_form */}
        {status === 'reset_form' && (
          <form onSubmit={handleConfirmPasswordReset} className="space-y-4">
            <div className="flex items-center gap-3 pb-2 border-b border-gray-800 light:border-[#E5E0D5]">
              <div className="p-2.5 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#7A6200]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-black text-white light:text-[#171513]">
                  Nouveau mot de passe
                </h2>
                <p className="text-[11px] text-gray-400 light:text-[#5A5248]">
                  Saisissez votre nouveau mot de passe (8 caractères minimum).
                </p>
              </div>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 light:text-red-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-gray-300 light:text-[#171513]">
                Nouveau mot de passe
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 caractères"
                  disabled={isSubmittingReset}
                  autoFocus
                  className="w-full py-2.5 pl-3.5 pr-10 rounded-xl bg-black/40 light:bg-white border border-gray-700 light:border-[#D5CEBF] text-white light:text-[#171513] text-sm focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white light:hover:text-black cursor-pointer p-1"
                  title={showPassword ? 'Masquer' : 'Afficher'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmittingReset || newPassword.length < 8}
              className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-black text-xs uppercase tracking-wide transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmittingReset ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enregistrement…</span>
                </>
              ) : (
                <span>Enregistrer le mot de passe</span>
              )}
            </button>
          </form>
        )}

        {/* State 4: reset_success */}
        {status === 'reset_success' && (
          <div className="py-4 flex flex-col items-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center ring-4 ring-emerald-500/10">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white light:text-[#171513]">
                Mot de passe réinitialisé ! 🟢
              </h2>
              <p className="text-xs text-gray-300 light:text-[#5A5248] leading-relaxed">
                Votre mot de passe a été mis à jour avec succès. Vous pouvez désormais vous connecter à votre compte AfriSOS.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenAuthModal) onOpenAuthModal();
                else handleNavigateHome();
              }}
              className="w-full mt-2 py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wide transition-all active:scale-95 shadow-md cursor-pointer"
            >
              Se connecter
            </button>
          </div>
        )}

        {/* State 5: recover_success */}
        {status === 'recover_success' && (
          <div className="py-4 flex flex-col items-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center ring-4 ring-emerald-500/10">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white light:text-[#171513]">
                Adresse e-mail rétablie 🟢
              </h2>
              <p className="text-xs text-gray-300 light:text-[#5A5248] leading-relaxed">
                L&apos;ancienne adresse e-mail de votre compte AfriSOS a été réactivée avec succès.
              </p>
            </div>
            <button
              type="button"
              onClick={handleNavigateHome}
              className="w-full mt-2 py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wide transition-all active:scale-95 shadow-md cursor-pointer"
            >
              Ouvrir Afri SOS
            </button>
          </div>
        )}

        {/* State 6: error */}
        {status === 'error' && (
          <div className="py-4 flex flex-col items-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center ring-4 ring-red-500/10">
              <AlertTriangle className="w-8 h-8 text-red-500" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-black text-white light:text-[#171513]">
                Lien non valide ou expiré
              </h2>
              <p className="text-xs text-red-400 light:text-red-700 bg-red-500/10 p-3 rounded-xl border border-red-500/20 leading-relaxed font-medium">
                {errorMessage || "Une erreur est survenue lors du traitement du lien."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleNavigateHome}
              className="w-full mt-2 py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/20 light:bg-stone-200 light:hover:bg-stone-300 text-white light:text-[#171513] font-bold text-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retourner à l&apos;accueil</span>
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
