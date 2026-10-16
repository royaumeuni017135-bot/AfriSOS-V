import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Sparkles, Check, Lock, RefreshCw, AlertCircle, Coins, 
  ShieldAlert, Search, ChevronDown, Info, Filter, ArrowUpWideNarrow,
  Eye, Trophy, Zap, Shield, Crown
} from 'lucide-react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot, collection, query, orderBy, updateDoc } from 'firebase/firestore';
import { AvatarShopItem, DEFAULT_AVATAR_CATALOG, AvatarCategory, AvatarType, AvatarRarity } from '../../config/avatarShop';
import { UserAvatar } from '../shared/UserAvatar';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

interface AvatarShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  isFounder?: boolean;
  onSelectAvatar: (avatarUrl: string) => void;
  userAvatarUrl?: string;
  currentFrameId?: string;
  currentAuraId?: string;
  currentAccessoryId?: string;
}

const PAGE_SIZE = 24;

const RARITY_CONFIG: Record<AvatarRarity, { label: string; color: string; bg: string; border: string }> = {
  COMMUN: { label: 'Commun', color: 'text-gray-500', bg: 'bg-gray-100', border: 'border-gray-200' },
  RARE: { label: 'Rare', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
  EPIQUE: { label: 'Épique', color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200' },
  LEGENDAIRE: { label: 'Légendaire', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-300' },
};

export const AvatarShopModal: React.FC<AvatarShopModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  isFounder = false,
  onSelectAvatar,
  userAvatarUrl,
  currentFrameId,
  currentAuraId,
  currentAccessoryId,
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
  const [sortBy, setSortOrder] = useState<'newest' | 'price_asc'>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showCredits, setShowCredits] = useState(false);
  
  // Selected item detail overlay
  const [selectedItem, setSelectedItem] = useState<AvatarShopItem | null>(null);
  const [showConfirmBuy, setShowConfirmBuy] = useState<boolean>(false);
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const gridContainerRef = useRef<HTMLDivElement>(null);

  // Firestore listeners
  useEffect(() => {
    if (!isOpen || !currentUserId) return;

    const db = getFirestore();
    
    const walletRef = doc(db, 'users', currentUserId, 'tokenWallet', 'main');
    const unsubWallet = onSnapshot(walletRef, (snap) => {
      setTokenBalance(snap.exists() ? snap.data().balance ?? 0 : 0);
    });

    const inventoryRef = collection(db, 'users', currentUserId, 'avatarInventory');
    const unsubInventory = onSnapshot(inventoryRef, (snap) => {
      setOwnedAvatarIds(snap.docs.map(d => d.id));
    });

    const catsRef = query(collection(db, 'avatarCategories'), orderBy('sortOrder', 'asc'));
    const unsubCats = onSnapshot(catsRef, (snap) => {
      if (!snap.empty) {
        setCategories(snap.docs.map(d => d.data() as AvatarCategory).filter(c => c.active));
      }
    });

    const catalogRef = collection(db, 'avatarCatalog');
    const unsubCatalog = onSnapshot(catalogRef, (snap) => {
      if (!snap.empty) {
        const items = snap.docs.map(d => d.data() as AvatarShopItem);
        setCatalog(items);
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
      if (activeType !== 'all' && item.type !== activeType) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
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
  }, [catalog, activeType, rarityFilter, searchQuery, sortBy, isFounder]);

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
    try {
      setPurchasing(true);
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) throw new Error("Veuillez vous connecter");
      const idToken = await user.getIdToken();
      const requestId = `req_${Date.now()}`;

      const res = await fetch('/api/avatars/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ avatarId: item.id, requestId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de l'achat");

      setFeedback({ type: 'success', message: `Félicitations ! ${item.name} a été ajouté à votre collection.` });
      setOwnedAvatarIds(prev => [...prev, item.id]);
      if (data.newBalance !== undefined) setTokenBalance(data.newBalance);
      setShowConfirmBuy(false);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setPurchasing(false);
    }
  };

  const handleEquip = async (item: AvatarShopItem) => {
    try {
      const db = getFirestore();
      const userRef = doc(db, 'users', currentUserId);
      
      if (item.type === 'AVATAR') {
        onSelectAvatar(item.previewUrl);
      } else if (item.type === 'FRAME') {
        await updateDoc(userRef, { avatarFrameId: item.id });
      } else if (item.type === 'AURA') {
        await updateDoc(userRef, { avatarAuraId: item.id });
      } else if (item.type === 'ACCESSORY') {
        await updateDoc(userRef, { avatarAccessoryId: item.id });
      }
      
      setSelectedItem(null);
      setFeedback({ type: 'success', message: `${item.name} équipé avec succès !` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: "Erreur lors de l'équipement" });
    }
  };

  const handleRemoveCosmetic = async (type: 'FRAME' | 'AURA' | 'ACCESSORY') => {
    try {
      const db = getFirestore();
      const userRef = doc(db, 'users', currentUserId);
      if (type === 'FRAME') {
        await updateDoc(userRef, { avatarFrameId: null });
      } else if (type === 'AURA') {
        await updateDoc(userRef, { avatarAuraId: null });
      } else {
        await updateDoc(userRef, { avatarAccessoryId: null });
      }
      setFeedback({ type: 'success', message: "Cosmétique retiré." });
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  const { getModuleStatus } = useModuleRegistry();
  const avatarModuleStatus = getModuleStatus('avatar_shop');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm transition-opacity duration-200" role="dialog">
      <div className="w-full max-w-md sm:max-w-xl bg-[#FDFBF7] text-gray-800 rounded-t-[2.5rem] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[92vh] border border-[#E8DFD1]">
        
        {/* Header */}
        <div className="p-4 border-b border-[#E8DFD1] bg-white flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#3D2A1D] font-serif">Boutique Premium</h2>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Cosmétiques & Avatars</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 font-black text-xs shadow-inner">
              <Coins className="w-3.5 h-3.5" />
              <span>{tokenBalance}</span>
            </div>
            <button onClick={onClose} className="p-2 rounded-full text-gray-400 hover:bg-black/5 active:scale-90 transition-all"><X className="w-6 h-6" /></button>
          </div>
        </div>

        {/* Bannières de Statut de Gouvernance */}
        {avatarModuleStatus === 'MAINTENANCE' && (
          <div className="p-3 bg-amber-500/15 border-b border-amber-500/30 text-amber-900 text-xs font-bold flex items-center gap-2 shrink-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
            <span>🔧 Boutique en Maintenance : L'accès et les achats d'avatars sont temporairement suspendus.</span>
          </div>
        )}
        {avatarModuleStatus === 'COMING_SOON' && (
          <div className="p-3 bg-sky-500/15 border-b border-sky-500/30 text-sky-900 text-xs font-bold flex items-center gap-2 shrink-0">
            <Sparkles className="w-4 h-4 shrink-0 text-sky-600" />
            <span>🚀 Bientôt disponible : Le catalogue d'avatars sera ouvert prochainement à l'ensemble des citoyens.</span>
          </div>
        )}
        {avatarModuleStatus === 'HIDDEN' && !isFounder && (
          <div className="p-3 bg-rose-500/15 border-b border-rose-500/30 text-rose-900 text-xs font-bold flex items-center gap-2 shrink-0">
            <Lock className="w-4 h-4 shrink-0 text-rose-600" />
            <span>👁️ Module masqué : La boutique d'avatars n'est actuellement pas disponible.</span>
          </div>
        )}

        {/* Navigation & Search */}
        <div className="px-4 pt-4 pb-2 space-y-4 bg-white border-b border-[#E8DFD1]">
          {/* Main Tabs */}
          <div className="flex p-1 bg-gray-100/80 rounded-2xl border border-gray-200 shadow-inner overflow-x-auto no-scrollbar">
            {(['AVATAR', 'FRAME', 'AURA', 'ACCESSORY'] as const).map(t => (
              <button 
                key={t}
                onClick={() => { setActiveType(t); setVisibleCount(PAGE_SIZE); }}
                className={`flex-1 py-2.5 px-3 rounded-xl transition-all font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap ${activeType === t ? 'bg-[#3D2A1D] text-amber-200 shadow-md' : 'text-gray-500 hover:text-gray-700'}`}
              >
                {t === 'AVATAR' ? <UserAvatar src="" size={14} /> : t === 'FRAME' ? <Eye className="w-3.5 h-3.5" /> : t === 'AURA' ? <Zap className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                <span>{t === 'AVATAR' ? 'Profils' : t === 'FRAME' ? 'Cadres' : t === 'AURA' ? 'Auras' : 'Accessoires'}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Rechercher une rareté, un thème..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-xs font-medium focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 transition-all outline-none"
            />
          </div>

          {/* Rarity & Sort Row */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1">
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setRarityFilter('all')}
                className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase transition-all ${rarityFilter === 'all' ? 'bg-amber-600 text-white shadow-sm' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}
              >
                Toutes
              </button>
              {(['COMMUN', 'RARE', 'EPIQUE', 'LEGENDAIRE'] as const).map(r => (
                <button 
                  key={r}
                  onClick={() => setRarityFilter(r)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase whitespace-nowrap transition-all ${rarityFilter === r ? RARITY_CONFIG[r].bg + ' ' + RARITY_CONFIG[r].color + ' border-2 ' + RARITY_CONFIG[r].border : 'bg-gray-100 text-gray-500 border border-gray-200'}`}
                >
                  {RARITY_CONFIG[r].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Catalog Grid */}
        <div 
          className="p-4 overflow-y-auto flex-1 bg-[#FAF9F6] no-scrollbar" 
          onScroll={handleScroll}
          ref={gridContainerRef}
        >
          {loading ? (
            <div className="grid grid-cols-3 gap-3">
              {[...Array(9)].map((_, i) => (
                <div key={i} className="aspect-square bg-gray-200/60 rounded-[2rem] animate-pulse" />
              ))}
            </div>
          ) : pagedCatalog.length === 0 ? (
            <div className="text-center py-24 text-gray-400">
              <Filter className="w-12 h-12 mx-auto mb-4 opacity-10" />
              <p className="text-xs font-bold uppercase tracking-widest">Aucun trésor trouvé</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:gap-5">
              {pagedCatalog.map((item) => {
                const isOwned = ownedAvatarIds.includes(item.id);
                const isEquipped = 
                  item.type === 'FRAME' ? currentFrameId === item.id : 
                  item.type === 'AURA' ? currentAuraId === item.id : 
                  item.type === 'ACCESSORY' ? currentAccessoryId === item.id : false;
                const r = RARITY_CONFIG[item.rarity];
                const isLimited = !!item.edition?.maxQuantity;
                const isSoldOut = isLimited && (item.edition?.soldCount || 0) >= (item.edition?.maxQuantity || 0);

                return (
                  <button
                    key={item.id}
                    onClick={() => { setSelectedItem(item); setShowConfirmBuy(false); setFeedback(null); }}
                    className={`relative group flex flex-col items-center p-2.5 rounded-[2rem] border-2 transition-all text-center bg-white shadow-xs hover:shadow-xl hover:-translate-y-1 active:scale-95 ${
                      isEquipped ? 'border-emerald-500 ring-2 ring-emerald-500/20' : isOwned ? 'border-blue-200' : 'border-[#E8DFD1] hover:border-amber-400'
                    } ${isSoldOut && !isOwned ? 'grayscale opacity-60' : ''}`}
                  >
                    {/* Badge Rarity / Limited */}
                    <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-10 flex gap-1">
                      {isLimited && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[7px] font-black uppercase shadow-sm">Limitée</span>
                      )}
                      {item.badge && !isOwned && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[7px] font-black uppercase shadow-sm">{item.badge}</span>
                      )}
                    </div>

                    <div className="w-full aspect-square rounded-[1.5rem] overflow-hidden bg-gray-50 mb-2.5 border border-gray-100 flex items-center justify-center relative shadow-inner">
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
                        <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md">
                          <Check className="w-3.5 h-3.5 stroke-[4]" />
                        </div>
                      )}
                    </div>

                    <span className="text-[10px] font-black text-gray-800 line-clamp-1 mb-1 font-serif uppercase tracking-tighter">{item.name}</span>
                    
                    <div className={`text-[8px] font-black uppercase tracking-widest mb-1 ${r.color}`}>
                      {r.label}
                    </div>

                    <div className="text-[9px] font-black">
                      {isOwned ? (
                        <span className="text-blue-600">Acquis</span>
                      ) : isSoldOut ? (
                        <span className="text-rose-600">Épuisé</span>
                      ) : (
                        <span className="text-amber-700 flex items-center gap-0.5"><Coins className="w-2.5 h-2.5" /> {item.priceTokens}</span>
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
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-md p-3">
            <div className="w-full max-w-sm bg-white rounded-[2.5rem] p-6 shadow-2xl animate-in slide-in-from-bottom-8 duration-300 border border-amber-200/50">
              <div className="flex justify-between items-start mb-6">
                <div className={`px-3 py-1 rounded-full ${RARITY_CONFIG[selectedItem.rarity].bg} ${RARITY_CONFIG[selectedItem.rarity].color} text-[9px] font-black uppercase tracking-widest border ${RARITY_CONFIG[selectedItem.rarity].border}`}>
                  {RARITY_CONFIG[selectedItem.rarity].label}
                </div>
                <button onClick={() => setSelectedItem(null)} className="p-2 rounded-full hover:bg-gray-100 transition-colors"><X className="w-6 h-6 text-gray-400" /></button>
              </div>

              <div className="flex flex-col items-center text-center">
                <div className="w-40 h-40 rounded-[2.5rem] bg-gray-50 border-4 border-amber-500/10 p-2 mb-6 shadow-2xl relative">
                  <UserAvatar 
                    src={userAvatarUrl || 'https://api.dicebear.com/7.x/adventurer/svg?seed=Base'} 
                    frameId={selectedItem.type === 'FRAME' ? selectedItem.id : currentFrameId}
                    auraId={selectedItem.type === 'AURA' ? selectedItem.id : currentAuraId}
                    accessoryId={selectedItem.type === 'ACCESSORY' ? selectedItem.id : currentAccessoryId}
                    size={140}
                  />
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-[#3D2A1D] text-amber-200 text-[10px] font-black uppercase tracking-widest shadow-lg">Aperçu</div>
                </div>

                <h3 className="text-xl font-black text-gray-900 font-serif mb-1">{selectedItem.name}</h3>
                <p className="text-[11px] text-gray-500 font-medium mb-6 uppercase tracking-wider">{selectedItem.theme} • {selectedItem.type === 'AVATAR' ? 'Profil' : selectedItem.type === 'FRAME' ? 'Cadre Premium' : 'Aura Mystique'}</p>

                {selectedItem.edition && (
                  <div className="w-full mb-6 p-3 rounded-2xl bg-rose-50 border border-rose-100 text-rose-700">
                    <div className="flex justify-between text-[10px] font-black uppercase mb-1.5">
                      <span>Édition Limitée</span>
                      <span>{selectedItem.edition.soldCount} / {selectedItem.edition.maxQuantity} vendus</span>
                    </div>
                    <div className="w-full h-2 bg-rose-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-rose-600 transition-all duration-1000"
                        style={{ width: `${(selectedItem.edition.soldCount / selectedItem.edition.maxQuantity) * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                {(() => {
                  const isOwned = ownedAvatarIds.includes(selectedItem.id);
                  const isEquipped = 
                    selectedItem.type === 'FRAME' ? currentFrameId === selectedItem.id : 
                    selectedItem.type === 'AURA' ? currentAuraId === selectedItem.id : 
                    selectedItem.type === 'ACCESSORY' ? currentAccessoryId === selectedItem.id : false;
                  const canAfford = tokenBalance >= selectedItem.priceTokens;
                  const isSoldOut = selectedItem.edition && (selectedItem.edition.soldCount || 0) >= (selectedItem.edition.maxQuantity || 0);

                  if (isOwned) return (
                    <div className="w-full space-y-3">
                      {isEquipped ? (
                        <button 
                          onClick={() => handleRemoveCosmetic(selectedItem.type as any)}
                          className="w-full py-4 rounded-[1.5rem] bg-gray-100 text-gray-700 font-black text-sm uppercase tracking-widest hover:bg-gray-200"
                        >
                          Retirer
                        </button>
                      ) : (
                        <button 
                          onClick={() => handleEquip(selectedItem)}
                          className="w-full py-4 rounded-[1.5rem] bg-emerald-600 text-white font-black text-sm uppercase tracking-widest shadow-lg hover:bg-emerald-700"
                        >
                          Équiper
                        </button>
                      )}
                    </div>
                  );
                  
                  if (isSoldOut) return <div className="w-full py-4 rounded-[1.5rem] bg-gray-100 text-gray-400 font-black text-sm uppercase">Épuisé</div>;

                  if (!canAfford) return (
                    <div className="w-full space-y-3">
                      <div className="p-3.5 rounded-2xl bg-amber-50 text-amber-900 text-[11px] font-bold border border-amber-100">Il vous manque {selectedItem.priceTokens - tokenBalance} jetons pour ce trésor.</div>
                      <button disabled className="w-full py-4 rounded-[1.5rem] bg-gray-200 text-gray-400 font-black text-sm uppercase">Solde insuffisant</button>
                    </div>
                  );

                  return !showConfirmBuy ? (
                    <button onClick={() => setShowConfirmBuy(true)} className="w-full py-4 rounded-[1.5rem] bg-[#3D2A1D] text-amber-200 font-black text-sm uppercase tracking-widest shadow-2xl hover:scale-105 transition-all">Débloquer pour 🪙 {selectedItem.priceTokens}</button>
                  ) : (
                    <div className="w-full space-y-3 animate-in fade-in zoom-in-95">
                      <p className="text-xs font-black uppercase text-amber-800">Confirmer cet achat ?</p>
                      <div className="flex gap-3">
                        <button onClick={() => handlePurchase(selectedItem)} disabled={purchasing} className="flex-1 py-4 rounded-[1.5rem] bg-amber-600 text-white font-black text-sm uppercase tracking-widest disabled:opacity-50 shadow-lg">
                          {purchasing ? <RefreshCw className="w-5 h-5 animate-spin mx-auto" /> : 'Acheter'}
                        </button>
                        <button onClick={() => setShowConfirmBuy(false)} className="px-6 py-4 rounded-[1.5rem] bg-gray-100 text-gray-700 font-black text-sm uppercase">Non</button>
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
