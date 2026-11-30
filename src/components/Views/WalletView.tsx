import React, { useState, useEffect, useId } from 'react';
import { ProtectionGiftCard } from '../Wallet/ProtectionGiftCard';
import { SaspayRechargePopup } from '../Wallet/SaspayRechargePopup';
import { auth } from '../../config/firebase';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, 
  ShieldCheck, AlertCircle, Plus, Send, CheckCircle2, X, Clock,
  ShoppingCart, RefreshCw, FileText, Lock, Upload, Image as ImageIcon,
  CheckCircle, AlertTriangle, HelpCircle, Smartphone, Info, Coins, ShoppingBag
} from 'lucide-react';
import { PublicationService } from '../../services/PublicationService';
import { CosmeticTokenSatchelModal } from '../Wallet/CosmeticTokenSatchelModal';
import { SecurityPackModal } from '../SecurityPackModal';
import { RechargeCodesCard } from '../Wallet/RechargeCodesCard';
import { isSupremeFounder } from '../../config/founder';

const UserProofImage: React.FC<{ topupId: string; proofMediaUrl?: string }> = ({ topupId, proofMediaUrl }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpenModal, setIsOpenModal] = useState<boolean>(false);

  const fetchSignedUrl = async () => {
    if (proofMediaUrl && (proofMediaUrl.startsWith('http://') || proofMediaUrl.startsWith('https://') || proofMediaUrl.startsWith('data:'))) {
      setSignedUrl(proofMediaUrl);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        setError("Authentification requise");
        return;
      }

      const res = await fetch(`/api/wallet/proof-signed-url?topupId=${encodeURIComponent(topupId)}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (res.ok && data.success && data.signedUrl) {
        setSignedUrl(data.signedUrl);
      } else {
        setError(data.error || "Reçu indisponible");
      }
    } catch {
      setError("Erreur réseau");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSignedUrl();
  }, [topupId, proofMediaUrl]);

  if (loading) {
    return (
      <div className="p-2.5 rounded-xl bg-white/5 border border-gray-800 flex items-center gap-2 text-xs text-gray-400 dark:text-gray-300 font-mono">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--gold)]" />
        <span>Chargement sécurisé du reçu...</span>
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div className="p-2.5 rounded-xl bg-white/5 border border-gray-800 flex items-center justify-between text-xs text-gray-400 dark:text-gray-300">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="text-[11px] font-mono">{error || "Reçu indisponible"}</span>
        </div>
        <button
          type="button"
          onClick={fetchSignedUrl}
          className="text-[10px] font-mono px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer transition-all active:scale-95"
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="p-2 rounded-xl bg-white/5 border border-gray-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <img 
            src={signedUrl} 
            alt="Reçu de virement" 
            className="w-10 h-10 object-cover rounded-lg border border-gray-700 cursor-pointer hover:opacity-80 shrink-0"
            onClick={() => setIsOpenModal(true)}
          />
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-white block">Reçu de transfert</span>
            <span className="text-[9px] text-gray-400 dark:text-gray-300 block font-mono">Cliquez pour agrandir</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpenModal(true)}
          className="px-2.5 py-1.5 rounded-lg bg-[var(--gold)]/15 hover:bg-[var(--gold)]/25 text-[var(--gold)] text-[10px] font-bold font-mono cursor-pointer transition-all active:scale-95 shrink-0"
        >
          Agrandir
        </button>
      </div>

      {isOpenModal && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in">
          <div className="relative max-w-xl w-full bg-[var(--afrisos-surface)] border border-[var(--gold)] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-800">
              <span className="text-xs font-black uppercase text-[var(--gold)] font-mono">Reçu de transfert</span>
              <button 
                type="button"
                onClick={() => setIsOpenModal(false)}
                className="p-1 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto flex items-center justify-center bg-black/60 rounded-2xl p-2">
              <img src={signedUrl} alt="Reçu grand format" className="max-h-[65vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
import { 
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
import { useWalletBalance } from '../../hooks/useWalletBalance';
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
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { useSubFeature, useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { TokenTermsNotice } from '../TokenTermsNotice';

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
  const { systemConfig, user: authUser, isGuest } = useAuth();
  const isFounder = isSupremeFounder(authUser) ||
    authUser?.role === 'FOUNDER' ||
    (authUser as any)?.displayRole === 'COFOUNDER' ||
    (authUser as any)?.isFounder === true ||
    (authUser as any)?.isCoFounder === true ||
    PublicationService.isFounder(authUser?.email, authUser);

  // Wallet Sub-Feature Hooks
  const balanceSub = useSubFeature('wallet_balance');
  const rechargeSub = useSubFeature('wallet_recharge');
  const historySub = useSubFeature('wallet_history');

  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const rawSatchelStatus = getModuleStatus('cosmetic_token_satchel') || 'COMING_SOON';
  const rawShopStatus = getModuleStatus('avatar_shop') || 'ACTIVE';
  const satchelStatus = rawSatchelStatus !== 'ACTIVE' ? rawSatchelStatus : rawShopStatus;
  const isSatchelCitizenVisible = isModuleCitizenVisible('cosmetic_token_satchel') && isModuleCitizenVisible('avatar_shop');
  const userIsFounder = isFounder || isSuperFounder;
  const isSatchelDeactivatedOrHidden = 
    satchelStatus === 'INACTIVE' || 
    rawShopStatus === 'INACTIVE' || 
    ((satchelStatus === 'HIDDEN' || rawShopStatus === 'HIDDEN' || !isSatchelCitizenVisible) && !userIsFounder);

  const shouldShowSatchelCard = !isSatchelDeactivatedOrHidden;

  const rawSecurityPackStatus = getModuleStatus('security_pack') || 'COMING_SOON';
  const rawMonetizationStatus = getModuleStatus('monetization') || 'ACTIVE';
  const securityPackStatus = rawSecurityPackStatus !== 'ACTIVE' ? rawSecurityPackStatus : rawMonetizationStatus;
  const isSecurityPackCitizenVisible = isModuleCitizenVisible('security_pack') && isModuleCitizenVisible('monetization');
  const shouldShowSecurityPackCard =
    securityPackStatus !== 'INACTIVE' &&
    rawMonetizationStatus !== 'INACTIVE' &&
    ((securityPackStatus !== 'HIDDEN' && rawMonetizationStatus !== 'HIDDEN' && isSecurityPackCitizenVisible) || userIsFounder);

  const isRechargeVisible = rechargeSub.visible && (systemConfig?.topupEnabled !== false || isFounder);

  const { creditAccount: rawAccount } = useWalletBalance(userId);
  const creditAccount = rawAccount || { userId, availableCredits: 0, heldCredits: 0, currency: 'XOF', updatedAt: '' };
  const [walletConfig, setWalletConfig] = useState<WalletAppConfig>(DEFAULT_WALLET_CONFIG);
  const [ledgerEntries, setLedgerEntries] = useState<CreditLedgerEntry[]>([]);
  const [topupRequests, setTopupRequests] = useState<CreditTopupRequest[]>([]);
  const [purchasedServices, setPurchasedServices] = useState<PurchasedService[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<'overview' | 'recharge' | 'catalog' | 'history'>('overview');
  const [paymentConfigs, setPaymentConfigs] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(getPaymentMethodsConfig());
  const [isBetaInfoOpen, setIsBetaInfoOpen] = useState(false);
  const [isRechargePopupOpen, setIsRechargePopupOpen] = useState(false);
  const [isDepositNumbersOpen, setIsDepositNumbersOpen] = useState(false);
  const [isSatchelOpen, setIsSatchelOpen] = useState(false);
  const [isSecurityPackOpen, setIsSecurityPackOpen] = useState(false);
  const [tokenBalance, setTokenBalance] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Firestore live sync for avatar token balance
  useEffect(() => {
    if (!userId || userId === 'guest_user_id' || isGuest || !authUser) return;
    try {
      const db = getFirestore();
      const walletRef = doc(db, 'users', userId, 'tokenWallet', 'main');
      const unsub = onSnapshot(walletRef, (snap) => {
        if (snap.exists()) {
          setTokenBalance(snap.data()?.balance ?? 0);
        }
      }, (err) => {
        console.warn('[WalletView] Avatar token wallet listener notice:', err?.message || err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('[WalletView] Error setting up token wallet listener:', e);
    }
  }, [userId, isGuest]);

  // Check if any payment method is active
  const activePaymentMethods = Object.values(paymentConfigs).filter(m => m.status === 'ACTIVE');
  const hasActiveMethods = activePaymentMethods.length > 0;

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };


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
  const [proofObjectKey, setProofObjectKey] = useState<string>('');
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string>('');
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [proofUploadProgress, setProofUploadProgress] = useState(0);
  const [isSubmittingTopup, setIsSubmittingTopup] = useState(false);
  const [rechargeFeedback, setRechargeFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    topupId?: string;
  } | null>(null);

  const fileInputId = useId();

  const handleRemoveProof = () => {
    if (proofPreviewUrl && proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofPreviewUrl('');
    setProofObjectKey('');
  };

  useEffect(() => {
    return () => {
      if (proofPreviewUrl && proofPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  useEffect(() => {
    const unsubPayments = subscribePaymentMethods(setPaymentConfigs);
    if (isGuest || !authUser || !userId || userId === 'guest_user_id') {
      return () => {
        unsubPayments();
      };
    }
    const unsubConfig = subscribeToWalletConfig(setWalletConfig);
    return () => {
      unsubConfig();
      unsubPayments();
    };
  }, [isGuest, authUser, userId]);

  useEffect(() => {
    if (isGuest || !authUser || !userId || userId === 'guest_user_id') {
      setPurchasedServices([]);
      setLedgerEntries([]);
      setTopupRequests([]);
      setIsLoading(false);
      return;
    }

    const unsubHistory = subscribeToCreditHistory(userId, setLedgerEntries);
    const unsubTopups = subscribeToTopupRequests(userId, setTopupRequests);
    const unsubServices = subscribeToPurchasedServices(userId, (services) => {
      setPurchasedServices(services);
      setIsLoading(false);
    });

    return () => {
      unsubHistory();
      unsubTopups();
      unsubServices();
    };
  }, [userId, isGuest, authUser]);

  const piSpiConfig = paymentConfigs.pi_spi;
  const isPiSpiEnabled =
    piSpiConfig?.status === 'ACTIVE' && Boolean((piSpiConfig?.alias || piSpiConfig?.phoneNumber || '').trim());

  const operatorConfigs: Partial<Record<PaymentMethodType, PaymentMethodConfig>> = {
    WAVE: paymentConfigs.wave,
    ORANGE_MONEY: paymentConfigs.orange_money,
    MTN_MOMO: paymentConfigs.mtn_momo,
    MOOV_MONEY: paymentConfigs.moov_money,
    PI_SPI: piSpiConfig
  };

  // Only operators actively enabled by Founder (PI-SPI also requires non-empty alias)
  const availableOperators = (['WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY', 'PI_SPI'] as const).filter(op => {
    const cfg = operatorConfigs[op];
    if (op === 'PI_SPI') {
      return isPiSpiEnabled;
    }
    return cfg && cfg.status === 'ACTIVE';
  });

  useEffect(() => {
    if (rechargeMethod === 'PI_SPI' && !isPiSpiEnabled) {
      setRechargeMethod(availableOperators[0] || 'WAVE');
      return;
    }
    if (availableOperators.length > 0 && !(availableOperators as readonly string[]).includes(rechargeMethod)) {
      setRechargeMethod(availableOperators[0]);
    }
  }, [paymentConfigs, isPiSpiEnabled]);

  const selectedOperatorConfig = operatorConfigs[rechargeMethod];
  const isSelectedMethodUsable = selectedOperatorConfig?.status === 'ACTIVE' && !!selectedOperatorConfig?.phoneNumber;

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (proofPreviewUrl && proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }

    const localUrl = URL.createObjectURL(file);
    setProofPreviewUrl(localUrl);
    setProofObjectKey('');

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

      if (res.success && (res.objectKey || res.mediaUrl)) {
        setProofObjectKey(res.objectKey || res.mediaUrl);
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

    if (!proofObjectKey) {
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
        proofObjectKey
      );

      if (res.success) {
        setRechargeFeedback({
          type: 'success',
          message: 'Demande de recharge soumise avec succès. Votre solde sera crédité après validation souveraine du Fondateur.',
          topupId: res.topupId
        });
        setRechargeReference('');
        handleRemoveProof();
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

    const idempotencyKey = `pur_${userId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20)}_${selectedItemForCheckout.id.replace(/[^A-Za-z0-9_-]/g, '')}_${Date.now()}`.slice(0, 64);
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

  const ALL_OPERATORS: { id: PaymentMethodType; key: 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money' | 'pi_spi'; defaultName: string }[] = [
    { id: 'WAVE', key: 'wave', defaultName: 'Wave' },
    { id: 'ORANGE_MONEY', key: 'orange_money', defaultName: 'Orange Money' },
    { id: 'MTN_MOMO', key: 'mtn_momo', defaultName: 'MTN Mobile Money' },
    { id: 'MOOV_MONEY', key: 'moov_money', defaultName: 'Moov Money' },
    ...(isPiSpiEnabled
      ? [{ id: 'PI_SPI' as PaymentMethodType, key: 'pi_spi' as const, defaultName: 'PI-SPI (tous réseaux)' }]
      : [])
  ];

  const pendingRecharges = topupRequests.filter(r => r.status === 'PENDING');

  return (
    <div id="page-container-wallet" className="w-full flex flex-col pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]">
      {/* ------------------- EN-TÊTE COMMUN PARTAGÉ ------------------- */}
      <PageHeader
        title="Wallet"
        subtitle="Trésorerie & Crédit Souverain AfriSOS"
        icon={WalletIcon}
        onBack={onBack}
        rightAction={
          <button 
            type="button"
            onClick={() => setIsBetaInfoOpen(true)} 
            className="relative before:absolute before:-inset-[7px] before:content-[''] flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-white/5 light:bg-black/5 border border-[var(--gold)]/35 text-[11px] leading-[14px] font-bold text-[var(--text-primary)] hover:text-[var(--gold)] hover:border-[var(--gold)] hover:bg-[var(--gold)]/10 active:scale-95 transition-all shrink-0 whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Info className="w-[14px] h-[14px] text-[var(--gold)] shrink-0" /> 
            <span>Info bêta</span>
          </button>
        }
      />
      
      <SaspayRechargePopup
        isOpen={isRechargePopupOpen}
        onClose={() => setIsRechargePopupOpen(false)}
        manualAvailable={isRechargeVisible}
        onManual={() => { setIsRechargePopupOpen(false); setActiveTab('recharge'); }}
      />

      {/* POP-UP 1 : INFORMATION BÊTA TEST */}
      {isBetaInfoOpen && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in" 
          onClick={() => setIsBetaInfoOpen(false)}
        >
          <div 
            className="bg-[var(--card)] border border-[var(--gold)]/35 light:border-[var(--card-border)] p-6 rounded-3xl w-full max-w-md max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl text-[var(--text-primary)] relative" 
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--card-border)]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center text-[var(--gold)]">
                  <Info className="w-4 h-4 text-[var(--gold)]" />
                </div>
                <h3 className="text-base font-black font-serif text-[var(--gold)]">Information Bêta Test</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsBetaInfoOpen(false)} 
                className="p-1.5 rounded-xl bg-white/5 light:bg-black/5 hover:bg-white/10 light:hover:bg-black/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {walletConfig.betaInfoText || "AfriSOS est actuellement en phase bêta test. Le rechargement du wallet se fait actuellement de façon MANUELLE."}
            </p>

            <div className="p-3.5 rounded-2xl bg-white/5 light:bg-black/[0.02] border border-[var(--card-border)] space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold)]">Étapes de rechargement :</h4>
              <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal list-inside leading-relaxed">
                <li><span className="font-semibold text-[var(--text-primary)]">Choisir un montant</span> dans l'onglet Recharger.</li>
                <li><span className="font-semibold text-[var(--text-primary)]">Faire le dépôt</span> sur l'un des numéros officiels affichés dans l'application.</li>
                <li><span className="font-semibold text-[var(--text-primary)]">Noter la référence</span> de la transaction reçue par SMS.</li>
                <li><span className="font-semibold text-[var(--text-primary)]">Remplir le formulaire</span> de recharge avec le reçu en capture d'écran.</li>
                <li><span className="font-semibold text-[var(--text-primary)]">Attendre la validation</span> par l'équipe AfriSOS et le crédit effectif de votre compte.</li>
              </ol>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                {walletConfig.depositWarningText || "N'envoyez l'argent qu'aux numéros officiels affichés dans l'application."}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-white/5 light:bg-black/[0.02] border border-[var(--card-border)] text-[11px] text-[var(--text-secondary)] flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
              <span>Délai indicatif de validation : <strong className="text-[var(--text-primary)] font-mono">{walletConfig.depositDelayText || "1 à 2 heures ouvrées"}</strong></span>
            </div>

            <button 
              type="button"
              onClick={() => setIsBetaInfoOpen(false)} 
              className="w-full py-3.5 rounded-2xl bg-[var(--gold)] hover:brightness-110 text-black font-black text-xs active:scale-95 transition-all cursor-pointer shadow-md"
            >
              J'ai compris
            </button>
          </div>
        </div>
      )}

      {/* POP-UP 2 : NUMÉROS DE DÉPÔT OFFICIELS (REFONTE PREMIUM - 4 OPÉRATEURS TOUJOURS VISIBLES) */}
      {isDepositNumbersOpen && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in" 
          onClick={() => setIsDepositNumbersOpen(false)}
        >
          <div 
            className="bg-[var(--card)] border border-[var(--gold)]/35 light:border-[var(--card-border)] p-6 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl text-[var(--text-primary)] relative" 
            onClick={e => e.stopPropagation()}
          >
            {/* Header du Pop-up */}
            <div className="flex items-center justify-between pb-3 border-b border-[var(--card-border)]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center text-[var(--gold)]">
                  <Smartphone className="w-4 h-4 text-[var(--gold)]" />
                </div>
                <div>
                  <h3 className="text-base font-black font-serif text-[var(--gold)] leading-tight">Numéros de dépôt officiels</h3>
                  <p className="text-[10px] text-[var(--text-secondary)]">Comptes certifiés pour le rechargement manuel</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsDepositNumbersOpen(false)} 
                className="p-1.5 rounded-xl bg-white/5 light:bg-black/5 hover:bg-white/10 light:hover:bg-black/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Encart Prudence et Délai */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span className="leading-snug">{walletConfig.depositWarningText || "N'envoyez jamais vos fonds à un numéro qui ne figure pas sur cette liste officielle."}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] pt-1 border-t border-amber-500/20 font-mono">
                <Clock className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                <span>Délai indicatif : <strong className="text-[var(--text-primary)]">{walletConfig.depositDelayText || "1 à 2 heures ouvrées"}</strong></span>
              </div>
            </div>

            {/* Liste des 4 Opérateurs (Wave, Orange, MTN, Moov) */}
            <div className="space-y-3">
              {ALL_OPERATORS.map(op => {
                const cfg = paymentConfigs[op.key];
                const hasPhone = Boolean(cfg?.phoneNumber?.trim());
                const isActive = cfg?.status === 'ACTIVE' && hasPhone;
                const status = cfg?.status || 'COMING_SOON';

                return (
                  <div 
                    key={op.id} 
                    className={`p-4 rounded-2xl border transition-all ${
                      isActive 
                        ? 'bg-white/5 light:bg-black/[0.03] border-[var(--gold)]/30 light:border-[var(--card-border)] hover:border-[var(--gold)]/60' 
                        : 'bg-white/[0.02] light:bg-black/[0.01] border-gray-800/40 light:border-gray-200/60 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <span className="font-extrabold text-xs text-[var(--text-primary)] truncate">
                        {cfg?.name || op.defaultName}
                      </span>
                      {isActive ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          Actif
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${
                          status === 'COMING_SOON' 
                            ? 'bg-blue-500/10 text-blue-500 dark:text-blue-400 border-blue-500/25'
                            : status === 'MAINTENANCE'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                            : 'bg-gray-500/10 text-gray-500 dark:text-gray-400 dark:text-gray-400 border-gray-500/25'
                        }`}>
                          {status === 'COMING_SOON' ? 'Bientôt' : status === 'MAINTENANCE' ? 'Maintenance' : 'Indisponible'}
                        </span>
                      )}
                    </div>

                    {isActive ? (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="font-mono text-base sm:text-lg text-[var(--gold)] font-black tracking-wider select-all">
                          {cfg.phoneNumber}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(op.id, cfg.phoneNumber)}
                          className={`text-xs px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer shrink-0 ${
                            copiedId === op.id
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                              : 'bg-[var(--gold)]/15 text-[var(--gold)] hover:bg-[var(--gold)] hover:text-black border border-[var(--gold)]/35'
                          }`}
                        >
                          {copiedId === op.id ? '✓ Copié' : 'Copier'}
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--text-muted)] italic pt-0.5">
                        Dépôt temporairement suspendu ou numéro non renseigné.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bouton Fermer */}
            <button 
              type="button"
              onClick={() => setIsDepositNumbersOpen(false)} 
              className="w-full py-3.5 rounded-2xl bg-white/10 light:bg-black/5 hover:bg-white/15 light:hover:bg-black/10 text-[var(--text-primary)] font-bold text-xs active:scale-95 transition-all cursor-pointer border border-[var(--card-border)]"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
      
      {/* HERO CARD */}
      <div className="p-5 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/35 light:border-[var(--card-border)] shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[var(--gold)]/10 text-[var(--gold)]">
              <WalletIcon className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-black text-[var(--text-primary)]">Mon Crédit AfriSOS</h2>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            FIRESTORE LIVE
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white/5 light:bg-black/[0.02] border border-[var(--gold)]/25 light:border-[var(--card-border)] space-y-1">
          <span className="text-[10px] uppercase font-mono font-bold text-[var(--text-secondary)] block">Crédit Disponible</span>
          <div className="flex items-baseline gap-2">
            <h1 className="text-4xl font-serif font-black text-[var(--gold)] tracking-tight">
              {balanceSub.active ? creditAccount.availableCredits.toLocaleString('fr-FR') : '••••'}
            </h1>
            <span className="text-sm font-black text-[var(--text-primary)] font-mono">XOF</span>
          </div>
          <p data-testid="wallet-xof-notice" className="text-[10px] leading-snug text-[var(--text-secondary)] pt-1">
            Ce crédit en FCFA sert à payer tes abonnements et, si besoin, à acheter des jetons. Il n'est jamais retirable en argent.
          </p>
        </div>

        <div className={`grid gap-2 ${isRechargeVisible ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {isRechargeVisible && (
            <button
              onClick={() => setIsRechargePopupOpen(true)}
              className="py-3 px-3.5 rounded-2xl bg-[var(--afrisos-gold)] text-black font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" /> <span>Recharger</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('catalog')}
            className="py-3 px-3.5 rounded-2xl bg-white/5 border border-gray-800 text-white font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
          >
            <ShoppingCart className="w-4 h-4 text-[var(--afrisos-gold)]" /> <span>Boutique</span>
          </button>
        </div>
      </div>

      <div className="mt-3"><ProtectionGiftCard /></div>

      {/* CARD 2 : SACOCHE À JETONS COSMÉTIQUES & AVATARS (Gouvernance Fondateur & Thème Clair/Noir) */}
      {shouldShowSatchelCard && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-amber-50/80 dark:bg-gradient-to-r dark:from-[#171513] dark:via-[#1C180E] dark:to-[#12110D] border border-amber-300 dark:border-[#D4AF37]/40 shadow-md space-y-3 mt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-[#D4AF37] shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-xs font-black text-gray-900 dark:text-white font-serif">Sacoche de Jetons Cosmétiques</h3>
                  <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30">
                    Avatars
                  </span>
                  {satchelStatus === 'COMING_SOON' && (
                    <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-[#D4AF37] border border-amber-500/30">
                      🚀 Bientôt disponible
                    </span>
                  )}
                  {satchelStatus === 'MAINTENANCE' && (
                    <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                      🔧 En Maintenance
                    </span>
                  )}
                  {userIsFounder && (satchelStatus === 'HIDDEN' || !isSatchelCitizenVisible) && (
                    <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                      👁️ Masqué (Fondateur)
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-gray-600 dark:text-gray-400">Achetez des jetons pour débloquer avatars, cadres et auras 3D</p>
                <TokenTermsNotice className="mt-2" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-black/60 border border-amber-200/80 dark:border-gray-800/80 shadow-xs">
            <div className="flex items-center gap-2">
              <Coins className="w-5 h-5 text-amber-600 dark:text-[#D4AF37]" />
              <div>
                <span className="text-[9px] uppercase font-mono font-bold text-gray-600 dark:text-gray-400 block">Solde Sacoche</span>
                <span className="text-base font-serif font-black text-amber-600 dark:text-[#D4AF37]">
                  {tokenBalance.toLocaleString('fr-FR')} <span className="text-[10px] font-mono text-gray-500 dark:text-gray-300">Jetons</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSatchelOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-extrabold text-xs flex items-center gap-1.5 active:scale-95 transition-all shadow-md cursor-pointer shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Ouvrir la Sacoche</span>
            </button>
          </div>
        </div>
      )}

      {/* POP-UP SACOCHE À JETONS COSMÉTIQUES */}
      <CosmeticTokenSatchelModal
        isOpen={isSatchelOpen}
        onClose={() => setIsSatchelOpen(false)}
        currentUserId={userId}
        availableXofBalance={creditAccount.availableCredits}
        onOpenRecharge={() => setIsRechargePopupOpen(true)}
        isFounder={userIsFounder}
      />

      {/* CARD 3 : PACK SÉCURITÉ (SOS & SMS AUTOMATIQUES) */}
      {shouldShowSecurityPackCard && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-amber-50/80 dark:bg-gradient-to-r dark:from-[#171513] dark:via-[#1C180E] dark:to-[#12110D] border border-amber-300 dark:border-[#D4AF37]/40 shadow-md flex items-center justify-between gap-3 mt-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-[#D4AF37] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs font-black text-gray-900 dark:text-white font-serif">Pack Sécurité</h3>
                <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30">
                  SOS & SMS
                </span>
                {securityPackStatus === 'COMING_SOON' && (
                  <span className="px-2 py-0.2 rounded-full text-[8px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-[#D4AF37] border border-amber-500/30">
                    🚀 Bientôt disponible
                  </span>
                )}
              </div>
              <p className="text-[10px] text-gray-600 dark:text-gray-400">
                Limite SOS et contacts SMS plus élevés, payés avec le Wallet
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSecurityPackOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-extrabold text-xs flex items-center gap-1.5 active:scale-95 transition-all shadow-md cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Voir les packs</span>
          </button>
        </div>
      )}

      {/* POP-UP PACK SÉCURITÉ */}
      <SecurityPackModal
        isOpen={isSecurityPackOpen}
        onClose={() => setIsSecurityPackOpen(false)}
        currentUserId={userId}
        availableXofBalance={creditAccount.availableCredits}
        onOpenRecharge={() => setIsRechargePopupOpen(true)}
      />

      {/* CODES DE RECHARGE (offrir des jetons à un proche sans l'application) */}
      <RechargeCodesCard />
 
      {/* TABS */}
      <div className="flex p-1 rounded-2xl bg-black border border-gray-800 text-xs gap-1 mt-4">
        {(['overview', 'recharge', 'catalog', 'history'] as const).map(tab => {
          if (tab === 'recharge') return null;
          if (tab === 'history' && !historySub.visible) return null;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 rounded-xl font-bold transition-all ${activeTab === tab ? 'bg-[var(--afrisos-gold)] text-black' : 'text-gray-400'}`}
            >
              {tab === 'overview' ? 'Aperçu' : tab === 'catalog' ? 'Boutique' : 'Historique'}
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
                  <button onClick={() => setActiveTab('history')} className="text-[10px] text-[var(--afrisos-gold)] underline">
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
              <div className="flex items-center gap-2 text-[var(--afrisos-gold)]">
                <Lock className="w-4 h-4" />
                <h4 className="font-bold text-[10px] uppercase font-mono">Sécurité du Crédit</h4>
              </div>
              <p className="text-[11px] text-gray-400">Ce crédit est souverain et réservé aux services internes AfriSOS. Traçabilité complète dans le Grand Livre.</p>
            </div>

            <div className="space-y-3">
              <h3 className="text-[10px] font-black uppercase text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Derniers Mouvements
              </h3>
              {ledgerEntries.slice(0, 3).map(entry => (
                <div key={entry.id} className="p-3 rounded-xl bg-white/5 border border-gray-800 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold">{entry.type}</div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400">{new Date(entry.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className={`font-mono font-black ${entry.type === 'TOPUP' ? 'text-emerald-400' : 'text-[var(--afrisos-gold)]'}`}>
                    {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                  </div>
                </div>
              ))}
              {ledgerEntries.length === 0 && <p className="text-center text-gray-600 dark:text-gray-400 text-[11px] italic">Aucun mouvement.</p>}
            </div>
          </div>
        )}

        {activeTab === 'recharge' && (
          <div data-testid="manual-recharge-popup" data-desktop-overlay="true" className="fixed inset-0 z-[9999] flex items-start justify-center p-3 bg-black/80 backdrop-blur-md overflow-y-auto" onClick={() => setActiveTab('overview')}>
          <div className="w-full max-w-lg space-y-3 my-4" onClick={e => e.stopPropagation()}>
          <div className="flex justify-end"><button type="button" onClick={() => setActiveTab('overview')} className="px-3 py-1.5 rounded-full bg-white/10 text-white text-[11px] font-bold cursor-pointer">Fermer ✕</button></div>
          <div className="space-y-4">
            {systemConfig && systemConfig.topupEnabled === false && !isFounder ? (
              <div className="p-6 text-center text-xs text-amber-300 bg-amber-500/10 rounded-2xl border border-amber-500/30 space-y-2">
                <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
                <div className="font-bold text-white text-sm">Les recharges sont temporairement désactivées</div>
                <p className="text-gray-400 text-[11px]">Le rechargement manuel du portefeuille est temporairement suspendu par le Fondateur.</p>
              </div>
            ) : !hasActiveMethods ? (
              <div className="p-6 text-center text-xs text-amber-300 bg-amber-500/10 rounded-2xl border border-amber-500/30 space-y-2">
                <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
                <div className="font-bold text-white text-sm">Les recharges sont temporairement indisponibles</div>
                <p className="text-gray-400 text-[11px]">Aucun mode de paiement n'est actif pour le moment. Veuillez réessayer ultérieurement.</p>
              </div>
            ) : (
              <form onSubmit={handleRechargeSubmit} className="p-5 rounded-3xl bg-black border border-[var(--afrisos-gold)]/40 space-y-4 shadow-xl afrisos-keyboard-scroll-pad">
                <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                  <h3 className="text-xs font-black uppercase text-[var(--afrisos-gold)] flex items-center gap-1.5">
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
                      <span className="text-[9px] font-mono text-gray-500 dark:text-gray-400">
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
                          className={`py-2.5 rounded-xl font-mono text-xs font-bold border transition-all cursor-pointer ${rechargeAmount === amt && !customRechargeAmount ? 'bg-[var(--afrisos-gold)] text-black border-[var(--afrisos-gold)] shadow' : 'bg-white/5 text-gray-300 border-gray-800 hover:border-gray-700'}`}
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
                          className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs font-mono focus:border-[var(--afrisos-gold)] outline-none"
                        />
                        <span className="absolute right-3.5 top-3 text-[10px] font-mono text-gray-500 dark:text-gray-400 font-bold">XOF</span>
                      </div>
                      <span className="text-[9px] text-gray-500 dark:text-gray-400 font-mono mt-1 block">
                        Montant minimum requis : {walletConfig.minTopupAmount.toLocaleString('fr-FR')} XOF • Maximum : {walletConfig.maxTopupAmount.toLocaleString('fr-FR')} XOF
                      </span>
                    </div>
                  </div>

                  {/* BOUTON "VOIR LES NUMÉROS DE DÉPÔT" (Placé juste après les montants) */}
                  <button 
                    type="button"
                    onClick={() => setIsDepositNumbersOpen(true)}
                    className="w-full py-3.5 px-4 rounded-2xl bg-[var(--afrisos-gold)]/10 border border-[var(--afrisos-gold)]/40 hover:bg-[var(--afrisos-gold)]/20 text-[var(--afrisos-gold)] font-black text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all shadow-md"
                  >
                    <Smartphone className="w-4 h-4 text-[var(--afrisos-gold)]" />
                    <span>Voir les numéros de dépôt officiels</span>
                  </button>

                  {/* 2. OPERATEUR */}
                  <div>
                    <label className="block text-[10px] text-[var(--text-secondary)] mb-2 uppercase font-mono font-bold">2. Réseau Mobile Money</label>
                    <div className="grid grid-cols-2 gap-2">
                      {ALL_OPERATORS.map(op => {
                        const cfg = operatorConfigs[op.id];
                        const isAct = cfg?.status === 'ACTIVE' && Boolean(cfg?.phoneNumber?.trim());
                        const isSelected = rechargeMethod === op.id;
                        return (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => setRechargeMethod(op.id)}
                            className={`py-2.5 px-3 rounded-xl text-[11px] font-bold border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                              isSelected 
                                ? 'bg-[var(--gold)]/15 text-[var(--gold)] border-[var(--gold)] shadow-xs' 
                                : 'bg-white/5 light:bg-black/5 text-[var(--text-secondary)] border-[var(--card-border)] hover:border-[var(--gold)]/40'
                            }`}
                          >
                            <span className="truncate">{cfg?.name || op.defaultName}</span>
                            {!isAct && (
                              <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0">
                                {cfg?.status === 'COMING_SOON' ? 'Bientôt' : cfg?.status === 'MAINTENANCE' ? 'Maint.' : 'Indispo'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CONSIGNES DE TRANSFERT */}
                  {selectedOperatorConfig?.phoneNumber && selectedOperatorConfig?.status === 'ACTIVE' ? (
                    <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--gold)]/30 text-xs space-y-1.5">
                      <div className="text-[10px] text-[var(--text-secondary)] font-mono">Consigne de transfert :</div>
                      {rechargeMethod === 'PI_SPI' ? (
                        <>
                          <div className="text-amber-800 dark:text-amber-200 text-xs">
                            Dans votre appli (Wave, Orange Money, MTN ou Moov), choisissez PI-SPI / payer avec un alias, saisissez l'alias ci-dessous, le montant exact, puis copiez la référence de la transaction
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            Montant exact : <strong className="text-[var(--text-primary)] font-mono font-black">{(customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount).toLocaleString('fr-FR')} XOF</strong>
                          </div>
                        </>
                      ) : (
                        <div className="text-amber-800 dark:text-amber-200 text-xs">
                          Transférez exactement <strong className="text-[var(--text-primary)] font-mono font-black">{(customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount).toLocaleString('fr-FR')} XOF</strong> vers le numéro officiel :
                        </div>
                      )}
                      <div className="text-sm font-black text-[var(--gold)] font-mono select-all bg-black/5 dark:bg-black/40 p-2.5 rounded-xl border border-[var(--gold)]/20 flex items-center justify-between">
                        <span className="tracking-wider">{selectedOperatorConfig.alias || selectedOperatorConfig.phoneNumber}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedOperatorConfig.id, selectedOperatorConfig.alias || selectedOperatorConfig.phoneNumber)}
                          className="text-[10px] px-2 py-1 rounded bg-[var(--gold)]/20 hover:bg-[var(--gold)] hover:text-black text-[var(--gold)] font-bold transition-all cursor-pointer"
                        >
                          {copiedId === selectedOperatorConfig.id ? '✓ Copié' : 'Copier'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs space-y-1 text-amber-800 dark:text-amber-200">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Réseau {selectedOperatorConfig?.name || 'Moov Money'} temporairement indisponible</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Ce mode de paiement est en cours de configuration. Pour recharger maintenant, veuillez choisir un réseau actif (Wave, Orange Money ou MTN Mobile Money).
                      </p>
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
                        className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[var(--afrisos-gold)] outline-none font-mono"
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
                        className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[var(--afrisos-gold)] outline-none"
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
                      className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[var(--afrisos-gold)] outline-none font-mono"
                    />
                    <span className="text-[9px] text-gray-500 dark:text-gray-400 font-mono mt-1 block">La transaction doit dater de moins de 72 heures.</span>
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
                      className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[var(--afrisos-gold)] outline-none font-mono uppercase tracking-wider"
                    />
                  </div>

                  {/* 7. CAPTURE D'ECRAN OBLIGATOIRE */}
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold flex items-center justify-between">
                      <span>7. Capture d'écran du reçu (Obligatoire)</span>
                      {proofObjectKey && <span className="text-emerald-400 font-normal">Reçu prêt ✓</span>}
                    </label>

                    {proofPreviewUrl ? (
                      <div className="relative p-2 rounded-2xl bg-white/5 border border-emerald-500/40 flex items-center gap-3">
                        <img src={proofPreviewUrl} alt="Aperçu local du reçu" className="w-14 h-14 object-cover rounded-xl border border-gray-800" />
                        <div className="flex-1 min-w-0 text-xs">
                          <div className="text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {proofObjectKey ? 'Prêt pour envoi' : 'Téléversement en cours...'}
                          </div>
                          <div className="text-[10px] text-gray-400 truncate font-mono">
                            {proofObjectKey || 'Optimisation de la photo...'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveProof}
                          className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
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
                          className="w-full p-4 rounded-2xl bg-white/5 border border-dashed border-gray-700 hover:border-[var(--afrisos-gold)] flex flex-col items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                        >
                          <Upload className="w-5 h-5 text-[var(--afrisos-gold)]" />
                          <span className="text-xs font-bold text-gray-300">
                            {isUploadingProof ? `Téléversement en cours... ${proofUploadProgress}%` : "Sélectionner la capture d'écran (Photo/Reçu)"}
                          </span>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">Format JPG, PNG, WEBP max 5 Mo</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* SOUMISSION */}
                  <button
                    type="submit"
                    disabled={isSubmittingTopup || isUploadingProof || !proofObjectKey}
                    className="w-full py-4 rounded-2xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-light)] text-black font-black text-xs active:scale-95 transition-all shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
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
          </div>
          </div>
          </div>
        )}

        {activeTab === 'catalog' && (
          <div className="space-y-4">
            {selectedItemForCheckout ? (
              <div className="p-5 rounded-3xl bg-black border border-[var(--afrisos-gold)] space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-black uppercase text-[var(--afrisos-gold)]">Confirmation d'achat</h3>
                  <button onClick={() => setSelectedItemForCheckout(null)} className="text-gray-500 dark:text-gray-400"><X className="w-5 h-5"/></button>
                </div>
                
                {checkoutResult.status === 'idle' ? (
                  <>
                    <div className="p-4 rounded-2xl bg-white/5 border border-gray-800 space-y-1">
                      <div className="text-lg font-serif font-black">{selectedItemForCheckout.name}</div>
                      <div className="text-xs text-[var(--afrisos-gold)] font-mono">{selectedItemForCheckout.price.toLocaleString()} XOF</div>
                    </div>
                    <button
                      onClick={handleConfirmPurchase}
                      disabled={checkoutIsLoading}
                      className="w-full py-3.5 rounded-2xl bg-[var(--afrisos-gold)] text-black font-black text-xs shadow-lg active:scale-95"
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
                        <button onClick={() => setSelectedItemForCheckout(null)} className="text-xs text-[var(--afrisos-gold)] font-bold">Retour à la boutique</button>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
                        <div className="text-sm font-bold text-red-400">{checkoutResult.error || "Échec de l'achat."}</div>
                        <button onClick={() => setCheckoutResult({ status: 'idle' })} className="text-xs text-gray-500 dark:text-gray-400">Réessayer</button>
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
                    <div key={item.id} className="p-4 rounded-2xl bg-white/5 border border-gray-800 flex justify-between items-center group hover:border-[var(--afrisos-gold)]/50 transition-colors">
                      <div className="space-y-1">
                        <div className="text-xs font-black">{item.name}</div>
                        <div className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-1">{item.description}</div>
                        <div className="text-[10px] font-mono text-[var(--afrisos-gold)]">{item.price.toLocaleString()} XOF</div>
                      </div>
                      {active ? (
                        <span className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">ACTIF</span>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedItemForCheckout(item);
                            setCheckoutResult({ status: 'idle' });
                          }}
                          className="p-2.5 rounded-xl bg-[var(--afrisos-gold)] text-black active:scale-90 transition-transform"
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
              <h3 className="text-xs font-black uppercase text-[var(--afrisos-gold)] flex items-center justify-between">
                <span>Mes Demandes de Recharge</span>
                <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400 font-normal">Total: {topupRequests.length}</span>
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
                      <span className="text-xs font-bold text-white">{r.method === 'PI_SPI' ? 'PI-SPI (tous réseaux)' : r.method.replace('_', ' ')}</span>
                    </div>
                    <span className="font-mono font-black text-sm text-[var(--afrisos-gold)]">
                      +{r.amount.toLocaleString('fr-FR')} XOF
                    </span>
                  </div>

                  <div className="text-[10px] text-gray-400 grid grid-cols-2 gap-1 font-mono">
                    <div>Réf: <span className="text-white font-bold">{r.operatorReference}</span></div>
                    <div className="text-right">{new Date(r.createdAt).toLocaleString('fr-FR')}</div>
                  </div>

                  {/* Reçu sécurisé pour l'historique du citoyen */}
                  <UserProofImage topupId={r.id} proofMediaUrl={r.proofMediaUrl} />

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
                <p className="text-center text-gray-600 dark:text-gray-400 text-[11px] py-4">Aucune demande de recharge effectuée.</p>
              )}
            </div>

            {/* GRAND LIVRE COMPTABLE */}
            <div className="space-y-2.5 pt-3 border-t border-gray-800">
              <h3 className="text-xs font-black uppercase text-gray-500 dark:text-gray-400 flex items-center justify-between">
                <span>Grand Livre Comptable</span>
                <span className="text-[10px] font-mono text-gray-600 dark:text-gray-400 font-normal">Immuable</span>
              </h3>

              {ledgerEntries.map(entry => (
                <div key={entry.id} className="p-3.5 rounded-2xl bg-white/5 border border-gray-800 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${entry.type === 'TOPUP' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-[var(--afrisos-gold)]/15 text-[var(--afrisos-gold)]'}`}>
                      {entry.type === 'TOPUP' ? <ArrowDownRight className="w-4 h-4"/> : <ArrowUpRight className="w-4 h-4"/>}
                    </div>
                    <div>
                      <div className="font-bold">{entry.type}</div>
                      <div className="text-[9px] text-gray-500 dark:text-gray-400 font-mono">{entry.id.slice(0, 14)}...</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-black ${entry.type === 'TOPUP' ? 'text-emerald-400' : 'text-[var(--afrisos-gold)]'}`}>
                      {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                    </div>
                    <div className="text-[9px] text-gray-500 dark:text-gray-400">{new Date(entry.createdAt).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
              {ledgerEntries.length === 0 && <p className="text-center text-gray-600 dark:text-gray-400 text-xs py-4">Aucun mouvement comptable.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
