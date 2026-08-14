import React, { useState } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, History, 
  ShieldCheck, AlertCircle, Plus, Minus, Send, CheckCircle2, X, Clock, ExternalLink, LifeBuoy,
  ShoppingCart, Crown, Sparkles, Check
} from 'lucide-react';
import { 
  getOrCreateWallet, getWalletTransactions, createDepositRequest, 
  getDepositRequests, createWithdrawalRequest, getWithdrawalRequests,
  getCatalogItems, purchaseServiceWithWallet, isServiceActive
} from '../../services/walletService';
import { PaymentMethodType, WalletTransaction, DepositRequest, WithdrawalRequest, ServiceCatalogItem } from '../../types';
import { PageContainer } from '../Navigation/PageContainer';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';

interface WalletViewProps {
  userId: string;
  userName: string;
  onOpenPlans: () => void;
  onOpenSupport?: () => void;
  onBack?: () => void;
}

export const WalletView: React.FC<WalletViewProps> = ({ userId, userName, onOpenPlans, onOpenSupport, onBack }) => {
  const [wallet, setWallet] = useState(getOrCreateWallet(userId));
  const [transactions, setTransactions] = useState<WalletTransaction[]>(getWalletTransactions(userId));
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>(getDepositRequests(userId));
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>(getWithdrawalRequests(userId));

  const [activeTab, setActiveTab] = useState<'overview' | 'catalog' | 'recharge' | 'withdraw' | 'history'>('overview');

  // Checkout & Catalog states
  const [selectedItemForCheckout, setSelectedItemForCheckout] = useState<ServiceCatalogItem | null>(null);
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState<string>('');
  const [checkoutIsLoading, setCheckoutIsLoading] = useState<boolean>(false);
  const [checkoutResult, setCheckoutResult] = useState<{
    status: 'idle' | 'success' | 'failed' | 'cancelled';
    error?: string;
    txId?: string;
    newBalance?: number;
  }>({ status: 'idle' });

  // Recharge form state
  const [rechargeAmount, setRechargeAmount] = useState<number>(5000);
  const [customRechargeAmount, setCustomRechargeAmount] = useState<string>('');
  const [rechargeMethod, setRechargeMethod] = useState<PaymentMethodType>('WAVE');
  const [rechargePhone, setRechargePhone] = useState('+225 ');
  const [rechargeReference, setRechargeReference] = useState('');
  const [rechargeProof, setRechargeProof] = useState<string>('Capture_Paiement_Beta.png');
  const [rechargeSuccessMsg, setRechargeSuccessMsg] = useState<string | null>(null);

  // Withdraw form state
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<PaymentMethodType>('WAVE');
  const [withdrawPhone, setWithdrawPhone] = useState('+225 ');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccessMsg, setWithdrawSuccessMsg] = useState<string | null>(null);

  const refreshData = () => {
    setWallet(getOrCreateWallet(userId));
    setTransactions(getWalletTransactions(userId));
    setDepositRequests(getDepositRequests(userId));
    setWithdrawalRequests(getWithdrawalRequests(userId));
  };

  const handleRechargeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmount = customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount;
    if (!finalAmount || finalAmount <= 0) return;

    createDepositRequest(
      userId,
      userName || 'Utilisateur AfriSOS',
      finalAmount,
      rechargeMethod,
      rechargePhone,
      rechargeReference || undefined,
      rechargeProof
    );

    setRechargeSuccessMsg('Demande de recharge transmise au Founder Center. En attente de validation manuelle.');
    refreshData();
    setTimeout(() => {
      setRechargeSuccessMsg(null);
      setActiveTab('overview');
    }, 4000);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(withdrawAmount);
    if (!amountNum || amountNum <= 0) {
      setWithdrawError('Veuillez entrer un montant valide.');
      return;
    }

    const res = createWithdrawalRequest(userId, userName || 'Utilisateur AfriSOS', amountNum, withdrawMethod, withdrawPhone);
    if (!res.success) {
      setWithdrawError(res.error || 'Erreur lors de la demande.');
      return;
    }

    setWithdrawError(null);
    setWithdrawSuccessMsg('Demande de retrait enregistrée. Traitement en cours par le Founder Center.');
    refreshData();
    setTimeout(() => {
      setWithdrawSuccessMsg(null);
      setActiveTab('overview');
    }, 4000);
  };

  const handleConfirmPurchase = async () => {
    if (!selectedItemForCheckout) return;
    setCheckoutIsLoading(true);

    // Simulate safe transaction timing (800ms) for visual state feedback
    await new Promise(resolve => setTimeout(resolve, 800));

    const res = purchaseServiceWithWallet(userId, selectedItemForCheckout.id, checkoutIdempotencyKey);
    setCheckoutIsLoading(false);

    if (res.success) {
      setCheckoutResult({
        status: 'success',
        txId: res.txId,
        newBalance: res.newBalance
      });
      refreshData();
    } else {
      setCheckoutResult({
        status: 'failed',
        error: res.error
      });
    }
  };

  return (
    <PageContainer restoreScrollKey="wallet" safeAreaBottom={true}>
      {onBack && (
        <div className="flex items-center gap-2 pb-3">
          <AndroidBackButton onClick={onBack} label="Quitter le Wallet" />
        </div>
      )}
      
      {/* 1. Wallet Balance Hero Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-[#161208] via-[#0E0E0E] to-[#121008] light:from-[#FFFFFF] light:to-[#F7F4EC] border border-[#D4AF37]/45 light:border-[#E5E0D5] shadow-lg relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#D4AF37]/8 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#D4AF37] light:text-[#A98720]">
              <WalletIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider block font-bold">Wallet AfriSOS</span>
              <h2 className="text-xs font-serif font-black text-white light:text-[#171513]">Portefeuille Sécurisé</h2>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/25">
            Actif • XOF
          </span>
        </div>

        <div className="pt-1">
          <span className="text-[11px] text-gray-400 light:text-[#6B6661] block font-medium">Solde disponible</span>
          <div className="flex items-baseline gap-2">
            <h1 className="text-3xl font-serif font-black text-[#D4AF37] light:text-[#A98720] tracking-tight">
              {wallet.balance.toLocaleString()}
            </h1>
            <span className="text-sm font-black text-white light:text-[#171513]">FCFA</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={() => setActiveTab('recharge')}
            className="py-3 px-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all min-h-[44px]"
          >
            <Plus className="w-4 h-4" /> <span>Recharger</span>
          </button>
          <button
            onClick={() => setActiveTab('withdraw')}
            className="py-3 px-3.5 rounded-2xl bg-[#141414] light:bg-[#FFFFFF] border border-[#D4AF37]/40 light:border-[#E5E0D5] text-white light:text-[#171513] hover:text-[#D4AF37] font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all min-h-[44px]"
          >
            <ArrowUpRight className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> <span>Retirer</span>
          </button>
        </div>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="flex p-1 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-xs overflow-x-auto gap-1 scrollbar-none shadow-sm">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black text-xs transition-all min-h-[40px] ${activeTab === 'overview' ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'}`}
        >
          Général
        </button>
        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black text-xs transition-all min-h-[40px] ${activeTab === 'catalog' ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'}`}
        >
          Boutique
        </button>
        <button
          onClick={() => setActiveTab('recharge')}
          className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black text-xs transition-all min-h-[40px] ${activeTab === 'recharge' ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'}`}
        >
          Recharger
        </button>
        <button
          onClick={() => setActiveTab('withdraw')}
          className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black text-xs transition-all min-h-[40px] ${activeTab === 'withdraw' ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'}`}
        >
          Retirer
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black text-xs transition-all min-h-[40px] ${activeTab === 'history' ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'}`}
        >
          Historique
        </button>
      </div>

      {/* TAB CONTENT: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Pending Demands Banner */}
          {(depositRequests.some(r => r.status === 'PENDING') || withdrawalRequests.some(r => r.status === 'PENDING')) && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 space-y-2">
              <div className="flex items-center gap-2 font-bold text-xs">
                <Clock className="w-4 h-4 animate-spin" />
                <span>Demandes financières en cours de vérification</span>
              </div>
              <p className="text-[11px] text-amber-200/80">
                Vos demandes de recharges ou retraits sont actuellement traitées manuellement par le Founder Center AfriSOS.
              </p>
            </div>
          )}

          {/* Quick Actions & Support */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setActiveTab('recharge')}
              className="p-4 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 text-left space-y-2 hover:border-[#D4AF37] transition-all group"
            >
              <div className="p-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] w-fit">
                <Plus className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-white light:text-gray-900 group-hover:text-[#D4AF37] transition-colors">Recharger le Wallet</h4>
                <p className="text-[10px] text-gray-400">Wave, Orange, MTN, Moov</p>
              </div>
            </button>

            <button
              onClick={onOpenSupport || (() => alert('Support AfriSOS: Contactez l\'équipe via l\'espace dédié.'))}
              className="p-4 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 text-left space-y-2 hover:border-[#D4AF37] transition-all group"
            >
              <div className="p-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] w-fit">
                <LifeBuoy className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-white light:text-gray-900 group-hover:text-[#D4AF37] transition-colors">Support AfriSOS</h4>
                <p className="text-[10px] text-gray-400">Assistance recharges</p>
              </div>
            </button>
          </div>

          {/* Boutique Service Promo Card */}
          <button
            onClick={() => setActiveTab('catalog')}
            className="w-full p-4 rounded-2xl bg-gradient-to-r from-[#1A150B] via-[#121212] to-[#1F190B] border border-[#D4AF37]/35 text-left flex items-center justify-between hover:border-[#D4AF37] transition-all group"
          >
            <div className="space-y-1 pr-2">
              <span className="text-[8px] font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/15 px-2 py-0.5 rounded-full uppercase tracking-wider">Services payants & Premium</span>
              <h4 className="font-serif font-black text-xs text-white group-hover:text-[#D4AF37] transition-colors">Boutique AfriSOS</h4>
              <p className="text-[10px] text-gray-400">Achetez des rapports d'analyses, alertes VIP et abonnements via votre solde.</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] group-hover:bg-[#D4AF37]/25 transition-all shrink-0">
              <ShoppingCart className="w-4 h-4 animate-pulse" />
            </div>
          </button>

          {/* Recent Activity Ledger */}
          <div className="p-4 rounded-2xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-gray-900">
                Dernières Transactions
              </span>
              <button 
                onClick={() => setActiveTab('history')}
                className="text-[11px] text-[#D4AF37] font-bold hover:underline"
              >
                Voir tout ({transactions.length})
              </button>
            </div>

            <div className="space-y-2">
              {transactions.slice(0, 4).map((tx) => (
                <div 
                  key={tx.id}
                  className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between"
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
                      <h4 className="font-bold text-xs text-white light:text-gray-900">{tx.description}</h4>
                      <p className="text-[10px] text-gray-400">{new Date(tx.createdAt).toLocaleDateString()} • {tx.method}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className={`text-xs font-mono font-bold block ${
                      tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-amber-400'
                    }`}>
                      {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString()} FCFA
                    </span>
                    <span className="text-[9px] font-mono text-gray-400">{tx.status}</span>
                  </div>
                </div>
              ))}

              {transactions.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-4">Aucune transaction enregistrée.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: RECHARGE */}
      {activeTab === 'recharge' && (
        <form onSubmit={handleRechargeSubmit} className="p-4 rounded-3xl bg-[#121212] light:bg-white border border-[#D4AF37]/50 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
            <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Recharger mon Wallet AfriSOS
            </h3>
            <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
              Bêta Manuelle
            </span>
          </div>

          {rechargeSuccessMsg && (
            <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs">
              {rechargeSuccessMsg}
            </div>
          )}

          <div className="space-y-3 text-xs">
            {/* Amount Selection */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1.5 font-bold">1. Choisir ou saisir le montant (FCFA)</label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {[1000, 2000, 5000, 10000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => { setRechargeAmount(amt); setCustomRechargeAmount(''); }}
                    className={`py-2 rounded-xl font-mono font-bold text-xs transition-all ${
                      rechargeAmount === amt && !customRechargeAmount 
                        ? 'bg-[#D4AF37] text-black shadow' 
                        : 'bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900'
                    }`}
                  >
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>
              <input
                type="number"
                placeholder="Autre montant (ex: 25000)"
                value={customRechargeAmount}
                onChange={(e) => setCustomRechargeAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1.5 font-bold">2. Moyen de paiement mobile</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'WAVE', name: 'Wave Mobile' },
                  { id: 'ORANGE_MONEY', name: 'Orange Money' },
                  { id: 'MTN_MOMO', name: 'MTN MoMo' },
                  { id: 'MOOV_MONEY', name: 'Moov Money' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRechargeMethod(m.id as PaymentMethodType)}
                    className={`p-2.5 rounded-xl font-bold text-left transition-all flex items-center justify-between ${
                      rechargeMethod === m.id 
                        ? 'bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37]' 
                        : 'bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-gray-300 light:text-gray-700'
                    }`}
                  >
                    <span>{m.name}</span>
                    {rechargeMethod === m.id && <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Phone Number */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1 font-bold">3. Numéro utilisé pour le dépôt</label>
              <input
                type="text"
                required
                value={rechargePhone}
                onChange={(e) => setRechargePhone(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Reference & Proof */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1 font-bold">Référence (Optionnel)</label>
                <input
                  type="text"
                  placeholder="ID Transaction"
                  value={rechargeReference}
                  onChange={(e) => setRechargeReference(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-gray-400 mb-1 font-bold">Preuve (Capture)</label>
                <input
                  type="text"
                  value={rechargeProof}
                  onChange={(e) => setRechargeProof(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            {/* Beta Notice */}
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] leading-relaxed">
              ⚠️ <strong>Note Bêta :</strong> Pendant la bêta, votre recharge est vérifiée manuellement par l'équipe AfriSOS avant d'être créditée sur votre Wallet.
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs shadow hover:bg-[#E6C75A] transition-all flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" /> Envoyer la demande de recharge
          </button>
        </form>
      )}

      {/* TAB CONTENT: WITHDRAW */}
      {activeTab === 'withdraw' && (
        <form onSubmit={handleWithdrawSubmit} className="p-4 rounded-3xl bg-[#121212] light:bg-white border border-[#D4AF37]/50 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
            <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4" /> Retirer des fonds du Wallet
            </h3>
            <span className="text-[10px] font-mono text-gray-400">
              Solde: {wallet.balance.toLocaleString()} FCFA
            </span>
          </div>

          {withdrawSuccessMsg && (
            <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs">
              {withdrawSuccessMsg}
            </div>
          )}

          {withdrawError && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs">
              {withdrawError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[10px] text-gray-400 mb-1 font-bold">Montant à retirer (FCFA)</label>
              <input
                type="number"
                required
                placeholder="Ex: 5000"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-gray-400 mb-1.5 font-bold">Moyen de réception</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'WAVE', name: 'Wave Mobile' },
                  { id: 'ORANGE_MONEY', name: 'Orange Money' },
                  { id: 'MTN_MOMO', name: 'MTN MoMo' },
                  { id: 'MOOV_MONEY', name: 'Moov Money' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setWithdrawMethod(m.id as PaymentMethodType)}
                    className={`p-2.5 rounded-xl font-bold text-left transition-all flex items-center justify-between ${
                      withdrawMethod === m.id 
                        ? 'bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37]' 
                        : 'bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-gray-300 light:text-gray-700'
                    }`}
                  >
                    <span>{m.name}</span>
                    {withdrawMethod === m.id && <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-gray-400 mb-1 font-bold">Numéro de téléphone mobile</label>
              <input
                type="text"
                required
                value={withdrawPhone}
                onChange={(e) => setWithdrawPhone(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs shadow hover:bg-[#E6C75A] transition-all flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" /> Confirmer la demande de retrait
          </button>
        </form>
      )}

      {/* TAB CONTENT: HISTORY */}
      {activeTab === 'history' && (
        <div className="p-4 rounded-3xl bg-[#121212] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-gray-900">
              Historique Financier Complet ({transactions.length})
            </h3>
            <span className="text-[10px] font-mono text-[#D4AF37]">Ledger Sécurisé</span>
          </div>

          <div className="space-y-2">
            {transactions.map((tx) => (
              <div 
                key={tx.id}
                className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between"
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
                    <h4 className="font-bold text-xs text-white light:text-gray-900">{tx.description}</h4>
                    <p className="text-[10px] text-gray-400">{new Date(tx.createdAt).toLocaleString()} • {tx.method} • Réf: {tx.reference || 'N/A'}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`text-xs font-mono font-bold block ${
                    tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString()} FCFA
                  </span>
                  <span className="text-[9px] font-mono text-gray-400 uppercase">{tx.status}</span>
                </div>
              </div>
            ))}

            {transactions.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">Aucune transaction dans l'historique.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: CATALOG / SERVICES SHOP */}
      {activeTab === 'catalog' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Checkout / Order Screen Overlay */}
          {selectedItemForCheckout ? (
            <div className="p-4 rounded-3xl bg-[#121212] light:bg-white border border-[#D4AF37] shadow-2xl space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[#D4AF37]" />
                  <h3 className="text-xs font-black uppercase text-[#D4AF37] font-mono tracking-wider">
                    {checkoutResult.status === 'idle' ? "Confirmer l'achat" : 
                     checkoutResult.status === 'success' ? "Paiement réussi" : 
                     checkoutResult.status === 'failed' ? "Échec du paiement" : "Achat annulé"}
                  </h3>
                </div>
                {checkoutResult.status !== 'success' && checkoutResult.status !== 'failed' && (
                  <button 
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="p-1 rounded-full bg-gray-800 light:bg-gray-200 text-gray-400 hover:text-white light:hover:text-black"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 1. CONFIRMATION SCREEN */}
              {checkoutResult.status === 'idle' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-black/50 light:bg-gray-50 border border-gray-800 light:border-gray-200 space-y-1">
                    <span className="text-[9px] font-mono font-bold text-gray-400 uppercase tracking-widest">{selectedItemForCheckout.category}</span>
                    <h4 className="font-serif font-black text-sm text-white light:text-gray-900">{selectedItemForCheckout.name}</h4>
                    <p className="text-xs text-gray-300 light:text-gray-600 leading-relaxed">{selectedItemForCheckout.description}</p>
                  </div>

                  {/* Calculations Table */}
                  <div className="p-4 rounded-2xl bg-[#16140E] light:bg-[#FFFDF9] border border-[#D4AF37]/30 space-y-2.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Prix du service :</span>
                      <strong className="text-white light:text-gray-900 font-mono text-xs">{selectedItemForCheckout.price.toLocaleString()} FCFA</strong>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Votre solde actuel :</span>
                      <strong className="text-white light:text-gray-900 font-mono text-xs">{wallet.balance.toLocaleString()} FCFA</strong>
                    </div>

                    <div className="border-t border-gray-800/80 light:border-gray-200 my-1 pt-2 flex justify-between items-center text-xs">
                      <span className="font-bold text-gray-300">Solde après achat :</span>
                      <strong className={`font-mono text-sm font-black ${wallet.balance >= selectedItemForCheckout.price ? 'text-emerald-400' : 'text-red-400'}`}>
                        {(wallet.balance - selectedItemForCheckout.price).toLocaleString()} FCFA
                      </strong>
                    </div>
                  </div>

                  {/* Execution Logic */}
                  {wallet.balance >= selectedItemForCheckout.price ? (
                    <div className="space-y-2 pt-2">
                      <button
                        onClick={handleConfirmPurchase}
                        disabled={checkoutIsLoading}
                        className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all disabled:opacity-50 disabled:scale-100 active:scale-98"
                      >
                        {checkoutIsLoading ? (
                          <>
                            <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                            <span>Sécurisation de l'achat...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            <span>Confirmer l'achat ({selectedItemForCheckout.price.toLocaleString()} FCFA)</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setCheckoutResult({ status: 'cancelled' })}
                        disabled={checkoutIsLoading}
                        className="w-full py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 transition-colors"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    /* INSOLVENT STATE (Step 9) */
                    <div className="space-y-3 pt-1">
                      <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/30 flex items-start gap-2.5 text-red-300 text-xs">
                        <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                        <div>
                          <strong className="block font-bold">Solde insuffisant</strong>
                          Il vous manque <span className="font-mono font-bold text-red-400">{(selectedItemForCheckout.price - wallet.balance).toLocaleString()} FCFA</span> pour finaliser cet achat.
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('recharge');
                            setSelectedItemForCheckout(null);
                            setCheckoutResult({ status: 'idle' });
                          }}
                          className="py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs text-center flex items-center justify-center gap-1.5 shadow"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Recharger mon Wallet</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItemForCheckout(null);
                            setCheckoutResult({ status: 'idle' });
                          }}
                          className="py-2.5 px-3 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs text-center hover:bg-gray-700"
                        >
                          Retour
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 2. SUCCESS SCREEN */}
              {checkoutResult.status === 'success' && (
                <div className="space-y-4 py-2 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto mb-2">
                    <Check className="w-6 h-6 stroke-[3]" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-emerald-400">Paiement effectué</h4>
                    <p className="text-xs text-gray-300 light:text-gray-600">
                      Votre service a été activé avec succès dans le grand registre AfriSOS.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 text-left space-y-2 text-xs font-mono">
                    <div className="flex justify-between border-b border-gray-800/50 pb-1.5">
                      <span className="text-gray-400">Service :</span>
                      <span className="text-white font-bold">{selectedItemForCheckout.name}</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-800/50 pb-1.5">
                      <span className="text-gray-400">Montant :</span>
                      <span className="text-[#D4AF37] font-bold">{selectedItemForCheckout.price.toLocaleString()} FCFA</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-800/50 pb-1.5">
                      <span className="text-gray-400">Référence :</span>
                      <span className="text-gray-300 font-semibold">{checkoutResult.txId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Nouveau Solde :</span>
                      <span className="text-emerald-400 font-bold">{checkoutResult.newBalance?.toLocaleString()} FCFA</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="w-full py-2.5 rounded-xl bg-gray-800 text-white font-bold text-xs hover:bg-gray-700 transition-colors"
                  >
                    Fermer & Retour à la boutique
                  </button>
                </div>
              )}

              {/* 3. FAILED SCREEN */}
              {checkoutResult.status === 'failed' && (
                <div className="space-y-4 py-2 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 flex items-center justify-center mx-auto mb-2">
                    <X className="w-6 h-6 stroke-[3]" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-red-400">Le paiement n'a pas pu être effectué</h4>
                    <p className="text-xs text-red-300 leading-relaxed">
                      {checkoutResult.error || "Une erreur inconnue est survenue durant l'authentification financière."}
                    </p>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        // Generate new idempotency key on retry to allow retry attempt
                        setCheckoutIdempotencyKey(`idemp_${Date.now()}_${Math.floor(Math.random() * 100000)}`);
                        setCheckoutResult({ status: 'idle' });
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs"
                    >
                      Réessayer
                    </button>
                    <button
                      onClick={() => {
                        setSelectedItemForCheckout(null);
                        setCheckoutResult({ status: 'idle' });
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700"
                    >
                      Boutique
                    </button>
                  </div>
                </div>
              )}

              {/* 4. CANCELLED SCREEN */}
              {checkoutResult.status === 'cancelled' && (
                <div className="space-y-4 py-4 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto mb-2">
                    <AlertCircle className="w-6 h-6" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-amber-300">Achat annulé</h4>
                    <p className="text-xs text-gray-400">
                      Vous avez annulé la procédure d'achat. Votre Wallet n'a pas été débité.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="w-full py-2.5 rounded-xl bg-gray-800 text-white font-bold text-xs hover:bg-gray-700"
                  >
                    Retour à la boutique
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* CATALOG LIST VIEW */
            <div className="space-y-4">
              <div className="p-4 rounded-3xl bg-gradient-to-r from-[#1A160A] to-[#121212] border border-[#D4AF37]/30 text-xs flex justify-between items-center">
                <div className="space-y-0.5">
                  <h4 className="font-serif font-black text-xs uppercase text-[#D4AF37] tracking-wider">Suite Services AfriSOS</h4>
                  <p className="text-[10px] text-gray-400">Tarifs officiels unifiés en Francs CFA (XOF)</p>
                </div>
                <ShoppingCart className="w-5 h-5 text-[#D4AF37]/60" />
              </div>

              {/* Catalog Items Listing */}
              <div className="space-y-3">
                {getCatalogItems().map((item) => {
                  const isActive = isServiceActive(userId, item.id);
                  const isPlan = item.category === 'PREMIUM' || item.category === 'PRO';

                  return (
                    <div 
                      key={item.id}
                      className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                        isActive 
                          ? 'bg-[#101F18] border-emerald-500/40 shadow-inner' 
                          : 'bg-[#121212] light:bg-white border-gray-800 light:border-gray-200 hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {/* Badge category */}
                      <span className="absolute top-0 right-0 bg-gray-800 light:bg-gray-200 text-gray-400 light:text-gray-600 text-[8px] font-mono font-black uppercase px-2.5 py-0.5 rounded-bl-xl tracking-wider">
                        {item.category}
                      </span>

                      <div>
                        <h4 className="font-serif font-black text-sm text-white light:text-gray-900 flex items-center gap-1.5">
                          {isPlan && <Crown className="w-4 h-4 text-[#D4AF37]" />}
                          <span>{item.name}</span>
                        </h4>
                        <p className="text-[11px] text-gray-400 light:text-gray-600 mt-1 leading-relaxed">{item.description}</p>
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-800/50 light:border-gray-200 pt-3">
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-wider text-gray-500">Tarif Unique</span>
                          <span className="text-xs font-mono font-black text-[#D4AF37]">
                            {item.price.toLocaleString()} FCFA
                          </span>
                        </div>

                        {isActive ? (
                          <div className="py-1.5 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold text-[10px] flex items-center gap-1 font-mono uppercase">
                            <Check className="w-3.5 h-3.5" />
                            <span>Activé / Inclus</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              // Initialize checkout session
                              const key = `idemp_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
                              setSelectedItemForCheckout(item);
                              setCheckoutIdempotencyKey(key);
                              setCheckoutResult({ status: 'idle' });
                            }}
                            className="py-1.5 px-3.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-[10px] hover:bg-[#E6C75A] active:scale-95 transition-all shadow-md flex items-center gap-1"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Acheter via Wallet</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subscriptions Portal Redirect */}
              <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800 text-center space-y-2">
                <p className="text-[10px] text-gray-400">
                  Vous cherchez à comparer tous les plans d'abonnements ?
                </p>
                <button
                  onClick={onOpenPlans}
                  className="py-1.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-[10px] transition-colors inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Portail Comparatif des Tarifs</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

    </PageContainer>
  );
};
