import React, { useState, useEffect, useId } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, 
  ShieldCheck, AlertCircle, Plus, Send, CheckCircle2, X, Clock,
  ShoppingCart, RefreshCw, FileText, Lock, Upload, Image as ImageIcon,
  CheckCircle, AlertTriangle, HelpCircle
} from 'lucide-react';
import { 
  subscribeToCreditAccount,
  subscribeToCreditHistory,
  subscribeToTopupRequests,
  subscribeToPurchasedServices,
  createTopupRequestInFirestore,
  getCatalogItems,
  purchaseServiceWithWallet,
  purchasePlanWithWallet,
  isServiceActive,
  subscribeToWalletConfig,
  DEFAULT_WALLET_CONFIG
} from '../../services/walletService';
import { 
  PaymentMethodType, 
  AfriSOSCreditAccount, 
  CreditLedgerEntry, 
  ServiceCatalogItem,
  CreditTopupRequest,
  PurchasedService,
  WalletAppConfig
} from '../../types';
import { 
  getPaymentMethodsConfig, 
  subscribePaymentMethods, 
  PaymentMethodConfig, 
  PaymentMethodId 
} from '../../services/businessService';
import { MediaUploadService } from '../../services/MediaUploadService';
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

const getNowLocalDateTime = () => {
  const d = new Date();
  const pad = (n: number) => n < 10 ? '0' + n : n;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const getMinLocalDateTime = () => {
  const d = new Date(Date.now() - 72 * 3600 * 1000);
  const pad = (n: number) => n < 10 ? '0' + n : n;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const WalletView: React.FC<WalletViewProps> = ({ 
  userId, 
  userName, 
  onBack 
}) => {
  // Wallet Sub-Feature Hooks
  const balanceSub = useSubFeature('wallet_balance');
  const rechargeSub = useSubFeature('wallet_recharge');
  const historySub = useSubFeature('wallet_history');

  const [creditAccount, setCreditAccount] = useState<AfriSOSCreditAccount>({
    userId, availableCredits: 0, heldCredits: 0, currency: 'XOF', updatedAt: ''
  });
  const [walletConfig, setWalletConfig] = useState<WalletAppConfig>(DEFAULT_WALLET_CONFIG);
  const [ledgerEntries, setLedgerEntries] = useState<CreditLedgerEntry[]>([]);
  const [topupRequests, setTopupRequests] = useState<CreditTopupRequest[]>([]);
  const [purchasedServices, setPurchasedServices] = useState<PurchasedService[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<'overview' | 'recharge' | 'catalog' | 'history'>('overview');

  // Checkout state
  const [selectedItemForCheckout, setSelectedItemForCheckout] = useState<ServiceCatalogItem | null>(null);
  const [checkoutIsLoading, setCheckoutIsLoading] = useState<boolean>(false);
  const [checkoutResult, setCheckoutResult] = useState<{
    status: 'idle' | 'success' | 'failed' | 'cancelled';
    error?: string;
    newBalance?: number;
  }>({ status: 'idle' });

  // Recharge form state
  const [rechargeAmount, setRechargeAmount] = useState<number>(5000);
  const [customRechargeAmount, setCustomRechargeAmount] = useState<string>('');
  const [rechargeMethod, setRechargeMethod] = useState<PaymentMethodType>('WAVE');
  const [rechargePhone, setRechargePhone] = useState('+225 ');
  const [rechargeAccountName, setRechargeAccountName] = useState('');
  const [transferTimestamp, setTransferTimestamp] = useState<string>(getNowLocalDateTime());
  const [rechargeReference, setRechargeReference] = useState('');
  const [proofMediaUrl, setProofMediaUrl] = useState('');
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [proofUploadProgress, setProofUploadProgress] = useState(0);
  const [isSubmittingTopup, setIsSubmittingTopup] = useState(false);
  const [rechargeFeedback, setRechargeFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    topupId?: string;
  } | null>(null);

  const [paymentConfigs, setPaymentConfigs] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(getPaymentMethodsConfig());
  const fileInputId = useId();

  useEffect(() => {
    const unsubConfig = subscribeToWalletConfig(setWalletConfig);
    return () => unsubConfig();
  }, []);

  useEffect(() => {
    if (!userId) return;

    const unsubAccount = subscribeToCreditAccount(userId, setCreditAccount);
    const unsubHistory = subscribeToCreditHistory(userId, setLedgerEntries);
    const unsubTopups = subscribeToTopupRequests(userId, setTopupRequests);
    const unsubServices = subscribeToPurchasedServices(userId, (services) => {
      setPurchasedServices(services);
      setIsLoading(false);
    });

    const unsubPayments = subscribePaymentMethods(setPaymentConfigs);

    return () => {
      unsubAccount();
      unsubHistory();
      unsubTopups();
      unsubServices();
      unsubPayments();
    };
  }, [userId]);

  const operatorConfigs: Partial<Record<PaymentMethodType, PaymentMethodConfig>> = {
    WAVE: paymentConfigs.wave,
    ORANGE_MONEY: paymentConfigs.orange_money,
    MTN_MOMO: paymentConfigs.mtn_momo,
    MOOV_MONEY: paymentConfigs.moov_money
  };
  const selectedOperatorConfig = operatorConfigs[rechargeMethod];
  const isSelectedMethodUsable = selectedOperatorConfig?.status === 'ACTIVE' && !!selectedOperatorConfig?.phoneNumber;

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRechargeFeedback(null);
    setIsUploadingProof(true);
    setProofUploadProgress(10);

    try {
      const res = await MediaUploadService.uploadFile(
        file,
        'wallet/proofs',
        (_status, percent) => {
          setProofUploadProgress(percent);
        }
      );

      if (res.success && res.mediaUrl) {
        setProofMediaUrl(res.mediaUrl);
      } else {
        setRechargeFeedback({
          type: 'error',
          message: res.error || "Échec du téléversement de la capture d'écran."
        });
      }
    } catch (err: any) {
      setRechargeFeedback({
        type: 'error',
        message: err?.message || "Erreur réseau lors du téléversement."
      });
    } finally {
      setIsUploadingProof(false);
    }
  };

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRechargeFeedback(null);

    const finalAmount = customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount;
    if (!finalAmount || isNaN(finalAmount) || finalAmount < walletConfig.minTopupAmount) {
      setRechargeFeedback({
        type: 'error',
        message: `Le montant minimum de recharge est de ${walletConfig.minTopupAmount.toLocaleString('fr-FR')} XOF.`
      });
      return;
    }

    if (finalAmount > walletConfig.maxTopupAmount) {
      setRechargeFeedback({
        type: 'error',
        message: `Le montant maximum autorisé par demande est de ${walletConfig.maxTopupAmount.toLocaleString('fr-FR')} XOF.`
      });
      return;
    }

    const cleanPhone = rechargePhone.trim();
    if (!cleanPhone || cleanPhone.length < 8) {
      setRechargeFeedback({ type: 'error', message: 'Numéro de téléphone émetteur Mobile Money invalide.' });
      return;
    }

    const cleanAccountName = rechargeAccountName.trim();
    if (!cleanAccountName || cleanAccountName.length < 2) {
      setRechargeFeedback({ type: 'error', message: 'Le nom affiché sur le compte Mobile Money est obligatoire.' });
      return;
    }

    if (!transferTimestamp) {
      setRechargeFeedback({ type: 'error', message: 'Veuillez renseigner la date et heure précises du transfert.' });
      return;
    }

    const transferDate = new Date(transferTimestamp);
    if (isNaN(transferDate.getTime())) {
      setRechargeFeedback({ type: 'error', message: 'Format de date/heure invalide.' });
      return;
    }

    const now = Date.now();
    if (transferDate.getTime() > now + 5 * 60 * 1000) {
      setRechargeFeedback({ type: 'error', message: 'La date du transfert ne peut pas être dans le futur.' });
      return;
    }

    if (now - transferDate.getTime() > 72 * 3600 * 1000) {
      setRechargeFeedback({ type: 'error', message: 'La transaction date de plus de 72 heures. Veuillez contacter le support.' });
      return;
    }

    const cleanRef = rechargeReference.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanRef || cleanRef.length < 3) {
      setRechargeFeedback({ type: 'error', message: 'Référence SMS de transaction obligatoire.' });
      return;
    }

    if (!proofMediaUrl) {
      setRechargeFeedback({ type: 'error', message: "La capture d'écran du reçu ou SMS de transfert est obligatoire." });
      return;
    }

    setIsSubmittingTopup(true);
    try {
      const res = await createTopupRequestInFirestore(
        userId,
        finalAmount,
        rechargeMethod,
        cleanPhone,
        cleanRef,
        userName,
        cleanAccountName,
        transferDate.toISOString(),
        proofMediaUrl
      );

      if (res.success) {
        setRechargeFeedback({
          type: 'success',
          message: 'Demande de recharge soumise avec succès. Votre solde sera crédité après validation souveraine du Fondateur.',
          topupId: res.topupId
        });
        setRechargeReference('');
        setProofMediaUrl('');
        setCustomRechargeAmount('');
      } else {
        setRechargeFeedback({ type: 'error', message: res.error || 'Erreur lors de la soumission.' });
      }
    } catch (err: any) {
      setRechargeFeedback({ type: 'error', message: err.message || 'Erreur réseau.' });
    } finally {
      setIsSubmittingTopup(false);
    }
  };

  const handleConfirmPurchase = async () => {
    if (!selectedItemForCheckout) return;
    setCheckoutIsLoading(true);

    const idempotencyKey = `pur_${userId}_${selectedItemForCheckout.id}_${Date.now()}`;
    let res;

    // Check if it's a plan subscription
    if (['PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'].includes(selectedItemForCheckout.id)) {
      res = await purchasePlanWithWallet(userId, selectedItemForCheckout.id, 'monthly', idempotencyKey);
    } else {
      res = await purchaseServiceWithWallet(userId, selectedItemForCheckout.id, idempotencyKey);
    }
    
    setCheckoutIsLoading(false);
    if (res.success) {
      setCheckoutResult({ status: 'success', newBalance: res.newBalance });
    } else {
      setCheckoutResult({ status: 'failed', error: res.error });
    }
  };

  const pendingRecharges = topupRequests.filter(r => r.status === 'PENDING');

  return (
    <PageContainer restoreScrollKey="wallet" safeAreaBottom={true}>
      {onBack && (
        <div className="flex items-center gap-2 pb-3">
          <AndroidBackButton onClick={onBack} label="Retour" />
        </div>
      )}
      
      {/* HERO CARD */}
      <div className="p-5 rounded-3xl bg-[#0E0E0E] border border-[#D4AF37]/40 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37]">
              <WalletIcon className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-black text-white">Mon Crédit AfriSOS</h2>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            FIRESTORE LIVE
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-black/40 border border-[#D4AF37]/30 space-y-1">
          <span className="text-[10px] uppercase font-mono font-bold text-gray-400 block">Crédit Disponible</span>
          <div className="flex items-baseline gap-2">
            <h1 className="text-4xl font-serif font-black text-[#D4AF37] tracking-tight">
              {balanceSub.active ? creditAccount.availableCredits.toLocaleString('fr-FR') : '••••'}
            </h1>
            <span className="text-sm font-black text-white font-mono">XOF</span>
          </div>
        </div>

        <div className={`grid gap-2 ${rechargeSub.visible ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {rechargeSub.visible && (
            <button
              onClick={() => setActiveTab('recharge')}
              className="py-3 px-3.5 rounded-2xl bg-[#D4AF37] text-black font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" /> <span>Recharger</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('catalog')}
            className="py-3 px-3.5 rounded-2xl bg-white/5 border border-gray-800 text-white font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
          >
            <ShoppingCart className="w-4 h-4 text-[#D4AF37]" /> <span>Boutique</span>
          </button>
        </div>
      </div>

      {/* TABS */}
      <div className="flex p-1 rounded-2xl bg-black border border-gray-800 text-xs gap-1 mt-4">
        {(['overview', 'recharge', 'catalog', 'history'] as const).map(tab => {
          if (tab === 'recharge' && !rechargeSub.visible) return null;
          if (tab === 'history' && !historySub.visible) return null;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 rounded-xl font-bold transition-all ${activeTab === tab ? 'bg-[#D4AF37] text-black' : 'text-gray-400'}`}
            >
              {tab === 'overview' ? 'Aperçu' : tab === 'recharge' ? 'Recharger' : tab === 'catalog' ? 'Boutique' : 'Historique'}
            </button>
          );
        })}
      </div>

      <div className="mt-4 pb-6">
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {pendingRecharges.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Recharge(s) en cours ({pendingRecharges.length})</span>
                  </div>
                  <button onClick={() => setActiveTab('history')} className="text-[10px] text-[#D4AF37] underline">
                    Voir détails
                  </button>
                </div>
                {pendingRecharges.map(r => (
                  <div key={r.id} className="text-[11px] p-2 rounded-xl bg-black/40 border border-amber-500/20 flex justify-between items-center">
                    <span>{r.amount.toLocaleString('fr-FR')} XOF via {r.method.replace('_', ' ')}</span>
                    <span className="font-mono text-[9px] text-amber-400">Réf: {r.operatorReference}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-white/5 border border-gray-800 space-y-2">
              <div className="flex items-center gap-2 text-[#D4AF37]">
                <Lock className="w-4 h-4" />
                <h4 className="font-bold text-[10px] uppercase font-mono">Sécurité du Crédit</h4>
              </div>
              <p className="text-[11px] text-gray-400">Ce crédit est souverain et réservé aux services internes AfriSOS. Traçabilité complète dans le Grand Livre.</p>
            </div>

            <div className="space-y-3">
              <h3 className="text-[10px] font-black uppercase text-gray-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Derniers Mouvements
              </h3>
              {ledgerEntries.slice(0, 3).map(entry => (
                <div key={entry.id} className="p-3 rounded-xl bg-white/5 border border-gray-800 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold">{entry.type}</div>
                    <div className="text-[10px] text-gray-500">{new Date(entry.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className={`font-mono font-black ${entry.type === 'TOPUP' ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
                    {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                  </div>
                </div>
              ))}
              {ledgerEntries.length === 0 && <p className="text-center text-gray-600 text-[11px] italic">Aucun mouvement.</p>}
            </div>
          </div>
        )}

        {activeTab === 'recharge' && (
          <form onSubmit={handleRechargeSubmit} className="p-5 rounded-3xl bg-black border border-[#D4AF37]/40 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Recharger mon Crédit AfriSOS
              </h3>
              <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                Min. {walletConfig.minTopupAmount.toLocaleString('fr-FR')} XOF
              </span>
            </div>
            
            {rechargeFeedback && (
              <div className={`p-3.5 rounded-2xl text-xs flex items-start gap-2.5 ${rechargeFeedback.type === 'success' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-red-500/15 text-red-300 border border-red-500/30'}`}>
                {rechargeFeedback.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                <div>{rechargeFeedback.message}</div>
              </div>
            )}

            <div className="space-y-4">
              {/* 1. MONTANT */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[10px] text-gray-400 uppercase font-mono font-bold">1. Montants rapides proposés (XOF)</label>
                  <span className="text-[9px] font-mono text-gray-500">
                    Max : {walletConfig.maxTopupAmount.toLocaleString('fr-FR')} XOF
                  </span>
                </div>

                {/* Boutons rapides : 1 000, 2 000, 5 000, 10 000 XOF */}
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {(walletConfig.quickTopupAmounts && walletConfig.quickTopupAmounts.length > 0 
                    ? walletConfig.quickTopupAmounts 
                    : [1000, 2000, 5000, 10000]).map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => { setRechargeAmount(amt); setCustomRechargeAmount(''); }}
                      className={`py-2.5 rounded-xl font-mono text-xs font-bold border transition-all ${rechargeAmount === amt && !customRechargeAmount ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow' : 'bg-white/5 text-gray-300 border-gray-800 hover:border-gray-700'}`}
                    >
                      {amt.toLocaleString('fr-FR')}
                    </button>
                  ))}
                </div>

                {/* Champ Autre Montant libre */}
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1 font-mono">Ou saisissez un autre montant libre :</label>
                  <div className="relative">
                    <input
                      type="number"
                      min={walletConfig.minTopupAmount}
                      max={walletConfig.maxTopupAmount}
                      placeholder={`Autre montant (min ${walletConfig.minTopupAmount.toLocaleString('fr-FR')} XOF)`}
                      value={customRechargeAmount}
                      onChange={e => {
                        setCustomRechargeAmount(e.target.value);
                        if (e.target.value) setRechargeAmount(Number(e.target.value));
                      }}
                      className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs font-mono focus:border-[#D4AF37] outline-none"
                    />
                    <span className="absolute right-3.5 top-3 text-[10px] font-mono text-gray-500 font-bold">XOF</span>
                  </div>
                  <span className="text-[9px] text-gray-500 font-mono mt-1 block">
                    Montant minimum requis : {walletConfig.minTopupAmount.toLocaleString('fr-FR')} XOF • Maximum : {walletConfig.maxTopupAmount.toLocaleString('fr-FR')} XOF
                  </span>
                </div>
              </div>

              {/* 2. OPERATEUR */}
              <div>
                <label className="block text-[10px] text-gray-400 mb-2 uppercase font-mono font-bold">2. Réseau Mobile Money</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY'] as const).map(op => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setRechargeMethod(op)}
                      className={`py-2.5 px-3 rounded-xl text-[11px] font-bold border text-left transition-all ${rechargeMethod === op ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]' : 'bg-white/5 text-gray-400 border-gray-800'}`}
                    >
                      {op.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* CONSIGNES DE TRANSFERT */}
              {selectedOperatorConfig?.phoneNumber && (
                <div className="p-3.5 rounded-2xl bg-[#16140E] border border-[#D4AF37]/30 text-xs space-y-1">
                  <div className="text-[10px] text-gray-400 font-mono">Consigne de transfert :</div>
                  <div className="text-amber-200">
                    Transférez exactement <strong className="text-white font-mono font-black">{(customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount).toLocaleString('fr-FR')} XOF</strong> vers le numéro officiel :
                  </div>
                  <div className="text-sm font-black text-[#D4AF37] font-mono select-all bg-black/40 p-2 rounded-lg border border-[#D4AF37]/20 flex items-center justify-between">
                    <span>{selectedOperatorConfig.phoneNumber}</span>
                    <span className="text-[9px] text-gray-400 font-normal">Titulaire : AfriSOS Trésorerie</span>
                  </div>
                </div>
              )}

              {/* 3. NUMERO EMETTEUR & NOM TITULAIRE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold">3. Numéro émetteur</label>
                  <input
                    type="tel"
                    required
                    placeholder="+225 07..."
                    value={rechargePhone}
                    onChange={e => setRechargePhone(e.target.value)}
                    className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[#D4AF37] outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold">4. Nom sur le compte Mobile Money</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Kouamé Jean"
                    value={rechargeAccountName}
                    onChange={e => setRechargeAccountName(e.target.value)}
                    className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[#D4AF37] outline-none"
                  />
                </div>
              </div>

              {/* 5. DATE ET HEURE DU TRANSFERT */}
              <div>
                <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold">5. Date et heure précises du transfert</label>
                <input
                  type="datetime-local"
                  required
                  min={getMinLocalDateTime()}
                  max={getNowLocalDateTime()}
                  value={transferTimestamp}
                  onChange={e => setTransferTimestamp(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[#D4AF37] outline-none font-mono"
                />
                <span className="text-[9px] text-gray-500 font-mono mt-1 block">La transaction doit dater de moins de 72 heures.</span>
              </div>

              {/* 6. REFERENCE SMS DE TRANSACTION */}
              <div>
                <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold">6. Référence de transaction (SMS / Reçu)</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: CI230987.1234.A01928"
                  value={rechargeReference}
                  onChange={e => setRechargeReference(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[#D4AF37] outline-none font-mono uppercase tracking-wider"
                />
              </div>

              {/* 7. CAPTURE D'ECRAN OBLIGATOIRE */}
              <div>
                <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold flex items-center justify-between">
                  <span>7. Capture d'écran du reçu (Obligatoire)</span>
                  {proofMediaUrl && <span className="text-emerald-400 font-normal">Reçu prêt ✓</span>}
                </label>

                {proofMediaUrl ? (
                  <div className="relative p-2 rounded-2xl bg-white/5 border border-emerald-500/40 flex items-center gap-3">
                    <img src={proofMediaUrl} alt="Preuve" className="w-14 h-14 object-cover rounded-xl border border-gray-800" />
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="text-emerald-400 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Reçu téléversé avec succès
                      </div>
                      <div className="text-[10px] text-gray-400 truncate">{proofMediaUrl}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProofMediaUrl('')}
                      className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      id={fileInputId}
                      type="file"
                      accept="image/*"
                      required
                      onChange={handleScreenshotUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor={fileInputId}
                      className="w-full p-4 rounded-2xl bg-white/5 border border-dashed border-gray-700 hover:border-[#D4AF37] flex flex-col items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                    >
                      <Upload className="w-5 h-5 text-[#D4AF37]" />
                      <span className="text-xs font-bold text-gray-300">
                        {isUploadingProof ? `Téléversement en cours... ${proofUploadProgress}%` : "Sélectionner la capture d'écran (Photo/Reçu)"}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">Format JPG, PNG, WEBP max 10 Mo</span>
                    </label>
                  </div>
                )}
              </div>

              {/* SOUMISSION */}
              <button
                type="submit"
                disabled={isSubmittingTopup || isUploadingProof || !proofMediaUrl}
                className="w-full py-4 rounded-2xl bg-[#D4AF37] text-black font-black text-xs active:scale-95 transition-all shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmittingTopup ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Traitement sécurisé...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Soumettre ma recharge
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'catalog' && (
          <div className="space-y-4">
            {selectedItemForCheckout ? (
              <div className="p-5 rounded-3xl bg-black border border-[#D4AF37] space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-black uppercase text-[#D4AF37]">Confirmation d'achat</h3>
                  <button onClick={() => setSelectedItemForCheckout(null)} className="text-gray-500"><X className="w-5 h-5"/></button>
                </div>
                
                {checkoutResult.status === 'idle' ? (
                  <>
                    <div className="p-4 rounded-2xl bg-white/5 border border-gray-800 space-y-1">
                      <div className="text-lg font-serif font-black">{selectedItemForCheckout.name}</div>
                      <div className="text-xs text-[#D4AF37] font-mono">{selectedItemForCheckout.price.toLocaleString()} XOF</div>
                    </div>
                    <button
                      onClick={handleConfirmPurchase}
                      disabled={checkoutIsLoading}
                      className="w-full py-3.5 rounded-2xl bg-[#D4AF37] text-black font-black text-xs shadow-lg active:scale-95"
                    >
                      {checkoutIsLoading ? 'Traitement sécurisé...' : 'Confirmer le débit'}
                    </button>
                  </>
                ) : (
                  <div className="py-6 text-center space-y-3">
                    {checkoutResult.status === 'success' ? (
                      <>
                        <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                        <div className="text-sm font-bold">Prestation activée !</div>
                        <button onClick={() => setSelectedItemForCheckout(null)} className="text-xs text-[#D4AF37] font-bold">Retour à la boutique</button>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
                        <div className="text-sm font-bold text-red-400">{checkoutResult.error || "Échec de l'achat."}</div>
                        <button onClick={() => setCheckoutResult({ status: 'idle' })} className="text-xs text-gray-500">Réessayer</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-3">
                {getCatalogItems().map(item => {
                  const active = isServiceActive(userId, item.id, purchasedServices);
                  return (
                    <div key={item.id} className="p-4 rounded-2xl bg-white/5 border border-gray-800 flex justify-between items-center group hover:border-[#D4AF37]/50 transition-colors">
                      <div className="space-y-1">
                        <div className="text-xs font-black">{item.name}</div>
                        <div className="text-[10px] text-gray-500 line-clamp-1">{item.description}</div>
                        <div className="text-[10px] font-mono text-[#D4AF37]">{item.price.toLocaleString()} XOF</div>
                      </div>
                      {active ? (
                        <span className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">ACTIF</span>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedItemForCheckout(item);
                            setCheckoutResult({ status: 'idle' });
                          }}
                          className="p-2.5 rounded-xl bg-[#D4AF37] text-black active:scale-90 transition-transform"
                        >
                          <ShoppingCart className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            {/* DEMANDES DE RECHARGE CITOYEN */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center justify-between">
                <span>Mes Demandes de Recharge</span>
                <span className="text-[10px] font-mono text-gray-500 font-normal">Total: {topupRequests.length}</span>
              </h3>

              {topupRequests.map(r => (
                <div key={r.id} className="p-4 rounded-2xl bg-black border border-gray-800 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                        r.status === 'VALIDATED' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' :
                        r.status === 'REJECTED' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' :
                        'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      }`}>
                        {r.status === 'VALIDATED' ? '✓ VALIDÉE' : r.status === 'REJECTED' ? '✗ REFUSÉE' : '⏳ EN ATTENTE'}
                      </span>
                      <span className="text-xs font-bold text-white">{r.method.replace('_', ' ')}</span>
                    </div>
                    <span className="font-mono font-black text-sm text-[#D4AF37]">
                      +{r.amount.toLocaleString('fr-FR')} XOF
                    </span>
                  </div>

                  <div className="text-[10px] text-gray-400 grid grid-cols-2 gap-1 font-mono">
                    <div>Réf: <span className="text-white font-bold">{r.operatorReference}</span></div>
                    <div className="text-right">{new Date(r.createdAt).toLocaleString('fr-FR')}</div>
                  </div>

                  {r.status === 'REJECTED' && r.rejectionReason && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] space-y-0.5">
                      <div className="font-bold text-[10px] uppercase font-mono text-rose-400">Motif du refus par le Fondateur :</div>
                      <div>{r.rejectionReason}</div>
                    </div>
                  )}

                  {r.status === 'VALIDATED' && (
                    <div className="text-[10px] text-emerald-400 font-mono">
                      Crédité sur votre compte le {r.validatedAt ? new Date(r.validatedAt).toLocaleString('fr-FR') : 'récemment'}.
                    </div>
                  )}
                </div>
              ))}

              {topupRequests.length === 0 && (
                <p className="text-center text-gray-600 text-[11px] py-4">Aucune demande de recharge effectuée.</p>
              )}
            </div>

            {/* GRAND LIVRE COMPTABLE */}
            <div className="space-y-2.5 pt-3 border-t border-gray-800">
              <h3 className="text-xs font-black uppercase text-gray-500 flex items-center justify-between">
                <span>Grand Livre Comptable</span>
                <span className="text-[10px] font-mono text-gray-600 font-normal">Immuable</span>
              </h3>

              {ledgerEntries.map(entry => (
                <div key={entry.id} className="p-3.5 rounded-2xl bg-white/5 border border-gray-800 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${entry.type === 'TOPUP' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-[#D4AF37]/10 text-[#D4AF37]'}`}>
                      {entry.type === 'TOPUP' ? <ArrowDownRight className="w-4 h-4"/> : <ArrowUpRight className="w-4 h-4"/>}
                    </div>
                    <div>
                      <div className="font-bold">{entry.type}</div>
                      <div className="text-[9px] text-gray-500 font-mono">{entry.id.slice(0, 14)}...</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-black ${entry.type === 'TOPUP' ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
                      {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                    </div>
                    <div className="text-[9px] text-gray-500">{new Date(entry.createdAt).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
              {ledgerEntries.length === 0 && <p className="text-center text-gray-600 text-xs py-4">Aucun mouvement comptable.</p>}
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
};
