import React, { useState, useEffect, useMemo } from 'react';
import {
  Hash, Tag, Sparkles, Save, RefreshCw, Plus, Trash2, Lock, CheckCircle2,
  AlertTriangle, Wrench, Eye, EyeOff, Ban, Check, Clock, DollarSign,
  ChevronDown, ChevronUp, Search, Filter, ShieldAlert, Award, Send, User, MessageSquare
} from 'lucide-react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import {
  WatcherNumberConfig,
  WatcherNumberCategory,
  WatcherNumberStatus,
  WATCHER_NUMBER_CATEGORIES,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  WatcherNumberRequest,
  isRequestReservationActive
} from '../../config/watcherNumbersConfig';
import { useSupremeFounderClaim } from '../../config/founder';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

interface WatcherNumbersManagerPanelProps {
  currentUserEmail?: string | null;
  onNotify?: (msg: string) => void;
}

export const WatcherNumbersManagerPanel: React.FC<WatcherNumbersManagerPanelProps> = ({
  onNotify
}) => {
  const isStrictFounder = useSupremeFounderClaim();

  const {
    getModuleStatus,
    setModuleStatus,
    isModuleCitizenVisible,
    setModuleCitizenVisibility
  } = useModuleRegistry();

  const moduleStatus = getModuleStatus('custom_watcher_numbers') || 'INACTIVE';
  const citizenVisible = isModuleCitizenVisible('custom_watcher_numbers');

  // État des numéros et des tarifs de catégories
  const [numbers, setNumbers] = useState<WatcherNumberConfig[]>(DEFAULT_SELLABLE_WATCHER_NUMBERS);
  const [categoryPrices, setCategoryPrices] = useState<Record<WatcherNumberCategory, number>>(DEFAULT_WATCHER_CATEGORY_PRICES);

  // État UI
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState<WatcherNumberCategory | null>(null);
  const [confirmDeleteNumber, setConfirmDeleteNumber] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Filtres et recherche
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Formulaire d'ajout
  const [newNumberInput, setNewNumberInput] = useState('');
  const [newNumberCategory, setNewNumberCategory] = useState<WatcherNumberCategory>('prestige');
  const [newNumberPrice, setNewNumberPrice] = useState<number>(DEFAULT_WATCHER_CATEGORY_PRICES.prestige);
  const [newNumberBadge, setNewNumberBadge] = useState('');

  // Gestion du pliage / dépliage
  const toggleExpanded = (num: string) => {
    setExpandedIds(prev => ({ ...prev, [num]: !prev[num] }));
  };

  const areAllExpanded = numbers.length > 0 && numbers.every(n => Boolean(expandedIds[n.number]));

  const toggleAllExpanded = () => {
    if (areAllExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      numbers.forEach(n => {
        next[n.number] = true;
      });
      setExpandedIds(next);
    }
  };

  // Sous-onglets : Catalogue vs Demandes
  const [activeSubTab, setActiveSubTab] = useState<'CATALOG' | 'REQUESTS'>('CATALOG');
  const [requests, setRequests] = useState<Array<WatcherNumberRequest & {
    numberRegistryStatus?: 'FREE' | 'TAKEN' | 'BLOCKED' | 'RESERVED';
    takenByPseudo?: string | null;
    remainingHours?: number;
  }>>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [customPricesByReq, setCustomPricesByReq] = useState<Record<string, number>>({});
  const [rejectionReasonByReq, setRejectionReasonByReq] = useState<Record<string, string>>({});
  const [requestsFilter, setRequestsFilter] = useState<string>('ALL');

  // État Rattrapage des propriétaires de numéros (backfill-owners)
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [backfillSimulation, setBackfillSimulation] = useState<{
    processedCount: number;
    collisionsCount: number;
    collisions: Array<{ uid: string; pseudo: string; existingOwner?: string }>;
  } | null>(null);
  const [confirmBackfillApply, setConfirmBackfillApply] = useState(false);

  const handleSimulateBackfill = async () => {
    try {
      setBackfillLoading(true);
      setConfirmBackfillApply(false);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/backfill-owners', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ dryRun: true })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la simulation du rattrapage.');
      }
      setBackfillSimulation({
        processedCount: Number(data.processedCount ?? 0),
        collisionsCount: Number(data.collisionsCount ?? 0),
        collisions: Array.isArray(data.collisions) ? data.collisions : []
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la simulation.' });
    } finally {
      setBackfillLoading(false);
    }
  };

  const handleApplyBackfill = async () => {
    if (!backfillSimulation) return;
    try {
      setBackfillLoading(true);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/backfill-owners', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ dryRun: false })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Échec de l'application du rattrapage.");
      }
      setConfirmBackfillApply(false);
      setBackfillSimulation({
        processedCount: Number(data.processedCount ?? 0),
        collisionsCount: Number(data.collisionsCount ?? 0),
        collisions: Array.isArray(data.collisions) ? data.collisions : []
      });
      const msg = `Rattrapage appliqué : ${Number(data.processedCount ?? 0)} numéros enregistrés.`;
      setFeedback({ type: 'success', message: msg });
      if (onNotify) onNotify(msg);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors du rattrapage.' });
    } finally {
      setBackfillLoading(false);
    }
  };

  const pendingRequestsCount = useMemo(() => {
    return requests.filter(r => r.status === 'PENDING').length;
  }, [requests]);

  const loadRequests = async () => {
    try {
      setLoadingRequests(true);
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/watcher-numbers/requests', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.requests && Array.isArray(data.requests)) {
          setRequests(data.requests);
          // Initialisation des prix proposés personnalisés
          const initialPrices: Record<string, number> = {};
          data.requests.forEach((r: WatcherNumberRequest) => {
            initialPrices[r.id] = r.proposedPriceXof || 5000;
          });
          setCustomPricesByReq(prev => ({ ...initialPrices, ...prev }));
        }
      }
    } catch (err) {
      console.warn('[Requests Load Error]:', err);
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    if (isStrictFounder) {
      loadRequests();
    }
  }, [isStrictFounder, activeSubTab]);

  const handleAcceptRequest = async (requestId: string, price: number) => {
    try {
      setProcessingReqId(requestId);
      const token = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/process-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          requestId,
          action: 'ACCEPT',
          priceXof: price
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', message: data.message });
        if (onNotify) onNotify(data.message);
        await loadRequests();
      } else {
        setFeedback({ type: 'error', message: data.error || 'Erreur acceptation demande.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur réseau.' });
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleRejectRequest = async (requestId: string, reason: string) => {
    try {
      setProcessingReqId(requestId);
      const token = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/process-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          requestId,
          action: 'REJECT',
          reason: reason.trim()
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', message: data.message });
        if (onNotify) onNotify(data.message);
        await loadRequests();
      } else {
        setFeedback({ type: 'error', message: data.error || 'Erreur refus demande.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur réseau.' });
    } finally {
      setProcessingReqId(null);
    }
  };

  // Synchronisation temps réel Firestore + repli API
  useEffect(() => {
    if (!isStrictFounder) return;

    const loadFallbackFromApi = () => {
      fetch('/api/watcher-numbers/catalog')
        .then(r => r.json())
        .then(data => {
          if (data?.numbers && Array.isArray(data.numbers) && data.numbers.length > 0) {
            setNumbers(data.numbers);
          }
          if (data?.categoryPrices) {
            setCategoryPrices(prev => ({ ...prev, ...data.categoryPrices }));
          }
        })
        .catch(() => {});
    };

    if (!db || typeof collection !== 'function') {
      loadFallbackFromApi();
      return;
    }

    let unsubNumbers: (() => void) | undefined;
    let unsubCategories: (() => void) | undefined;

    try {
      const numbersRef = collection(db, 'watcherNumbers');
      unsubNumbers = onSnapshot(numbersRef, snap => {
        if (!snap.empty) {
          const remoteList: WatcherNumberConfig[] = [];
          snap.forEach(docSnap => {
            remoteList.push({ ...(docSnap.data() as WatcherNumberConfig), number: docSnap.id });
          });
          setNumbers(remoteList);
        } else {
          loadFallbackFromApi();
        }
      }, () => {
        loadFallbackFromApi();
      });

      const catRef = doc(db, 'watcherNumberSettings', 'categories');
      unsubCategories = onSnapshot(catRef, snap => {
        if (snap.exists()) {
          const d = snap.data();
          if (d?.prices) {
            setCategoryPrices(prev => ({ ...prev, ...d.prices }));
          }
        }
      }, () => {});
    } catch {
      loadFallbackFromApi();
    }

    return () => {
      if (unsubNumbers) unsubNumbers();
      if (unsubCategories) unsubCategories();
    };
  }, [isStrictFounder]);

  // Statistiques globales
  const stats = useMemo(() => {
    const total = numbers.length;
    const available = numbers.filter(n => n.status === 'AVAILABLE').length;
    const sold = numbers.filter(n => n.status === 'SOLD').length;
    const blocked = numbers.filter(n => n.status === 'BLOCKED').length;
    const totalRevenue = numbers
      .filter(n => n.status === 'SOLD' && typeof n.pricePaidXof === 'number')
      .reduce((sum, n) => sum + (n.pricePaidXof || 0), 0);
    const recentSold = numbers
      .filter(n => n.status === 'SOLD')
      .sort((a, b) => new Date(b.soldAt || 0).getTime() - new Date(a.soldAt || 0).getTime())
      .slice(0, 5);

    return { total, available, sold, blocked, totalRevenue, recentSold };
  }, [numbers]);

  // Numéros filtrés
  const filteredNumbers = useMemo(() => {
    return numbers.filter(n => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase().trim();
        const matchNumber = n.number.toLowerCase().includes(q);
        const matchPseudo = (n.formattedPseudo || '').toLowerCase().includes(q);
        const matchOwner = (n.currentOwnerPseudo || '').toLowerCase().includes(q) || (n.currentOwnerUid || '').toLowerCase().includes(q);
        if (!matchNumber && !matchPseudo && !matchOwner) return false;
      }
      if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      return true;
    });
  }, [numbers, searchQuery, categoryFilter, statusFilter]);

  // Modification locale dans l'état
  const updateLocalNumber = (num: string, changes: Partial<WatcherNumberConfig>) => {
    setNumbers(prev => prev.map(n => n.number === num ? { ...n, ...changes } : n));
  };

  // Sauvegarder un numéro
  const handleSaveNumber = async (numConfig: WatcherNumberConfig) => {
    try {
      setSavingId(numConfig.number);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/update-number', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify(numConfig)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la sauvegarde.');
      }
      setFeedback({ type: 'success', message: `Numéro ${numConfig.number} mis à jour.` });
      if (onNotify) onNotify(`Numéro ${numConfig.number} mis à jour.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setSavingId(null);
    }
  };

  // Bloquer / Débloquer
  const handleToggleBlock = async (num: string, currentStatus: WatcherNumberStatus) => {
    try {
      setSavingId(num);
      setFeedback(null);
      const newStatus = currentStatus === 'BLOCKED' ? 'AVAILABLE' : 'BLOCKED';
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/toggle-block', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ number: num, status: newStatus })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec du changement de statut.');
      }
      updateLocalNumber(num, { status: newStatus });
      setFeedback({ type: 'success', message: `Numéro ${num} passé en ${newStatus}.` });
      if (onNotify) onNotify(`Numéro ${num} passé en ${newStatus}.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors du verrouillage.' });
    } finally {
      setSavingId(null);
    }
  };

  // Supprimer de la liste
  const handleDeleteNumber = async (num: string) => {
    try {
      setSavingId(num);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/delete-number', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ number: num })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la suppression.');
      }
      setNumbers(prev => prev.filter(n => n.number !== num));
      setConfirmDeleteNumber(null);
      setFeedback({ type: 'success', message: `Numéro ${num} retiré de la liste vendable.` });
      if (onNotify) onNotify(`Numéro ${num} retiré.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la suppression.' });
    } finally {
      setSavingId(null);
    }
  };

  // Ajouter un nouveau numéro
  const handleAddNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingId('new');
      setFeedback(null);

      const norm = normalizeWatcherNumber(newNumberInput);
      if (!norm) {
        throw new Error('Format invalide. Doit être 6 chiffres (ex. 777-777).');
      }

      const check = isForbiddenWatcherNumber(norm);
      if (check.forbidden) {
        throw new Error(check.reason || 'Ce numéro est strictement interdit à la vente.');
      }

      if (numbers.some(n => n.number === norm)) {
        throw new Error(`Le numéro ${norm} est déjà présent dans la liste vendable.`);
      }

      const payload: WatcherNumberConfig = {
        number: norm,
        formattedPseudo: `Veilleur-${norm}`,
        category: newNumberCategory,
        priceXof: Number(newNumberPrice) || DEFAULT_WATCHER_CATEGORY_PRICES[newNumberCategory],
        originalPriceXof: null,
        offerPriceXof: null,
        offerEndsAt: null,
        status: 'AVAILABLE',
        isSpecialOffer: false,
        specialOfferLabel: null,
        badge: newNumberBadge.trim() || null,
        currentOwnerUid: null,
        currentOwnerPseudo: null,
        soldAt: null,
        pricePaidXof: null,
        blockedReason: null
      };

      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/add-number', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Échec de l'ajout du numéro.");
      }

      setNumbers(prev => [payload, ...prev]);
      setNewNumberInput('');
      setNewNumberBadge('');
      setShowAddForm(false);
      setFeedback({ type: 'success', message: `Numéro ${norm} ajouté avec succès à la liste vendable !` });
      if (onNotify) onNotify(`Nouveau numéro ${norm} ajouté.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || "Erreur lors de l'ajout." });
    } finally {
      setSavingId(null);
    }
  };

  // Sauvegarder un prix de catégorie
  const handleSaveCategoryPrice = async (cat: WatcherNumberCategory) => {
    try {
      setSavingCategory(cat);
      setFeedback(null);
      const price = categoryPrices[cat];
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/watcher-numbers/update-category-price', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ category: cat, priceXof: price })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la mise à jour du tarif.');
      }
      setFeedback({ type: 'success', message: `Tarif de base de la catégorie '${WATCHER_NUMBER_CATEGORIES[cat].label}' mis à jour (${price} XOF).` });
      if (onNotify) onNotify(`Tarif catégorie ${cat} mis à jour.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur tarif catégorie.' });
    } finally {
      setSavingCategory(null);
    }
  };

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
            La gestion des Numéros de Veilleur et des listes vendables est accessible exclusivement au Fondateur Suprême.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Bandeau de Contrôle du Sous-Module Souverain */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/10 via-black/40 to-black/60 border-2 border-[var(--afrisos-gold)]/60 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[var(--afrisos-gold)]/20 border border-[var(--afrisos-gold)]/40 text-[var(--afrisos-gold)]">
              <Hash className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-sm font-serif font-black uppercase tracking-wider text-gray-900 dark:text-white">
                Sous-Module : Numéros de Veilleur Personnalisés
              </h3>
              <p className="text-[11px] font-mono text-gray-600 dark:text-gray-400">
                Identifiant système : <span className="font-bold text-[var(--afrisos-gold)]">custom_watcher_numbers</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAllExpanded}
              className="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 hover:border-[var(--afrisos-gold)] text-gray-700 dark:text-gray-300 text-xs font-bold transition-all flex items-center gap-1.5 min-h-[40px] cursor-pointer"
            >
              {areAllExpanded ? (
                <>
                  <ChevronUp className="w-4 h-4 text-[var(--afrisos-gold)]" />
                  <span>Tout plier</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4 text-[var(--afrisos-gold)]" />
                  <span>Tout déplier</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Commandes souveraines de statut & visibilité citoyenne */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/60 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
            <div className="text-xs">
              <span className="font-bold text-gray-700 dark:text-gray-300 block">Visibilité Citoyenne :</span>
              <span className={`text-[10px] font-mono font-bold ${citizenVisible ? 'text-emerald-500' : 'text-amber-500'}`}>
                {citizenVisible ? 'Affiché aux citoyens' : 'Masqué pour les citoyens (défaut)'}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await setModuleCitizenVisibility('custom_watcher_numbers', !citizenVisible);
                if (onNotify) onNotify(`Visibilité citoyenne : ${!citizenVisible ? 'AFFICHÉ' : 'MASQUÉ'}`);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all min-h-[40px] cursor-pointer ${
                citizenVisible
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
              }`}
            >
              {citizenVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{citizenVisible ? 'Masquer' : 'Rendre Visible'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/60 dark:bg-black/40 border border-gray-200 dark:border-gray-800">
            <div className="text-xs">
              <span className="font-bold text-gray-700 dark:text-gray-300 block">Statut du Module :</span>
              <span className={`text-[10px] font-mono font-black ${
                moduleStatus === 'ACTIVE' ? 'text-emerald-500' :
                moduleStatus === 'COMING_SOON' ? 'text-blue-400' :
                moduleStatus === 'MAINTENANCE' ? 'text-amber-500' : 'text-zinc-400'
              }`}>
                {moduleStatus}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {(['INACTIVE', 'COMING_SOON', 'ACTIVE', 'MAINTENANCE'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={async () => {
                    await setModuleStatus('custom_watcher_numbers', st);
                    if (onNotify) onNotify(`Statut module changé en ${st}`);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all min-h-[36px] cursor-pointer ${
                    moduleStatus === st
                      ? 'bg-[var(--afrisos-gold)] text-black font-black shadow-xs'
                      : 'bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700'
                  }`}
                >
                  {st === 'COMING_SOON' ? 'SOON' : st === 'MAINTENANCE' ? 'MAINT' : st}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback message */}
      {feedback && (
        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
            : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
        }`}>
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs opacity-75 hover:opacity-100">✕</button>
        </div>
      )}

      {/* Rattrapage des propriétaires de numéros (Fondateur uniquement) */}
      {isStrictFounder && (
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-amber-400/60 dark:border-[var(--afrisos-gold)]/40 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-serif font-black uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[var(--afrisos-gold)]" />
                <span>Rattrapage des propriétaires de numéros</span>
              </h4>
              <p className="text-[11px] text-gray-600 dark:text-gray-400">
                Synchronise les propriétaires existants vers la collection watcherNumberOwners sans écraser les attributions actuelles.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={backfillLoading}
                onClick={handleSimulateBackfill}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[var(--afrisos-gold)] border border-amber-500/40 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${backfillLoading ? 'animate-spin' : ''}`} />
                <span>Simuler (sans rien écrire)</span>
              </button>

              <button
                type="button"
                disabled={!backfillSimulation || backfillLoading}
                onClick={() => setConfirmBackfillApply(true)}
                className="px-3.5 py-2 rounded-xl bg-[var(--afrisos-gold)] hover:brightness-110 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Appliquer le rattrapage</span>
              </button>
            </div>
          </div>

          {confirmBackfillApply && backfillSimulation && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-[#16130C] border border-amber-400 dark:border-[var(--afrisos-gold)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-bold text-amber-900 dark:text-[var(--afrisos-gold)]">
                Cette action enregistre {backfillSimulation.processedCount} numéros. Confirmer ?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={backfillLoading}
                  onClick={handleApplyBackfill}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  disabled={backfillLoading}
                  onClick={() => setConfirmBackfillApply(false)}
                  className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-200 font-bold text-xs cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {backfillSimulation && (
            <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 space-y-2">
              <div className="flex items-center gap-4 flex-wrap font-mono text-[11px]">
                <span>
                  Comptes à enregistrer : <strong className="text-emerald-600 dark:text-emerald-400">{backfillSimulation.processedCount}</strong>
                </span>
                <span>
                  Collisions : <strong className="text-rose-600 dark:text-rose-400">{backfillSimulation.collisionsCount}</strong>
                </span>
              </div>

              {backfillSimulation.collisions.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-gray-200 dark:border-gray-800">
                  <span className="text-[10px] font-mono font-bold uppercase text-rose-600 dark:text-rose-400 block">
                    Liste des collisions :
                  </span>
                  <ul className="space-y-1 text-[11px] font-mono">
                    {backfillSimulation.collisions.map((c, idx) => (
                      <li key={`${c.uid}-${idx}`} className="p-1.5 rounded-lg bg-white dark:bg-[#121212] border border-rose-500/20 flex items-center justify-between gap-2 flex-wrap">
                        <span>UID : <strong>{c.uid}</strong></span>
                        <span>Pseudo : <strong>{c.pseudo}</strong></span>
                        <span>Propriétaire existant : <strong>{c.existingOwner || 'Inconnu'}</strong></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navigation des sous-onglets : Catalogue & Tarifs vs Demandes Citoyennes */}
      <div className="flex border-b border-gray-200 dark:border-gray-800 gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('CATALOG')}
          className={`px-4 py-2.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'CATALOG'
              ? 'border-[var(--afrisos-gold)] text-[var(--afrisos-gold)]'
              : 'border-transparent text-gray-500 hover:text-gray-300'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>Catalogue &amp; Tarifs ({numbers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('REQUESTS')}
          className={`px-4 py-2.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'REQUESTS'
              ? 'border-[var(--afrisos-gold)] text-[var(--afrisos-gold)]'
              : 'border-transparent text-gray-500 hover:text-gray-300'
          }`}
        >
          <Send className="w-4 h-4" />
          <span>Demandes de Numéros</span>
          {pendingRequestsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-black animate-pulse">
              {pendingRequestsCount}
            </span>
          )}
        </button>
      </div>

      {activeSubTab === 'CATALOG' && (
        <>
          {/* 2. Cartes Synthèse (KPIs & Revenu Total) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0E0E0E] border border-gray-200 dark:border-gray-800 space-y-1">
          <span className="text-[10px] font-mono uppercase text-gray-500">Catalogue Total</span>
          <div className="text-lg font-black text-gray-900 dark:text-white">{stats.total}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-1">
          <span className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400">Disponibles</span>
          <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{stats.available}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-blue-500/5 border border-blue-500/20 space-y-1">
          <span className="text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400">Vendus</span>
          <div className="text-lg font-black text-blue-600 dark:text-blue-400">{stats.sold}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-red-500/5 border border-red-500/20 space-y-1">
          <span className="text-[10px] font-mono uppercase text-red-600 dark:text-red-400">Bloqués</span>
          <div className="text-lg font-black text-red-600 dark:text-red-400">{stats.blocked}</div>
        </div>
        <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-[var(--afrisos-gold)]/10 border border-[var(--afrisos-gold)]/30 space-y-1">
          <span className="text-[10px] font-mono uppercase text-amber-800 dark:text-[var(--afrisos-gold)]">Revenu Total</span>
          <div className="text-base font-black text-amber-900 dark:text-[var(--afrisos-gold)] truncate">
            {stats.totalRevenue.toLocaleString('fr-FR')} XOF
          </div>
        </div>
      </div>

      {/* 3. Grille des Tarifs de Base par Catégorie */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-serif font-black uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-[var(--afrisos-gold)]" />
            <span>Tarifs de Base par Catégorie (XOF)</span>
          </h4>
          <span className="text-[10px] text-gray-500">Réglables en direct</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {(Object.keys(WATCHER_NUMBER_CATEGORIES) as WatcherNumberCategory[]).map(catKey => {
            const meta = WATCHER_NUMBER_CATEGORIES[catKey];
            const currentPrice = categoryPrices[catKey] ?? meta.defaultPriceXof;
            const isSaving = savingCategory === catKey;

            return (
              <div key={catKey} className="p-3 rounded-2xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>{meta.emoji}</span>
                    <span>{meta.label}</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="100"
                    step="100"
                    value={currentPrice}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCategoryPrices(prev => ({ ...prev, [catKey]: val }));
                    }}
                    className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 text-xs font-mono font-bold text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveCategoryPrice(catKey)}
                    className="p-2 rounded-xl bg-[var(--afrisos-gold)] hover:brightness-110 active:scale-95 text-black min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer disabled:opacity-50"
                    title="Sauvegarder ce tarif de catégorie"
                  >
                    <Save className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Barre d'outils et Formulaire d'Ajout */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Recherche et filtres */}
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher (ex: 777-777, suite, pseudo...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-black border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white placeholder-gray-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="p-2 rounded-xl bg-white dark:bg-black border border-gray-200 dark:border-gray-800 text-xs font-bold text-gray-700 dark:text-gray-300 min-h-[38px]"
          >
            <option value="ALL">Toutes Catégories</option>
            {(Object.keys(WATCHER_NUMBER_CATEGORIES) as WatcherNumberCategory[]).map(c => (
              <option key={c} value={c}>{WATCHER_NUMBER_CATEGORIES[c].label}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="p-2 rounded-xl bg-white dark:bg-black border border-gray-200 dark:border-gray-800 text-xs font-bold text-gray-700 dark:text-gray-300 min-h-[38px]"
          >
            <option value="ALL">Tous Statuts</option>
            <option value="AVAILABLE">Disponibles</option>
            <option value="SOLD">Vendus</option>
            <option value="BLOCKED">Bloqués</option>
          </select>
        </div>

        {/* Bouton Ajouter */}
        <button
          type="button"
          onClick={() => setShowAddForm(prev => !prev)}
          className="px-4 py-2.5 rounded-xl bg-[var(--afrisos-gold)] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Ajouter un Numéro</span>
        </button>
      </div>

      {/* Formulaire Nouvel Ajout */}
      {showAddForm && (
        <form onSubmit={handleAddNumber} className="p-4 sm:p-5 rounded-3xl bg-amber-50/60 dark:bg-[#12100B] border-2 border-[var(--afrisos-gold)]/40 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-800">
            <h4 className="text-xs font-serif font-black uppercase text-amber-900 dark:text-[var(--afrisos-gold)] flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>Nouveau Numéro Vendable</span>
            </h4>
            <span className="text-[10px] text-gray-500">Validation stricte d'exclusion active</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                Numéro (6 chiffres, ex. 777-888)
              </label>
              <input
                type="text"
                required
                maxLength={7}
                placeholder="777-888"
                value={newNumberInput}
                onChange={(e) => setNewNumberInput(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-mono font-bold text-xs"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                Catégorie
              </label>
              <select
                value={newNumberCategory}
                onChange={(e) => {
                  const c = e.target.value as WatcherNumberCategory;
                  setNewNumberCategory(c);
                  setNewNumberPrice(categoryPrices[c] || DEFAULT_WATCHER_CATEGORY_PRICES[c]);
                }}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-bold text-xs"
              >
                {(Object.keys(WATCHER_NUMBER_CATEGORIES) as WatcherNumberCategory[]).map(c => (
                  <option key={c} value={c}>{WATCHER_NUMBER_CATEGORIES[c].label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                Prix (XOF)
              </label>
              <input
                type="number"
                min="100"
                step="100"
                required
                value={newNumberPrice}
                onChange={(e) => setNewNumberPrice(Number(e.target.value))}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-mono font-bold text-xs"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                Badge personnalisé (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex. Rare, Édition Or"
                value={newNumberBadge}
                onChange={(e) => setNewNumberBadge(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-bold min-h-[40px] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={savingId === 'new'}
              className="px-5 py-2 rounded-xl bg-[var(--afrisos-gold)] text-black font-black text-xs flex items-center gap-1.5 min-h-[40px] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingId === 'new' ? 'Ajout en cours…' : 'Enregistrer le Numéro'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 5. Liste Vendable (Une ligne par numéro avec état, pliage / dépliage) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-serif font-black uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--afrisos-gold)]" />
            <span>Liste Vendable ({filteredNumbers.length} affichés / {numbers.length} total)</span>
          </h4>
        </div>

        {filteredNumbers.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500 bg-white dark:bg-[#0A0A0A] rounded-2xl border border-dashed border-gray-300 dark:border-gray-800">
            Aucun numéro correspondant aux critères.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredNumbers.map(item => {
              const isExpanded = Boolean(expandedIds[item.number]);
              const isSaving = savingId === item.number;
              const effectivePrice = getEffectiveWatcherNumberPrice(item);
              const categoryMeta = WATCHER_NUMBER_CATEGORIES[item.category] || WATCHER_NUMBER_CATEGORIES.prestige;

              return (
                <div
                  key={item.number}
                  className={`rounded-2xl border transition-all ${
                    item.status === 'SOLD'
                      ? 'bg-blue-50/50 dark:bg-blue-950/10 border-blue-200 dark:border-blue-900/40'
                      : item.status === 'BLOCKED'
                      ? 'bg-red-50/50 dark:bg-red-950/10 border-red-200 dark:border-red-900/40'
                      : 'bg-white dark:bg-[#0E0E0E] border-gray-200 dark:border-gray-800/90 hover:border-[var(--afrisos-gold)]/40'
                  }`}
                >
                  {/* Ligne Essentielle Toujours Visible (État plié) */}
                  <div
                    onClick={() => toggleExpanded(item.number)}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-black/60 border border-gray-200 dark:border-gray-800 flex items-center justify-center font-mono font-black text-xs text-[var(--afrisos-gold)] shrink-0">
                        {categoryMeta.emoji}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-black text-sm text-gray-900 dark:text-white tracking-wider">
                            Veilleur-{item.number}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-gray-100 dark:bg-black/50 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800">
                            {categoryMeta.label}
                          </span>
                          {item.badge && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-[var(--afrisos-gold)]/20 text-amber-900 dark:text-[var(--afrisos-gold)]">
                              {item.badge}
                            </span>
                          )}
                        </div>

                        <div className="text-[10px] text-gray-500 flex items-center gap-2 mt-0.5">
                          {item.status === 'SOLD' ? (
                            <span className="text-blue-500 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Vendu à {item.currentOwnerPseudo || item.currentOwnerUid || 'Utilisateur'}</span>
                            </span>
                          ) : item.status === 'BLOCKED' ? (
                            <span className="text-red-500 font-bold flex items-center gap-1">
                              <Ban className="w-3 h-3" />
                              <span>Bloqué par l'Administration</span>
                            </span>
                          ) : (
                            <span className="text-emerald-500 font-bold flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              <span>Disponible</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Prix effectif & barré */}
                      <div className="text-right">
                        <div className="font-mono font-black text-xs text-amber-900 dark:text-[var(--afrisos-gold)]">
                          {effectivePrice.toLocaleString('fr-FR')} XOF
                        </div>
                        {item.originalPriceXof && item.originalPriceXof > effectivePrice && (
                          <div className="text-[10px] line-through text-gray-400 font-mono">
                            {item.originalPriceXof.toLocaleString('fr-FR')} XOF
                          </div>
                        )}
                      </div>

                      <div className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  {/* Détails Dépliés (Configuration Complète) */}
                  {isExpanded && (
                    <div className="p-4 pt-2 border-t border-gray-100 dark:border-gray-800/80 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Prix de base (XOF)
                          </label>
                          <input
                            type="number"
                            min="100"
                            step="100"
                            value={item.priceXof}
                            onChange={(e) => updateLocalNumber(item.number, { priceXof: Number(e.target.value) })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-mono font-bold"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Prix barré (optionnel)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            placeholder="Ex. 3000"
                            value={item.originalPriceXof ?? ''}
                            onChange={(e) => updateLocalNumber(item.number, {
                              originalPriceXof: e.target.value ? Number(e.target.value) : null
                            })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Remise promo (XOF)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            placeholder="Ex. 1000"
                            value={item.offerPriceXof ?? ''}
                            onChange={(e) => updateLocalNumber(item.number, {
                              offerPriceXof: e.target.value ? Number(e.target.value) : null
                            })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Fin de l'offre (Date/Heure)
                          </label>
                          <input
                            type="datetime-local"
                            value={item.offerEndsAt ? item.offerEndsAt.slice(0, 16) : ''}
                            onChange={(e) => updateLocalNumber(item.number, {
                              offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                            })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Badge textuel
                          </label>
                          <input
                            type="text"
                            placeholder="Ex. Promo -50%"
                            value={item.badge || ''}
                            onChange={(e) => updateLocalNumber(item.number, { badge: e.target.value || null })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                            Libellé offre spéciale
                          </label>
                          <input
                            type="text"
                            placeholder="Ex. 🔥 Offre du mois"
                            value={item.specialOfferLabel || ''}
                            onChange={(e) => updateLocalNumber(item.number, { specialOfferLabel: e.target.value || null })}
                            className="w-full p-2 rounded-xl bg-white dark:bg-black border border-gray-300 dark:border-gray-700"
                          />
                        </div>
                      </div>

                      {/* Barre d'actions par numéro */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleToggleBlock(item.number, item.status)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all min-h-[38px] cursor-pointer ${
                              item.status === 'BLOCKED'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                                : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25'
                            }`}
                          >
                            {item.status === 'BLOCKED' ? <Check className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            <span>{item.status === 'BLOCKED' ? 'Débloquer' : 'Bloquer la vente'}</span>
                          </button>

                          {item.status !== 'SOLD' && (
                            confirmDeleteNumber === item.number ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNumber(item.number)}
                                  className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold text-xs min-h-[38px] cursor-pointer"
                                >
                                  Confirmer retrait
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNumber(null)}
                                  className="px-2 py-1.5 rounded-xl border border-gray-300 text-xs min-h-[38px] cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteNumber(item.number)}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all min-h-[38px] cursor-pointer flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Retirer de la liste</span>
                              </button>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveNumber(item)}
                          className="px-4 py-1.5 rounded-xl bg-[var(--afrisos-gold)] text-black font-black text-xs flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all min-h-[38px] cursor-pointer disabled:opacity-50"
                        >
                          <Save className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
                          <span>{isSaving ? 'Enregistrement…' : 'Enregistrer'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Derniers Achats (Si existants) */}
      {stats.recentSold.length > 0 && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 space-y-3">
          <h4 className="text-xs font-serif font-black uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-500" />
            <span>Derniers Numéros Vendus</span>
          </h4>
          <div className="divide-y divide-gray-100 dark:divide-gray-800/80">
            {stats.recentSold.map(num => (
              <div key={num.number} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-black text-gray-900 dark:text-white mr-2">Veilleur-{num.number}</span>
                  <span className="text-gray-500 text-[11px]">acquis par {num.currentOwnerPseudo || num.currentOwnerUid}</span>
                </div>
                <div className="font-mono font-bold text-[var(--afrisos-gold)]">
                  +{num.pricePaidXof?.toLocaleString('fr-FR')} XOF
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}

      {/* SOUS-ONGLET 2 : Demandes Citoyennes de Numéros */}
      {activeSubTab === 'REQUESTS' && (
        <div className="space-y-4 animate-fadeIn">
          {/* En-tête des demandes et KPI */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0E0E0E] border border-gray-200 dark:border-gray-800 space-y-1">
              <span className="text-[10px] font-mono uppercase text-gray-500">Total Demandes</span>
              <div className="text-lg font-black text-gray-900 dark:text-white">{requests.length}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1">
              <span className="text-[10px] font-mono uppercase text-amber-500">En Attente</span>
              <div className="text-lg font-black text-amber-500">{pendingRequestsCount}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
              <span className="text-[10px] font-mono uppercase text-emerald-500">Réservations 48h</span>
              <div className="text-lg font-black text-emerald-500">
                {requests.filter(r => r.status === 'ACCEPTED' && isRequestReservationActive(r)).length}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-1">
              <span className="text-[10px] font-mono uppercase text-red-500">Refusées</span>
              <div className="text-lg font-black text-red-500">
                {requests.filter(r => r.status === 'REJECTED').length}
              </div>
            </div>
          </div>

          {/* Filtres par statut */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: 'ALL', label: 'Toutes', count: requests.length },
                { id: 'PENDING', label: 'En attente', count: pendingRequestsCount },
                { id: 'ACCEPTED', label: 'Acceptées & Réservées', count: requests.filter(r => r.status === 'ACCEPTED').length },
                { id: 'REJECTED', label: 'Refusées', count: requests.filter(r => r.status === 'REJECTED').length },
                { id: 'EXPIRED', label: 'Expirées', count: requests.filter(r => r.status === 'EXPIRED').length }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRequestsFilter(f.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    requestsFilter === f.id
                      ? 'bg-[var(--afrisos-gold)] text-black shadow-sm'
                      : 'bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {f.label} ({f.count})
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadRequests}
              disabled={loadingRequests}
              className="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-stone-700 hover:border-[var(--afrisos-gold)] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRequests ? 'animate-spin text-[var(--afrisos-gold)]' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {/* Liste des demandes */}
          {loadingRequests && requests.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 dark:text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--afrisos-gold)]" />
              Chargement des demandes souveraines...
            </div>
          ) : requests.length === 0 ? (
            <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 space-y-2">
              <Send className="w-8 h-8 text-gray-400 mx-auto opacity-50" />
              <p className="text-sm font-bold text-gray-700 dark:text-gray-300">Aucune demande enregistrée</p>
              <p className="text-xs text-gray-500">Les demandes citoyennes soumises apparaîtront en direct dans cet espace.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests
                .filter(r => requestsFilter === 'ALL' || r.status === requestsFilter)
                .map(req => {
                  const isProcessing = processingReqId === req.id;
                  const currentProposedPrice = customPricesByReq[req.id] ?? req.proposedPriceXof ?? 5000;
                  const currentRejectReason = rejectionReasonByReq[req.id] ?? '';

                  return (
                    <div
                      key={req.id}
                      className={`p-4 sm:p-5 rounded-3xl border transition-all space-y-3.5 ${
                        req.status === 'PENDING'
                          ? 'bg-amber-500/[0.04] dark:bg-amber-500/[0.03] border-amber-500/40 shadow-sm'
                          : req.status === 'ACCEPTED'
                          ? 'bg-emerald-500/[0.04] dark:bg-emerald-500/[0.03] border-emerald-500/30'
                          : req.status === 'REJECTED'
                          ? 'bg-red-500/[0.04] dark:bg-red-500/[0.03] border-red-500/30'
                          : 'bg-white dark:bg-[#0A0A0A] border-gray-200 dark:border-gray-800'
                      }`}
                    >
                      {/* En-tête de la carte */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-gray-200/60 dark:border-gray-800/80">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xl font-black text-gray-900 dark:text-white tracking-widest text-[var(--afrisos-gold)]">
                            Veilleur-{req.requestedNumber}
                          </span>

                          {/* Statut du numéro dans le registre */}
                          {req.numberRegistryStatus === 'FREE' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Libre
                            </span>
                          )}
                          {req.numberRegistryStatus === 'TAKEN' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Pris {req.takenByPseudo ? `(${req.takenByPseudo})` : ''}
                            </span>
                          )}
                          {req.numberRegistryStatus === 'BLOCKED' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-500/15 text-gray-600 dark:text-gray-400 border border-gray-500/30 flex items-center gap-1">
                              <Ban className="w-3 h-3" /> Bloqué
                            </span>
                          )}
                          {req.numberRegistryStatus === 'RESERVED' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Réservé ({req.remainingHours ?? 48}h)
                            </span>
                          )}
                        </div>

                        {/* Statut de la demande */}
                        <div className="flex items-center gap-2 text-xs">
                          {req.status === 'PENDING' && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500 text-black flex items-center gap-1.5 shadow-sm">
                              <Clock className="w-3.5 h-3.5" /> En attente de décision
                            </span>
                          )}
                          {req.status === 'ACCEPTED' && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500 text-black flex items-center gap-1.5 shadow-sm">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Acceptée (Réservé 48h)
                            </span>
                          )}
                          {req.status === 'REJECTED' && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500 text-white flex items-center gap-1.5 shadow-sm">
                              <Ban className="w-3.5 h-3.5" /> Refusée
                            </span>
                          )}
                          {req.status === 'EXPIRED' && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-500 text-white flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" /> Réservation Expirée
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Informations sur le demandeur et message */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <User className="w-3.5 h-3.5" />
                            <span>Demandeur : <strong className="text-gray-900 dark:text-white">{req.applicantName || 'Citoyen'}</strong></span>
                          </div>
                          {req.applicantEmail && (
                            <p className="text-[11px] text-gray-400 pl-5">{req.applicantEmail}</p>
                          )}
                          <p className="text-[10px] text-gray-400 pl-5 font-mono">UID: {req.applicantUid}</p>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-gray-500">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Date demande : {new Date(req.createdAt).toLocaleString('fr-FR')}</span>
                          </div>
                          {req.message && (
                            <div className="p-2 rounded-xl bg-gray-100 dark:bg-stone-800 text-[11px] text-gray-700 dark:text-gray-300 italic flex items-start gap-1.5">
                              <MessageSquare className="w-3 h-3 shrink-0 mt-0.5 text-gray-400" />
                              <span>« {req.message} »</span>
                            </div>
                          )}
                          {req.rejectReason && (
                            <p className="text-[11px] text-red-500 font-bold pl-5">
                              Motif de refus : {req.rejectReason}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions Souveraines du Fondateur (si PENDING) */}
                      {req.status === 'PENDING' && (
                        <div className="pt-2 border-t border-gray-200/60 dark:border-gray-800/80 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                            {/* Option 1 : Accepter avec un prix personnalisé (réserve 48h) */}
                            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                              <label className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">
                                Fixer le prix d'attribution (XOF)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="100"
                                  step="100"
                                  value={currentProposedPrice}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setCustomPricesByReq(prev => ({ ...prev, [req.id]: val }));
                                  }}
                                  className="w-full p-2 rounded-xl bg-white dark:bg-black border border-emerald-500/40 text-xs font-mono font-bold text-gray-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  disabled={isProcessing || req.numberRegistryStatus === 'TAKEN' || req.numberRegistryStatus === 'BLOCKED'}
                                  onClick={() => handleAcceptRequest(req.id, currentProposedPrice)}
                                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isProcessing ? 'Envoi...' : 'Accepter (48h)'}</span>
                                </button>
                              </div>
                              <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">
                                Le numéro sera réservé 48h pour ce citoyen. Une notification in-app &amp; push lui sera transmise.
                              </p>
                            </div>

                            {/* Option 2 : Refuser avec motif */}
                            <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-2">
                              <label className="text-[11px] font-bold text-red-600 dark:text-red-400 block">
                                Motif de refus (facultatif)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="Ex. Réservé pour un événement spécial"
                                  value={currentRejectReason}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setRejectionReasonByReq(prev => ({ ...prev, [req.id]: val }));
                                  }}
                                  className="w-full p-2 rounded-xl bg-white dark:bg-black border border-red-500/40 text-xs text-gray-900 dark:text-white placeholder-gray-500"
                                />
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleRejectRequest(req.id, currentRejectReason)}
                                  className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Refuser</span>
                                </button>
                              </div>
                              <p className="text-[10px] text-red-600/80 dark:text-red-400/80">
                                Le citoyen recevra une notification lui expliquant le refus.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
