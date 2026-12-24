import React, { useState } from 'react';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { InfoBubble } from '../ui/InfoBubble';
import { PasswordChoicesModal } from './PasswordChoicesModal';
import {
  addPasswordToCurrentAccount,
  getAccountPasswordInfo,
  sendOwnPasswordReset,
  translatePasswordError,
} from '../../services/AccountPasswordService';

/**
 * Paramètres : ajouter un mot de passe à un compte Google, Apple ou téléphone.
 * Invisible pour les comptes créés avec e-mail + mot de passe (ils en ont déjà un).
 */
export const AccountPasswordSection: React.FC = () => {
  const { firebaseUser, isGuest } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [, force] = useState(0);
  const [showChoices, setShowChoices] = useState(false);

  if (isGuest || !firebaseUser) return null;
  const info = getAccountPasswordInfo(firebaseUser);
  if (info.createdWithPassword) return null;

  const input = 'w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:outline-none focus:border-[#D4AF37]';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (password !== confirm) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    setBusy(true);
    try {
      const res = await addPasswordToCurrentAccount(email, password);
      setPassword('');
      setConfirm('');
      setMessage(res.verificationSent ? "Mot de passe ajouté. Un e-mail de validation vient d'être envoyé : clique sur son lien pour valider ton adresse." : 'Mot de passe ajouté.');
      force((n) => n + 1);
    } catch (err: any) {
      setError(translatePasswordError(err));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setMessage(null);
    try {
      await sendOwnPasswordReset();
      setMessage(`Un e-mail de réinitialisation vient d'être envoyé à ${info.email}.`);
    } catch (err: any) {
      setError(translatePasswordError(err));
    }
  };

  return (
    <div className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-2.5" data-testid="account-password-section">
      <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
        {info.hasPassword ? <ShieldCheck className="w-4 h-4 text-emerald-500" /> : <KeyRound className="w-4 h-4 text-[#D4AF37]" />}
        <span>{info.hasPassword ? 'Mot de passe de protection actif' : 'Ajouter un mot de passe'}</span>
        <InfoBubble variant="icon" title="Mot de passe de protection" long>
          <p>Un mot de passe ajoute une protection : après chaque connexion avec Google, l'application te le demande avant de s'ouvrir.</p>
          <p>Si tu l'oublies, utilise « Mot de passe oublié » : tu reçois un e-mail pour en choisir un nouveau.</p>
          {info.isPhoneAccount && !info.hasEmail && <p>Ton compte a été créé avec ton numéro : tu dois d'abord donner une adresse e-mail, que tu valides avec un lien reçu par e-mail.</p>}
        </InfoBubble>
      </p>

      {info.hasPassword ? (
        <div className="space-y-2">
          <p className="text-gray-400 light:text-[#57524D] leading-relaxed">Ce mot de passe sera demandé après chaque connexion avec Google.</p>
          <button type="button" onClick={forgot} className="px-3 py-2 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#8C6D1F] font-bold text-[11px] cursor-pointer">
            Mot de passe oublié ? Recevoir un e-mail
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-2">
          {!info.hasEmail && (
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Ton adresse e-mail" className={input} required />
          )}
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Nouveau mot de passe (8 caractères minimum)" className={input} required />
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Répète le mot de passe" className={input} required />
          <button type="submit" disabled={busy} className="w-full min-h-[40px] rounded-xl bg-[#D4AF37] text-black font-black text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Ajouter le mot de passe
          </button>
        </form>
      )}
      {info.hasPassword && (
        <button type="button" onClick={() => setShowChoices(true)} className="w-full py-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-[11px] min-h-[40px] cursor-pointer">
          Choisir où mon mot de passe est demandé
        </button>
      )}
      {showChoices && <PasswordChoicesModal onClose={() => setShowChoices(false)} />}
      {error && <p className="text-[11px] font-bold text-red-500">{error}</p>}
      {message && <p className="text-[11px] font-bold text-emerald-500">{message}</p>}
    </div>
  );
};
