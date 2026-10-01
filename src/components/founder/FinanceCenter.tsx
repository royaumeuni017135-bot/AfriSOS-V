import React, { useState, useEffect } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, CheckCircle2, XCircle, 
  Clock, AlertTriangle, ShieldCheck, DollarSign, X
} from 'lucide-react';
import { 
  subscribeToAllTopupRequests, 
  subscribeToGlobalLedger,
  validateTopup 
} from '../../services/walletService';
import { CreditTopupRequest, CreditLedgerEntry } from '../../types';

interface FinanceCenterProps {
  onAddAuditLog: (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => void;
}

export const FinanceCenter: React.FC<FinanceCenterProps> = ({ onAddAuditLog }) => {
  const [deposits, setDeposits] = useState<CreditTopupRequest[]>([]);
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeSubTab, setActiveSubTab] = useState<'deposits' | 'ledger' | 'metrics'>('deposits');

  // Reject modal state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);

  useEffect(() => {
    const unsubTopups = subscribeToAllTopupRequests((reqs) => {
      setDeposits(reqs);
      setIsLoading(false);
    });
    
    const unsubLedger = subscribeToGlobalLedger((entries) => {
      setLedger(entries);
    });

    return () => {
      unsubTopups();
      unsubLedger();
    };
  }, []);

  const handleValidateTopup = async (req: CreditTopupRequest) => {
    if (isActionLoading) return;
    setIsActionLoading(true);
    const res = await validateTopup(req.id, true);
    setIsActionLoading(false);
    
    if (res.success) {
      onAddAuditLog(`Recharge validée: +${req.amount} XOF pour l'utilisateur ${req.userId}`, 'security');
    } else {
      alert(`Erreur: ${res.error}`);
    }
  };

  const handleRejectTopup = async (reqId: string, reason: string) => {
    if (isActionLoading) return;
    setIsActionLoading(true);
    const res = await validateTopup(reqId, false, reason);
    setIsActionLoading(false);
    
    if (res.success) {
      onAddAuditLog(`Recharge refusée (ID: ${reqId}, Raison: ${reason})`, 'security');
      setRejectingId(null);
      setRejectionReason('');
    } else {
      alert(`Erreur: ${res.error}`);
    }
  };

  // Metrics calculations
  const totalVolume = ledger.reduce((acc, t) => acc + (t.status === 'VALIDATED' ? t.amount : 0), 0);
  const pendingDepositsCount = deposits.filter(d => d.status === 'PENDING').length;
  const validatedDepositsSum = ledger.filter(l => l.type === 'TOPUP').reduce((acc, l) => acc + l.amount, 0);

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
                  LEDGER FIRESTORE LIVE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Finances & Trésorerie Souveraine
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Supervision des recharges et audit en direct du grand livre comptable AfriSOS sécurisé.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. BLOCS DES CARTES MÉTRIQUES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-amber-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Recharges en attente</span>
            <Clock className="w-4 h-4 text-amber-500 animate-spin" />
          </div>
          <span className="text-xl font-serif font-black text-amber-700 dark:text-amber-400">{pendingDepositsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-emerald-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Total Recharges</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-lg font-serif font-black text-emerald-700 dark:text-emerald-400">{validatedDepositsSum.toLocaleString()} XOF</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[#57524D] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Volume Global Ledger</span>
            <DollarSign className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
          </div>
          <span className="text-lg font-serif font-black text-[#8A6A12] dark:text-[#D4AF37]">{totalVolume.toLocaleString()} XOF</span>
        </div>
      </div>

      {/* 3. SUB-TABS NAVIGATION */}
      <div className="flex p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-xs gap-1.5 shadow-sm">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'deposits' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          💰 Demandes ({deposits.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'ledger' ? 'bg-[#D4AF37] text-black shadow-md font-black' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          📜 Grand Livre ({ledger.length})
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
                key={dep.id}
                className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-[#171513] dark:text-white">{dep.userName || dep.userId}</span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">{dep.userPhone}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                    dep.status === 'VALIDATED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                    dep.status === 'REJECTED' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                  }`}>
                    {dep.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Montant</span>
                    <span className="font-mono font-black text-[#8A6A12] dark:text-[#D4AF37] text-sm">+{dep.amount.toLocaleString()} XOF</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Moyen</span>
                    <span className="font-bold text-[#171513] dark:text-white">{dep.method}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Référence</span>
                    <span className="font-mono text-[#171513] dark:text-gray-300">{dep.operatorReference || 'Aucune'}</span>
                  </div>
                </div>

                {dep.status === 'PENDING' && (
                  <div className="flex items-center gap-2 pt-2.5 border-t border-[#E5E0D5] dark:border-gray-800">
                    <button
                      onClick={() => handleValidateTopup(dep)}
                      disabled={isActionLoading}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px] cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Valider & Créditer
                    </button>
                    <button
                      onClick={() => setRejectingId(dep.id)}
                      disabled={isActionLoading}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/25 transition-all min-h-[44px] cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}

            {deposits.length === 0 && !isLoading && (
              <p className="text-xs text-[#57524D] dark:text-gray-400 text-center py-8">Aucune demande de recharge.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: LEDGER */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[#171513] dark:text-white">Grand Livre Financier Global</h3>
            <span className="text-[10px] font-mono text-[#8A6A12] dark:text-[#D4AF37] font-bold">Traçabilité Absolue</span>
          </div>

          <div className="space-y-2.5">
            {ledger.map((entry) => (
              <div 
                key={entry.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between text-xs shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    entry.type === 'TOPUP' || entry.type === 'REFUND' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' :
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  }`}>
                    {entry.type === 'TOPUP' || entry.type === 'REFUND' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[#171513] dark:text-white">
                      {entry.type === 'TOPUP' ? 'RECHARGE' : 
                       entry.type === 'SERVICE_PAYMENT' ? 'ACHAT SERVICE' :
                       entry.type === 'REFUND' ? 'REMBOURSEMENT' : entry.type}
                    </h4>
                    <p className="text-[10px] text-[#57524D] dark:text-gray-400 font-mono">
                      UID: {entry.userId.slice(0, 8)}... • Par: {entry.validatedBy || 'Système'}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`font-mono font-black block text-sm ${
                    entry.type === 'TOPUP' || entry.type === 'REFUND' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}>
                    {entry.type === 'TOPUP' || entry.type === 'REFUND' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                  </span>
                  <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400">{new Date(entry.createdAt).toLocaleDateString()}</span>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Total Recharges Validées</span>
              <span className="text-base font-serif font-black text-emerald-700 dark:text-emerald-400">{validatedDepositsSum.toLocaleString()} XOF</span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[10px] text-[#57524D] dark:text-gray-400 block font-mono">Volume Total Ledger</span>
              <span className="text-base font-serif font-black text-amber-700 dark:text-amber-400">{totalVolume.toLocaleString()} XOF</span>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingId && (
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
                  handleRejectTopup(rejectingId, rejectionReason);
                }}
                disabled={isActionLoading}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-extrabold text-xs shadow min-h-[44px] disabled:opacity-50"
              >
                Confirmer le Refus
              </button>
              <button
                onClick={() => setRejectingId(null)}
                disabled={isActionLoading}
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
