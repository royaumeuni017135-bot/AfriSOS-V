import React, { useState, useEffect } from 'react';
import { 
  X, Coins, ShoppingBag, Sparkles, RefreshCw, CheckCircle, 
  AlertTriangle, ArrowRight, ShieldCheck, Wallet, Plus
} from 'lucide-react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';

interface CosmeticTokenSatchelModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  availableXofBalance: number;
  onOpenRecharge?: () => void;
}

interface TokenPack {
  id: string;
  tokens: number;
  priceXof: number;
  label: string;
  badge?: string;
  popular?: boolean;
}

const TOKEN_PACKS: TokenPack[] = [
  { id: 'pack_100', tokens: 100, priceXof: 500, label: 'Sacoche Citoyenne', badge: 'Découverte' },
  { id: 'pack_300', tokens: 300, priceXof: 1200, label: 'Sacoche Avancée', badge: '-20%', popular: true },
  { id: 'pack_750', tokens: 750, priceXof: 2500, label: 'Sacoche Épique', badge: '-33%' },
  { id: 'pack_2000', tokens: 2000, priceXof: 5000, label: 'Coffre Souverain', badge: '-50% Super Prix' },
];

export const CosmeticTokenSatchelModal: React.FC<CosmeticTokenSatchelModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  availableXofBalance,
  onOpenRecharge
}) => {
  const [tokenBalance, setTokenBalance] = useState<number>(0);
  const [selectedPack, setSelectedPack] = useState<TokenPack>(TOKEN_PACKS[1]); // Default 300 jetons
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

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
        onSnapshot(fallbackRef, (fallbackSnap) => {
          setTokenBalance(fallbackSnap.exists() ? (fallbackSnap.data()?.balance ?? 0) : 0);
        }, (fallbackErr) => {
          console.warn('[CosmeticTokenSatchelModal] Fallback token balance notice:', fallbackErr?.message || fallbackErr);
        });
      }
    }, (err) => {
      console.warn('[CosmeticTokenSatchelModal] Token balance notice:', err?.message || err);
    });

    return () => unsub();
  }, [isOpen, currentUserId]);

  if (!isOpen) return null;

  const handleBuyPack = async () => {
    if (!selectedPack) return;
    setFeedback(null);

    if (availableXofBalance < selectedPack.priceXof) {
      setFeedback({
        type: 'error',
        message: `Solde de crédit AfriSOS insuffisant (${availableXofBalance.toLocaleString('fr-FR')} XOF disponible). Veuillez recharger votre portefeuille.`
      });
      return;
    }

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
          tokenAmount: selectedPack.tokens,
          priceXof: selectedPack.priceXof
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de la transaction");

      setFeedback({
        type: 'success',
        message: `Félicitations ! +${selectedPack.tokens} jetons crédités dans votre sacoche !`
      });
      if (typeof data.newTokenBalance === 'number') {
        setTokenBalance(data.newTokenBalance);
      }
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
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 animate-in fade-in select-none">
      <div className="w-full max-w-lg bg-[#0E0E0E] text-white rounded-t-[2.5rem] sm:rounded-3xl border-2 border-[#D4AF37]/50 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] font-sans">
        
        {/* HEADER DE LA SACOCHE */}
        <div className="p-4 sm:p-5 bg-[#141414] border-b border-[#2A2A2A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shadow-xs shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                  RESERVE DU CITOYEN
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black font-serif text-white tracking-wide">
                Sacoche à Jetons Cosmétiques
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* INDICATEURS DE SOLDE DYNAMIQUES */}
        <div className="p-4 bg-gradient-to-r from-[#141414] via-[#1A1813] to-[#141414] border-b border-[#2A2A2A] grid grid-cols-2 gap-2 shrink-0">
          {/* Solde Jetons */}
          <div className="p-3 rounded-2xl bg-black/60 border border-[#D4AF37]/35 flex flex-col justify-between">
            <span className="text-[9px] font-mono font-extrabold uppercase text-[#D4AF37] flex items-center gap-1">
              <Coins className="w-3 h-3" /> Solde Sacoche
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-serif font-black text-[#D4AF37]">
                {tokenBalance.toLocaleString('fr-FR')}
              </span>
              <span className="text-[10px] font-mono font-bold text-gray-400">Jetons</span>
            </div>
          </div>

          {/* Solde Wallet XOF */}
          <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 flex flex-col justify-between">
            <span className="text-[9px] font-mono font-extrabold uppercase text-gray-400 flex items-center gap-1">
              <Wallet className="w-3 h-3 text-[#D4AF37]" /> Crédit AfriSOS
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-serif font-black text-white">
                {availableXofBalance.toLocaleString('fr-FR')}
              </span>
              <span className="text-[10px] font-mono font-bold text-gray-400">XOF</span>
            </div>
          </div>
        </div>

        {/* AVIS FEEDBACK */}
        {feedback && (
          <div className={`mx-4 mt-3 p-3.5 rounded-2xl text-xs flex items-start gap-2.5 ${
            feedback.type === 'success' 
              ? 'bg-emerald-950/80 text-emerald-200 border border-emerald-500/40' 
              : 'bg-rose-950/80 text-rose-200 border border-rose-500/40'
          }`}>
            {feedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 text-[11px] font-medium leading-relaxed">{feedback.message}</div>
          </div>
        )}

        {/* CORPS DE LA SACOCHE : SÉLECTION DES PACKS */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3 no-scrollbar">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-gray-300 font-serif tracking-wider">
              Choisissez votre pack de jetons :
            </span>
            <span className="text-[10px] text-gray-500 font-mono">Conversion Instantanée</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {TOKEN_PACKS.map((pack) => {
              const isSelected = selectedPack.id === pack.id;
              const canAfford = availableXofBalance >= pack.priceXof;

              return (
                <div
                  key={pack.id}
                  onClick={() => setSelectedPack(pack)}
                  className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer relative flex flex-col justify-between ${
                    isSelected
                      ? 'bg-gradient-to-br from-[#1E1B13] to-[#0F0E0B] border-[#D4AF37] shadow-xl ring-2 ring-[#D4AF37]/30 scale-[1.01]'
                      : 'bg-[#141414] border-gray-800 hover:border-gray-700 hover:bg-[#181818]'
                  }`}
                >
                  {/* Badge */}
                  {pack.badge && (
                    <span className={`absolute -top-2 right-3 px-2 py-0.5 rounded-full text-[8px] font-black uppercase font-mono shadow ${
                      pack.popular
                        ? 'bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black'
                        : 'bg-gray-800 text-[#D4AF37] border border-[#D4AF37]/30'
                    }`}>
                      {pack.badge}
                    </span>
                  )}

                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <Coins className="w-4 h-4 text-[#D4AF37]" />
                      <span className="text-lg font-serif font-black text-white">{pack.tokens}</span>
                      <span className="text-xs text-gray-400 font-mono">Jetons</span>
                    </div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block">
                      {pack.label}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-gray-800/80 flex items-center justify-between">
                    <span className="text-sm font-black font-mono text-[#D4AF37]">
                      {pack.priceXof.toLocaleString('fr-FR')} XOF
                    </span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${
                      canAfford 
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                    }`}>
                      {canAfford ? 'Disponible' : 'Insuffisant'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RAPPEL UTILITÉ JETONS */}
          <div className="p-3.5 rounded-2xl bg-black/40 border border-gray-800/80 text-[10px] text-gray-400 space-y-1 leading-relaxed">
            <div className="font-bold text-[#D4AF37] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>À quoi servent les Jetons Cosmétiques ?</span>
            </div>
            <p>
              Les jetons de votre sacoche vous permettent de débloquer les avatars 3D d'élite, cadres de profil, auras vibrantes et insignes dans la <strong>Boutique Premium</strong>.
            </p>
          </div>
        </div>

        {/* PIED DE MODALE ET BOUTON D'ACTION */}
        <div className="p-4 bg-[#141414] border-t border-[#2A2A2A] space-y-2 shrink-0">
          {availableXofBalance < selectedPack.priceXof ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-bold text-center">
                Solde insuffisant ({selectedPack.priceXof - availableXofBalance} XOF manquant)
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
                  <span>Acheter {selectedPack.tokens} Jetons (🪙 {selectedPack.priceXof} XOF)</span>
                </>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
