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
    <div className="space-y-6 animate-in fade-in text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE FINANCIER */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <WalletIcon className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 4 · ÉCOSYSTÈME & FINANCES
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  LEDGER ATOMIQUE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Finances & Trésorerie Souveraine
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Supervision des dépôts, validation des retraits Mobile Money et audit en direct du grand livre comptable AfriSOS.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37]">
              Devise : XOF (FCFA)
            </span>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. BLOCS DES CARTES MÉTRIQUES */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-amber-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Recharges en attente</span>
            <Clock className="w-4 h-4 text-amber-500 animate-spin" />
          </div>
          <span className="text-xl font-serif font-black text-amber-700 dark:text-amber-400">{pendingDepositsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-amber-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Retraits en attente</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <span className="text-xl font-serif font-black text-amber-700 dark:text-amber-400">{pendingWithdrawalsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-emerald-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Recharges Validées</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-lg font-serif font-black text-emerald-700 dark:text-emerald-400">{completedDepositsSum.toLocaleString()} F</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Volume Ledger</span>
            <DollarSign className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
          </div>
          <span className="text-lg font-serif font-black text-[#8A6A12] dark:text-[#D4AF37]">{totalVolume.toLocaleString()} F</span>
        </div>
      </div>

      {/* 3. SUB-TABS NAVIGATION */}
      <div className="flex p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-xs gap-1.5 shadow-sm">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'deposits' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          💰 Recharges ({deposits.length})
        </button>
        <button
          onClick={() => setActiveSubTab('withdrawals')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'withdrawals' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          💸 Retraits ({withdrawals.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'ledger' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          📜 Ledger ({transactions.length})
        </button>
        <button
          onClick={() => setActiveSubTab('metrics')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'metrics' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          📊 Stats
        </button>
      </div>

      {/* SUB-TAB: DEPOSITS */}
      {activeSubTab === 'deposits' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[#171513] dark:text-white">Demandes de Recharge Wallet</h3>
            <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-bold">Vérification manuelle souveraine</span>
          </div>

          <div className="space-y-2.5">
            {deposits.map((dep) => (
              <div 
                key={dep.requestId}
                className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-[#171513] dark:text-white">{dep.userName || dep.userId}</span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">{dep.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                    dep.status === 'COMPLETED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                    dep.status === 'REJECTED' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                  }`}>
                    {dep.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Montant</span>
                    <span className="font-mono font-black text-[#8A6A12] dark:text-[#D4AF37] text-sm">+{dep.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Moyen</span>
                    <span className="font-bold text-[#171513] dark:text-white">{dep.method}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Référence</span>
                    <span className="font-mono text-[#171513] dark:text-gray-300">{dep.reference || 'Aucune'}</span>
                  </div>
                </div>

                {dep.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2.5 border-t border-[#E5E0D5] dark:border-gray-800">
                    <button
                      onClick={() => handleValidateDeposit(dep)}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px] cursor-pointer active:scale-95"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider & Créditer Wallet
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: dep.requestId, type: 'deposit' })}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/25 transition-all min-h-[44px] cursor-pointer active:scale-95"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {deposits.length === 0 && (
              <p className="text-xs text-[#57524D] dark:text-gray-400 text-center py-8">Aucune demande de recharge.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: WITHDRAWALS */}
      {activeSubTab === 'withdrawals' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[#171513] dark:text-white">Demandes de Retrait de Fonds</h3>
            <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-bold">Transfert Mobile Money</span>
          </div>

          <div className="space-y-2.5">
            {withdrawals.map((wth) => (
              <div 
                key={wth.requestId}
                className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-[#171513] dark:text-white">{wth.userName || wth.userId}</span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">{wth.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                    wth.status === 'COMPLETED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                    wth.status === 'REJECTED' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                  }`}>
                    {wth.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Montant Retrait</span>
                    <span className="font-mono font-black text-amber-700 dark:text-amber-400 text-sm">-{wth.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Canal</span>
                    <span className="font-bold text-[#171513] dark:text-white">{wth.method}</span>
                  </div>
                </div>

                {wth.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2.5 border-t border-[#E5E0D5] dark:border-gray-800">
                    <button
                      onClick={() => handleValidateWithdrawal(wth)}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px] cursor-pointer active:scale-95"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider Transfert & Débiter
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: wth.requestId, type: 'withdrawal' })}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/25 transition-all min-h-[44px] cursor-pointer active:scale-95"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {withdrawals.length === 0 && (
              <p className="text-xs text-[#57524D] dark:text-gray-400 text-center py-8">Aucune demande de retrait.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: LEDGER */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[#171513] dark:text-white">Ledger Financier Global</h3>
            <span className="text-[10px] font-mono text-[#8A6A12] dark:text-[#D4AF37] font-bold">Traçabilité Absolue</span>
          </div>

          <div className="space-y-2.5">
            {transactions.map((tx) => (
              <div 
                key={tx.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between text-xs shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    tx.type === 'DEPOSIT' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' :
                    tx.type === 'WITHDRAWAL' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' :
                    'bg-purple-500/15 text-purple-700 dark:text-purple-400'
                  }`}>
                    {tx.type === 'DEPOSIT' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[#171513] dark:text-white">{tx.description}</h4>
                    <p className="text-[10px] text-[#57524D] dark:text-gray-400 font-mono">Réf: {tx.reference} • Par: {tx.processedBy || 'Système'}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`font-mono font-black block text-sm ${
                    tx.type === 'DEPOSIT' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}>
                    {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString()} FCFA
                  </span>
                  <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400">{new Date(tx.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: METRICS */}
      {activeSubTab === 'metrics' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 space-y-4 shadow-sm">
          <h3 className="text-xs font-serif font-black uppercase text-[#8A6A12] dark:text-[#D4AF37]">Indicateurs Financiers AfriSOS</h3>
          <div className="grid grid-cols-2 gap-3.5 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Total Dépôts Validés</span>
              <span className="text-base font-serif font-black text-emerald-700 dark:text-emerald-400">{completedDepositsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Total Retraits Traités</span>
              <span className="text-base font-serif font-black text-amber-700 dark:text-amber-400">{completedWithdrawalsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Fournisseur Actif</span>
              <span className="font-bold text-[#171513] dark:text-white font-mono">MANUAL_BETA (CinetPay ready)</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Sécurité Ledger</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">Vérifié & Atomique</span>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#0A0D14] light:bg-[#FFFFFF] text-white light:text-[#1C1A17] border border-rose-500/50 rounded-3xl p-5 space-y-4 shadow-2xl">
            <h3 className="text-xs font-black uppercase text-rose-500">Motif du Refus</h3>
            <textarea
              required
              rows={3}
              placeholder="Ex: Preuve de paiement introuvable ou montant incorrect."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full p-3 rounded-xl bg-black light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-[#1C1A17] focus:outline-none focus:border-rose-400"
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
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-extrabold text-xs shadow min-h-[44px]"
              >
                Confirmer le Refus
              </button>
              <button
                onClick={() => setRejectingItem(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 light:bg-[#EFEAE1] text-gray-300 light:text-[#1C1A17] font-bold text-xs min-h-[44px]"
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
