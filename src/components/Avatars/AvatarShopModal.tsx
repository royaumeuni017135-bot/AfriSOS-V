import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Sparkles, Check, Lock, RefreshCw, AlertCircle, Coins, 
  ShieldAlert, Search, ChevronDown, Info, Filter, ArrowUpWideNarrow,
  Eye, Trophy, Zap, Shield, Crown
} from 'lucide-react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot, collection, query, orderBy, updateDoc } from 'firebase/firestore';
import { AvatarShopItem, DEFAULT_AVATAR_CATALOG, AvatarCategory, AvatarType, AvatarRarity, isAvatarOfferActive, getEffectivePrice, isOfferActive } from '../../config/avatarShop';
import { UserAvatar } from '../shared/UserAvatar';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';
import { TokenTermsNotice } from '../TokenTermsNotice';
import { useFirstPurchasePerk } from '../../hooks/useFirstPurchasePerk';
import { FirstPurchasePerkBanner } from '../shared/FirstPurchasePerkBanner';

interface AvatarShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  isFounder?: boolean;
  isSentinel?: boolean;
  onSelectAvatar?: (avatarUrl: string) => void;
  userAvatarUrl?: string;
  currentFrameId?: string;
  currentAuraId?: string;
  currentAccessoryId?: string;
  /** Affichée dans la Grande boutique (sans fond plein écran). */
  embedded?: boolean;
}

const PAGE_SIZE = 24;

const RARITY_CONFIG: Record<AvatarRarity, { label: string; color: string; bg: string; border: string }> = {
  COMMUN: { label: 'Commun', color: 'text-gray-300', bg: 'bg-gray-800/90', border: 'border-gray-700' },
  RARE: { label: 'Rare', color: 'text-blue-400', bg: 'bg-blue-950/90', border: 'border-blue-500/50' },
  EPIQUE: { label: 'Épique', color: 'text-purple-400', bg: 'bg-purple-950/90', border: 'border-purple-500/50' },
  LEGENDAIRE: { label: 'Légendaire', color: 'text-[#FFE58F]', bg: 'bg-[#2A230F]', border: 'border-[#D4AF37]/60' },
};

export { isAvatarOfferActive };

export const AvatarShopModal: React.FC<AvatarShopModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  isFounder = false,
  isSentinel = false,
  onSelectAvatar,
  userAvatarUrl,
  currentFrameId,
  currentAuraId,
  currentAccessoryId,
  embedded = false,
}) => {
  const [catalog, setCatalog] = useState<AvatarShopItem[]>([]);
  const [categories, setCategories] = useState<AvatarCategory[]>([]);
  const [ownedAvatarIds, setOwnedAvatarIds] = useState<string[]>([]);
  const [tokenBalance, setTokenBalance] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Filters & UI State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeType, setActiveType] = useState<AvatarType | 'all'>('AVATAR');
  const [rarityFilter, setRarityFilter] = useState<AvatarRarity | 'all'>('all');
  // Classement : ce qui se vend (par défaut), les gratuits, et ce que la personne possède déjà
  const [shopView, setShopView] = useState<'sale' | 'free' | 'mine'>('sale');
  const [sortBy, setSortOrder] = useState<'newest' | 'price_asc'>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showCredits, setShowCredits] = useState(false);
  
  // Selected item detail overlay
  const [selectedItem, setSelectedItem] = useState<AvatarShopItem | null>(null);
  const [showConfirmBuy, setShowConfirmBuy] = useState<boolean>(false);
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const perk = useFirstPurchasePerk(isOpen);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);

  const { getModuleStatus, isModuleCitizenVisible } = useModuleRegistry();
  const avatarModuleStatus = getModuleStatus('avatar_shop');
  const isShopCitizenVisible = isModuleCitizenVisible('avatar_shop');

  // Firestore listeners
  useEffect(() => {
    if (!isOpen || !currentUserId) return;

    const db = getFirestore();
    
    const walletRef = doc(db, 'users', currentUserId, 'tokenWallet', 'main');
    const unsubWallet = onSnapshot(walletRef, (snap) => {
      setTokenBalance(snap.exists() ? snap.data().balance ?? 0 : 0);
    }, (err) => {
      console.warn('[AvatarShopModal] Wallet balance notice:', err?.message || err);
    });

    const inventoryRef = collection(db, 'users', currentUserId, 'avatarInventory');
    const unsubInventory = onSnapshot(inventoryRef, (snap) => {
      setOwnedAvatarIds(snap.docs.map(d => d.id));
    }, (err) => {
      console.warn('[AvatarShopModal] Inventory notice:', err?.message || err);
    });

    const catsRef = query(collection(db, 'avatarCategories'), orderBy('sortOrder', 'asc'));
    const unsubCats = onSnapshot(catsRef, (snap) => {
      if (!snap.empty) {
        setCategories(snap.docs.map(d => d.data() as AvatarCategory).filter(c => c.active));
      }
    }, (err) => {
      console.warn('[AvatarShopModal] Categories notice:', err?.message || err);
    });

    const catalogRef = collection(db, 'avatarCatalog');
    const unsubCatalog = onSnapshot(catalogRef, (snap) => {
      if (!snap.empty) {
        const remoteItems = snap.docs.map(d => d.data() as AvatarShopItem);
        // Fusionner DEFAULT_AVATAR_CATALOG et remoteItems pour inclure tous les avatars gratuits du code
        const itemMap = new Map<string, AvatarShopItem>();
        DEFAULT_AVATAR_CATALOG.forEach(it => itemMap.set(it.id, it));
        remoteItems.forEach(it => itemMap.set(it.id, it)); // Les données Firestore priment si modifiées
        setCatalog(Array.from(itemMap.values()));
        setLoading(false);
      } else {
        setCatalog(DEFAULT_AVATAR_CATALOG);
        setLoading(false);
      }
    }, (err) => {
      console.warn('Catalog offline, fallback:', err);
      setCatalog(DEFAULT_AVATAR_CATALOG);
      setLoading(false);
    });

    return () => {
      unsubWallet();
      unsubInventory();
      unsubCats();
      unsubCatalog();
    };
  }, [isOpen, currentUserId]);

  // Derived filtered & sorted list
  const processedCatalog = useMemo(() => {
    let list = catalog.filter(item => {
      if (item.status === 'HIDDEN' && !isFounder) return false;
      if ((item as any).sentinelOnly && !isFounder && !isSentinel) return false;
      if (activeType !== 'all' && item.type !== activeType) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      {
        const isFreeItem = item.tier === 'FREE' || getEffectivePrice(item) === 0;
        const isMine = !isFreeItem && ownedAvatarIds.includes(item.id);
        if (shopView === 'sale' && (isFreeItem || isMine)) return false;
        if (shopView === 'free' && !isFreeItem) return false;
        if (shopView === 'mine' && !isMine) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !item.theme?.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceTokens - b.priceTokens;
      return (b.sortOrder ?? 0) - (a.sortOrder ?? 0);
    });

    return list;
  }, [catalog, activeType, rarityFilter, shopView, ownedAvatarIds, searchQuery, sortBy, isFounder, isSentinel]);

  const pagedCatalog = useMemo(() => processedCatalog.slice(0, visibleCount), [processedCatalog, visibleCount]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 100) {
      if (visibleCount < processedCatalog.length) {
        setVisibleCount(prev => prev + PAGE_SIZE);
      }
    }
  };

  const handlePurchase = async (item: AvatarShopItem) => {
    if (!assertEmailVerifiedForAction()) {
      setFeedback({ type: 'error', message: UNVERIFIED_EMAIL_ACTION_MESSAGE });
      return;
    }
    try {
      setPurchasing(true);
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error("Veuillez vous connecter");
      const idToken = await user.getIdToken();
      const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const effectivePrice = getEffectivePrice(item);

      const res = await fetch('/api/avatars/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ avatarId: item.id, expectedPriceTokens: effectivePrice, idempotencyKey: requestId, requestId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de l'achat");

      setFeedback({ type: 'success', message: `Félicitations ! ${item.name} a été ajouté à votre collection.` });
      setShowConfirmBuy(false);
      perk.refresh();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setPurchasing(false);
    }
  };

  const handleEquip = async (item: AvatarShopItem) => {
    if (!assertEmailVerifiedForAction()) {
      setFeedback({ type: 'error', message: UNVERIFIED_EMAIL_ACTION_MESSAGE });
      return;
    }
    try {
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error("Veuillez vous connecter pour équiper cet objet.");
      const idToken = await user.getIdToken();

      const slot = item.type === 'FRAME' ? 'frame' : item.type === 'AURA' ? 'aura' : item.type === 'ACCESSORY' ? 'accessory' : 'avatar';

      const res = await fetch('/api/avatars/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ slot, cosmeticId: item.id })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de l'équipement.");

      if (item.type === 'AVATAR' && item.tier !== 'PREMIUM' && onSelectAvatar) {
        onSelectAvatar(item.previewUrl);
      }

      setSelectedItem(null);
      setFeedback({ type: 'success', message: `${item.name} équipé avec succès !` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || "Erreur lors de l'équipement" });
    }
  };

  const handleRemoveCosmetic = async (type: 'FRAME' | 'AURA' | 'ACCESSORY') => {
    if (!assertEmailVerifiedForAction()) {
      setFeedback({ type: 'error', message: UNVERIFIED_EMAIL_ACTION_MESSAGE });
      return;
    }
    try {
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error("Veuillez vous connecter.");
      const idToken = await user.getIdToken();

      const slot = type === 'FRAME' ? 'frame' : type === 'AURA' ? 'aura' : 'accessory';

      const res = await fetch('/api/avatars/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ slot, cosmeticId: null })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec du retrait.");

      setFeedback({ type: 'success', message: "Cosmétique retiré avec succès." });
    } catch (err: any) {
      console.error(err);
      setFeedback({ type: 'error', message: err.message || "Erreur lors du retrait" });
    }
  };

  if (!isOpen) return null;

  // Si le module est masqué ou inactif pour les citoyens et que l'utilisateur n'est pas fondateur
  const isShopDisabledForCitizen = !isFounder && (avatarModuleStatus !== 'ACTIVE' || !isShopCitizenVisible);
  if (isShopDisabledForCitizen) {
    return (
      <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200 select-none" role="dialog">
        <div className="w-full max-w-md bg-[#121212] text-white rounded-3xl border-2 border-[#D4AF37]/50 p-6 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-[#D4AF37] border border-amber-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-black font-serif text-white">Boutique indisponible pour le moment</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              La boutique d'avatars et de cosmétiques est actuellement suspendue ou masquée par l'administration AfriSOS.
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 text-[11px] font-mono text-amber-300">
            Statut : {avatarModuleStatus === 'ACTIVE' ? 'Masqué aux citoyens' : avatarModuleStatus}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-black text-xs uppercase tracking-wider hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-lg"
          >
            Fermer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-desktop-overlay={embedded ? undefined : "true"} className={embedded ? "w-full" : "fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md transition-opacity duration-200"} role={embedded ? undefined : "dialog"}>
      <div className={embedded ? "w-full bg-[#0E0E0E] text-white rounded-2xl overflow-hidden flex flex-col h-[calc(94dvh-132px)] border-2 border-[#D4AF37]/40" : "w-full max-w-md sm:max-w-xl bg-[#0E0E0E] text-white rounded-t-[2.5rem] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[92vh] border-2 border-[#D4AF37]/40 afrisos-desktop-modal"}>
        
        {/* Header (masqué dans la Grande Boutique, qui a déjà le sien) */}
        {!embedded && (
        <div className="p-4 border-b border-[#2A2A2A] bg-[#141414] flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white font-serif">Boutique Premium</h2>
              <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest">Cosmétiques & Avatars Souverains</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/60 border border-[#D4AF37]/40 text-[#D4AF37] font-black text-xs shadow-inner">
              <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{tokenBalance}</span>
            </div>
            <button onClick={onClose} className="p-2 rounded-full text-gray-400 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        )}

        {!embedded && <div className="px-3 pt-2 shrink-0"><TokenTermsNotice /></div>}
        <FirstPurchasePerkBanner remaining={perk.remaining} percent={perk.percent} className="mx-3 mt-2 shrink-0" />
        {/* Bannières de Statut de Gouvernance */}
        {avatarModuleStatus === 'MAINTENANCE' && (
          <div className="p-3 bg-amber-950/80 border-b border-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
            <span>🔧 Boutique en Maintenance : L'accès et les achats d'avatars sont temporairement suspendus.</span>
          </div>
        )}
        {avatarModuleStatus === 'COMING_SOON' && (
          <div className="p-3 bg-[#2A230F] border-b border-[#D4AF37]/40 text-[#D4AF37] text-xs font-bold flex items-center gap-2 shrink-0">
            <Sparkles className="w-4 h-4 shrink-0 text-[#D4AF37]" />
            <span>🚀 Bientôt disponible : Le catalogue d'avatars sera ouvert prochainement à l'ensemble des citoyens.</span>
          </div>
        )}
        {(avatarModuleStatus === 'HIDDEN' || !isShopCitizenVisible) && !isFounder && (
          <div className="p-3 bg-rose-950/80 border-b border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <Lock className="w-4 h-4 shrink-0 text-rose-400" />
            <span>👁️ Module masqué : La boutique d'avatars n'est actuellement pas disponible.</span>
          </div>
        )}

        {/* Navigation & Search */}
        <div className={`px-4 ${embedded ? 'pt-2' : 'pt-4'} pb-2 space-y-2 bg-[#141414] border-b border-[#2A2A2A]`}>
          {/* Main Tabs */}
          <div className="flex p-1 bg-black/60 rounded-2xl border border-[#2A2A2A] shadow-inner overflow-x-auto no-scrollbar">
            {/* Les accessoires reviendront avec les avatars qui pourront les porter */}
            {(['AVATAR', 'FRAME', 'AURA'] as const).map(t => (
              <button 
                key={t}
                onClick={() => { setActiveType(t); setVisibleCount(PAGE_SIZE); }}
                className={`flex-1 py-2.5 px-3 rounded-xl transition-all font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeType === t 
                    ? 'bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-black shadow-md' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {t === 'AVATAR' ? <UserAvatar src="" size={14} /> : t === 'FRAME' ? <Eye className="w-3.5 h-3.5" /> : t === 'AURA' ? <Zap className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                <span>{t === 'AVATAR' ? 'Profils' : t === 'FRAME' ? 'Cadres' : t === 'AURA' ? 'Auras' : 'Accessoires'}</span>
              </button>
            ))}
          </div>

          {/* Classement : à acheter / gratuits / mes achats */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar" data-testid="avatar-shop-views">
            {([['sale', '🛍️ À acheter'], ['free', '🎁 Gratuits'], ['mine', '✅ Mes achats']] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => { setShopView(id); setVisibleCount(PAGE_SIZE); }}
                className={`shrink-0 min-h-[44px] px-4 rounded-full text-xs font-black cursor-pointer border ${shopView === id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-black/50 text-gray-300 border-[#2A2A2A]'}`}>{label}</button>
            ))}
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Rechercher une rareté, un thème..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-black/50 border border-[#2A2A2A] rounded-2xl text-xs font-medium text-white placeholder-gray-500 focus:ring-2 focus:ring-[#D4AF37]/30 focus:border-[#D4AF37] transition-all outline-none"
            />
          </div>

          {/* Rarity & Sort Row */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1">
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setRarityFilter('all')}
                className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase transition-all cursor-pointer ${rarityFilter === 'all' ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm' : 'bg-black/50 text-gray-400 border border-[#2A2A2A] hover:border-gray-700'}`}
              >
                Toutes
              </button>
              {(['COMMUN', 'RARE', 'EPIQUE', 'LEGENDAIRE'] as const).map(r => (
                <button 
                  key={r}
                  onClick={() => setRarityFilter(r)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase whitespace-nowrap transition-all cursor-pointer ${rarityFilter === r ? RARITY_CONFIG[r].bg + ' ' + RARITY_CONFIG[r].color + ' border-2 ' + RARITY_CONFIG[r].border : 'bg-black/50 text-gray-400 border border-[#2A2A2A] hover:border-gray-700'}`}
                >
                  {RARITY_CONFIG[r].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Catalog Grid */}
        <div 
          className="p-4 overflow-y-auto flex-1 bg-[#0A0A0A] no-scrollbar" 
          onScroll={handleScroll}
          ref={gridContainerRef}
        >
          {loading ? (
            <div className="grid grid-cols-3 gap-3">
              {[...Array(9)].map((_, i) => (
                <div key={i} className="aspect-square bg-gray-900 border border-gray-800 rounded-[2rem] animate-pulse" />
              ))}
            </div>
          ) : pagedCatalog.length === 0 ? (
            <div className="text-center py-24 text-gray-500">
              <Filter className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Aucun trésor trouvé</p>
            </div>
          ) : (
            <div className={isSentinel ? "grid grid-cols-4 sm:grid-cols-5 gap-2" : "grid grid-cols-3 gap-3 sm:gap-4"}>
              {pagedCatalog.map((item) => {
                const effectivePrice = getEffectivePrice(item);
                const offerActive = isOfferActive(item);
                const basePrice = item.basePrice ?? item.originalPriceTokens ?? effectivePrice;
                const isOwned = item.tier === 'FREE' || effectivePrice === 0 || ownedAvatarIds.includes(item.id);
                const isEquipped = 
                  item.type === 'FRAME' ? currentFrameId === item.id : 
                  item.type === 'AURA' ? currentAuraId === item.id : 
                  item.type === 'ACCESSORY' ? currentAccessoryId === item.id : 
                  item.type === 'AVATAR' ? (userAvatarUrl === item.previewUrl || (Boolean(userAvatarUrl) && userAvatarUrl.includes(`afrisos-premium:${item.id}`))) : false;
                const r = RARITY_CONFIG[item.rarity];
                const isLimited = !!item.edition?.maxQuantity;
                const isSoldOut = isLimited && (item.edition?.soldCount || 0) >= (item.edition?.maxQuantity || 0);

                return (
                  <button
                    key={item.id}
                    onClick={() => { setSelectedItem(item); setShowConfirmBuy(false); setFeedback(null); }}
                    className={`relative group flex flex-col items-center p-2.5 rounded-[2rem] border-2 transition-all text-center bg-[#141414] shadow-md hover:shadow-2xl hover:-translate-y-1 active:scale-95 cursor-pointer ${
                      isEquipped ? 'border-emerald-500 ring-2 ring-emerald-500/30' : isOwned ? 'border-blue-500/50' : 'border-[#2A2A2A] hover:border-[#D4AF37]/60'
                    } ${isSoldOut && !isOwned ? 'grayscale opacity-60' : ''}`}
                  >
                    {/* Badge Rarity / Limited / Special Offer */}
                    <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-10 flex gap-1 flex-wrap justify-center w-full px-1">
                      {isOwned && (
                        <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[7px] font-black uppercase shadow-sm">Possédé</span>
                      )}
                      {isLimited && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[7px] font-black uppercase shadow-sm">Limitée</span>
                      )}
                      {!isOwned && offerActive && basePrice > effectivePrice && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[7px] font-black uppercase shadow-sm">
                          {item.specialOfferLabel || `-${Math.round((1 - effectivePrice / basePrice) * 100)}%`}
                        </span>
                      )}
                      {item.badge && !isOwned && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[7px] font-black uppercase shadow-sm">{item.badge}</span>
                      )}
                    </div>

                    <div className="w-full aspect-square rounded-[1.5rem] overflow-hidden bg-black/60 mb-2 border border-gray-800 flex items-center justify-center relative shadow-inner">
                      {item.type === 'AVATAR' ? (
                        <img src={item.previewUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <UserAvatar 
                          src={userAvatarUrl || 'https://api.dicebear.com/7.x/adventurer/svg?seed=Base'} 
                          frameId={item.type === 'FRAME' ? item.id : undefined}
                          auraId={item.type === 'AURA' ? item.id : undefined}
                          accessoryId={item.type === 'ACCESSORY' ? item.id : undefined}
                          size={64}
                        />
                      )}
                      
                      {isEquipped && (
                        <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-md">
                          <Check className="w-3.5 h-3.5 stroke-[4]" />
                        </div>
                      )}
                    </div>

                    <span className="text-[10px] font-black text-gray-100 line-clamp-1 mb-1 font-serif uppercase tracking-tighter">{item.name}</span>
                    
                    <div className={`text-[8px] font-black uppercase tracking-widest mb-1 ${r.color}`}>
                      {r.label}
                    </div>

                    <div className="text-[9px] font-black">
                      {isOwned ? (
                        <span className="text-blue-400">Possédé</span>
                      ) : isSoldOut ? (
                        <span className="text-rose-400">Épuisé</span>
                      ) : (
                        <span className="text-[#D4AF37] flex items-center justify-center gap-1 flex-wrap">
                          <Coins className="w-2.5 h-2.5" />
                          {offerActive && basePrice > effectivePrice && (
                            <span className="line-through text-rose-400/90 text-[8px] font-mono">
                              {basePrice}
                            </span>
                          )}
                          <span>{effectivePrice}</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Item Detail Overlay */}
        {selectedItem && (
          <div data-desktop-overlay="true" className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-3">
            <div className="w-full max-w-sm bg-[#141414] rounded-[2.5rem] p-6 shadow-2xl animate-in slide-in-from-bottom-8 duration-300 border-2 border-[#D4AF37]/50 text-white">
              <div className="flex justify-between items-start mb-6">
                <div className={`px-3 py-1 rounded-full ${RARITY_CONFIG[selectedItem.rarity].bg} ${RARITY_CONFIG[selectedItem.rarity].color} text-[9px] font-black uppercase tracking-widest border ${RARITY_CONFIG[selectedItem.rarity].border}`}>
                  {RARITY_CONFIG[selectedItem.rarity].label}
                </div>
                <button onClick={() => setSelectedItem(null)} className="p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors cursor-pointer">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="flex flex-col items-center text-center">
                <div className="w-40 h-40 rounded-[2.5rem] bg-black/60 border-4 border-[#D4AF37]/30 p-2 mb-6 shadow-2xl relative flex items-center justify-center">
                  <UserAvatar 
                    src={selectedItem.type === 'AVATAR' ? selectedItem.previewUrl : (userAvatarUrl || 'https://api.dicebear.com/7.x/adventurer/svg?seed=Base')} 
                    frameId={selectedItem.type === 'FRAME' ? selectedItem.id : (selectedItem.type === 'AVATAR' ? undefined : currentFrameId)}
                    auraId={selectedItem.type === 'AURA' ? selectedItem.id : (selectedItem.type === 'AVATAR' ? undefined : currentAuraId)}
                    accessoryId={selectedItem.type === 'ACCESSORY' ? selectedItem.id : (selectedItem.type === 'AVATAR' ? undefined : currentAccessoryId)}
                    size={140}
                  />
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-[#0E0E0E] border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-black uppercase tracking-widest shadow-lg">Aperçu</div>
                </div>

                <h3 className="text-xl font-black text-white font-serif mb-1">{selectedItem.name}</h3>
                <p className="text-[11px] text-gray-400 font-medium mb-6 uppercase tracking-wider">{selectedItem.theme} • {selectedItem.type === 'AVATAR' ? 'Profil' : selectedItem.type === 'FRAME' ? 'Cadre Premium' : 'Aura Mystique'}</p>

                {selectedItem.edition && (
                  <div className="w-full mb-6 p-3 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-300">
                    <div className="flex justify-between text-[10px] font-black uppercase mb-1.5">
                      <span>Édition Limitée</span>
                      <span>{selectedItem.edition.soldCount} / {selectedItem.edition.maxQuantity} vendus</span>
                    </div>
                    <div className="w-full h-2 bg-rose-950 rounded-full overflow-hidden border border-rose-800">
                      <div 
                        className="h-full bg-rose-500 transition-all duration-1000"
                        style={{ width: `${(selectedItem.edition.soldCount / selectedItem.edition.maxQuantity) * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                {(() => {
                  const effectivePrice = getEffectivePrice(selectedItem);
                  const offerActive = isOfferActive(selectedItem);
                  const basePrice = selectedItem.basePrice ?? selectedItem.originalPriceTokens ?? effectivePrice;
                  const isOwned = selectedItem.tier === 'FREE' || effectivePrice === 0 || ownedAvatarIds.includes(selectedItem.id);
                  const isEquipped = 
                    selectedItem.type === 'FRAME' ? currentFrameId === selectedItem.id : 
                    selectedItem.type === 'AURA' ? currentAuraId === selectedItem.id : 
                    selectedItem.type === 'ACCESSORY' ? currentAccessoryId === selectedItem.id : 
                    selectedItem.type === 'AVATAR' ? (userAvatarUrl === selectedItem.previewUrl || (Boolean(userAvatarUrl) && userAvatarUrl.includes(`afrisos-premium:${selectedItem.id}`))) : false;
                  const payPrice = perk.price(effectivePrice);
                  const canAfford = tokenBalance >= payPrice;
                  const isSoldOut = selectedItem.edition && (selectedItem.edition.soldCount || 0) >= (selectedItem.edition.maxQuantity || 0);
                  const isShopDisabled = !isFounder && ((avatarModuleStatus && avatarModuleStatus !== 'ACTIVE') || !isShopCitizenVisible);

                  if (isShopDisabled) return (
                    <div className="w-full space-y-3">
                      <div className="p-3 rounded-2xl bg-amber-950/80 text-amber-200 text-[11px] font-bold border border-amber-500/30 text-center">
                        La boutique d'avatars est actuellement suspendue ({avatarModuleStatus}).
                      </div>
                      <button disabled className="w-full py-3.5 rounded-[1.5rem] bg-gray-800 text-gray-500 font-black text-sm uppercase cursor-not-allowed opacity-60">
                        {isOwned ? 'Équiper (Boutique suspendue)' : 'Achat suspendu'}
                      </button>
                    </div>
                  );

                  if (isOwned) return (
                    <div className="w-full space-y-3">
                      {isEquipped ? (
                        <button 
                          onClick={() => handleRemoveCosmetic(selectedItem.type as any)}
                          className="w-full py-3.5 rounded-[1.5rem] bg-gray-800 text-gray-200 border border-gray-700 font-black text-sm uppercase tracking-widest hover:bg-gray-700 cursor-pointer"
                        >
                          Retirer
                        </button>
                      ) : (
                        <button 
                          onClick={() => handleEquip(selectedItem)}
                          className="w-full py-3.5 rounded-[1.5rem] bg-emerald-500 text-black font-black text-sm uppercase tracking-widest shadow-lg hover:bg-emerald-400 cursor-pointer"
                        >
                          Équiper
                        </button>
                      )}
                    </div>
                  );
                  
                  if (isSoldOut) return <div className="w-full py-3.5 rounded-[1.5rem] bg-gray-800 text-gray-400 font-black text-sm uppercase">Épuisé</div>;

                  if (!canAfford) return (
                    <div className="w-full space-y-3">
                      <div className="p-3.5 rounded-2xl bg-amber-950/80 text-[#FFE58F] text-[11px] font-bold border border-[#D4AF37]/30">Il vous manque {payPrice - tokenBalance} jetons pour ce trésor.</div>
                      <button disabled className="w-full py-3.5 rounded-[1.5rem] bg-gray-800 text-gray-500 font-black text-sm uppercase cursor-not-allowed">Solde insuffisant</button>
                    </div>
                  );

                  return !showConfirmBuy ? (
                    <button onClick={() => setShowConfirmBuy(true)} className="w-full py-3.5 rounded-[1.5rem] bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-black text-sm uppercase tracking-widest shadow-2xl hover:scale-105 transition-all cursor-pointer flex items-center justify-center gap-2">
                      <span>Débloquer pour 🪙</span>
                      {((offerActive && basePrice > effectivePrice) || payPrice < effectivePrice) && (
                        <span className="line-through opacity-65 text-xs font-mono">
                          {payPrice < effectivePrice ? effectivePrice : basePrice}
                        </span>
                      )}
                      <span>{payPrice}</span>
                    </button>
                  ) : (
                    <div className="w-full space-y-3 animate-in fade-in zoom-in-95">
                      <p className="text-xs font-black uppercase text-[#D4AF37]">Confirmer cet achat ?</p>
                      <div className="flex gap-3">
                        <button onClick={() => handlePurchase(selectedItem)} disabled={purchasing} className="flex-1 py-3.5 rounded-[1.5rem] bg-[#D4AF37] text-black font-black text-sm uppercase tracking-widest disabled:opacity-50 shadow-lg cursor-pointer">
                          {purchasing ? <RefreshCw className="w-5 h-5 animate-spin mx-auto" /> : 'Acheter'}
                        </button>
                        <button onClick={() => setShowConfirmBuy(false)} className="px-6 py-3.5 rounded-[1.5rem] bg-gray-800 text-gray-300 font-black text-sm uppercase cursor-pointer hover:bg-gray-700">Non</button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Global Feedback Overlay */}
        {feedback && (
          <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-4 rounded-full shadow-2xl flex items-center gap-3 animate-in slide-in-from-top-12 duration-500 ${feedback.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
            {feedback.type === 'success' ? <Check className="w-5 h-5 stroke-[4]" /> : <AlertCircle className="w-5 h-5" />}
            <span className="text-xs font-black uppercase tracking-wider">{feedback.message}</span>
            <button onClick={() => setFeedback(null)} className="ml-4 p-1 rounded-full hover:bg-black/10 transition-colors"><X className="w-4 h-4" /></button>
          </div>
        )}
      </div>
    </div>
  );
};
