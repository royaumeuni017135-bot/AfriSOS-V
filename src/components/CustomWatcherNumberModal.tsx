import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Sparkles, Hash, AlertTriangle, CheckCircle2, Clock, Send,
  ChevronRight, Info, Shield, Tag, Flame, HelpCircle, Lock, Coins, ShoppingBag
} from 'lucide-react';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import {
  WatcherNumberConfig,
  WatcherNumberCategory,
  WATCHER_NUMBER_CATEGORIES,
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  WATCHER_TOKEN_RATE_XOF,
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  isEligibleWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  watcherPriceInTokens,
  WatcherNumberRequest,
  isRequestReservationActive
} from '../config/watcherNumbersConfig';
import { auth } from '../config/firebase';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { CosmeticTokenSatchelModal } from './Wallet/CosmeticTokenSatchelModal';
import { TokenTermsNotice } from './TokenTermsNotice';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

interface CustomWatcherNumberModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: any;
  onNotify?: (message: string) => void;
  onPublicPseudoUpdated?: (newPublicPseudo: string) => void;
}

function generateWatcherPurchaseIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const CATEGORY_ORDER: WatcherNumberCategory[] = [
  'prestige',
  'suites',
  'deux_blocs',
  'miroirs',
  'cote_divoire',
  'ronds',
  'doublons'
];

const RARITY_MAP: Record<WatcherNumberCategory, { label: string; color: string }> = {
  prestige: { label: 'Rang S • Légendaire', color: 'text-amber-500 bg-amber-500/10 border-amber-500/30' },
  suites: { label: 'Rang A • Très Rare', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30' },
  deux_blocs: { label: 'Rang A • Harmonieux', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30' },
  cote_divoire: { label: 'Rang A • National 🇨🇮', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
  miroirs: { label: 'Rang B • Symétrique', color: 'text-purple-400 bg-purple-500/10 border-purple-500/30' },
  ronds: { label: 'Rang B • Net & Pur', color: 'text-blue-400 bg-blue-500/10 border-blue-500/30' },
  doublons: { label: 'Rang C • Distingué', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' }
};

export const CustomWatcherNumberModal: React.FC<CustomWatcherNumberModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onNotify,
  onPublicPseudoUpdated
}) => {
  const [catalog, setCatalog] = useState<WatcherNumberConfig[]>(DEFAULT_SELLABLE_WATCHER_NUMBERS);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<WatcherNumberConfig | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // Solde de jetons (lecture users/{uid}/tokenWallet/main comme dans AvatarShopModal)
  const [tokenBalance, setTokenBalance] = useState<number>(0);
  const [currentPublicPseudo, setCurrentPublicPseudo] = useState<string>(
    currentUser?.publicPseudo || ''
  );

  // État d'achat en jetons
  const [isPurchasing, setIsPurchasing] = useState<boolean>(false);
  const purchasingLockRef = useRef<boolean>(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState<string | null>(null);
  const [serverMissingTokens, setServerMissingTokens] = useState<number | null>(null);
  const [isSatchelOpen, setIsSatchelOpen] = useState<boolean>(false);
  const purchaseAttemptKeyRef = useRef<{
    number: string;
    expectedPriceTokens: number;
    key: string;
  } | null>(null);

  const resolvedUid = String(
    currentUser?.id || currentUser?.uid || auth.currentUser?.uid || ''
  ).trim();
  const { balance: walletXofBalance } = useWalletBalance(resolvedUid);

  useEffect(() => {
    if (currentUser?.publicPseudo) {
      setCurrentPublicPseudo(currentUser.publicPseudo);
    }
  }, [currentUser?.publicPseudo]);

  // Lecture temps réel du solde de jetons : users/{uid}/tokenWallet/main (comme AvatarShopModal)
  useEffect(() => {
    if (!isOpen || !resolvedUid || resolvedUid === 'guest_user_id') return;

    const db = getFirestore();
    const walletRef = doc(db, 'users', resolvedUid, 'tokenWallet', 'main');
    const unsubWallet = onSnapshot(
      walletRef,
      (snap) => {
        const bal = snap.exists() ? Number(snap.data()?.balance ?? 0) : 0;
        setTokenBalance(Number.isFinite(bal) ? bal : 0);
        setServerMissingTokens(null);
      },
      (err) => {
        console.warn('[CustomWatcherNumberModal] Wallet balance notice:', err?.message || err);
      }
    );

    return () => {
      unsubWallet();
    };
  }, [isOpen, resolvedUid]);

  const toggleCategoryExpand = (catKey: WatcherNumberCategory) => {
    setExpandedCategories(prev => ({ ...prev, [catKey]: !prev[catKey] }));
  };

  // Formulaire de demande personnalisée
  const [requestedNumberInput, setRequestedNumberInput] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Demandes de l'utilisateur connecté
  const [myRequests, setMyRequests] = useState<WatcherNumberRequest[]>([]);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const formSectionRef = React.useRef<HTMLDivElement>(null);

  // Chargement en parallèle du catalogue et des demandes du citoyen
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const fetchCatalogAndRequests = async () => {
      setLoading(true);
      setCatalogError(null);

      try {
        const token = await auth.currentUser?.getIdToken(false).catch(() => null);
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const [catOutcome, reqOutcome] = await Promise.allSettled([
          fetch('/api/watcher-numbers/catalog', { headers }),
          token ? fetch('/api/watcher-numbers/my-requests', { headers }) : Promise.resolve(null)
        ]);

        if (cancelled) return;

        if (catOutcome.status === 'fulfilled' && catOutcome.value) {
          const catRes = catOutcome.value;
          if (catRes.ok) {
            const data = await catRes.json().catch(() => ({}));
            if (data.numbers && Array.isArray(data.numbers)) {
              setCatalog(data.numbers);
            }
          } else {
            const errData = await catRes.json().catch(() => ({}));
            setCatalogError(errData.error || null);
          }
        }

        if (reqOutcome.status === 'fulfilled' && reqOutcome.value) {
          const reqRes = reqOutcome.value;
          if (reqRes.ok) {
            const data = await reqRes.json().catch(() => ({}));
            if (Array.isArray(data.requests)) {
              setMyRequests(data.requests);
            }
          }
        }
      } catch (err) {
        console.warn('[Watcher Numbers Modal] Erreur chargement initial:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchCatalogAndRequests();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Groupement des numéros par catégorie en filtrant ceux déjà vendus
  // (Règle : "Une fois accordé, il passe à 'vendu' et disparaît de l'étagère, de la liste vendable disponible")
  const shelfByFamily = useMemo(() => {
    const grouped: Record<WatcherNumberCategory, WatcherNumberConfig[]> = {
      prestige: [],
      suites: [],
      deux_blocs: [],
      miroirs: [],
      cote_divoire: [],
      ronds: [],
      doublons: []
    };

    catalog.forEach(item => {
      // Les numéros vendus disparaissent de l'étagère citoyenne
      if (item.status === 'SOLD') return;
      if (grouped[item.category]) {
        grouped[item.category].push(item);
      }
    });

    return grouped;
  }, [catalog]);

  // Analyse en temps réel de la saisie utilisateur du numéro demandé
  const evaluation = useMemo(() => {
    if (!requestedNumberInput.trim()) return null;
    const norm = normalizeWatcherNumber(requestedNumberInput);
    if (!norm) {
      return {
        validFormat: false,
        message: 'Format incomplet (6 chiffres attendus)'
      };
    }
    const forbidden = isForbiddenWatcherNumber(norm);
    if (forbidden.forbidden) {
      return {
        validFormat: true,
        forbidden: true,
        reason: forbidden.reason
      };
    }
    const eligible = isEligibleWatcherNumber(norm);
    return {
      validFormat: true,
      forbidden: false,
      eligible: eligible.eligible,
      category: eligible.category,
      reason: eligible.reason
    };
  }, [requestedNumberInput]);

  // Formatage automatique du numéro pendant la saisie (XXX-XXX)
  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 6);
    if (raw.length <= 3) {
      setRequestedNumberInput(raw);
    } else {
      setRequestedNumberInput(`${raw.slice(0, 3)}-${raw.slice(3, 6)}`);
    }
  };

  // Envoi rapide d'une demande de numéro (utilisé par le formulaire ET par la fiche rapide d'un numéro)
  const submitWatcherNumberRequest = async (rawTargetNumber: string, customMessage?: string): Promise<boolean> => {
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!assertEmailVerifiedForAction(currentUser)) {
      setSubmitError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return false;
    }

    const norm = normalizeWatcherNumber(rawTargetNumber);
    if (!norm) {
      setSubmitError('Veuillez saisir un numéro à 6 chiffres valide au format XXX-XXX.');
      return false;
    }

    const forbidden = isForbiddenWatcherNumber(norm);
    if (forbidden.forbidden) {
      setSubmitError(forbidden.reason || 'Ce numéro est strictement interdit.');
      return false;
    }

    const eligible = isEligibleWatcherNumber(norm);
    if (!eligible.eligible) {
      setSubmitError(eligible.reason || 'Ce numéro standard n\'est pas personnalisable.');
      return false;
    }

    setIsSubmitting(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const token = await auth.currentUser?.getIdToken(false);
      if (!token) {
        setSubmitError('Veuillez vous connecter pour faire une demande de numéro.');
        return false;
      }

      const res = await fetch('/api/watcher-numbers/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          requestedNumber: norm,
          message: (customMessage ?? messageInput).trim()
        }),
        signal: controller.signal
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSubmitError(data.error || 'Erreur lors de la soumission de votre demande.');
        return false;
      }

      const successMsg = data.message || `Demande envoyée pour Veilleur-${norm} ! Le Fondateur va l'examiner.`;
      setSubmitSuccess(successMsg);
      setRequestedNumberInput('');
      setMessageInput('');
      if (data.request) {
        setMyRequests(prev => [data.request, ...prev.filter(r => r.id !== data.request.id)]);
      }
      if (onNotify) {
        onNotify(`Demande enregistrée pour le numéro Veilleur-${norm}.`);
      }
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setSubmitError('Le serveur met trop de temps à répondre. Veuillez réessayer.');
      } else {
        setSubmitError(err?.message || 'Impossible de joindre le serveur.');
      }
      return false;
    } finally {
      clearTimeout(timeoutId);
      setIsSubmitting(false);
    }
  };

  // Soumission de la demande personnalisée au Fondateur
  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitWatcherNumberRequest(requestedNumberInput, messageInput);
  };

  // Achat direct en jetons via POST /api/watcher-numbers/purchase
  const handlePurchaseNumber = async (item: WatcherNumberConfig) => {
    if (purchasingLockRef.current || isPurchasing) return;

    if (!assertEmailVerifiedForAction(currentUser)) {
      setPurchaseError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }

    const norm = normalizeWatcherNumber(item.number);
    if (!norm) {
      setPurchaseError('Numéro de Veilleur invalide.');
      return;
    }

    const expectedPriceTokens = watcherPriceInTokens(item);

    // Clé d'idempotence UUID générée une seule fois par tentative et conservée en cas de nouvel essai
    if (
      !purchaseAttemptKeyRef.current ||
      purchaseAttemptKeyRef.current.number !== norm ||
      purchaseAttemptKeyRef.current.expectedPriceTokens !== expectedPriceTokens
    ) {
      purchaseAttemptKeyRef.current = {
        number: norm,
        expectedPriceTokens,
        key: generateWatcherPurchaseIdempotencyKey()
      };
    }
    const idempotencyKey = purchaseAttemptKeyRef.current.key;

    purchasingLockRef.current = true;
    setIsPurchasing(true);
    setPurchaseError(null);
    setPurchaseSuccess(null);

    try {
      const token = await auth.currentUser?.getIdToken(false);
      if (!token) {
        setPurchaseError('Veuillez vous connecter pour acheter ce numéro.');
        return;
      }

      const res = await fetch('/api/watcher-numbers/purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          number: norm,
          idempotencyKey,
          expectedPriceTokens
        })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        // 409 : Prix changé -> réafficher le nouveau prix
        if (
          res.status === 409 &&
          (typeof data.priceTokens === 'number' ||
            typeof data.priceXof === 'number' ||
            /prix/i.test(String(data.error || '')))
        ) {
          const updatedPriceTokens =
            typeof data.priceTokens === 'number'
              ? data.priceTokens
              : watcherPriceInTokens(Number(data.priceXof || 0));
          const updatedPriceXof =
            typeof data.priceXof === 'number'
              ? data.priceXof
              : updatedPriceTokens * WATCHER_TOKEN_RATE_XOF;

          setCatalog((prev) =>
            prev.map((c) =>
              c.number === norm
                ? {
                    ...c,
                    priceXof: updatedPriceXof,
                    originalPriceXof: null,
                    offerPriceXof: null
                  }
                : c
            )
          );
          setSelectedItem((prev) =>
            prev && prev.number === norm
              ? {
                  ...prev,
                  priceXof: updatedPriceXof,
                  originalPriceXof: null,
                  offerPriceXof: null
                }
              : prev
          );
          // Le prix ayant changé, la prochaine tentative utilisera le nouveau prix
          purchaseAttemptKeyRef.current = null;
          setPurchaseError(
            `Le prix a changé : nouveau tarif ${updatedPriceTokens.toLocaleString('fr-FR')} jetons (≈ ${updatedPriceXof.toLocaleString('fr-FR')} F).`
          );
          return;
        }

        // 409 : Numéro déjà pris ou réservé
        if (res.status === 409 || /déjà attribué|déjà pris|réservé/i.test(String(data.error || ''))) {
          setPurchaseError(
            data.error || "Ce numéro de Veilleur est déjà pris et n'est plus disponible."
          );
          return;
        }

        // 403 : Module inactif
        if (res.status === 403 || /module.*actif|inactif/i.test(String(data.error || ''))) {
          setPurchaseError(
            data.error || "Le module de numéros de Veilleur personnalisés n'est pas actif actuellement."
          );
          return;
        }

        // 400 : Solde insuffisant
        if (typeof data.missingTokens === 'number' && data.missingTokens > 0) {
          setServerMissingTokens(data.missingTokens);
          setPurchaseError(
            data.error || `Il vous manque ${data.missingTokens} jetons pour acquérir ce numéro.`
          );
          return;
        }

        // 400 : Numéro indisponible
        if (/indisponible|pas disponible|bloqué/i.test(String(data.error || ''))) {
          setPurchaseError(
            data.error || "Ce numéro de Veilleur n'est pas disponible à la vente."
          );
          return;
        }

        setPurchaseError(data.error || "Erreur lors de l'achat du numéro.");
        return;
      }

      // Succès de l'achat
      purchaseAttemptKeyRef.current = null;
      const newPseudo = data.publicPseudo || formatFullWatcherPseudo(norm);
      if (typeof data.newBalance === 'number') {
        setTokenBalance(data.newBalance);
      }
      setServerMissingTokens(null);
      setCurrentPublicPseudo(newPseudo);

      const confirmMsg =
        data.message || `Confirmation : votre nouveau pseudonyme citoyen est ${newPseudo}.`;
      setPurchaseSuccess(confirmMsg);
      setSubmitSuccess(confirmMsg);

      // Marquer le numéro comme vendu dans le catalogue local
      setCatalog((prev) =>
        prev.map((c) => (c.number === norm ? { ...c, status: 'SOLD' } : c))
      );

      if (onPublicPseudoUpdated) {
        onPublicPseudoUpdated(newPseudo);
      }
      if (onNotify) {
        onNotify(confirmMsg);
      }
    } catch (err: any) {
      setPurchaseError(err?.message || "Erreur réseau lors de l'achat du numéro.");
    } finally {
      purchasingLockRef.current = false;
      setIsPurchasing(false);
    }
  };

  // Demande en cours active ou réservation active
  const pendingRequest = myRequests.find(r => r.status === 'PENDING');
  const activeReservation = myRequests.find(r => isRequestReservationActive(r));

  if (!isOpen) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      data-desktop-overlay="true"
      aria-labelledby="custom-watcher-number-modal-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 shadow-2xl overflow-hidden">
        {/* En-tête */}
        <div className="flex items-center justify-between gap-3 p-4 sm:p-6 border-b border-gray-100 dark:border-stone-800 bg-gradient-to-r from-amber-500/5 via-transparent to-transparent">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 flex items-center justify-center text-[#D4AF37] border border-[#D4AF37]/30 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="custom-watcher-number-modal-title"
                className="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2 flex-wrap"
              >
                <span>Numéros de Veilleur d'Exception</span>
                {currentPublicPseudo && (
                  <span
                    data-testid="watcher-current-pseudo-badge"
                    className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono font-bold"
                  >
                    {currentPublicPseudo}
                  </span>
                )}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                L'étagère officielle des identifiants prestigieux • Anonymat absolu garanti
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Solde de jetons de l'utilisateur */}
            <div
              data-testid="watcher-modal-token-balance"
              className="px-3 py-1.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center gap-1.5 text-[#D4AF37] font-mono font-bold text-xs shadow-xs"
            >
              <Coins className="w-4 h-4 shrink-0" />
              <span>{tokenBalance.toLocaleString('fr-FR')} jetons</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre des numéros de Veilleur"
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corps déroulant */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 scrollbar-thin">
          <TokenTermsNotice />
          {/* Bandeau d'information sur les réservations actives du citoyen */}
          {activeReservation && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-amber-300">
              <Clock className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-400 text-sm">
                  🎉 Réservation 48h active pour Veilleur-{activeReservation.requestedNumber} !
                </p>
                <p className="text-amber-200/90">
                  Votre demande a été acceptée au tarif de{' '}
                  <span className="font-bold underline">
                    {watcherPriceInTokens(activeReservation.proposedPriceXof || 0).toLocaleString('fr-FR')} jetons
                  </span>.
                  Ce numéro vous est exclusivement réservé jusqu'au{' '}
                  {activeReservation.expirationDate
                    ? new Date(activeReservation.expirationDate).toLocaleString('fr-FR')
                    : '48h'}.
                </p>
              </div>
            </div>
          )}

          {submitSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs flex items-center gap-2.5 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{submitSuccess}</span>
            </div>
          )}

          {pendingRequest && !activeReservation && (
            <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center gap-3 text-blue-300 text-xs">
              <Clock className="w-4 h-4 shrink-0 text-blue-400" />
              <span>
                Votre demande pour le numéro <strong className="font-mono text-white">Veilleur-{pendingRequest.requestedNumber}</strong> est actuellement en cours d'examen par le Fondateur.
              </span>
            </div>
          )}

          {/* L'Étagère : Bandes horizontales par famille */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#D4AF37]" />
                L'Étagère des Familles Rares
              </h3>
              <span className="text-xs text-gray-400">
                {catalog.filter(c => c.status !== 'SOLD').length} numéros disponibles
              </span>
            </div>

            {CATEGORY_ORDER.map(catKey => {
              const meta = WATCHER_NUMBER_CATEGORIES[catKey];
              const items = shelfByFamily[catKey] || [];
              if (items.length === 0) return null;
              const isExpanded = Boolean(expandedCategories[catKey]);
              const categoryDefaultTokens = watcherPriceInTokens(DEFAULT_WATCHER_CATEGORY_PRICES[catKey]);

              return (
                <div key={catKey} className="space-y-2.5 p-3 rounded-2xl bg-gray-50/70 dark:bg-stone-800/30 border border-gray-100 dark:border-stone-800/80">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base">{meta.emoji}</span>
                        <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-white">
                          {meta.label}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-200/80 dark:bg-stone-800 text-gray-600 dark:text-gray-300 font-mono font-bold">
                          {items.length}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 font-mono font-bold inline-flex items-center gap-1">
                          <Coins className="w-2.5 h-2.5" />
                          {categoryDefaultTokens.toLocaleString('fr-FR')} jetons
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                        {meta.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCategoryExpand(catKey)}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs transition-all cursor-pointer shadow-xs"
                    >
                      <span>{isExpanded ? 'Réduire' : 'Voir tout'}</span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isExpanded ? '-rotate-90' : 'rotate-90'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Affichage : grille complète si "Voir tout" est activé, sinon carrousel d'aperçu */}
                  <div
                    className={
                      isExpanded
                        ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1 px-1 animate-fadeIn'
                        : 'flex gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin px-1'
                    }
                  >
                    {items.map(item => {
                      const effectivePriceXof = getEffectiveWatcherNumberPrice(item);
                      const effectiveTokens = watcherPriceInTokens(effectivePriceXof);
                      const originalTokens = item.originalPriceXof
                        ? watcherPriceInTokens(item.originalPriceXof)
                        : null;
                      const isSale = Boolean(originalTokens && effectiveTokens < originalTokens);
                      const isBlocked = item.status === 'BLOCKED';

                      return (
                        <button
                          key={item.number}
                          type="button"
                          onClick={() => {
                            setSubmitError(null);
                            setPurchaseError(null);
                            setPurchaseSuccess(null);
                            setServerMissingTokens(null);
                            if (purchaseAttemptKeyRef.current?.number !== normalizeWatcherNumber(item.number)) {
                              purchaseAttemptKeyRef.current = null;
                            }
                            setSelectedItem(item);
                          }}
                          className={`${
                            isExpanded ? 'w-full' : 'shrink-0 w-36 sm:w-40'
                          } p-3 rounded-2xl border text-left transition-all duration-200 relative group cursor-pointer ${
                            isBlocked
                              ? 'bg-gray-100 dark:bg-stone-800/40 border-gray-200 dark:border-stone-800 opacity-60'
                              : 'bg-white dark:bg-stone-900/90 border-gray-200 dark:border-stone-800 hover:border-[#D4AF37]/60 hover:shadow-lg dark:hover:shadow-[#D4AF37]/5'
                          }`}
                        >
                          {/* Badge spécial ou statut */}
                          {item.badge && (
                            <span className="absolute -top-2 left-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#D4AF37] text-black shadow-sm">
                              {item.badge}
                            </span>
                          )}

                          {item.status === 'RESERVED' && (
                            <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-500 text-black shadow-sm flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              Réservé
                            </span>
                          )}

                          <div className="mt-1">
                            <span className="text-[10px] text-gray-400 font-medium block">
                              Veilleur
                            </span>
                            <span className="font-mono font-black text-base text-gray-900 dark:text-white tracking-wider block">
                              {item.number}
                            </span>
                          </div>

                          <div className="mt-3 pt-2 border-t border-gray-100 dark:border-stone-800/80 flex items-center justify-between">
                            <div>
                              {isSale && originalTokens && (
                                <span className="text-[10px] text-gray-400 line-through block font-mono">
                                  {originalTokens.toLocaleString('fr-FR')} jetons
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#D4AF37] font-mono inline-flex items-center gap-1">
                                <Coins className="w-3 h-3 shrink-0" />
                                <span>{effectiveTokens.toLocaleString('fr-FR')} jetons</span>
                              </span>
                              <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono block">
                                ≈ {effectivePriceXof.toLocaleString('fr-FR')} F
                              </span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] transition-colors" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Section du bas : Demander un numéro d'exception sur-mesure */}
          <div ref={formSectionRef} className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-amber-500/10 via-stone-800/50 to-stone-900/90 border border-amber-500/20 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]">
                <Send className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  Demander un Numéro Spécifique
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Vous cherchez un indicatif rare ou une combinaison d'exception ? Soumettez votre demande directe au Fondateur.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitRequest} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <label htmlFor="custom-requested-number-input" className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block">
                    Numéro souhaité (XXX-XXX)
                  </label>
                  <div className="relative">
                    <input
                      id="custom-requested-number-input"
                      type="text"
                      placeholder="Ex: 777-888"
                      value={requestedNumberInput}
                      onChange={handleNumberChange}
                      maxLength={7}
                      className="w-full p-3 rounded-xl bg-white dark:bg-stone-900 border border-gray-300 dark:border-stone-700 text-gray-900 dark:text-white font-mono font-black text-sm tracking-widest placeholder-gray-400 outline-none focus:border-[#D4AF37]"
                    />
                    <Hash className="w-4 h-4 text-gray-400 absolute right-3 top-3.5 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="custom-requested-message-input" className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block">
                    Message court au Fondateur (facultatif)
                  </label>
                  <input
                    id="custom-requested-message-input"
                    type="text"
                    placeholder="Ex: Numéro symbolique pour mon engagement sentinelle..."
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    maxLength={140}
                    className="w-full p-3 rounded-xl bg-white dark:bg-stone-900 border border-gray-300 dark:border-stone-700 text-gray-900 dark:text-white text-xs placeholder-gray-400 outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {/* Évaluation prédictive temps réel */}
              {evaluation && (
                <div className="text-xs">
                  {evaluation.forbidden ? (
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{evaluation.reason}</span>
                    </div>
                  ) : !evaluation.eligible ? (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center gap-2">
                      <Info className="w-4 h-4 shrink-0" />
                      <span>{evaluation.reason}</span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Numéro d'exception éligible : Famille {WATCHER_NUMBER_CATEGORIES[evaluation.category || 'prestige'].label}
                      </span>
                      <span className="font-mono font-bold text-xs inline-flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>
                          Tarif suggéré : {watcherPriceInTokens(DEFAULT_WATCHER_CATEGORY_PRICES[evaluation.category || 'prestige']).toLocaleString('fr-FR')} jetons
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {submitError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {submitSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{submitSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-gray-400">
                  Règle : 1 seule demande en attente • 3 demandes max par 24h
                </span>
                <button
                  type="submit"
                  disabled={isSubmitting || !requestedNumberInput || Boolean(evaluation?.forbidden) || Boolean(evaluation && !evaluation.eligible)}
                  className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b89528] disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isSubmitting ? 'Envoi en cours...' : 'Envoyer ma demande'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Fiche détaillée interactive sur clic d'une carte */}
        {selectedItem && (() => {
          const selEffectivePriceXof = getEffectiveWatcherNumberPrice(selectedItem);
          const selEffectiveTokens = watcherPriceInTokens(selEffectivePriceXof);
          const selOriginalTokens = selectedItem.originalPriceXof
            ? watcherPriceInTokens(selectedItem.originalPriceXof)
            : null;
          const selIsSale = Boolean(selOriginalTokens && selEffectiveTokens < selOriginalTokens);
          const computedMissing = Math.max(0, selEffectiveTokens - tokenBalance);
          const missingTokens =
            serverMissingTokens !== null && serverMissingTokens > 0
              ? serverMissingTokens
              : computedMissing;

          return (
            <div className="absolute inset-0 z-20 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-md p-6 rounded-3xl bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 shadow-2xl space-y-4 animate-scaleUp">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${RARITY_MAP[selectedItem.category].color}`}>
                    {RARITY_MAP[selectedItem.category].label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-stone-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-center py-2 space-y-1">
                  <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">
                    Identifiant Citoyen Protégé
                  </span>
                  <h3 className="font-mono text-3xl font-black text-gray-900 dark:text-white tracking-widest text-[#D4AF37]">
                    {formatFullWatcherPseudo(selectedItem.number)}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {WATCHER_NUMBER_CATEGORIES[selectedItem.category].description}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-stone-800/60 border border-gray-200 dark:border-stone-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">Famille :</span>
                    <span className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                      <span>{WATCHER_NUMBER_CATEGORIES[selectedItem.category].emoji}</span>
                      <span>{WATCHER_NUMBER_CATEGORIES[selectedItem.category].label}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">Prix :</span>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {selIsSale && selOriginalTokens && (
                          <span className="text-[10px] text-gray-400 line-through font-mono">
                            {selOriginalTokens.toLocaleString('fr-FR')} jetons
                          </span>
                        )}
                        <span
                          data-testid="selected-watcher-price-tokens"
                          className="font-mono font-bold text-sm text-[#D4AF37] inline-flex items-center gap-1"
                        >
                          <Coins className="w-3.5 h-3.5 shrink-0" />
                          <span>{selEffectiveTokens.toLocaleString('fr-FR')} jetons</span>
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono block">
                        ≈ {selEffectivePriceXof.toLocaleString('fr-FR')} F
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">Votre solde :</span>
                    <span className="font-mono font-bold text-gray-900 dark:text-white inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{tokenBalance.toLocaleString('fr-FR')} jetons</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">État du numéro :</span>
                    {selectedItem.status === 'RESERVED' ? (
                      <span className="font-bold text-amber-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Réservé (Réservation 48h active)
                      </span>
                    ) : selectedItem.status === 'BLOCKED' ? (
                      <span className="font-bold text-stone-400 flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" />
                        Bloqué
                      </span>
                    ) : selectedItem.status === 'SOLD' ? (
                      <span className="font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Acquis
                      </span>
                    ) : (
                      <span className="font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Disponible immédiatement
                      </span>
                    )}
                  </div>
                </div>

                {/* Alerte si jetons manquants + bouton d'ouverture de la Sacoche à Jetons */}
                {missingTokens > 0 && !purchaseSuccess && (
                  <div
                    data-testid="watcher-missing-tokens-box"
                    className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2.5"
                  >
                    <div className="flex items-center gap-2 font-bold text-amber-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Il vous manque {missingTokens} jetons</span>
                    </div>
                    <button
                      type="button"
                      data-testid="buy-missing-tokens-btn"
                      onClick={() => setIsSatchelOpen(true)}
                      className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Acheter les jetons manquants</span>
                    </button>
                  </div>
                )}

                {purchaseError && (
                  <div
                    data-testid="watcher-purchase-error"
                    className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{purchaseError}</span>
                  </div>
                )}

                {purchaseSuccess && (
                  <div
                    data-testid="watcher-purchase-success"
                    className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs flex items-center gap-2 font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{purchaseSuccess}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    data-testid="pay-watcher-number-btn"
                    disabled={
                      isPurchasing ||
                      selectedItem.status === 'BLOCKED' ||
                      selectedItem.status === 'SOLD'
                    }
                    onClick={() => handlePurchaseNumber(selectedItem)}
                    className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b89528] disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Payer {selEffectiveTokens} jetons</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Sacoche à Jetons Cosmétiques (présélectionne le plus petit pack couvrant le manque) */}
        <CosmeticTokenSatchelModal
          isOpen={isSatchelOpen}
          onClose={() => setIsSatchelOpen(false)}
          currentUserId={resolvedUid || 'citizen'}
          availableXofBalance={walletXofBalance}
          requiredMissingTokens={
            selectedItem
              ? serverMissingTokens !== null && serverMissingTokens > 0
                ? serverMissingTokens
                : Math.max(0, watcherPriceInTokens(selectedItem) - tokenBalance)
              : undefined
          }
        />
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
