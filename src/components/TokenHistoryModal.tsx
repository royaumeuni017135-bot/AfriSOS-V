import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { subscribeToTokenHistory, TokenHistoryEntry } from '../services/walletService';

const WHEEL_TYPES = new Set(['wheel_spin', 'wheel_win']);
const BUY_TYPES = new Set(['wallet_buy', 'style_purchase', 'watcher_number_purchase', 'pack_purchase']);
type Filter = 'all' | 'buy' | 'wheel';

const LABELS: Record<string, string> = {
  wallet_buy: 'Achat de jetons',
  style_purchase: 'Boutique de style',
  watcher_number_purchase: 'Numéro de Veilleur',
  wheel_spin: 'Roue : mise',
  wheel_win: 'Roue : gain',
  referral_reward: 'Parrainage',
  campaign_reward: 'Récompense de campagne',
  founder_test_credit: 'Jetons de test',
  founder_debit: 'Retrait de jetons par AfriSOS'
};
const labelOf = (e: TokenHistoryEntry) => e.note || LABELS[e.type] || 'Mouvement de jetons';
const dateFr = (iso: string) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }); };

/** Historique des jetons : achats, dépenses, tours de Roue. Fenêtre centrée, lisible en thème clair et sombre. */
export const TokenHistoryModal: React.FC<{ isOpen: boolean; onClose: () => void; userId?: string }> = ({ isOpen, onClose, userId }) => {
  const [entries, setEntries] = useState<TokenHistoryEntry[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  useEffect(() => {
    if (!isOpen || !userId) return;
    setEntries(null);
    return subscribeToTokenHistory(userId, setEntries);
  }, [isOpen, userId]);
  const shown = useMemo(() => (entries || []).filter(e => filter === 'all' ? true : filter === 'wheel' ? WHEEL_TYPES.has(e.type) : BUY_TYPES.has(e.type)), [entries, filter]);
  if (!isOpen) return null;
  const chip = (id: Filter, label: string) => (
    <button key={id} type="button" onClick={() => setFilter(id)} data-testid={`token-history-filter-${id}`}
      className={`min-h-[44px] px-3 rounded-full text-xs font-bold border cursor-pointer ${filter === id ? 'bg-[#D4AF37] text-[#171513] border-[#D4AF37]' : 'border-gray-400/50 text-gray-800 dark:text-gray-100'}`}>{label}</button>
  );
  return createPortal(
    <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 backdrop-blur-lg p-4" role="dialog" aria-modal="true" aria-label="Historique des jetons" data-testid="token-history" onClick={onClose}>
      <div className="w-full max-w-md max-h-[85vh] flex flex-col rounded-3xl bg-white dark:bg-[#12182B] border border-[#D4AF37]/50 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-black text-gray-900 dark:text-white">Historique de mes jetons</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-900 dark:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex gap-2 mb-2 flex-wrap">{chip('all', 'Tout')}{chip('buy', 'Achats')}{chip('wheel', 'Roue')}</div>
        <div className="overflow-y-auto space-y-2 min-h-[120px]">
          {entries === null ? <p className="text-xs text-gray-700 dark:text-gray-200 py-6 text-center">Chargement…</p>
            : shown.length === 0 ? <p className="text-xs text-gray-700 dark:text-gray-200 py-6 text-center" data-testid="token-history-empty">Rien à afficher pour le moment.</p>
            : shown.map(e => (
              <div key={e.id} className="flex items-center justify-between gap-3 rounded-2xl border border-gray-300/60 dark:border-white/15 px-3 py-2" data-testid="token-history-row">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{labelOf(e)}</p>
                  <p className="text-xs text-gray-600 dark:text-gray-300">{dateFr(e.createdAt)}{typeof e.balanceAfter === 'number' ? ` · solde ${e.balanceAfter.toLocaleString('fr-FR')}` : ''}</p>
                </div>
                <p className={`shrink-0 text-sm font-black ${e.amount >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>{e.amount >= 0 ? '+' : ''}{e.amount.toLocaleString('fr-FR')}</p>
              </div>
            ))}
        </div>
      </div>
    </div>,
    document.body
  );
};
