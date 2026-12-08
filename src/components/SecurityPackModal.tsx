import { createPortal } from 'react-dom';
import React, { useState, useEffect, useCallback } from 'react';
import { InfoBubble } from './ui/InfoBubble';
import {
  X,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  Wallet,
  Tag,
  MessageSquare,
  Users,
  Calendar,
  Info
} from 'lucide-react';
import { auth } from '../config/firebase';
import { ModuleStatusGuard } from './ModuleStatusGuard';
import {
  SecurityPackConfig,
  SecuritySettingsConfig,
  DEFAULT_SECURITY_PACKS,
  DEFAULT_SECURITY_SETTINGS,
  CUSTOM_SMS_PACK_ID,
  CUSTOM_SMS_MIN,
  CUSTOM_SMS_MAX,
  CUSTOM_SMS_MIN_DAYS,
  CUSTOM_SMS_MAX_DAYS,
  quoteCustomSmsPack,
  customSmsDailyLimit,
  priceWithFees
} from '../config/securityPacks';
import {
  getPacks,
  getMyPlan,
  startPackCheckout,
  confirmPackPayment,
  startFreeTrial,
  getSecurityPackEffectivePriceXof,
  MySecurityPlanResponse
} from '../services/securityPackService';

export interface SecurityPackModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId?: string;
  availableXofBalance?: number;
  onOpenRecharge?: () => void;
  /** Ouvre directement en mode « Offrir à un proche ». */
  startAsGift?: boolean;
}

export const SecurityPackModal: React.FC<SecurityPackModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  startAsGift
}) => {
  const resolvedUserId = currentUserId || auth?.currentUser?.uid || '';

  const [packs, setPacks] = useState<SecurityPackConfig[]>(DEFAULT_SECURITY_PACKS.filter((p) => p.active !== false));
  const [settings, setSettings] = useState<SecuritySettingsConfig>(DEFAULT_SECURITY_SETTINGS);
  const [myPlan, setMyPlan] = useState<MySecurityPlanResponse>({
    entitlement: null,
    effective: {
      plan: 'free',
      dailySosSmsLimit: DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
      maxAutoContacts: DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts
    },
    usedToday: 0
  });

  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [confirmingPack, setConfirmingPack] = useState<SecurityPackConfig | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [insufficientBalanceState, setInsufficientBalanceState] = useState<boolean>(false);
  const [startingTrial, setStartingTrial] = useState<boolean>(false);
  const [customCount, setCustomCount] = useState<number>(100);
  const [customDays, setCustomDays] = useState<number>(30);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);

  const handleStartTrial = async () => {
    if (startingTrial) return;
    setStartingTrial(true);
    setFeedback(null);
    try {
      const result = await startFreeTrial();
      if (result.success) {
        setFeedback({ type: 'success', message: result.message || 'Essai gratuit activé !' });
        try {
          setMyPlan(await getMyPlan());
        } catch {
          // La bannière sera rafraîchie à la prochaine ouverture
        }
      } else {
        setFeedback({ type: 'error', message: result.error || "Impossible d'activer l'essai gratuit." });
      }
    } finally {
      setStartingTrial(false);
    }
  };

  const loadPacksAndPlan = useCallback(async () => {
    setLoadingData(true);
    try {
      const packsData = await getPacks();
      const activeSorted = (packsData.packs || [])
        .filter((p) => p.active !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      setPacks(activeSorted);
      if (packsData.settings) {
        setSettings(packsData.settings);
      }

      if (auth?.currentUser) {
        try {
          const planData = await getMyPlan();
          setMyPlan(planData);
        } catch {
          setMyPlan((prev) => ({
            ...prev,
            effective: {
              plan: 'free',
              dailySosSmsLimit:
                packsData.settings?.freeDailySosSmsLimit ??
                DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
              maxAutoContacts:
                packsData.settings?.freeMaxAutoContacts ??
                DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts
            }
          }));
        }
      } else {
        setMyPlan({
          entitlement: null,
          effective: {
            plan: 'free',
            dailySosSmsLimit:
              packsData.settings?.freeDailySosSmsLimit ??
              DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
            maxAutoContacts:
              packsData.settings?.freeMaxAutoContacts ??
              DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts
          },
          usedToday: 0
        });
      }
    } catch {
      // Garde les valeurs par défaut en cas d'indisponibilité réseau initiale
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setConfirmingPack(null);
      setInsufficientBalanceState(false);
      setFeedback(null);
      return;
    }
    loadPacksAndPlan();
  }, [isOpen, loadPacksAndPlan]);

  const [giftMode, setGiftMode] = useState<boolean>(Boolean(startAsGift));
  const [giftEmail, setGiftEmail] = useState('');
  const [waitingOrderId, setWaitingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!waitingOrderId) return;
    let stopped = false;
    let tries = 0;
    const tick = async () => {
      tries += 1;
      const state = await confirmPackPayment(waitingOrderId);
      if (stopped) return;
      if (state === 'PAID') {
        setWaitingOrderId(null);
        setFeedback({ type: 'success', message: 'Paiement reçu : ton Pack Sécurité est activé !' });
        try {
          setMyPlan(await getMyPlan());
        } catch {
          /* la bannière sera rafraîchie à la prochaine ouverture */
        }
        return;
      }
      if (tries >= 150) setWaitingOrderId(null);
    };
    void tick();
    const id = window.setInterval(tick, 4000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [waitingOrderId]);

  if (!isOpen) return null;

  const activePacks = packs
    .filter((p) => p.active !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const effectiveDailyLimit =
    myPlan.effective.plan === 'pack'
      ? myPlan.effective.dailySosSmsLimit
      : settings.freeDailySosSmsLimit ?? myPlan.effective.dailySosSmsLimit;

  const effectiveMaxContacts =
    myPlan.effective.plan === 'pack'
      ? myPlan.effective.maxAutoContacts
      : settings.freeMaxAutoContacts ?? myPlan.effective.maxAutoContacts;

  // Pack SMS sur mesure : le prix s'affiche en direct ; le serveur le recalcule toujours.
  const customCountSafe = Math.min(CUSTOM_SMS_MAX, Math.max(CUSTOM_SMS_MIN, Math.floor(Number(customCount)) || CUSTOM_SMS_MIN));
  const customDaysSafe = Math.min(CUSTOM_SMS_MAX_DAYS, Math.max(CUSTOM_SMS_MIN_DAYS, Math.floor(Number(customDays)) || CUSTOM_SMS_MIN_DAYS));
  const customQuote = quoteCustomSmsPack(customCountSafe, settings.smsUnitPriceXof, customDaysSafe);
  const customPack: SecurityPackConfig = {
    id: CUSTOM_SMS_PACK_ID,
    label: `Pack SMS sur mesure (${customCountSafe} SMS)`,
    description: null,
    priceXof: customQuote.priceXof,
    originalPriceXof: null,
    durationDays: customDaysSafe,
    dailySosSmsLimit: customSmsDailyLimit(customCountSafe, customDaysSafe),
    maxAutoContacts: 5,
    totalSmsCap: customCountSafe,
    active: true,
    sortOrder: 99
  };

  const handleClickActivate = (pack: SecurityPackConfig) => {
    setFeedback(null);
    setInsufficientBalanceState(false);
    setConfirmingPack(pack);
  };

  // Paiement direct Mobile Money (SasPay) : on attend la confirmation du serveur, puis le pack s'active tout seul.
  const handleConfirmPurchase = async () => {
    if (!confirmingPack || submitting) return;
    const expectedPrice = priceWithFees(getSecurityPackEffectivePriceXof(confirmingPack));
    const giftValue = giftEmail.trim();
    const giftOk = giftValue.includes('@')
      ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(giftValue)
      : giftValue.replace(/[^0-9]/g, '').length >= 8;
    if (giftMode && !giftOk) {
      setFeedback({ type: 'error', message: "Écris l'e-mail ou le numéro de téléphone de ton proche." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await startPackCheckout(
        confirmingPack.id,
        expectedPrice,
        confirmingPack.id === CUSTOM_SMS_PACK_ID ? { smsCount: customCountSafe, days: customDaysSafe } : undefined,
        giftMode ? giftEmail.trim() : undefined
      );
      if (result.ok && result.checkoutUrl && result.orderId) {
        window.open(result.checkoutUrl, '_blank', 'noopener');
        setConfirmingPack(null);
        setWaitingOrderId(result.orderId);
        return;
      }
      if (result.priceChanged) {
        setConfirmingPack(null);
        await loadPacksAndPlan();
        setFeedback({ type: 'warning', message: result.error || 'Le tarif a changé. La liste a été actualisée.' });
        return;
      }
      setFeedback({ type: 'error', message: result.error || "Le paiement n'a pas pu démarrer." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-desktop-overlay="true"
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-0 sm:p-4 animate-in fade-in select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#0E0E0E] text-gray-900 dark:text-white rounded-t-[2.5rem] sm:rounded-3xl border-2 border-amber-400 dark:border-[#D4AF37]/50 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] font-sans afrisos-desktop-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <ModuleStatusGuard moduleId="security_pack" onBack={onClose} onGoHome={onClose}>
          {/* EN-TÊTE */}
          <div className="p-3 bg-[#FAF7F2] dark:bg-[#141414] border-b border-amber-200/60 dark:border-[#2A2A2A] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-[#D4AF37] shadow-xs shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30">
                  PROTECTION CITOYENNE
                </span>
                <h2 className="text-base sm:text-lg font-black font-serif text-gray-900 dark:text-white tracking-wide mt-0.5">
                  Pack Sécurité AfriSOS
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              title="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>


          {/* ESSAI GRATUIT (affiché seulement si le Fondateur l'a activé et que l'essai n'a pas été utilisé) */}
          {myPlan.trial?.available && (
            <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0 text-xs">
                <p className="font-black text-emerald-800 dark:text-emerald-300">
                  🎁 Essai gratuit de {myPlan.trial.days} jour{myPlan.trial.days > 1 ? 's' : ''}
                </p>
                <p className="text-[11px] text-gray-600 dark:text-gray-400">
                  Teste le Pack Sécurité sans payer. Une seule fois, il s'arrête tout seul à la fin.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartTrial}
                disabled={startingTrial}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black min-h-[44px] cursor-pointer disabled:opacity-60"
              >
                {startingTrial ? 'Activation…' : "J'essaie gratuitement"}
              </button>
            </div>
          )}

          {/* BANNIÈRE DE RETOUR (SUCCÈS / ERREUR / PRIX CHANGÉ / SOLDE INSUFFISANT) */}
          {feedback && (
            <div
              className={`mx-4 mt-3 p-3.5 rounded-2xl text-xs space-y-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40'
                  : feedback.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40'
                    : 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 text-[11px] font-semibold leading-relaxed">
                  {feedback.message}
                </div>
              </div>

            </div>
          )}

          {waitingOrderId && (
            <div className="mx-4 mt-3 p-3 rounded-2xl bg-amber-50 dark:bg-[#18150E] border border-amber-300 dark:border-[#D4AF37]/50 flex items-center gap-2 text-[11px] font-semibold text-amber-900 dark:text-[#D4AF37]">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>En attente de ton paiement… ton pack s'activera tout seul.</span>
            </div>
          )}

          {/* FENÊTRE DE CONFIRMATION D'ACTIVATION */}
          {confirmingPack && createPortal(
            <div
              data-testid="pack-confirm-overlay"
              className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
              onClick={() => { if (!submitting) setConfirmingPack(null); }}
            >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[88vh] overflow-y-auto p-4 rounded-2xl bg-amber-50 dark:bg-[#18150E] border-2 border-amber-400 dark:border-[#D4AF37] space-y-3 text-xs shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-serif font-black uppercase text-amber-900 dark:text-[#D4AF37] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Confirmation d'activation
                </h4>
                <span className="font-mono font-bold text-[10px] text-gray-600 dark:text-gray-400">
                  {confirmingPack.durationDays} jours
                </span>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-black/60 border border-amber-200 dark:border-gray-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Pack choisi :</span>
                  <span className="font-bold text-gray-900 dark:text-white">{confirmingPack.label}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Montant à payer (frais inclus) :</span>
                  <span className="font-mono font-black text-amber-700 dark:text-[#D4AF37]">
                    {priceWithFees(getSecurityPackEffectivePriceXof(confirmingPack)).toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-black/60 border border-amber-200 dark:border-gray-800">
                <p className="text-sm font-black text-gray-900 dark:text-white mb-1.5">Ce que tu obtiens :</p>
                <ul className="space-y-1.5 text-sm text-gray-800 dark:text-gray-200">
                  <li className="flex gap-2"><CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /><span>Valable {confirmingPack.durationDays} jours</span></li>
                  <li className="flex gap-2"><CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /><span>Jusqu'à {confirmingPack.dailySosSmsLimit} alertes SOS par jour avec SMS automatiques</span></li>
                  <li className="flex gap-2"><CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /><span>Jusqu'à {confirmingPack.maxAutoContacts} contacts de confiance prévenus à chaque alerte</span></li>
                  <li className="flex gap-2"><CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /><span>{confirmingPack.totalSmsCap ? `${confirmingPack.totalSmsCap} SMS inclus au total` : `Jusqu'à ${confirmingPack.dailySosSmsLimit * confirmingPack.maxAutoContacts * confirmingPack.durationDays} SMS au maximum (plafond, pas une obligation)`}</span></li>
                  <li className="flex gap-2"><CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /><span>Si tu as déjà un pack actif, la durée s'ajoute à la suite</span></li>
                </ul>
                <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">Paiement direct par Mobile Money. L'alerte au fondateur, les numéros d'urgence et l'envoi manuel restent toujours gratuits.</p>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 cursor-pointer">
                <input type="checkbox" checked={giftMode} onChange={(e) => setGiftMode(e.target.checked)} className="w-4 h-4" />
                🎁 Offrir ce pack à un proche
              </label>
              {giftMode && (
                <input
                  type="text"
                  value={giftEmail}
                  onChange={(e) => setGiftEmail(e.target.value)}
                  placeholder="E-mail ou téléphone du proche (il doit avoir un compte)"
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-sm"
                />
              )}

              {(
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmPurchase}
                    disabled={submitting}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>
                      {submitting ? 'Ouverture du paiement...' : giftMode ? 'Offrir' : 'Acheter'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingPack(null)}
                    disabled={submitting}
                    className="min-h-[44px] py-2.5 px-4 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-200 font-bold text-xs cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
            </div>,
            document.body
          )}

          {/* LISTE DES PACKS ACTIFS */}
          <div className="p-4 overflow-y-auto flex-1 space-y-3 bg-[#FAF8F5] dark:bg-[#0A0A0A]">
          {/* MON OFFRE ACTUELLE (dans la zone qui défile : l'écran laisse la place aux offres) */}
          <div className="p-2.5 rounded-2xl bg-gradient-to-r from-amber-50/60 via-amber-100/20 to-amber-50/60 dark:from-[#141414] dark:via-[#1A1813] dark:to-[#141414] border border-amber-200/60 dark:border-[#2A2A2A] space-y-2">
            {/* Mon offre actuelle */}
            <div className="p-2.5 rounded-xl bg-white dark:bg-black/60 border border-amber-300 dark:border-[#D4AF37]/35 shadow-xs space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-extrabold uppercase text-amber-800 dark:text-[#D4AF37] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-[#D4AF37]" />
                  Mon offre actuelle
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase border ${
                    myPlan.effective.plan === 'pack'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
                  }`}
                >
                  {myPlan.effective.plan === 'pack' && myPlan.entitlement
                    ? myPlan.entitlement.label
                    : 'Offre Gratuite'}
                </span>
              </div>

              {myPlan.effective.plan === 'pack' && myPlan.entitlement ? (() => {
                const matchingPack = activePacks.find((p) => p.id === myPlan.entitlement?.packId);
                const activePackDurationDays =
                  matchingPack?.durationDays ||
                  Math.max(
                    1,
                    Math.round(
                      (new Date(myPlan.entitlement.expiresAt).getTime() -
                        new Date(myPlan.entitlement.startsAt).getTime()) /
                        (1000 * 60 * 60 * 24)
                    )
                  );
                return (
                  <div className="p-2 rounded-lg bg-white dark:bg-black/60 border border-amber-200 dark:border-gray-800 space-y-0.5 text-[11px] mt-1">
                    <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                      <span>• Durée :</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-white">{activePackDurationDays} jours</span>
                    </div>
                    <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                      <span>• Alertes SOS par jour :</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-white">jusqu'à {effectiveDailyLimit}</span>
                    </div>
                    <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                      <span>• Contacts prévenus par alerte :</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-white">{effectiveMaxContacts}</span>
                    </div>
                    <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                      <span>• SMS par jour :</span>
                      <span className="font-mono font-bold text-amber-700 dark:text-[#D4AF37]">jusqu'à {effectiveDailyLimit * effectiveMaxContacts}</span>
                    </div>
                    <div className="flex items-center justify-between text-gray-700 dark:text-gray-300 pt-0.5 border-t border-amber-200/50 dark:border-gray-800">
                      <span>{Number(myPlan.entitlement.smsCapTotal) > 0 ? '• SMS restants dans ton pack :' : '• SMS sur toute la durée :'}</span>
                      <span data-testid="active-pack-sms-left" className="font-mono font-bold text-amber-800 dark:text-[#D4AF37]">
                        {Number(myPlan.entitlement.smsCapTotal) > 0
                          ? `${Math.max(0, Number(myPlan.entitlement.smsCapTotal) - Math.max(0, Number(myPlan.entitlement.smsUsed) || 0))} sur ${myPlan.entitlement.smsCapTotal}`
                          : `jusqu'à ${effectiveDailyLimit * effectiveMaxContacts * activePackDurationDays} (plafond, pas une obligation)`}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-1 border-t border-emerald-500/20">
                      <Calendar className="w-3 h-3" />
                      <span>
                        Actif jusqu'au{' '}
                        {new Date(myPlan.entitlement.expiresAt).toLocaleDateString('fr-FR')}
                      </span>
                    </p>
                  </div>
                );
              })() : (
                <div className="p-2 rounded-lg bg-white dark:bg-black/60 border border-amber-200 dark:border-gray-800 space-y-0.5 text-[11px] mt-1">
                  <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                    <span>• Alertes SOS par jour :</span>
                    <span className="font-mono font-bold text-gray-900 dark:text-white">jusqu'à {effectiveDailyLimit}</span>
                  </div>
                  <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                    <span>• Contacts prévenus par alerte :</span>
                    <span className="font-mono font-bold text-gray-900 dark:text-white">{effectiveMaxContacts}</span>
                  </div>
                  <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                    <span>• SMS par jour :</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-[#D4AF37]">jusqu'à {effectiveDailyLimit * effectiveMaxContacts}</span>
                  </div>
                  <div className="flex items-center justify-between text-gray-700 dark:text-gray-300 pt-0.5 border-t border-amber-200/50 dark:border-gray-800">
                    <span>• Durée :</span>
                    <span className="font-mono font-bold text-amber-800 dark:text-[#D4AF37]">
                      sans limite (gratuit)
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Solde & Utilisation du jour */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-xl bg-white dark:bg-black/60 border border-gray-200 dark:border-gray-800 shadow-xs flex flex-col justify-between">
                <span className="text-[9px] font-mono font-extrabold uppercase text-gray-600 dark:text-gray-400 flex items-center gap-1">
                  <Wallet className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" /> Paiement
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-xs sm:text-sm font-serif font-black text-gray-900 dark:text-white">
                    Mobile Money
                  </span>
                  <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">
                    direct
                  </span>
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white dark:bg-black/60 border border-gray-200 dark:border-gray-800 shadow-xs flex flex-col justify-between">
                <span className="text-[9px] font-mono font-extrabold uppercase text-gray-600 dark:text-gray-400 flex items-center gap-1">
                  <MessageSquare className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" /> Suivi quotidien
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-xs sm:text-sm font-serif font-black text-amber-600 dark:text-[#D4AF37]">
                    Alertes aujourd'hui : {myPlan.usedToday} sur {effectiveDailyLimit}
                  </span>
                </div>
              </div>
            </div>
          </div>
            {/* Aide : Comment ça marche ? (bulle) */}
            <div className="flex">
              <InfoBubble label="Comment ça marche ?" title="Pack Sécurité" testId="pack-help">
                <p>
                  <b>1 alerte SOS = 1 alerte comptée, quel que soit le nombre de contacts.</b> Chaque alerte envoie un SMS à chacun de tes contacts de confiance <b>vérifiés</b>, jusqu'au nombre de « contacts prévenus par alerte ». Un contact « en attente » ne reçoit rien.
                </p>
                <p>
                  Exemple : 1 alerte avec 3 contacts vérifiés = <b>3 SMS</b> et <b>1 alerte</b> de moins pour aujourd'hui.
                </p>
                <p>
                  <b>Alertes par jour :</b> chaque tentative compte, même si le SMS n'est finalement pas parti. Elles reviennent le lendemain.
                </p>
                <p>
                  <b>SMS inclus :</b> c'est le total de SMS de ton pack sur toute sa durée. Quand il est épuisé ou que le pack expire, tu reviens à l'offre gratuite ({settings.freeDailySosSmsLimit} alertes par jour, {settings.freeMaxAutoContacts} contacts).
                </p>
                <p className="font-semibold text-[var(--gold)] p-2 rounded-lg bg-[var(--gold)]/10">
                  Dans tous les cas, l'alerte arrive aussi dans l'application des contacts qui l'ont, et tu peux toujours envoyer toi-même un SMS ou un message WhatsApp, gratuitement.
                </p>
              </InfoBubble>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-gray-800 dark:text-gray-300 font-serif tracking-wider">
                Choisissez votre Pack Sécurité :
              </span>
              {loadingData && (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-[#D4AF37]" />
              )}
            </div>

            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1" data-testid="pack-carousel">
              {activePacks.map((pack) => {
                const effectivePrice = priceWithFees(getSecurityPackEffectivePriceXof(pack));
                const isOfferNotExpired =
                  !pack.offerEndsAt || new Date(pack.offerEndsAt).getTime() > Date.now();
                const hasCrossedPrice = Boolean(
                  isOfferNotExpired &&
                    pack.originalPriceXof &&
                    priceWithFees(pack.originalPriceXof) > effectivePrice
                );
                const discountPct =
                  hasCrossedPrice && pack.originalPriceXof
                    ? Math.round((1 - effectivePrice / priceWithFees(pack.originalPriceXof)) * 100)
                    : null;

                const maxDailySms = pack.dailySosSmsLimit * pack.maxAutoContacts;
                const totalPeriodSms = maxDailySms * pack.durationDays;

                return (
                  <div
                    key={pack.id}
                    className={`shrink-0 snap-start w-[68%] max-w-[270px] p-3 rounded-2xl border-2 transition-all relative space-y-2.5 ${
                      pack.popular
                        ? 'bg-amber-50/70 dark:bg-gradient-to-br dark:from-[#1E1B13] dark:to-[#11100C] border-amber-400 dark:border-[#D4AF37] shadow-sm'
                        : 'bg-white dark:bg-[#141414] border-gray-200 dark:border-gray-800'
                    }`}
                  >
                    {/* Badges d'offre spéciale / populaire / réduction */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-serif font-black text-gray-900 dark:text-white">
                          {pack.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30">
                          {pack.durationDays} jours
                        </span>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap">
                        {pack.popular && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black">
                            Populaire
                          </span>
                        )}
                        {(pack.isSpecialOffer || hasCrossedPrice) &&
                          (pack.specialOfferLabel || discountPct) && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-rose-600 text-white flex items-center gap-0.5">
                              <Tag className="w-2.5 h-2.5" />
                              {pack.specialOfferLabel ||
                                (discountPct ? `-${discountPct}%` : 'Offre spéciale')}
                            </span>
                          )}
                        {pack.badge && pack.badge.replace(/\s+/g, '') !== `-${discountPct}%` && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-gray-100 dark:bg-gray-800 text-amber-800 dark:text-[#D4AF37] border border-amber-300 dark:border-[#D4AF37]/30">
                            {pack.badge}
                          </span>
                        )}
                      </div>
                    </div>

                    {pack.description && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        {pack.description}
                      </p>
                    )}

                    {/* Bloc Détail 5 lignes */}
                    <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-black/40 border border-amber-200/80 dark:border-[#D4AF37]/25 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                        <span>• Durée :</span>
                        <span className="font-mono font-bold text-gray-900 dark:text-white">{pack.durationDays} jours</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                        <span>• Alertes SOS par jour :</span>
                        <span className="font-mono font-bold text-gray-900 dark:text-white">jusqu'à {pack.dailySosSmsLimit}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                        <span>• Contacts prévenus par alerte :</span>
                        <span className="font-mono font-bold text-gray-900 dark:text-white">{pack.maxAutoContacts}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
                        <span>• SMS par jour :</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-[#D4AF37]">jusqu'à {maxDailySms}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300 pt-0.5 border-t border-amber-200/50 dark:border-gray-800">
                        <span>• SMS sur toute la durée :</span>
                        <span className="font-mono font-bold text-amber-800 dark:text-[#D4AF37]">
                          {Number(pack.totalSmsCap) > 0
                            ? `${pack.totalSmsCap} SMS inclus`
                            : `jusqu'à ${totalPeriodSms} (plafond, pas une obligation)`}
                        </span>
                      </div>
                    </div>

                    {/* Prix et bouton Activer */}
                    <div className="pt-2 border-t border-gray-200/80 dark:border-gray-800/80 flex items-center justify-between gap-3">
                      <div>
                        {hasCrossedPrice && pack.originalPriceXof && (
                          <span className="text-xs font-mono font-bold line-through text-rose-500 dark:text-rose-400 block">
                            {priceWithFees(pack.originalPriceXof).toLocaleString('fr-FR')} FCFA
                          </span>
                        )}
                        <span className="text-base font-mono font-black text-amber-600 dark:text-[#D4AF37] block">
                          {effectivePrice.toLocaleString('fr-FR')} FCFA
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleClickActivate(pack)}
                        disabled={submitting}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Acheter</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PACK SMS SUR MESURE */}
            <div className="p-4 rounded-2xl border-2 border-dashed border-amber-400/70 dark:border-[#D4AF37]/50 bg-amber-50/40 dark:bg-black/30 space-y-3" data-testid="custom-sms-pack">
              <div>
                <h4 className="font-serif font-black text-sm text-gray-900 dark:text-white">Crée ton pack SMS</h4>
                <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-snug mt-0.5">
                  Pour toi, ta famille ou ton entreprise : choisis le nombre de SMS et la durée.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300">
                  Nombre de SMS ({CUSTOM_SMS_MIN} à {CUSTOM_SMS_MAX})
                  <input
                    type="number"
                    inputMode="numeric"
                    min={CUSTOM_SMS_MIN}
                    max={CUSTOM_SMS_MAX}
                    value={customCount}
                    onChange={(e) => setCustomCount(Number(e.target.value))}
                    className="mt-1 w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-sm"
                  />
                </label>
                <label className="text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300">
                  Durée en jours ({CUSTOM_SMS_MIN_DAYS} à {CUSTOM_SMS_MAX_DAYS})
                  <input
                    type="number"
                    inputMode="numeric"
                    min={CUSTOM_SMS_MIN_DAYS}
                    max={CUSTOM_SMS_MAX_DAYS}
                    value={customDays}
                    onChange={(e) => setCustomDays(Number(e.target.value))}
                    className="mt-1 w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-sm"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-base font-mono font-black text-amber-600 dark:text-[#D4AF37] block">
                    {priceWithFees(customQuote.priceXof).toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleClickActivate(customPack)}
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Acheter</span>
                </button>
              </div>
            </div>
          </div>

          {/* TEXTE PERMANENT DE GRATUITÉ DES FONCTIONS VITALES */}
          <div className="p-3.5 bg-[#FAF7F2] dark:bg-[#141414] border-t border-amber-200/60 dark:border-[#2A2A2A] flex items-start gap-2 text-[11px] text-gray-700 dark:text-gray-300 shrink-0">
            <Info className="w-4 h-4 text-amber-600 dark:text-[#D4AF37] shrink-0 mt-0.5" />
            <p className="font-medium leading-snug">
              Toujours gratuits : alerte au fondateur, numéros d'urgence, envoi manuel par SMS ou WhatsApp.
            </p>
          </div>
        </ModuleStatusGuard>
      </div>
    </div>
  );
};
