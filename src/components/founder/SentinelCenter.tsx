import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Crown, 
  Search, 
  CheckCircle2, 
  ShieldAlert, 
  Award, 
  X,
  UserCheck,
  PauseCircle,
  AlertTriangle,
  PlayCircle,
  FileText,
  Clock,
  ShieldCheck,
  Activity,
  Plus,
  Trash2,
  MapPin,
  UserPlus,
  AlertCircle,
  RefreshCw,
  ChevronRight,
  Shield,
  Briefcase,
  Archive,
  ArchiveRestore
} from 'lucide-react';
import { SentinelApplication, SentinelStatus, SentinelProfile, SentinelRole } from '../../types';
import { SentinelService, SentinelEligibilityConfig } from '../../services/SentinelService';
import { auth } from '../../config/firebase';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';

const IdentityImage: React.FC<{ objectKey: string; alt: string }> = ({ objectKey, alt }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!objectKey) return;
    
    // If it's already a full URL or base64, use it directly (Legacy support)
    if (objectKey.startsWith('http') || objectKey.startsWith('data:')) {
      setSignedUrl(objectKey);
      return;
    }

    const fetchSignedUrl = async () => {
      setLoading(true);
      try {
        const idToken = await auth?.currentUser?.getIdToken();
        const response = await fetch(`/api/admin/identity/signed-url?key=${encodeURIComponent(objectKey)}`, {
          headers: {
            'Authorization': `Bearer ${idToken}`
          }
        });
        const data = await response.json();
        if (data.success && data.signedUrl) {
          setSignedUrl(data.signedUrl);
        } else {
          setError(data.error || 'Erreur de chargement');
        }
      } catch (err) {
        setError('Erreur réseau');
      } finally {
        setLoading(false);
      }
    };

    fetchSignedUrl();
  }, [objectKey]);

  if (loading) return <div className="h-36 flex items-center justify-center bg-gray-900 rounded-lg"><Activity className="animate-spin w-5 h-5 text-[#D4AF37]" /></div>;
  if (error) return <div className="h-36 flex items-center justify-center bg-gray-900 rounded-lg text-red-400 text-[10px] p-2 text-center font-mono uppercase">{error}</div>;
  if (!signedUrl) return <div className="h-36 flex items-center justify-center bg-gray-900 rounded-lg text-gray-600 text-[10px]">Indisponible</div>;

  return (
    <img 
      src={signedUrl} 
      alt={alt} 
      className="max-h-36 rounded-lg object-contain mx-auto hover:scale-105 transition-all cursor-zoom-in"
      onClick={() => {
        const w = window.open();
        if (w) {
          w.document.write(`
            <html>
              <body style="margin:0; background:#050505; display:flex; align-items:center; justify-content:center; min-height:100vh;">
                <img src="${signedUrl}" style="max-width:100%; max-height:100vh; object-fit:contain;" />
              </body>
            </html>
          `);
        }
      }}
    />
  );
};

interface SentinelCenterProps {
  sentinelsList: any[];
  grantFounderBadgeToSentinel: (id: string, name: string) => void;
  triggerQuickAction: (msg: string) => void;
}

export const SentinelCenter: React.FC<SentinelCenterProps> = ({
  sentinelsList,
  grantFounderBadgeToSentinel,
  triggerQuickAction
}) => {
  const [activeTab, setActiveTab] = useState<'roster' | 'applications' | 'activity' | 'audit' | 'config'>('applications');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  
  // Real database profiles from service
  const [profiles, setProfiles] = useState<SentinelProfile[]>([]);
  const [applications, setApplications] = useState<SentinelApplication[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [recentActions, setRecentActions] = useState<any[]>([]);

  // Configuration State for editable thresholds and rules
  const [config, setConfig] = useState<SentinelEligibilityConfig>({
    minReports: 20,
    minConfirmed: 15,
    minTrustScore: 70,
    minAccountAgeDays: 15,
    betaSentinelsThreshold: 5,
    forceStrictRule: false,
    disableStrictRule: false,
    minValidationThreshold: 15
  });
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Detailed Modal State
  const [selectedProfile, setSelectedProfile] = useState<SentinelProfile | null>(null);

  // Creation State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    primaryZone: 'Abidjan - Cocody',
    priority: 'NORMAL' as 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
    xp: 500
  });

  // Procedure rehabilitation state
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restoreReason, setRestoreReason] = useState('');
  const [sentinelToRestore, setSentinelToRestore] = useState<SentinelProfile | null>(null);

  // Assign zone state
  const [newZoneInput, setNewZoneInput] = useState('');

  useEffect(() => {
    loadData();
  }, [activeTab]);

  // Confidentialité : nettoyage unique des e-mails et des vrais noms restés dans les profils Sentinelles publics.
  // Silencieux, sans danger si relancé ; ne s'exécute qu'une fois par appareil.
  useEffect(() => {
    const FLAG = 'afrisos_sentinel_private_purge_v2';
    try {
      if (localStorage.getItem(FLAG) === 'done') return;
    } catch {}
    (async () => {
      try {
        const idToken = await auth?.currentUser?.getIdToken();
        if (!idToken) return;
        const res = await fetch('/api/founder/sentinel-profiles/purge-private-fields', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` }
        });
        if (res.ok) {
          try { localStorage.setItem(FLAG, 'done'); } catch {}
        }
      } catch {
        // Réessayé à la prochaine ouverture
      }
    })();
  }, []);

  const loadData = async () => {
    const list = SentinelService.getStoredProfiles();
    setProfiles(list);
    const apps = await SentinelService.fetchApplicationsForFounder();
    setApplications(apps);
    setAuditLogs(SentinelService.getAuditLogs());
    setRecentActions(SentinelService.getStoredActions().slice(0, 30));
    
    const configData = await SentinelService.fetchConfig();
    setConfig(configData);

    // Keep selectedProfile synchronized if open
    if (selectedProfile) {
      const updated = list.find(p => p.userId === selectedProfile.userId);
      if (updated) {
        setSelectedProfile(updated);
      }
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    const success = await SentinelService.saveConfig(config);
    setIsSavingConfig(false);
    if (success) {
      triggerQuickAction('✓ Configuration Sentinelle mise à jour avec succès !');
    } else {
      triggerQuickAction('⚠️ Échec de la mise à jour de la configuration.');
    }
  };

  const handleReviewApp = async (appId: string, status: 'APPROVED' | 'REJECTED') => {
    await SentinelService.reviewApplication(appId, status, 'SUPREME_FOUNDER', `Decision Founder: ${status}`);
    triggerQuickAction(status === 'APPROVED' ? '✓ Candidature approuvée. Sentinelle promue !' : '✕ Candidature refusée.');
    loadData();
  };

  const handleStatusChange = async (userId: string, newStatus: SentinelStatus) => {
    // Check revocation transition
    if (newStatus === 'ACTIVE') {
      const p = profiles.find(pr => pr.userId === userId);
      if (p && p.status === 'REVOKED') {
        // Must use procedure
        const profileToRestore = profiles.find(pr => pr.userId === userId) || null;
        setSentinelToRestore(profileToRestore);
        setRestoreReason('');
        setShowRestoreModal(true);
        return;
      }
    }

    const success = await SentinelService.setSentinelStatus(userId, newStatus, 'SUPREME_FOUNDER');
    if (success) {
      triggerQuickAction(`Statut de la Sentinelle mis à jour : ${newStatus}`);
    } else {
      triggerQuickAction(`⚠️ Échec de mise à jour du statut.`);
    }
    loadData();
  };

  const handleExecuteRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentinelToRestore || !restoreReason.trim()) return;

    const success = await SentinelService.restoreRevokedSentinel(
      sentinelToRestore.userId, 
      'SUPREME_FOUNDER', 
      restoreReason
    );

    if (success) {
      triggerQuickAction(`✓ Procédure validée : Sentinelle réhabilitée.`);
      setShowRestoreModal(false);
      setSentinelToRestore(null);
      loadData();
    } else {
      triggerQuickAction(`✕ Erreur de réhabilitation.`);
    }
  };

  const handleAddZone = async (userId: string) => {
    if (!newZoneInput.trim()) return;
    const updated = await SentinelService.assignZoneToSentinel(userId, newZoneInput.trim(), 'ASSIGN', 'SUPREME_FOUNDER');
    if (updated) {
      triggerQuickAction(`✓ Zone "${newZoneInput}" assignée.`);
      setNewZoneInput('');
      loadData();
    }
  };

  const handleRemoveZone = async (userId: string, zone: string) => {
    const updated = await SentinelService.assignZoneToSentinel(userId, zone, 'UNASSIGN', 'SUPREME_FOUNDER');
    if (updated) {
      triggerQuickAction(`✓ Zone "${zone}" désassignée.`);
      loadData();
    }
  };

  const handlePriorityChange = async (userId: string, priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL') => {
    const updated = await SentinelService.updateSentinelPriority(userId, priority, 'SUPREME_FOUNDER');
    if (updated) {
      triggerQuickAction(`✓ Niveau de priorité réglé sur ${priority}.`);
      loadData();
    }
  };

  const handleCreateSentinel = async (e: React.FormEvent) => {
    e.preventDefault();
    const { name, email, primaryZone, priority, xp } = createForm;
    if (!name.trim()) return;

    const userId = `usr_${Date.now()}`;
    const p = await SentinelService.createOrPromoteSentinelProfile(
      userId,
      name,
      email || `${name.toLowerCase().replace(/\s+/g, '')}@afrisos.org`,
      undefined,
      primaryZone,
      'SUPREME_FOUNDER'
    );

    // Set priority and XP if custom
    if (p) {
      if (priority !== 'NORMAL') {
        await SentinelService.updateSentinelPriority(userId, priority, 'SUPREME_FOUNDER');
      }
      if (xp !== 500) {
        p.xp = xp;
        const profilesList = SentinelService.getStoredProfiles();
        const found = profilesList.find(pr => pr.userId === userId);
        if (found) {
          found.xp = xp;
          localStorage.setItem('afrisos_sentinel_profiles_v1', JSON.stringify(profilesList));
        }
      }
    }

    triggerQuickAction(`✓ Sentinelle créée avec ID unique matricule.`);
    setShowCreateModal(false);
    setCreateForm({
      name: '',
      email: '',
      primaryZone: 'Abidjan - Cocody',
      priority: 'NORMAL',
      xp: 500
    });
    loadData();
  };

  // Filters
  const filteredProfiles = profiles.filter(p => {
    const matchesSearch = p.userName.toLowerCase().includes(search.toLowerCase()) || 
                          p.sentinelId.toLowerCase().includes(search.toLowerCase()) ||
                          p.primaryZone.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const { archiveDoc, unarchiveDoc, notificationState, counts } = useFounderPendingCounts();
  const [appSubFilter, setAppSubFilter] = useState<'PENDING' | 'ARCHIVED'>('PENDING');

  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);
  const activePendingApps = applications.filter(a => a.status === 'PENDING' && !isArchived(a.id));
  const archivedApps = applications.filter(a => isArchived(a.id));
  const displayedApps = appSubFilter === 'ARCHIVED' ? archivedApps : activePendingApps;

  const pendingApps = activePendingApps;

  // Stats calculation
  const totalActive = profiles.filter(p => p.status === 'ACTIVE').length;
  const totalPending = activePendingApps.length;
  const totalPaused = profiles.filter(p => p.status === 'PAUSED').length;
  const totalSuspended = profiles.filter(p => p.status === 'SUSPENDED').length;
  const totalRevoked = profiles.filter(p => p.status === 'REVOKED').length;

  const totalUniqueZones = Array.from(new Set(profiles.flatMap(p => p.assignedZones || []))).length;

  const activeSentinelsByZone = useMemo(() => {
    const counts: Record<string, number> = {};
    profiles.forEach(p => {
      if (p.status === 'ACTIVE') {
        const zoneStr = p.primaryZone || 'Non assignée';
        counts[zoneStr] = (counts[zoneStr] || 0) + 1;
      }
    });
    return counts;
  }, [profiles]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU SENTINEL COMMAND CENTER */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <ShieldCheck className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & SENTINELLES
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  COMMANDEMENT SUPRÊME
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Sentinel Command Center
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Gestion des effectifs de sentinelles, examen des candidatures, suivi en direct des rondes et attributions de zones.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher nom, matricule ou zone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E2DCD2] dark:border-gray-700 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              />
            </div>

            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-black text-xs flex items-center gap-1.5 transition-all shadow min-h-[44px] cursor-pointer active:scale-95"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Créer Sentinelle</span>
              <span className="sm:hidden">Créer</span>
            </button>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. STATISTIQUES DYNAMIQUES DU RÉSEAU */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-emerald-500/40 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 uppercase">ACTIVES</span>
          <p className="text-xl font-black text-[#171513] dark:text-white font-mono">{totalActive}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-amber-500/40 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400 uppercase">EN ATTENTE</span>
          <p className="text-xl font-black text-amber-700 dark:text-amber-400 font-mono">{totalPending}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-orange-500/40 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-orange-700 dark:text-orange-400 uppercase">EN PAUSE</span>
          <p className="text-xl font-black text-orange-700 dark:text-orange-400 font-mono">{totalPaused}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-rose-500/40 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-rose-700 dark:text-rose-400 uppercase">SUSPENDUES</span>
          <p className="text-xl font-black text-rose-700 dark:text-rose-400 font-mono">{totalSuspended}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-gray-400/40 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-[#57524D] dark:text-gray-400 uppercase">RÉVOQUÉES</span>
          <p className="text-xl font-black text-[#57524D] dark:text-gray-400 font-mono">{totalRevoked}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 text-center space-y-0.5 shadow-sm">
          <span className="text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] uppercase">ZONES COUVERTES</span>
          <p className="text-xl font-black text-[#8A6A12] dark:text-[#D4AF37] font-mono">{totalUniqueZones}</p>
        </div>
      </div>

      {/* 3. NAVIGATION TABS */}
      <div className="flex flex-wrap p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/80 border border-[#E5E0D5] dark:border-gray-800 text-xs gap-1.5 shadow-sm">
        <button
          onClick={() => setActiveTab('roster')}
          className={`px-4 py-2.5 rounded-xl font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'roster' ? 'bg-[#D4AF37] text-black font-black shadow-md' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Réseau Sentinelles ({profiles.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('applications')}
          className={`px-4 py-2.5 rounded-xl font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'applications' ? 'bg-[#D4AF37] text-black font-black shadow-md' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Candidatures ({pendingApps.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2.5 rounded-xl font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'activity' ? 'bg-[#D4AF37] text-black font-black shadow-md' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Activité du Réseau</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-2.5 rounded-xl font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'audit' ? 'bg-[#D4AF37] text-black font-black shadow-md' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Journal d'Audit</span>
        </button>

        <button
          onClick={() => setActiveTab('config')}
          className={`px-4 py-2.5 rounded-xl font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'config' ? 'bg-[#D4AF37] text-black font-black shadow-md' : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Seuils & Règles</span>
        </button>
      </div>

      {/* TAB A: ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-3">
          {/* Status Sub-filter chips */}
          <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">
            {[
              { id: 'ALL', label: 'Toutes', color: 'bg-gray-800 light:bg-[#EFEAE1] text-gray-300 light:text-[#1C1A17]' },
              { id: 'ACTIVE', label: '🟢 Actives', color: 'bg-emerald-950/40 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 border border-emerald-800/40 light:border-emerald-300' },
              { id: 'PAUSED', label: '🟠 En Pause', color: 'bg-orange-950/40 light:bg-amber-50 text-orange-400 light:text-amber-800 border border-orange-800/40 light:border-amber-300' },
              { id: 'SUSPENDED', label: '🔴 Suspendues', color: 'bg-red-950/40 light:bg-rose-50 text-red-400 light:text-rose-800 border border-red-800/40 light:border-rose-300' },
              { id: 'REVOKED', label: '💀 Révoquées', color: 'bg-gray-950 light:bg-[#E5E0D5] text-gray-500 light:text-gray-700 border border-gray-800 light:border-gray-400' }
            ].map(chip => (
              <button
                key={chip.id}
                onClick={() => setStatusFilter(chip.id)}
                className={`px-3 py-1.5 rounded-full font-mono text-[10px] font-bold transition-all whitespace-nowrap min-h-[32px] ${
                  statusFilter === chip.id 
                    ? 'bg-[#D4AF37] text-black font-extrabold border border-[#D4AF37] shadow-sm' 
                    : `${chip.color} hover:brightness-125`
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredProfiles.length === 0 ? (
              <div className="col-span-1 md:col-span-2 p-10 text-center bg-[#0A0D14] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E2DCD2] text-gray-500 light:text-[#78716A] font-mono text-xs shadow-sm">
                <Shield className="w-8 h-8 text-gray-600 light:text-gray-400 mx-auto mb-2" />
                <span>Aucune sentinelle ne correspond à vos critères de recherche.</span>
              </div>
            ) : (
              filteredProfiles.map((sentinel) => (
                <div 
                  key={sentinel.userId}
                  onClick={() => setSelectedProfile(sentinel)}
                  className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] hover:border-[#D4AF37]/50 transition-all cursor-pointer flex flex-col justify-between gap-3 relative overflow-hidden group shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2 z-10">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img 
                          src={sentinel.avatar} 
                          alt={sentinel.userName}
                          className="w-10 h-10 rounded-2xl object-cover border border-gray-700 light:border-[#E2DCD2]"
                        />
                        <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-[#0A0D14] light:border-white flex items-center justify-center text-[7px] font-black text-black ${
                          sentinel.status === 'ACTIVE' ? 'bg-emerald-400' :
                          sentinel.status === 'PAUSED' ? 'bg-orange-400' :
                          sentinel.status === 'SUSPENDED' ? 'bg-rose-500' : 'bg-gray-600'
                        }`} />
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-xs text-white light:text-[#1C1A17] group-hover:text-[#D4AF37] transition-colors">{sentinel.userName}</span>
                          <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-gray-900 light:bg-[#EFEAE1] border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] uppercase">
                            {sentinel.sentinelId}
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B645C] font-mono block mt-0.5">
                          📍 {sentinel.primaryZone} • <strong className="text-[#D4AF37]">{sentinel.rankTitle.replace(/[^\w\s-]/gi, '')}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${
                        sentinel.priority === 'CRITICAL' ? 'bg-red-950 light:bg-rose-100 text-red-400 light:text-rose-800 border border-red-800/60 light:border-rose-300' :
                        sentinel.priority === 'HIGH' ? 'bg-orange-950 light:bg-orange-100 text-orange-400 light:text-orange-800 border border-orange-800/60 light:border-orange-300' :
                        sentinel.priority === 'NORMAL' ? 'bg-emerald-950 light:bg-emerald-100 text-emerald-400 light:text-emerald-800 border border-emerald-800/60 light:border-emerald-300' :
                        'bg-gray-900 light:bg-gray-100 text-gray-400 light:text-gray-700 border border-gray-800 light:border-gray-300'
                      }`}>
                        {sentinel.priority}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-400 light:text-emerald-700 block pt-1 font-bold">
                        Fiabilité: <strong>{sentinel.trustScore}%</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-800/60 light:border-[#E2DCD2] pt-2 text-[10px] text-gray-500 light:text-[#78716A] font-mono z-10">
                    <span className="truncate max-w-[180px]">
                      📂 {sentinel.assignedZones && sentinel.assignedZones.length > 0 ? sentinel.assignedZones.join(', ') : sentinel.primaryZone}
                    </span>
                    <span>
                      Actif : {new Date(sentinel.lastActivityAt || sentinel.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {/* Corner Accent */}
                  <div className="absolute right-0 bottom-0 w-8 h-8 bg-[#D4AF37]/5 rounded-tl-full pointer-events-none transition-all group-hover:bg-[#D4AF37]/15" />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB B: APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E2DCD2]">
            <div>
              <h3 className="text-xs font-mono font-black uppercase text-white light:text-[#1C1A17] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#D4AF37]" />
                <span>Candidatures Sentinelles (status: PENDING)</span>
              </h3>
              <p className="text-[10px] text-gray-400 font-mono">
                Ces candidatures alimentent le badge Sentinelles jusqu'à validation ou archivage.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAppSubFilter('PENDING')}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                  appSubFilter === 'PENDING'
                    ? 'bg-[#D4AF37] text-black font-black'
                    : 'bg-black/5 dark:bg-white/5 text-gray-400 hover:text-white'
                }`}
              >
                En attente ({activePendingApps.length})
              </button>
              <button
                type="button"
                onClick={() => setAppSubFilter('ARCHIVED')}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                  appSubFilter === 'ARCHIVED'
                    ? 'bg-[#D4AF37] text-black font-black'
                    : 'bg-black/5 dark:bg-white/5 text-gray-400 hover:text-white'
                }`}
              >
                Archivées ({archivedApps.length})
              </button>
            </div>
          </div>

          {displayedApps.length === 0 ? (
            <div className="p-8 text-center bg-[#0A0D14] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] space-y-2 shadow-sm">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-50" />
              <p className="text-xs font-bold text-white light:text-[#1C1A17]">
                {appSubFilter === 'ARCHIVED' ? 'Aucune candidature archivée.' : 'Toutes les candidatures ont été traitées.'}
              </p>
            </div>
          ) : (
            displayedApps.map((app) => (
              <div key={app.id} className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 animate-in slide-in-from-bottom duration-200 shadow-sm">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center font-bold text-xs text-[#D4AF37]">
                      {app.userName.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-white light:text-[#1C1A17]">{app.userName}</h4>
                      <p className="text-[10px] text-gray-400 light:text-[#6B645C] font-mono">📍 {app.zone} • {app.userEmail}</p>
                    </div>
                  </div>
                  <span className="text-[9px] font-mono text-amber-400 light:text-amber-800 bg-amber-950/60 light:bg-amber-100 px-2 py-0.5 rounded-full border border-amber-800/60 light:border-amber-300">
                    {app.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-black/50 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-xs text-gray-300 light:text-[#38332E]">
                  <div className="space-y-1">
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] uppercase font-mono block">Identité Civile & Contact :</span>
                    <p className="font-extrabold text-[#D4AF37]">{app.fullName || app.userName}</p>
                    <p className="text-[11px] font-mono text-gray-400">📞 {app.phone || 'Non spécifié'}</p>
                    <p className="text-[11px] text-gray-400">🎂 Né(e) le : {app.birthDate || 'Non spécifié'}</p>
                    <p className="text-[11px] text-gray-400">💼 Profession : {app.profession || 'Non spécifié'}</p>
                    <p className="text-[10px] text-gray-500 mt-1 italic">
                      {app.consentAccepted ? '✓ Charte d\'exactitude acceptée et signée' : '✗ Signature manquante'}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] uppercase font-mono block">Adresse, Zone & Disponibilité :</span>
                    <p className="font-semibold">🏠 {app.residentialAddress || 'Non spécifiée'}</p>
                    <p className="text-gray-400">📍 Zone : {app.zone}</p>
                    <p className="text-gray-400">💬 Langues : {app.language || 'Non spécifié'}</p>
                    <p className="text-gray-400 font-mono text-[10px]">⏱ Dispo : {app.weeklyAvailability || 'Non spécifié'}</p>
                  </div>

                  <div className="space-y-1 sm:col-span-2 border-t border-gray-800/60 pt-2">
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] uppercase font-mono block">Contact d'Urgence :</span>
                    <p className="font-bold text-amber-400">🚨 {app.emergencyContactName || 'Non renseigné'} • 📞 {app.emergencyContactPhone || 'Non renseigné'}</p>
                  </div>

                  <div className="space-y-1 sm:col-span-2 border-t border-gray-800/60 pt-2">
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] uppercase font-mono block">Motivation :</span>
                    <p className="italic">"{app.motivation}"</p>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] uppercase font-mono block">Expérience AfriSOS / Secours :</span>
                    <p className="italic text-gray-400 light:text-[#6B645C]">"{app.experience || 'Non renseigné'}"</p>
                  </div>

                  {(app.idCardFrontUrl || app.idCardBackUrl || app.idCardUrl) && (
                    <div className="sm:col-span-2 pt-2 border-t border-gray-800/60 space-y-2">
                      <span className="text-[9px] text-amber-400 uppercase font-mono block font-bold">🔒 Pièces d'Identité Officielles (Accès strict Admin / Fondateur) :</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {app.idCardFrontUrl && (
                          <div className="relative rounded-xl overflow-hidden border border-gray-800/80 bg-black/40 p-2">
                            <span className="text-[9px] font-mono text-gray-400 block mb-1">RECTO :</span>
                            <IdentityImage 
                              objectKey={app.idCardFrontUrl} 
                              alt="Pièce d'identité Recto" 
                            />
                          </div>
                        )}
                        {app.idCardBackUrl && (
                          <div className="relative rounded-xl overflow-hidden border border-gray-800/80 bg-black/40 p-2">
                            <span className="text-[9px] font-mono text-gray-400 block mb-1">VERSO :</span>
                            <IdentityImage 
                              objectKey={app.idCardBackUrl} 
                              alt="Pièce d'identité Verso" 
                            />
                          </div>
                        )}
                        {app.idCardUrl && !app.idCardFrontUrl && !app.idCardBackUrl && (
                          <div className="relative rounded-xl overflow-hidden border border-gray-800/80 bg-black/40 p-2 sm:col-span-2">
                            <span className="text-[9px] font-mono text-gray-400 block mb-1">DOCUMENT :</span>
                            <IdentityImage 
                              objectKey={app.idCardUrl} 
                              alt="Pièce d'identité" 
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleReviewApp(app.id, 'APPROVED')}
                    className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 min-h-[44px]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Vérifier & Promouvoir</span>
                  </button>

                  <button
                    onClick={() => handleReviewApp(app.id, 'REJECTED')}
                    className="py-2.5 px-4 rounded-xl bg-gray-800 light:bg-[#EFEAE1] hover:bg-gray-700 light:hover:bg-[#E5E0D5] text-gray-300 light:text-[#1C1A17] font-bold text-xs min-h-[44px]"
                  >
                    Refuser
                  </button>

                  {isArchived(app.id) ? (
                    <button
                      onClick={async () => {
                        await unarchiveDoc(app.id);
                        triggerQuickAction('Candidature restaurée dans les demandes actives.');
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 font-bold text-xs min-h-[44px] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>Désarchiver</span>
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        await archiveDoc(app.id);
                        triggerQuickAction('Candidature archivée (retirée du badge sans suppression).');
                      }}
                      className="py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#EFEAE1] hover:bg-gray-700 text-gray-300 font-bold text-xs min-h-[44px] flex items-center justify-center gap-1.5 cursor-pointer"
                      title="Archiver cette candidature"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archiver</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB C: NET ACTIVITES */}
      {activeTab === 'activity' && (
        <div className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <Activity className="w-5 h-5 animate-pulse" />
            <h3 className="text-xs font-extrabold font-serif uppercase tracking-wider text-white light:text-[#1C1A17]">Activité du Réseau & Vérifications</h3>
          </div>

          <p className="text-xs text-gray-300 light:text-[#4A453E]">
            Journal temps réel des actions menées par les sentinelles sur le terrain (confirmations, signalements d'incidents et observations de vigilance).
          </p>

          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
            {recentActions.length === 0 ? (
              <p className="text-xs text-gray-500 light:text-[#78716A] italic py-4 text-center">Aucune activité récente du réseau.</p>
            ) : (
              recentActions.map((act) => {
                const associatedProfile = profiles.find(p => p.userId === act.userId);
                return (
                  <div key={act.id} className="p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E2DCD2] flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-gray-900 light:bg-[#EFEAE1] border border-gray-800 light:border-[#E2DCD2] flex items-center justify-center font-bold text-[10px] text-[#D4AF37]">
                        {associatedProfile?.userName.substring(0,2).toUpperCase() || 'ST'}
                      </div>
                      <div>
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="font-extrabold text-white light:text-[#1C1A17] text-[11px]">{associatedProfile?.userName || 'Sentinelle Terrain'}</span>
                          <span className="text-[8px] font-mono text-gray-500 light:text-[#78716A]">({associatedProfile?.sentinelId || 'Inconnu'})</span>
                        </div>
                        <span className="text-gray-300 light:text-[#4A453E] text-[11px] block">{act.details || act.type}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-mono text-[#D4AF37] block font-bold">+{act.xpAwarded} XP</span>
                      <span className="text-[9px] text-gray-500 light:text-[#78716A] font-mono block">
                        {new Date(act.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB D: AUDIT */}
      {activeTab === 'audit' && (
        <div className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Journal Supérieur d'Audit du Commandement</span>
            </h3>
            <button
              onClick={() => {
                loadData();
                triggerQuickAction('Actualisé');
              }}
              className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] hover:text-white light:hover:text-[#1C1A17] text-gray-400 light:text-[#6B645C] min-h-[36px] min-w-[36px] flex items-center justify-center"
              title="Actualiser"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-gray-500 light:text-[#78716A] italic py-4 text-center">Aucun événement d'audit enregistré.</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E2DCD2] flex items-start justify-between text-xs gap-2">
                  <div className="space-y-0.5">
                    <span className="font-bold text-gray-200 light:text-[#1C1A17] block">{log.action}</span>
                    <span className="text-[9px] text-gray-500 light:text-[#78716A] font-mono block">
                      Par : {log.actorUidOrEmail} • {new Date(log.timestamp).toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <span className="text-[8px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-1.5 py-0.5 rounded border border-[#D4AF37]/20 shrink-0">
                    SÉCURISÉ
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB E: CONFIGURATION */}
      {activeTab === 'config' && (
        <div className="p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-6 shadow-sm text-white light:text-[#1C1A17]">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E2DCD2] pb-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-4 h-4" />
                <span>Configuration de Recrutement & Règles des Sentinelles</span>
              </h3>
              <p className="text-[11px] text-gray-400 light:text-[#6B645C] mt-1">
                Ajustez les critères d'éligibilité pour les citoyens et gérez l'activation de la règle stricte communautaire.
              </p>
            </div>
            <button
              onClick={() => {
                loadData();
                triggerQuickAction('Actualisé');
              }}
              className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] hover:text-white light:hover:text-[#1C1A17] text-gray-400 light:text-[#6B645C] min-h-[36px] min-w-[36px] flex items-center justify-center"
              title="Actualiser"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSaveConfig} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 4 Seuils de Candidature */}
            <div className="lg:col-span-2 space-y-4 bg-black/40 light:bg-[#FAF7F0] p-4 rounded-2xl border border-gray-800/80 light:border-[#E2DCD2]">
              <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                1. Seuils d'Éligibilité des Citoyens
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#6B645C] leading-relaxed">
                Ces seuils s'appliquent immédiatement à l'affichage des barres de progression et à la vérification d'éligibilité réelle de tous les citoyens qui postulent.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-300 light:text-[#4A453E] block">
                    Signalements publiés minimum
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={config.minReports}
                    onChange={(e) => setConfig({ ...config, minReports: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-950 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-black focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-300 light:text-[#4A453E] block">
                    Signalements confirmés minimum
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={config.minConfirmed}
                    onChange={(e) => setConfig({ ...config, minConfirmed: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-950 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-black focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-300 light:text-[#4A453E] block">
                    Trust Score minimum (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={config.minTrustScore}
                    onChange={(e) => setConfig({ ...config, minTrustScore: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-950 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-black focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-300 light:text-[#4A453E] block">
                    Ancienneté minimale du compte (jours)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={config.minAccountAgeDays}
                    onChange={(e) => setConfig({ ...config, minAccountAgeDays: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-950 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-black focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
            </div>

            {/* Règle transitoire bêta */}
            <div className="space-y-4 bg-black/40 light:bg-[#FAF7F0] p-4 rounded-2xl border border-gray-800/80 light:border-[#E2DCD2]">
              <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                2. Validation Communautaire Bêta
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#6B645C] leading-relaxed">
                Règle stricte : la moitié des confirmations doivent être émises par des Sentinelles actives.
              </p>

              <div className="space-y-3 pt-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-300 light:text-[#4A453E] block">
                    Seuil d'activation auto (Sentinelles actives/zone)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={config.betaSentinelsThreshold ?? 5}
                    onChange={(e) => setConfig({ ...config, betaSentinelsThreshold: parseInt(e.target.value) || 5 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-950 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-black focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {/* Forcer l'activation */}
                <div className="flex items-start gap-2.5 pt-2">
                  <input
                    type="checkbox"
                    id="forceStrictRule"
                    checked={config.forceStrictRule}
                    onChange={(e) => setConfig({ 
                      ...config, 
                      forceStrictRule: e.target.checked,
                      disableStrictRule: e.target.checked ? false : config.disableStrictRule
                    })}
                    className="mt-0.5 rounded border-gray-700 text-[#D4AF37] focus:ring-[#D4AF37] bg-gray-950"
                  />
                  <label htmlFor="forceStrictRule" className="text-xs font-semibold text-gray-200 light:text-[#1C1A17] select-none cursor-pointer">
                    Force l'activation de la règle stricte
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] font-normal block mt-0.5">
                      Active immédiatement la règle, même si la zone a moins de {config.betaSentinelsThreshold ?? 5} Sentinelles actives.
                    </span>
                  </label>
                </div>

                {/* Désactiver complètement */}
                <div className="flex items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="disableStrictRule"
                    checked={config.disableStrictRule}
                    onChange={(e) => setConfig({ 
                      ...config, 
                      disableStrictRule: e.target.checked,
                      forceStrictRule: e.target.checked ? false : config.forceStrictRule
                    })}
                    className="mt-0.5 rounded border-gray-700 text-[#D4AF37] focus:ring-[#D4AF37] bg-gray-950"
                  />
                  <label htmlFor="disableStrictRule" className="text-xs font-semibold text-gray-200 light:text-[#1C1A17] select-none cursor-pointer">
                    Désactive complètement la règle stricte
                    <span className="text-[10px] text-gray-500 light:text-[#78716A] font-normal block mt-0.5">
                      Désactive la règle stricte globale, permettant à n'importe quel citoyen de valider des incidents à 100%.
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Zone tracking and Save action */}
            <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              <div className="md:col-span-2 space-y-3 bg-black/40 light:bg-[#FAF7F0] p-4 rounded-2xl border border-gray-800/80 light:border-[#E2DCD2]">
                <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#D4AF37]" />
                  <span>Réseau actif par Zone de Veille</span>
                </h4>
                <p className="text-[11px] text-gray-400 light:text-[#6B645C] leading-relaxed">
                  Consultez la densité actuelle de Sentinelles actives par zone pour anticiper le passage automatique en mode strict.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {Object.keys(activeSentinelsByZone).length === 0 ? (
                    <p className="text-xs text-gray-500 italic">Aucune Sentinelle active dans la base actuellement.</p>
                  ) : (
                    Object.entries(activeSentinelsByZone).map(([zone, count]) => {
                      const isStrict = !config.disableStrictRule && (config.forceStrictRule || count >= (config.betaSentinelsThreshold ?? 5));
                      return (
                        <div key={zone} className="p-2 rounded-xl bg-black/60 light:bg-white border border-gray-800/80 light:border-[#E2DCD2] flex items-center justify-between text-xs">
                          <span className="font-bold text-gray-300 light:text-black truncate pr-2">{zone}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-extrabold text-[#D4AF37] font-mono">{count} active{count > 1 ? 's' : ''}</span>
                            <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                              isStrict 
                                ? 'bg-emerald-950/50 light:bg-emerald-100 text-emerald-400 light:text-emerald-800' 
                                : 'bg-amber-950/50 light:bg-amber-100 text-amber-400 light:text-amber-800'
                            }`}>
                              {isStrict ? 'STRICT' : 'BÊTA'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Action Button & Summary info */}
              <div className="flex flex-col justify-between bg-black/40 light:bg-[#FAF7F0] p-4 rounded-2xl border border-gray-800/80 light:border-[#E2DCD2]">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-white light:text-black uppercase tracking-wider font-mono">État du Déploiement</h4>
                  <div className="p-2.5 rounded-xl bg-gray-900/60 light:bg-white border border-gray-800 light:border-[#E2DCD2] text-[11px] text-gray-300 light:text-[#4A453E] space-y-1">
                    <p className="flex justify-between">
                      <span>Statut global :</span>
                      <span className="font-bold text-[#D4AF37]">Opérationnel</span>
                    </p>
                    <p className="flex justify-between">
                      <span>Règles strictes :</span>
                      <span className={`font-bold ${config.disableStrictRule ? 'text-red-400' : 'text-emerald-400'}`}>
                        {config.disableStrictRule ? 'Désactivées' : 'Actives'}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="w-full mt-4 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs transition-all shadow flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSavingConfig ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Enregistrement...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Enregistrer la Configuration</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 1: ADD (CREATE) SENTINEL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] light:bg-[#FFFFFF] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-150 text-white light:text-[#1C1A17]">
            <button
              onClick={() => setShowCreateModal(false)}
              className="absolute top-4 right-4 text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-black p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Crown className="w-5 h-5" />
              <h4 className="text-sm font-black uppercase font-serif">Création/Promotion d'une Sentinelle</h4>
            </div>

            <p className="text-xs text-gray-300 light:text-[#4A453E] leading-relaxed">
              Enregistre formellement une nouvelle sentinelle avec ID matricule unique, une zone assignée et une priorité opérationnelle.
            </p>

            <form onSubmit={handleCreateSentinel} className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Nom Complet</label>
                <input
                  type="text"
                  placeholder="Ex: Babacar Ndiaye"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Adresse Email (Unique)</label>
                <input
                  type="email"
                  placeholder="Ex: identifiant-citoyen"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Zone Primaire</label>
                  <select
                    value={createForm.primaryZone}
                    onChange={(e) => setCreateForm({ ...createForm, primaryZone: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
                  >
                    <option value="Abidjan - Cocody">Abidjan - Cocody</option>
                    <option value="Abidjan - Plateau">Abidjan - Plateau</option>
                    <option value="Abidjan - Yopougon">Abidjan - Yopougon</option>
                    <option value="Abidjan - Abobo">Abidjan - Abobo</option>
                    <option value="Abidjan - Marcory">Abidjan - Marcory</option>
                    <option value="Abidjan - Treichville">Abidjan - Treichville</option>
                    <option value="Abidjan - Koumassi">Abidjan - Koumassi</option>
                    <option value="Abidjan - Port-Bouët">Abidjan - Port-Bouët</option>
                    <option value="Abidjan - Bingerville">Abidjan - Bingerville</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Priorité Initiale</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value as any })}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
                  >
                    <option value="LOW">LOW</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">XP de Départ</label>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={createForm.xp}
                  onChange={(e) => setCreateForm({ ...createForm, xp: parseInt(e.target.value) || 0 })}
                  className="w-full px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-900 light:bg-[#EFEAE1] hover:bg-gray-800 text-gray-400 light:text-[#1C1A17] font-bold min-h-[44px]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold flex items-center justify-center gap-1 hover:bg-[#F5D061] min-h-[44px]"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Activer Profil</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: FORMAL REHABILITATION PROCEDURE */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] light:bg-[#FFFFFF] border-2 border-amber-500 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-150 text-white light:text-[#1C1A17]">
            <button
              onClick={() => {
                setShowRestoreModal(false);
                setSentinelToRestore(null);
              }}
              className="absolute top-4 right-4 text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-black p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-amber-500">
              <AlertTriangle className="w-6 h-6 animate-bounce" />
              <h4 className="text-sm font-black uppercase font-serif">Procédure Formelle de Réhabilitation</h4>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-950/20 light:bg-amber-50 border border-amber-500/30 text-xs text-amber-200 light:text-amber-900 leading-relaxed">
              <strong>Règle Système :</strong> Le passage d'une Sentinelle du statut <strong>REVOKED</strong> (Révoqué) au statut <strong>ACTIVE</strong> ne peut pas s'opérer directement pour des motifs de sécurité. Le fondateur doit obligatoirement expliciter la justification de cette dérogation et enregistrer l'acte dans le journal d'audit supérieur.
            </div>

            <form onSubmit={handleExecuteRestore} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <span className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Candidat réhabilité :</span>
                <p className="text-white light:text-[#1C1A17] font-extrabold text-sm">{sentinelToRestore?.userName} ({sentinelToRestore?.sentinelId})</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-gray-400 light:text-[#6B645C] font-mono text-[10px] block uppercase">Justification officielle du décret :</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Explications motivant le rétablissement exceptionnel de la sentinelle..."
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] focus:border-[#D4AF37] focus:outline-none resize-none font-sans"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRestoreModal(false);
                    setSentinelToRestore(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-gray-900 light:bg-[#EFEAE1] hover:bg-gray-800 text-gray-400 light:text-[#1C1A17] font-bold min-h-[44px]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 text-black font-extrabold flex items-center justify-center gap-1 hover:bg-amber-400 min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Promulguer Décret</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: PROFILE DETAIL CONTROL BOARD */}
      {selectedProfile && (
        <div className="fixed inset-0 z-45 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] light:bg-[#FFFFFF] border border-[#D4AF37]/50 rounded-3xl p-5 w-full max-w-lg space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto text-white light:text-[#1C1A17]">
            
            <button
              onClick={() => setSelectedProfile(null)}
              className="absolute top-4 right-4 text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-black p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] z-10 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header Profile Info */}
            <div className="flex items-center gap-3">
              <img 
                src={selectedProfile.avatar} 
                alt={selectedProfile.userName}
                className="w-12 h-12 rounded-2xl object-cover border border-[#D4AF37]"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-black text-white light:text-[#1C1A17] font-serif">{selectedProfile.userName}</h4>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-gray-900 light:bg-[#EFEAE1] border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] uppercase">
                    {selectedProfile.sentinelId}
                  </span>
                </div>
                <p className="text-xs text-[#D4AF37] font-mono">ID unique : {selectedProfile.userId}</p>
              </div>
            </div>

            {/* Main Stats Summary */}
            <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-center text-xs">
              <div>
                <span className="text-[9px] text-gray-500 light:text-[#78716A] block">SCORE FIABILITÉ</span>
                <span className="font-extrabold text-emerald-400 light:text-emerald-700 font-mono text-sm">{selectedProfile.trustScore}%</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 light:text-[#78716A] block">XP EXPÉRIENCE</span>
                <span className="font-extrabold text-[#D4AF37] font-mono text-sm">{selectedProfile.xp} pts</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 light:text-[#78716A] block">RANG SYSTÈME</span>
                <span className="font-extrabold text-white light:text-[#1C1A17] truncate block text-[10px] pt-0.5">{selectedProfile.rankTitle.replace(/[^\w\s-]/gi, '')}</span>
              </div>
            </div>

            {/* Priority & Status Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Priority Selector */}
              <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] space-y-1.5">
                <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#6B645C] uppercase tracking-wider block">Priorité Opérationnelle</span>
                <select
                  value={selectedProfile.priority}
                  onChange={(e) => handlePriorityChange(selectedProfile.userId, e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E2DCD2] text-white light:text-[#1C1A17] font-mono text-xs focus:outline-none focus:border-[#D4AF37] min-h-[44px]"
                >
                  <option value="LOW">LOW (Basse)</option>
                  <option value="NORMAL">NORMAL (Standard)</option>
                  <option value="HIGH">HIGH (Élevée)</option>
                  <option value="CRITICAL">CRITICAL (Critique)</option>
                </select>
              </div>

              {/* Status Selector */}
              <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] space-y-1.5">
                <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#6B645C] uppercase tracking-wider block">Changer Statut</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {selectedProfile.status !== 'ACTIVE' && (
                    <button
                      onClick={() => handleStatusChange(selectedProfile.userId, 'ACTIVE')}
                      className="px-2.5 py-2 rounded-xl bg-emerald-950/60 light:bg-emerald-100 hover:bg-emerald-900 light:hover:bg-emerald-200 border border-emerald-800 light:border-emerald-300 text-emerald-400 light:text-emerald-800 font-bold text-[10px] min-h-[40px]"
                    >
                      🟢 Activer
                    </button>
                  )}
                  {selectedProfile.status !== 'PAUSED' && (
                    <button
                      onClick={() => handleStatusChange(selectedProfile.userId, 'PAUSED')}
                      className="px-2.5 py-2 rounded-xl bg-orange-950/60 light:bg-amber-100 hover:bg-orange-900 light:hover:bg-amber-200 border border-orange-800 light:border-amber-300 text-orange-400 light:text-amber-800 font-bold text-[10px] min-h-[40px]"
                    >
                      🟠 Pause
                    </button>
                  )}
                  {selectedProfile.status !== 'SUSPENDED' && (
                    <button
                      onClick={() => handleStatusChange(selectedProfile.userId, 'SUSPENDED')}
                      className="px-2.5 py-2 rounded-xl bg-red-950/60 light:bg-rose-100 hover:bg-red-900 light:hover:bg-rose-200 border border-red-800 light:border-rose-300 text-red-400 light:text-rose-800 font-bold text-[10px] min-h-[40px]"
                    >
                      🔴 Suspendre
                    </button>
                  )}
                  {selectedProfile.status !== 'REVOKED' && (
                    <button
                      onClick={() => handleStatusChange(selectedProfile.userId, 'REVOKED')}
                      className="px-2.5 py-2 rounded-xl bg-gray-900 light:bg-[#EFEAE1] hover:bg-red-950 light:hover:bg-red-100 border border-gray-800 light:border-[#E2DCD2] hover:border-red-800 hover:text-red-400 text-gray-400 light:text-[#1C1A17] font-bold text-[10px] col-span-2 sm:col-span-1 min-h-[40px]"
                    >
                      💀 Révoquer
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* If Revoked warning message */}
            {selectedProfile.status === 'REVOKED' && (
              <div className="p-3 rounded-2xl bg-red-950/30 light:bg-rose-50 border border-red-900 light:border-rose-300 text-[11px] text-red-300 light:text-rose-900 leading-relaxed flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <div>
                  <strong>Statut Révoqué :</strong> Ce profil a fait l'objet d'un retrait d'accréditation. Une réactivation nécessite une procédure de réhabilitation explicite. Cliquez sur "🟢 Activer" ci-dessus pour engager la procédure.
                </div>
              </div>
            )}

            {/* Zone Assignation Engine */}
            <div className="p-4 rounded-3xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] space-y-3">
              <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase tracking-wider block">Assignation des Secteurs Urbains</span>
              
              <div className="flex flex-wrap gap-1.5">
                {selectedProfile.assignedZones && selectedProfile.assignedZones.length > 0 ? (
                  selectedProfile.assignedZones.map((z, idx) => (
                    <span 
                      key={idx} 
                      className="text-[10px] font-mono bg-gray-900 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] text-gray-200 light:text-[#1C1A17] pl-2.5 pr-1.5 py-1 rounded-xl flex items-center gap-1.5 shadow"
                    >
                      <span>📍 {z}</span>
                      <button
                        onClick={() => handleRemoveZone(selectedProfile.userId, z)}
                        className="p-1 rounded bg-black/40 light:bg-[#EFEAE1] text-gray-400 hover:text-rose-500"
                        title="Désassigner"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-gray-500 light:text-[#78716A] italic text-xs">Aucune zone de terrain assignée actuellement.</span>
                )}
              </div>

              {/* Quick Assign zone input form */}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex: Abidjan - Plateau..."
                  value={newZoneInput}
                  onChange={(e) => setNewZoneInput(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-[#1C1A17] placeholder-gray-500 light:placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] min-h-[44px]"
                />
                <button
                  onClick={() => handleAddZone(selectedProfile.userId)}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-black hover:bg-[#F5D061] flex items-center gap-1 min-h-[44px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Assigner</span>
                </button>
              </div>
            </div>

            {/* Assignment History Logs Timeline */}
            <div className="p-4 rounded-3xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] space-y-3">
              <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#6B645C] uppercase tracking-wider block">Historique d'Assignation</span>
              
              <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                {selectedProfile.assignmentHistory && selectedProfile.assignmentHistory.length > 0 ? (
                  selectedProfile.assignmentHistory.map((hist, idx) => (
                    <div key={idx} className="flex items-start justify-between text-[11px] py-1.5 border-b border-gray-800/50 light:border-[#E2DCD2] last:border-0 font-mono">
                      <div className="space-y-0.5">
                        <span className={`font-bold ${hist.action === 'ASSIGN' ? 'text-emerald-400 light:text-emerald-700' : 'text-rose-400 light:text-rose-700'}`}>
                          {hist.action === 'ASSIGN' ? '✓ Assignation' : '✕ Retrait'} : {hist.zone}
                        </span>
                        <span className="text-[9px] text-gray-500 light:text-[#78716A] block">Par : {hist.by}</span>
                      </div>
                      <span className="text-gray-500 light:text-[#78716A] text-[9px]">
                        {new Date(hist.assignedAt).toLocaleDateString('fr-FR')} {new Date(hist.assignedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-gray-500 light:text-[#78716A] italic">Aucun transfert de zone historique.</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-1 border-t border-gray-800/50 light:border-[#E2DCD2]">
              <button
                onClick={() => {
                  grantFounderBadgeToSentinel(selectedProfile.userId, selectedProfile.userName);
                  triggerQuickAction(`✓ Médaille d'Or du Fondateur décernée à ${selectedProfile.userName}`);
                }}
                className="flex-1 py-2.5 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-white light:text-[#1C1A17] font-mono font-extrabold text-[11px] flex items-center justify-center gap-1 hover:border-[#D4AF37]/50 min-h-[44px]"
              >
                <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Décerner Médaille d'Or</span>
              </button>

              <button
                onClick={() => setSelectedProfile(null)}
                className="py-2.5 px-5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-[11px] min-h-[44px]"
              >
                Fermer
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
