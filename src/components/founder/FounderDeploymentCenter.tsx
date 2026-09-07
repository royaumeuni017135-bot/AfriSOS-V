import React, { useState, useMemo, useEffect } from 'react';
import { 
  Rocket, 
  Search, 
  CheckCircle2, 
  Wrench, 
  Ban, 
  EyeOff, 
  RotateCcw, 
  Save, 
  X, 
  Globe, 
  Users, 
  UserCheck, 
  Sparkles, 
  Compass, 
  Briefcase, 
  AlertOctagon, 
  HelpCircle, 
  Server, 
  Crown,
  ChevronRight,
  ChevronDown,
  Layers,
  Info,
  Check,
  Shield,
  MessageSquare,
  Lock,
  Flag,
  History,
  Clock,
  Activity
} from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { AuditLogRepository } from '../../repositories/AuditLogRepository';
import { DeploymentAuditLog } from '../../types/auditLog';
import { 
  SystemModuleConfig, 
  ModuleStatus, 
  ModuleCategory 
} from '../../types/moduleRegistry';
import { CountryConfig, CountryStatus } from '../../types/countryRegistry';

const CATEGORIES: { id: ModuleCategory | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'Toutes les catégories', icon: Layers },
  { id: 'core', label: 'Cœur & Navigation', icon: Globe },
  { id: 'safety', label: 'Sécurité & Alertes', icon: AlertOctagon },
  { id: 'intelligence', label: 'Intelligence & IA', icon: Sparkles },
  { id: 'mobility', label: 'Mobilité & Trajets', icon: Compass },
  { id: 'community', label: 'Communauté & Sentinelles', icon: Users },
  { id: 'services', label: 'Services & Dépannage', icon: Wrench },
  { id: 'business', label: 'Espace Pro & Flottes', icon: Briefcase },
  { id: 'account', label: 'Profil & Citoyen', icon: UserCheck },
  { id: 'support', label: 'Assistance & FAQ', icon: HelpCircle },
  { id: 'system', label: 'Système & Diagnostic', icon: Server },
  { id: 'founder', label: 'Commandement Suprême', icon: Crown }
];

const MODULE_STATUS_OPTIONS: { status: ModuleStatus; label: string; desc: string; icon: any; color: string; bg: string; border: string }[] = [
  { 
    status: 'ACTIVE', 
    label: 'Actif', 
    desc: 'Module pleinement opérationnel pour les utilisateurs.',
    icon: CheckCircle2,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30'
  },
  { 
    status: 'COMING_SOON', 
    label: 'Bientôt disponible', 
    desc: 'Affiche un badge teaser et un écran propre d\'annonce.',
    icon: Sparkles,
    color: 'text-[#D4AF37]',
    bg: 'bg-[#D4AF37]/10',
    border: 'border-[#D4AF37]/30'
  },
  { 
    status: 'MAINTENANCE', 
    label: 'En maintenance', 
    desc: 'Affiche un écran de maintenance avec message d\'explication.',
    icon: Wrench,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30'
  },
  { 
    status: 'INACTIVE', 
    label: 'Désactivé', 
    desc: 'Accès totalement bloqué et masqué des flux.',
    icon: Ban,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30'
  },
  { 
    status: 'HIDDEN', 
    label: 'Masqué', 
    desc: 'Invisible dans l\'ensemble de l\'interface sans espace vide.',
    icon: EyeOff,
    color: 'text-gray-400',
    bg: 'bg-gray-800/40',
    border: 'border-gray-700'
  }
];

const COUNTRY_STATUS_OPTIONS: { status: CountryStatus; label: string; desc: string; icon: any; color: string; bg: string; border: string }[] = [
  { 
    status: 'ACTIVE', 
    label: 'Actif', 
    desc: 'Territoire ouvert, communes et villes accessibles aux citoyens.',
    icon: CheckCircle2,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30'
  },
  { 
    status: 'COMING_SOON', 
    label: 'Bientôt disponible', 
    desc: 'Affiche le statut de déploiement en cours.',
    icon: Sparkles,
    color: 'text-[#D4AF37]',
    bg: 'bg-[#D4AF37]/10',
    border: 'border-[#D4AF37]/30'
  },
  { 
    status: 'MAINTENANCE', 
    label: 'En maintenance', 
    desc: 'Suspension temporaire du réseau territorial pour travaux.',
    icon: Wrench,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30'
  },
  { 
    status: 'INACTIVE', 
    label: 'Désactivé', 
    desc: 'Pays désactivé dans l\'administration.',
    icon: Ban,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30'
  },
  { 
    status: 'HIDDEN', 
    label: 'Masqué', 
    desc: 'Totalement invisible du sélecteur de pays citoyen.',
    icon: EyeOff,
    color: 'text-gray-400',
    bg: 'bg-gray-800/40',
    border: 'border-gray-700'
  }
];

export const FounderDeploymentCenter: React.FC = () => {
  const { firebaseUser, user } = useAuth();
  const { 
    modulesList, 
    stats, 
    updateModule, 
    resetModule, 
    resetAllModules 
  } = useModuleRegistry();

  const {
    countriesList,
    updateCountry,
    resetCountry
  } = useCountryRegistry();

  // Founder Email Verification Guard
  const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isSuperFounder = currentUserEmail === 'jhs.kmj7@gmail.com';

  // Navigation Tabs in Deployment Center
  const [activeCenterTab, setActiveCenterTab] = useState<'modules' | 'countries' | 'audit'>('modules');

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<DeploymentAuditLog[]>([]);

  useEffect(() => {
    const unsub = AuditLogRepository.subscribeRecentLogs((logs) => {
      setAuditLogs(logs);
    }, 40);
    return () => unsub();
  }, []);

  // Accordion state: only ONE item expanded at a time
  const [openModuleId, setOpenModuleId] = useState<string | null>(null);
  const [openCountryCode, setOpenCountryCode] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<ModuleStatus | 'ALL'>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<ModuleCategory | 'all'>('all');

  // Form draft state for currently open module
  const [moduleDrafts, setModuleDrafts] = useState<Record<string, Partial<SystemModuleConfig>>>({});
  
  // Form draft state for currently open country
  const [countryDrafts, setCountryDrafts] = useState<Record<string, Partial<CountryConfig>>>({});

  // Loading / Toast state
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Toggle module accordion
  const toggleModuleAccordion = (mod: SystemModuleConfig) => {
    if (openModuleId === mod.id) {
      setOpenModuleId(null);
    } else {
      setOpenModuleId(mod.id);
      // Initialize draft if not set
      if (!moduleDrafts[mod.id]) {
        setModuleDrafts(prev => ({
          ...prev,
          [mod.id]: {
            status: mod.status,
            allowGuest: mod.allowGuest,
            allowUser: mod.allowUser,
            allowedRoles: [...(mod.allowedRoles || [])],
            showInNav: mod.showInNav,
            showInDrawer: mod.showInDrawer,
            showInExplore: mod.showInExplore,
            showInProfile: mod.showInProfile,
            showInHome: mod.showInHome,
            maintenanceMessage: mod.maintenanceMessage || '',
            comingSoonMessage: mod.comingSoonMessage || ''
          }
        }));
      }
    }
  };

  // Toggle country accordion
  const toggleCountryAccordion = (country: CountryConfig) => {
    if (openCountryCode === country.code) {
      setOpenCountryCode(null);
    } else {
      setOpenCountryCode(country.code);
      if (!countryDrafts[country.code]) {
        setCountryDrafts(prev => ({
          ...prev,
          [country.code]: {
            status: country.status,
            statusBadge: country.statusBadge || '',
            announcement: country.announcement || ''
          }
        }));
      }
    }
  };

  // Save Module Config
  const handleSaveModule = async (mod: SystemModuleConfig) => {
    if (!isSuperFounder) {
      showToast('Action réservée exclusivement au Fondateur (jhs.kmj7@gmail.com)');
      return;
    }

    const draft = moduleDrafts[mod.id] || {};
    setSavingId(mod.id);
    try {
      await updateModule(mod.id, draft);
      setSavingId(null);
      showToast(`Module "${mod.name}" mis à jour avec succès.`);
    } catch (err) {
      setSavingId(null);
      showToast('Erreur de sauvegarde Firestore.');
    }
  };

  // Save Country Config
  const handleSaveCountry = async (country: CountryConfig) => {
    if (!isSuperFounder) {
      showToast('Action réservée exclusivement au Fondateur (jhs.kmj7@gmail.com)');
      return;
    }

    const draft = countryDrafts[country.code] || {};
    setSavingId(country.code);
    try {
      await updateCountry(country.code, draft);
      setSavingId(null);
      showToast(`Territoire ${country.name} mis à jour avec succès.`);
    } catch (err) {
      setSavingId(null);
      showToast('Erreur de sauvegarde du territoire.');
    }
  };

  // Reset Module
  const handleResetModule = async (mod: SystemModuleConfig) => {
    if (!isSuperFounder) return;
    if (window.confirm(`Réinitialiser le module "${mod.name}" aux valeurs par défaut ?`)) {
      setSavingId(mod.id);
      try {
        await resetModule(mod.id);
        setSavingId(null);
        setOpenModuleId(null);
        showToast(`"${mod.name}" a été réinitialisé.`);
      } catch (err) {
        setSavingId(null);
        showToast('Erreur lors de la réinitialisation.');
      }
    }
  };

  // Reset Country
  const handleResetCountry = async (country: CountryConfig) => {
    if (!isSuperFounder) return;
    if (window.confirm(`Réinitialiser le territoire "${country.name}" ?`)) {
      setSavingId(country.code);
      try {
        await resetCountry(country.code);
        setSavingId(null);
        setOpenCountryCode(null);
        showToast(`Territoire ${country.name} réinitialisé.`);
      } catch (err) {
        setSavingId(null);
        showToast('Erreur de réinitialisation.');
      }
    }
  };

  // Reset All Modules
  const handleResetAll = async () => {
    if (!isSuperFounder) return;
    if (window.confirm('ATTENTION : Rétablir TOUS les modules à leurs valeurs d\'origine ?')) {
      try {
        await resetAllModules();
        showToast('Tous les modules ont été réinitialisés.');
      } catch (err) {
        showToast('Erreur lors de la réinitialisation globale.');
      }
    }
  };

  // Filtered modules list
  const filteredModules = useMemo(() => {
    return modulesList.filter((mod) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = mod.name.toLowerCase().includes(q);
        const matchesDesc = (mod.description || '').toLowerCase().includes(q) || (mod.shortDescription || '').toLowerCase().includes(q);
        const matchesRoute = (mod.route || '').toLowerCase().includes(q);
        const matchesCategory = (mod.category || '').toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesRoute && !matchesCategory) return false;
      }
      if (selectedStatusFilter !== 'ALL' && mod.status !== selectedStatusFilter) return false;
      if (selectedCategoryFilter !== 'all' && mod.category !== selectedCategoryFilter) return false;
      return true;
    });
  }, [modulesList, searchQuery, selectedStatusFilter, selectedCategoryFilter]);

  // Status badge helper
  const getModuleStatusBadge = (status: ModuleStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-black font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>ACTIF</span>
          </span>
        );
      case 'COMING_SOON':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-black font-mono">
            <Sparkles className="w-3 h-3" />
            <span>BIENTÔT DISPO</span>
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-black font-mono">
            <Wrench className="w-3 h-3" />
            <span>MAINTENANCE</span>
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 text-[10px] font-black font-mono">
            <Ban className="w-3 h-3" />
            <span>DÉSACTIVÉ</span>
          </span>
        );
      case 'HIDDEN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-700/40 text-gray-400 border border-gray-600/30 text-[10px] font-black font-mono">
            <EyeOff className="w-3 h-3" />
            <span>MASQUÉ</span>
          </span>
        );
    }
  };

  const getCountryStatusBadge = (status: CountryStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-black font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>ACTIF</span>
          </span>
        );
      case 'COMING_SOON':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-black font-mono">
            <Sparkles className="w-3 h-3" />
            <span>BIENTÔT DISPO</span>
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-black font-mono">
            <Wrench className="w-3 h-3" />
            <span>MAINTENANCE</span>
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 text-[10px] font-black font-mono">
            <Ban className="w-3 h-3" />
            <span>DÉSACTIVÉ</span>
          </span>
        );
      case 'HIDDEN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-700/40 text-gray-400 border border-gray-600/30 text-[10px] font-black font-mono">
            <EyeOff className="w-3 h-3" />
            <span>MASQUÉ</span>
          </span>
        );
    }
  };

  const getCategoryIcon = (cat: ModuleCategory) => {
    switch (cat) {
      case 'core': return <Globe className="w-4 h-4 text-blue-400" />;
      case 'safety': return <AlertOctagon className="w-4 h-4 text-red-400" />;
      case 'intelligence': return <Sparkles className="w-4 h-4 text-[#D4AF37]" />;
      case 'mobility': return <Compass className="w-4 h-4 text-emerald-400" />;
      case 'community': return <Users className="w-4 h-4 text-purple-400" />;
      case 'services': return <Wrench className="w-4 h-4 text-amber-400" />;
      case 'business': return <Briefcase className="w-4 h-4 text-indigo-400" />;
      case 'account': return <UserCheck className="w-4 h-4 text-teal-400" />;
      case 'support': return <HelpCircle className="w-4 h-4 text-sky-400" />;
      case 'system': return <Server className="w-4 h-4 text-gray-400" />;
      case 'founder': return <Crown className="w-4 h-4 text-[#D4AF37]" />;
      default: return <Layers className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="w-full pb-28 space-y-4 animate-in fade-in duration-200">
      
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-2xl bg-black/90 text-[#D4AF37] border border-[#D4AF37]/50 shadow-2xl flex items-center gap-2 text-xs font-bold font-mono animate-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP HEADER & METRICS BAR */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-[#D4AF37]/30 shadow-xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#8C6D1F] text-black flex items-center justify-center font-black shadow-md">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black font-serif text-white light:text-[#171513] tracking-wide flex items-center gap-2">
                <span>CENTRE DE DÉPLOIEMENT V3</span>
              </h1>
              <p className="text-[10px] font-mono text-[#D4AF37] light:text-[#A98720] font-bold">
                Contrôle Central Opérationnel • Fondateur SOUVERAIN
              </p>
            </div>
          </div>

          {isSuperFounder && (
            <button
              onClick={handleResetAll}
              className="p-2 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-gray-400 hover:text-red-400 transition-colors text-xs flex items-center gap-1"
              title="Rétablir les modules par défaut"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[10px] font-mono font-bold">Rétablir</span>
            </button>
          )}
        </div>

        {/* METRICS COUNTER CARDS */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 pt-1">
          <div className="p-2.5 rounded-2xl bg-[#111624] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-center">
            <span className="text-xs sm:text-sm font-black font-mono text-white light:text-[#171513] block">
              {stats.total}
            </span>
            <span className="text-[9px] text-gray-400 light:text-[#6B6661] font-bold uppercase truncate block">
              Total
            </span>
          </div>

          <div 
            onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
            className={`p-2.5 rounded-2xl border text-center cursor-pointer transition-all ${
              selectedStatusFilter === 'ACTIVE'
                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-md'
                : 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400 hover:border-emerald-500/40'
            }`}
          >
            <span className="text-xs sm:text-sm font-black font-mono block">
              {stats.active}
            </span>
            <span className="text-[9px] font-bold uppercase truncate block">
              Actifs
            </span>
          </div>

          <div 
            onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'COMING_SOON' ? 'ALL' : 'COMING_SOON')}
            className={`p-2.5 rounded-2xl border text-center cursor-pointer transition-all ${
              selectedStatusFilter === 'COMING_SOON'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37] shadow-md'
                : 'bg-[#D4AF37]/5 border-[#D4AF37]/20 text-[#D4AF37] hover:border-[#D4AF37]/40'
            }`}
          >
            <span className="text-xs sm:text-sm font-black font-mono block">
              {stats.comingSoon}
            </span>
            <span className="text-[9px] font-bold uppercase truncate block">
              Bientôt
            </span>
          </div>

          <div 
            onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'MAINTENANCE' ? 'ALL' : 'MAINTENANCE')}
            className={`p-2.5 rounded-2xl border text-center cursor-pointer transition-all ${
              selectedStatusFilter === 'MAINTENANCE'
                ? 'bg-amber-500/20 border-amber-500 text-amber-400 shadow-md'
                : 'bg-amber-500/5 border-amber-500/20 text-amber-400 hover:border-amber-500/40'
            }`}
          >
            <span className="text-xs sm:text-sm font-black font-mono block">
              {stats.maintenance}
            </span>
            <span className="text-[9px] font-bold uppercase truncate block">
              Maint.
            </span>
          </div>

          <div 
            onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'INACTIVE' ? 'ALL' : 'INACTIVE')}
            className={`p-2.5 rounded-2xl border text-center cursor-pointer transition-all ${
              selectedStatusFilter === 'INACTIVE' || selectedStatusFilter === 'HIDDEN'
                ? 'bg-red-500/20 border-red-500 text-red-400 shadow-md'
                : 'bg-red-500/5 border-red-500/20 text-red-400 hover:border-red-500/40'
            }`}
          >
            <span className="text-xs sm:text-sm font-black font-mono block">
              {stats.inactive + stats.hidden}
            </span>
            <span className="text-[9px] font-bold uppercase truncate block">
              Bloqués
            </span>
          </div>
        </div>

        {/* TRIPLE SECTION TABS: MODULES vs PAYS & TERRITOIRES vs JOURNAL D'AUDIT */}
        <div className="grid grid-cols-3 gap-1.5 pt-2">
          <button
            onClick={() => setActiveCenterTab('modules')}
            className={`py-2.5 px-2 rounded-2xl text-[11px] font-black font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
              activeCenterTab === 'modules'
                ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 font-black'
                : 'bg-white/5 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="truncate">Modules ({modulesList.length})</span>
          </button>

          <button
            onClick={() => setActiveCenterTab('countries')}
            className={`py-2.5 px-2 rounded-2xl text-[11px] font-black font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
              activeCenterTab === 'countries'
                ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 font-black'
                : 'bg-white/5 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="truncate">Territoires ({countriesList.length})</span>
          </button>

          <button
            onClick={() => setActiveCenterTab('audit')}
            className={`py-2.5 px-2 rounded-2xl text-[11px] font-black font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
              activeCenterTab === 'audit'
                ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 font-black'
                : 'bg-white/5 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="truncate">Journal ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {/* SEARCH & FILTERS (FOR MODULES) */}
      {activeCenterTab === 'modules' && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un module, route, composant..."
              className="w-full pl-10 pr-10 py-3 rounded-2xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none shadow-sm transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-3.5 text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = selectedCategoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategoryFilter(cat.id)}
                  className={`py-1.5 px-3 rounded-xl text-[11px] font-mono font-bold whitespace-nowrap flex items-center gap-1.5 transition-all shrink-0 ${
                    isSelected
                      ? 'bg-[#D4AF37] text-black shadow-md font-black'
                      : 'bg-[#0E121E] light:bg-[#FFFFFF] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5] hover:border-gray-700'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 1 : MODULES DE L'APPLICATION (ACCORDÉON DEPLIABLE UN SEUL À LA FOIS) */}
      {activeCenterTab === 'modules' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-mono font-extrabold uppercase text-gray-400 light:text-[#6B6661]">
              Inventaire complet des modules ({filteredModules.length})
            </span>
            {(selectedStatusFilter !== 'ALL' || selectedCategoryFilter !== 'all' || searchQuery) && (
              <button
                onClick={() => {
                  setSelectedStatusFilter('ALL');
                  setSelectedCategoryFilter('all');
                  setSearchQuery('');
                }}
                className="text-[11px] font-mono font-bold text-[#D4AF37] hover:underline"
              >
                Effacer filtres
              </button>
            )}
          </div>

          {filteredModules.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800 text-center space-y-2">
              <Layers className="w-8 h-8 text-gray-600 mx-auto" />
              <h4 className="text-xs font-bold text-gray-300">Aucun module ne correspond</h4>
              <p className="text-[10px] text-gray-500">Essayez de modifier votre recherche ou vos filtres.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredModules.map((mod) => {
                const isOpen = openModuleId === mod.id;
                const draft = moduleDrafts[mod.id] || {
                  status: mod.status,
                  allowGuest: mod.allowGuest,
                  allowUser: mod.allowUser,
                  allowedRoles: [...(mod.allowedRoles || [])],
                  showInNav: mod.showInNav,
                  showInDrawer: mod.showInDrawer,
                  showInExplore: mod.showInExplore,
                  showInProfile: mod.showInProfile,
                  showInHome: mod.showInHome,
                  maintenanceMessage: mod.maintenanceMessage || '',
                  comingSoonMessage: mod.comingSoonMessage || ''
                };

                return (
                  <div
                    key={mod.id}
                    className={`rounded-3xl border transition-all overflow-hidden ${
                      isOpen
                        ? 'bg-[#0A0D18] light:bg-[#FAF7F0] border-[#D4AF37] shadow-xl'
                        : 'bg-[#080B12] light:bg-[#FFFFFF] border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 shadow-sm'
                    }`}
                  >
                    {/* ACCORDION HEADER (Compact Closed State) */}
                    <button
                      type="button"
                      onClick={() => toggleModuleAccordion(mod)}
                      className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Expand Icon: ▶ closed, ▼ open */}
                        <div className="p-1 rounded-lg bg-white/5 light:bg-[#F5F2EB] text-[#D4AF37] shrink-0">
                          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </div>

                        <div className="w-8 h-8 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center shrink-0">
                          {getCategoryIcon(mod.category)}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xs sm:text-sm font-black text-white light:text-[#171513] truncate">
                              {mod.name}
                            </h3>
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/5 light:bg-[#F0EDE4] text-gray-400 uppercase">
                              {mod.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 light:text-[#6B6661] truncate mt-0.5">
                            {mod.shortDescription || mod.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {getModuleStatusBadge(mod.status)}
                      </div>
                    </button>

                    {/* ACCORDION CONTENT (Open State) */}
                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-4 bg-black/20 light:bg-white animate-in fade-in duration-200">
                        
                        {/* Status Options */}
                        <div className="space-y-2">
                          <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                            Statut Opérationnel :
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {MODULE_STATUS_OPTIONS.map((opt) => {
                              const isSelected = draft.status === opt.status;
                              const Icon = opt.icon;
                              return (
                                <button
                                  type="button"
                                  key={opt.status}
                                  onClick={() => setModuleDrafts(prev => ({
                                    ...prev,
                                    [mod.id]: { ...draft, status: opt.status }
                                  }))}
                                  className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                                    isSelected
                                      ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                                      : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                                  }`}
                                >
                                  <div className={`p-1.5 rounded-xl ${opt.bg} ${opt.color}`}>
                                    <Icon className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-white light:text-[#171513]'}`}>
                                      {opt.label}
                                    </span>
                                    <span className="text-[9.5px] text-gray-400 block truncate">
                                      {opt.desc}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Custom Messages */}
                        {(draft.status === 'MAINTENANCE' || draft.status === 'COMING_SOON') && (
                          <div className="p-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                            <span className="text-xs font-bold text-[#D4AF37] block">
                              Message personnalisé aux citoyens :
                            </span>
                            {draft.status === 'MAINTENANCE' && (
                              <textarea
                                value={draft.maintenanceMessage || ''}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, maintenanceMessage: e.target.value }
                                }))}
                                placeholder="Message de maintenance..."
                                rows={2}
                                className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] outline-none"
                              />
                            )}
                            {draft.status === 'COMING_SOON' && (
                              <textarea
                                value={draft.comingSoonMessage || ''}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, comingSoonMessage: e.target.value }
                                }))}
                                placeholder="Message d'annonce bientôt disponible..."
                                rows={2}
                                className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] outline-none"
                              />
                            )}
                          </div>
                        )}

                        {/* Surface Visibility Toggles */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                            Surfaces d'affichage :
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                            <label className="flex items-center gap-2 p-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.showInNav)}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, showInNav: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-[#D4AF37] accent-[#D4AF37]"
                              />
                              <span className="font-medium text-white light:text-[#171513]">BottomNav</span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.showInDrawer)}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, showInDrawer: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-[#D4AF37] accent-[#D4AF37]"
                              />
                              <span className="font-medium text-white light:text-[#171513]">Menu Drawer</span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.showInHome)}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, showInHome: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-[#D4AF37] accent-[#D4AF37]"
                              />
                              <span className="font-medium text-white light:text-[#171513]">Accueil</span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.showInExplore)}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, showInExplore: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-[#D4AF37] accent-[#D4AF37]"
                              />
                              <span className="font-medium text-white light:text-[#171513]">Explore</span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.showInProfile)}
                                onChange={(e) => setModuleDrafts(prev => ({
                                  ...prev,
                                  [mod.id]: { ...draft, showInProfile: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-[#D4AF37] accent-[#D4AF37]"
                              />
                              <span className="font-medium text-white light:text-[#171513]">Profil</span>
                            </label>
                          </div>
                        </div>

                        {/* Technical Metadata */}
                        <div className="p-3 rounded-2xl bg-[#05070D] border border-gray-800 text-[10px] font-mono text-gray-400 space-y-1">
                          <div>Route: <strong className="text-white">/{mod.route}</strong></div>
                          <div>Composant: <strong className="text-white">&lt;{mod.componentName} /&gt;</strong></div>
                          <div>Dépendances: {mod.dependencies.join(', ')}</div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-2 pt-1">
                          {isSuperFounder && (
                            <button
                              type="button"
                              onClick={() => handleResetModule(mod)}
                              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-red-400 transition-colors"
                            >
                              Réinitialiser
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleSaveModule(mod)}
                            disabled={savingId === mod.id}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                          >
                            {savingId === mod.id ? (
                              <span>Enregistrement...</span>
                            ) : (
                              <>
                                <Save className="w-4 h-4" />
                                <span>Déployer la configuration</span>
                              </>
                            )}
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
      )}

      {/* SECTION 2 : 🌍 PAYS & TERRITOIRES (ACCORDÉON CONTRÔLE ADMINISTRATIF FONDATEUR) */}
      {activeCenterTab === 'countries' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h3 className="text-xs font-mono font-extrabold uppercase text-[#D4AF37] flex items-center gap-1.5">
                <Globe className="w-4 h-4" />
                <span>Gouvernance des Territoires ({countriesList.length})</span>
              </h3>
              <p className="text-[10px] text-gray-400">
                Pilotez la visibilité et l'état opérationnel de chaque pays sur l'application.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {countriesList.map((country) => {
              const isOpen = openCountryCode === country.code;
              const draft = countryDrafts[country.code] || {
                status: country.status,
                statusBadge: country.statusBadge || '',
                announcement: country.announcement || ''
              };

              return (
                <div
                  key={country.code}
                  className={`rounded-3xl border transition-all overflow-hidden ${
                    isOpen
                      ? 'bg-[#0A0D18] light:bg-[#FAF7F0] border-[#D4AF37] shadow-xl'
                      : 'bg-[#080B12] light:bg-[#FFFFFF] border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 shadow-sm'
                  }`}
                >
                  {/* ACCORDION HEADER FOR COUNTRY */}
                  <button
                    type="button"
                    onClick={() => toggleCountryAccordion(country)}
                    className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-1 rounded-lg bg-white/5 light:bg-[#F5F2EB] text-[#D4AF37] shrink-0">
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </div>

                      <span className="text-2xl shrink-0">{country.flag}</span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs sm:text-sm font-black text-white light:text-[#171513] truncate">
                            {country.name}
                          </h3>
                          <span className="text-[10px] font-mono text-gray-400">
                            ({country.code} • {country.phoneCode})
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 block truncate">
                          {country.availableCitiesCount ? `${country.availableCitiesCount} villes couvertes` : (country.region || 'Afrique')}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {getCountryStatusBadge(country.status)}
                    </div>
                  </button>

                  {/* ACCORDION CONTENT FOR COUNTRY */}
                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-4 bg-black/20 light:bg-white animate-in fade-in duration-200">
                      
                      {/* Status options */}
                      <div className="space-y-2">
                        <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                          Statut Administratif du Territoire :
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {COUNTRY_STATUS_OPTIONS.map((opt) => {
                            const isSelected = draft.status === opt.status;
                            const Icon = opt.icon;
                            return (
                              <button
                                type="button"
                                key={opt.status}
                                onClick={() => setCountryDrafts(prev => ({
                                  ...prev,
                                  [country.code]: { ...draft, status: opt.status }
                                }))}
                                className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                                  isSelected
                                    ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                                    : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                                }`}
                              >
                                <div className={`p-1.5 rounded-xl ${opt.bg} ${opt.color}`}>
                                  <Icon className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-white light:text-[#171513]'}`}>
                                    {opt.label}
                                  </span>
                                  <span className="text-[9.5px] text-gray-400 block truncate">
                                    {opt.desc}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Custom Status Badge Text */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-gray-400 uppercase block">
                          Texte du Badge d'État (ex: Bientôt disponible, En maintenance) :
                        </label>
                        <input
                          type="text"
                          value={draft.statusBadge || ''}
                          onChange={(e) => setCountryDrafts(prev => ({
                            ...prev,
                            [country.code]: { ...draft, statusBadge: e.target.value }
                          }))}
                          placeholder="Ex: Bientôt disponible Q4 2026..."
                          className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] outline-none"
                        />
                      </div>

                      {/* Announcement text */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-gray-400 uppercase block">
                          Message d'annonce ou d'information territoriale :
                        </label>
                        <textarea
                          value={draft.announcement || ''}
                          onChange={(e) => setCountryDrafts(prev => ({
                            ...prev,
                            [country.code]: { ...draft, announcement: e.target.value }
                          }))}
                          placeholder="Informations spécifiques au déploiement..."
                          rows={2}
                          className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] outline-none"
                        />
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        {isSuperFounder && (
                          <button
                            type="button"
                            onClick={() => handleResetCountry(country)}
                            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-red-400 transition-colors"
                          >
                            Réinitialiser
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleSaveCountry(country)}
                          disabled={savingId === country.code}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                        >
                          {savingId === country.code ? (
                            <span>Sauvegarde...</span>
                          ) : (
                            <>
                              <Save className="w-4 h-4" />
                              <span>Enregistrer le Territoire</span>
                            </>
                          )}
                        </button>
                      </div>

                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3 : 📜 JOURNAL D'AUDIT DU DÉPLOIEMENT */}
      {activeCenterTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h3 className="text-xs font-mono font-extrabold uppercase text-[#D4AF37] flex items-center gap-1.5">
                <History className="w-4 h-4" />
                <span>Journal d'Audit Immuable ({auditLogs.length})</span>
              </h3>
              <p className="text-[10px] text-gray-400">
                Traçabilité certifiée de chaque modification de déploiement effectuée par le Fondateur.
              </p>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-white/5 mx-auto flex items-center justify-center text-gray-400">
                <History className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-gray-300 light:text-[#171513]">Aucune entrée d'audit pour le moment</p>
              <p className="text-[11px] text-gray-500">Les modifications de statut de modules et de pays seront enregistrées ici en temps réel.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log, index) => {
                const isModule = log.targetType === 'MODULE';
                const formattedDate = new Date(log.timestamp).toLocaleString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                });

                return (
                  <div
                    key={log.id || index}
                    className="p-3.5 rounded-2xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-2 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-xl text-xs ${
                          isModule ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {isModule ? <Layers className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-white light:text-[#171513]">
                            {log.targetName}
                          </h4>
                          <span className="text-[9.5px] font-mono text-gray-400">
                            {log.targetType} • {log.targetId}
                          </span>
                        </div>
                      </div>

                      <span className="text-[9.5px] font-mono text-gray-400 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-[#D4AF37]" />
                        {formattedDate}
                      </span>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[11px] font-mono text-gray-300 light:text-[#4A453E] flex items-center justify-between gap-2">
                      <div className="truncate">
                        <strong className="text-[#D4AF37]">{log.action}</strong>
                      </div>
                      <span className="text-[9px] text-gray-400 shrink-0">
                        Par : {log.founderEmail}
                      </span>
                    </div>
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
