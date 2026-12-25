import React, { useEffect, useState } from 'react';
import { CommunityService } from '../../services/communityService';
import { TokenTermsNotice } from '../TokenTermsNotice';

interface Props {
  /** Identifiant du citoyen connecté (pas d'invité) */
  userId?: string | null;
  /** Le module parrainage est visible pour les citoyens */
  moduleVisible: boolean;
  /** On n'affiche la question que sur l'accueil, jamais au milieu d'une action */
  onHome: boolean;
  onToast?: (msg: string) => void;
}

const keyFor = (uid: string) => `afrisos_referral_prompt_${uid}`;
const readFlag = (uid: string): boolean => { try { return localStorage.getItem(keyFor(uid)) === '1'; } catch { return false; } };
const writeFlag = (uid: string) => { try { localStorage.setItem(keyFor(uid), '1'); } catch { /* stockage indisponible */ } };

/**
 * « Tu as un code de parrainage ? » — affiché UNE SEULE FOIS par citoyen, seulement si le module est visible
 * et si le citoyen n'a pas déjà saisi de code. Il peut passer.
 */
export const ReferralWelcomePrompt: React.FC<Props> = ({ userId, moduleVisible, onHome, onToast }) => {
  const [open, setOpen] = useState(false);
  const [welcome, setWelcome] = useState(0);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!userId || !moduleVisible || !onHome || checked || readFlag(userId)) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const st = await CommunityService.referralStatus();
        if (cancelled) return;
        setChecked(true);
        if (st.redeemed) { writeFlag(userId); return; }
        setWelcome(Number(st.welcomeTokens || 0));
        setOpen(true);
      } catch {
        // Module inactif ou réseau indisponible : on ne dit rien et on réessaiera plus tard.
      }
    }, 2500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [userId, moduleVisible, onHome, checked]);

  if (!open || !userId) return null;

  const skip = () => { writeFlag(userId); setOpen(false); };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const r: any = await CommunityService.redeemReferral(code.trim().toUpperCase());
      writeFlag(userId);
      setOpen(false);
      const won = Number(r?.welcomeTokens || 0);
      onToast?.(won > 0 ? `Code accepté ! +${won} jetons offerts 🎁` : 'Code enregistré. Merci !');
    } catch (e: any) {
      setError(e?.message || 'Code refusé.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/70 backdrop-blur-lg px-5" role="dialog" aria-modal="true" aria-label="Code de parrainage" data-testid="referral-welcome-prompt">
      <div className="w-full max-w-sm rounded-3xl border border-[#D4AF37]/40 bg-[#0A0A0A] light:bg-white p-5 space-y-3 shadow-2xl">
        <p className="text-base font-black text-[#F3D98B] light:text-[#8A6A12]">🎁 Tu as un code de parrainage ?</p>
        <p className="text-xs text-slate-300 light:text-[#57524D]">
          {welcome > 0
            ? `Saisis le code d'un proche : tu reçois ${welcome} jetons offerts, et lui aussi est récompensé quand tu es actif.`
            : "Saisis le code d'un proche. Il sera récompensé quand tu seras actif."}
        </p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="AFRI-XXXXXX"
          aria-label="Code de parrainage reçu"
          autoCapitalize="characters"
          className="w-full rounded-xl border border-[#D4AF37]/40 bg-black/40 light:bg-white px-3 py-2.5 text-sm font-mono tracking-wider text-white light:text-[#171513] outline-none"
        />
        {error && <p className="text-xs text-red-400 light:text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={skip} disabled={busy} className="flex-1 px-3 py-2.5 rounded-xl text-xs font-black border border-[#D4AF37]/30 text-slate-300 light:text-[#57524D] cursor-pointer">Passer</button>
          <button type="button" onClick={submit} disabled={busy || code.trim().length < 8} className="flex-1 px-3 py-2.5 rounded-xl text-xs font-black bg-[#D4AF37] text-black disabled:opacity-50 cursor-pointer">Valider</button>
        </div>
        {welcome > 0 && <TokenTermsNotice />}
      </div>
    </div>
  );
};

export default ReferralWelcomePrompt;
