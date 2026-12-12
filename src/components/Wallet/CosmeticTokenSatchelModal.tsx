import React, { useState, useEffect, useMemo } from 'react';
import { InfoBubble } from '../ui/InfoBubble';
import { 
  X, Coins, ShoppingBag, Sparkles, RefreshCw, CheckCircle, 
  AlertTriangle, Wallet, Plus, ShieldAlert, Lock, Tag
} from 'lucide-react';
import { getAuth } from 'firebase/auth';
import { collection, doc, getFirestore, onSnapshot, query, where } from 'firebase/firestore';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { TokenPackConfig, DEFAULT_TOKEN_PACKS, getEffectivePrice, isOfferActive, isPromoPack, packTotalTokens, addPaymentFees, tokenPackPricing } from '../../config/avatarShop';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';
import { TokenTermsNotice } from '../TokenTermsNotice';

interface CosmeticTokenSatchelModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  availableXofBalance: number;
  onOpenRecharge?: () => void;
  isFounder?: boolean;
  requiredMissingTokens?: number;
  /** Mode Boutique : paiement direct par Mobile Money uniquement (aucun solde en FCFA n'est utilisé ni affiché). */
  directOnly?: boolean;
}

const SASPAY_ORDER_KEY = 'afrisos_saspay_pending_order';
/** Au-delà de ce délai, une attente de paiement est abandonnée (la page de paiement a été fermée). */
const SASPAY_PENDING_MAX_MS = 20 * 60 * 1000;

/** Lit la commande en attente ; efface les attentes périmées ou d'ancien format (sans horodatage). */
function readSaspayPendingOrder(now: number = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(SASPAY_ORDER_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === 'string' && typeof parsed.at === 'number' && now - parsed.at < SASPAY_PENDING_MAX_MS) {
        return parsed.id;
      }
    } catch {
      // Ancien format (orderId brut, sans horodatage) : on ne peut pas savoir depuis quand il attend, on l'efface.
    }
    localStorage.removeItem(SASPAY_ORDER_KEY);
  } catch { /* stockage indisponible */ }
  return null;
}

function clearSaspayPendingOrder() {
  try { localStorage.removeItem(SASPAY_ORDER_KEY); } catch { /* ignoré */ }
}

async function saspayAuthedFetch(path: string, init?: { method?: string; body?: unknown }) {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Veuillez vous connecter.');
  const idToken = await user.getIdToken();
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: init?.body ? JSON.stringify(init.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export function sortTokenPacks(
  packs: TokenPackConfig[],
  now: number | string | Date = Date.now()
): TokenPackConfig[] {
  return [...packs].sort(
    (a, b) =>
      (Number(a.tokens || 0) - Number(b.tokens || 0)) ||
      (getEffectivePrice(a, now) - getEffectivePrice(b, now))
  );
}

export function selectSmallestPackCoveringMissing(
  packs: TokenPackConfig[],
  missingTokens?: number,
  now: number | string | Date = Date.now()
): TokenPackConfig {
  const sorted = sortTokenPacks(packs, now);
  if (missingTokens && Number.isFinite(missingTokens) && missingTokens > 0 && sorted.length > 0) {
    const covering = sorted.find((p) => Number(p.tokens || 0) >= missingTokens);
    if (covering) return covering;
    return sorted[sorted.length - 1];
  }
  return sorted.find((p) => p.popular) || sorted[0];
}

export const CosmeticTokenSatchelModal: React.FC<CosmeticTokenSatchelModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  availableXofBalance,
  onOpenRecharge,
  isFounder = false,
  requiredMissingTokens,
  directOnly = false
}) => {
  const [tokenBalance, setTokenBalance] = useState<number>(0);
  const [allTokenPacks, setTokenPacks] = useState<TokenPackConfig[]>(() => sortTokenPacks(DEFAULT_TOKEN_PACKS));
  // Offres promotionnelles : une seule fois par personne. Dès qu'elle en a acheté une, elle disparaît (le serveur refuse aussi un 2e achat).
  const [usedPackIds, setUsedPackIds] = useState<Set<string>>(() => new Set());
  const tokenPacks = useMemo(() => allTokenPacks.filter((p) => !(isPromoPack(p) && usedPackIds.has(p.id))), [allTokenPacks, usedPackIds]);
  const [selectedPack, setSelectedPack] = useState<TokenPackConfig>(() =>
    selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, requiredMissingTokens)
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const pendingIdempotencyKeyRef = React.useRef<string | null>(null);
  const userManuallySelectedRef = React.useRef<boolean>(false);
  const [packTab, setPackTab] = useState<'NORMAL' | 'PROMO'>('NORMAL');
  const tokenPacksRef = React.useRef<TokenPackConfig[]>(tokenPacks);
  tokenPacksRef.current = tokenPacks;

  // Paiement SasPay (bouton visible seulement si le serveur l'autorise : Fondateur tant que le module est caché)
  const [saspayEnabled, setSaspayEnabled] = useState<boolean>(false);
  const [saspayWaiting, setSaspayWaiting] = useState<boolean>(false);
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const st = await saspayAuthedFetch('/api/saspay/status');
        if (cancelled) return;
        setSaspayEnabled(Boolean(st.data?.enabled));
        const pending = readSaspayPendingOrder();
        if (pending && st.data?.enabled) setSaspayWaiting(true);
      } catch {
        if (!cancelled) setSaspayEnabled(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen]);
  useEffect(() => {
    if (!saspayWaiting) return;
    let stopped = false;
    let tries = 0;
    const tick = async () => {
      const orderId = readSaspayPendingOrder();
      if (!orderId) { setSaspayWaiting(false); return; }
      tries += 1;
      try {
        const r = await saspayAuthedFetch('/api/saspay/confirm', { method: 'POST', body: { orderId } });
        if (stopped) return;
        if (r.data?.state === 'PAID') {
          clearSaspayPendingOrder();
          setSaspayWaiting(false);
          setFeedback({ type: 'success', message: r.data.message || 'Paiement reçu : jetons ajoutés.' });
          return;
        }
      } catch { /* on réessaie */ }
      if (tries >= 150) {
        clearSaspayPendingOrder();
        setSaspayWaiting(false);
      }
    };
    void tick();
    const id = window.setInterval(tick, 4000);
    return () => { stopped = true; window.clearInterval(id); };
  }, [saspayWaiting]);

  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const rawSatchelStatus = getModuleStatus('cosmetic_token_satchel') || 'COMING_SOON';
  const rawShopStatus = getModuleStatus('avatar_shop') || 'ACTIVE';
  const satchelStatus = rawSatchelStatus !== 'ACTIVE' ? rawSatchelStatus : rawShopStatus;
  const isCitizenVisible = isModuleCitizenVisible('cosmetic_token_satchel') && isModuleCitizenVisible('avatar_shop');
  const userIsFounder = isFounder || isSuperFounder;

  // À chaque ouverture (isOpen devient true) ou quand requiredMissingTokens change,
  // présélectionne le plus petit pack couvrant le manque sans remplacer un choix manuel après l'ouverture.
  useEffect(() => {
    if (!isOpen) {
      userManuallySelectedRef.current = false;
      return;
    }
    userManuallySelectedRef.current = false;
    setSelectedPack(
      selectSmallestPackCoveringMissing(tokenPacksRef.current, requiredMissingTokens)
    );
  }, [isOpen, requiredMissingTokens]);

  // Si la rubrique Promotions a disparu, on revient aux packs normaux
  useEffect(() => {
    if (packTab === 'PROMO' && !tokenPacks.some((p) => isPromoPack(p))) setPackTab('NORMAL');
  }, [tokenPacks, packTab]);

  // Le pack choisi doit toujours être l'un de ceux affichés dans la catégorie ouverte (jamais un pack caché).
  useEffect(() => {
    if (tokenPacks.length === 0) return;
    const cat = (p: TokenPackConfig) => (isPromoPack(p) ? 'PROMO' : 'NORMAL');
    if (!userManuallySelectedRef.current && requiredMissingTokens && requiredMissingTokens > 0) {
      const sel = tokenPacks.find((p) => p.id === selectedPack?.id);
      if (sel && cat(sel) !== packTab) setPackTab(cat(sel));
      return;
    }
    const list = tokenPacks.filter((p) => cat(p) === packTab);
    if (list.length > 0 && !list.some((p) => p.id === selectedPack?.id)) {
      setSelectedPack(selectSmallestPackCoveringMissing(list, requiredMissingTokens));
    }
  }, [tokenPacks, packTab, selectedPack?.id]);

  // Une seule fois à l'ouverture : le serveur ajoute les packs normaux manquants.
  useEffect(() => {
    if (isOpen) fetch('/api/tokens/packs').catch(() => {});
  }, [isOpen]);

  // Firestore live sync for Dynamic Token Packs & Special Offers
  useEffect(() => {
    if (!isOpen) return;
    const db = getFirestore();
    const packsCol = collection(db, 'tokenPacks');

    let unsubUsed: (() => void) | null = null;
    try {
      const uid = getAuth().currentUser?.uid;
      if (uid) {
        unsubUsed = onSnapshot(query(collection(db, 'tokenLedger'), where('uid', '==', uid), where('type', '==', 'wallet_buy')), (snap) => {
          const ids = new Set<string>();
          snap.forEach((d) => { const pid = (d.data() as any)?.packId; if (pid) ids.add(String(pid)); });
          setUsedPackIds(ids);
        }, () => { /* sans effet : le serveur refuse de toute façon un 2e achat */ });
      }
    } catch { /* sans effet */ }

    const unsubPacks = onSnapshot(packsCol, (snap) => {
      if (!snap.empty) {
        const loaded: TokenPackConfig[] = [];
        snap.forEach((d) => {
          const data = d.data() as TokenPackConfig;
          if (data.active !== false) {
            loaded.push({ ...data, id: d.id });
          }
        });
        // Les packs normaux officiels sont toujours proposés, même s'ils ne sont pas encore copiés dans la base.
        const ids = new Set(loaded.map((p) => p.id));
        for (const dp of DEFAULT_TOKEN_PACKS) if (dp.id.startsWith('normal_') && !ids.has(dp.id) && dp.active !== false) loaded.push(dp);
        const sorted = sortTokenPacks(loaded);
        if (sorted.length > 0) {
          setTokenPacks(sorted);
          setSelectedPack((prev) => {
            if (!userManuallySelectedRef.current && requiredMissingTokens && requiredMissingTokens > 0) {
              return selectSmallestPackCoveringMissing(sorted, requiredMissingTokens);
            }
            const match = sorted.find((p) => p.id === prev?.id);
            return match || sorted.find((p) => p.popular) || sorted[0];
          });
        }
      } else {
        // Trigger server seed of default packs if Firestore collection is empty
        fetch('/api/tokens/packs')
          .then((r) => r.json())
          .then((data) => {
            if (data?.packs?.length > 0) {
              const activePacks = sortTokenPacks(
                data.packs.filter((p: TokenPackConfig) => p.active !== false)
              );
              if (activePacks.length > 0) {
                setTokenPacks(activePacks);
                setSelectedPack((prev) => {
                  if (!userManuallySelectedRef.current && requiredMissingTokens && requiredMissingTokens > 0) {
                    return selectSmallestPackCoveringMissing(activePacks, requiredMissingTokens);
                  }
                  return activePacks.find((p: TokenPackConfig) => p.id === prev?.id) || activePacks[0];
                });
              }
            }
          })
          .catch(() => {});
      }
    }, () => {
      const fallback = sortTokenPacks(DEFAULT_TOKEN_PACKS);
      setTokenPacks(fallback);
      if (!userManuallySelectedRef.current && requiredMissingTokens && requiredMissingTokens > 0) {
        setSelectedPack(selectSmallestPackCoveringMissing(fallback, requiredMissingTokens));
      }
    });

    return () => { unsubPacks(); if (unsubUsed) unsubUsed(); };
  }, [isOpen]);

  // Firestore live sync for Token Balance
  useEffect(() => {
    if (!isOpen || !currentUserId || currentUserId === 'guest_user_id') return;

    const db = getFirestore();
    const walletRef = doc(db, 'users', currentUserId, 'tokenWallet', 'main');
    
    const unsub = onSnapshot(walletRef, (snap) => {
      if (snap.exists()) {
        setTokenBalance(snap.data()?.balance ?? 0);
      } else {
        // Fallback to 'current' if 'main' doesn't exist
        const fallbackRef = doc(db, 'users', currentUserId, 'tokenWallet', 'current');
        const unsubFallback = onSnapshot(fallbackRef, (fallbackSnap) => {
          setTokenBalance(fallbackSnap.exists() ? (fallbackSnap.data()?.balance ?? 0) : 0);
        }, (fallbackErr) => {
          console.warn('[CosmeticTokenSatchelModal] Fallback token balance notice:', fallbackErr?.message || fallbackErr);
        });
        return () => unsubFallback();
      }
    }, (err) => {
      console.warn('[CosmeticTokenSatchelModal] Token balance notice:', err?.message || err);
    });

    return () => unsub();
  }, [isOpen, currentUserId]);

  if (!isOpen) return null;

  // Si le module est masqué pour les citoyens et que l'utilisateur n'est pas fondateur
  if ((satchelStatus === 'HIDDEN' || !isCitizenVisible) && !userIsFounder) {
    return (
      <div data-desktop-overlay="true" className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in select-none">
        <div className="w-full max-w-md bg-white dark:bg-[#141414] text-gray-900 dark:text-white rounded-3xl border-2 border-amber-400 dark:border-[#D4AF37]/50 p-6 shadow-2xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-[#D4AF37] border border-amber-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black font-serif">Module Temporairement Masqué</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            La sacoche de jetons cosmétiques n'est actuellement pas disponible au public.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    );
  }

  const isModuleDisabled = !userIsFounder && (satchelStatus === 'MAINTENANCE' || satchelStatus === 'COMING_SOON');
  const selectedEffectivePrice = getEffectivePrice(selectedPack);
  const selectedBasePrice = selectedPack.originalPriceXof ?? selectedPack.basePrice ?? selectedEffectivePrice;
  const selectedOfferActive = isOfferActive(selectedPack);

  const handleSaspayPay = async () => {
    if (!selectedPack || loading || saspayWaiting) return;
    setFeedback(null);
    if (!assertEmailVerifiedForAction()) {
      setFeedback({ type: 'error', message: UNVERIFIED_EMAIL_ACTION_MESSAGE });
      return;
    }
    try {
      setLoading(true);
      const r = await saspayAuthedFetch('/api/saspay/checkout', {
        method: 'POST',
        body: { packId: selectedPack.id, expectedPriceXof: addPaymentFees(selectedEffectivePrice), expectedTokens: packTotalTokens(selectedPack) }
      });
      if (!r.ok || !r.data?.checkoutUrl) {
        throw new Error(r.data?.error || r.data?.message || 'Le paiement n\'a pas pu démarrer.');
      }
      try { localStorage.setItem(SASPAY_ORDER_KEY, JSON.stringify({ id: String(r.data.orderId), at: Date.now() })); } catch { /* ignoré */ }
      setSaspayWaiting(true);
      setFeedback({ type: 'success', message: 'Page de paiement ouverte. Après avoir payé, reviens ici : tes jetons arrivent tout seuls.' });
      window.open(String(r.data.checkoutUrl), '_blank', 'noopener');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur réseau lors du paiement.' });
    } finally {
      setLoading(false);
    }
  };

  const handleBuyPack = async () => {
    if (!selectedPack || isModuleDisabled || loading) return;
    setFeedback(null);

    if (!assertEmailVerifiedForAction()) {
      setFeedback({
        type: 'error',
        message: UNVERIFIED_EMAIL_ACTION_MESSAGE
      });
      return;
    }

    if (availableXofBalance < selectedEffectivePrice) {
      setFeedback({
        type: 'error',
        message: `Solde de crédit AfriSOS insuffisant (${availableXofBalance.toLocaleString('fr-FR')} XOF disponible). Veuillez recharger votre portefeuille.`
      });
      return;
    }

    if (!pendingIdempotencyKeyRef.current) {
      pendingIdempotencyKeyRef.current = `satchel_${selectedPack.id}_${selectedEffectivePrice}_${selectedPack.tokens}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    }
    const idempotencyKey = pendingIdempotencyKeyRef.current;

    try {
      setLoading(true);
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error("Veuillez vous connecter pour acheter des jetons.");
      const idToken = await user.getIdToken();

      const res = await fetch('/api/wallet/tokens/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          packId: selectedPack.id,
          expectedPriceXof: selectedEffectivePrice,
          expectedTokens: selectedPack.tokens,
          idempotencyKey
        })
      });

      const data = await res.json();
      if (!res.ok) {
        pendingIdempotencyKeyRef.current = null;
        throw new Error(data.error || "Échec de la transaction");
      }

      pendingIdempotencyKeyRef.current = null;
      setFeedback({
        type: 'success',
        message: data.message || `Félicitations ! +${selectedPack.tokens} jetons crédités dans votre sacoche !`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || "Erreur réseau lors de l'achat"
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4 animate-in fade-in select-none">
      <div className="w-full max-w-lg bg-white dark:bg-[#0E0E0E] text-gray-900 dark:text-white rounded-t-[2.5rem] sm:rounded-3xl border-2 border-amber-400 dark:border-[#D4AF37]/50 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] font-sans afrisos-desktop-modal">
        
        {/* HEADER DE LA SACOCHE */}
        <div className="p-3 bg-[#FAF7F2] dark:bg-[#141414] border-b border-amber-200/60 dark:border-[#2A2A2A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-[#D4AF37] shadow-xs shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30">
                  RÉSERVE DU CITOYEN
                </span>
                {userIsFounder && (satchelStatus === 'HIDDEN' || !isCitizenVisible) && (
                  <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" /> Masqué (Fondateur)
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-black font-serif text-gray-900 dark:text-white tracking-wide">
                Sacoche à Jetons Cosmétiques
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-3 pt-2 shrink-0"><TokenTermsNotice /></div>
        {/* BANNIÈRES DE GOUVERNANCE FONDATEUR */}
        {satchelStatus === 'MAINTENANCE' && (
          <div className="p-3 bg-amber-100/90 dark:bg-amber-950/80 border-b border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>🔧 Maintenance : La recharge de jetons cosmétiques est temporairement suspendue.</span>
          </div>
        )}
        {satchelStatus === 'COMING_SOON' && (
          <div className="p-3 bg-amber-50 dark:bg-[#2A230F] border-b border-amber-200 dark:border-[#D4AF37]/40 text-amber-800 dark:text-[#D4AF37] text-xs font-bold flex items-center gap-2 shrink-0">
            <Sparkles className="w-4 h-4 shrink-0 text-amber-600 dark:text-[#D4AF37]" />
            <span>🚀 Bientôt disponible : L'achat de jetons cosmétiques sera ouvert prochainement à l'ensemble des citoyens.</span>
          </div>
        )}

        {/* INDICATEURS DE SOLDE DYNAMIQUES */}
        <div className={`p-3 bg-gradient-to-r from-amber-50/60 via-amber-100/20 to-amber-50/60 dark:from-[#141414] dark:via-[#1A1813] dark:to-[#141414] border-b border-amber-200/60 dark:border-[#2A2A2A] grid ${directOnly ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5 shrink-0`}>
          {/* Solde Jetons */}
          <div className="p-3 rounded-2xl bg-white dark:bg-black/60 border border-amber-300 dark:border-[#D4AF37]/35 shadow-xs flex flex-col justify-between">
            <span className="text-[9px] font-mono font-extrabold uppercase text-amber-800 dark:text-[#D4AF37] flex items-center gap-1">
              <Coins className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" /> Solde Sacoche
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-serif font-black text-amber-600 dark:text-[#D4AF37]">
                {tokenBalance.toLocaleString('fr-FR')}
              </span>
              <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">Jetons</span>
            </div>
          </div>

          {!directOnly && (
          <div className="p-3 rounded-2xl bg-white dark:bg-black/60 border border-gray-200 dark:border-gray-800 shadow-xs flex flex-col justify-between">
            <span className="text-[9px] font-mono font-extrabold uppercase text-gray-600 dark:text-gray-400 flex items-center gap-1">
              <Wallet className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" /> Crédit AfriSOS
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-serif font-black text-gray-900 dark:text-white">
                {availableXofBalance.toLocaleString('fr-FR')}
              </span>
              <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">XOF</span>
            </div>
          </div>
          )}
        </div>

        {/* AVIS FEEDBACK */}
        {feedback && (
          <div className={`mx-4 mt-3 p-3.5 rounded-2xl text-xs flex items-start gap-2.5 ${
            feedback.type === 'success' 
              ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40' 
              : 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40'
          }`}>
            {feedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 text-[11px] font-semibold leading-relaxed">{feedback.message}</div>
          </div>
        )}

        {/* CORPS DE LA SACOCHE : SÉLECTION DES PACKS */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3 no-scrollbar bg-[#FAF8F5] dark:bg-[#0A0A0A]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-gray-800 dark:text-gray-300 font-serif tracking-wider">
              Choisissez votre pack de jetons :
            </span>
            <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">Conversion Instantanée</span>
          </div>

          {(() => {
            const promoCount = tokenPacks.filter((p) => isPromoPack(p)).length;
            const tabBtn = (id: 'NORMAL' | 'PROMO', label: string) => (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={packTab === id}
                data-testid={`satchel-tab-${id.toLowerCase()}`}
                onClick={() => { userManuallySelectedRef.current = true; pendingIdempotencyKeyRef.current = null; setPackTab(id); }}
                className={`min-h-[44px] rounded-xl text-xs font-black border cursor-pointer ${packTab === id ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200'}`}
              >{label}</button>
            );
            // Plus aucune promotion (toutes achetées ou aucune en cours) : la rubrique disparaît complètement
            if (promoCount === 0) return null;
            return (
              <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Catégories de packs">
                {tabBtn('NORMAL', 'Packs normaux')}
                {tabBtn('PROMO', `🔥 Promotions (${promoCount})`)}
              </div>
            );
          })()}
          {tokenPacks.filter((p) => (isPromoPack(p) ? 'PROMO' : 'NORMAL') === packTab).length === 0 && (
            <p className="text-xs text-gray-700 dark:text-gray-300 p-3 rounded-xl bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800" data-testid="satchel-empty-tab">
              {packTab === 'PROMO' ? 'Aucune promotion en ce moment.' : 'Aucun pack normal disponible.'}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tokenPacks.filter((p) => (isPromoPack(p) ? 'PROMO' : 'NORMAL') === packTab).map((pack) => {
              const isSelected = selectedPack?.id === pack.id;
              const effectivePrice = getEffectivePrice(pack);
              const offerActive = isOfferActive(pack);
              const basePrice = pack.originalPriceXof ?? pack.basePrice ?? effectivePrice;
              const canAfford = availableXofBalance >= effectivePrice;
              const isNotExpired = !pack.offerEndsAt || String(pack.offerEndsAt).trim() === '' || new Date(pack.offerEndsAt).getTime() > Date.now();
              const hasCrossedPrice = offerActive && basePrice > effectivePrice;
              const hasCrossedTokens = Boolean(isNotExpired && pack.originalTokens && pack.originalTokens < pack.tokens);
              // Paiement direct : on affiche le prix réellement payé (frais inclus), réduction recalculée dessus.
              const pricing = tokenPackPricing(pack);
              const shownPrice = directOnly ? pricing.payableXof : effectivePrice;
              const shownCrossed = directOnly ? pricing.crossedPayableXof : (hasCrossedPrice ? basePrice : null);
              const discountPct = directOnly
                ? pricing.discountPct
                : (hasCrossedPrice && basePrice > 0 ? Math.round((1 - effectivePrice / basePrice) * 100) : null);
              const isPromo = hasCrossedPrice || Boolean(isNotExpired && (pack.isSpecialOffer || pack.specialOfferLabel));

              return (
                <div
                  key={pack.id}
                  data-testid={`satchel-pack-${pack.id}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  onClick={() => {
                    pendingIdempotencyKeyRef.current = null;
                    userManuallySelectedRef.current = true;
                    setSelectedPack(pack);
                  }}
                  className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer relative flex flex-col justify-between ${
                    isSelected
                      ? 'bg-amber-50 dark:bg-gradient-to-br dark:from-[#1E1B13] dark:to-[#0F0E0B] border-amber-500 dark:border-[#D4AF37] shadow-md ring-2 ring-amber-400/30 dark:ring-[#D4AF37]/30 scale-[1.01]'
                      : isPromo
                        ? 'bg-gradient-to-br from-amber-50/70 to-white dark:from-[#17130C] dark:to-[#121212] border-amber-300 dark:border-[#D4AF37]/40 hover:border-amber-500 dark:hover:border-[#D4AF37]'
                        : 'bg-white dark:bg-[#141414] border-gray-200 dark:border-gray-800 hover:border-amber-400/60 dark:hover:border-gray-700 hover:bg-amber-50/40 dark:hover:bg-[#181818]'
                  }`}
                >
                  {/* Badges (Populaire / Offre Spéciale / Réduction) */}
                  <div className="absolute -top-2.5 right-3 flex items-center gap-1 flex-wrap justify-end">
                    {isPromo && (
                      <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase font-mono shadow-xs bg-rose-600 text-white flex items-center gap-0.5">
                        <Tag className="w-2.5 h-2.5" />
                        {pack.specialOfferLabel || (discountPct ? `-${discountPct}%` : 'Offre Spéciale')}
                      </span>
                    )}
                    {pack.badge && (
                      <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase font-mono shadow-xs ${
                        pack.popular
                          ? 'bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-extrabold'
                          : 'bg-gray-100 dark:bg-gray-800 text-amber-800 dark:text-[#D4AF37] border border-amber-300 dark:border-[#D4AF37]/30'
                      }`}>
                        {pack.badge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1.5 mb-1 flex-wrap">
                      <Coins className="w-4 h-4 text-amber-600 dark:text-[#D4AF37] self-center" />
                      {hasCrossedTokens && (
                        <span className="text-xs font-mono font-bold line-through text-gray-400 dark:text-gray-500">
                          {pack.originalTokens?.toLocaleString('fr-FR')}
                        </span>
                      )}
                      <span className="text-lg font-serif font-black text-gray-900 dark:text-white">
                        {pack.tokens.toLocaleString('fr-FR')}
                      </span>
                      <span className="text-xs text-gray-600 dark:text-gray-400 font-mono">Jetons</span>
                    </div>
                    <span className="text-[10px] font-bold text-gray-700 dark:text-gray-400 uppercase tracking-wide block">
                      {pack.label}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-gray-200/80 dark:border-gray-800/80 flex items-end justify-between gap-2">
                    <div>
                      {shownCrossed && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold line-through text-rose-500 dark:text-rose-400">
                            {shownCrossed.toLocaleString('fr-FR')} XOF
                          </span>
                          {discountPct && discountPct > 0 && (
                            <span className="text-[8.5px] font-mono font-black px-1 py-0.2 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                              -{discountPct}%
                            </span>
                          )}
                        </div>
                      )}
                      <span className="text-sm font-black font-mono text-amber-600 dark:text-[#D4AF37] block">
                        {shownPrice.toLocaleString('fr-FR')} XOF
                      </span>
                    </div>
 {!directOnly && <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${
                      canAfford 
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' 
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                    }`}>
                      {canAfford ? 'Disponible' : 'Insuffisant'}
                    </span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* RAPPEL UTILITÉ JETONS (bulle) */}
          <div className="flex">
            <InfoBubble label="À quoi servent les Jetons Cosmétiques ?" title="Jetons Cosmétiques" testId="satchel-help">
              <p>Les jetons de votre sacoche vous permettent de débloquer les avatars 3D d'élite, cadres de profil, auras vibrantes et insignes dans la <strong>Boutique Premium</strong>.</p>
            </InfoBubble>
          </div>
        </div>

        {/* PIED DE MODALE ET BOUTON D'ACTION */}
        <div className="p-4 bg-[#FAF7F2] dark:bg-[#141414] border-t border-amber-200/60 dark:border-[#2A2A2A] space-y-2 shrink-0">
          {isModuleDisabled ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold text-center">
                {satchelStatus === 'COMING_SOON' ? '🚀 Ouverture prochaine pour tous les citoyens.' : '🔧 Module temporairement en maintenance.'}
              </div>
              <button
                disabled
                className="w-full py-3.5 rounded-2xl bg-gray-200 dark:bg-gray-800 text-gray-400 dark:text-gray-500 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-not-allowed opacity-70"
              >
                {satchelStatus === 'COMING_SOON' ? 'Bientôt disponible' : 'Achat suspendu'}
              </button>
            </div>
          ) : directOnly ? null : availableXofBalance < selectedEffectivePrice ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold text-center">
                Solde insuffisant ({(selectedEffectivePrice - availableXofBalance).toLocaleString('fr-FR')} XOF manquant)
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenRecharge) onOpenRecharge();
                }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Recharger mon Wallet AfriSOS</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBuyPack}
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                   <Coins className="w-4 h-4" />
                  <span>
                    Acheter {selectedPack.tokens.toLocaleString('fr-FR')} Jetons (
                    {selectedOfferActive && selectedBasePrice > selectedEffectivePrice && (
                      <span className="line-through opacity-70 mr-1">
                        {selectedBasePrice.toLocaleString('fr-FR')} XOF
                      </span>
                    )}
                    {selectedEffectivePrice.toLocaleString('fr-FR')} XOF)
                  </span>
                </>
              )}
            </button>
          )}

          {saspayEnabled && !isModuleDisabled && (
            <button
              type="button"
              data-testid="saspay-pay-button"
              onClick={handleSaspayPay}
              disabled={loading || saspayWaiting}
              className={directOnly
                ? 'w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all disabled:opacity-50 cursor-pointer'
                : 'w-full py-3 rounded-2xl border-2 border-emerald-600 text-emerald-800 dark:text-emerald-300 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer'}
            >
              {saspayWaiting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>En attente du paiement…</span>
                </>
              ) : (
                <span>Payer {addPaymentFees(selectedEffectivePrice).toLocaleString('fr-FR')} XOF par Mobile Money</span>
              )}
            </button>
          )}
          {saspayWaiting && (
            <button
              type="button"
              data-testid="saspay-cancel-wait"
              onClick={() => { clearSaspayPendingOrder(); setSaspayWaiting(false); setFeedback(null); }}
              className="w-full text-[11px] font-bold underline text-gray-500 dark:text-gray-400 cursor-pointer"
            >
              J'ai fermé la page de paiement : annuler et recommencer
            </button>
          )}
          {directOnly && !saspayEnabled && !isModuleDisabled && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold text-center" data-testid="saspay-unavailable">
              Le paiement par Mobile Money n'est pas encore disponible. Reviens bientôt.
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
