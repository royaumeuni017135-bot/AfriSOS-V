import React, { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAuth } from 'firebase/auth';
import { Gift, X, Copy, Share2 } from 'lucide-react';

async function api(path: string, init?: RequestInit) {
  const token = await getAuth().currentUser?.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) }
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

interface CodeRow { id: string; amountTokens: number; status: string; last3: string; createdAt: string; expiresAt: string }
const PRESETS = [10, 20, 50, 100, 200];
export const RECHARGE_CUSTOM_MIN = 5;
export const RECHARGE_CUSTOM_MAX = 1000;
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Actif', REDEEMED: 'Utilisé', CANCELLED: 'Annulé' };

/** Codes de recharge : offrir des jetons à quelqu'un qui n'a pas l'application (il les tape en USSD). */
export const RechargeCodesCard: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'give' | 'use' | 'mine'>('give');
  const [amount, setAmount] = useState(20);
  const [customAmount, setCustomAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [created, setCreated] = useState<{ display: string; amountTokens: number } | null>(null);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [useInput, setUseInput] = useState('');

  const loadCodes = useCallback(async () => {
    const r = await api('/api/boutique/recharge-codes');
    if (r.ok) setCodes(r.body.codes || []);
  }, []);

  const amountOk = Number.isInteger(amount) && amount >= RECHARGE_CUSTOM_MIN && amount <= RECHARGE_CUSTOM_MAX;
  const pickCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setCustomAmount(digits);
    if (digits) setAmount(Number(digits));
  };

  const create = async () => {
    if (!amountOk) { setMsg(`Choisis entre ${RECHARGE_CUSTOM_MIN} et ${RECHARGE_CUSTOM_MAX} jetons.`); return; }
    setBusy(true); setMsg(''); setCreated(null);
    const r = await api('/api/boutique/recharge-codes', {
      method: 'POST', body: JSON.stringify({ amountTokens: amount, idempotencyKey: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` })
    });
    setBusy(false);
    if (r.ok) setCreated({ display: r.body.display, amountTokens: r.body.amountTokens });
    else setMsg(r.status === 402 ? `Il te manque ${r.body.missingTokens} jetons.` : (r.body?.error || 'Impossible de créer le code.'));
  };

  const redeem = async () => {
    setBusy(true); setMsg('');
    const r = await api('/api/boutique/recharge-codes/redeem', { method: 'POST', body: JSON.stringify({ code: useInput }) });
    setBusy(false);
    if (r.ok) { setMsg(`+${r.body.amountTokens} jetons ajoutés. Nouveau solde : ${r.body.balance}.`); setUseInput(''); }
    else setMsg(r.body?.error || 'Code refusé.');
  };

  const cancel = async (id: string) => {
    if (!window.confirm('Annuler ce code ? Tes jetons te seront rendus.')) return;
    setBusy(true); setMsg('');
    const r = await api(`/api/boutique/recharge-codes/${id}/cancel`, { method: 'POST' });
    setBusy(false);
    if (r.ok) { setMsg(`Code annulé : ${r.body.refunded} jetons rendus.`); loadCodes(); } else setMsg(r.body?.error || 'Annulation impossible.');
  };

  const share = async (text: string) => {
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setMsg('Copié.'); }
    } catch { /* annulé */ }
  };

  const shareText = created ? `Code de recharge AfriSOS : ${created.display} (${created.amountTokens} jetons). Compose le code USSD AfriSOS, puis Mon compte > Recharger > J'ai un code.` : '';

  const tabBtn = (id: typeof tab, label: string) => (
    <button type="button" onClick={() => { setTab(id); setMsg(''); if (id === 'mine') loadCodes(); }}
      className={`flex-1 min-h-[40px] rounded-xl text-[11px] font-bold border ${tab === id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300'}`}>{label}</button>
  );

  return (
    <>
      <div className="p-4 rounded-3xl bg-white dark:bg-black/60 border border-amber-200/80 dark:border-gray-800/80 shadow-xs flex items-center justify-between gap-3 mt-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-[#D4AF37] shrink-0"><Gift className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h3 className="text-xs font-black text-gray-900 dark:text-white font-serif">Codes de recharge</h3>
            <p className="text-[10px] text-gray-600 dark:text-gray-400">Offre des jetons à un proche sans l'application</p>
          </div>
        </div>
        <button type="button" onClick={() => { setOpen(true); setTab('give'); setMsg(''); setCreated(null); }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-extrabold text-xs shrink-0">Ouvrir</button>
      </div>

      {open && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-black/75 backdrop-blur-lg" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0a0a0a] border border-[#D4AF37]/40 p-4 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="font-black">Codes de recharge</div>
              <button type="button" onClick={() => setOpen(false)} className="text-gray-500"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex gap-1">{tabBtn('give', 'Offrir')}{tabBtn('use', 'Utiliser')}{tabBtn('mine', 'Mes codes')}</div>
            {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}

            {tab === 'give' && !created && (
              <div className="space-y-2">
                <div className="text-[11px] text-gray-600 dark:text-gray-400">Choisis un montant. Les jetons sont retirés de ton solde et mis dans un code à donner. Aucun frais.</div>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map(p => (
                    <button type="button" key={p} onClick={() => { setAmount(p); setCustomAmount(''); }}
                      className={`px-3 min-h-[40px] rounded-full text-xs font-bold border ${amount === p ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700'}`}>{p}</button>
                  ))}
                </div>
                <input
                  type="text" inputMode="numeric" data-testid="recharge-custom-amount"
                  value={customAmount} onChange={e => pickCustom(e.target.value)}
                  placeholder={`Ou écris le nombre de jetons (${RECHARGE_CUSTOM_MIN} à ${RECHARGE_CUSTOM_MAX})`}
                  aria-label="Nombre de jetons à offrir"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
                />
                <button type="button" disabled={busy || !amountOk} onClick={create}
                  className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50">{amountOk ? `Créer un code de ${amount} jetons` : 'Montant invalide'}</button>
              </div>
            )}
            {tab === 'give' && created && (
              <div className="space-y-2 text-center">
                <div className="text-[11px] text-gray-600 dark:text-gray-400">Ton code ({created.amountTokens} jetons). Il ne sera plus affiché : note-le ou envoie-le maintenant.</div>
                <div className="text-2xl font-black tracking-widest font-mono text-[#D4AF37]">{created.display}</div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => share(shareText)} className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black flex items-center justify-center gap-1"><Share2 className="w-4 h-4" />Envoyer</button>
                  <button type="button" onClick={() => { navigator.clipboard?.writeText(created.display.replace(/-/g, '')); setMsg('Copié.'); }} className="flex-1 min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1"><Copy className="w-4 h-4" />Copier</button>
                </div>
                <button type="button" onClick={() => setCreated(null)} className="text-[11px] text-gray-500 underline">Faire un autre code</button>
              </div>
            )}

            {tab === 'use' && (
              <div className="space-y-2">
                <div className="text-[11px] text-gray-600 dark:text-gray-400">Tu as reçu un code ? Tape-le ici (12 chiffres) pour ajouter les jetons à ton solde.</div>
                <input value={useInput} onChange={e => setUseInput(e.target.value)} inputMode="numeric" placeholder="0000-0000-0000" maxLength={14}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm font-mono" />
                <button type="button" disabled={busy || useInput.replace(/\D/g, '').length !== 12} onClick={redeem}
                  className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50">Utiliser ce code</button>
              </div>
            )}

            {tab === 'mine' && (
              <div className="space-y-2">
                {codes.length === 0 && <div className="text-center text-gray-500 text-xs py-4">Aucun code pour l'instant.</div>}
                {codes.map(c => (
                  <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-xl border border-gray-200 dark:border-gray-800">
                    <div className="text-xs">
                      <div className="font-black">{c.amountTokens} jetons · …{c.last3}</div>
                      <div className="text-[10px] text-gray-500">{STATUS_LABEL[c.status] || c.status} · expire le {new Date(c.expiresAt).toLocaleDateString('fr-FR')}</div>
                    </div>
                    {c.status === 'ACTIVE' && <button type="button" disabled={busy} onClick={() => cancel(c.id)} className="px-3 min-h-[36px] rounded-lg border border-red-400/60 text-red-500 text-[11px] font-bold">Annuler</button>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
