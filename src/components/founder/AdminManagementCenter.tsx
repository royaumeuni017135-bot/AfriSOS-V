import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  UserPlus, 
  Search, 
  Lock, 
  Unlock, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Clock, 
  Settings, 
  UserCheck, 
  ChevronRight, 
  X,
  Sliders,
  Database,
  RefreshCw,
  Crown,
  User,
  Filter,
  Check
} from 'lucide-react';
import { 
  AdminManagementService, 
  AdminUser, 
  AdminAuditLog, 
  ADMIN_PERMISSION_DEFINITIONS, 
  AdminPermission,
  RegisteredUser,
  isSupremeFounder
} from '../../services/founder/adminManagementService';

interface AdminManagementCenterProps {
  currentUser: { id: string; name: string; email: string; isFounder: boolean };
  triggerQuickAction: (msg: string) => void;
}

export const AdminManagementCenter: React.FC<AdminManagementCenterProps> = ({ currentUser, triggerQuickAction }) => {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [audits, setAudits] = useState<AdminAuditLog[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [activeTab, setActiveTab] = useState<'registered' | 'admins' | 'audits'>('registered');
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  // Search & Filters for registered users
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'CITIZEN' | 'SENTINEL' | 'ADMIN' | 'COFOUNDER'>('ALL');

  // Promotion modal state
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [selectedTargetUser, setSelectedTargetUser] = useState<RegisteredUser | null>(null);
  const [modalUserSearch, setModalUserSearch] = useState('');
  const [targetName, setTargetName] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [targetCity, setTargetCity] = useState('Abidjan - Cocody');
  const [targetUserId, setTargetUserId] = useState('');
  const [targetDisplayRole, setTargetDisplayRole] = useState<'COFOUNDER' | 'ADMIN'>('COFOUNDER');
  const [selectedPermissions, setSelectedPermissions] = useState<Record<AdminPermission, boolean>>({
    'users.read': true,
    'moderation.manage': true,
    'sentinels.manage': true,
    'support.manage': true,
    'alerts.manage': true,
    'broadcast.manage': true,
    'deployment.manage': true,
    'business.manage': true,
    'intelligence.manage': true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Permission edit modal state
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [editPermissions, setEditPermissions] = useState<Record<AdminPermission, boolean>>({
    'users.read': true,
    'moderation.manage': true,
    'sentinels.manage': true,
    'support.manage': true,
    'alerts.manage': true,
    'broadcast.manage': false,
    'deployment.manage': false,
    'business.manage': false,
    'intelligence.manage': false
  });

  // Abonnement temps réel Firestore aux collections /adminPermissions, /adminAuditLogs et /users
  useEffect(() => {
    const unsubAdmins = AdminManagementService.subscribeAdmins((fetchedAdmins) => {
      setAdmins(fetchedAdmins);
      setIsLiveConnected(true);
      setLoading(false);
    });

    const unsubAudits = AdminManagementService.subscribeAuditLogs((fetchedAudits) => {
      setAudits(fetchedAudits);
    });

    const unsubUsers = AdminManagementService.subscribeRegisteredUsers((fetchedUsers) => {
      setRegisteredUsers(fetchedUsers);
    });

    return () => {
      unsubAdmins();
      unsubAudits();
      unsubUsers();
    };
  }, []);

  // Map of admins for quick lookup by ID or Email
  const adminMap = useMemo(() => {
    const map = new Map<string, AdminUser>();
    admins.forEach((a) => {
      map.set(a.id, a);
      if (a.email) map.set(a.email.toLowerCase().trim(), a);
    });
    return map;
  }, [admins]);

  // Registered users counts and filtered list
  const filteredRegisteredUsers = useMemo(() => {
    return registeredUsers.filter((u) => {
      const emailNorm = (u.email || '').toLowerCase().trim();
      // Le fondateur suprême unique n'apparaît jamais dans la liste des utilisateurs
      if (isSupremeFounder(u.email, u.id) || emailNorm === 'jhs.kmj7@gmail.com') {
        return false;
      }
      const nameNorm = (u.name || '').toLowerCase();
      const cityNorm = (u.city || '').toLowerCase();
      const searchNorm = userSearch.toLowerCase().trim();

      // Check admin status from adminMap or user doc
      const existingAdmin = adminMap.get(u.id) || adminMap.get(emailNorm);
      const isCofounder = existingAdmin?.displayRole === 'COFOUNDER' || u.displayRole === 'COFOUNDER' || u.isCoFounder === true;
      const isAdmin = !isCofounder && (existingAdmin?.role === 'ADMIN' || u.role === 'ADMIN');
      const isSentinel = u.role === 'SENTINEL' || (u.role as string) === 'LEAD_SENTINEL' || (u.role as string) === 'SENIOR_SENTINEL';
      const isCitizen = !isCofounder && !isAdmin && !isSentinel;

      // Filter by role
      if (userRoleFilter === 'COFOUNDER' && !isCofounder) return false;
      if (userRoleFilter === 'ADMIN' && !isAdmin) return false;
      if (userRoleFilter === 'SENTINEL' && !isSentinel) return false;
      if (userRoleFilter === 'CITIZEN' && !isCitizen) return false;

      // Filter by text search
      if (searchNorm) {
        const matchesName = nameNorm.includes(searchNorm);
        const matchesEmail = emailNorm.includes(searchNorm);
        const matchesCity = cityNorm.includes(searchNorm);
        const matchesId = u.id.toLowerCase().includes(searchNorm);
        if (!matchesName && !matchesEmail && !matchesCity && !matchesId) return false;
      }

      return true;
    });
  }, [registeredUsers, adminMap, userSearch, userRoleFilter]);

  // Modal registered users selection list
  const modalFilteredUsers = useMemo(() => {
    const q = modalUserSearch.toLowerCase().trim();
    const baseList = registeredUsers.filter((u) => {
      const emailNorm = (u.email || '').toLowerCase().trim();
      return !isSupremeFounder(u.email, u.id) && emailNorm !== 'jhs.kmj7@gmail.com';
    });
    if (!q) return baseList.slice(0, 15);
    return baseList.filter((u) => {
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    }).slice(0, 20);
  }, [registeredUsers, modalUserSearch]);

  // Revocation modal state
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string; email?: string; roleTitle?: string } | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  // Direct Cofounder nomination modal state
  const [directCofounderTarget, setDirectCofounderTarget] = useState<RegisteredUser | null>(null);
  const [isPromotingCofounder, setIsPromotingCofounder] = useState(false);

  // Quick action: Open nomination modal pre-filled for a specific registered user
  const handleOpenPromoteForUser = (target: RegisteredUser, prefillRole: 'COFOUNDER' | 'ADMIN' = 'COFOUNDER') => {
    setSelectedTargetUser(target);
    setTargetUserId(target.id);
    setTargetName(target.name);
    setTargetEmail(target.email);
    setTargetCity(target.city || 'Abidjan - Cocody');
    setTargetDisplayRole(prefillRole);
    setErrorMessage(null);

    if (prefillRole === 'COFOUNDER') {
      setSelectedPermissions({
        'users.read': true,
        'moderation.manage': true,
        'sentinels.manage': true,
        'support.manage': true,
        'alerts.manage': true,
        'broadcast.manage': true,
        'deployment.manage': true,
        'business.manage': true,
        'intelligence.manage': true
      });
    } else {
      setSelectedPermissions({
        'users.read': true,
        'moderation.manage': true,
        'sentinels.manage': true,
        'support.manage': true,
        'alerts.manage': true,
        'broadcast.manage': false,
        'deployment.manage': false,
        'business.manage': false,
        'intelligence.manage': false
      });
    }
    setIsPromoteModalOpen(true);
  };

  // Quick action: Direct 1-click Cofounder nomination modal trigger
  const handleDirectPromoteCofounder = (target: RegisteredUser) => {
    setDirectCofounderTarget(target);
  };

  // Submit handler for nomination modal
  const handlePromoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!targetUserId || !targetName.trim() || !targetEmail.trim()) {
      setErrorMessage('Veuillez sélectionner un utilisateur inscrit dans la liste.');
      return;
    }

    setIsSubmitting(true);
    try {
      await AdminManagementService.promoteUserToAdmin(
        { id: currentUser.id, name: currentUser.name, isFounder: true },
        { id: targetUserId, name: targetName.trim(), email: targetEmail.trim(), city: targetCity },
        selectedPermissions,
        targetDisplayRole
      );

      const labelRole = targetDisplayRole === 'COFOUNDER' ? 'Cofondateur' : 'Administrateur Délégué';
      triggerQuickAction(`${labelRole} ${targetName} accrédité avec succès dans Firestore.`);
      setIsPromoteModalOpen(false);
      setSelectedTargetUser(null);
      setTargetUserId('');
      setTargetName('');
      setTargetEmail('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur lors de l\'enregistrement dans Firestore.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update permissions for existing admin
  const handleUpdatePermissionsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    setIsSubmitting(true);
    try {
      await AdminManagementService.updateAdminPermissions(
        { id: currentUser.id, name: currentUser.name, isFounder: true },
        editingAdmin.id,
        editPermissions
      );
      triggerQuickAction(`Permissions de ${editingAdmin.name} mises à jour dans Firestore.`);
      setEditingAdmin(null);
    } catch (err: any) {
      triggerQuickAction(`Erreur : ${err.message || 'Échec de la mise à jour'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Revoke admin/cofounder rights modal trigger
  const handleRevoke = (adminId: string, adminName: string, email?: string, roleTitle?: string) => {
    setRevokeTarget({ id: adminId, name: adminName, email, roleTitle });
  };

  // Suspend or activate admin
  const handleToggleStatus = async (adminId: string, adminName: string) => {
    try {
      await AdminManagementService.toggleAdminStatus(
        { id: currentUser.id, name: currentUser.name, isFounder: true },
        adminId
      );
      triggerQuickAction(`Statut de ${adminName} mis à jour dans Firestore.`);
    } catch (err: any) {
      triggerQuickAction(`Erreur : ${err.message || 'Impossible de changer le statut'}`);
    }
  };

  // Stats
  const cofoundersCount = admins.filter(a => a.displayRole === 'COFOUNDER').length;
  const standardAdminsCount = admins.filter(a => a.displayRole !== 'COFOUNDER').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DE LA GESTION DES ADMINISTRATEURS ET COFONDATEURS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Crown className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  GOUVERNANCE SOUVERAINE & NOMINATIONS
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  AUTORITÉ : {currentUser.email}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Nomination d'Administrateurs & Cofondateurs
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setSelectedTargetUser(null);
                setTargetUserId('');
                setTargetName('');
                setTargetEmail('');
                setTargetDisplayRole('COFOUNDER');
                setModalUserSearch('');
                setIsPromoteModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Nommer depuis les inscrits</span>
            </button>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6B6661] dark:text-gray-400">
          <p className="max-w-2xl leading-relaxed">
            Consultez tous les utilisateurs inscrits en temps réel. Nommez directement un <strong>Cofondateur</strong> (qui hérite de 100% de vos privilèges et de l'autorité souveraine) ou un <strong>Administrateur Délégué</strong> sans devoir saisir son nom ou son adresse e-mail. Aucune simulation : les données sont persistées dans Firestore.
          </p>
          <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-bold">
              👑 {cofoundersCount} Cofondateur(s)
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/30 font-bold">
              🛡️ {standardAdminsCount} Admin(s)
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-bold">
              👥 {registeredUsers.length} Inscrits réels
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
        <button
          onClick={() => setActiveTab('registered')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'registered' 
              ? 'bg-[#D4AF37] text-black shadow-md font-black' 
              : 'bg-[#FAF7F0] dark:bg-gray-900/60 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Tous les utilisateurs inscrits ({registeredUsers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('admins')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'admins' 
              ? 'bg-[#D4AF37] text-black shadow-md font-black' 
              : 'bg-[#FAF7F0] dark:bg-gray-900/60 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          <span>Administrateurs & Cofondateurs actifs ({admins.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('audits')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'audits' 
              ? 'bg-[#D4AF37] text-black shadow-md font-black' 
              : 'bg-[#FAF7F0] dark:bg-gray-900/60 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Journal d'audit ({audits.length})</span>
        </button>
      </div>

      {/* TAB 1 : TOUS LES UTILISATEURS INSCRITS (TABLEAU DE NOMINATION DIRECTE) */}
      {activeTab === 'registered' && (
        <div className="space-y-4">
          {/* Barre de Recherche et Filtres */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#101014] border border-[#E5E0D5] dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C867E] dark:text-gray-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Rechercher par nom, email, commune..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
              />
              {userSearch && (
                <button 
                  onClick={() => setUserSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black dark:hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {(['ALL', 'CITIZEN', 'SENTINEL', 'ADMIN', 'COFOUNDER'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  onClick={() => setUserRoleFilter(filterKey)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold transition-all cursor-pointer ${
                    userRoleFilter === filterKey
                      ? 'bg-[#D4AF37] text-black shadow-xs'
                      : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  {filterKey === 'ALL' && 'Tous'}
                  {filterKey === 'CITIZEN' && 'Citoyens'}
                  {filterKey === 'SENTINEL' && 'Sentinelles'}
                  {filterKey === 'ADMIN' && 'Admins'}
                  {filterKey === 'COFOUNDER' && '👑 Cofondateurs'}
                </button>
              ))}
            </div>
          </div>

          {/* Table / Liste des utilisateurs inscrits */}
          <div className="rounded-3xl bg-white dark:bg-[#101014] border border-[#E5E0D5] dark:border-gray-800 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF7F0] dark:bg-black/60 border-b border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 uppercase font-mono text-[10px]">
                    <th className="p-3.5 pl-5">Utilisateur Inscrit</th>
                    <th className="p-3.5">Commune / Ville</th>
                    <th className="p-3.5">Rôle & Titre Actuel</th>
                    <th className="p-3.5">Confiance</th>
                    <th className="p-3.5 pr-5 text-right">Actions de Nomination</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-gray-800/80">
                  {filteredRegisteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[#8C867E] dark:text-gray-500 font-mono">
                        Aucun utilisateur inscrit correspondant à la recherche.
                      </td>
                    </tr>
                  ) : (
                    filteredRegisteredUsers.map((user) => {
                      const emailNorm = (user.email || '').toLowerCase().trim();
                      const existingAdmin = adminMap.get(user.id) || adminMap.get(emailNorm);
                      const isMainFounder = emailNorm === 'jhs.kmj7@gmail.com';
                      const isCofounder = existingAdmin?.displayRole === 'COFOUNDER' || user.displayRole === 'COFOUNDER' || user.isCoFounder === true;
                      const isAdmin = !isCofounder && (existingAdmin?.role === 'ADMIN' || user.role === 'ADMIN');
                      const isSentinel = user.role === 'SENTINEL' || (user.role as string) === 'LEAD_SENTINEL' || (user.role as string) === 'SENIOR_SENTINEL';

                      return (
                        <tr key={user.id} className="hover:bg-amber-500/5 transition-colors">
                          {/* Identité */}
                          <td className="p-3.5 pl-5">
                            <div className="flex items-center gap-3">
                              {user.photoURL ? (
                                <img
                                  src={user.photoURL}
                                  alt={user.name}
                                  className="w-10 h-10 rounded-2xl object-cover border border-[#D4AF37]/40 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#D4AF37]/20 to-black/70 border border-[#D4AF37]/40 flex items-center justify-center font-serif font-black text-[#D4AF37] text-sm shrink-0 shadow-inner">
                                  {user.name.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-extrabold text-sm text-[#171513] dark:text-white font-serif">
                                    {user.name}
                                  </span>
                                  {isMainFounder && (
                                    <span className="text-[10px] text-amber-500" title="Fondateur Suprême">👑</span>
                                  )}
                                  {isCofounder && (
                                    <span className="text-[10px] text-amber-500" title="Cofondateur">👑</span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#6B6661] dark:text-gray-400 font-mono block">
                                  {user.email}
                                </span>
                                <span className="text-[9px] text-[#8C867E] dark:text-gray-500 font-mono block">
                                  UID: {user.id.slice(0, 14)}...
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Commune */}
                          <td className="p-3.5 text-[#57524D] dark:text-gray-300 font-medium">
                            <span className="inline-flex items-center gap-1 text-xs">
                              📍 {user.city}
                            </span>
                          </td>

                          {/* Rôle Actuel */}
                          <td className="p-3.5">
                            {isMainFounder ? (
                              <span className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 font-black text-[10px] border border-amber-300 font-mono inline-flex items-center gap-1">
                                👑 Fondateur Suprême
                              </span>
                            ) : isCofounder ? (
                              <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-[#D4AF37] font-black text-[10px] border border-amber-500/40 font-mono inline-flex items-center gap-1">
                                👑 Cofondateur (Plein Pouvoir)
                              </span>
                            ) : isAdmin ? (
                              <span className="px-2.5 py-1 rounded-xl bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold text-[10px] border border-purple-500/30 font-mono inline-flex items-center gap-1">
                                🛡️ Administrateur
                              </span>
                            ) : isSentinel ? (
                              <span className="px-2 py-0.5 rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-300 font-bold text-[10px] border border-blue-500/30 font-mono">
                                🦅 Sentinelle
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] font-mono">
                                👤 Citoyen
                              </span>
                            )}
                          </td>

                          {/* Score de Confiance */}
                          <td className="p-3.5 font-mono text-xs">
                            <span className="font-bold text-amber-600 dark:text-[#D4AF37]">
                              {user.trustScore}/100
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="p-3.5 pr-5 text-right">
                            {isMainFounder ? (
                              <span className="text-[11px] text-[#8C867E] dark:text-gray-500 font-mono italic">
                                Autorité Souveraine Inviolable
                              </span>
                            ) : isCofounder ? (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => {
                                    if (existingAdmin) {
                                      setEditingAdmin(existingAdmin);
                                      setEditPermissions({ ...existingAdmin.permissions });
                                    } else {
                                      handleOpenPromoteForUser(user, 'COFOUNDER');
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-[11px] font-bold text-[#171513] dark:text-gray-300 hover:text-black dark:hover:text-white cursor-pointer"
                                  title="Gérer les permissions du cofondateur"
                                >
                                  ⚙️ Permissions
                                </button>
                                <button
                                  onClick={() => handleRevoke(existingAdmin?.id || user.id, user.name, user.email, 'Cofondateur')}
                                  className="px-2.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                  title="Révoquer immédiatement les droits de Cofondateur"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Révoquer</span>
                                </button>
                              </div>
                            ) : isAdmin ? (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleDirectPromoteCofounder(user)}
                                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 font-black text-[11px] hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer flex items-center gap-1"
                                  title="Promouvoir immédiatement au titre de Cofondateur"
                                >
                                  <Crown className="w-3 h-3" />
                                  <span>Promouvoir Cofondateur</span>
                                </button>
                                <button
                                  onClick={() => {
                                    if (existingAdmin) {
                                      setEditingAdmin(existingAdmin);
                                      setEditPermissions({ ...existingAdmin.permissions });
                                    } else {
                                      handleOpenPromoteForUser(user, 'ADMIN');
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-[11px] font-bold text-[#171513] dark:text-gray-300 hover:text-black dark:hover:text-white cursor-pointer"
                                >
                                  ⚙️ Droits
                                </button>
                                <button
                                  onClick={() => handleRevoke(existingAdmin?.id || user.id, user.name, user.email, 'Administrateur')}
                                  className="px-2 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                  title="Révoquer les droits d'administration"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Révoquer</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleDirectPromoteCofounder(user)}
                                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-[11px] shadow-sm flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                                  title="Nommer directement Cofondateur avec les mêmes privilèges que le Fondateur"
                                >
                                  <Crown className="w-3.5 h-3.5" />
                                  <span>Nommer Cofondateur</span>
                                </button>

                                <button
                                  onClick={() => handleOpenPromoteForUser(user, 'ADMIN')}
                                  className="px-3 py-1.5 rounded-xl bg-purple-600/10 hover:bg-purple-600/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-bold text-[11px] flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                                  title="Nommer Administrateur avec choix des permissions déléguées"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Nommer Administrateur</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 : ADMINISTRATEURS ET COFONDATEURS ACTIFS */}
      {activeTab === 'admins' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {admins.length === 0 ? (
            <div className="col-span-2 p-8 text-center text-[#8C867E] dark:text-gray-500 font-mono bg-white dark:bg-[#101014] rounded-3xl border border-[#E5E0D5] dark:border-gray-800">
              Aucun administrateur ou cofondateur nommé pour le moment.
            </div>
          ) : (
            admins.map((admin) => {
              const activePermsCount = Object.values(admin.permissions || {}).filter(Boolean).length;
              return (
                <div 
                  key={admin.id}
                  className={`p-5 rounded-3xl bg-white dark:bg-[#101014] border transition-all space-y-4 shadow-xl ${
                    admin.status === 'SUSPENDED' 
                      ? 'border-red-500/50 bg-red-50/70 dark:bg-red-950/10' 
                      : admin.displayRole === 'COFOUNDER'
                        ? 'border-[#D4AF37] bg-gradient-to-br from-amber-500/5 to-transparent'
                        : 'border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37]/20 to-black/80 border border-[#D4AF37]/40 flex items-center justify-center font-serif font-black text-[#D4AF37] text-base shadow-inner shrink-0">
                        {admin.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-sm text-[#171513] dark:text-white font-serif">{admin.name}</h4>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${
                            admin.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30'
                          }`}>
                            {admin.status === 'ACTIVE' ? 'Actif' : 'Suspendu'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6B6661] dark:text-gray-400 font-mono block pt-0.5">{admin.email}</span>
                        <span className="text-[10px] text-[#D4AF37] font-mono block">📍 {admin.city}</span>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold flex items-center gap-1 ${
                      admin.displayRole === 'COFOUNDER'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 font-black border border-amber-300 shadow-sm'
                        : 'bg-purple-500/10 border border-purple-500/30 text-purple-700 dark:text-purple-300'
                    }`}>
                      {admin.displayRole === 'COFOUNDER' && <span>👑</span>}
                      <span>{admin.displayRole === 'COFOUNDER' ? 'Cofondateur' : 'ADMIN'}</span>
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/80 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#6B6661] dark:text-gray-400 font-medium">Statut & Rôle :</span>
                      <span className="font-bold font-mono text-[#D4AF37]">
                        {admin.displayRole === 'COFOUNDER' ? '👑 Cofondateur (Plein Privilèges Souverains)' : '🛡️ Administrateur Délégué'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#6B6661] dark:text-gray-400 font-medium">Promu par :</span>
                      <span className="text-[#171513] dark:text-white font-mono">{admin.promotedBy}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#6B6661] dark:text-gray-400 font-medium">Date de nomination :</span>
                      <span className="text-[#57524D] dark:text-gray-300 font-mono">{new Date(admin.promotedAt).toLocaleDateString('fr-FR')}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#6B6661] dark:text-gray-400 font-medium">Permissions accordées :</span>
                      <span className="text-[#D4AF37] font-bold font-mono">{activePermsCount} / {ADMIN_PERMISSION_DEFINITIONS.length}</span>
                    </div>
                  </div>

                  {/* Permissions pills preview */}
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(admin.permissions || {}).map(([key, enabled]) => {
                      if (!enabled) return null;
                      const def = ADMIN_PERMISSION_DEFINITIONS.find(d => d.key === key);
                      return (
                        <span key={key} className="px-2 py-0.5 rounded-lg bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-[9px] font-mono text-[#57524D] dark:text-gray-300">
                          ✓ {def?.label || key}
                        </span>
                      );
                    })}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80">
                    {isSupremeFounder(admin.email, admin.id) ? (
                      <span className="px-3 py-1.5 rounded-xl bg-amber-500/20 text-[#D4AF37] border border-amber-500/40 text-[11px] font-mono font-bold">
                        👑 Immunité Souveraine Inviolable
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingAdmin(admin);
                            setEditPermissions({ ...admin.permissions });
                          }}
                          className="px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 hover:bg-[#EFECE3] dark:hover:bg-gray-800 text-[#171513] dark:text-gray-300 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Gérer permissions</span>
                        </button>

                        <button
                          onClick={() => handleToggleStatus(admin.id, admin.name)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            admin.status === 'ACTIVE'
                              ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          }`}
                        >
                          {admin.status === 'ACTIVE' ? 'Suspendre' : 'Activer'}
                        </button>

                        <button
                          onClick={() => handleRevoke(admin.id, admin.name, admin.email, admin.displayRole === 'COFOUNDER' ? 'Cofondateur' : 'Administrateur')}
                          className="px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                          title="Révoquer immédiatement tous les privilèges"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Révoquer immédiatement</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3 : JOURNAL D'AUDIT ADMIN */}
      {activeTab === 'audits' && (
        <div className="p-5 rounded-3xl bg-white dark:bg-[#101014] border border-[#E5E0D5] dark:border-gray-800 space-y-4 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D5] dark:border-gray-900">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-[#D4AF37] font-mono">
                Journal d'Audit Supérieur - Administration
              </h3>
              <p className="text-[11px] text-[#6B6661] dark:text-gray-400">
                Traçabilité inviolable dans Firestore de toutes les actions de nomination, modification de droits et révocations.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {audits.length === 0 ? (
              <div className="p-8 text-center text-[#8C867E] dark:text-gray-500 font-mono">
                Aucun événement d'audit enregistré.
              </div>
            ) : (
              audits.map((log) => (
                <div key={log.id} className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] font-bold text-xs shrink-0 mt-0.5">
                      🛡️
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-[#171513] dark:text-white">{log.actorName}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#E5E0D5] dark:bg-gray-900 border border-[#D4AF37]/40 text-[#D4AF37]">
                          {log.action}
                        </span>
                      </div>
                      <p className="text-xs text-[#57524D] dark:text-gray-300">
                        Cible : <strong className="text-[#171513] dark:text-white">{log.targetUserName}</strong> — {log.details}
                      </p>
                      {log.permissionsGranted && log.permissionsGranted.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {log.permissionsGranted.map(p => (
                            <span key={p} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-500/30 text-purple-700 dark:text-purple-300">
                              {p}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-mono text-[#8C867E] dark:text-gray-500 block">
                      {new Date(log.timestamp).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    <span className="text-[10px] font-mono text-[#8C867E] dark:text-gray-600 block">
                      {new Date(log.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL : NOMMER UN ADMINISTRATEUR OU COFONDATEUR */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-[#D4AF37]/60 rounded-3xl p-6 w-full max-w-xl space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto text-[#171513] dark:text-white">
            <button
              onClick={() => {
                setIsPromoteModalOpen(false);
                setSelectedTargetUser(null);
              }}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37]">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">
                  {targetDisplayRole === 'COFOUNDER' ? 'Nommer un Cofondateur' : 'Nommer un Administrateur Délégué'}
                </h3>
                <p className="text-xs text-[#D4AF37] font-mono">Délégation souveraine enregistrée de manière permanente dans Firestore</p>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-xs">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handlePromoteSubmit} className="space-y-4">
              {/* Étape 1 : Sélection de l'utilisateur inscrit */}
              {selectedTargetUser ? (
                /* Utilisateur sélectionné */
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-yellow-500/5 to-transparent border border-[#D4AF37]/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {selectedTargetUser.photoURL ? (
                      <img src={selectedTargetUser.photoURL} alt={selectedTargetUser.name} className="w-12 h-12 rounded-2xl object-cover border border-[#D4AF37]/40 shrink-0" />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-serif font-black text-[#D4AF37] text-base shrink-0">
                        {selectedTargetUser.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-[#171513] dark:text-white font-serif">{selectedTargetUser.name}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                          Inscrit Vérifié
                        </span>
                      </div>
                      <span className="text-xs text-[#6B6661] dark:text-gray-400 font-mono block">{selectedTargetUser.email}</span>
                      <span className="text-[10px] text-[#D4AF37] font-mono block">📍 {selectedTargetUser.city} • UID: {selectedTargetUser.id.slice(0, 16)}...</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTargetUser(null);
                      setTargetUserId('');
                      setTargetName('');
                      setTargetEmail('');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-bold text-[#6B6661] dark:text-gray-300 cursor-pointer"
                  >
                    Changer
                  </button>
                </div>
              ) : (
                /* Sélecteur direct d'utilisateur dans la liste sans saisie manuelle */
                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-[#D4AF37] block">
                    1. Sélectionner un utilisateur inscrit dans la liste ({registeredUsers.length} disponibles)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={modalUserSearch}
                      onChange={(e) => setModalUserSearch(e.target.value)}
                      placeholder="Filtrer la liste par nom, email..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-[#E5E0D5] dark:divide-gray-800 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl bg-[#FAF7F0] dark:bg-black/40">
                    {modalFilteredUsers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-gray-500 font-mono">
                        Aucun utilisateur trouvé.
                      </div>
                    ) : (
                      modalFilteredUsers.map((u) => (
                        <div
                          key={u.id}
                          onClick={() => {
                            setSelectedTargetUser(u);
                            setTargetUserId(u.id);
                            setTargetName(u.name);
                            setTargetEmail(u.email);
                            setTargetCity(u.city || 'Abidjan - Cocody');
                          }}
                          className="p-3 hover:bg-amber-500/10 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-serif font-black text-[#D4AF37] text-xs shrink-0">
                              {u.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-xs text-[#171513] dark:text-white">{u.name}</div>
                              <div className="text-[10px] text-gray-500 font-mono">{u.email}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-[#D4AF37] font-mono block">📍 {u.city}</span>
                            <span className="text-[9px] text-gray-400 font-mono">{u.role}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Étape 2 : Choix du Titre & Privilèges */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent border border-[#D4AF37]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-black text-[#D4AF37] tracking-wider flex items-center gap-1">
                    2. Rôle & Prérogatives Accordées
                  </span>
                  {targetDisplayRole === 'COFOUNDER' && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[#D4AF37] text-[9px] font-mono font-black border border-amber-500/40">
                      👑 Pleins Privilèges Fondateur (9/9)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetDisplayRole('COFOUNDER');
                      setSelectedPermissions({
                        'users.read': true,
                        'moderation.manage': true,
                        'sentinels.manage': true,
                        'support.manage': true,
                        'alerts.manage': true,
                        'broadcast.manage': true,
                        'deployment.manage': true,
                        'business.manage': true,
                        'intelligence.manage': true
                      });
                    }}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md ${
                      targetDisplayRole === 'COFOUNDER'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 border border-amber-300 ring-2 ring-amber-400/50'
                        : 'bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#D4AF37] border border-[#D4AF37]/50'
                    }`}
                  >
                    <Crown className="w-4 h-4" />
                    <span>👑 Titre Cofondateur (Plein Pouvoir)</span>
                    <span className="text-[9px] font-mono bg-black/20 px-1.5 py-0.5 rounded">Toutes (9/9)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTargetDisplayRole('ADMIN');
                      setSelectedPermissions({
                        'users.read': true,
                        'moderation.manage': true,
                        'sentinels.manage': true,
                        'support.manage': true,
                        'alerts.manage': true,
                        'broadcast.manage': false,
                        'deployment.manage': false,
                        'business.manage': false,
                        'intelligence.manage': false
                      });
                    }}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      targetDisplayRole === 'ADMIN'
                        ? 'bg-purple-600 text-white border border-purple-400'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-700'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>🛡️ Administrateur Délégué Standard</span>
                    <span className="text-[9px] font-mono opacity-70">(5/9)</span>
                  </button>
                </div>

                {targetDisplayRole === 'COFOUNDER' && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-300 leading-relaxed font-medium pt-1">
                    ⚡ <strong>Important :</strong> En nommant cet utilisateur Cofondateur, il aura impérativement <strong>les mêmes privilèges souverains que vous le Fondateur</strong> (accès au Centre de Contrôle Souverain, gestion des déploiements, décrets, alertes et supervision totale).
                  </p>
                )}
              </div>

              {/* Permissions checkboxes */}
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#D4AF37] block">
                  Permissions administratives accordées ({Object.values(selectedPermissions).filter(Boolean).length}/9)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
                  {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                    const isChecked = selectedPermissions[def.key];
                    return (
                      <label 
                        key={def.key}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          isChecked 
                            ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#171513] dark:text-white' 
                            : 'bg-white dark:bg-gray-900/50 border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => setSelectedPermissions(prev => ({ ...prev, [def.key]: e.target.checked }))}
                          className="mt-0.5 rounded border-gray-700 text-[#D4AF37] focus:ring-0"
                        />
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold">{def.label}</span>
                            {def.isSensitive && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[8px] font-mono uppercase font-bold">
                                Sensible
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-500 block leading-tight">{def.description}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Boutons de validation */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPromoteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[#6B6661] dark:text-gray-300 text-xs font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !targetUserId}
                  className="px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {isSubmitting ? 'Enregistrement Firestore...' : targetDisplayRole === 'COFOUNDER' ? '👑 Confirmer la nomination Cofondateur' : '🛡️ Confirmer la nomination Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL : MODIFIER LES PERMISSIONS D'UN ADMIN/COFONDATEUR */}
      {editingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-[#D4AF37]/60 rounded-3xl p-6 w-full max-w-xl space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto text-[#171513] dark:text-white">
            <button
              onClick={() => setEditingAdmin(null)}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37]">
                <Sliders className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">Modifier les Permissions</h3>
                <p className="text-xs text-[#D4AF37] font-mono">
                  {editingAdmin.displayRole === 'COFOUNDER' ? '👑 Cofondateur' : '🛡️ Administrateur'} : {editingAdmin.name} ({editingAdmin.email})
                </p>
              </div>
            </div>

            <form onSubmit={handleUpdatePermissionsSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#D4AF37] block">
                  Permissions Granulaires ({Object.values(editPermissions).filter(Boolean).length}/9)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
                  {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                    const isChecked = editPermissions[def.key];
                    return (
                      <label 
                        key={def.key}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          isChecked 
                            ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#171513] dark:text-white' 
                            : 'bg-white dark:bg-gray-900/50 border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => setEditPermissions(prev => ({ ...prev, [def.key]: e.target.checked }))}
                          className="mt-0.5 rounded border-gray-700 text-[#D4AF37] focus:ring-0"
                        />
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold">{def.label}</span>
                            {def.isSensitive && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[8px] font-mono uppercase font-bold">
                                Sensible
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-500 block leading-tight">{def.description}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAdmin(null)}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[#6B6661] dark:text-gray-300 text-xs font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Enregistrement Firestore...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL : CONFIRMATION DE RÉVOCATION IMMÉDIATE */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border-2 border-red-500/60 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative text-[#171513] dark:text-white">
            <button
              onClick={() => {
                if (!isRevoking) setRevokeTarget(null);
              }}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/50 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="w-6 h-6 animate-bounce" />
              </div>
              <div>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30">
                  RÉVOCATION SOUVERAINE IMMÉDIATE
                </span>
                <h3 className="text-base font-black font-serif text-[#171513] dark:text-white mt-1">
                  Confirmer la Révocation
                </h3>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/20 space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-[#6B6661] dark:text-gray-400">Utilisateur :</span>
                <strong className="text-[#171513] dark:text-white">{revokeTarget.name}</strong>
              </div>
              {revokeTarget.email && (
                <div className="flex justify-between font-mono">
                  <span className="text-[#6B6661] dark:text-gray-400">E-mail :</span>
                  <span className="text-[#57524D] dark:text-gray-300">{revokeTarget.email}</span>
                </div>
              )}
              <div className="flex justify-between font-mono">
                <span className="text-[#6B6661] dark:text-gray-400">Rôle actuel :</span>
                <span className="text-red-600 dark:text-red-400 font-bold">{revokeTarget.roleTitle || 'Privilèges élevés'}</span>
              </div>
            </div>

            <p className="text-xs text-[#6B6661] dark:text-gray-400 leading-relaxed">
              ⚠️ Cette action retire <strong>immédiatement et sans délai</strong> tous les privilèges d'administration et d'accès fondateur de cet utilisateur. Il sera rétrogradé au statut de citoyen standard dans Firestore.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isRevoking}
                onClick={() => setRevokeTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[#6B6661] dark:text-gray-300 text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isRevoking}
                onClick={async () => {
                  setIsRevoking(true);
                  try {
                    await AdminManagementService.revokeAdminRights(
                      { id: currentUser.id, name: currentUser.name, isFounder: true },
                      revokeTarget.id,
                      revokeTarget.email
                    );
                    triggerQuickAction(`🚫 Privilèges révoqués pour ${revokeTarget.name}. Rétrogradation au statut citoyen standard immédiate.`);
                    setRevokeTarget(null);
                  } catch (err: any) {
                    triggerQuickAction(`Erreur : ${err.message || 'Impossible de révoquer.'}`);
                  } finally {
                    setIsRevoking(false);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {isRevoking ? 'Révocation en cours...' : '⚡ Confirmer la Révocation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL : CONFIRMATION NOMINATION DIRECTE COFONDATEUR */}
      {directCofounderTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border-2 border-[#D4AF37]/60 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative text-[#171513] dark:text-white">
            <button
              onClick={() => {
                if (!isPromotingCofounder) setDirectCofounderTarget(null);
              }}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shrink-0">
                <Crown className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-amber-500/20 text-amber-600 dark:text-[#D4AF37] border border-amber-500/30">
                  NOMINATION SOUVERAINE
                </span>
                <h3 className="text-base font-black font-serif text-[#171513] dark:text-white mt-1">
                  Nommer Cofondateur
                </h3>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-[#6B6661] dark:text-gray-400">Bénéficiaire :</span>
                <strong className="text-[#171513] dark:text-white">{directCofounderTarget.name}</strong>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-[#6B6661] dark:text-gray-400">E-mail :</span>
                <span className="text-[#57524D] dark:text-gray-300">{directCofounderTarget.email}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-[#6B6661] dark:text-gray-400">Commune :</span>
                <span className="text-[#171513] dark:text-white font-bold">{directCofounderTarget.city}</span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-[#6B6661] dark:text-gray-400 leading-relaxed bg-[#FAF7F0] dark:bg-black/40 p-3 rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
              <p className="font-bold text-[#171513] dark:text-white">Privilèges accordés :</p>
              <ul className="list-disc list-inside space-y-1 text-[11px]">
                <li>Accès intégral au Tableau de bord Fondateur</li>
                <li>Toutes les 9 permissions administratives activées</li>
                <li>Rôle <code className="font-mono text-[#D4AF37]">FOUNDER / COFOUNDER</code> persisté dans Firestore</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isPromotingCofounder}
                onClick={() => setDirectCofounderTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[#6B6661] dark:text-gray-300 text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isPromotingCofounder}
                onClick={async () => {
                  setIsPromotingCofounder(true);
                  try {
                    const allPerms: Record<AdminPermission, boolean> = {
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
                      { id: currentUser.id, name: currentUser.name, isFounder: true },
                      { id: directCofounderTarget.id, name: directCofounderTarget.name, email: directCofounderTarget.email, city: directCofounderTarget.city },
                      allPerms,
                      'COFOUNDER'
                    );

                    triggerQuickAction(`👑 ${directCofounderTarget.name} est désormais Cofondateur avec pleins pouvoirs.`);
                    setDirectCofounderTarget(null);
                  } catch (err: any) {
                    triggerQuickAction(`Erreur : ${err.message || 'Impossible de nommer.'}`);
                  } finally {
                    setIsPromotingCofounder(false);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-stone-950 text-xs font-black shadow-lg cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {isPromotingCofounder ? 'Attribution en cours...' : '👑 Confirmer les Pleins Pouvoirs'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
