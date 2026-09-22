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
    <div className="space-y-4 animate-in fade-in text-white light:text-[#1C1A17] select-none">
      
      {/* Header metrics summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-gray-400 light:text-[#78716A]">
            <span className="text-[10px] uppercase font-mono font-bold">Recharges en attente</span>
            <Clock className="w-4 h-4 text-amber-500 light:text-amber-600 animate-spin" />
          </div>
          <span className="text-xl font-serif font-black text-amber-400 light:text-amber-700">{pendingDepositsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-gray-400 light:text-[#78716A]">
            <span className="text-[10px] uppercase font-mono font-bold">Retraits en attente</span>
            <AlertTriangle className="w-4 h-4 text-amber-500 light:text-amber-600" />
          </div>
          <span className="text-xl font-serif font-black text-amber-400 light:text-amber-700">{pendingWithdrawalsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-gray-400 light:text-[#78716A]">
            <span className="text-[10px] uppercase font-mono font-bold">Total Recharges Validées</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-400 light:text-emerald-600" />
          </div>
          <span className="text-lg font-serif font-black text-emerald-400 light:text-emerald-700">{completedDepositsSum.toLocaleString()} F</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-gray-400 light:text-[#78716A]">
            <span className="text-[10px] uppercase font-mono font-bold">Volume Ledger</span>
            <DollarSign className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-lg font-serif font-black text-[#D4AF37]">{totalVolume.toLocaleString()} F</span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex p-1 rounded-2xl bg-[#0A0D14] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-xs gap-1 shadow-sm">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all min-h-[40px] ${activeSubTab === 'deposits' ? 'bg-[#D4AF37] text-black shadow font-extrabold' : 'text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17]'}`}
        >
          💰 Recharges ({deposits.length})
        </button>
        <button
          onClick={() => setActiveSubTab('withdrawals')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all min-h-[40px] ${activeSubTab === 'withdrawals' ? 'bg-[#D4AF37] text-black shadow font-extrabold' : 'text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17]'}`}
        >
          💸 Retraits ({withdrawals.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all min-h-[40px] ${activeSubTab === 'ledger' ? 'bg-[#D4AF37] text-black shadow font-extrabold' : 'text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17]'}`}
        >
          📜 Ledger ({transactions.length})
        </button>
        <button
          onClick={() => setActiveSubTab('metrics')}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all min-h-[40px] ${activeSubTab === 'metrics' ? 'bg-[#D4AF37] text-black shadow font-extrabold' : 'text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17]'}`}
        >
          📊 Stats
        </button>
      </div>

      {/* SUB-TAB: DEPOSITS */}
      {activeSubTab === 'deposits' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-[#1C1A17]">Demandes de Recharge Wallet</h3>
            <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">Vérification manuelle bêta</span>
          </div>

          <div className="space-y-2">
            {deposits.map((dep) => (
              <div 
                key={dep.requestId}
                className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E2DCD2] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white light:text-[#1C1A17]">{dep.userName || dep.userId}</span>
                    <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">{dep.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                    dep.status === 'COMPLETED' ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-800 border border-emerald-500/30' :
                    dep.status === 'REJECTED' ? 'bg-rose-500/20 light:bg-rose-100 text-rose-300 light:text-rose-800 border border-rose-500/30' :
                    'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border border-amber-500/30'
                  }`}>
                    {dep.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] block">Montant</span>
                    <span className="font-mono font-black text-[#D4AF37] text-sm">+{dep.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] block">Moyen</span>
                    <span className="font-bold text-white light:text-[#1C1A17]">{dep.method}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] block">Référence</span>
                    <span className="font-mono text-gray-300 light:text-[#4A453E]">{dep.reference || 'Aucune'}</span>
                  </div>
                </div>

                {dep.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-800 light:border-[#E2DCD2]">
                    <button
                      onClick={() => handleValidateDeposit(dep)}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px]"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider & Créditer Wallet
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: dep.requestId, type: 'deposit' })}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/20 light:bg-rose-100 text-rose-300 light:text-rose-800 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/30 transition-all min-h-[44px]"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {deposits.length === 0 && (
              <p className="text-xs text-gray-400 light:text-[#78716A] text-center py-6">Aucune demande de recharge.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: WITHDRAWALS */}
      {activeSubTab === 'withdrawals' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-[#1C1A17]">Demandes de Retrait de Fonds</h3>
            <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">Transfert Mobile Money</span>
          </div>

          <div className="space-y-2">
            {withdrawals.map((wth) => (
              <div 
                key={wth.requestId}
                className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E2DCD2] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white light:text-[#1C1A17]">{wth.userName || wth.userId}</span>
                    <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">{wth.phoneNumber}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                    wth.status === 'COMPLETED' ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-800 border border-emerald-500/30' :
                    wth.status === 'REJECTED' ? 'bg-rose-500/20 light:bg-rose-100 text-rose-300 light:text-rose-800 border border-rose-500/30' :
                    'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border border-amber-500/30'
                  }`}>
                    {wth.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] block">Montant Retrait</span>
                    <span className="font-mono font-black text-amber-400 light:text-amber-700 text-sm">-{wth.amount.toLocaleString()} FCFA</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] block">Canal</span>
                    <span className="font-bold text-white light:text-[#1C1A17]">{wth.method}</span>
                  </div>
                </div>

                {wth.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-800 light:border-[#E2DCD2]">
                    <button
                      onClick={() => handleValidateWithdrawal(wth)}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px]"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider Transfert & Débiter
                    </button>
                    <button
                      onClick={() => setRejectingItem({ id: wth.requestId, type: 'withdrawal' })}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/20 light:bg-rose-100 text-rose-300 light:text-rose-800 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/30 transition-all min-h-[44px]"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {withdrawals.length === 0 && (
              <p className="text-xs text-gray-400 light:text-[#78716A] text-center py-6">Aucune demande de retrait.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: LEDGER */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-[#1C1A17]">Ledger Financier Global</h3>
            <span className="text-[10px] font-mono text-[#D4AF37]">Traçabilité Absolue</span>
          </div>

          <div className="space-y-2">
            {transactions.map((tx) => (
              <div 
                key={tx.id}
                className="p-3.5 rounded-2xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] flex items-center justify-between text-xs shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl ${
                    tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-800' :
                    tx.type === 'WITHDRAWAL' ? 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-800' :
                    'bg-purple-500/20 light:bg-purple-100 text-purple-300 light:text-purple-800'
                  }`}>
                    {tx.type === 'DEPOSIT' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-white light:text-[#1C1A17]">{tx.description}</h4>
                    <p className="text-[10px] text-gray-400 light:text-[#78716A] font-mono">Réf: {tx.reference} • Par: {tx.processedBy || 'Système'}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`font-mono font-bold block ${
                    tx.type === 'DEPOSIT' ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'
                  }`}>
                    {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString()} FCFA
                  </span>
                  <span className="text-[9px] font-mono text-gray-400 light:text-[#78716A]">{new Date(tx.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: METRICS */}
      {activeSubTab === 'metrics' && (
        <div className="p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-[#D4AF37]/50 space-y-4 shadow-sm">
          <h3 className="text-xs font-serif font-black uppercase text-[#D4AF37]">Indicateurs Financiers AfriSOS</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2]">
              <span className="text-[10px] text-gray-400 light:text-[#78716A] block">Total Dépôts Validés</span>
              <span className="text-base font-serif font-black text-emerald-400 light:text-emerald-700">{completedDepositsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2]">
              <span className="text-[10px] text-gray-400 light:text-[#78716A] block">Total Retraits Traités</span>
              <span className="text-base font-serif font-black text-amber-400 light:text-amber-700">{completedWithdrawalsSum.toLocaleString()} FCFA</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2]">
              <span className="text-[10px] text-gray-400 light:text-[#78716A] block">Fournisseur Actif</span>
              <span className="font-bold text-white light:text-[#1C1A17] font-mono">MANUAL_BETA (Prêt pour CinetPay)</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2]">
              <span className="text-[10px] text-gray-400 light:text-[#78716A] block">Sécurité Ledger</span>
              <span className="font-bold text-emerald-400 light:text-emerald-700 font-mono">Vérifié & Atomique</span>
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
