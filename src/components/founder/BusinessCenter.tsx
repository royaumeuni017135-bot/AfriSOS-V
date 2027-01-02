import React, { useState, useEffect } from 'react';
import { auth } from '../../config/firebase';
import {
  Smartphone,
  CheckCircle2,
  Crown,
  X,
  Edit3,
  ShieldCheck,
  AlertTriangle,
  Clock,
  ArrowRight,
  Check,
  Ban,
  UserCheck,
  FileText,
  AlertCircle,
  RefreshCw,
  Info,
  Archive,
  ArchiveRestore,
  Eye
} from 'lucide-react';
import { FamilyService } from '../../services/FamilyService';
import {
  getPaymentMethodsConfig,
  savePaymentMethodConfig,
  subscribePaymentMethods,
  PaymentMethodConfig,
  PaymentMethodStatus,
  PaymentMethodId
} from '../../services/businessService';
import { SubscriptionService } from '../../services/SubscriptionService';
import { SubscriptionRequest, UserSubscription, BusinessAccount } from '../../types';
import { BUSINESS_PLANS, formatXof } from '../../config/businessPlans';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { getAllBusinessesFirestore, setBusinessVerificationStatus, setBusinessSectorLabelStatus } from '../../services/proBusinessService';
import { PublicBadgeService } from '../../services/PublicBadgeService';
import { VerificationCenter } from './VerificationCenter';
import { QuoteRequestsPanel } from './QuoteRequestsPanel';


const ProofImage: React.FC<{ objectKeyOrUrl?: string; alt: string; className?: string; onClick?: () => void }> = ({ objectKeyOrUrl, alt, className, onClick }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!objectKeyOrUrl) return;

    if (objectKeyOrUrl.startsWith('http://') || objectKeyOrUrl.startsWith('https://') || objectKeyOrUrl.startsWith('data:')) {
      setSignedUrl(objectKeyOrUrl);
      return;
    }

    const fetchSignedUrl = async () => {
      setLoading(true);
      setError(null);
      try {
        const idToken = await auth?.currentUser?.getIdToken();
        const response = await fetch(`/api/admin/boutique/proof-signed-url?key=${encodeURIComponent(objectKeyOrUrl)}`, {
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

  if (!objectKeyOrUrl) {
    return (
      <div className={`flex items-center justify-center bg-[#FAF7F0] dark:bg-[#050505] rounded-xl border border-[#D4AF37]/30 text-[#57524D] dark:text-slate-400 text-[10px] p-1 font-mono text-center ${className || 'w-16 h-16'}`}>
        Aucun reçu
      </div>
    );
  }

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-[#FAF7F0] dark:bg-[#050505] rounded-xl border border-[#D4AF37]/30 ${className || 'w-16 h-16'}`}>
        <RefreshCw className="animate-spin w-4 h-4 text-[#D4AF37]" />
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div className={`flex items-center justify-center bg-[#FAF7F0] dark:bg-[#050505] rounded-xl border border-[#D4AF37]/30 text-rose-500 text-[9px] p-1 font-mono text-center ${className || 'w-16 h-16'}`}>
        {error || 'Indisponible'}
      </div>
    );
  }

  return (
    <div className="relative group cursor-pointer" onClick={onClick}>
      <img 
        src={signedUrl} 
        alt={alt} 
        className={className || 'w-16 h-16 object-cover rounded-xl border border-[#D4AF37]/30 group-hover:opacity-80 transition-opacity'}
      />
      <div className="absolute inset-0 bg-black/30 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
        <Eye className="w-4 h-4" />
      </div>
    </div>
  );
};

interface BusinessCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const BusinessCenter: React.FC<BusinessCenterProps> = ({ triggerQuickAction }) => {
  // Real family plans metrics calculated dynamically from user actions
  const familyMetrics = FamilyService.getFamilyMetrics();

  // Dynamic Payment Methods State loaded from single source of truth
  const [paymentMethods, setPaymentMethods] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(
    getPaymentMethodsConfig()
  );
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodConfig | null>(null);
  const [editingPhone, setEditingPhone] = useState<string>('');
  const [editingStatus, setEditingStatus] = useState<PaymentMethodStatus>('ACTIVE');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);

  // Manual Subscriptions Management State (Firestore real-time)
  const [subscriptionRequests, setSubscriptionRequests] = useState<SubscriptionRequest[]>([]);
  const [activeSubscriptions, setActiveSubscriptions] = useState<UserSubscription[]>([]);

  // Action Modals & Receipt Preview State
  const [approveConfirmReq, setApproveConfirmReq] = useState<SubscriptionRequest | null>(null);
  const [rejectingReq, setRejectingReq] = useState<SubscriptionRequest | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState<string>('');
  const [deactivatingSub, setDeactivatingSub] = useState<UserSubscription | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const [isActionProcessing, setIsActionProcessing] = useState<boolean>(false);
  const [actionFeedbackMsg, setActionFeedbackMsg] = useState<string | null>(null);

  // Businesses & RCCM Verification State
  const [businessesList, setBusinessesList] = useState<BusinessAccount[]>([]);

  const loadBusinesses = async () => {
    const list = await getAllBusinessesFirestore();
    setBusinessesList(list.filter(b => !b.isSandbox));
  };


  useEffect(() => {
    loadBusinesses();
    const unsubMethods = subscribePaymentMethods((configs) => {
      setPaymentMethods(configs);
    });

    const unsubRequests = SubscriptionService.subscribeAllRequests((requests) => {
      setSubscriptionRequests(requests);
    });

    const unsubSubs = SubscriptionService.subscribeActiveSubscriptions((subs) => {
      setActiveSubscriptions(subs);
    });

    return () => {
      unsubMethods();
      unsubRequests();
      unsubSubs();
    };
  }, []);

  const handleVerifyBusiness = async (biz: BusinessAccount) => {
    setIsActionProcessing(true);
    try {
      await setBusinessVerificationStatus(biz.id, 'verified');
      await PublicBadgeService.setBadge(biz.ownerUserId, { companyName: biz.companyName });
      setActionFeedbackMsg(`✓ Statut VÉRIFIÉ et badge public accordés à ${biz.companyName}`);
      await loadBusinesses();
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || 'Échec de la vérification.'}`);
    } finally {
      setIsActionProcessing(false);
    }
  };

  const handleSectorDecision = async (biz: BusinessAccount, decision: 'approved' | 'rejected') => {
    setIsActionProcessing(true);
    try {
      await setBusinessSectorLabelStatus(biz.id, decision);
      setActionFeedbackMsg(decision === 'approved' ? `✓ Activité « ${biz.sectorLabel} » validée pour ${biz.companyName}` : `✓ Activité « ${biz.sectorLabel} » refusée pour ${biz.companyName}`);
      await loadBusinesses();
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || 'Échec de la décision.'}`);
    } finally {
      setIsActionProcessing(false);
    }
  };

  const handleRejectBusiness = async (biz: BusinessAccount) => {
    setIsActionProcessing(true);
    try {
      await setBusinessVerificationStatus(biz.id, 'rejected');
      await PublicBadgeService.removeBadge(biz.ownerUserId);
      setActionFeedbackMsg(`✓ Statut REJETÉ pour ${biz.companyName}`);
      await loadBusinesses();
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || 'Échec du rejet.'}`);
    } finally {
      setIsActionProcessing(false);
    }
  };


  const handleOpenEdit = (method: PaymentMethodConfig) => {
    setSelectedMethod(method);
    setEditingPhone(method.phoneNumber || '');
    setEditingStatus(method.status);
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  const handleSave = async () => {
    if (!selectedMethod) return;
    if (selectedMethod.id === 'pi_spi' && editingStatus === 'ACTIVE' && !editingPhone.trim()) {
      setSaveErrorMsg("Veuillez saisir l'alias PI-SPI avant d'activer l'interrupteur.");
      return;
    }
    setIsSaving(true);
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
    try {
      await savePaymentMethodConfig(selectedMethod.id, {
        phoneNumber: editingPhone.trim(),
        alias: selectedMethod.id === 'pi_spi' ? editingPhone.trim() : undefined,
        status: selectedMethod.id === 'pi_spi' && !editingPhone.trim() ? 'INACTIVE' : editingStatus
      });
      triggerQuickAction(`Moyen ${selectedMethod.name} mis à jour : ${editingStatus}`);
      setSaveSuccessMsg('Modifications enregistrées avec succès dans Firestore.');
      setTimeout(() => {
        setSelectedMethod(null);
        setSaveSuccessMsg(null);
      }, 800);
    } catch (err: any) {
      console.error('Error saving payment method configuration:', err);
      setSaveErrorMsg(`Échec de la mise à jour Firestore : ${err?.message || 'Permission administrateur requise'}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Execution: Approve Request
  const handleConfirmApprove = async () => {
    if (!approveConfirmReq) return;
    setIsActionProcessing(true);
    setActionFeedbackMsg(null);
    try {
      const res = await SubscriptionService.approveRequest(
        approveConfirmReq.id,
        'SUPREME_FOUNDER'
      );
      if (res.success) {
        triggerQuickAction(`Abonnement ${approveConfirmReq.planId} activé pour ${approveConfirmReq.userEmail}`);
        setActionFeedbackMsg(`✓ Abonnement activé avec succès pour ${approveConfirmReq.userEmail}`);
        setApproveConfirmReq(null);
        setTimeout(() => setActionFeedbackMsg(null), 4000);
      } else {
        setActionFeedbackMsg(`Erreur : ${res.error}`);
      }
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || "Échec de l'activation."}`);
    } finally {
      setIsActionProcessing(false);
    }
  };

  // Execution: Reject Request
  const handleConfirmReject = async () => {
    if (!rejectingReq) return;
    const cleanReason = rejectionReasonInput.trim();
    if (!cleanReason) {
      setActionFeedbackMsg('Le motif du rejet est obligatoire.');
      return;
    }

    setIsActionProcessing(true);
    setActionFeedbackMsg(null);
    try {
      const res = await SubscriptionService.rejectRequest(
        rejectingReq.id,
        cleanReason,
        'SUPREME_FOUNDER'
      );
      if (res.success) {
        triggerQuickAction(`Demande d'abonnement refusée pour ${rejectingReq.userEmail}`);
        setActionFeedbackMsg(`✓ Demande refusée avec succès.`);
        setRejectingReq(null);
        setRejectionReasonInput('');
        setTimeout(() => setActionFeedbackMsg(null), 4000);
      } else {
        setActionFeedbackMsg(`Erreur : ${res.error}`);
      }
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || 'Échec du rejet.'}`);
    } finally {
      setIsActionProcessing(false);
    }
  };

  // Execution: Cancel Active Subscription
  const handleConfirmDeactivate = async () => {
    if (!deactivatingSub) return;
    setIsActionProcessing(true);
    setActionFeedbackMsg(null);
    try {
      const res = await SubscriptionService.cancelSubscription(
        deactivatingSub.userId,
        'SUPREME_FOUNDER'
      );
      if (res.success) {
        triggerQuickAction(`Abonnement annulé pour ${deactivatingSub.userId}`);
        setActionFeedbackMsg(`✓ Abonnement désactivé avec succès.`);
        setDeactivatingSub(null);
        setTimeout(() => setActionFeedbackMsg(null), 4000);
      } else {
        setActionFeedbackMsg(`Erreur : ${res.error}`);
      }
    } catch (err: any) {
      setActionFeedbackMsg(`Erreur : ${err?.message || 'Échec de la désactivation.'}`);
    } finally {
      setIsActionProcessing(false);
    }
  };

  const methodsList: PaymentMethodConfig[] = [
    paymentMethods.wave,
    paymentMethods.orange_money,
    paymentMethods.mtn_momo,
    paymentMethods.moov_money,
    paymentMethods.pi_spi
  ].filter(Boolean);

  const { archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();
  const [subReqFilter, setSubReqFilter] = useState<'PENDING' | 'ARCHIVED'>('PENDING');

  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);
  const activePendingRequests = subscriptionRequests.filter((r) => r.status === 'PENDING' && !isArchived(r.id));
  const archivedRequests = subscriptionRequests.filter((r) => isArchived(r.id));
  const displayedRequests = subReqFilter === 'ARCHIVED' ? archivedRequests : activePendingRequests;
  const pendingRequests = activePendingRequests;
  const historyRequests = subscriptionRequests.filter((r) => r.status !== 'PENDING' && !isArchived(r.id));

  // Duplicate transactionRef detection
  const refCountMap = new Map<string, number>();
  subscriptionRequests.forEach((r) => {
    const norm = (r.transactionRef || '').trim().toUpperCase();
    if (norm) {
      refCountMap.set(norm, (refCountMap.get(norm) || 0) + 1);
    }
  });

  const getStatusBadge = (status: PaymentMethodStatus) => {
    switch (status) {
      case 'ACTIVE':
        return {
          label: '● Actif',
          classes: 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
        };
      case 'INACTIVE':
        return {
          label: '○ Inactif',
          classes: 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
        };
      case 'MAINTENANCE':
        return {
          label: '⚠ Maintenance',
          classes: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
        };
      case 'COMING_SOON':
        return {
          label: '⏳ Bientôt',
          classes: 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30'
        };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none min-w-0 max-w-full">
      <QuoteRequestsPanel />

      {/* 1. EN-TÊTE SOUVERAIN DU BUSINESS & MONÉTISATION */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-xl relative overflow-hidden space-y-4 transition-colors min-w-0 max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Crown className="w-6 h-6 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 4 · ÉCOSYSTÈME & BUSINESS
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  MONÉTISATION MANUELLE BÊTA
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1 truncate">
                Business, Abonnements & Passerelles
              </h1>
              <p className="text-xs text-[#57524D] dark:text-slate-400">
                Gouvernance souveraine des demandes d'abonnement, validation manuelle des paiements Mobile Money et numéros officiels.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#D4AF37]/30 text-xs font-mono font-bold text-[#8A6A12] dark:text-amber-400">
              {pendingRequests.length} Demande(s) PENDING
            </span>
          </div>
        </div>

        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* Global Feedback Banner */}
      {actionFeedbackMsg && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/50 text-[#171513] dark:text-white text-xs font-bold flex items-center justify-between shadow-xl animate-in fade-in">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#D4AF37]" />
            <span>{actionFeedbackMsg}</span>
          </div>
          <button onClick={() => setActionFeedbackMsg(null)} className="text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. SECTION DEMANDES D'ABONNEMENT PENDING (RÉEL SUR FIRESTORE) */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-4 shadow-xl min-w-0 max-w-full">
        <div className="border-b border-[#D4AF37]/20 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D4AF37] animate-spin" />
              <span>Demandes d'Abonnement en Attente ({pendingRequests.length})</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">
              Vérifiez la réception effective du paiement Mobile Money et la capture du reçu avant d'activer le forfait.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSubReqFilter('PENDING')}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                  subReqFilter === 'PENDING'
                    ? 'bg-[#D4AF37] text-black font-black'
                    : 'bg-[#FAF7F0] dark:bg-white/5 text-[#57524D] dark:text-gray-400 hover:text-white'
                }`}
              >
                En attente ({activePendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setSubReqFilter('ARCHIVED')}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                  subReqFilter === 'ARCHIVED'
                    ? 'bg-[#D4AF37] text-black font-black'
                    : 'bg-[#FAF7F0] dark:bg-white/5 text-[#57524D] dark:text-gray-400 hover:text-white'
                }`}
              >
                Archivées ({archivedRequests.length})
              </button>
            </div>
            <span className="text-[10px] font-mono font-bold text-[#8A6A12] dark:text-amber-400 bg-[#D4AF37]/15 px-3 py-1 rounded-full border border-[#D4AF37]/30">
              Temps Réel Firestore
            </span>
          </div>
        </div>

        {displayedRequests.length === 0 ? (
          <div className="p-8 text-center bg-[#FAF7F0] dark:bg-[#050505] rounded-2xl border border-[#D4AF37]/30 space-y-1">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto opacity-80" />
            <p className="text-xs font-bold text-[#171513] dark:text-white">
              {subReqFilter === 'ARCHIVED' ? 'Aucune demande archivée.' : 'Aucune demande d\'abonnement en attente'}
            </p>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">Toutes les soumissions de paiement citoyennes ont été vérifiées.</p>
          </div>
        ) : (
          <div className="space-y-3 min-w-0 max-w-full">
            {displayedRequests.map((req) => {
              const normRef = (req.transactionRef || '').trim().toUpperCase();
              const isDuplicateRef = (refCountMap.get(normRef) || 0) > 1;

              return (
                <div
                  key={req.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 min-w-0 max-w-full ${
                    isDuplicateRef
                      ? 'bg-amber-500/10 border-amber-500/60 shadow-md'
                      : 'bg-[#FAF7F0] dark:bg-[#050505] border-[#D4AF37]/30'
                  }`}
                >
                  {/* Duplicate Ref Warning */}
                  {isDuplicateRef && (
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        ⚠️ ATTENTION : La référence SMS "{req.transactionRef}" est identique sur plusieurs demandes (Risque de doublon !).
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D4AF37]/20 pb-2.5 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-xs text-[#171513] dark:text-white font-mono truncate">
                          {req.userEmail}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40">
                          {BUSINESS_PLANS[req.planId]?.name || req.planId} ({req.billingPeriod === 'yearly' ? 'Annuel' : 'Mensuel'})
                        </span>
                      </div>
                      <span className="text-[10px] text-[#57524D] dark:text-slate-400 font-mono block mt-0.5">
                        Soumis le : {new Date(req.createdAt).toLocaleString('fr-FR')} • ID: {req.id}
                      </span>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <span className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400 block">
                        {req.amountXof.toLocaleString('fr-FR')} FCFA
                      </span>
                      <span className="text-[10px] font-mono text-[#8A6A12] dark:text-[#D4AF37] uppercase font-bold">
                        Via {req.paymentMethod.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* Payment Details & Proof Receipt Row */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 min-w-0">
                    {/* Proof Receipt Screenshot */}
                    <div className="shrink-0 flex flex-col items-center gap-1">
                      <ProofImage 
                        objectKeyOrUrl={req.proofMediaUrl} 
                        alt="Reçu de transfert" 
                        className="w-16 h-16 object-cover rounded-xl border border-[#D4AF37]/30 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => req.proofMediaUrl && setPreviewImageUrl(req.proofMediaUrl)}
                      />
                      <span className="text-[9px] font-mono text-[#8A6A12] dark:text-[#D4AF37] font-bold">Reçu (cliquer)</span>
                    </div>

                    {/* Transaction Fields Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono w-full min-w-0">
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Compte Payeur :</span>
                        <strong className="text-[#171513] dark:text-white truncate block">{req.payerName || req.userEmail}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Téléphone Payeur :</span>
                        <strong className="text-[#171513] dark:text-white">{req.payerPhone}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Réf. SMS Transaction :</span>
                        <strong className="text-[#8A6A12] dark:text-[#D4AF37] font-bold">{req.transactionRef}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Opérateur :</span>
                        <strong className="text-[#171513] dark:text-white">{req.paymentMethod.toUpperCase()}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Montant Calculé :</span>
                        <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{req.amountXof.toLocaleString('fr-FR')} FCFA</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#57524D] dark:text-slate-400 uppercase block">Date Transfert :</span>
                        <strong className="text-[#171513] dark:text-white">
                          {req.transferTimestamp ? new Date(req.transferTimestamp).toLocaleString('fr-FR') : new Date(req.createdAt).toLocaleString('fr-FR')}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      onClick={() => setApproveConfirmReq(req)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow active:scale-95 transition-all cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> <span>Activer l'abonnement</span>
                    </button>
                    <button
                      onClick={() => {
                        setRejectingReq(req);
                        setRejectionReasonInput('Référence de transaction ou paiement Mobile Money non reçu.');
                      }}
                      className="py-2.5 px-4 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-600 dark:text-red-300 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                    >
                      <Ban className="w-4 h-4" /> <span>Refuser</span>
                    </button>
                    {isArchived(req.id) ? (
                      <button
                        onClick={async () => {
                          await unarchiveDoc(req.id);
                          triggerQuickAction('Demande restaurée dans la liste active.');
                        }}
                        className="py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>Désarchiver</span>
                      </button>
                    ) : (
                      <button
                        onClick={async () => {
                          await archiveDoc(req.id);
                          triggerQuickAction('Demande archivée (retirée du badge sans suppression).');
                        }}
                        className="py-2.5 px-3 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        title="Archiver cette demande"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archiver</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. HISTORIQUE DES DEMANDES (APPROVED / REJECTED) */}
      {historyRequests.length > 0 && (
        <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-4 shadow-xl min-w-0 max-w-full">
          <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <span>Historique des Traitements ({historyRequests.length})</span>
          </h3>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {historyRequests.map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold font-mono text-[#171513] dark:text-white">{req.userEmail}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase border ${
                        req.status === 'APPROVED'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-red-500/20 text-red-700 dark:text-red-400 border-red-500/30'
                      }`}
                    >
                      {req.status === 'APPROVED' ? 'Approuvée' : 'Refusée'}
                    </span>
                  </div>
                  <span className="text-[10px] text-[#57524D] dark:text-slate-400 font-mono block">
                    Plan: {req.planId} ({req.billingPeriod}) • {req.amountXof.toLocaleString('fr-FR')} FCFA • Réf: {req.transactionRef}
                  </span>
                  {req.status === 'REJECTED' && req.rejectionReason && (
                    <span className="text-[10px] text-red-600 dark:text-red-400 font-medium block">Motif: {req.rejectionReason}</span>
                  )}
                </div>

                <div className="text-right text-[10px] text-[#57524D] dark:text-slate-400 font-mono">
                  <span>Revu le {req.reviewedAt ? new Date(req.reviewedAt).toLocaleDateString('fr-FR') : '-'}</span>
                  <span className="block text-[#57524D] dark:text-slate-400">Par: {req.reviewedBy || 'Fondateur'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. LISTE DES ABONNÉS ACTIFS (/subscriptions) */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-4 shadow-xl min-w-0 max-w-full">
        <div className="border-b border-[#D4AF37]/20 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-500" />
              <span>Abonnés Actifs & Privilèges Certifiés ({activeSubscriptions.filter((s) => s.status === 'active').length})</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">
              Source de vérité Firestore `/subscriptions/{`{userId}`}` régie par les décrets d'approbation Fondateur.
            </p>
          </div>
        </div>

        {activeSubscriptions.filter((s) => s.status === 'active').length === 0 ? (
          <div className="p-6 text-center text-xs text-[#57524D] dark:text-slate-400 bg-[#FAF7F0] dark:bg-[#050505] rounded-2xl border border-[#D4AF37]/30">
            Aucun abonnement actif enregistré sur le réseau.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {activeSubscriptions
              .filter((s) => s.status === 'active')
              .map((sub) => (
                <div
                  key={sub.userId}
                  className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="font-mono text-sm text-[#171513] dark:text-white">{sub.userId}</strong>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40">
                        {BUSINESS_PLANS[sub.planId]?.name || sub.planId} ({sub.billingPeriod})
                      </span>
                    </div>
                    <div className="text-[11px] text-[#57524D] dark:text-slate-400 font-mono">
                      <span>Valide jusqu'au : </span>
                      <strong className="text-emerald-600 dark:text-emerald-400">{new Date(sub.expiresAt).toLocaleDateString('fr-FR')}</strong>
                      <span className="ml-2">• Activé par: {sub.activatedBy}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setDeactivatingSub(sub)}
                    className="px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-600 dark:text-red-300 font-bold text-xs flex items-center justify-center gap-1.5 self-start sm:self-auto cursor-pointer transition-all"
                  >
                    <Ban className="w-3.5 h-3.5" /> <span>Désactiver</span>
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* 5. VÉRIFICATION DES ENTREPRISES & ACCORDATION BADGE RCCM */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-4 shadow-xl min-w-0 max-w-full">
        <div className="border-b border-[#D4AF37]/20 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Vérification des Comptes Pro & RCCM ({businessesList.length})</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">
              Le badge public "VÉRIFIÉ PRO" est accordé uniquement aux entreprises dont le numéro RCCM est vérifié par le Fondateur.
            </p>
          </div>
          <button
            onClick={loadBusinesses}
            className="px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-mono font-bold hover:bg-[#D4AF37]/30 transition-all flex items-center gap-1 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> <span>Rafraîchir</span>
          </button>
        </div>

        {businessesList.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#57524D] dark:text-slate-400 bg-[#FAF7F0] dark:bg-[#050505] rounded-2xl border border-[#D4AF37]/30">
            Aucune entreprise enregistrée dans `/businesses`.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {businessesList.map((biz) => {
              const status = biz.verificationStatus || 'none';
              return (
                <div
                  key={biz.id}
                  className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm font-black text-[#171513] dark:text-white">{biz.companyName}</strong>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-white/10 text-gray-400 border border-gray-700">
                        Secteur: {biz.sector}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                        status === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : status === 'pending'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse'
                          : status === 'rejected'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                          : 'bg-gray-800 text-gray-400 border border-gray-700'
                      }`}>
                        {status === 'verified' ? '✓ VÉRIFIÉ RCCM' : status === 'pending' ? '⏳ EN ATTENTE' : status === 'rejected' ? '❌ REJETÉ' : 'NON VÉRIFIÉ'}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#57524D] dark:text-slate-400 font-mono space-y-0.5">
                      <div>RCCM : <span className="font-bold text-gray-900 dark:text-white">{biz.rccm || 'Non renseigné'}</span></div>
                      <div>Propriétaire UID : <span className="text-amber-600 dark:text-amber-400">{biz.ownerUserId}</span> • Email: {biz.contactEmail || '—'}</div>
                      {biz.extraSectors && biz.extraSectors.length > 0 && (
                        <div>Autres secteurs : <span className="font-bold text-gray-900 dark:text-white">{biz.extraSectors.join(', ')}</span></div>
                      )}
                    </div>
                    {biz.sectorLabel && (
                      <div className="flex items-center gap-2 flex-wrap pt-1" data-testid="sector-label-review">
                        <span className="text-[11px] font-bold text-[#171513] dark:text-white">Activité « Autre » : {biz.sectorLabel}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${biz.sectorLabelStatus === 'approved' ? 'bg-emerald-500/20 text-emerald-500' : biz.sectorLabelStatus === 'rejected' ? 'bg-red-500/20 text-red-500' : 'bg-amber-500/20 text-amber-600'}`}>
                          {biz.sectorLabelStatus === 'approved' ? 'VALIDÉE' : biz.sectorLabelStatus === 'rejected' ? 'REFUSÉE' : 'À VALIDER'}
                        </span>
                        {biz.sectorLabelStatus !== 'approved' && (
                          <button onClick={() => handleSectorDecision(biz, 'approved')} disabled={isActionProcessing} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-black cursor-pointer disabled:opacity-50">Valider l'activité</button>
                        )}
                        {biz.sectorLabelStatus !== 'rejected' && (
                          <button onClick={() => handleSectorDecision(biz, 'rejected')} disabled={isActionProcessing} className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-500 border border-red-500/40 text-[11px] font-bold cursor-pointer disabled:opacity-50">Refuser</button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    {status !== 'verified' && (
                      <button
                        onClick={() => handleVerifyBusiness(biz)}
                        disabled={isActionProcessing}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow transition-all cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Valider RCCM</span>
                      </button>
                    )}
                    {status !== 'rejected' && (
                      <button
                        onClick={() => handleRejectBusiness(biz)}
                        disabled={isActionProcessing}
                        className="px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-500 border border-red-500/40 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Rejeter</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>


      {/* 5. CONFIGURATION DES PASSERELLES MOBILE MONEY */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-4 shadow-xl min-w-0 max-w-full">
        <div className="border-b border-[#D4AF37]/20 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <span>Passerelles & Numéros Officiels Mobile Money</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">
              Gouvernance des numéros récepteurs affichés aux citoyens lors de la souscription.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] bg-[#D4AF37]/15 px-3 py-1 rounded-full border border-[#D4AF37]/30 self-start sm:self-auto">
            Touchez pour modifier
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {methodsList.map((gw) => {
            const badge = getStatusBadge(gw.status);
            return (
              <div
                key={gw.id}
                onClick={() => handleOpenEdit(gw)}
                className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 hover:border-[#D4AF37]/80 transition-all cursor-pointer space-y-2.5 active:scale-[0.99] group shadow-sm flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-xs text-[#171513] dark:text-white group-hover:text-[#D4AF37] transition-colors">
                      {gw.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase shrink-0 ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[9px] uppercase font-mono font-bold text-[#57524D] dark:text-slate-400 block">
                      {gw.id === 'pi_spi' ? 'Alias PI-SPI :' : 'Numéro de réception :'}
                    </span>
                    {gw.phoneNumber ? (
                      <span className="font-mono text-xs font-bold text-[#171513] dark:text-white block truncate">
                        {gw.phoneNumber}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-amber-700 dark:text-amber-400 italic block font-semibold">
                        Non configuré
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#D4AF37]/20 flex items-center justify-between text-[10px] text-[#8A6A12] dark:text-[#D4AF37] font-bold">
                  <span>Modifier</span>
                  <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SCREENSHOT PREVIEW MODAL */}
      {previewImageUrl && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in" 
          onClick={() => setPreviewImageUrl(null)}
        >
          <div 
            className="relative max-w-2xl max-h-[90vh] bg-white dark:bg-[#0A0D14] p-3 rounded-2xl border border-[#D4AF37]/50 shadow-2xl overflow-hidden" 
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-all z-10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <ProofImage 
              objectKeyOrUrl={previewImageUrl} 
              alt="Reçu de transfert agrandi" 
              className="max-w-full max-h-[80vh] object-contain rounded-xl mx-auto" 
            />
          </div>
        </div>
      )}

      {/* CONFIRM APPROVAL MODAL */}
      {approveConfirmReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37] rounded-3xl p-6 space-y-4 text-[#171513] dark:text-white shadow-2xl">
            <h3 className="text-base font-black font-serif text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span>Confirmation d'Activation Souveraine</span>
            </h3>

            <p className="text-xs text-[#57524D] dark:text-slate-300 leading-relaxed">
              Confirmez-vous avoir reçu la somme exacte de{' '}
              <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                {approveConfirmReq.amountXof.toLocaleString('fr-FR')} FCFA
              </strong>{' '}
              sur le numéro <strong className="font-mono">{approveConfirmReq.payerPhone}</strong> ({approveConfirmReq.paymentMethod.toUpperCase()}) pour le compte{' '}
              <strong className="font-mono">{approveConfirmReq.userEmail}</strong> ?
            </p>

            <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-[11px] font-mono space-y-1">
              <div>Réf SMS : <span className="text-[#8A6A12] dark:text-[#D4AF37] font-bold">{approveConfirmReq.transactionRef}</span></div>
              <div>Plan : <span className="font-bold">{approveConfirmReq.planId} ({approveConfirmReq.billingPeriod})</span></div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleConfirmApprove}
                disabled={isActionProcessing}
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-black text-xs text-white shadow transition-all cursor-pointer disabled:opacity-50"
              >
                {isActionProcessing ? 'Activation...' : 'Oui, Activer l\'abonnement'}
              </button>
              <button
                onClick={() => setApproveConfirmReq(null)}
                disabled={isActionProcessing}
                className="px-4 py-3 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs hover:bg-gray-300 dark:hover:bg-gray-700 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT REQUEST MODAL */}
      {rejectingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0A0D14] border-2 border-red-500 rounded-3xl p-6 space-y-4 text-[#171513] dark:text-white shadow-2xl">
            <h3 className="text-base font-black font-serif text-red-600 dark:text-red-400 flex items-center gap-2">
              <Ban className="w-5 h-5 text-red-500" />
              <span>Refus de la Demande d'Abonnement</span>
            </h3>

            <p className="text-xs text-[#57524D] dark:text-slate-300">
              Veuillez indiquer le motif obligatoire du refus pour <strong className="font-mono">{rejectingReq.userEmail}</strong> :
            </p>

            <textarea
              value={rejectionReasonInput}
              onChange={(e) => setRejectionReasonInput(e.target.value)}
              placeholder="Ex: Référence SMS non trouvée ou montant insuffisant."
              rows={3}
              required
              className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-xs font-mono text-[#171513] dark:text-white focus:border-red-400 outline-none"
            />

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleConfirmReject}
                disabled={!rejectionReasonInput.trim() || isActionProcessing}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 font-black text-xs text-white shadow transition-all cursor-pointer disabled:opacity-50"
              >
                {isActionProcessing ? 'Refus en cours...' : 'Refuser la demande'}
              </button>
              <button
                onClick={() => {
                  setRejectingReq(null);
                  setRejectionReasonInput('');
                }}
                disabled={isActionProcessing}
                className="px-4 py-3 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs hover:bg-gray-300 dark:hover:bg-gray-700 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL ACTIVE SUBSCRIPTION MODAL */}
      {deactivatingSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0A0D14] border-2 border-red-500 rounded-3xl p-6 space-y-4 text-[#171513] dark:text-white shadow-2xl">
            <h3 className="text-base font-black font-serif text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              <span>Désactivation Souveraine d'Abonnement</span>
            </h3>

            <p className="text-xs text-[#57524D] dark:text-slate-300">
              Confirmez-vous la désactivation immédiate du forfait <strong className="font-mono">{deactivatingSub.planId}</strong> pour l'utilisateur <strong className="font-mono">{deactivatingSub.userId}</strong> ?
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleConfirmDeactivate}
                disabled={isActionProcessing}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 font-black text-xs text-white shadow transition-all cursor-pointer disabled:opacity-50"
              >
                {isActionProcessing ? 'Désactivation...' : 'Oui, Désactiver le forfait'}
              </button>
              <button
                onClick={() => setDeactivatingSub(null)}
                disabled={isActionProcessing}
                className="px-4 py-3 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs hover:bg-gray-300 dark:hover:bg-gray-700 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. SECTION AUDIT & VÉRIFICATION DES ENTREPRISES PRO (verificationRequests) */}
      <VerificationCenter />

      {/* EDIT PAYMENT METHOD BOTTOM SHEET MODAL */}
      {selectedMethod && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={() => {
              if (!isSaving) setSelectedMethod(null);
            }}
          />

          <div className="relative z-10 w-full max-w-lg mx-auto bg-white dark:bg-[#0A0D14] border-t-2 border-[#D4AF37] rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200 text-[#171513] dark:text-white">
            <div className="py-2.5 flex justify-center shrink-0">
              <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full" />
            </div>

            <div className="px-5 pb-3 border-b border-[#D4AF37]/20 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">
                    {selectedMethod.name}
                  </h3>
                  <p className="text-[11px] text-[#57524D] dark:text-slate-400">
                    Configuration & gouvernance du moyen de paiement
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-[#57524D] dark:text-gray-400 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {saveSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {saveErrorMsg && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
                  <span>{saveErrorMsg}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-slate-300 tracking-wider">
                  1. État du moyen de paiement
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { status: 'ACTIVE', label: 'ACTIF', desc: 'Accessible et utilisable par les citoyens', color: 'emerald' },
                    { status: 'INACTIVE', label: 'INACTIF', desc: 'Désactivé pour tous les citoyens', color: 'red' },
                    { status: 'MAINTENANCE', label: 'MAINTENANCE', desc: 'Affiché en maintenance pour les citoyens', color: 'amber' },
                    { status: 'COMING_SOON', label: 'BIENTÔT DISPONIBLE', desc: 'Affiché comme bientôt disponible', color: 'sky' }
                  ].map((st) => (
                    <button
                      key={st.status}
                      type="button"
                      onClick={() => setEditingStatus(st.status as PaymentMethodStatus)}
                      className={`p-3 rounded-xl border text-left transition-all min-h-[44px] flex flex-col justify-between cursor-pointer ${
                        editingStatus === st.status
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#171513] dark:text-white shadow-md ring-1 ring-[#D4AF37]'
                          : 'border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#050505] text-[#57524D] dark:text-slate-300 hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-mono font-black text-xs">{st.label}</span>
                        {editingStatus === st.status && <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />}
                      </div>
                      <span className="text-[10px] text-[#57524D] dark:text-slate-400 mt-1">{st.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-slate-300 tracking-wider">
                  {selectedMethod.id === 'pi_spi' ? '2. Alias PI-SPI officiel (tous réseaux)' : '2. Numéro de paiement officiel'}
                </label>
                <input
                  type="text"
                  value={editingPhone}
                  onChange={(e) => setEditingPhone(e.target.value)}
                  placeholder={selectedMethod.id === 'pi_spi' ? 'Saisir votre alias PI-SPI officiel' : 'Ex: +225 07 00 00 00 00'}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-[#171513] dark:text-white font-mono focus:outline-none focus:border-[#D4AF37] text-sm"
                />
                <div className="text-[11px] text-[#57524D] dark:text-slate-400 leading-relaxed">
                  {editingPhone.trim() ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold block">
                      ✓ {selectedMethod.id === 'pi_spi' ? 'Alias PI-SPI' : 'Numéro'} enregistré pour les citoyens : <span className="font-mono">{editingPhone.trim()}</span>
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400 italic font-semibold block">
                      ℹ {selectedMethod.id === 'pi_spi'
                        ? "Aucun alias configuré. Tant que l'alias est vide, PI-SPI reste inactif et masqué dans le formulaire de recharge."
                        : "Aucun numéro configuré. L'application affichera « Non configuré » aux citoyens sans inventer de numéro fictif."}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#050505] border border-[#D4AF37]/30 text-[10px] text-[#57524D] dark:text-slate-400 font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Dernière modification :</span>
                  <span className="text-[#171513] dark:text-gray-200 font-bold">
                    {new Date(selectedMethod.updatedAt).toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Gouverné par :</span>
                  <span className="text-[#8A6A12] dark:text-[#D4AF37] font-bold">{selectedMethod.updatedBy}</span>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D14] flex flex-col sm:flex-row gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>Enregistrement en cours...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enregistrer</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                disabled={isSaving}
                className="min-h-[44px] px-4 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs flex items-center justify-center cursor-pointer transition-all"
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

