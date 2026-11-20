import React, { useEffect, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { CommunityService } from '../../services/communityService';
import { TokenTermsNotice } from '../TokenTermsNotice';

interface Props {
  /** Ouvre la page « Communauté de confiance » (entrer un code, suivre une campagne). */
  onOpenMore?: () => void;
}

/** Carte Parrainage affichée directement sur le Profil : mon code + partage en un clic, sans changer de page. */
export const ReferralCard: React.FC<Props> = ({ onOpenMore }) => {
  const [info, setInfo] = useState<{ code: string; count: number; reward?: { tokensReferrer: number; tokensReferee: number } } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [entered, setEntered] = useState('');
  const [redeemMsg, setRedeemMsg] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  // Si le code a été demandé avant la fin de l'étape « mot de passe », on le redemande dès qu'elle est validée.
  useEffect(() => {
    const again = () => { setError(''); setReloadKey((k) => k + 1); };
    window.addEventListener('afrisos:password-step-ok', again);
    return () => window.removeEventListener('afrisos:password-step-ok', again);
  }, []);
  useEffect(() => {
    let cancelled = false;
    CommunityService.myReferral()
      .then((r) => { if (!cancelled) { setInfo(r); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e?.message || 'Parrainage indisponible.'); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const text = info ? `Rejoins-moi sur AfriSOS, l'application de sécurité citoyenne. Utilise mon code de parrainage ${info.code} à l'inscription : ${appUrl}` : '';
  const enc = encodeURIComponent;

  const copy = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* copie impossible : le code reste affiché */ }
  };

  const redeem = async () => {
    setRedeeming(true);
    try {
      const r: any = await CommunityService.redeemReferral(entered.trim().toUpperCase());
      setRedeemMsg(Number(r?.welcomeTokens) > 0 ? `Code enregistré. +${r.welcomeTokens} jetons offerts 🎁` : 'Code enregistré. Merci !');
      setEntered('');
    } catch (e: any) {
      setRedeemMsg(e?.message || 'Code refusé.');
    } finally {
      setRedeeming(false);
    }
  };

  const nativeShare = async () => {
    try { await (navigator as any).share({ title: 'AfriSOS', text, url: appUrl }); } catch { /* annulé */ }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function';
  const btn = 'flex-1 min-w-[72px] px-2.5 py-2 rounded-xl text-[11px] font-black text-center cursor-pointer active:scale-95 transition-transform';

  return (
    <div className="w-full p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/30 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-base shrink-0">🎁</span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-gray-900 dark:text-white">Parrainage</p>
            <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">Invite un proche avec ton code</p>
          </div>
        </div>
        {info && <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 shrink-0">{info.count} invité(s)</span>}
      </div>

      {error && <p className="text-[11px] text-red-500">{error}</p>}
      {!info && !error && <p className="text-[11px] text-gray-500">Chargement…</p>}

      {info && (
        <>
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-[#D4AF37]/60 bg-[#D4AF37]/5 px-3 py-2.5">
            <span className="font-mono text-lg font-black tracking-widest text-gray-900 dark:text-white select-all">{info.code}</span>
            <button type="button" onClick={copy} className="flex items-center gap-1 text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer" aria-label="Copier le code">
              <Copy className="w-3.5 h-3.5" />{copied ? 'Copié ✓' : 'Copier'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <a className={`${btn} bg-[#25D366] text-white`} href={`https://wa.me/?text=${enc(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a className={`${btn} bg-[#1877F2] text-white`} href={`https://www.facebook.com/sharer/sharer.php?u=${enc(appUrl)}&quote=${enc(text)}`} target="_blank" rel="noopener noreferrer">Facebook</a>
            <a className={`${btn} bg-[#229ED9] text-white`} href={`https://t.me/share/url?url=${enc(appUrl)}&text=${enc(text)}`} target="_blank" rel="noopener noreferrer">Telegram</a>
            <a className={`${btn} bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-100`} href={`sms:?&body=${enc(text)}`}>SMS</a>
            {canNativeShare && (
              <button type="button" onClick={nativeShare} className={`${btn} bg-[#D4AF37] text-black flex items-center justify-center gap-1`}><Share2 className="w-3.5 h-3.5" />Autres</button>
            )}
          </div>

          {info.reward && (info.reward.tokensReferrer > 0 || info.reward.tokensReferee > 0) && (
            <p className="text-[10px] text-[#8A6A12] dark:text-[#D4AF37]">Ton proche reçoit {info.reward.tokensReferee} jeton(s) dès qu'il saisit ton code (email vérifié). Toi, tu reçois {info.reward.tokensReferrer} jeton(s) quand il a fait sa première action.</p>
          )}
          {info.reward && (info.reward.tokensReferrer > 0 || info.reward.tokensReferee > 0) && <TokenTermsNotice />}
          <div className="pt-2 border-t border-gray-200 dark:border-gray-800 space-y-1.5">
            <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Tu as reçu un code ?</p>
            <div className="flex gap-2">
              <input
                value={entered}
                onChange={(e) => setEntered(e.target.value.toUpperCase().slice(0, 11))}
                placeholder="AFRI-XXXXXX"
                className="flex-1 min-w-0 rounded-xl border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-3 py-2 text-xs font-mono text-gray-900 dark:text-white"
                aria-label="Code de parrainage reçu"
              />
              <button type="button" disabled={redeeming || entered.length < 11} onClick={redeem} className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-[11px] font-black disabled:opacity-40 cursor-pointer">Valider</button>
            </div>
            {redeemMsg && <p className="text-[10px] text-[#8A6A12] dark:text-[#D4AF37]">{redeemMsg}</p>}
          </div>
          {onOpenMore && (
            <button type="button" onClick={onOpenMore} className="text-[10px] font-bold text-gray-500 dark:text-gray-400 underline cursor-pointer">Voir les campagnes en cours</button>
          )}
        </>
      )}
    </div>
  );
};

export default ReferralCard;
