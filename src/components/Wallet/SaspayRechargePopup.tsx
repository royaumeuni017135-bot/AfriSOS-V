import React, { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { X, Zap, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';

export const TOPUP_ORDER_KEY = 'afrisos_saspay_pending_topup';
const QUICK_AMOUNTS = [500, 1000, 2000, 5000];
const MIN_AMOUNT = 200;
const MAX_AMOUNT = 200000;
/** Au-delà de ce délai, une attente de paiement est abandonnée (la page de paiement a été fermée). */
export const PENDING_MAX_MS = 20 * 60 * 1000;

/** Lit la commande en attente ; efface les attentes périmées ou d'ancien format. */
export function readPendingOrder(now: number = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(TOPUP_ORDER_KEY);
    if (!raw) return null;
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    if (parsed && typeof parsed.id === 'string' && typeof parsed.at === 'number' && now - parsed.at < PENDING_MAX_MS) {
      return parsed.id;
    }
    localStorage.removeItem(TOPUP_ORDER_KEY);
  } catch { /* stockage indisponible */ }
  return null;
}

function clearPendingOrder() {
  try { localStorage.removeItem(TOPUP_ORDER_KEY); } catch { /* ignoré */ }
}

async function authedFetch(path: string, init?: { method?: string; body?: unknown }) {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Veuillez vous connecter.');
  const idToken = await user.getIdToken();
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: init?.body ? JSON.stringify(init.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Ouvre le formulaire de recharge manuelle (pop-up). */
  onManual: () => void;
  /** Appelé quand le paiement automatique est confirmé (pour rafraîchir). */
  onPaid?: () => void;
  manualAvailable: boolean;
}

export const SaspayRechargePopup: React.FC<Props> = ({ isOpen, onClose, onManual, onPaid, manualAvailable }) => {
  // Tous les hooks AVANT tout return anticipé (règle React #310).
  const [checking, setChecking] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [amount, setAmount] = useState<number>(1000);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setChecking(true);
    setFeedback(null);
    (async () => {
      try {
        const st = await authedFetch('/api/saspay/status');
        if (cancelled) return;
        setEnabled(Boolean(st.data?.enabled));
        const pending = readPendingOrder();
        if (pending && st.data?.enabled) setWaiting(true);
      } catch {
        if (!cancelled) setEnabled(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    let tries = 0;
    const tick = async () => {
      const orderId = readPendingOrder();
      if (!orderId) { setWaiting(false); return; }
      tries += 1;
      try {
        const r = await authedFetch('/api/saspay/confirm', { method: 'POST', body: { orderId } });
        if (stopped) return;
        if (r.data?.state === 'PAID') {
          clearPendingOrder();
          setWaiting(false);
          setFeedback({ type: 'success', message: r.data.message || 'Paiement reçu : crédit ajouté.' });
          onPaid?.();
          return;
        }
      } catch { /* on réessaie */ }
      if (tries >= 150) { clearPendingOrder(); setWaiting(false); }
    };
    void tick();
    const id = window.setInterval(tick, 4000);
    return () => { stopped = true; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  if (!isOpen) return null;

  const customValue = custom.trim() === '' ? null : Number(custom.replace(/\s/g, ''));
  const finalAmount = customValue !== null ? customValue : amount;
  const amountValid = Number.isInteger(finalAmount) && finalAmount >= MIN_AMOUNT && finalAmount <= MAX_AMOUNT;

  const handlePay = async () => {
    if (!amountValid || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const r = await authedFetch('/api/saspay/wallet-topup', { method: 'POST', body: { amountXof: finalAmount } });
      if (!r.ok || !r.data?.checkoutUrl) {
        setFeedback({ type: 'error', message: r.data?.error || r.data?.message || 'Le paiement n\'a pas pu démarrer.' });
        return;
      }
      try { localStorage.setItem(TOPUP_ORDER_KEY, JSON.stringify({ id: String(r.data.orderId), at: Date.now() })); } catch { /* ignoré */ }
      window.open(String(r.data.checkoutUrl), '_blank', 'noopener');
      setWaiting(true);
    } catch (e: any) {
      setFeedback({ type: 'error', message: e?.message || 'Erreur réseau.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="recharge-popup"
      data-desktop-overlay="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--card)] border border-[var(--gold)]/40 p-5 space-y-4 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--text-primary)]">Recharger mon crédit</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full bg-white/10 text-[var(--text-primary)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {checking ? (
          <div className="flex items-center justify-center py-6 text-[var(--text-secondary)] text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Vérification…
          </div>
        ) : enabled ? (
          <div className="space-y-3" data-testid="saspay-topup-section">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase text-[var(--gold)]">
              <Zap className="w-4 h-4" /> Paiement automatique (Mobile Money)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => { setAmount(v); setCustom(''); }}
                  className={`py-2.5 rounded-xl text-[11px] font-black border cursor-pointer active:scale-95 transition-all ${custom === '' && amount === v ? 'bg-[var(--afrisos-gold)] text-black border-transparent' : 'bg-white/5 text-[var(--text-primary)] border-[var(--card-border)]'}`}
                >
                  {v.toLocaleString('fr-FR')}
                </button>
              ))}
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={custom}
              onChange={e => setCustom(e.target.value.replace(/[^\d\s]/g, ''))}
              placeholder="Autre montant (FCFA)"
              className="w-full px-3 py-2.5 rounded-xl bg-black/30 border border-[var(--card-border)] text-xs text-[var(--text-primary)]"
            />
            <p className="text-[10px] text-[var(--text-secondary)]">Entre {MIN_AMOUNT.toLocaleString('fr-FR')} et {MAX_AMOUNT.toLocaleString('fr-FR')} FCFA. Tu reçois exactement le montant choisi.</p>
            <button
              type="button"
              data-testid="saspay-topup-pay"
              disabled={!amountValid || busy || waiting}
              onClick={handlePay}
              className="w-full py-3 rounded-2xl bg-[var(--afrisos-gold)] text-black font-black text-xs disabled:opacity-50 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {amountValid ? `Payer ${finalAmount.toLocaleString('fr-FR')} FCFA` : 'Montant invalide'}
            </button>
            {waiting && (
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> En attente de ton paiement… ton crédit s'ajoutera tout seul.
              </div>
            )}
            {waiting && (
              <button
                type="button"
                data-testid="saspay-topup-cancel-wait"
                onClick={() => { clearPendingOrder(); setWaiting(false); setFeedback(null); }}
                className="w-full text-[11px] font-bold underline text-[var(--text-secondary)] cursor-pointer"
              >
                J'ai fermé la page de paiement : annuler et recommencer
              </button>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-400 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Le paiement automatique est indisponible pour le moment (maintenance). Tu peux recharger manuellement.</span>
          </div>
        )}

        {feedback && (
          <div className={`p-3 rounded-2xl text-[11px] flex gap-2 ${feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border border-red-500/30 text-red-400'}`}>
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {manualAvailable && (
          <button
            type="button"
            data-testid="recharge-manual-button"
            onClick={onManual}
            className="w-full py-2 rounded-xl text-[11px] font-bold text-[var(--text-secondary)] underline cursor-pointer"
          >
            Recharger manuellement
          </button>
        )}
      </div>
    </div>
  );
};
