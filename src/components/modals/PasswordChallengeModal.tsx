import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Loader2 } from 'lucide-react';
import { confirmPasswordStepOnServer, sendOwnPasswordReset, translatePasswordError } from '../../services/AccountPasswordService';

interface PasswordChallengeModalProps {
  email: string;
  onSuccess: () => void;
  /** Annuler : déconnecte la personne. */
  onCancel: () => void;
}

/** Étape de sécurité après une connexion Google, pour les comptes qui ont ajouté un mot de passe. Impossible à fermer sans répondre. */
export const PasswordChallengeModal: React.FC<PasswordChallengeModalProps> = ({ email, onSuccess, onCancel }) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordStepOnServer(password);
      onSuccess();
    } catch (err: any) {
      setError(translatePasswordError(err));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    try {
      await sendOwnPasswordReset();
      setInfo(`Un e-mail de réinitialisation vient d'être envoyé à ${email}. Après l'avoir utilisé, saisis ton nouveau mot de passe ici.`);
    } catch (err: any) {
      setError(translatePasswordError(err));
    }
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div data-desktop-overlay="true" data-testid="password-challenge" className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/35 shadow-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4 text-[var(--gold)]" />
          </div>
          <h3 className="text-base font-serif font-black text-[var(--gold)]">Confirme ton mot de passe</h3>
        </div>
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Tu as ajouté un mot de passe à ton compte pour le protéger. Saisis-le pour ouvrir l'application{email ? ` (${email})` : ''}.
        </p>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Ton mot de passe"
          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[var(--gold)]/50 text-xs text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--gold)]"
          autoFocus
        />
        {error && <p className="text-[11px] font-bold text-red-500">{error}</p>}
        {info && <p className="text-[11px] font-bold text-emerald-500">{info}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Valider
        </button>
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
          <button type="button" onClick={forgot} className="text-[var(--gold)] underline cursor-pointer">Mot de passe oublié ?</button>
          <button type="button" onClick={onCancel} className="text-[var(--text-secondary)] cursor-pointer">Annuler et me déconnecter</button>
        </div>
      </form>
    </div>,
    document.body
  );
};
