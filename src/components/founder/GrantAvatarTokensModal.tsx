import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Search, 
  Coins, 
  UserCheck, 
  Sparkles, 
  Check, 
  RefreshCw, 
  Mail, 
  MapPin, 
  ShieldCheck,
  User
} from 'lucide-react';
import { db } from '../../config/firebase';
import { collection, query, limit, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { isSupremeFounder } from '../../config/founder';
import { grantAvatarTokensOnServer } from '../../services/walletService';

export interface UserForTokenGrant {
  id: string;
  name: string;
  email: string;
  city: string;
  photoURL?: string;
  role?: string;
}

interface GrantAvatarTokensModalProps {
  isOpen: boolean;
  onClose: () => void;
  founderEmail?: string;
  onSuccess?: (message: string) => void;
}

export const GrantAvatarTokensModal: React.FC<GrantAvatarTokensModalProps> = ({
  isOpen,
  onClose,
  founderEmail = 'SUPREME_FOUNDER',
  onSuccess
}) => {
  const [usersList, setUsersList] = useState<UserForTokenGrant[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUser, setSelectedUser] = useState<UserForTokenGrant | null>(null);
  const [tokenAmount, setTokenAmount] = useState<number>(50);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [userTokenBalances, setUserTokenBalances] = useState<Record<string, number>>({});

  // Charger les utilisateurs réels depuis Firestore /users
  useEffect(() => {
    if (!isOpen) return;

    if (!db) {
      setLoadingUsers(false);
      return;
    }

    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, limit(150));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const fetched: UserForTokenGrant[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const email = (data.email || '').toLowerCase().trim();
              if (isSupremeFounder(email)) return; // Exclure le Fondateur Suprême de la liste d'attribution

              fetched.push({
                id: docSnap.id,
                name: data.displayName || data.name || data.fullName || 'Citoyen AfriSOS',
                email: data.email || 'Sans email',
                city: data.city || data.location?.city || 'Abidjan',
                photoURL: data.photoURL || data.avatar,
                role: data.role || 'USER'
              });
            });
            setUsersList(fetched);
          }
          setLoadingUsers(false);
        },
        (err) => {
          console.warn('[GrantAvatarTokensModal] Erreur écoute users:', err);
          setLoadingUsers(false);
        }
      );

      return () => unsubscribe();
    } catch (err) {
      console.warn('[GrantAvatarTokensModal] Exception listener:', err);
      setLoadingUsers(false);
    }
  }, [isOpen]);

  // Écouter en temps réel le solde de jetons de l'utilisateur sélectionné
  useEffect(() => {
    if (!selectedUser || !db) return;

    const walletRef = doc(db, 'users', selectedUser.id, 'tokenWallet', 'main');
    const unsub = onSnapshot(walletRef, (snap) => {
      if (snap.exists()) {
        const bal = snap.data().balance ?? 0;
        setUserTokenBalances(prev => ({ ...prev, [selectedUser.id]: bal }));
      } else {
        setUserTokenBalances(prev => ({ ...prev, [selectedUser.id]: 0 }));
      }
    }, (err) => {
      console.warn('[GrantAvatarTokensModal] Token wallet listener notice:', err?.message || err);
    });

    return () => unsub();
  }, [selectedUser]);

  // Filtrage par Nom, Adresse Gmail ou Email
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return usersList;
    const q = searchQuery.toLowerCase().trim();
    return usersList.filter(u => 
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.city.toLowerCase().includes(q)
    );
  }, [usersList, searchQuery]);

  if (!isOpen) return null;

  const handleGrantTokens = async () => {
    if (!selectedUser) return;
    if (tokenAmount <= 0) {
      setFeedback({ type: 'error', message: 'Le montant de jetons doit être supérieur à 0.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await grantAvatarTokensOnServer(
        selectedUser.id,
        tokenAmount,
        `Attribution manuelle Fondateur à ${selectedUser.name} (${selectedUser.email})`
      );

      if (!res.success) {
        throw new Error(res.error || "Échec d'attribution des jetons.");
      }

      const msg = `🪙 ${tokenAmount} Jetons d'avatars crédités avec succès à ${selectedUser.name} (${selectedUser.email}) !`;
      setFeedback({ type: 'success', message: msg });
      if (onSuccess) onSuccess(msg);
    } catch (err: any) {
      console.error('[GrantAvatarTokensModal] Erreur octroi jetons:', err);
      setFeedback({ type: 'error', message: `Échec d'attribution : ${err?.message || err}` });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[600] flex items-center justify-center p-3 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFFFF] text-white light:text-[#171513] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 rounded-3xl p-4 sm:p-5 shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* En-tête Ligne Dorée */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#D4AF37] via-[#F3D982] to-[#D4AF37]" />

        {/* Header Modal */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-800 light:border-gray-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] font-mono flex items-center gap-1.5">
                Octroyer des Jetons Avatars
              </h3>
              <p className="text-[11px] text-gray-400 light:text-gray-600 font-bold">
                Sélectionnez un citoyen par Nom ou adresse Gmail
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 light:hover:bg-black/5 text-gray-400 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback Message */}
        {feedback && (
          <div className={`p-3 rounded-2xl text-xs font-bold my-2 flex items-center justify-between animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-500/20 text-emerald-300 light:text-emerald-900 border border-emerald-500/40'
              : 'bg-rose-500/20 text-rose-300 light:text-rose-900 border border-rose-500/40'
          }`}>
            <span>{feedback.message}</span>
            <button onClick={() => setFeedback(null)} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Barre de Recherche par Nom / Gmail */}
        <div className="py-3 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher par Nom, adresse Gmail ou ville..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-gray-900/90 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-xs text-white light:text-black placeholder-gray-500 focus:outline-none focus:border-[#D4AF37]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Utilisateur Sélectionné (Card) */}
        {selectedUser && (
          <div className="p-3 rounded-2xl bg-[#D4AF37]/10 light:bg-[#FFF9E6] border border-[#D4AF37]/50 mb-3 space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                {selectedUser.photoURL ? (
                  <img src={selectedUser.photoURL} alt={selectedUser.name} className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center text-[#D4AF37] font-black border border-[#D4AF37]">
                    <User className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h4 className="text-xs font-black truncate text-white light:text-black">{selectedUser.name}</h4>
                  <p className="text-[11px] text-gray-400 light:text-gray-700 flex items-center gap-1 truncate font-mono">
                    <Mail className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{selectedUser.email}</span>
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase font-mono text-gray-400 light:text-gray-600 block">Solde Actuel</span>
                <span className="text-xs font-mono font-black text-[#D4AF37] flex items-center gap-1 justify-end">
                  <Coins className="w-3.5 h-3.5" />
                  {userTokenBalances[selectedUser.id] ?? 0} Jetons
                </span>
              </div>
            </div>

            {/* Presets de Montant */}
            <div className="space-y-1.5 pt-1 border-t border-[#D4AF37]/20">
              <span className="text-[10px] uppercase font-mono text-gray-400 light:text-gray-600 block">Montant à octroyer</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[10, 25, 50, 100, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTokenAmount(amt)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-mono font-extrabold transition-all cursor-pointer ${
                      tokenAmount === amt
                        ? 'bg-[#D4AF37] text-black shadow-md scale-105'
                        : 'bg-black/40 light:bg-white text-gray-300 light:text-gray-800 border border-gray-700 light:border-gray-300 hover:border-[#D4AF37]'
                    }`}
                  >
                    +{amt}
                  </button>
                ))}

                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={tokenAmount}
                  onChange={(e) => setTokenAmount(Math.max(1, parseInt(e.target.value) || 0))}
                  className="w-20 px-2 py-1 rounded-xl bg-black/50 light:bg-white border border-gray-700 light:border-gray-300 text-xs font-mono font-bold text-center text-[#D4AF37]"
                />
              </div>
            </div>

            {/* Bouton de Validation */}
            <div className="pt-1 flex gap-2">
              <button
                type="button"
                onClick={handleGrantTokens}
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#E5BF47] transition-all shadow-lg active:scale-95 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Attribution en cours...</span>
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4" />
                    <span>Créditer +{tokenAmount} Jetons à {selectedUser.name.split(' ')[0]}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-3 py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 text-gray-300 light:text-gray-800 font-bold text-xs hover:bg-gray-700 transition-colors cursor-pointer"
              >
                Changer
              </button>
            </div>
          </div>
        )}

        {/* Liste des Utilisateurs */}
        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-[220px]">
          {loadingUsers ? (
            <div className="p-8 text-center text-xs text-gray-400 font-mono flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-[#D4AF37]" />
              <span>Chargement du registre citoyen...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-400 font-mono space-y-1">
              <p>Aucun citoyen trouvé pour "{searchQuery}".</p>
              <p className="text-[10px] text-gray-500">Essayez avec un identifiant citoyen direct (ex: identifiant-citoyen).</p>
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isSelected = selectedUser?.id === u.id;
              return (
                <div
                  key={u.id}
                  onClick={() => setSelectedUser(u)}
                  className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] ring-1 ring-[#D4AF37]'
                      : 'bg-gray-900/60 light:bg-gray-50 border-gray-800 light:border-gray-200 hover:bg-gray-800 light:hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {u.photoURL ? (
                      <img src={u.photoURL} alt={u.name} className="w-8 h-8 rounded-full object-cover shrink-0 border border-gray-700" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-gray-800 shrink-0 flex items-center justify-center text-gray-300 text-xs font-bold">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white light:text-black truncate">{u.name}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-gray-800 light:bg-gray-200 text-gray-300 light:text-gray-700 uppercase">
                          {u.role}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-gray-400 light:text-gray-600 truncate font-mono flex items-center gap-1">
                        <Mail className="w-3 h-3 text-[#D4AF37] shrink-0" />
                        <span className="truncate">{u.email}</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5">
                    <span className="text-[10px] text-gray-400 light:text-gray-500 font-mono hidden sm:inline">
                      {u.city}
                    </span>
                    <button
                      type="button"
                      className={`px-2.5 py-1 rounded-xl text-[10.5px] font-bold font-mono transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37] text-black font-black'
                          : 'bg-white/5 light:bg-black/5 text-[#D4AF37] hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30'
                      }`}
                    >
                      {isSelected ? 'Sélectionné' : 'Sélectionner'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-gray-800 light:border-gray-200 flex items-center justify-between text-[10px] font-mono text-gray-400 light:text-gray-500">
          <span>Total citoyens : {usersList.length}</span>
          <span>Système Souverain AfriSOS</span>
        </div>

      </div>
    </div>
  );
};
