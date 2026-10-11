import React, { useState, useEffect } from 'react';
import { auth } from '../../config/firebase';
import { 
  Wallet as WalletIcon, ArrowDownRight, ArrowUpRight, CheckCircle2, XCircle, 
  Clock, AlertTriangle, ShieldCheck, DollarSign, X, Eye, PlusCircle, 
  UserCheck, ShieldAlert, Sparkles, RefreshCw, FileText, Smartphone, Settings,
  Save, CheckCircle, Archive, ArchiveRestore
} from 'lucide-react';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';

const ProofImage: React.FC<{ objectKeyOrUrl: string; alt: string; className?: string }> = ({ objectKeyOrUrl, alt, className }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!objectKeyOrUrl) return;

    // Repli direct pour les anciennes URLs https:// (bucket public) ou data:
    if (objectKeyOrUrl.startsWith('http://') || objectKeyOrUrl.startsWith('https://') || objectKeyOrUrl.startsWith('data:')) {
      setSignedUrl(objectKeyOrUrl);
      return;
    }

    const fetchSignedUrl = async () => {
      setLoading(true);
      setError(null);
      try {
        const idToken = await auth?.currentUser?.getIdToken();
        const response = await fetch(`/api/admin/wallet/proof-signed-url?key=${encodeURIComponent(objectKeyOrUrl)}`, {
          headers: {
            'Authorization': `Bearer ${idToken}`
          }
        });
        const data = await response.json();
        if (data.success && data.signedUrl) {
          setSignedUrl(data.signedUrl);
        } else {
          setError(data.error || 'Erreur de chargement');
        }
      } catch {
        setError('Erreur réseau');
      } finally {
        setLoading(false);
      }
    };

    fetchSignedUrl();
  }, [objectKeyOrUrl]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-gray-900 rounded-xl border border-gray-800 ${className || 'w-12 h-12'}`}>
        <RefreshCw className="animate-spin w-4 h-4 text-[var(--afrisos-gold)]" />
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div className={`flex items-center justify-center bg-gray-900 rounded-xl border border-gray-800 text-rose-400 text-[9px] p-1 font-mono text-center ${className || 'w-12 h-12'}`}>
        {error || 'Indisponible'}
      </div>
    );
  }

  return (
    <img 
      src={signedUrl} 
      alt={alt} 
      className={className || 'w-12 h-12 object-cover rounded-xl border border-gray-300 dark:border-gray-700 cursor-pointer hover:opacity-80'}
    />
  );
};
import { 
  subscribeToAllTopupRequests, 
  subscribeToGlobalLedger,
  validateTopup,
  requestManualCredit,
  subscribeToWalletConfig,
  saveWalletConfig,
  DEFAULT_WALLET_CONFIG
} from '../../services/walletService';
import { CreditTopupRequest, CreditLedgerEntry, WalletAppConfig } from '../../types';
import { PushNotificationService, PushStatus } from '../../services/PushNotificationService';
import { useAuth } from '../../context/AuthContext';

interface FinanceCenterProps {
  onAddAuditLog: (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => void;
}

export const FinanceCenter: React.FC<FinanceCenterProps> = ({ onAddAuditLog }) => {
  const { user } = useAuth();
  const [deposits, setDeposits] = useState<CreditTopupRequest[]>([]);
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [walletConfig, setWalletConfig] = useState<WalletAppConfig>(DEFAULT_WALLET_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeSubTab, setActiveSubTab] = useState<'deposits' | 'ledger' | 'config' | 'metrics'>('deposits');
  const { archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();
  const [depositFilter, setDepositFilter] = useState<'PENDING' | 'VALIDATED' | 'REJECTED' | 'ARCHIVED' | 'ALL'>('PENDING');

  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);
  const activeDeposits = deposits.filter(d => !isArchived(d.id));
  const archivedDeposits = deposits.filter(d => isArchived(d.id));

  const displayedDeposits = depositFilter === 'ARCHIVED'
    ? archivedDeposits
    : depositFilter === 'ALL'
    ? activeDeposits
    : activeDeposits.filter(d => d.status === depositFilter);

  // Config editing state
  const [minAmountInput, setMinAmountInput] = useState<number>(500);
  const [maxAmountInput, setMaxAmountInput] = useState<number>(500000);
  const [quickAmountsInput, setQuickAmountsInput] = useState<string>("1000, 2000, 5000, 10000");
  const [betaInfoTextInput, setBetaInfoTextInput] = useState<string>("");
  const [depositDelayTextInput, setDepositDelayTextInput] = useState<string>("");
  const [depositWarningTextInput, setDepositWarningTextInput] = useState<string>("");
  const [configSaveSuccess, setConfigSaveSuccess] = useState<string | null>(null);
  const [configSaveError, setConfigSaveError] = useState<string | null>(null);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Modifiable validated amount per request
  const [customAmounts, setCustomAmounts] = useState<Record<string, number>>({});

  // Screenshot preview modal
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Reject modal state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Manual credit modal state
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualUid, setManualUid] = useState('');
  const [manualAmount, setManualAmount] = useState<number | ''>(5000);
  const [manualReason, setManualReason] = useState('');
  const [manualFeedback, setManualFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Push notification state for Founder
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [isPushLoading, setIsPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const checkPushStatus = async () => {
    const status = await PushNotificationService.getPushStatus();
    setPushStatus(status);
  };

  useEffect(() => {
    checkPushStatus();
  }, []);

  const handleTogglePush = async () => {
    setIsPushLoading(true);
    setPushFeedback(null);
    try {
      const uId = user?.id || 'founder';
      if (pushStatus?.subscribed) {
        const res = await PushNotificationService.unsubscribeFromPush(uId);
        if (res.success) {
          setPushFeedback("Notifications push désactivées.");
        } else {
          setPushFeedback(`Erreur désactivation: ${res.error}`);
        }
      } else {
        const res = await PushNotificationService.subscribeToPush(uId);
        if (res.success) {
          setPushFeedback("Notifications push activées avec succès pour cet appareil.");
        } else {
          setPushFeedback(`Erreur activation: ${res.error}`);
        }
      }
    } catch (err: any) {
      setPushFeedback(`Erreur: ${err?.message || 'Inconnue'}`);
    } finally {
      await checkPushStatus();
      setIsPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    setIsPushLoading(true);
    setPushFeedback(null);
    try {
      const uId = user?.id || 'founder';
      const uEmail = user?.email || 'founder@afrisos.org';
      const res = await PushNotificationService.sendTestNotification(uId, undefined, uEmail);
      if (res.success) {
        const count = (res as any).sentCount ?? 1;
        if (count > 0) {
          setPushFeedback(`✓ ${count} appareil(s) atteint(s).`);
        } else {
          setPushFeedback("✗ Aucun appareil abonné, cliquez sur Activer Push.");
        }
      } else {
        setPushFeedback(`✗ Échec : Aucun appareil abonné, cliquez sur Activer Push.`);
      }
    } catch (err: any) {
      setPushFeedback(`✗ Erreur : ${err?.message || 'Inconnue'}`);
    } finally {
      setIsPushLoading(false);
    }
  };

  useEffect(() => {
    const unsubTopups = subscribeToAllTopupRequests((reqs) => {
      setDeposits(reqs);
      setIsLoading(false);
    });
    
    const unsubLedger = subscribeToGlobalLedger((entries) => {
      setLedger(entries);
    });

    const unsubConfig = subscribeToWalletConfig((cfg) => {
      setWalletConfig(cfg);
      setMinAmountInput(cfg.minTopupAmount);
      setMaxAmountInput(cfg.maxTopupAmount);
      setQuickAmountsInput(cfg.quickTopupAmounts.join(', '));
      setBetaInfoTextInput(cfg.betaInfoText || "");
      setDepositDelayTextInput(cfg.depositDelayText || "");
      setDepositWarningTextInput(cfg.depositWarningText || "");
    });

    return () => {
      unsubTopups();
      unsubLedger();
      unsubConfig();
    };
  }, []);

  const handleValidateTopup = async (req: CreditTopupRequest) => {
    if (isActionLoading) return;
    setIsActionLoading(true);

    const amountToValidate = customAmounts[req.id] !== undefined ? customAmounts[req.id] : req.amount;
    const res = await validateTopup(req.id, true, undefined, amountToValidate);
    setIsActionLoading(false);
    
    if (res.success) {
      onAddAuditLog(`Recharge validée : +${amountToValidate} XOF pour l'utilisateur ${req.userId} (Réf: ${req.operatorReference})`, 'security');
    } else {
      alert(`Erreur: ${res.error}`);
    }
  };

  const handleRejectTopup = async (reqId: string, reason: string) => {
    if (!reason.trim()) {
      alert('Le motif de rejet est obligatoire.');
      return;
    }
    if (isActionLoading) return;
    setIsActionLoading(true);
    const res = await validateTopup(reqId, false, reason.trim());
    setIsActionLoading(false);
    
    if (res.success) {
      onAddAuditLog(`Recharge refusée (ID: ${reqId}, Raison: ${reason})`, 'security');
      setRejectingId(null);
      setRejectionReason('');
    } else {
      alert(`Erreur: ${res.error}`);
    }
  };

  const handleManualCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualFeedback(null);

    if (!manualUid.trim()) {
      setManualFeedback({ type: 'error', message: "Identifiant utilisateur (UID) manquant." });
      return;
    }
    if (!manualAmount || Number(manualAmount) <= 0) {
      setManualFeedback({ type: 'error', message: "Le montant doit être supérieur à 0 XOF." });
      return;
    }
    if (!manualReason.trim()) {
      setManualFeedback({ type: 'error', message: "Le motif du crédit manuel est obligatoire." });
      return;
    }

    setIsActionLoading(true);
    try {
      const res = await requestManualCredit(manualUid.trim(), Number(manualAmount), manualReason.trim());
      if (res.success) {
        setManualFeedback({
          type: 'success',
          message: `Crédit de +${Number(manualAmount).toLocaleString('fr-FR')} XOF accordé avec succès.`
        });
        onAddAuditLog(`Crédit manuel: +${manualAmount} XOF pour ${manualUid}. Motif: ${manualReason}`, 'security');
        setTimeout(() => {
          setIsManualModalOpen(false);
          setManualUid('');
          setManualAmount(5000);
          setManualReason('');
          setManualFeedback(null);
        }, 1500);
      } else {
        setManualFeedback({ type: 'error', message: res.error || "Échec du crédit manuel." });
      }
    } catch (err: any) {
      setManualFeedback({ type: 'error', message: err?.message || "Erreur réseau." });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaveSuccess(null);
    setConfigSaveError(null);

    if (minAmountInput <= 0) {
      setConfigSaveError("Le montant minimum doit être supérieur à 0 XOF.");
      return;
    }
    if (maxAmountInput < minAmountInput) {
      setConfigSaveError("Le montant maximum doit être supérieur ou égal au montant minimum.");
      return;
    }

    const parsedQuick = quickAmountsInput
      .split(',')
      .map(s => Number(s.trim()))
      .filter(n => Number.isFinite(n) && n > 0);

    if (parsedQuick.length === 0) {
      setConfigSaveError("Veuillez renseigner au moins un montant rapide valide.");
      return;
    }

    setIsSavingConfig(true);
    try {
      const res = await saveWalletConfig({
        minTopupAmount: minAmountInput,
        maxTopupAmount: maxAmountInput,
        quickTopupAmounts: parsedQuick,
        currency: 'XOF',
        betaInfoText: betaInfoTextInput,
        depositDelayText: depositDelayTextInput,
        depositWarningText: depositWarningTextInput
      });

      if (res.success) {
        setConfigSaveSuccess("Configuration enregistrée dans appConfig/wallet et auditée avec succès.");
        onAddAuditLog(`Configuration Wallet modifiée : Min ${minAmountInput} XOF, Max ${maxAmountInput} XOF, Rapides [${parsedQuick.join(', ')}]`, 'system');
        setTimeout(() => setConfigSaveSuccess(null), 3500);
      } else {
        setConfigSaveError(res.error || "Erreur lors de l'enregistrement de la configuration.");
      }
    } catch (err: any) {
      setConfigSaveError(err.message || "Erreur réseau.");
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Metrics calculations
  const totalVolume = ledger.reduce((acc, t) => acc + (t.status === 'VALIDATED' ? t.amount : 0), 0);
  const pendingDeposits = deposits.filter(d => d.status === 'PENDING');
  const pendingDepositsCount = pendingDeposits.length;
  const validatedDepositsSum = ledger.filter(l => l.type === 'TOPUP').reduce((acc, l) => acc + l.amount, 0);

  // Security risk checks helper
  const getSecurityRiskAlerts = (req: CreditTopupRequest) => {
    const alerts: string[] = [];

    // 1. Référence déjà vue
    const duplicateRef = deposits.filter(d => 
      d.id !== req.id && 
      d.operatorReference && 
      req.operatorReference &&
      d.operatorReference.trim().toUpperCase() === req.operatorReference.trim().toUpperCase()
    );
    if (duplicateRef.length > 0) {
      alerts.push(`⚠️ Référence déjà vue sur ${duplicateRef.length} autre(s) demande(s)`);
    }

    // 2. Même numéro émetteur sur des comptes différents
    const phone = req.senderPhone || req.userPhone;
    if (phone) {
      const otherUsersWithSamePhone = deposits.filter(d => 
        d.id !== req.id && 
        d.userId !== req.userId && 
        (d.senderPhone === phone || d.userPhone === phone)
      );
      if (otherUsersWithSamePhone.length > 0) {
        alerts.push(`⚠️ Même numéro émetteur associé à un autre compte (${otherUsersWithSamePhone.length})`);
      }
    }

    // 3. Montant inhabituel
    if (req.amount >= 50000) {
      alerts.push(`💎 Montant important (≥ 50 000 XOF)`);
    }

    return alerts;
  };

  return (
    <div className="space-y-6 animate-in fade-in text-[var(--afrisos-text)] select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE FINANCIER */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-gold)]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/50 border border-[var(--afrisos-gold)]/50 flex items-center justify-center text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] shadow-2xs shrink-0">
              <WalletIcon className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[var(--afrisos-gold)]/15 text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] border border-[var(--afrisos-gold)]/30">
                  PÔLE 4 · ÉCOSYSTÈME & FINANCES
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  LEDGER FIRESTORE LIVE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[var(--afrisos-text)] tracking-wide mt-1">
                Finances & Trésorerie Souveraine
              </h1>
              <p className="text-xs text-[var(--afrisos-text-secondary)] dark:text-gray-400">
                Supervision des recharges et audit en direct du grand livre comptable AfriSOS sécurisé.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsManualModalOpen(true)}
            className="py-3 px-4 rounded-2xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-dark)] text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <PlusCircle className="w-4 h-4" /> <span>Crédit Manuel</span>
          </button>
        </div>
      </div>

      {/* 2. BLOCS DES CARTES MÉTRIQUES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-amber-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[var(--afrisos-text-secondary)] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Recharges en attente</span>
            <Clock className="w-4 h-4 text-amber-500 animate-spin" />
          </div>
          <span className="text-xl font-serif font-black text-amber-700 dark:text-amber-400">{pendingDepositsCount}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-emerald-500/30 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[var(--afrisos-text-secondary)] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Total Recharges</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-lg font-serif font-black text-emerald-700 dark:text-emerald-400">{validatedDepositsSum.toLocaleString()} XOF</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-gold)]/50 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-[var(--afrisos-text-secondary)] dark:text-gray-400">
            <span className="text-[10px] uppercase font-mono font-bold">Volume Global Ledger</span>
            <DollarSign className="w-4 h-4 text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)]" />
          </div>
          <span className="text-lg font-serif font-black text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)]">{totalVolume.toLocaleString()} XOF</span>
        </div>
      </div>

      {/* 3. SUB-TABS NAVIGATION */}
      <div className="flex p-1.5 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/60 border border-[var(--afrisos-border)] dark:border-gray-800 text-xs gap-1.5 shadow-sm">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'deposits' ? 'bg-[var(--afrisos-gold)] text-black shadow-md font-black' : 'text-[var(--afrisos-text-secondary)] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          💰 Demandes ({deposits.length}) {pendingDepositsCount > 0 && `· ${pendingDepositsCount} PENDING`}
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'ledger' ? 'bg-[var(--afrisos-gold)] text-black shadow-md font-black' : 'text-[var(--afrisos-text-secondary)] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          📜 Grand Livre ({ledger.length})
        </button>
        <button
          onClick={() => setActiveSubTab('config')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'config' ? 'bg-[var(--afrisos-gold)] text-black shadow-md font-black' : 'text-[var(--afrisos-text-secondary)] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          ⚙️ Paramètres Wallet
        </button>
        <button
          onClick={() => setActiveSubTab('metrics')}
          className={`flex-1 py-2.5 rounded-xl font-mono font-bold transition-all min-h-[40px] cursor-pointer ${activeSubTab === 'metrics' ? 'bg-[var(--afrisos-gold)] text-black shadow-md font-black' : 'text-[var(--afrisos-text-secondary)] dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
        >
          📊 Stats
        </button>
      </div>

      {/* SUB-TAB: DEPOSITS */}
      {activeSubTab === 'deposits' && (
        <div className="space-y-3.5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[var(--afrisos-text)]">Demandes de Recharge Wallet</h3>
              <p className="text-[10px] font-mono text-[var(--afrisos-text-secondary)] dark:text-gray-400 font-bold">Vérification manuelle souveraine</p>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(['PENDING', 'VALIDATED', 'REJECTED', 'ARCHIVED', 'ALL'] as const).map(flt => (
                <button
                  key={flt}
                  type="button"
                  onClick={() => setDepositFilter(flt)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                    depositFilter === flt
                      ? 'bg-[var(--afrisos-gold)] text-black font-black'
                      : 'bg-black/5 dark:bg-white/5 text-gray-500 hover:text-black dark:hover:text-white'
                  }`}
                >
                  {flt === 'PENDING' ? `En attente (${activeDeposits.filter(d => d.status === 'PENDING').length})` :
                   flt === 'VALIDATED' ? 'Validées' :
                   flt === 'REJECTED' ? 'Refusées' :
                   flt === 'ARCHIVED' ? `Archivées (${archivedDeposits.length})` : 'Toutes'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3.5">
            {displayedDeposits.map((dep) => {
              const securityAlerts = getSecurityRiskAlerts(dep);
              const currentEditAmount = customAmounts[dep.id] !== undefined ? customAmounts[dep.id] : dep.amount;

              return (
                <div 
                  key={dep.id}
                  className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-border)] dark:border-gray-800 hover:border-[var(--afrisos-gold)]/50 transition-all space-y-3 shadow-sm"
                >
                  {/* HEADER DU CARD */}
                  <div className="flex items-center justify-between border-b border-[var(--afrisos-border)] dark:border-gray-800 pb-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-[var(--afrisos-text)]">{dep.userName || dep.userId}</span>
                        <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500">UID: {dep.userId.slice(0, 10)}...</span>
                      </div>
                      <div className="text-[10px] font-mono text-[var(--afrisos-text-secondary)] dark:text-gray-400">
                        Soumis le : {new Date(dep.createdAt).toLocaleString('fr-FR')}
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                      dep.status === 'VALIDATED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                      dep.status === 'REJECTED' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                      'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                    }`}>
                      {dep.status}
                    </span>
                  </div>

                  {/* ALERTES DE SÉCURITÉ AUTOMATIQUES */}
                  {securityAlerts.length > 0 && (
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                      {securityAlerts.map((alert, idx) => (
                        <div key={idx} className="text-[11px] font-bold text-amber-500 dark:text-amber-400 flex items-center gap-1.5">
                          <span>{alert}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* DETAILS DE LA TRANSACTION */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
                      <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Montant Déclaré</span>
                      <span className="font-mono font-black text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] text-sm">+{dep.amount.toLocaleString('fr-FR')} XOF</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
                      <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Réseau & Émetteur</span>
                      <span className="font-bold text-[var(--afrisos-text)] block">{dep.method}</span>
                      <span className="text-[10px] font-mono text-gray-500">{dep.senderPhone || dep.userPhone}</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
                      <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Titulaire Compte</span>
                      <span className="font-bold text-[var(--afrisos-text)]">{dep.accountName || 'Non précisé'}</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
                      <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Réf & Heure Transfert</span>
                      <span className="font-mono font-black text-[var(--afrisos-text)] text-[11px] block">{dep.operatorReference}</span>
                      <span className="text-[9px] text-gray-500 font-mono">
                        {dep.transferTimestamp ? new Date(dep.transferTimestamp).toLocaleString('fr-FR') : 'Non précisé'}
                      </span>
                    </div>
                  </div>

                  {/* PREUVE / CAPTURE D'ÉCRAN */}
                  {dep.proofMediaUrl && (
                    <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div onClick={() => setPreviewImageUrl(dep.proofMediaUrl || null)}>
                          <ProofImage 
                            objectKeyOrUrl={dep.proofMediaUrl} 
                            alt="Reçu de paiement" 
                            className="w-12 h-12 object-cover rounded-xl border border-gray-300 dark:border-gray-700 cursor-pointer hover:opacity-80"
                          />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[var(--afrisos-text)] block">Capture d'écran du transfert</span>
                          <span className="text-[10px] text-gray-500 font-mono">Cliquez pour agrandir</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setPreviewImageUrl(dep.proofMediaUrl || null)}
                        className="py-1.5 px-3 rounded-xl bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-bold flex items-center gap-1.5 hover:border-[var(--afrisos-gold)]"
                      >
                        <Eye className="w-3.5 h-3.5 text-[var(--afrisos-gold)]" /> Voir reçu
                      </button>
                    </div>
                  )}

                  {/* REJET MOTIF */}
                  {dep.status === 'REJECTED' && dep.rejectionReason && (
                    <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                      <strong>Motif du refus :</strong> {dep.rejectionReason}
                    </div>
                  )}

                  {/* ACTIONS POUR REQUÊTE PENDING */}
                  {dep.status === 'PENDING' && (
                    <div className="space-y-2 pt-2 border-t border-[var(--afrisos-border)] dark:border-gray-800">
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <label className="block text-[10px] uppercase font-mono font-bold text-gray-500 mb-1">
                            Montant validé à créditer (modifiable)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={1}
                              value={currentEditAmount}
                              onChange={(e) => setCustomAmounts({ ...customAmounts, [dep.id]: Number(e.target.value) })}
                              className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] font-mono font-black text-xs focus:border-[var(--afrisos-gold)] outline-none"
                            />
                            <span className="absolute right-3 top-2.5 text-[10px] font-mono text-gray-500">XOF</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleValidateTopup(dep)}
                          disabled={isActionLoading}
                          className="flex-1 px-3 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shadow min-h-[44px] cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Valider (+{currentEditAmount.toLocaleString('fr-FR')} XOF)
                        </button>
                        <button
                          onClick={() => setRejectingId(dep.id)}
                          disabled={isActionLoading}
                          className="px-4 py-3 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/25 transition-all min-h-[44px] cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" /> Refuser
                        </button>

                        {isArchived(dep.id) ? (
                          <button
                            onClick={async () => {
                              await unarchiveDoc(dep.id);
                              onAddAuditLog(`Recharge ${dep.id} restaurée.`, 'security');
                            }}
                            className="px-3 py-3 rounded-xl bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 font-bold text-xs flex items-center justify-center gap-1.5 transition-all min-h-[44px] cursor-pointer"
                          >
                            <ArchiveRestore className="w-4 h-4" /> Désarchiver
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              await archiveDoc(dep.id);
                              onAddAuditLog(`Recharge ${dep.id} archivée.`, 'security');
                            }}
                            className="px-3 py-3 rounded-xl bg-gray-500/15 text-gray-700 dark:text-gray-300 border border-gray-500/30 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-500/25 transition-all min-h-[44px] cursor-pointer"
                            title="Archiver cette demande (retire du badge et de la liste)"
                          >
                            <Archive className="w-4 h-4" /> Archiver
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {dep.status !== 'PENDING' && (
                    <div className="flex justify-end pt-2 border-t border-gray-200 dark:border-gray-800">
                      {isArchived(dep.id) ? (
                        <button
                          onClick={() => unarchiveDoc(dep.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" /> Désarchiver
                        </button>
                      ) : (
                        <button
                          onClick={() => archiveDoc(dep.id)}
                          className="px-3 py-1.5 rounded-xl bg-gray-500/10 text-gray-400 hover:text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" /> Archiver
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {deposits.length === 0 && !isLoading && (
              <p className="text-xs text-[var(--afrisos-text-secondary)] dark:text-gray-400 text-center py-8">Aucune demande de recharge.</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: LEDGER */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[var(--afrisos-text)]">Grand Livre Financier Global</h3>
            <span className="text-[10px] font-mono text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] font-bold">Traçabilité Absolue</span>
          </div>

          <div className="space-y-2.5">
            {ledger.map((entry) => (
              <div 
                key={entry.id}
                className="p-4 rounded-2xl bg-white dark:bg-[var(--afrisos-surface)] border border-[var(--afrisos-border)] dark:border-gray-800 flex items-center justify-between text-xs shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    entry.type === 'TOPUP' || entry.type === 'REFUND' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' :
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  }`}>
                    {entry.type === 'TOPUP' || entry.type === 'REFUND' ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[var(--afrisos-text)]">
                      {entry.type === 'TOPUP' ? 'RECHARGE WALLET' : 
                       entry.type === 'SERVICE_PAYMENT' ? 'ACHAT SERVICE' :
                       entry.type === 'REFUND' ? 'REMBOURSEMENT' : entry.type}
                    </h4>
                    <p className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 font-mono">
                      UID: {entry.userId.slice(0, 10)}... • Par: {entry.validatedBy || 'Système'}
                      {entry.reason && ` • Motif: ${entry.reason}`}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`font-mono font-black block text-sm ${
                    entry.type === 'TOPUP' || entry.type === 'REFUND' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}>
                    {entry.type === 'TOPUP' || entry.type === 'REFUND' ? '+' : '-'}{entry.amount.toLocaleString()} XOF
                  </span>
                  <span className="text-[9px] font-mono text-[var(--afrisos-text-secondary)] dark:text-gray-400">{new Date(entry.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: CONFIGURATION DES BORNES WALLET */}
      {activeSubTab === 'config' && (
        <form onSubmit={handleSaveConfig} className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-gold)]/50 space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[var(--afrisos-gold)]/15 text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)]">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-serif font-black uppercase tracking-wider text-[var(--afrisos-text)]">
                  Configuration Souveraine du Wallet
                </h3>
                <p className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 font-mono">
                  Stockée dans Firestore (collection appConfig/wallet) • Aucune valeur en dur
                </p>
              </div>
            </div>
            {walletConfig.updatedAt && (
              <span className="text-[9px] font-mono text-gray-500">
                Dernière màj : {new Date(walletConfig.updatedAt).toLocaleString('fr-FR')} {walletConfig.updatedBy && `par ${walletConfig.updatedBy}`}
              </span>
            )}
          </div>

          {configSaveSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{configSaveSuccess}</span>
            </div>
          )}

          {configSaveError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{configSaveError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* MINIMUM DE RECHARGE */}
            <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800 space-y-1.5">
              <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400">
                Montant Minimum de Recharge (XOF) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min={1}
                  value={minAmountInput}
                  onChange={(e) => setMinAmountInput(Number(e.target.value))}
                  className="w-full p-3 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] font-mono font-black text-sm focus:border-[var(--afrisos-gold)] outline-none"
                />
                <span className="absolute right-3.5 top-3.5 text-[10px] font-mono text-gray-500 font-bold">XOF</span>
              </div>
              <p className="text-[10px] text-gray-500">
                Valeur par défaut : 500 XOF. Le serveur refusera automatiquement tout montant inférieur.
              </p>
            </div>

            {/* MAXIMUM DE RECHARGE */}
            <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800 space-y-1.5">
              <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400">
                Montant Maximum de Recharge (XOF) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min={minAmountInput}
                  value={maxAmountInput}
                  onChange={(e) => setMaxAmountInput(Number(e.target.value))}
                  className="w-full p-3 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] font-mono font-black text-sm focus:border-[var(--afrisos-gold)] outline-none"
                />
                <span className="absolute right-3.5 top-3.5 text-[10px] font-mono text-gray-500 font-bold">XOF</span>
              </div>
              <p className="text-[10px] text-gray-500">
                Plafond maximum autorisé par demande de recharge.
              </p>
            </div>
          </div>

          {/* MONTANTS RAPIDES PROPOSÉS */}
          <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800 space-y-2 text-xs">
            <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400">
              Boutons de montants rapides proposés aux citoyens (séparés par des virgules) *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: 1000, 2000, 5000, 10000"
              value={quickAmountsInput}
              onChange={(e) => setQuickAmountsInput(e.target.value)}
              className="w-full p-3 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] font-mono font-bold text-xs focus:border-[var(--afrisos-gold)] outline-none"
            />
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-[10px] text-gray-500 font-mono">Aperçu direct :</span>
              {quickAmountsInput.split(',').map((val, idx) => {
                const num = Number(val.trim());
                if (!Number.isFinite(num) || num <= 0) return null;
                return (
                  <span key={idx} className="px-2.5 py-1 rounded-lg bg-[var(--afrisos-gold)]/15 text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] font-mono font-bold text-[10px] border border-[var(--afrisos-gold)]/30">
                    {num.toLocaleString('fr-FR')} XOF
                  </span>
                );
              })}
            </div>
          </div>

          {/* TEXTES DE COMMUNICATION BÊTA & AVERTISSEMENT */}
          <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800 space-y-3 text-xs">
            <h4 className="text-[11px] font-bold uppercase font-mono text-[var(--afrisos-gold)]">
              Textes officiels d'information et de prudence (Wallet)
            </h4>

            <div>
              <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400 mb-1">
                Message d'information Bêta (Pop-up "Info bêta")
              </label>
              <textarea
                rows={2}
                value={betaInfoTextInput}
                onChange={(e) => setBetaInfoTextInput(e.target.value)}
                placeholder="Ex: AfriSOS est actuellement en phase bêta test. Le rechargement du wallet se fait manuellement."
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] text-xs focus:border-[var(--afrisos-gold)] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400 mb-1">
                  Délai indicatif de validation
                </label>
                <input
                  type="text"
                  value={depositDelayTextInput}
                  onChange={(e) => setDepositDelayTextInput(e.target.value)}
                  placeholder="Ex: 1 à 2 heures ouvrées"
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] text-xs focus:border-[var(--afrisos-gold)] outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-[var(--afrisos-text-secondary)] dark:text-gray-400 mb-1">
                  Avertissement de prudence
                </label>
                <input
                  type="text"
                  value={depositWarningTextInput}
                  onChange={(e) => setDepositWarningTextInput(e.target.value)}
                  placeholder="Ex: N'envoyez jamais d'argent à un autre numéro..."
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-[var(--afrisos-text)] text-xs focus:border-[var(--afrisos-gold)] outline-none"
                />
              </div>
            </div>
          </div>

          {/* PUSH NOTIFICATIONS FONDATEUR (ALERTES RECHARGES) */}
          <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800 space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-[11px] font-bold uppercase font-mono text-[var(--afrisos-gold)]">
                Abonnement Push Fondateur (Alerte Téléphone)
              </h4>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 ${
                pushStatus?.subscribed 
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' 
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              }`}>
                <span className={`w-2 h-2 rounded-full ${pushStatus?.subscribed ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                {pushStatus?.subscribed ? 'Notifications activées' : 'Notifications désactivées'}
              </span>
            </div>

            <p className="text-[11px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 leading-relaxed">
              Activez les notifications push VAPID sur cet appareil pour recevoir une alerte instantanée dès qu'un citoyen soumet une nouvelle demande de recharge.
            </p>

            {pushFeedback && (
              <div className="p-2.5 rounded-xl bg-[var(--afrisos-gold)]/10 border border-[var(--afrisos-gold)]/30 text-[11px] text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)] font-mono">
                {pushFeedback}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={handleTogglePush}
                disabled={isPushLoading}
                className="py-2 px-3.5 rounded-xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-dark)] text-black font-black text-xs shadow-xs active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
              >
                {pushStatus?.subscribed ? 'Désactiver Push' : 'Activer Push sur cet appareil'}
              </button>

              <button
                type="button"
                onClick={handleTestPush}
                disabled={isPushLoading || !pushStatus?.subscribed}
                className="py-2 px-3.5 rounded-xl bg-white/10 dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-700 text-[var(--afrisos-text)] font-bold text-xs hover:border-[var(--afrisos-gold)] shadow-xs active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
              >
                Tester Notification Push
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSavingConfig}
            className="w-full py-3.5 rounded-2xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-dark)] text-black font-black text-xs shadow-lg active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            {isSavingConfig ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Enregistrement dans appConfig/wallet...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Enregistrer la Configuration du Wallet
              </>
            )}
          </button>
        </form>
      )}

      {/* SUB-TAB: METRICS */}
      {activeSubTab === 'metrics' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-gold)]/50 space-y-4 shadow-sm">
          <h3 className="text-xs font-serif font-black uppercase text-[var(--afrisos-gold-dark)] dark:text-[var(--afrisos-gold)]">Indicateurs Financiers AfriSOS</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800">
              <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Total Recharges Validées</span>
              <span className="text-base font-serif font-black text-emerald-700 dark:text-emerald-400">{validatedDepositsSum.toLocaleString()} XOF</span>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--afrisos-bg)] dark:bg-black/40 border border-[var(--afrisos-border)] dark:border-gray-800">
              <span className="text-[10px] text-[var(--afrisos-text-secondary)] dark:text-gray-400 block font-mono">Volume Total Ledger</span>
              <span className="text-base font-serif font-black text-amber-700 dark:text-amber-400">{totalVolume.toLocaleString()} XOF</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: IMAGE PREVIEW */}
      {previewImageUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="relative max-w-2xl w-full bg-[var(--afrisos-surface)] border border-[var(--afrisos-gold)] rounded-3xl p-4 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-800">
              <h3 className="text-xs font-black uppercase text-[var(--afrisos-gold)] flex items-center gap-2">
                <Eye className="w-4 h-4" /> Reçu de transfert
              </h3>
              <button onClick={() => setPreviewImageUrl(null)} className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex items-center justify-center bg-black/60 rounded-2xl p-2">
              <ProofImage 
                objectKeyOrUrl={previewImageUrl} 
                alt="Reçu" 
                className="max-h-[70vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECTION (MOTIF OBLIGATOIRE) */}
      {rejectingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[var(--afrisos-surface)] light:bg-[var(--afrisos-surface-card)] text-white light:text-[var(--afrisos-text)] border border-rose-500/50 rounded-3xl p-5 space-y-4 shadow-2xl">
            <h3 className="text-xs font-black uppercase text-rose-500 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" /> Motif Obligatoire du Refus
            </h3>
            <p className="text-[11px] text-gray-400">
              Ce motif sera visible par le citoyen dans son historique de recharge.
            </p>
            <textarea
              required
              rows={3}
              placeholder="Ex: Référence introuvable sur les relevés Wave ou capture d'écran illisible."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full p-3 rounded-xl bg-black light:bg-[var(--afrisos-bg)] border border-gray-800 light:border-[var(--afrisos-border)] text-xs text-white light:text-[var(--afrisos-text)] focus:outline-none focus:border-rose-400"
            />
            <div className="flex gap-2">
              <button
                onClick={() => handleRejectTopup(rejectingId, rejectionReason)}
                disabled={isActionLoading || !rejectionReason.trim()}
                className="flex-1 py-3 rounded-xl bg-rose-500 text-white font-extrabold text-xs shadow min-h-[44px] disabled:opacity-50 cursor-pointer active:scale-95"
              >
                Confirmer le Refus
              </button>
              <button
                onClick={() => { setRejectingId(null); setRejectionReason(''); }}
                disabled={isActionLoading}
                className="px-4 py-3 rounded-xl bg-gray-800 light:bg-[var(--afrisos-surface-elevated)] text-gray-300 light:text-[var(--afrisos-text)] font-bold text-xs min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CRÉDIT MANUEL PAR LE FONDATEUR */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <form onSubmit={handleManualCreditSubmit} className="w-full max-w-md bg-[var(--afrisos-surface)] border-2 border-[var(--afrisos-gold)] rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[var(--afrisos-gold)]/20 text-[var(--afrisos-gold)]">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase text-[var(--afrisos-gold)]">Crédit Manuel Souverain</h3>
                  <p className="text-[10px] text-gray-400">Attribution directe de crédits à un compte</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {manualFeedback && (
              <div className={`p-3 rounded-xl text-xs ${manualFeedback.type === 'success' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'}`}>
                {manualFeedback.message}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-gray-400 mb-1">
                  Identifiant Utilisateur Cible (auth.uid) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: u_abc123 ou UID Firebase"
                  value={manualUid}
                  onChange={(e) => setManualUid(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white font-mono focus:border-[var(--afrisos-gold)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-gray-400 mb-1">
                  Montant à créditer (XOF) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={manualAmount}
                  onChange={(e) => setManualAmount(Number(e.target.value))}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white font-mono font-black focus:border-[var(--afrisos-gold)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-gray-400 mb-1">
                  Motif obligatoire (Traçabilité Comptable) *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Ex: Geste commercial suite incident technique, régularisation virement direct..."
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-white focus:border-[var(--afrisos-gold)] outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={isActionLoading}
                className="flex-1 py-3.5 rounded-2xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-dark)] text-black font-black text-xs shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isActionLoading ? 'Traitement sécurisé...' : 'Confirmer le Crédit'}
              </button>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                disabled={isActionLoading}
                className="px-4 py-3.5 rounded-2xl bg-white/10 text-gray-300 font-bold text-xs"
              >
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
