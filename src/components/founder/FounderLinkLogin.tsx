import React, { useState } from 'react';
import { EmailAuthProvider, linkWithCredential, linkWithPhoneNumber, RecaptchaVerifier, type ConfirmationResult } from 'firebase/auth';
import { auth } from '../../config/firebase';

function explain(e: any): string {
  const c = String(e?.code || '');
  if (c.includes('credential-already-in-use') || c.includes('email-already-in-use')) return 'Ce numéro ou cet e-mail appartient déjà à un autre compte. Dis-le moi : il faudra fusionner les deux comptes (je ne le fais pas sans te montrer le plan).';
  if (c.includes('provider-already-linked')) return 'Déjà lié à ton compte.';
  if (c.includes('requires-recent-login')) return 'Pour ta sécurité, déconnecte-toi puis reconnecte-toi avec Google, et recommence tout de suite.';
  if (c.includes('weak-password')) return 'Mot de passe trop faible (6 caractères minimum, 8 conseillés).';
  if (c.includes('invalid-phone-number')) return 'Numéro invalide. Écris-le avec l\'indicatif, par exemple +225 07 00 00 00 00.';
  if (c.includes('invalid-verification-code')) return 'Code SMS incorrect.';
  return e?.message || 'Opération impossible.';
}

/** Lier un mot de passe (e-mail) et un numéro de téléphone au compte Fondateur : même identité, plusieurs façons d'entrer. */
export const FounderLinkLogin: React.FC = () => {
  const user = auth?.currentUser || null;
  const providers = (user?.providerData || []).map((p) => p.providerId);
  const [linkedPw, setLinkedPw] = useState(providers.includes('password'));
  const [linkedPhone, setLinkedPhone] = useState(providers.includes('phone'));
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [conf, setConf] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(''); setOk(false);
    try { await fn(); } catch (e: any) { setMsg(explain(e)); } finally { setBusy(false); }
  };

  if (!user) return null;
  const field = 'w-full min-h-[44px] rounded-lg px-3 mt-2 text-[14px] bg-[#0B0F18] text-white border border-[#D4AF37]/40';
  const btn = 'w-full min-h-[44px] rounded-lg mt-2 text-[13px] font-bold bg-[#D4AF37] text-black cursor-pointer disabled:opacity-50';

  return (
    <div data-testid="founder-link-login" className="py-2 border-t border-white/10 mt-2">
      <p className="text-[11px] text-gray-400 font-mono uppercase tracking-wider">Modes de connexion liés à ton compte</p>
      <p className="text-[12px] text-white mt-1">Google : oui · E-mail + mot de passe : {linkedPw ? 'oui' : 'non'} · Téléphone : {linkedPhone ? 'oui' : 'non'}</p>

      {!linkedPw && user.email && (
        <form onSubmit={(e) => { e.preventDefault(); if (pw !== pw2) { setMsg('Les deux mots de passe ne sont pas identiques.'); return; }
          run(async () => { await linkWithCredential(user, EmailAuthProvider.credential(user.email!, pw)); setLinkedPw(true); setPw(''); setPw2(''); setOk(true); setMsg('E-mail + mot de passe liés.'); }); }}>
          <p className="text-[12px] text-gray-300 mt-2">Créer un mot de passe pour {user.email}</p>
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Nouveau mot de passe" className={field} />
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirme le mot de passe" className={field} />
          <button type="submit" disabled={busy || pw.length < 6} className={btn}>{busy ? '...' : 'Lier l\'e-mail et le mot de passe'}</button>
        </form>
      )}

      {!linkedPhone && (
        !conf ? (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => {
            const verifier = new RecaptchaVerifier(auth!, 'recaptcha-founder-link', { size: 'invisible' });
            setConf(await linkWithPhoneNumber(user, phone.trim(), verifier)); setMsg('Code envoyé par SMS.'); setOk(true); }); }}>
            <p className="text-[12px] text-gray-300 mt-3">Lier ton numéro de téléphone</p>
            <input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+225 07 00 00 00 00" className={field} />
            <button type="submit" disabled={busy || phone.trim().length < 8} className={btn}>{busy ? '...' : 'Recevoir le code par SMS'}</button>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => { await conf.confirm(otp.trim()); setLinkedPhone(true); setConf(null); setOtp(''); setOk(true); setMsg('Téléphone lié.'); }); }}>
            <input type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="Code reçu par SMS" className={field} />
            <button type="submit" disabled={busy || otp.trim().length < 4} className={btn}>{busy ? '...' : 'Valider le code'}</button>
          </form>
        )
      )}
      <div id="recaptcha-founder-link" />
      {msg && <p className="text-[12px] font-bold mt-2" style={{ color: ok ? '#86efac' : '#fca5a5' }}>{msg}</p>}
    </div>
  );
};
