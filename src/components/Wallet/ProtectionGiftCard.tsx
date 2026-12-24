import React, { useCallback, useEffect, useState } from 'react';
import { Gift, Copy, Share2, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ProtectionGiftService, giftShareText, type GiftSummary } from '../../services/ProtectionGiftService';

const AMOUNTS = [50, 100, 200, 500];
export const GIFT_CUSTOM_MIN = 20;
export const GIFT_CUSTOM_MAX = 2000;

/** Cadeau de protection : offrir des jetons à un proche (code à partager) ou entrer un code reçu. Caché tant que le module est inactif. */
export const ProtectionGiftCard: React.FC = () => {
  const { firebaseUser, isGuest } = useAuth();
  const { isModuleVisible } = useModuleRegistry();
  const enabled = !isGuest && !!firebaseUser && isModuleVisible('protection_gifts');
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(100);
  const [customAmount, setCustomAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ code: string; tokens: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [codeIn, setCodeIn] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [gifts, setGifts] = useState<GiftSummary[]>([]);

  const load = useCallback(async () => {
    try { setGifts(await ProtectionGiftService.mine()); } catch { /* silencieux */ }
  }, []);
  useEffect(() => { if (enabled && open) load(); }, [enabled, open, load]);

  if (!enabled) return null;

  const amountOk = Number.isInteger(amount) && amount >= GIFT_CUSTOM_MIN && amount <= GIFT_CUSTOM_MAX;
  const pickCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setCustomAmount(digits);
    if (digits) setAmount(Number(digits));
  };

  const create = async () => {
    if (!amountOk) { setMsg({ ok: false, text: `Choisis entre ${GIFT_CUSTOM_MIN} et ${GIFT_CUSTOM_MAX} jetons.` }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await ProtectionGiftService.createTokenGift(amount);
      setCreated({ code: r.code, tokens: r.tokens });
      load();
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Impossible de créer le cadeau.' }); }
    finally { setBusy(false); }
  };

  const redeem = async () => {
    if (codeIn.trim().length < 12) { setMsg({ ok: false, text: 'Écris le code en entier.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await ProtectionGiftService.redeem(codeIn);
      setMsg({ ok: true, text: r.message }); setCodeIn('');
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Code non valide.' }); }
    finally { setBusy(false); }
  };

  const cancel = async (id: string) => {
    setBusy(true); setMsg(null);
    try { const r = await ProtectionGiftService.cancel(id); setMsg({ ok: true, text: `${r.refunded} jetons te sont rendus.` }); load(); }
    catch (e: any) { setMsg({ ok: false, text: e?.message || "Impossible d'annuler." }); }
    finally { setBusy(false); }
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  const share = (code: string, tokens: number) => {
    const text = giftShareText(code, `${tokens} jetons`);
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  return (
    <div className="my-3 rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#0B1020] text-[#171513] dark:text-white p-4 space-y-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between gap-2 min-h-[44px] cursor-pointer">
        <span className="flex items-center gap-2 text-sm font-black"><Gift className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" /> Cadeau de protection</span>
        <span className="text-xs text-[#57524D] dark:text-[#CBD5E1]">Ouvrir</span>
      </button>
      {open && (
        <div data-testid="gift-popup" data-desktop-overlay="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md" onClick={() => setOpen(false)}>
        <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#0B1020] text-[#171513] dark:text-white p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-black"><Gift className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" /> Cadeau de protection</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="min-h-[36px] px-3 rounded-full border border-gray-400 text-xs font-bold cursor-pointer">Fermer ✕</button>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold">Offrir des jetons à un proche</p>
            <div className="flex flex-wrap gap-2">
              {AMOUNTS.map((a) => (
                <button key={a} type="button" onClick={() => { setAmount(a); setCustomAmount(''); }} aria-pressed={amount === a}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${amount === a ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-gray-300 dark:border-gray-700'}`}>{a} jetons</button>
              ))}
            </div>
            <input
              type="text" inputMode="numeric" data-testid="gift-custom-amount"
              value={customAmount} onChange={(e) => pickCustom(e.target.value)}
              placeholder={`Ou écris le nombre de jetons (${GIFT_CUSTOM_MIN} à ${GIFT_CUSTOM_MAX})`}
              aria-label="Nombre de jetons à offrir"
              className="w-full min-h-[44px] px-3 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm"
            />
            <button type="button" disabled={busy || !amountOk} onClick={create} className="block w-[88%] mx-auto min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-40">
              {busy ? 'Patiente…' : amountOk ? `Créer un cadeau de ${amount} jetons` : 'Montant invalide'}
            </button>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1]">Les jetons sont retirés de ton portefeuille tout de suite. Si personne n'utilise le code, tu peux annuler et les récupérer.</p>
            {created && (
              <div className="rounded-2xl border border-dashed border-[#D4AF37] p-3 space-y-2 bg-amber-50 dark:bg-black/30">
                <p className="text-[11px] font-bold">Ton code (montré une seule fois, garde-le) :</p>
                <p className="text-lg font-black tracking-widest text-center select-all">{created.code}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => copy(created.code)} className="min-h-[44px] rounded-xl border border-gray-400 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? 'Copié' : 'Copier'}</button>
                  <button type="button" onClick={() => share(created.code, created.tokens)} className="min-h-[44px] rounded-xl bg-[#F5EAC4] text-[#6B5210] border border-[#D4AF37] dark:bg-[#D4AF37] dark:text-black dark:border-[#D4AF37] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"><Share2 className="w-4 h-4" />Partager</button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold">J'ai un code cadeau</p>
            <input value={codeIn} onChange={(e) => setCodeIn(e.target.value.toUpperCase().slice(0, 14))} placeholder="XXXX-XXXX-XXXX" autoCapitalize="characters" aria-label="Code cadeau"
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm tracking-widest text-center outline-none focus:border-[#D4AF37]" />
            <button type="button" disabled={busy} onClick={redeem} className="block w-[88%] mx-auto min-h-[44px] rounded-xl bg-[#F5EAC4] text-[#6B5210] border border-[#D4AF37] dark:bg-[#D4AF37] dark:text-black dark:border-[#D4AF37] text-xs font-black cursor-pointer disabled:opacity-40">Utiliser mon code</button>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1]">Pour un Cercle familial offert : crée d'abord ton cercle (gratuit), puis entre le code.</p>
          </div>

          {gifts.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-bold">Mes cadeaux</p>
              {gifts.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-gray-100 dark:border-gray-800">
                  <span>{g.kind === 'tokens' ? `${g.tokens} jetons` : `Cercle ${g.plan}`} — {g.status === 'ACTIVE' ? 'pas encore utilisé' : g.status === 'REDEEMED' ? 'utilisé ✅' : 'annulé'}</span>
                  {g.status === 'ACTIVE' && g.kind === 'tokens' && (
                    <button type="button" disabled={busy} onClick={() => cancel(g.id)} className="px-2 py-1 rounded-lg border border-red-400 text-red-600 dark:text-red-400 font-bold cursor-pointer">Annuler</button>
                  )}
                </div>
              ))}
            </div>
          )}
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-xs font-bold ${msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
        </div>
        </div>
      )}
    </div>
  );
};
