import React, { useState, useEffect } from 'react';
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
  RefreshCw
} from 'lucide-react';
import { 
  AdminManagementService, 
  AdminUser, 
  AdminAuditLog, 
  ADMIN_PERMISSION_DEFINITIONS, 
  AdminPermission 
} from '../../services/founder/adminManagementService';

interface AdminManagementCenterProps {
  currentUser: { id: string; name: string; email: string; isFounder: boolean };
  triggerQuickAction: (msg: string) => void;
}

export const AdminManagementCenter: React.FC<AdminManagementCenterProps> = ({ currentUser, triggerQuickAction }) => {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [audits, setAudits] = useState<AdminAuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<'admins' | 'audits'>('admins');
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  // Promotion modal state
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [targetName, setTargetName] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [targetCity, setTargetCity] = useState('Abidjan - Cocody');
  const [targetUserId, setTargetUserId] = useState(`usr_${Math.floor(1000 + Math.random() * 9000)}`);
  const [targetDisplayRole, setTargetDisplayRole] = useState<'COFOUNDER' | 'ADMIN' | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<Record<AdminPermission, boolean>>({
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

  // Abonnement temps réel Firestore aux collections /adminPermissions et /adminAuditLogs
  useEffect(() => {
    const unsubAdmins = AdminManagementService.subscribeAdmins((fetchedAdmins) => {
      setAdmins(fetchedAdmins);
      setIsLiveConnected(true);
      setLoading(false);
    });

    const unsubAudits = AdminManagementService.subscribeAuditLogs((fetchedAudits) => {
      setAudits(fetchedAudits);
    });

    return () => {
      unsubAdmins();
      unsubAudits();
    };
  }, []);

  const handlePromoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!targetName.trim() || !targetEmail.trim()) {
      setErrorMessage('Veuillez renseigner le nom et l\'e-mail de l\'administrateur.');
      return;
    }

    setIsSubmitting(true);
    try {
      await AdminManagementService.promoteUserToAdmin(
        { id: currentUser.id, name: currentUser.name, isFounder: currentUser.isFounder },
        { id: targetUserId, name: targetName.trim(), email: targetEmail.trim(), city: targetCity },
        selectedPermissions,
        targetDisplayRole || undefined
      );
      const labelRole = targetDisplayRole === 'COFOUNDER' ? 'Cofondateur' : 'Administrateur';
      triggerQuickAction(`${labelRole} ${targetName} promu avec succès dans Firestore.`);
      setIsPromoteModalOpen(false);
      setTargetName('');
      setTargetEmail('');
      setTargetDisplayRole(null);
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur lors de la promotion.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePermissionsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    setIsSubmitting(true);
    try {
      await AdminManagementService.updateAdminPermissions(
        { id: currentUser.id, name: currentUser.name, isFounder: currentUser.isFounder },
        editingAdmin.id,
        editPermissions
      );
      triggerQuickAction(`Permissions de ${editingAdmin.name} mises à jour dans Firestore.`);
      setEditingAdmin(null);
    } catch (err: any) {
      alert(err.message || 'Erreur');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (adminId: string, adminName: string) => {
    if (!window.confirm(`Voulez-vous vraiment révoquer les privilèges d'administrateur de ${adminName} ?`)) return;
    try {
      await AdminManagementService.revokeAdminRights(
        { id: currentUser.id, name: currentUser.name, isFounder: currentUser.isFounder },
        adminId
      );
      triggerQuickAction(`Droits administrateur révoqués pour ${adminName} (supprimé de Firestore).`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleStatus = async (adminId: string, adminName: string) => {
    try {
      await AdminManagementService.toggleAdminStatus(
        { id: currentUser.id, name: currentUser.name, isFounder: currentUser.isFounder },
        adminId
      );
      triggerQuickAction(`Statut de ${adminName} mis à jour dans Firestore.`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DE LA GESTION DES ADMINISTRATEURS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  GOUVERNANCE & DÉPLOIEMENT
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  AUTORITÉ SUPRÊME : {currentUser.email}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Gestion des Administrateurs & Délégations
              </h2>
            </div>
          </div>

          <button
            onClick={() => {
              setTargetUserId(`usr_${Math.floor(1000 + Math.random() * 9000)}`);
              setIsPromoteModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nommer un administrateur</span>
          </button>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Attribuez des délégations granulaires aux administrateurs de confiance. Le Fondateur conserve l'autorité absolue. Toutes les modifications sont synchronisées de manière permanente dans Firestore.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
        <button
          onClick={() => setActiveTab('admins')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'admins' ? 'bg-[#D4AF37] text-black shadow-md' : 'bg-[#FAF7F0] dark:bg-gray-900/60 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Administrateurs actifs ({admins.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('audits')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'audits' ? 'bg-[#D4AF37] text-black shadow-md' : 'bg-[#FAF7F0] dark:bg-gray-900/60 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Journal d'audit admin ({audits.length})</span>
        </button>
      </div>

      {/* Tab 1: Admins List */}
      {activeTab === 'admins' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {admins.map((admin) => {
            const activePermsCount = Object.values(admin.permissions || {}).filter(Boolean).length;
            return (
              <div 
                key={admin.id}
                className={`p-5 rounded-3xl bg-white dark:bg-[#101014] border transition-all space-y-4 shadow-xl ${
                  admin.status === 'SUSPENDED' ? 'border-red-500/50 bg-red-50/70 dark:bg-red-950/10' : 'border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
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
                      {admin.displayRole === 'COFOUNDER' ? '👑 Cofondateur (Plein Privilèges)' : '🛡️ Administrateur Délégué'}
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
                    onClick={() => handleRevoke(admin.id, admin.name)}
                    className="px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Révoquer</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Audit Logs */}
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
            {audits.map((log) => (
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
            ))}
          </div>
        </div>
      )}

      {/* MODAL: Promote Admin */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-[#D4AF37]/60 rounded-3xl p-6 w-full max-w-xl space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto text-[#171513] dark:text-white">
            <button
              onClick={() => setIsPromoteModalOpen(false)}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37]">
                <UserPlus className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">Nommer un Administrateur</h3>
                <p className="text-xs text-[#D4AF37] font-mono">Délégation de pouvoir enregistrée dans Firestore</p>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-xs">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handlePromoteSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#6B6661] dark:text-gray-400 block mb-1">Nom complet <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={targetName}
                    onChange={(e) => setTargetName(e.target.value)}
                    placeholder="ex: Dr. Kouadio Marcel"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white text-xs focus:border-[#D4AF37] focus:outline-none placeholder-[#8C867E] dark:placeholder-gray-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-[#6B6661] dark:text-gray-400 block mb-1">Adresse E-mail <span className="text-red-500">*</span></label>
                  <input
                    type="email"
                    required
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    placeholder="ex: marcel.kouadio@afrisos.org"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white text-xs focus:border-[#D4AF37] focus:outline-none placeholder-[#8C867E] dark:placeholder-gray-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-[#6B6661] dark:text-gray-400 block mb-1">Zone / Commune principale</label>
                <select
                  value={targetCity}
                  onChange={(e) => setTargetCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white text-xs focus:border-[#D4AF37] focus:outline-none"
                >
                  <option value="Abidjan - Cocody">Abidjan - Cocody</option>
                  <option value="Abidjan - Plateau">Abidjan - Plateau</option>
                  <option value="Abidjan - Yopougon">Abidjan - Yopougon</option>
                  <option value="Abidjan - Abobo">Abidjan - Abobo</option>
                  <option value="Abidjan - Marcory">Abidjan - Marcory</option>
                  <option value="Abidjan - Treichville">Abidjan - Treichville</option>
                  <option value="Yamoussoukro - Ville">Yamoussoukro - Ville</option>
                  <option value="Bouaké - Commerce">Bouaké - Commerce</option>
                </select>
              </div>

              {/* Preset Action Buttons */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent border border-[#D4AF37]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-black text-[#D4AF37] tracking-wider flex items-center gap-1">
                    ⚡ Préréglages Rapides de Délégation
                  </span>
                  {targetDisplayRole === 'COFOUNDER' && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[#D4AF37] text-[9px] font-mono font-black border border-amber-500/40 animate-pulse">
                      👑 Titre Cofondateur Sélectionné (9/9 perms)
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
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md ${
                      targetDisplayRole === 'COFOUNDER'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950 border border-amber-300 ring-2 ring-amber-400/50'
                        : 'bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#D4AF37] border border-[#D4AF37]/50'
                    }`}
                  >
                    <span>👑 Nommer Cofondateur</span>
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
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      targetDisplayRole === 'ADMIN'
                        ? 'bg-purple-600 text-white border border-purple-400'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-700'
                    }`}
                  >
                    <span>🛡️ Administrateur Standard</span>
                    <span className="text-[9px] font-mono opacity-70">(5/9)</span>
                  </button>
                </div>
              </div>

              {/* Permissions checkboxes */}
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#D4AF37] block">Attribution des Permissions Admin</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
                  {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                    const isChecked = selectedPermissions[def.key];
                    return (
                      <label 
                        key={def.key}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          isChecked ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#171513] dark:text-white' : 'bg-white dark:bg-gray-900/50 border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400'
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

              {/* Confirmation Prompt */}
              <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-amber-300 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Avertissement de Sécurité Souveraine</span>
                </div>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  Cette action accordera les privilèges ci-dessus à cet utilisateur. L'administrateur délégué ne pourra jamais modifier ou supplanter le Fondateur Suprême.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPromoteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-gray-300 text-xs font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Enregistrement Firestore...' : 'Confirmer la promotion Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Permissions */}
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
                <p className="text-xs text-[#D4AF37] font-mono">Administrateur : {editingAdmin.name} ({editingAdmin.email})</p>
              </div>
            </div>

            <form onSubmit={handleUpdatePermissionsSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#D4AF37] block">Permissions Administratives Déléguées</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
                  {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                    const isChecked = editPermissions[def.key];
                    return (
                      <label 
                        key={def.key}
                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          isChecked ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#171513] dark:text-white' : 'bg-white dark:bg-gray-900/50 border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400'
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
                  className="px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-gray-300 text-xs font-bold cursor-pointer"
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

    </div>
  );
};
