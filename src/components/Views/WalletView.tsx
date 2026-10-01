import React, { useState, useEffect } from 'react';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, 
  ShieldCheck, AlertCircle, Plus, Send, CheckCircle2, X, Clock,
  ShoppingCart, RefreshCw, FileText, Lock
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
  isServiceActive
} from '../../services/walletService';
import { 
  PaymentMethodType, 
  AfriSOSCreditAccount, 
  CreditLedgerEntry, 
  ServiceCatalogItem,
  CreditTopupRequest,
  PurchasedService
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
  onBack 
}) => {
  // Wallet Sub-Feature Hooks
  const balanceSub = useSubFeature('wallet_balance');
  const rechargeSub = useSubFeature('wallet_recharge');
  const historySub = useSubFeature('wallet_history');

  const [creditAccount, setCreditAccount] = useState<AfriSOSCreditAccount>({
    userId, availableCredits: 0, heldCredits: 0, currency: 'XOF', updatedAt: ''
  });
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
  const [rechargeReference, setRechargeReference] = useState('');
  const [isSubmittingTopup, setIsSubmittingTopup] = useState(false);
  const [rechargeFeedback, setRechargeFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    topupId?: string;
  } | null>(null);

  const [paymentConfigs, setPaymentConfigs] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(getPaymentMethodsConfig());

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

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRechargeFeedback(null);

    const finalAmount = customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount;
    if (!finalAmount || finalAmount <= 0) {
      setRechargeFeedback({ type: 'error', message: 'Montant invalide.' });
      return;
    }

    if (!rechargeReference.trim()) {
      setRechargeFeedback({ type: 'error', message: 'Référence obligatoire.' });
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
          message: 'Demande enregistrée. Crédit disponible après validation.',
          topupId: res.topupId
        });
        setRechargeReference('');
      } else {
        setRechargeFeedback({ type: 'error', message: res.error || 'Erreur.' });
      }
    } catch (err: any) {
      setRechargeFeedback({ type: 'error', message: err.message || 'Erreur.' });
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
              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-amber-300 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <Clock className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Recharge en attente ({pendingRecharges.length})</span>
                </div>
                {pendingRecharges.map(r => (
                  <div key={r.id} className="text-[10px] opacity-80">{r.amount.toLocaleString()} XOF via {r.method}</div>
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
                    {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()}
                  </div>
                </div>
              ))}
              {ledgerEntries.length === 0 && <p className="text-center text-gray-600 text-[11px] italic">Aucun mouvement.</p>}
            </div>
          </div>
        )}

        {activeTab === 'recharge' && (
          <form onSubmit={handleRechargeSubmit} className="p-5 rounded-3xl bg-black border border-[#D4AF37]/30 space-y-4">
            <h3 className="text-xs font-black uppercase text-[#D4AF37]">Recharger mon Crédit</h3>
            
            {rechargeFeedback && (
              <div className={`p-3 rounded-xl text-[11px] ${rechargeFeedback.type === 'success' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                {rechargeFeedback.message}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] text-gray-500 mb-2 uppercase font-bold">1. Montant (XOF)</label>
                <div className="grid grid-cols-4 gap-2">
                  {[2000, 5000, 10000, 25000].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => { setRechargeAmount(amt); setCustomRechargeAmount(''); }}
                      className={`py-2 rounded-lg font-mono text-[11px] font-bold border ${rechargeAmount === amt && !customRechargeAmount ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-white/5 text-gray-400 border-gray-800'}`}
                    >
                      {amt / 1000}k
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-gray-500 mb-2 uppercase font-bold">2. Opérateur</label>
                <div className="grid grid-cols-2 gap-2">
                  {['WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY'].map(op => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setRechargeMethod(op as PaymentMethodType)}
                      className={`py-2 px-3 rounded-lg text-[10px] font-bold border text-left ${rechargeMethod === op ? 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]' : 'bg-white/5 text-gray-400 border-gray-800'}`}
                    >
                      {op.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {selectedOperatorConfig?.phoneNumber && (
                <div className="p-3 rounded-xl bg-[#16140E] border border-[#D4AF37]/20 text-[10px] text-amber-200">
                  Transférez <strong>{(customRechargeAmount ? Number(customRechargeAmount) : rechargeAmount).toLocaleString()} XOF</strong> au :
                  <div className="text-xs font-black text-[#D4AF37] mt-1 select-all">{selectedOperatorConfig.phoneNumber}</div>
                </div>
              )}

              <input
                type="text"
                required
                placeholder="Référence SMS de transaction"
                value={rechargeReference}
                onChange={e => setRechargeReference(e.target.value)}
                className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white text-xs focus:border-[#D4AF37] outline-none font-mono"
              />

              <button
                type="submit"
                disabled={isSubmittingTopup || !isSelectedMethodUsable}
                className="w-full py-3.5 rounded-2xl bg-[#D4AF37] text-black font-black text-xs active:scale-95 transition-all disabled:opacity-50"
              >
                {isSubmittingTopup ? 'Envoi...' : 'Déclarer le Paiement'}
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
                        <div className="text-sm font-bold text-red-400">{checkoutResult.error || "Erreur lors de l'achat."}</div>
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
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase text-gray-500">Historique complet du Grand Livre</h3>
            {ledgerEntries.map(entry => (
              <div key={entry.id} className="p-3.5 rounded-2xl bg-white/5 border border-gray-800 flex justify-between items-center text-xs">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${entry.type === 'TOPUP' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-[#D4AF37]/10 text-[#D4AF37]'}`}>
                    {entry.type === 'TOPUP' ? <ArrowDownRight className="w-4 h-4"/> : <ArrowUpRight className="w-4 h-4"/>}
                  </div>
                  <div>
                    <div className="font-bold">{entry.type}</div>
                    <div className="text-[9px] text-gray-500 font-mono">{entry.id.slice(0, 12)}...</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-mono font-black ${entry.type === 'TOPUP' ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
                    {entry.type === 'TOPUP' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                  </div>
                  <div className="text-[9px] text-gray-500">{new Date(entry.createdAt).toLocaleString()}</div>
                </div>
              </div>
            ))}
            {ledgerEntries.length === 0 && <p className="text-center text-gray-600 text-xs py-10">Aucun historique disponible.</p>}
          </div>
        )}
      </div>
    </PageContainer>
  );
};
