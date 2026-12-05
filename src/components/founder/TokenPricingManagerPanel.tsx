import React, { useState, useEffect } from 'react';
import {
  Coins, Tag, Sparkles, Save, RefreshCw, Plus, Trash2, Lock, CheckCircle2,
  AlertTriangle, ShoppingBag, Wrench, Eye, EyeOff, ChevronDown, ChevronUp
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { TokenPackConfig, DEFAULT_TOKEN_PACKS } from '../../config/avatarShop';
import { useSupremeFounderClaim } from '../../config/founder';
import { useModuleRegistry, ModuleStatus } from '../../context/ModuleRegistryContext';

interface TokenPricingManagerPanelProps {
  currentUserEmail?: string | null;
  onNotify?: (msg: string) => void;
}

export function computePackDiscountPercent(
  originalPriceXof?: number | null,
  priceXof?: number | null
): number | null {
  const orig = Number(originalPriceXof);
  const paid = Number(priceXof);
  if (!Number.isFinite(orig) || !Number.isFinite(paid) || orig <= 0 || paid <= 0 || paid >= orig) {
    return null;
  }
  return Math.round(((orig - paid) / orig) * 100);
}

export function formatPackDiscountBadge(
  originalPriceXof?: number | null,
  priceXof?: number | null
): string | null {
  const pct = computePackDiscountPercent(originalPriceXof, priceXof);
  return pct !== null && pct > 0 ? `-${pct} %` : null;
}

export function formatAmountFr(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.trunc(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatPackPricingPreview(pack: {
  tokens?: number | null;
  originalPriceXof?: number | null;
  priceXof?: number | null;
}): string {
  const tokensVal = Math.max(0, Math.trunc(Number(pack.tokens || 0)));
  const priceVal = Math.max(0, Math.trunc(Number(pack.priceXof || 0)));
  const pct = computePackDiscountPercent(pack.originalPriceXof, pack.priceXof);
  if (pct !== null && pct > 0 && pack.originalPriceXof) {
    const origVal = Math.trunc(Number(pack.originalPriceXof));
    return `${tokensVal} jetons — ${formatAmountFr(origVal)} F barré — ${formatAmountFr(priceVal)} F (-${pct} %)`;
  }
  return `${tokensVal} jetons — ${formatAmountFr(priceVal)} F`;
}

export const TokenPricingManagerPanel: React.FC<TokenPricingManagerPanelProps> = ({
  onNotify
}) => {
  const isStrictFounder = useSupremeFounderClaim();

  const {
    getModuleStatus,
    setModuleStatus,
    isModuleCitizenVisible,
    setModuleCitizenVisibility
  } = useModuleRegistry();

  const satchelStatus = getModuleStatus('cosmetic_token_satchel') || 'COMING_SOON';
  const shopStatus = getModuleStatus('avatar_shop') || 'ACTIVE';
  const satchelCitizenVisible = isModuleCitizenVisible('cosmetic_token_satchel');

  const [packs, setPacks] = useState<TokenPackConfig[]>(DEFAULT_TOKEN_PACKS);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showNewPackForm, setShowNewPackForm] = useState(false);
  const [expandedPackIds, setExpandedPackIds] = useState<Record<string, boolean>>({});

  const togglePackExpanded = (id: string) => {
    setExpandedPackIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const areAllPacksExpanded = packs.length > 0 && packs.every((p) => Boolean(expandedPackIds[p.id]));

  const toggleAllPacksExpanded = () => {
    if (areAllPacksExpanded) {
      setExpandedPackIds({});
    } else {
      const next: Record<string, boolean> = {};
      packs.forEach((p) => {
        next[p.id] = true;
      });
      setExpandedPackIds(next);
    }
  };

  const [newPack, setNewPack] = useState<TokenPackConfig>({
    id: `pack_promo_${Date.now().toString().slice(-4)}`,
    label: 'Offre Spéciale Fondateur',
    tokens: 1000,
    originalTokens: null,
    priceXof: 3000,
    originalPriceXof: 5000,
    badge: '-40 %',
    popular: true,
    isSpecialOffer: true,
    specialOfferLabel: '🔥 Offre Spéciale',
    offerEndsAt: null,
    active: true,
    sortOrder: 5
  });

  useEffect(() => {
    if (!isStrictFounder || !db) return;

    const packsRef = collection(db, 'tokenPacks');
    const unsub = onSnapshot(
      packsRef,
      (snap) => {
        if (!snap.empty) {
          const items: TokenPackConfig[] = [];
          snap.forEach((docSnap) => {
            items.push({ ...(docSnap.data() as TokenPackConfig), id: docSnap.id });
          });
          items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          setPacks(items);
        } else {
          fetch('/api/tokens/packs')
            .then((r) => r.json())
            .then((data) => {
              if (data?.packs?.length > 0) {
                setPacks(data.packs);
              }
            })
            .catch(() => {});
        }
      },
      (err) => {
        console.warn('[TokenPricingManagerPanel] Snapshot warning:', err);
      }
    );

    return () => unsub();
  }, [isStrictFounder]);

  // Verrouillage strict : affichage uniquement si le custom claim supremeFounder === true (protégé par serveur et règles Firestore)
  if (!isStrictFounder) {
    return (
      <div className="p-5 rounded-3xl bg-amber-50/90 dark:bg-[#12100B] border-2 border-amber-400/60 dark:border-[#D4AF37]/40 text-gray-900 dark:text-white flex items-center gap-3.5 shadow-sm">
        <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-[#D4AF37] shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-0.5 text-xs">
          <h4 className="font-serif font-black uppercase text-amber-900 dark:text-[#D4AF37]">
            Zone Souveraine Verrouillée — Claim SupremeFounder Requis
          </h4>
          <p className="text-[11px] text-gray-700 dark:text-gray-300">
            La gestion des prix des jetons et des offres spéciales avec montants barrés est accessible exclusivement au Fondateur Suprême.
          </p>
        </div>
      </div>
    );
  }

  const updateLocalPack = (id: string, changes: Partial<TokenPackConfig>) => {
    setPacks((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const next: TokenPackConfig = { ...p, ...changes };
        if (('originalPriceXof' in changes || 'priceXof' in changes) && !('badge' in changes)) {
          const autoBadge = formatPackDiscountBadge(next.originalPriceXof, next.priceXof);
          next.badge = autoBadge ?? null;
        }
        if ('originalPriceXof' in changes || 'priceXof' in changes) {
          const hasDiscount = Boolean(next.originalPriceXof && next.originalPriceXof > next.priceXof);
          next.basePrice = hasDiscount ? next.originalPriceXof! : next.priceXof;
          next.offerPrice = hasDiscount ? next.priceXof : null;
        }
        return next;
      })
    );
  };

  const handleSavePack = async (pack: TokenPackConfig) => {
    try {
      setSavingId(pack.id);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const autoBadge = formatPackDiscountBadge(pack.originalPriceXof, pack.priceXof);
      const payload: TokenPackConfig = {
        ...pack,
        badge: pack.badge !== undefined && pack.badge !== null && String(pack.badge).trim() !== ''
          ? pack.badge
          : autoBadge,
        offerEndsAt: pack.offerEndsAt && String(pack.offerEndsAt).trim() !== '' ? pack.offerEndsAt : null
      };
      const res = await fetch('/api/admin/tokens/packs/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la mise à jour du pack.');
      }
      setFeedback({ type: 'success', message: data.message || `Pack '${pack.label}' mis à jour !` });
      if (onNotify) onNotify(`Tarif du pack '${pack.label}' enregistré.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingId('new');
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const autoBadge = formatPackDiscountBadge(newPack.originalPriceXof, newPack.priceXof);
      const payload: TokenPackConfig = {
        ...newPack,
        badge: newPack.badge !== undefined && newPack.badge !== null && String(newPack.badge).trim() !== ''
          ? newPack.badge
          : autoBadge,
        offerEndsAt: newPack.offerEndsAt && String(newPack.offerEndsAt).trim() !== '' ? newPack.offerEndsAt : null
      };
      const res = await fetch('/api/admin/tokens/packs/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la création du pack.');
      }
      setFeedback({ type: 'success', message: data.message || 'Nouveau pack créé avec succès !' });
      setShowNewPackForm(false);
      setNewPack({
        id: `pack_promo_${Date.now().toString().slice(-4)}`,
        label: 'Offre Spéciale Fondateur',
        tokens: 1000,
        originalTokens: null,
        priceXof: 3000,
        originalPriceXof: 5000,
        badge: '-40 %',
        popular: true,
        isSpecialOffer: true,
        specialOfferLabel: '🔥 Offre Spéciale',
        offerEndsAt: null,
        active: true,
        sortOrder: packs.length + 1
      });
      if (onNotify) onNotify('Nouvelle offre spéciale de jetons créée !');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la création.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleDeletePack = async (packId: string, label: string) => {
    try {
      setSavingId(packId);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/tokens/packs/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ id: packId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la suppression.');
      }
      setFeedback({ type: 'success', message: `Pack '${label}' supprimé.` });
      if (onNotify) onNotify(`Pack '${label}' supprimé.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur de suppression.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleResetDefaultPacks = async () => {
    try {
      setSeeding(true);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/tokens/packs/seed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la réinitialisation.');
      }
      setFeedback({ type: 'success', message: data.message || 'Packs réinitialisés par défaut.' });
      if (onNotify) onNotify('Packs de jetons réinitialisés.');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la réinitialisation.' });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0D1017] border-2 border-amber-400/70 dark:border-[#D4AF37]/50 space-y-5 shadow-md text-gray-900 dark:text-white">
      {/* EN-TÊTE SOUVERAIN */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-amber-500/20 text-amber-800 dark:text-[#D4AF37] border border-amber-500/40 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Exclusif Fondateur Suprême
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              Synchronisation Firestore Temps Réel
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-serif font-black uppercase tracking-wide text-gray-900 dark:text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-amber-600 dark:text-[#D4AF37]" />
            Tarification Dynamique des Jetons & Offres Spéciales (Montants Barrés)
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Modifiez librement les prix en XOF, le nombre de jetons et activez des offres spéciales avec ancien montant barré et nouveau tarif affiché.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowNewPackForm((v) => !v)}
            className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showNewPackForm ? 'Fermer Formulaire' : 'Nouvelle Offre / Pack'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetDefaultPacks}
            disabled={seeding}
            className="px-3.5 py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 border border-gray-300 dark:border-gray-700 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
            <span>Packs par défaut</span>
          </button>
        </div>
      </div>

      {/* CONTRÔLE DE DISPONIBILITÉ DE LA SACOCHE & DE LA BOUTIQUE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#141822] border border-amber-300/60 dark:border-gray-800 text-xs">
        {/* Sacoche de Jetons */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono font-extrabold text-[11px] text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-amber-600 dark:text-[#D4AF37]" />
              Statut Sacoche à Jetons :
            </span>
            <button
              type="button"
              onClick={async () => {
                await setModuleCitizenVisibility('cosmetic_token_satchel', !satchelCitizenVisible);
              }}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold flex items-center gap-1 border cursor-pointer ${
                satchelCitizenVisible
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
              }`}
            >
              {satchelCitizenVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              {satchelCitizenVisible ? 'Visible Citoyens' : 'Masqué Citoyens'}
            </button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { status: 'ACTIVE' as ModuleStatus, label: '🟢 Disponible' },
              { status: 'MAINTENANCE' as ModuleStatus, label: '🔧 Maintenance' },
              { status: 'COMING_SOON' as ModuleStatus, label: '🚀 Bientôt' },
              { status: 'HIDDEN' as ModuleStatus, label: '👁️ Masqué' }
            ].map((st) => (
              <button
                key={st.status}
                type="button"
                onClick={async () => {
                  await setModuleStatus('cosmetic_token_satchel', st.status);
                  setFeedback({ type: 'success', message: `Statut de la Sacoche de Jetons mis à jour : ${st.label}` });
                }}
                className={`px-2.5 py-1 rounded-xl text-[10.5px] font-extrabold transition-all cursor-pointer ${
                  satchelStatus === st.status
                    ? 'bg-amber-500 dark:bg-[#D4AF37] text-black font-black shadow-xs'
                    : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-amber-100/60 dark:hover:bg-gray-800 border border-gray-300 dark:border-gray-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Boutique d'Avatars */}
        <div className="space-y-2 md:border-l md:border-gray-300 dark:md:border-gray-800 md:pl-3">
          <span className="font-mono font-extrabold text-[11px] text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-amber-600 dark:text-[#D4AF37]" />
            Statut Boutique d'Avatars :
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { status: 'ACTIVE' as ModuleStatus, label: '🟢 Disponible' },
              { status: 'MAINTENANCE' as ModuleStatus, label: '🔧 Maintenance' },
              { status: 'COMING_SOON' as ModuleStatus, label: '🚀 Bientôt' },
              { status: 'HIDDEN' as ModuleStatus, label: '👁️ Masqué' }
            ].map((st) => (
              <button
                key={st.status}
                type="button"
                onClick={async () => {
                  await setModuleStatus('avatar_shop', st.status);
                  setFeedback({ type: 'success', message: `Statut de la Boutique d'Avatars mis à jour : ${st.label}` });
                }}
                className={`px-2.5 py-1 rounded-xl text-[10.5px] font-extrabold transition-all cursor-pointer ${
                  shopStatus === st.status
                    ? 'bg-amber-500 dark:bg-[#D4AF37] text-black font-black shadow-xs'
                    : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-amber-100/60 dark:hover:bg-gray-800 border border-gray-300 dark:border-gray-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* BANNIÈRE FEEDBACK */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* FORMULAIRE CRÉATION NOUVEAU PACK / OFFRE SPÉCIALE */}
      {showNewPackForm && (
        <form
          onSubmit={handleCreatePack}
          className="p-4 rounded-2xl bg-amber-50/80 dark:bg-[#16130C] border-2 border-amber-400 dark:border-[#D4AF37]/60 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-serif font-black uppercase text-amber-900 dark:text-[#D4AF37] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Créer un Nouveau Pack ou une Offre Spéciale
            </h4>
            <span className="text-[10px] font-mono text-gray-600 dark:text-gray-400">ID: {newPack.id}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Nom du Pack / Offre *
              </label>
              <input
                type="text"
                required
                value={newPack.label}
                onChange={(e) => setNewPack({ ...newPack, label: e.target.value })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-bold text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Jetons Crédités (Nouveau) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={newPack.tokens}
                onChange={(e) => setNewPack({ ...newPack, tokens: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-rose-700 dark:text-rose-400 mb-1">
                Ancien Prix Barré (XOF)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Ex: 5000 (vide = pas barré)"
                value={newPack.originalPriceXof ?? ''}
                onChange={(e) => {
                  const nextOrig = e.target.value === '' ? null : Number(e.target.value);
                  const autoBadge = formatPackDiscountBadge(nextOrig, newPack.priceXof);
                  setNewPack({
                    ...newPack,
                    originalPriceXof: nextOrig,
                    badge: autoBadge ?? null,
                    isSpecialOffer: Boolean(nextOrig && nextOrig > newPack.priceXof) || newPack.isSpecialOffer
                  });
                }}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 font-mono font-bold text-xs line-through"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                Nouveau Prix à Payer (XOF) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={newPack.priceXof}
                onChange={(e) => {
                  const nextPrice = Number(e.target.value);
                  const autoBadge = formatPackDiscountBadge(newPack.originalPriceXof, nextPrice);
                  setNewPack({
                    ...newPack,
                    priceXof: nextPrice,
                    badge: autoBadge ?? newPack.badge ?? null
                  });
                }}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-mono font-black text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Titre Offre Spéciale (Ruban Rouge)
              </label>
              <input
                type="text"
                placeholder="Ex: 🔥 Offre Spéciale -40%"
                value={newPack.specialOfferLabel || ''}
                onChange={(e) => setNewPack({ ...newPack, specialOfferLabel: e.target.value || null })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300">
                  Fin de l'offre (vide = sans limite)
                </label>
                {newPack.offerEndsAt && (
                  <button
                    type="button"
                    onClick={() => setNewPack({ ...newPack, offerEndsAt: null })}
                    className="text-[9px] font-mono text-amber-700 dark:text-[#D4AF37] underline cursor-pointer"
                  >
                    Sans limite
                  </button>
                )}
              </div>
              <input
                type="datetime-local"
                placeholder="Sans limite"
                value={newPack.offerEndsAt ? newPack.offerEndsAt.slice(0, 16) : ''}
                onChange={(e) =>
                  setNewPack({
                    ...newPack,
                    offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs font-mono"
              />
              <span className="block text-[9px] font-mono text-gray-500 mt-0.5">
                {newPack.offerEndsAt ? `Expire le ${new Date(newPack.offerEndsAt).toLocaleString('fr-FR')}` : 'Sans limite (offre permanente)'}
              </span>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Badge (% réduction auto, modifiable)
              </label>
              <input
                type="text"
                placeholder="Ex: -40 %"
                value={newPack.badge ?? ''}
                onChange={(e) => setNewPack({ ...newPack, badge: e.target.value || null })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs font-mono font-bold"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={savingId === 'new'}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Créer et Publier l'Offre</span>
              </button>
            </div>
          </div>

          <div
            data-testid="new-pack-pricing-preview"
            className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-[#D4AF37] font-mono font-bold text-xs flex items-center justify-between gap-2 flex-wrap"
          >
            <span>Aperçu : « {formatPackPricingPreview(newPack)} »</span>
            <span className="text-[10px] text-gray-600 dark:text-gray-400">
              Fin de l'offre : {newPack.offerEndsAt ? new Date(newPack.offerEndsAt).toLocaleString('fr-FR') : 'sans limite'}
            </span>
          </div>
        </form>
      )}

      {/* BARRE PLIER / DÉPLIER LES OFFRES DE JETONS */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
        <span className="text-[11px] font-mono font-bold text-gray-600 dark:text-gray-400">
          {packs.length} offres de jetons • Cliquez sur « Déplier » sur une offre pour modifier tous ses paramètres
        </span>
        <button
          type="button"
          onClick={toggleAllPacksExpanded}
          className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30 font-mono font-black text-[11px] flex items-center gap-1.5 transition-all cursor-pointer"
        >
          {areAllPacksExpanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Tout plier</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Tout déplier</span>
            </>
          )}
        </button>
      </div>

      {/* LISTE DES PACKS DE JETONS & OFFRES SPÉCIALES */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {packs.map((pack) => {
          const isNotExpired = !pack.offerEndsAt || new Date(pack.offerEndsAt).getTime() > Date.now();
          const hasCrossedPrice = Boolean(isNotExpired && pack.originalPriceXof && pack.originalPriceXof > pack.priceXof);
          const hasCrossedTokens = Boolean(isNotExpired && pack.originalTokens && pack.originalTokens < pack.tokens);
          const discountPct =
            hasCrossedPrice && pack.originalPriceXof
              ? Math.round((1 - pack.priceXof / pack.originalPriceXof) * 100)
              : null;
          const isExpanded = Boolean(expandedPackIds[pack.id]);

          return (
            <div
              key={pack.id}
              className={`p-4 rounded-2xl border-2 transition-all space-y-3 ${
                pack.active === false
                  ? 'bg-gray-100/70 dark:bg-gray-900/40 border-gray-300 dark:border-gray-800 opacity-75'
                  : pack.isSpecialOffer || hasCrossedPrice
                    ? 'bg-[#FAF7F0] dark:bg-[#14120B] border-amber-400 dark:border-[#D4AF37]/60 shadow-sm'
                    : 'bg-gray-50 dark:bg-[#121620] border-gray-200 dark:border-gray-800'
              }`}
            >
              {/* APERÇU ESSENTIEL DU PACK + BOUTON PLIER / DÉPLIER */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#181818] border border-amber-300/70 dark:border-[#D4AF37]/30 flex items-center justify-between gap-2 shadow-2xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] font-bold">
                      Aperçu Citoyen
                    </span>
                    <span className={`text-[8.5px] font-mono font-black uppercase px-1.5 py-0.5 rounded ${
                      pack.active === false
                        ? 'bg-gray-500/20 text-gray-500 dark:text-gray-400'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}>
                      {pack.active === false ? 'Masqué' : 'Actif'}
                    </span>
                    {(pack.isSpecialOffer || hasCrossedPrice) && (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-rose-600 text-white flex items-center gap-0.5">
                        <Tag className="w-2.5 h-2.5" />
                        {pack.specialOfferLabel || (discountPct ? `-${discountPct}%` : 'Offre Spéciale')}
                      </span>
                    )}
                    {pack.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-amber-500 text-black">
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-1 flex-wrap">
                    <Coins className="w-4 h-4 text-amber-600 dark:text-[#D4AF37] self-center" />
                    {hasCrossedTokens && (
                      <span className="text-xs font-mono line-through text-gray-400">
                        {pack.originalTokens?.toLocaleString('fr-FR')}
                      </span>
                    )}
                    <span className="text-base font-serif font-black text-gray-900 dark:text-white">
                      {pack.tokens.toLocaleString('fr-FR')} Jetons
                    </span>
                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                      • {pack.label}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                  <div>
                    {hasCrossedPrice && pack.originalPriceXof && (
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-[11px] font-mono font-bold line-through text-rose-500 dark:text-rose-400">
                          {pack.originalPriceXof.toLocaleString('fr-FR')} XOF
                        </span>
                        {discountPct && discountPct > 0 && (
                          <span className="text-[9px] font-mono font-black px-1 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            -{discountPct}%
                          </span>
                        )}
                      </div>
                    )}
                    <span className="text-sm font-mono font-black text-amber-600 dark:text-[#D4AF37] block">
                      {pack.priceXof.toLocaleString('fr-FR')} XOF
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePackExpanded(pack.id)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30 text-[10px] font-mono font-black flex items-center gap-1 transition-all cursor-pointer"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3 h-3" />
                        <span>Plier</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3 h-3" />
                        <span>Déplier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* CHAMPS D'ÉDITION DU PACK (VISIBLES QUAND DÉPLIÉ) */}
              {isExpanded && (
              <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="col-span-2">
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Nom du Pack
                  </label>
                  <input
                    type="text"
                    value={pack.label}
                    onChange={(e) => updateLocalPack(pack.id, { label: e.target.value })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Jetons (Nouveau)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pack.tokens}
                    onChange={(e) => updateLocalPack(pack.id, { tokens: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-500 dark:text-gray-400 mb-0.5">
                    Jetons Barrés (Opt.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Aucun"
                    value={pack.originalTokens ?? ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, {
                        originalTokens: e.target.value === '' ? null : Number(e.target.value)
                      })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-500 font-mono text-xs line-through"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div>
                  <label className="block text-[9px] font-mono font-bold text-rose-600 dark:text-rose-400 mb-0.5">
                    Montant Barré (XOF)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Aucun"
                    value={pack.originalPriceXof ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      updateLocalPack(pack.id, {
                        originalPriceXof: val,
                        isSpecialOffer: Boolean(val && val > pack.priceXof) || pack.isSpecialOffer
                      });
                    }}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 font-mono font-bold text-xs line-through"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">
                    Nouveau Prix (XOF)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pack.priceXof}
                    onChange={(e) => updateLocalPack(pack.id, { priceXof: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Badge (% réduction)
                  </label>
                  <input
                    type="text"
                    placeholder={formatPackDiscountBadge(pack.originalPriceXof, pack.priceXof) || 'Ex: -40 %'}
                    value={pack.badge ?? formatPackDiscountBadge(pack.originalPriceXof, pack.priceXof) ?? ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, { badge: e.target.value || null })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Jetons offerts en plus (%) : vide = 5 % normal / 10 % promo
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="auto"
                    value={pack.bonusPercent ?? ''}
                    onChange={(e) => updateLocalPack(pack.id, { bonusPercent: e.target.value === '' ? null : Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Ruban Offre Spéciale
                  </label>
                  <input
                    type="text"
                    placeholder="🔥 Offre Spéciale"
                    value={pack.specialOfferLabel ?? ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, { specialOfferLabel: e.target.value || null })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400">
                      Fin de l'offre
                    </label>
                    {pack.offerEndsAt && (
                      <button
                        type="button"
                        onClick={() => updateLocalPack(pack.id, { offerEndsAt: null })}
                        className="text-[8.5px] font-mono text-amber-700 dark:text-[#D4AF37] underline cursor-pointer"
                      >
                        Sans limite
                      </button>
                    )}
                  </div>
                  <input
                    type="datetime-local"
                    placeholder="Sans limite"
                    value={pack.offerEndsAt ? pack.offerEndsAt.slice(0, 16) : ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, {
                        offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                      })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs font-mono"
                  />
                  <span className="block text-[8.5px] font-mono text-gray-500 mt-0.5">
                    {pack.offerEndsAt ? 'Date limite active' : 'Vide = sans limite'}
                  </span>
                </div>
              </div>

              {/* APERÇU FORMATÉ SOUS LES CHAMPS */}
              <div
                data-testid={`pack-pricing-preview-${pack.id}`}
                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-[#D4AF37] font-mono font-bold text-xs flex items-center justify-between gap-2 flex-wrap"
              >
                <span>« {formatPackPricingPreview(pack)} »</span>
                <span className="text-[10px] text-gray-600 dark:text-gray-400">
                  Fin de l'offre : {pack.offerEndsAt ? new Date(pack.offerEndsAt).toLocaleString('fr-FR') : 'sans limite'}
                </span>
              </div>

              {/* OPTIONS & BOUTONS D'ACTION */}
              <div className="pt-2 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 flex-wrap text-[11px] font-bold">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pack.isSpecialOffer)}
                      onChange={(e) => updateLocalPack(pack.id, { isSpecialOffer: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span className="text-rose-600 dark:text-rose-400">🔥 Promotion (section Promotions de la Boutique)</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pack.popular)}
                      onChange={(e) => updateLocalPack(pack.id, { popular: e.target.checked })}
                      className="rounded accent-amber-500"
                    />
                    <span className="text-amber-700 dark:text-[#D4AF37]">⭐ Populaire</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pack.active !== false}
                      onChange={(e) => updateLocalPack(pack.id, { active: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    <span className="text-emerald-700 dark:text-emerald-400">Actif</span>
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDeletePack(pack.id, pack.label)}
                    disabled={savingId === pack.id}
                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition-colors cursor-pointer"
                    title="Supprimer ce pack"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSavePack(pack)}
                    disabled={savingId === pack.id}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {savingId === pack.id ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>
              </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
