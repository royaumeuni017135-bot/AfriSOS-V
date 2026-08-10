import React, { useState, useEffect } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, CheckCircle2, XCircle, 
  Clock, AlertTriangle, ShieldCheck, Search, Filter, DollarSign, FileText, Check, X
} from 'lucide-react';
import { 
  getDepositRequests, reviewDepositRequest, 
  getWithdrawalRequests, reviewWithdrawalRequest, getAllTransactions 
} from '../../services/walletService';
import { DepositRequest, WithdrawalRequest, WalletTransaction } from '../../types';

interface FinanceCenterProps {
  onAddAuditLog: (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => void;
}

export const FinanceCenter: React.FC<FinanceCenterProps> = ({ onAddAuditLog }) => {
  const [deposits, setDeposits] = useState<DepositRequest[]>(getDepositRequests());
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>(getWithdrawalRequests());
  const [transactions, setTransactions] = useState<WalletTransaction[]>(getAllTransactions());
  
  const [activeSubTab, setActiveSubTab] = useState<'deposits' | 'withdrawals' | 'ledger' | 'metrics'>('deposits');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Reject modal state
  const [rejectingItem, setRejectingItem] = useState<{ id: string; type: 'deposit' | 'withdrawal' } | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const refreshData = () => {
    setDeposits(getDepositRequests());
    setWithdrawals(getWithdrawalRequests());
    setTransactions(getAllTransactions());
  };

  const handleValidateDeposit = (req: DepositRequest) => {
    const success = reviewDepositRequest(req.requestId, true, 'Fondateur Suprême');
    if (success) {
      onAddAuditLog(`Recharge validée: +${req.amount} FCFA pour ${req.userName || req.userId}`, 'security');
      refreshData();
    }
  };

  const handleRejectDeposit = (reqId: string, reason: string) => {
    const success = reviewDepositRequest(reqId, false, 'Fondateur Suprême', reason);
    if (success) {
      onAddAuditLog(`Recharge refusée (Raison: ${reason})`, 'security');
      setRejectingItem(null);
      setRejectionReason('');
      refreshData();
    }
  };

  const handleValidateWithdrawal = (req: WithdrawalRequest) => {
    const success = reviewWithdrawalRequest(req.requestId, true, 'Fondateur Suprême');
    if (success) {
      onAddAuditLog(`Retrait traité et validé: -${req.amount} FCFA vers ${req.method} (${req.phoneNumber})`, 'security');
      refreshData();
    }
  };

  const handleRejectWithdrawal = (reqId: string, reason: string) => {
    const success = reviewWithdrawalRequest(reqId, false, 'Fondateur Suprême', reason);
    if (success) {
      onAddAuditLog(`Retrait refusé (Raison: ${reason})`, 'security');
      setRejectingItem(null);
      setRejectionReason('');
      refreshData();
    }
  };

  // Metrics calculations
  const totalVolume = transactions.reduce((acc, t) => acc + (t.status === 'COMPLETED' ? t.amount : 0), 0);
  const pendingDepositsCount = deposits.filter(d => d.status === 'PENDING').length;
  const pendingWithdrawalsCount = withdrawals.filter(w => w.status === 'PENDING').length;
  const completedDepositsSum = deposits.filter(d => d.status === 'COMPLETED').reduce((acc, d) => acc + d.amount, 0);
  const completedWithdrawalsSum = withdrawals.filter(w => w.status === 'COMPLETED').reduce((acc, w) => acc + w.amount, 0);

  return (
    <div className="space-y-4 animate-in fade-in">
      
      {/* Header metrics summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-mono">Recharges en attente</span>
            <Clock className="w-4 h-4 text-amber-400 animate-spin" />
          </div>
          <span className="text-xl font-serif font-black text-amber-400">{pendingDepositsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-mono">Retraits en attente</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <span className="text-xl font-serif font-black text-amber-400">{pendingWithdrawalsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-mono">Total Recharges Validées</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-lg font-serif font-black text-emerald-400">{completedDepositsSum.toLocaleString()} F</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-mono">Volume Ledger</span>
            <DollarSign className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-lg font-serif font-black text-[#D4AF37]">{totalVolume.toLocaleString()} F</span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex p-1 rounded-2xl bg-[#121212] border border-gray-800 text-xs">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${activeSubTab === 'deposits' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'}`}
        >
          💰 Recharges ({deposits.length})
        </button>
        <button
          onClick={() => setActiveSubTab('withdrawals')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${activeSubTab === 'withdrawals' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'}`}
        >
          💸 Retraits ({withdrawals.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${activeSubTab === 'ledger' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'}`}
        >
          📜 Ledger ({transactions.length})
        </button>
        <button
          onClick={() => setActiveSubTab('metrics')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${activeSubTab === 'metrics' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'}`}
        >
          📊 Stats
        </button>
      </div>

      {/* SUB-TAB: DEPOSITS */}
      {activeSubTab === 'deposits' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white">Demandes de Recharge Wallet</h3>
            <span className="text-[10px] font-mono text-gray-400">Vérification manuelle bêta</span>
          </div>

          <div className="space-y-2">
            {deposits.map((dep) => (
              <div 
                key={dep.requestId}
                className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white">{dep.userName || dep.userId}</span>
                    <span className="text-[10px] font-mono text-gray-400">{dep.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                    dep.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                    dep.status === 'REJECTED' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                    'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}>
                    {dep.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-500 block">Montant</span>
                    <span className="font-mono font-black text-[#D4AF37] text-sm">+{dep.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Moyen</span>
                    <span className="font-bold text-white">{dep.method}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Référence</span>
                    <span className="font-mono text-gray-300">{dep.reference || 'Aucune'}</span>
                  </div>
                </div>

                {dep.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-800">
                    <button
                      onClick={() => handleValidateDeposit(dep)}
                      className="flex-py-2 flex-1 px-3 py-2 rounded-xl bg-emerald-500 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-400 transition-all shadow"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider & Créditer Wallet
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: dep.requestId, type: 'deposit' })}
                      className="px-3 py-2 rounded-xl bg-red-500/20 text-red-300 border border-red-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-red-500/30 transition-all"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {deposits.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">Aucune demande de recharge.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: WITHDRAWALS */}
      {activeSubTab === 'withdrawals' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white">Demandes de Retrait de Fonds</h3>
            <span className="text-[10px] font-mono text-gray-400">Transfert Mobile Money</span>
          </div>

          <div className="space-y-2">
            {withdrawals.map((wth) => (
              <div 
                key={wth.requestId}
                className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white">{wth.userName || wth.userId}</span>
                    <span className="text-[10px] font-mono text-gray-400">{wth.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                    wth.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                    wth.status === 'REJECTED' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                    'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}>
                    {wth.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-500 block">Montant Retrait</span>
                    <span className="font-mono font-black text-amber-400 text-sm">-{wth.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Canal</span>
                    <span className="font-bold text-white">{wth.method}</span>
                  </div>
                </div>

                {wth.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-800">
                    <button
                      onClick={() => handleValidateWithdrawal(wth)}
                      className="flex-1 px-3 py-2 rounded-xl bg-emerald-500 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-400 transition-all shadow"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider Transfert & Débiter
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: wth.requestId, type: 'withdrawal' })}
                      className="px-3 py-2 rounded-xl bg-red-500/20 text-red-300 border border-red-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-red-500/30 transition-all"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {withdrawals.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">Aucune demande de retrait.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: LEDGER */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white">Ledger Financier Global</h3>
            <span className="text-[10px] font-mono text-[#D4AF37]">Traçabilité Absolue</span>
          </div>

          <div className="space-y-2">
            {transactions.map((tx) => (
              <div 
                key={tx.id}
                className="p-3 rounded-xl bg-[#121212] border border-gray-800 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl ${
                    tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-300' :
                    tx.type === 'WITHDRAWAL' ? 'bg-amber-500/20 text-amber-300' :
                    'bg-purple-500/20 text-purple-300'
                  }`}>
                    {tx.type === 'DEPOSIT' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-white">{tx.description}</h4>
                    <p className="text-[10px] text-gray-400 font-mono">Réf: {tx.reference} • Par: {tx.processedBy || 'Système'}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`font-mono font-bold block ${
                    tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString()} FCFA
                  </span>
                  <span className="text-[9px] font-mono text-gray-400">{new Date(tx.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: METRICS */}
      {activeSubTab === 'metrics' && (
        <div className="p-5 rounded-3xl bg-[#121212] border border-[#D4AF37]/50 space-y-4">
          <h3 className="text-xs font-serif font-black uppercase text-[#D4AF37]">Indicateurs Financiers AfriSOS</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-black/40 border border-gray-800">
              <span className="text-[10px] text-gray-400 block">Total Dépôts Validés</span>
              <span className="text-base font-serif font-black text-emerald-400">{completedDepositsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-gray-800">
              <span className="text-[10px] text-gray-400 block">Total Retraits Traités</span>
              <span className="text-base font-serif font-black text-amber-400">{completedWithdrawalsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-gray-800">
              <span className="text-[10px] text-gray-400 block">Fournisseur Actif</span>
              <span className="font-bold text-white font-mono">MANUAL_BETA (Prêt pour CinetPay)</span>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-gray-800">
              <span className="text-[10px] text-gray-400 block">Sécurité Ledger</span>
              <span className="font-bold text-emerald-400 font-mono">Vérifié & Atomique</span>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#121212] text-white border border-red-500/50 rounded-3xl p-5 space-y-4 shadow-2xl">
            <h3 className="text-xs font-black uppercase text-red-400">Motif du Refus</h3>
            <textarea
              required
              rows={3}
              placeholder="Ex: Preuve de paiement introuvable ou montant incorrect."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-black border border-gray-800 text-xs text-white focus:outline-none focus:border-red-400"
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  if (!rejectionReason.trim()) return;
                  if (rejectingItem.type === 'deposit') {
                    handleRejectDeposit(rejectingItem.id, rejectionReason);
                  } else {
                    handleRejectWithdrawal(rejectingItem.id, rejectionReason);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-500 text-black font-extrabold text-xs shadow"
              >
                Confirmer le Refus
              </button>
              <button
                onClick={() => setRejectingItem(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
