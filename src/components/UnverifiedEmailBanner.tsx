import React, { useState, useEffect } from 'react';
import { Mail, RefreshCw, Send, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  UNVERIFIED_EMAIL_ACTION_MESSAGE,
  UNVERIFIED_EMAIL_BANNER_MESSAGE,
  UNVERIFIED_EMAIL_BLOCKED_EVENT,
  isUserEmailUnverified,
} from '../utils/emailVerificationGuard';

export const UnverifiedEmailBanner: React.FC = () => {
  const { firebaseUser, isGuest, resendVerificationEmail, refreshEmailVerification } = useAuth();
  const [cooldown, setCooldown] = useState<number>(0);
  const [isResending, setIsResending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [blockedActionPrompt, setBlockedActionPrompt] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    const handleBlockedEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: string }>;
      const msg = customEvent?.detail?.message || UNVERIFIED_EMAIL_ACTION_MESSAGE;
      setDismissed(false);
      setBlockedActionPrompt(msg);
    };
    window.addEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, handleBlockedEvent);
    return () => window.removeEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, handleBlockedEvent);
  }, []);

  // Si l'utilisateur est invité, non connecté, fondateur, ou que l'e-mail est déjà vérifié (ou compte sans e-mail)
  if (
    !firebaseUser ||
    isGuest ||
    !firebaseUser.email ||
    firebaseUser.emailVerified ||
    !isUserEmailUnverified(firebaseUser) ||
    dismissed
  ) {
    return null;
  }

  const handleResend = async () => {
    if (cooldown > 0 || isResending) return;
    setIsResending(true);
    setFeedback(null);
    try {
      const res = await resendVerificationEmail();
      setCooldown(60);
      setFeedback({ text: res.message || "E-mail envoyé. Vérifiez votre boîte de réception et vos spams." });
    } catch (err: any) {
      setFeedback({ text: err.message || "Erreur lors de l'envoi de l'e-mail.", isError: true });
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckVerified = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setFeedback(null);
    try {
      const isVerified = await refreshEmailVerification();
      if (isVerified) {
        setBlockedActionPrompt(null);
        setFeedback({ text: "Adresse e-mail vérifiée avec succès !" });
      } else {
        setFeedback({
          text: "E-mail non encore validé. Cliquez sur le lien reçu dans votre messagerie puis réessayez.",
          isError: true
        });
      }
    } catch (err: any) {
      setFeedback({ text: "Impossible de vérifier le statut.", isError: true });
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div
      data-testid="unverified-email-banner"
      className="w-full bg-gradient-to-r from-amber-600/90 via-amber-500/95 to-yellow-600/90 text-stone-950 py-2 px-3 sm:px-4 text-xs font-semibold shadow-md border-b border-amber-400/40 shrink-0 z-40 transition-all animate-in slide-in-from-top duration-300"
    >
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-center sm:text-left">
          <div className="w-5 h-5 rounded-full bg-black/10 flex items-center justify-center shrink-0">
            <Mail className="w-3.5 h-3.5 text-stone-950" />
          </div>
          <span className="leading-snug">
            {UNVERIFIED_EMAIL_BANNER_MESSAGE}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || isResending}
            data-testid="resend-verification-email-btn"
            className="px-2.5 py-1 rounded-xl bg-black/15 hover:bg-black/25 active:scale-95 text-stone-950 text-[11px] font-black transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {isResending ? (
              <span className="w-3 h-3 border-2 border-stone-950 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-3 h-3" />
            )}
            <span>{cooldown > 0 ? `Renvoyer l'e-mail (${cooldown}s)` : "Renvoyer l'e-mail"}</span>
          </button>

          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={isRefreshing}
            data-testid="refresh-verification-email-btn"
            className="px-2.5 py-1 rounded-xl bg-stone-950 text-amber-300 hover:bg-stone-900 active:scale-95 text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
          >
            {isRefreshing ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            )}
            <span>J'ai vérifié</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            title="Masquer temporairement"
            className="p-1 rounded-lg text-stone-950/60 hover:text-stone-950 hover:bg-black/10 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {blockedActionPrompt && (
        <div
          data-testid="unverified-email-action-blocked-alert"
          className="max-w-4xl mx-auto mt-1.5 py-1.5 px-3 rounded-lg text-[11px] font-bold flex flex-wrap items-center justify-between gap-2 bg-red-950/90 text-amber-100 border border-red-800/40"
        >
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            <span>{blockedActionPrompt}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || isResending}
              data-testid="blocked-alert-resend-btn"
              className="px-2 py-0.5 rounded-lg bg-amber-400 text-stone-950 text-[10px] font-black hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {cooldown > 0 ? `Renvoyer l'e-mail (${cooldown}s)` : "Renvoyer l'e-mail"}
            </button>
            <button
              type="button"
              onClick={() => setBlockedActionPrompt(null)}
              className="p-0.5 rounded text-amber-200/70 hover:text-amber-100 cursor-pointer"
              aria-label="Fermer l'alerte"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`max-w-4xl mx-auto mt-1.5 py-1 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 ${
            feedback.isError
              ? 'bg-red-950/20 text-red-950 border border-red-900/20'
              : 'bg-emerald-950/20 text-emerald-950 border border-emerald-900/20'
          }`}
        >
          {feedback.isError ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};

