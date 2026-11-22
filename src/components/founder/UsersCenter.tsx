import React, { useState, useEffect } from 'react';
import { Users, Search, ShieldCheck, AlertTriangle, UserX, UserCheck, Award, X, RefreshCw, Database, Clock, Crown, Trash2, Coins, Sparkles, Wrench, ShoppingBag, Tag } from 'lucide-react';
import { db, auth } from '../../config/firebase';
import { collection, onSnapshot, doc, updateDoc, query, orderBy, limit } from 'firebase/firestore';
import { AdminManagementService } from '../../services/founder/adminManagementService';
import { FOUNDER_EMAIL, isSupremeFounder, useSupremeFounderClaim } from '../../config/founder';
import { GrantAvatarTokensModal } from './GrantAvatarTokensModal';
import { TokenPricingManagerPanel } from './TokenPricingManagerPanel';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ModuleStatus } from '../../types/moduleRegistry';

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  city: string;
  trustScore: number;
  role: 'USER' | 'SENTINEL' | 'DRIVER' | 'PRO' | 'MODERATOR' | 'ADMIN' | 'FOUNDER';
  displayRole?: 'COFOUNDER' | 'ADMIN' | string;
  status: 'ACTIVE' | 'SUSPENDED';
  contributionsCount: number;
  photoURL?: string;
  createdAt?: string;
  updatedAt?: string;
  isRealDoc?: boolean;
}

interface UsersCenterProps {
  triggerQuickAction: (msg: string) => void;
}

const FALLBACK_MOCK_USERS: PlatformUser[] = [
  { id: 'usr_01', name: 'Moussa Diop', email: 'moussa.diop', city: 'Yopougon', trustScore: 94, role: 'SENTINEL', status: 'ACTIVE', contributionsCount: 42, isRealDoc: false },
  { id: 'usr_02', name: 'Awa Koné', email: 'awa.kone', city: 'Cocody', trustScore: 98, role: 'MODERATOR', status: 'ACTIVE', contributionsCount: 89, isRealDoc: false },
  { id: 'usr_03', name: 'Koffi Mensah', email: 'koffi.mensah', city: 'Marcory', trustScore: 78, role: 'USER', status: 'ACTIVE', contributionsCount: 12, isRealDoc: false },
  { id: 'usr_04', name: 'Fatou Bamba', email: 'fatou.bamba', city: 'Abidjan', trustScore: 99, role: 'ADMIN', status: 'ACTIVE', contributionsCount: 156, isRealDoc: false },
  { id: 'usr_05', name: 'Jean-Marc Kouassi', email: 'jm.kouassi', city: 'Plateau', trustScore: 45, role: 'USER', status: 'SUSPENDED', contributionsCount: 3, isRealDoc: false }
];

export const UsersCenter: React.FC<UsersCenterProps> = ({ triggerQuickAction }) => {
  const { getModuleStatus, setModuleStatus } = useModuleRegistry();
  const avatarModuleStatus = getModuleStatus('avatar_shop');
  const satchelModuleStatus = getModuleStatus('cosmetic_token_satchel');
  const isStrictSupremeFounder = useSupremeFounderClaim();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [usersList, setUsersList] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [selectedUserTrustScore, setSelectedUserTrustScore] = useState<number | null>(null);
  const [showGrantTokensModal, setShowGrantTokensModal] = useState<boolean>(false);
  const [showTokenPricingManager, setShowTokenPricingManager] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedUser?.id) {
      setSelectedUserTrustScore(null);
      return;
    }
    let cancelled = false;
    setSelectedUserTrustScore(null);

    const loadUserTrust = async () => {
      try {
        const token = await auth?.currentUser?.getIdToken();
        const res = await fetch(`/api/admin/trust/${encodeURIComponent(selectedUser.id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setSelectedUserTrustScore(typeof data?.score === 'number' ? data.score : null);
            return;
          }
        }
      } catch {
        // Fallback silencieux
      }
      if (!cancelled) {
        setSelectedUserTrustScore(null);
      }
    };

    loadUserTrust();
    return () => {
      cancelled = true;
    };
  }, [selectedUser?.id]);

  // Synchronisation temps réel Firestore avec la collection /users
  useEffect(() => {
    if (!db) {
      setUsersList(FALLBACK_MOCK_USERS);
      setLoading(false);
      return;
    }

    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, limit(200));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const fetchedUsers: PlatformUser[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const email = (data.email || '').toLowerCase().trim();
              // Le fondateur suprême unique n'apparaît jamais dans la liste des utilisateurs
              if (isSupremeFounder(email)) {
                return;
              }

              fetchedUsers.push({
                id: docSnap.id,
                name: data.displayName || data.name || data.fullName || 'Citoyen AfriSOS',
                email: data.email || 'Non renseigné',
                city: data.city || data.location?.city || 'Abidjan',
                trustScore: typeof data.trustScore === 'number' ? data.trustScore : 90,
                role: (data.role || (data.isAdmin ? 'ADMIN' : data.isFounder ? 'FOUNDER' : 'USER')).toUpperCase() as any,
                displayRole: data.displayRole,
                status: data.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
                contributionsCount: data.contributions || data.contributionsCount || data.contributionsTotal || 0,
                photoURL: data.photoURL || data.avatar,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
                isRealDoc: true
              });
            });
            setUsersList(fetchedUsers);
            setIsLiveConnected(true);
          } else {
            // Aucun utilisateur en base : repli sur les comptes modèles
            setUsersList(FALLBACK_MOCK_USERS);
            setIsLiveConnected(false);
          }
          setLoading(false);
        },
        (error) => {
          console.warn('[UsersCenter] Erreur écoute temps réel Firestore /users:', error?.message || error);
          setUsersList(FALLBACK_MOCK_USERS);
          setIsLiveConnected(false);
          setLoading(false);
        }
      );

      return () => unsubscribe();
    } catch (err: any) {
      console.warn('[UsersCenter] Initialisation écoute échouée:', err);
      setUsersList(FALLBACK_MOCK_USERS);
      setLoading(false);
    }
  }, []);

  // Modification réelle dans Firestore
  const toggleUserStatus = async (user: PlatformUser) => {
    const nextStatus: 'ACTIVE' | 'SUSPENDED' = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const actionLabel = nextStatus === 'SUSPENDED' ? 'suspendu' : 'réactivé';

    // 1. Optimistic update local
    setUsersList((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u))
    );

    if (selectedUser?.id === user.id) {
      setSelectedUser((prev) => (prev ? { ...prev, status: nextStatus } : null));
    }

    // 2. Écriture réelle Firestore
    if (db && user.isRealDoc) {
      try {
        const userDocRef = doc(db, 'users', user.id);
        await updateDoc(userDocRef, {
          status: nextStatus,
          updatedAt: new Date().toISOString()
        });
        triggerQuickAction(`Compte ${user.name} ${actionLabel} avec succès dans Firestore.`);
      } catch (err: any) {
        console.error('[UsersCenter] Erreur mise à jour Firestore:', err);
        // Rollback on failure
        setUsersList((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, status: user.status } : u))
        );
        triggerQuickAction(`Échec mise à jour Firestore : ${err?.message || err}`);
      }
    } else {
      triggerQuickAction(`Compte test ${user.name} ${actionLabel} (mode local).`);
    }
  };

  // Révocation directe des privilèges administratifs ou cofondateur
  const handleRevokeUserRights = async (user: PlatformUser) => {
    try {
      await AdminManagementService.revokeAdminRights(
        { id: 'usr_founder', name: 'Fondateur Suprême', email: FOUNDER_EMAIL, isFounder: true },
        user.id,
        user.email
      );
      triggerQuickAction(`🚫 Privilèges révoqués pour ${user.name}. Rétrogradé au statut de citoyen standard.`);
      setSelectedUser(null);
    } catch (err: any) {
      triggerQuickAction(`Erreur révocation : ${err?.message || err}`);
    }
  };

  // Nomination directe au titre de Cofondateur
  const handlePromoteCofounder = async (user: PlatformUser) => {
    try {
      const allPerms = {
        'users.read': true,
        'moderation.manage': true,
        'sentinels.manage': true,
        'support.manage': true,
        'alerts.manage': true,
        'broadcast.manage': true,
        'deployment.manage': true,
        'business.manage': true,
        'intelligence.manage': true
      };
      await AdminManagementService.promoteUserToAdmin(
        { id: 'usr_founder', name: 'Fondateur Suprême', email: FOUNDER_EMAIL, isFounder: true },
        { id: user.id, name: user.name, email: user.email, city: user.city },
        allPerms,
        'COFOUNDER'
      );
      triggerQuickAction(`👑 ${user.name} a été nommé Cofondateur avec pleins privilèges.`);
      setSelectedUser(null);
    } catch (err: any) {
      triggerQuickAction(`Erreur nomination : ${err?.message || err}`);
    }
  };

  const filtered = usersList.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white">
      
      {/* 1. EN-TÊTE SOUVERAIN DE L'ANNUAIRE CITOYEN */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Users className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 4 · ÉCOSYSTÈME & UTILISATEURS
                </span>
                <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-extrabold flex items-center gap-1.5 ${
                  isLiveConnected 
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' 
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${isLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  {isLiveConnected ? 'FIRESTORE CONNECTÉ' : 'MODE RÉSILIENT'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Annuaire & Contrôle des Utilisateurs
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Supervision des comptes citoyens, attribution des privilèges et sanctions de sécurité persistantes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher nom, email ou ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              />
            </div>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* BANNIÈRE GOUVERNANCE AVATARS, SACOCHE & OCTROI DE JETONS */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#FFFDF9] dark:bg-[#0A0D14] border border-[#D4AF37]/40 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#9A7B1C] dark:text-[#D4AF37] shrink-0">
              <Coins className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black text-[#9A7B1C] dark:text-[#D4AF37] font-mono uppercase tracking-wider">
                  Module Avatars & Sacoche de Jetons
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-black ${
                  avatarModuleStatus === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' :
                  avatarModuleStatus === 'MAINTENANCE' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30' :
                  avatarModuleStatus === 'COMING_SOON' ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30' :
                  'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                }`}>
                  BOUTIQUE : {avatarModuleStatus === 'ACTIVE' ? '🟢 DISPONIBLE' : avatarModuleStatus === 'MAINTENANCE' ? '🔧 MAINTENANCE' : avatarModuleStatus === 'COMING_SOON' ? '🚀 BIENTÔT' : '👁️ MASQUÉ'}
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-black ${
                  satchelModuleStatus === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' :
                  satchelModuleStatus === 'MAINTENANCE' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30' :
                  satchelModuleStatus === 'COMING_SOON' ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30' :
                  'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                }`}>
                  SACOCHE : {satchelModuleStatus === 'ACTIVE' ? '🟢 DISPONIBLE' : satchelModuleStatus === 'MAINTENANCE' ? '🔧 MAINTENANCE' : satchelModuleStatus === 'COMING_SOON' ? '🚀 BIENTÔT' : '👁️ MASQUÉ'}
                </span>
              </div>
              <p className="text-[11px] text-[#57524D] dark:text-gray-300 mt-0.5">
                Octroyez des jetons aux citoyens via la recherche par Nom ou adresse Gmail, et gérez le statut de la boutique et de la sacoche.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {isStrictSupremeFounder && (
              <button
                type="button"
                onClick={() => setShowTokenPricingManager(!showTokenPricingManager)}
                className={`px-3.5 py-2.5 rounded-2xl font-extrabold text-xs transition-all shadow-xs active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 border ${
                  showTokenPricingManager
                    ? 'bg-rose-500 text-white border-rose-600'
                    : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#1A1816] dark:text-white border-[#D4AF37]/50 hover:bg-[#D4AF37]/15'
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{showTokenPricingManager ? 'Fermer Tarifs & Offres' : 'Tarifs & Offres Spéciales'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowGrantTokensModal(true)}
              className="px-4 py-2.5 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <Coins className="w-4 h-4" />
              <span>Octroyer des Jetons</span>
            </button>
          </div>
        </div>

        {/* Contrôle Souverain de statut : Boutique d'Avatars & Sacoche de Jetons */}
        <div className="pt-2.5 border-t border-[#E5E0D5] dark:border-gray-800 grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-xs font-mono">
          <div className="flex items-center justify-between gap-2 flex-wrap p-2 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900/70 border border-[#E5E0D5] dark:border-gray-800">
            <span className="text-[#1A1816] dark:text-gray-300 font-bold text-[11px] flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-[#9A7B1C] dark:text-[#D4AF37]" />
              Boutique d'Avatars :
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { status: 'ACTIVE' as ModuleStatus, label: '🟢 Dispo' },
                { status: 'MAINTENANCE' as ModuleStatus, label: '🔧 Maint.' },
                { status: 'COMING_SOON' as ModuleStatus, label: '🚀 Bientôt' },
                { status: 'HIDDEN' as ModuleStatus, label: '👁️ Masqué' }
              ].map((st) => (
                <button
                  key={st.status}
                  type="button"
                  onClick={async () => {
                    await setModuleStatus('avatar_shop', st.status);
                    triggerQuickAction(`Statut Boutique d'Avatars : ${st.label}`);
                  }}
                  className={`px-2 py-1 rounded-xl text-[10px] font-extrabold transition-all cursor-pointer ${
                    avatarModuleStatus === st.status
                      ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                      : 'bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap p-2 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900/70 border border-[#E5E0D5] dark:border-gray-800">
            <span className="text-[#1A1816] dark:text-gray-300 font-bold text-[11px] flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[#9A7B1C] dark:text-[#D4AF37]" />
              Sacoche de Jetons :
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { status: 'ACTIVE' as ModuleStatus, label: '🟢 Dispo' },
                { status: 'MAINTENANCE' as ModuleStatus, label: '🔧 Maint.' },
                { status: 'COMING_SOON' as ModuleStatus, label: '🚀 Bientôt' },
                { status: 'HIDDEN' as ModuleStatus, label: '👁️ Masqué' }
              ].map((st) => (
                <button
                  key={st.status}
                  type="button"
                  onClick={async () => {
                    await setModuleStatus('cosmetic_token_satchel', st.status);
                    triggerQuickAction(`Statut Sacoche de Jetons : ${st.label}`);
                  }}
                  className={`px-2 py-1 rounded-xl text-[10px] font-extrabold transition-all cursor-pointer ${
                    satchelModuleStatus === st.status
                      ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                      : 'bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Panneau de Tarification & Offres Spéciales (Strictement réservé au Fondateur Suprême) */}
        {isStrictSupremeFounder && showTokenPricingManager && (
          <div className="pt-3 border-t border-[#D4AF37]/30">
            <TokenPricingManagerPanel onNotify={triggerQuickAction} />
          </div>
        )}
      </div>

      {/* 2. FILTRES */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-extrabold uppercase">Rôles :</span>
          {['ALL', 'FOUNDER', 'ADMIN', 'MODERATOR', 'SENTINEL', 'USER'].map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                roleFilter === r
                  ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                  : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
              }`}
            >
              {r === 'ALL' ? 'Tous' : r}
            </button>
          ))}

          <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-extrabold uppercase ml-3">Statut :</span>
          {['ALL', 'ACTIVE', 'SUSPENDED'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                statusFilter === s
                  ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                  : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
              }`}
            >
              {s === 'ALL' ? 'Tous' : s === 'ACTIVE' ? 'Actifs' : 'Suspendus'}
            </button>
          ))}
        </div>
      </div>

      {/* Users List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#6B6661] dark:text-gray-400 font-mono">
            Chargement des utilisateurs Firestore...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#6B6661] dark:text-gray-400 font-mono space-y-1">
            <Users className="w-6 h-6 mx-auto text-[#D4AF37] opacity-60" />
            <p className="font-bold text-[#171513] dark:text-white">Aucun utilisateur trouvé</p>
            <p>Essayez de modifier vos critères de recherche ou vos filtres.</p>
          </div>
        ) : (
          filtered.map((u) => (
            <div 
              key={u.id}
              onClick={() => setSelectedUser(u)}
              className={`p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border transition-all cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs ${
                u.status === 'SUSPENDED' 
                  ? 'border-red-500/50 bg-red-50/70 dark:bg-red-950/10' 
                  : 'border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 flex items-center justify-center font-bold text-xs text-[#D4AF37] overflow-hidden shrink-0">
                  {u.photoURL ? (
                    <img src={u.photoURL} alt={u.name} className="w-full h-full object-cover" />
                  ) : (
                    u.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-xs text-[#171513] dark:text-white">{u.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${
                      u.role === 'FOUNDER' ? 'bg-[#D4AF37] text-black font-black' :
                      (u.role === 'ADMIN' && u.displayRole === 'COFOUNDER') ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-black border border-amber-300 shadow-xs' :
                      u.role === 'ADMIN' ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30' :
                      u.role === 'MODERATOR' ? 'bg-[#D4AF37]/20 text-[#A98720] dark:text-[#D4AF37] border border-[#D4AF37]/40' :
                      u.role === 'SENTINEL' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' :
                      'bg-[#FAF7F0] dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-700'
                    }`}>
                      {u.role === 'ADMIN' && u.displayRole === 'COFOUNDER' ? '👑 Cofondateur' : u.role}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase font-bold ${
                      u.status === 'ACTIVE' 
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' 
                        : 'bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30'
                    }`}>
                      {u.status === 'ACTIVE' ? 'Actif' : 'Suspendu'}
                    </span>
                    {u.isRealDoc && (
                      <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                        Firestore
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono block pt-0.5">
                    {u.email} • 📍 {u.city} • Indice de confiance : <strong className="text-emerald-600 dark:text-emerald-400">{u.trustScore}%</strong> ({u.contributionsCount} contributions)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end shrink-0" onClick={(e) => e.stopPropagation()}>
                {/* Révocation directe si admin ou cofondateur et pas le fondateur suprême */}
                {(u.role === 'ADMIN' || u.displayRole === 'COFOUNDER' || (u.role as string) === 'FOUNDER') && !isSupremeFounder(u.email) && (
                  <button
                    onClick={() => handleRevokeUserRights(u)}
                    className="px-2.5 py-1.5 rounded-xl font-mono text-xs font-bold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 transition-all cursor-pointer flex items-center gap-1"
                    title="Révoquer tous les privilèges administratifs et rétablir le statut Citoyen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Révoquer</span>
                  </button>
                )}

                {/* Promotion directe si citoyen standard */}
                {u.role !== 'ADMIN' && u.displayRole !== 'COFOUNDER' && (u.role as string) !== 'FOUNDER' && !isSupremeFounder(u.email) && (
                  <button
                    onClick={() => handlePromoteCofounder(u)}
                    className="px-2.5 py-1.5 rounded-xl font-mono text-xs font-bold bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 hover:brightness-110 transition-all cursor-pointer flex items-center gap-1 shadow-xs"
                    title="Nommer directement Cofondateur"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>👑 Cofondateur</span>
                  </button>
                )}

                <button
                  onClick={() => toggleUserStatus(u)}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
                    u.status === 'ACTIVE' 
                      ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30' 
                      : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {u.status === 'ACTIVE' ? 'Suspendre' : 'Réactiver'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <button
              onClick={() => setSelectedUser(null)}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-black text-base overflow-hidden shrink-0">
                {selectedUser.photoURL ? (
                  <img src={selectedUser.photoURL} alt={selectedUser.name} className="w-full h-full object-cover" />
                ) : (
                  selectedUser.name.substring(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <h4 className="text-base font-black text-[#171513] dark:text-white font-serif">{selectedUser.name}</h4>
                <p className="text-xs text-[#A98720] dark:text-[#D4AF37] font-mono">{selectedUser.email}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono bg-[#FAF7F0] dark:bg-black/50 p-3 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300">
              <div className="flex justify-between py-1 border-b border-[#E5E0D5] dark:border-gray-800/80">
                <span className="text-[#6B6661] dark:text-gray-400">ID Document :</span>
                <span className="text-[#171513] dark:text-white font-bold">{selectedUser.id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#E5E0D5] dark:border-gray-800/80">
                <span className="text-[#6B6661] dark:text-gray-400">Rôle RBAC :</span>
                <span className="text-[#171513] dark:text-white font-bold">
                  {selectedUser.displayRole === 'COFOUNDER' ? '👑 Cofondateur' : selectedUser.role}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#E5E0D5] dark:border-gray-800/80">
                <span className="text-[#6B6661] dark:text-gray-400">Ville :</span>
                <span className="text-[#171513] dark:text-white font-bold">{selectedUser.city}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#E5E0D5] dark:border-gray-800/80">
                <span className="text-[#6B6661] dark:text-gray-400">Score de Confiance :</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">{selectedUser.trustScore}%</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#E5E0D5] dark:border-gray-800/80">
                <span className="text-[#6B6661] dark:text-gray-400">Indice de fiabilité :</span>
                <span data-testid="founder-user-reliability-index" className="text-[#171513] dark:text-white font-bold">
                  {selectedUserTrustScore !== null ? `${selectedUserTrustScore}/100` : 'Pas encore calculé'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#6B6661] dark:text-gray-400">Contributions Totales :</span>
                <span className="text-[#171513] dark:text-white font-bold">{selectedUser.contributionsCount} signalements</span>
              </div>
            </div>

            {/* Actions de nomination / révocation */}
            <div className="space-y-2 pt-1">
              {(selectedUser.role === 'ADMIN' || selectedUser.displayRole === 'COFOUNDER' || (selectedUser.role as string) === 'FOUNDER') && !isSupremeFounder(selectedUser.email) ? (
                <button
                  onClick={() => handleRevokeUserRights(selectedUser)}
                  className="w-full py-2.5 rounded-xl font-bold text-xs cursor-pointer transition-all bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2 shadow-sm"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Révoquer immédiatement les privilèges (Statut Citoyen)</span>
                </button>
              ) : !isSupremeFounder(selectedUser.email) ? (
                <button
                  onClick={() => handlePromoteCofounder(selectedUser)}
                  className="w-full py-2.5 rounded-xl font-black text-xs cursor-pointer transition-all bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-stone-950 flex items-center justify-center gap-2 shadow-md"
                >
                  <Crown className="w-4 h-4" />
                  <span>Nommer Cofondateur (Pleins Pouvoirs)</span>
                </button>
              ) : null}

              <button
                onClick={() => {
                  toggleUserStatus(selectedUser);
                  setSelectedUser(null);
                }}
                className={`w-full py-2.5 rounded-xl font-bold text-xs cursor-pointer transition-all ${
                  selectedUser.status === 'ACTIVE'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
              >
                {selectedUser.status === 'ACTIVE' ? 'Suspendre l\'accès au réseau (Firestore)' : 'Restaurer l\'accès (Firestore)'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
