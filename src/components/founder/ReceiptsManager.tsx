import React, { useCallback, useEffect, useState } from 'react';
import { Receipt, Send, RefreshCw, CheckCircle2, AlertCircle, Mail } from 'lucide-react';
import { auth } from '../../config/firebase';

interface ReceiptItem {
  id: string;
  receiptNumber: string;
  userId: string;
  email?: string | null;
  kind: 'TOPUP' | 'SECURITY_PACK' | 'TOKEN_PACK' | 'MANUAL_CREDIT' | 'FAMILY_PLAN';
  title: string;
  amountXof: number;
  createdAt: string;
  emailStatus: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'NOT_SENT';
  emailError?: string | null;
  emailSentAt?: string | null;
}

interface ReceiptsManagerProps {
  onNotify?: (msg: string) => void;
}

const STATUS_LABEL: Record<ReceiptItem['emailStatus'], { label: string; cls: string }> = {
  SENT: { label: 'Envoyé', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  FAILED: { label: 'Échec', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
  SKIPPED: { label: 'Pas d\'e-mail vérifié', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  PENDING: { label: 'En cours', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  NOT_SENT: { label: 'Non envoyé', cls: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30' }
};

async function authFetch(url: string, init?: RequestInit) {
  const token = await auth?.currentUser?.getIdToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

/**
 * Module Fondateur : reçus envoyés par e-mail après un achat ou une recharge.
 * Permet de couper/activer l'envoi automatique et de renvoyer un reçu.
 */
export const ReceiptsManager: React.FC<ReceiptsManagerProps> = ({ onNotify }) => {
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [autoSend, setAutoSend] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingSetting, setSavingSetting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { res, data } = await authFetch('/api/admin/receipts');
      if (!res.ok || !data.success) throw new Error(data.error || 'Impossible de charger les reçus.');
      setReceipts(Array.isArray(data.receipts) ? data.receipts : []);
      setAutoSend(data.autoSend !== false);
    } catch (err: any) {
      setStatus({ type: 'error', message: err?.message || 'Erreur de chargement.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAutoSend = async (next: boolean) => {
    setSavingSetting(true);
    setStatus(null);
    try {
      const { res, data } = await authFetch('/api/admin/receipts/settings', {
        method: 'POST',
        body: JSON.stringify({ autoSend: next })
      });
      if (!res.ok || !data.success) throw new Error(data.error || 'Échec de l\'enregistrement.');
      setAutoSend(next);
      setStatus({ type: 'success', message: data.message });
      onNotify?.(data.message);
    } catch (err: any) {
      setStatus({ type: 'error', message: err?.message || 'Erreur.' });
    } finally {
      setSavingSetting(false);
    }
  };

  const resend = async (r: ReceiptItem) => {
    setBusyId(r.id);
    setStatus(null);
    try {
      const { res, data } = await authFetch('/api/admin/receipts/resend', {
        method: 'POST',
        body: JSON.stringify({ receiptId: r.id })
      });
      if (!res.ok || !data.success) throw new Error(data.error || 'Envoi impossible.');
      setStatus({ type: 'success', message: `Reçu ${r.receiptNumber} envoyé.` });
      await load();
    } catch (err: any) {
      setStatus({ type: 'error', message: err?.message || 'Envoi impossible.' });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#D4AF37]/20 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6 text-[#D4AF37]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white">Reçus par e-mail</h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400">
              Un reçu part après chaque recharge validée et chaque achat de Pack Sécurité.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D4AF37]/40 text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37] min-h-[40px] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer">
        <input
          type="checkbox"
          checked={autoSend}
          disabled={savingSetting}
          onChange={(e) => toggleAutoSend(e.target.checked)}
          className="w-5 h-5"
        />
        <span className="text-sm font-bold text-[#171513] dark:text-white">
          Envoyer les reçus automatiquement
          <span className="block text-[11px] font-normal text-[#57524D] dark:text-gray-400">
            Décoché : les reçus sont quand même enregistrés ici, et tu peux les envoyer toi-même un par un. Rappel : l'offre gratuite d'envoi d'e-mails est limitée à 100 par jour.
          </span>
        </span>
      </label>

      {status && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            status.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400'
          }`}
        >
          {status.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{status.message}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#57524D] dark:text-gray-400 animate-pulse">Chargement…</p>
      ) : receipts.length === 0 ? (
        <p className="text-sm text-[#57524D] dark:text-gray-400">Aucun reçu pour l'instant. Ils apparaîtront ici dès le prochain achat ou la prochaine recharge validée.</p>
      ) : (
        <ul className="space-y-2.5">
          {receipts.map((r) => {
            const st = STATUS_LABEL[r.emailStatus] || STATUS_LABEL.NOT_SENT;
            return (
              <li key={r.id} className="p-3.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-black/30 space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#171513] dark:text-white">{r.title}</p>
                    <p className="text-[11px] font-mono text-[#57524D] dark:text-gray-400">
                      {r.receiptNumber} · {new Date(r.createdAt).toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <span className="text-sm font-black text-[#8A6A12] dark:text-[#D4AF37]">
                    {Math.round(r.amountXof).toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${st.cls}`}>{st.label}</span>
                    <span className="text-[11px] text-[#57524D] dark:text-gray-400 inline-flex items-center gap-1 truncate">
                      <Mail className="w-3 h-3" />
                      {r.email || r.userId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => resend(r)}
                    disabled={busyId === r.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D4AF37] text-slate-950 text-xs font-bold min-h-[40px] cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{busyId === r.id ? 'Envoi…' : r.emailStatus === 'SENT' ? 'Renvoyer' : 'Envoyer le reçu'}</span>
                  </button>
                </div>
                {r.emailError && r.emailStatus !== 'SENT' && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{r.emailError}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default ReceiptsManager;
