import React, { useState, useEffect } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, 
  ShieldCheck, AlertCircle, Plus, Send, CheckCircle2, X, Clock, LifeBuoy,
  ShoppingCart, Crown, Sparkles, Check, Lock, RefreshCw, FileText
} from 'lucide-react';
import { 
  getCreditAccount,
  getCreditLedger,
  getCreditAccountFromFirestore,
  getCreditHistoryFromFirestore,
  createTopupRequestInFirestore,
  getCatalogItems,
  purchaseServiceWithWallet,
  isServiceActive,
  getDepositRequests,
  getWalletTransactions
} from '../../services/walletService';
import { 
  PaymentMethodType, 
  AfriSOSCreditAccount, 
  CreditLedgerEntry, 
  DepositRequest, 
  ServiceCatalogItem,
  WalletTransaction
} from '../../types';
import { 
  getPaymentMethodsConfig, 
  subscribePaymentMethods, 
  PaymentMethodConfig, 
  PaymentMethodId 
} from '../../services/businessService';
import { PageContainer } from '../Navigation/PageContainer';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { useSubFeature } from '../../context/ModuleRegistryContext';

interface WalletViewProps {
  userId: string;
  userName: string;
  onOpenPlans: () => void;
  onOpenSupport?: () => void;
  onBack?: () => void;
}

export const WalletView: React.FC<WalletViewProps> = ({ 
  userId, 
  userName, 
  onOpenPlans, 
  onOpenSupport, 
  onBack 
}) => {
  // Wallet Sub-Feature Hooks
  const balanceSub = useSubFeature('wallet_balance');
  const rechargeSub = useSubFeature('wallet_recharge');
  const historySub = useSubFeature('wallet_history');

  const [creditAccount, setCreditAccount] = useState<AfriSOSCreditAccount>(() => getCreditAccount(userId));
  const [ledgerEntries, setLedgerEntries] = useState<CreditLedgerEntry[]>(() => getCreditLedger(userId));
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>(() => getDepositRequests(userId));
  const [legacyTransactions, setLegacyTransactions] = useState<WalletTransaction[]>(() => getWalletTransactions(userId));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'recharge' | 'catalog' | 'history'>('overview');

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
  const [isSubmittingTopup, setIsSubmittingTopup] = useState(false);
  const [rechargeFeedback, setRechargeFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    topupId?: string;
    ref?: string;
  } | null>(null);

  // Sovereign payment method configurations from Founder system
  const [paymentConfigs, setPaymentConfigs] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(getPaymentMethodsConfig());

  useEffect(() => {
    const unsub = subscribePaymentMethods((configs) => {
      setPaymentConfigs(configs);
    });
    return () => unsub();
  }, []);

  const operatorConfigs: Partial<Record<PaymentMethodType, PaymentMethodConfig>> = {
    WAVE: paymentConfigs.wave,
    ORANGE_MONEY: paymentConfigs.orange_money,
    MTN_MOMO: paymentConfigs.mtn_momo,
    MOOV_MONEY: paymentConfigs.moov_money
  };
  const selectedOperatorConfig = operatorConfigs[rechargeMethod];
  const isSelectedMethodUsable = selectedOperatorConfig?.status === 'ACTIVE' && !!selectedOperatorConfig?.phoneNumber;

  const refreshData = async () => {
    setIsRefreshing(true);
    // 1. Lecture synchrone immédiate (cache miroir)
    const localAcc = getCreditAccount(userId);
    setCreditAccount(localAcc);
    setLedgerEntries(getCreditLedger(userId));
    setDepositRequests(getDepositRequests(userId));
    setLegacyTransactions(getWalletTransactions(userId));

    // 2. Synchronisation asynchrone avec Firestore (source de vérité)
    try {
      const [remoteAcc, remoteLedger] = await Promise.all([
        getCreditAccountFromFirestore(userId),
        getCreditHistoryFromFirestore(userId)
      ]);
      if (remoteAcc) {
        setCreditAccount(remoteAcc);
      }
      if (remoteLedger && remoteLedger.length > 0) {
        setLedgerEntries(remoteLedger);
      }
      setDepositRequests(getDepositRequests(userId));
    } catch (e) {
      console.warn('[AfriSOS Wallet] Synchronisation Firestore locale active:', e);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, [userId]);

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRechargeFeedback(null);

    if (!rechargeSub.active) {
      setRechargeFeedback({
        type: 'error',
        message: 'Recharges temporairement indisponibles.'
      });
      return;
    }

    const finalAmount = customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount;
    if (!finalAmount || finalAmount <= 0) {
      setRechargeFeedback({
        type: 'error',
        message: 'Veuillez sélectionner ou saisir un montant de recharge valide supérieur à 0 XOF.'
      });
      return;
    }

    if (!rechargeReference.trim()) {
      setRechargeFeedback({
        type: 'error',
        message: 'La référence de transaction SMS reçue de votre opérateur Mobile Money est obligatoire.'
      });
      return;
    }

    if (!rechargePhone.trim() || rechargePhone.trim().length < 8) {
      setRechargeFeedback({
        type: 'error',
        message: 'Veuillez saisir un numéro de téléphone valide utilisé pour le paiement.'
      });
      return;
    }

    setIsSubmittingTopup(true);
    try {
      const res = await createTopupRequestInFirestore(
        userId,
        finalAmount,
        rechargeMethod,
        rechargePhone.trim(),
        rechargeReference.trim(),
        userName
      );

      if (res.success) {
        setRechargeFeedback({
          type: 'success',
          message: 'Demande de recharge enregistrée avec succès. Votre crédit sera augmenté dès la validation souveraine par le système.',
          topupId: res.topupId,
          ref: rechargeReference.trim().toUpperCase()
        });
        setRechargeReference('');
        setCustomRechargeAmount('');
        await refreshData();
      } else {
        setRechargeFeedback({
          type: 'error',
          message: res.error || 'Impossible d’enregistrer la demande de recharge.'
        });
      }
    } catch (err: any) {
      setRechargeFeedback({
        type: 'error',
        message: err.message || 'Une erreur est survenue lors de l’envoi de votre demande.'
      });
    } finally {
      setIsSubmittingTopup(false);
    }
  };

  const handleConfirmPurchase = async () => {
    if (!selectedItemForCheckout) return;
    setCheckoutIsLoading(true);

    // Temporisation de sécurisation
    await new Promise(resolve => setTimeout(resolve, 600));

    const res = purchaseServiceWithWallet(userId, selectedItemForCheckout.id, checkoutIdempotencyKey);
    setCheckoutIsLoading(false);

    if (res.success) {
      setCheckoutResult({
        status: 'success',
        txId: res.txId,
        newBalance: res.newBalance
      });
      await refreshData();
    } else {
      setCheckoutResult({
        status: 'failed',
        error: res.error
      });
    }
  };

  const pendingRecharges = depositRequests.filter(r => r.status === 'PENDING');

  return (
    <PageContainer restoreScrollKey="wallet" safeAreaBottom={true}>
      {onBack && (
        <div className="flex items-center gap-2 pb-3">
          <AndroidBackButton onClick={onBack} label="Quitter Mon Crédit" />
        </div>
      )}
      
      {/* 1. HERO CARD : MON CRÉDIT AFRISOS */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-[#161208] via-[#0E0E0E] to-[#121008] light:from-[#FFFFFF] light:to-[#F7F4EC] border border-[#D4AF37]/45 light:border-[#E5E0D5] shadow-lg relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#D4AF37]/8 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#D4AF37] light:text-[#A98720]">
              <WalletIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider block font-bold">
                AfriSOS Crédit Prépayé
              </span>
              <h2 className="text-xs sm:text-sm font-serif font-black text-[#171513] dark:text-white">
                Mon Crédit AfriSOS
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={refreshData}
              disabled={isRefreshing}
              title="Actualiser le solde"
              className="p-2 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] transition-all min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#D4AF37]' : ''}`} />
            </button>
            <span className="px-2.5 py-1 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/25">
              XOF • Prépayé
            </span>
          </div>
        </div>

        {/* Solde Réel : Crédit Disponible */}
        <div className="p-4 rounded-2xl bg-black/40 light:bg-white border border-[#D4AF37]/35 light:border-[#E5E0D5] space-y-1">
          <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-gray-400 light:text-[#6B6661] block">
            Solde Utilisable • Crédit Disponible
          </span>
          <div className="flex items-baseline gap-2">
            <h1 className="text-3xl sm:text-4xl font-serif font-black text-[#D4AF37] light:text-[#A98720] tracking-tight">
              {balanceSub.active ? creditAccount.availableCredits.toLocaleString('fr-FR') : '••••••'}
            </h1>
            <span className="text-sm font-black text-[#171513] dark:text-white font-mono">XOF</span>
          </div>
          <p className="text-[11px] text-gray-400 light:text-gray-600">
            {balanceSub.active
              ? "Crédit prépayé immédiatement utilisable pour régler vos services AfriSOS"
              : "L'affichage détaillé du solde est temporairement indisponible."}
          </p>
        </div>

        {/* Crédit Réservé (Missions & Séquestres) — Affiché séparément lorsqu'il existe */}
        {creditAccount.heldCredits > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 light:bg-amber-50/70 border border-amber-500/35 space-y-1 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-amber-300 light:text-amber-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Crédit Réservé (Séquestre Mission)</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 light:text-amber-800 border border-amber-500/30">
                Bloqué temporairement
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <h2 className="text-xl sm:text-2xl font-serif font-black text-amber-100 light:text-amber-900 tracking-tight">
                {creditAccount.heldCredits.toLocaleString('fr-FR')}
              </h2>
              <span className="text-xs font-black text-amber-300/80 light:text-amber-700 font-mono">XOF</span>
            </div>
            <p className="text-[10px] text-amber-200/80 light:text-amber-700">
              Montant garanti sur une intervention d'assistance ou mission citoyenne en cours.
            </p>
          </div>
        )}

        {/* Hero Action Buttons : Recharger & Boutique (Zero dead slot) */}
        <div className={`grid gap-2.5 pt-1 ${rechargeSub.visible ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {rechargeSub.visible && (
            <button
              onClick={() => setActiveTab('recharge')}
              disabled={!rechargeSub.active}
              className={`py-3 px-3.5 rounded-2xl font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all min-h-[44px] ${
                !rechargeSub.active
                  ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700/50'
                  : 'bg-[#D4AF37] hover:bg-[#E6C65A] text-black active:scale-95 cursor-pointer'
              }`}
            >
              <Plus className="w-4 h-4" /> <span>{rechargeSub.active ? 'Recharger mon Crédit' : 'Recharge Indisponible'}</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('catalog')}
            className="py-3 px-3.5 rounded-2xl bg-[#141414] light:bg-[#FFFFFF] border border-[#D4AF37]/40 light:border-[#E5E0D5] text-[#171513] dark:text-white hover:text-[#D4AF37] font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all min-h-[44px] cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> <span>Boutique Services</span>
          </button>
        </div>
      </div>

      {/* 2. SUB-TABS NAVIGATION (4 ONGLETS CONFORMES : ZERO RETRAIT) */}
      <div className="flex p-1 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-xs gap-1 shadow-sm overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex-1 py-2.5 px-2 rounded-xl font-black text-xs transition-all min-h-[44px] flex items-center justify-center text-center cursor-pointer ${
            activeTab === 'overview' 
              ? 'bg-[#D4AF37] text-black shadow-sm' 
              : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
          }`}
        >
          Aperçu
        </button>
        {rechargeSub.visible && (
          <button
            onClick={() => setActiveTab('recharge')}
            className={`flex-1 py-2.5 px-2 rounded-xl font-black text-xs transition-all min-h-[44px] flex items-center justify-center text-center cursor-pointer ${
              activeTab === 'recharge' 
                ? 'bg-[#D4AF37] text-black shadow-sm' 
                : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            Recharger
          </button>
        )}
        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex-1 py-2.5 px-2 rounded-xl font-black text-xs transition-all min-h-[44px] flex items-center justify-center text-center cursor-pointer ${
            activeTab === 'catalog' 
              ? 'bg-[#D4AF37] text-black shadow-sm' 
              : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
          }`}
        >
          Boutique
        </button>
        {historySub.visible && (
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-2.5 px-2 rounded-xl font-black text-xs transition-all min-h-[44px] flex items-center justify-center text-center cursor-pointer ${
              activeTab === 'history' 
                ? 'bg-[#D4AF37] text-black shadow-sm' 
                : 'text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            Historique
          </button>
        )}
      </div>

      {/* 3. TAB CONTENT: OVERVIEW (APERÇU) */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Pending Recharges Banner */}
          {pendingRecharges.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 space-y-2">
              <div className="flex items-center gap-2 font-bold text-xs">
                <Clock className="w-4 h-4 animate-spin shrink-0 text-amber-400" />
                <span>Recharge en cours de validation ({pendingRecharges.length})</span>
              </div>
              <p className="text-[11px] text-amber-200/90 leading-relaxed">
                Votre demande de recharge a bien été enregistrée. Le solde sera augmenté dès vérification de la transaction Mobile Money par le système souverain.
              </p>
              <div className="space-y-1.5 pt-1">
                {pendingRecharges.map(r => (
                  <div key={r.requestId} className="p-2.5 rounded-xl bg-black/40 border border-amber-500/20 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white light:text-[#171513] block">{r.amount.toLocaleString('fr-FR')} XOF</span>
                      <span className="text-[10px] text-gray-400">{r.method} • Réf: {r.reference || 'En attente'}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      En attente
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clarification : Crédit d'utilité publique */}
          <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 text-xs space-y-2">
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Lock className="w-4 h-4 shrink-0" />
              <h4 className="font-bold text-xs text-white light:text-gray-900 uppercase font-mono">
                Règles de Souveraineté du Crédit
              </h4>
            </div>
            <p className="text-[11px] text-gray-300 light:text-gray-600 leading-relaxed">
              Ce crédit prépayé sert <strong>strictement et uniquement</strong> à payer les services internes d'AfriSOS (rapports d'analyse, alertes SMS d'urgence, missions de secours et abonnements).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[10px] text-gray-400 light:text-gray-600 font-medium">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Paiement direct des prestations</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Séquestre automatique des missions</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>Traçabilité immuable (Grand Livre)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <X className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Aucun transfert P2P entre citoyens</span>
              </div>
            </div>
          </div>

          {/* Recent Activity from Ledger */}
          {historySub.visible && (
            <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-gray-900 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Derniers Mouvements</span>
                </span>
                {historySub.active && (
                  <button 
                    onClick={() => setActiveTab('history')}
                    className="text-[11px] text-[#D4AF37] font-bold hover:underline cursor-pointer"
                  >
                    Voir tout ({ledgerEntries.length > 0 ? ledgerEntries.length : legacyTransactions.length})
                  </button>
                )}
              </div>

              {!historySub.active ? (
                <p className="text-xs text-amber-300/80 italic text-center py-3 bg-amber-500/10 rounded-xl border border-amber-500/20">
                  L'historique des mouvements est temporairement indisponible.
                </p>
              ) : (
                <div className="space-y-2">
                  {ledgerEntries.length > 0 ? (
                    ledgerEntries.slice(0, 4).map((entry) => {
                      const isPositive = entry.type === 'TOPUP' || entry.type === 'REFUND';
                      return (
                        <div 
                          key={entry.id}
                          className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className={`p-2 rounded-xl ${
                              entry.type === 'TOPUP' ? 'bg-emerald-500/20 text-emerald-300' :
                              entry.type === 'REFUND' ? 'bg-blue-500/20 text-blue-300' :
                              entry.type === 'SERVICE_HOLD' ? 'bg-purple-500/20 text-purple-300' :
                              'bg-amber-500/20 text-amber-300'
                            }`}>
                              {isPositive ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                            <div>
                              <h4 className="font-bold text-xs text-white light:text-gray-900">
                                {entry.type === 'TOPUP' ? 'Recharge de Crédit' :
                                 entry.type === 'SERVICE_PAYMENT' ? 'Paiement de Prestation' :
                                 entry.type === 'SERVICE_HOLD' ? 'Réservation Séquestre' :
                                 entry.type === 'HOLD_RELEASED' ? 'Libération de Réserve' :
                                 'Remboursement de Crédit'}
                              </h4>
                              <p className="text-[10px] text-gray-400">
                                {new Date(entry.createdAt).toLocaleDateString('fr-FR')} • {entry.operatorReference || entry.relatedEntityId || 'Grand Livre'}
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className={`text-xs font-mono font-bold block ${
                              isPositive ? 'text-emerald-400' : 'text-[#D4AF37]'
                            }`}>
                              {isPositive ? '+' : '-'}{entry.amount.toLocaleString('fr-FR')} XOF
                            </span>
                            <span className="text-[9px] font-mono text-gray-400 uppercase">
                              {entry.status}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : legacyTransactions.length > 0 ? (
                    legacyTransactions.slice(0, 4).map((tx) => (
                      <div 
                        key={tx.id}
                        className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-xl ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                            {tx.type === 'DEPOSIT' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                          </div>
                          <div>
                            <h4 className="font-bold text-xs text-white light:text-gray-900">{tx.description}</h4>
                            <p className="text-[10px] text-gray-400">{new Date(tx.createdAt).toLocaleDateString('fr-FR')} • {tx.method}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-mono font-bold block ${tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
                            {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString('fr-FR')} XOF
                          </span>
                          <span className="text-[9px] font-mono text-gray-400 uppercase">{tx.status}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-gray-400 text-center py-4">Aucun mouvement comptable enregistré.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB CONTENT: RECHARGE (RECHARGER MON CRÉDIT) */}
      {activeTab === 'recharge' && (
        <form onSubmit={handleRechargeSubmit} className="p-4 sm:p-5 rounded-3xl bg-[#0A0A0A] light:bg-white border border-[#D4AF37]/50 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="text-xs font-black uppercase text-[#D4AF37] font-mono tracking-wider">
                Recharger mon Crédit AfriSOS
              </h3>
            </div>
            <span className="text-[10px] font-mono bg-[#D4AF37]/20 text-[#D4AF37] px-2.5 py-0.5 rounded-full border border-[#D4AF37]/30">
              Mobile Money
            </span>
          </div>

          {!rechargeSub.active && (
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Recharges temporairement indisponibles</span>
            </div>
          )}

          {rechargeFeedback && (
            <div className={`p-3.5 rounded-2xl text-xs space-y-1 ${
              rechargeFeedback.type === 'success' 
                ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300' 
                : 'bg-red-500/15 border border-red-500/40 text-red-300'
            }`}>
              <div className="flex items-center gap-2 font-bold">
                {rechargeFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                )}
                <span>{rechargeFeedback.message}</span>
              </div>
              {rechargeFeedback.ref && (
                <p className="text-[10px] font-mono pl-6 text-gray-300 light:text-[#57524D]">
                  Réf enregistrée : <strong>{rechargeFeedback.ref}</strong> (Statut : En attente de validation)
                </p>
              )}
            </div>
          )}

          <div className="space-y-4 text-xs">
            {/* Step 1 : Montant */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1.5 font-bold uppercase tracking-wider">
                1. Choisir ou saisir le montant (XOF)
              </label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {[1000, 2000, 5000, 10000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={!rechargeSub.active}
                    onClick={() => { setRechargeAmount(amt); setCustomRechargeAmount(''); }}
                    className={`py-2.5 rounded-xl font-mono font-bold text-xs transition-all min-h-[44px] ${
                      !rechargeSub.active
                        ? 'opacity-50 cursor-not-allowed bg-black/20 text-gray-500'
                        : rechargeAmount === amt && !customRechargeAmount 
                          ? 'bg-[#D4AF37] text-black shadow cursor-pointer' 
                          : 'bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 cursor-pointer'
                    }`}
                  >
                    {amt.toLocaleString('fr-FR')}
                  </button>
                ))}
              </div>
              <input
                type="number"
                disabled={!rechargeSub.active}
                placeholder="Autre montant libre (ex: 25000)"
                value={customRechargeAmount}
                onChange={(e) => setCustomRechargeAmount(e.target.value)}
                className="w-full p-3 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37] font-mono min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Step 2 : Moyen de paiement */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1.5 font-bold uppercase tracking-wider">
                2. Opérateur Mobile Money
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'WAVE', name: 'Wave' },
                  { id: 'ORANGE_MONEY', name: 'Orange Money' },
                  { id: 'MTN_MOMO', name: 'MTN MoMo' },
                  { id: 'MOOV_MONEY', name: 'Moov Money' },
                ].map((m) => {
                  const cfg = operatorConfigs[m.id as PaymentMethodType];
                  const isActive = cfg?.status === 'ACTIVE' && rechargeSub.active;
                  let statusBadge = null;
                  if (cfg?.status === 'INACTIVE') {
                    statusBadge = <span className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-red-500/20 text-red-400 light:bg-red-100 light:text-red-700">Inactif</span>;
                  } else if (cfg?.status === 'MAINTENANCE') {
                    statusBadge = <span className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-amber-500/20 text-amber-400 light:bg-amber-100 light:text-amber-700">Maintenance</span>;
                  } else if (cfg?.status === 'COMING_SOON') {
                    statusBadge = <span className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-sky-500/20 text-sky-400 light:bg-sky-100 light:text-sky-700">Bientôt</span>;
                  }

                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isActive}
                      onClick={() => setRechargeMethod(m.id as PaymentMethodType)}
                      className={`p-3 rounded-xl font-bold text-left transition-all flex items-center justify-between min-h-[44px] ${
                        !isActive 
                          ? 'opacity-50 cursor-not-allowed bg-black/20 light:bg-gray-100/60 border border-gray-800/40 text-gray-500'
                          : rechargeMethod === m.id 
                            ? 'bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37] cursor-pointer' 
                            : 'bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-gray-300 light:text-gray-700 hover:border-[#D4AF37]/50 cursor-pointer'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs">{m.name}</span>
                        {statusBadge}
                      </div>
                      {rechargeMethod === m.id && isActive && <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Consignes de dépôt opérateur */}
            <div className="p-3.5 rounded-2xl bg-[#18150E] light:bg-amber-50/60 border border-[#D4AF37]/30 text-amber-200/90 light:text-amber-900 text-[11px] leading-relaxed space-y-2">
              <strong className="block font-bold text-[#D4AF37] light:text-[#A98720]">
                Procédure de recharge officielle :
              </strong>
              <p>
                1. Effectuez votre dépôt de <strong>{(customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount).toLocaleString('fr-FR')} XOF</strong> via <strong>{selectedOperatorConfig?.name || rechargeMethod}</strong>.
              </p>

              <div className="p-2.5 rounded-xl bg-black/40 light:bg-white/80 border border-[#D4AF37]/20 font-mono text-[11px] space-y-0.5">
                <span className="text-gray-400 light:text-[#7A7269] block text-[9px] uppercase font-bold">
                  Numéro officiel AfriSOS :
                </span>
                {selectedOperatorConfig?.phoneNumber ? (
                  <span className="text-[#D4AF37] light:text-[#A98720] font-bold text-xs select-all block">
                    {selectedOperatorConfig.phoneNumber}
                  </span>
                ) : (
                  <span className="text-amber-400 light:text-amber-700 italic font-semibold block">
                    Non configuré — En attente d'attribution par le Fondateur
                  </span>
                )}
              </div>

              <p>
                2. Renseignez ci-dessous votre numéro de téléphone émetteur et la <strong>référence de transaction SMS</strong> reçue de votre opérateur pour valider la déclaration.
              </p>
            </div>

            {/* Step 3 : Numéro et Référence Opérateur */}
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1 font-bold uppercase tracking-wider">
                  3. Numéro de téléphone émetteur
                </label>
                <input
                  type="text"
                  required
                  disabled={!rechargeSub.active}
                  value={rechargePhone}
                  onChange={(e) => setRechargePhone(e.target.value)}
                  placeholder="+225 0700000000"
                  className="w-full p-3 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37] font-mono min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1 font-bold uppercase tracking-wider">
                  4. Référence SMS de transaction opérateur (Obligatoire)
                </label>
                <input
                  type="text"
                  required
                  disabled={!rechargeSub.active}
                  placeholder="Ex: CI240907.1234.A01234 ou TID..."
                  value={rechargeReference}
                  onChange={(e) => setRechargeReference(e.target.value)}
                  className="w-full p-3 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37] font-mono min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <span className="text-[10px] text-gray-500 mt-1 block">
                  Permet de certifier l'unicité de la recharge et d'éviter tout double crédit.
                </span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmittingTopup || !isSelectedMethodUsable || !rechargeSub.active}
            className={`w-full py-3.5 rounded-2xl font-extrabold text-xs shadow transition-all flex items-center justify-center gap-2 min-h-[44px] ${
              !rechargeSub.active
                ? 'bg-gray-800/80 text-gray-400 cursor-not-allowed border border-gray-700/60'
                : 'bg-[#D4AF37] text-black hover:bg-[#E6C75A] cursor-pointer'
            }`}
          >
            {!rechargeSub.active ? (
              <span>Recharges temporairement indisponibles</span>
            ) : isSubmittingTopup ? (
              <>
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                <span>Enregistrement dans Firestore...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" /> 
                <span>Transmettre la demande de recharge</span>
              </>
            )}
          </button>
          {!isSelectedMethodUsable && rechargeSub.active && (
            <p className="text-[10px] text-amber-400 light:text-amber-700 text-center font-semibold">
              {!selectedOperatorConfig?.phoneNumber 
                ? '⚠️ Aucun numéro officiel configuré pour cet opérateur. Veuillez sélectionner un autre opérateur avec numéro actif.'
                : '⚠️ Cet opérateur est temporairement indisponible (en maintenance ou désactivé).'}
            </p>
          )}
        </form>
      )}

      {/* 5. TAB CONTENT: CATALOG (BOUTIQUE SERVICES) */}
      {activeTab === 'catalog' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {selectedItemForCheckout ? (
            <div className="p-4 sm:p-5 rounded-3xl bg-[#0A0A0A] light:bg-white border border-[#D4AF37] shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[#D4AF37]" />
                  <h3 className="text-xs font-black uppercase text-[#D4AF37] font-mono tracking-wider">
                    {checkoutResult.status === 'idle' ? "Confirmer le règlement par crédit" : 
                     checkoutResult.status === 'success' ? "Prestation activée" : 
                     checkoutResult.status === 'failed' ? "Échec du débit" : "Règlement annulé"}
                  </h3>
                </div>
                {checkoutResult.status !== 'success' && checkoutResult.status !== 'failed' && (
                  <button 
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="p-1 rounded-full bg-gray-800 light:bg-gray-200 text-gray-400 hover:text-white light:hover:text-black min-h-[36px] min-w-[36px] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Confirmation Screen */}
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
                      <span className="text-gray-400 light:text-[#6B6661]">Prix de la prestation :</span>
                      <strong className="text-white light:text-gray-900 font-mono text-xs">{selectedItemForCheckout.price.toLocaleString('fr-FR')} XOF</strong>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400 light:text-[#6B6661]">Votre Crédit Disponible :</span>
                      <strong className="text-white light:text-gray-900 font-mono text-xs">{creditAccount.availableCredits.toLocaleString('fr-FR')} XOF</strong>
                    </div>

                    <div className="border-t border-gray-800/80 light:border-gray-200 my-1 pt-2 flex justify-between items-center text-xs">
                      <span className="font-bold text-gray-300 light:text-[#171513]">Crédit après règlement :</span>
                      <strong className={`font-mono text-sm font-black ${creditAccount.availableCredits >= selectedItemForCheckout.price ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}`}>
                        {(creditAccount.availableCredits - selectedItemForCheckout.price).toLocaleString('fr-FR')} XOF
                      </strong>
                    </div>
                  </div>

                  {creditAccount.availableCredits >= selectedItemForCheckout.price ? (
                    <div className="space-y-2 pt-2">
                      <button
                        onClick={handleConfirmPurchase}
                        disabled={checkoutIsLoading}
                        className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all disabled:opacity-50 min-h-[44px]"
                      >
                        {checkoutIsLoading ? (
                          <>
                            <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                            <span>Enregistrement dans le Grand Livre...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            <span>Payer via Crédit AfriSOS ({selectedItemForCheckout.price.toLocaleString('fr-FR')} XOF)</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setCheckoutResult({ status: 'cancelled' })}
                        disabled={checkoutIsLoading}
                        className="w-full py-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs transition-colors min-h-[40px] cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <div className="p-3.5 rounded-2xl bg-red-950/40 light:bg-red-50 border border-red-500/30 light:border-red-300 flex items-start gap-2.5 text-red-300 light:text-red-900 text-xs">
                        <AlertCircle className="w-4 h-4 shrink-0 text-red-400 light:text-red-600 mt-0.5" />
                        <div>
                          <strong className="block font-bold">Crédit disponible insuffisant</strong>
                          Il vous manque <span className="font-mono font-bold text-red-400 light:text-red-700">{(selectedItemForCheckout.price - creditAccount.availableCredits).toLocaleString('fr-FR')} XOF</span> pour activer cette prestation.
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
                          className="py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs text-center flex items-center justify-center gap-1.5 shadow min-h-[44px] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Recharger mon Crédit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItemForCheckout(null);
                            setCheckoutResult({ status: 'idle' });
                          }}
                          className="py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs text-center min-h-[44px] cursor-pointer"
                        >
                          Retour
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Success Screen */}
              {checkoutResult.status === 'success' && (
                <div className="space-y-4 py-2 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 light:bg-emerald-100 text-emerald-400 light:text-emerald-700 border border-emerald-500/40 light:border-emerald-300 flex items-center justify-center mx-auto mb-2">
                    <Check className="w-6 h-6 stroke-[3]" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-emerald-400 light:text-emerald-700">Prestation Réglée avec Succès</h4>
                    <p className="text-xs text-gray-300 light:text-gray-600">
                      Le débit a été certifié dans le Grand Livre souverain AfriSOS.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 text-left space-y-2 text-xs font-mono">
                    <div className="flex justify-between border-b border-gray-800/50 light:border-gray-200 pb-1.5">
                      <span className="text-gray-400 light:text-gray-600">Service :</span>
                      <span className="text-white light:text-[#171513] font-bold">{selectedItemForCheckout.name}</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-800/50 light:border-gray-200 pb-1.5">
                      <span className="text-gray-400 light:text-gray-600">Montant décrémenté :</span>
                      <span className="text-[#D4AF37] light:text-[#8C7322] font-bold">{selectedItemForCheckout.price.toLocaleString('fr-FR')} XOF</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-800/50 light:border-gray-200 pb-1.5">
                      <span className="text-gray-400 light:text-gray-600">Référence Ledger :</span>
                      <span className="text-gray-300 light:text-[#171513] font-semibold">{checkoutResult.txId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 light:text-gray-600">Nouveau Crédit Disponible :</span>
                      <span className="text-emerald-400 light:text-emerald-700 font-bold">{checkoutResult.newBalance?.toLocaleString('fr-FR')} XOF</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="w-full py-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-white light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs transition-colors min-h-[44px] cursor-pointer"
                  >
                    Fermer & Retour à la boutique
                  </button>
                </div>
              )}

              {/* Failed Screen */}
              {checkoutResult.status === 'failed' && (
                <div className="space-y-4 py-2 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-red-500/20 light:bg-red-100 text-red-400 light:text-red-700 border border-red-500/40 light:border-red-300 flex items-center justify-center mx-auto mb-2">
                    <X className="w-6 h-6 stroke-[3]" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-red-400 light:text-red-700">Échec du règlement</h4>
                    <p className="text-xs text-red-300 light:text-red-800 leading-relaxed">
                      {checkoutResult.error || "Impossible d'imputer le débit sur votre compte de crédit."}
                    </p>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        setCheckoutIdempotencyKey(`idemp_${Date.now()}_${Math.floor(Math.random() * 100000)}`);
                        setCheckoutResult({ status: 'idle' });
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs min-h-[44px] cursor-pointer"
                    >
                      Réessayer
                    </button>
                    <button
                      onClick={() => {
                        setSelectedItemForCheckout(null);
                        setCheckoutResult({ status: 'idle' });
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs min-h-[44px] cursor-pointer"
                    >
                      Boutique
                    </button>
                  </div>
                </div>
              )}

              {/* Cancelled Screen */}
              {checkoutResult.status === 'cancelled' && (
                <div className="space-y-4 py-4 text-center animate-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-amber-500/20 light:bg-amber-100 text-amber-400 light:text-amber-700 border border-amber-500/40 light:border-amber-300 flex items-center justify-center mx-auto mb-2">
                    <AlertCircle className="w-6 h-6" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-black text-amber-300 light:text-amber-800">Règlement annulé</h4>
                    <p className="text-xs text-gray-400 light:text-gray-600">
                      Vous avez annulé la procédure. Aucun crédit n'a été prélevé de votre compte.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedItemForCheckout(null);
                      setCheckoutResult({ status: 'idle' });
                    }}
                    className="w-full py-2.5 rounded-xl bg-gray-800 light:bg-[#F3EFE6] text-white light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs min-h-[44px] cursor-pointer"
                  >
                    Retour aux prestations
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-3xl bg-gradient-to-r from-[#1A160A] to-[#0E0E0E] border border-[#D4AF37]/30 text-xs flex justify-between items-center">
                <div className="space-y-0.5">
                  <h4 className="font-serif font-black text-xs uppercase text-[#D4AF37] tracking-wider">
                    Catalogue Officiel des Services
                  </h4>
                  <p className="text-[10px] text-gray-400">Règlement direct via votre Crédit AfriSOS</p>
                </div>
                <ShoppingCart className="w-5 h-5 text-[#D4AF37]/60" />
              </div>

              {/* Listing of Catalog Items */}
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
                          : 'bg-[#0A0A0A] light:bg-white border-gray-800 light:border-gray-200 hover:border-[#D4AF37]/40'
                      }`}
                    >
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
                            {item.price.toLocaleString('fr-FR')} XOF
                          </span>
                        </div>

                        {isActive ? (
                          <div className="py-1.5 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold text-[10px] flex items-center gap-1 font-mono uppercase min-h-[36px]">
                            <Check className="w-3.5 h-3.5" />
                            <span>Actif / Inclus</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              const key = `idemp_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
                              setSelectedItemForCheckout(item);
                              setCheckoutIdempotencyKey(key);
                              setCheckoutResult({ status: 'idle' });
                            }}
                            className="py-2 px-3.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-[10px] hover:bg-[#E6C75A] active:scale-95 transition-all shadow-md flex items-center gap-1 min-h-[44px]"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Payer via Crédit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subscriptions Portal Link */}
              <div className="p-3.5 rounded-2xl bg-[#1A1A1A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5DFD5] text-center space-y-2">
                <p className="text-[10px] text-gray-400 light:text-[#57524D]">
                  Consulter la matrice comparative complète des forfaits citoyens et professionnels.
                </p>
                <button
                  onClick={onOpenPlans}
                  className="py-2 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 light:bg-[#F3EFE6] light:hover:bg-[#EAE5D9] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] font-bold text-[10px] transition-colors inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C7322]" />
                  <span>Portail Comparatif des Forfaits</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. TAB CONTENT: HISTORY (GRAND LIVRE DU CRÉDIT) */}
      {activeTab === 'history' && historySub.visible && (
        <div className="p-4 sm:p-5 rounded-3xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
            <div>
              <h3 className="text-xs font-serif font-black uppercase tracking-wider text-white light:text-gray-900">
                Grand Livre Comptable
              </h3>
              <p className="text-[10px] text-gray-400">Historique officiel des mouvements de crédit prépayé</p>
            </div>
            <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/15 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
              {ledgerEntries.length > 0 ? `${ledgerEntries.length} écritures` : `${legacyTransactions.length} entrées`}
            </span>
          </div>

          {!historySub.active ? (
            <p className="text-xs text-amber-300/80 italic text-center py-6 bg-amber-500/10 rounded-2xl border border-amber-500/20">
              L'historique des mouvements est temporairement indisponible.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ledgerEntries.length > 0 ? (
                ledgerEntries.map((entry) => {
                  const isPositive = entry.type === 'TOPUP' || entry.type === 'REFUND';
                  return (
                    <div 
                      key={entry.id}
                      className="p-3.5 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-xl ${
                          entry.type === 'TOPUP' ? 'bg-emerald-500/20 text-emerald-300' :
                          entry.type === 'REFUND' ? 'bg-blue-500/20 text-blue-300' :
                          entry.type === 'SERVICE_HOLD' ? 'bg-purple-500/20 text-purple-300' :
                          'bg-amber-500/20 text-amber-300'
                        }`}>
                          {isPositive ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div>
                          <h4 className="font-bold text-xs text-white light:text-gray-900">
                            {entry.type === 'TOPUP' ? 'Recharge de Crédit Prépayé' :
                             entry.type === 'SERVICE_PAYMENT' ? 'Paiement de Prestation Interne' :
                             entry.type === 'SERVICE_HOLD' ? 'Réservation Séquestre Mission' :
                             entry.type === 'HOLD_RELEASED' ? 'Libération de Réserve Séquestre' :
                             'Remboursement de Crédit'}
                          </h4>
                          <p className="text-[10px] text-gray-400">
                            {new Date(entry.createdAt).toLocaleString('fr-FR')} • Réf: {entry.operatorReference || entry.relatedEntityId || entry.id}
                          </p>
                          {entry.validatedBy && (
                            <p className="text-[9px] text-gray-500">
                              Validé par : {entry.validatedBy}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <span className={`text-xs font-mono font-bold block ${
                          isPositive ? 'text-emerald-400' : 'text-[#D4AF37]'
                        }`}>
                          {isPositive ? '+' : '-'}{entry.amount.toLocaleString('fr-FR')} XOF
                        </span>
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${
                          entry.status === 'VALIDATED' ? 'bg-emerald-500/10 text-emerald-400' :
                          entry.status === 'REJECTED' ? 'bg-red-500/10 text-red-400' :
                          'bg-amber-500/10 text-amber-300'
                        }`}>
                          {entry.status === 'VALIDATED' ? 'Validée' : entry.status === 'REJECTED' ? 'Rejetée' : 'En attente'}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : legacyTransactions.length > 0 ? (
                legacyTransactions.map((tx) => (
                  <div 
                    key={tx.id}
                    className="p-3.5 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`p-2 rounded-xl ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                        {tx.type === 'DEPOSIT' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-xs text-white light:text-gray-900">{tx.description}</h4>
                        <p className="text-[10px] text-gray-400">{new Date(tx.createdAt).toLocaleString('fr-FR')} • {tx.method} • Réf: {tx.reference || 'N/A'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`text-xs font-mono font-bold block ${tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
                        {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toLocaleString('fr-FR')} XOF
                      </span>
                      <span className="text-[9px] font-mono text-gray-400 uppercase">{tx.status}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-gray-400 text-center py-6">Aucune écriture comptable dans le Grand Livre.</p>
              )}
            </div>
          )}
        </div>
      )}

    </PageContainer>
  );
};
