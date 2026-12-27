import React, { useCallback, useEffect, useState } from 'react';
import { ListChecks, Loader2, RefreshCw, History, CheckCircle2 } from 'lucide-react';
import { PageHeader } from './Navigation/PageHeader';
import { auth } from '../config/firebase';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';
import { SecurityPackModal } from './SecurityPackModal';
import { FamilyPlansModal } from './Family/FamilyPlansModal';
import { TripPassModal } from './TripPassModal';
import { AinesModal } from './Family/AinesModal';
import { ReceiptData } from '../utils/receiptHtml';
import { ReceiptModal } from './ReceiptModal';

type RenewTarget = 'plans' | 'packs' | 'sentinel' | 'family' | 'trip_pass' | 'aines';
interface SubItem { id: string; kind: 'PLAN' | 'SENTINEL_PASS' | 'SECURITY_PACK' | 'FAMILY' | 'TRIP_PASS' | 'AINES_PACK'; title: string; startedAt: string | null; expiresAt: string | null; canCancel: boolean; renew: RenewTarget }
interface HistoryItem { id: string; title: string; at: string; amountXof: number | null; kind: 'PURCHASE' | 'GIFT' | 'CANCELLED' }

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86400000)) : 0);

async function authedFetch(path: string, init?: RequestInit) {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  return fetch(path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers || {}) } });
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
}

/** Page « Gérer mes abonnements » : actifs, historique, résilier, renouveler. */
export const ManageSubscriptionsPage: React.FC<Props> = ({ isOpen, onClose, onOpenFamily }) => {
  const [loading, setLoading] = useState(false);
  const [openedReceipt, setOpenedReceipt] = useState<ReceiptData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<SubItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [confirming, setConfirming] = useState<SubItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPlans, setShowPlans] = useState(false);
  const [plansFocus, setPlansFocus] = useState<'sentinel_pass' | 'plans' | null>(null);
  const [showPacks, setShowPacks] = useState(false);
  const [showFamilyPlans, setShowFamilyPlans] = useState(false);
  const [showTripPass, setShowTripPass] = useState(false);
  const [showAines, setShowAines] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch('/api/subscriptions/mine');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Impossible de charger tes abonnements.');
      setActive(Array.isArray(data.active) ? data.active : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
      try {
        const rr = await authedFetch('/api/subscriptions/receipts');
        const rd = await rr.json().catch(() => ({}));
        setReceipts(rr.ok && Array.isArray(rd?.receipts) ? rd.receipts : []);
      } catch { setReceipts([]); }
    } catch (e: any) {
      setError(e?.message || 'Impossible de charger tes abonnements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (isOpen) void load(); }, [isOpen, load]);

  if (!isOpen) return null;

  const doCancel = async () => {
    if (!confirming || busy) return;
    setBusy(true);
    try {
      const res = await authedFetch('/api/subscriptions/cancel', { method: 'POST', body: JSON.stringify({ kind: confirming.kind, confirm: true }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) throw new Error(data?.error || 'La résiliation a échoué.');
      setNotice(`${confirming.title} : résilié.`);
      setConfirming(null);
      await load();
    } catch (e: any) {
      setNotice(e?.message || 'La résiliation a échoué.');
      setConfirming(null);
    } finally {
      setBusy(false);
    }
  };

  const renew = (item: SubItem) => {
    if (item.renew === 'plans') { setPlansFocus('plans'); setShowPlans(true); }
    else if (item.renew === 'sentinel') { setPlansFocus('sentinel_pass'); setShowPlans(true); }
    else if (item.renew === 'packs') setShowPacks(true);
    else if (item.renew === 'family') setShowFamilyPlans(true);
    else if (item.renew === 'trip_pass') setShowTripPass(true);
    else if (item.renew === 'aines') setShowAines(true);
    else onClose();
  };

  const card = 'p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-[#D4AF37]/30 space-y-2';
  const btn = 'min-h-[44px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer';

  return (
    <div data-desktop-page="true" data-testid="manage-subscriptions" className="fixed inset-0 z-[60] bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white overflow-y-auto font-sans">
      <PageHeader
        title="Gérer mes abonnements"
        subtitle="Actifs et historique"
        icon={ListChecks}
        onBack={onClose}
        className="mx-0"
      />

      <main className="max-w-lg mx-auto p-4 pb-10 space-y-5">
        {notice && (
          <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300 light:text-emerald-800 flex items-start gap-2" data-testid="manage-notice">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /><span className="flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-bold underline cursor-pointer">OK</button>
          </div>
        )}

        {loading && <p className="text-sm text-gray-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>}
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 light:text-red-700" data-testid="manage-error">
            {error} <button type="button" onClick={() => void load()} className="underline font-bold cursor-pointer">Réessayer</button>
          </div>
        )}

        {!loading && !error && (
          <section className="space-y-3" aria-label="Abonnements actifs">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">Abonnements actifs ({active.length})</h2>
            {active.length === 0 && (
              <p className="text-sm text-gray-400 light:text-[#57524D]" data-testid="manage-empty">Aucun abonnement actif pour le moment.</p>
            )}
            {active.map((a) => (
              <div key={a.id} className={card} data-testid="active-subscription">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-bold text-[#D4AF37] light:text-[#A98720]">{a.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 light:text-emerald-800 font-bold border border-emerald-500/30">Actif</span>
                </div>
                <p className="text-sm text-gray-300 light:text-[#171513]">
                  Valable jusqu'au <b>{fmtDate(a.expiresAt)}</b> ({daysLeft(a.expiresAt)} jour{daysLeft(a.expiresAt) > 1 ? 's' : ''} restant{daysLeft(a.expiresAt) > 1 ? 's' : ''})
                </p>
                <p className="text-xs text-gray-400 light:text-[#57524D]">Pas de prélèvement automatique : à la fin, l'abonnement s'arrête tout seul.</p>
                <div className="flex gap-2 flex-wrap pt-1">
                  <button type="button" onClick={() => renew(a)} className={`${btn} bg-[#D4AF37] text-[#050505]`}><RefreshCw className="w-4 h-4" /> Renouveler</button>
                  {a.canCancel && (
                    <button type="button" onClick={() => setConfirming(a)} className={`${btn} border border-red-500/50 text-red-400 light:text-red-700`} data-testid="cancel-subscription">Résilier</button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {!loading && !error && (
          <section className="space-y-3" aria-label="Historique">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5"><History className="w-4 h-4" /> Historique</h2>
            {history.length === 0 && <p className="text-sm text-gray-400 light:text-[#57524D]">Aucun achat pour le moment.</p>}
            <ul className="space-y-2">
              {history.map((h) => (
                <li key={h.id} className="p-3 rounded-xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-3" data-testid="history-item">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{h.title}</p>
                    <p className="text-xs text-gray-400 light:text-[#57524D]">{h.at ? fmtDate(h.at) : ''}{h.kind === 'GIFT' ? ' • offert' : ''}</p>
                  </div>
                  {h.amountXof != null && h.kind !== 'CANCELLED' && <span className="text-sm font-mono font-bold shrink-0">{h.amountXof.toLocaleString('fr-FR')} F</span>}
                  {h.kind === 'CANCELLED' && <span className="text-xs font-bold text-red-400 light:text-red-700 shrink-0">Résilié</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      {!loading && !error && receipts.length > 0 && (
          <section className="space-y-3 mt-6" aria-label="Mes reçus" data-testid="receipts-section">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">Mes reçus de paiement</h2>
            <ul className="space-y-2">
              {receipts.map((r) => (
                <li key={r.number} className="p-3 rounded-xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{r.label}</p>
                    <p className="text-xs text-gray-400 light:text-[#57524D]">{r.number} · {r.totalXof.toLocaleString('fr-FR')} F</p>
                  </div>
                  <button
                    type="button"
                    data-testid="open-receipt"
                    onClick={() => setOpenedReceipt(r)}
                    className="min-h-[44px] px-3 rounded-xl border border-[#D4AF37]/50 text-xs font-bold text-[#D4AF37] light:text-[#7A5F00] cursor-pointer shrink-0"
                  >
                    Voir le reçu
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <ReceiptModal receipt={openedReceipt} customerName={auth?.currentUser?.displayName || ''} onClose={() => setOpenedReceipt(null)} />

      {confirming && (
        <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-lg flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="cancel-confirm">
          <div className="w-full max-w-sm rounded-2xl bg-[#141414] light:bg-white border border-[#D4AF37]/40 p-5 space-y-3">
            <h3 className="text-base font-black text-[#D4AF37] light:text-[#A98720]">Résilier « {confirming.title} » ?</h3>
            <p className="text-sm text-gray-300 light:text-[#171513]">Tu perds l'accès <b>tout de suite</b>, même s'il reste {daysLeft(confirming.expiresAt)} jour(s). <b>Aucun remboursement</b> n'est fait.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirming(null)} disabled={busy} className={`${btn} flex-1 bg-white/10 light:bg-black/5`}>Garder</button>
              <button type="button" onClick={() => void doCancel()} disabled={busy} className={`${btn} flex-1 bg-red-600 text-white disabled:opacity-60`} data-testid="cancel-confirm-yes">{busy ? 'En cours…' : 'Oui, résilier'}</button>
            </div>
          </div>
        </div>
      )}

      <SubscriptionPlansModal
        isOpen={showPlans}
        initialFocus={plansFocus}
        onClose={() => { setShowPlans(false); setPlansFocus(null); void load(); }}
      />
      <TripPassModal isOpen={showTripPass} onClose={() => setShowTripPass(false)} />
      <AinesModal isOpen={showAines} onClose={() => setShowAines(false)} />
      <FamilyPlansModal
        isOpen={showFamilyPlans}
        onClose={() => { setShowFamilyPlans(false); void load(); }}
      />
      <SecurityPackModal isOpen={showPacks} onClose={() => { setShowPacks(false); void load(); }} />
    </div>
  );
};
