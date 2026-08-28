import React, { useState, useMemo } from 'react';
import { 
  Rocket, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  Wrench, 
  Ban, 
  EyeOff, 
  Eye, 
  Sliders, 
  RotateCcw, 
  Save, 
  X, 
  Shield, 
  Globe, 
  Smartphone, 
  Users, 
  UserCheck, 
  Sparkles, 
  Compass, 
  Briefcase, 
  Wallet as WalletIcon, 
  AlertOctagon, 
  HelpCircle, 
  Server, 
  Crown,
  ChevronRight,
  Layers,
  Info,
  Check,
  AlertTriangle
} from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { 
  SystemModuleConfig, 
  ModuleStatus, 
  ModuleCategory, 
  ModuleAccessRole 
} from '../../types/moduleRegistry';

const CATEGORIES: { id: ModuleCategory | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'Toutes les catégories', icon: Layers },
  { id: 'core', label: 'Cœur & Navigation', icon: Globe },
  { id: 'safety', label: 'Sécurité & Alertes', icon: AlertOctagon },
  { id: 'intelligence', label: 'Intelligence & IA', icon: Sparkles },
  { id: 'mobility', label: 'Mobilité & Trajets', icon: Compass },
  { id: 'community', label: 'Communauté & Sentinelles', icon: Users },
  { id: 'services', label: 'Services & Dépannage', icon: Wrench },
  { id: 'business', label: 'Espace Pro & Flottes', icon: Briefcase },
  { id: 'finance', label: 'Finances & Wallet', icon: WalletIcon },
  { id: 'account', label: 'Profil & Citoyen', icon: UserCheck },
  { id: 'support', label: 'Assistance & FAQ', icon: HelpCircle },
  { id: 'system', label: 'Système & Diagnostic', icon: Server },
  { id: 'founder', label: 'Commandement Suprême', icon: Crown }
];

const STATUS_OPTIONS: { status: ModuleStatus; label: string; desc: string; icon: any; color: string; bg: string; border: string }[] = [
  { 
    status: 'ACTIVE', 
    label: 'Actif', 
    desc: 'Module pleinement opérationnel pour les utilisateurs autorisés.',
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
    desc: 'Affiche un écran de maintenance avec message personnalisé.',
    icon: Wrench,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30'
  },
  { 
    status: 'INACTIVE', 
    label: 'Désactivé', 
    desc: 'Accès totalement bloqué et masqué des flux de navigation.',
    icon: Ban,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30'
  },
  { 
    status: 'HIDDEN', 
    label: 'Masqué', 
    desc: 'Invisible dans l\'ensemble de l\'interface utilisateur.',
    icon: EyeOff,
    color: 'text-gray-400',
    bg: 'bg-gray-800/40',
    border: 'border-gray-700'
  }
];

export const FounderDeploymentCenter: React.FC = () => {
  const { 
    modulesList, 
    stats, 
    updateModule, 
    setModuleStatus, 
    resetModule, 
    resetAllModules 
  } = useModuleRegistry();

  // Search & Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<ModuleStatus | 'ALL'>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<ModuleCategory | 'all'>('all');

  // Bottom sheet modal state
  const [selectedModule, setSelectedModule] = useState<SystemModuleConfig | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<SystemModuleConfig>>({});
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Open Bottom Sheet for Module Config
  const openModuleEditor = (mod: SystemModuleConfig) => {
    setSelectedModule(mod);
    setEditFormData({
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
    });
    setIsEditing(true);
    setSavingState('idle');
  };

  const closeModuleEditor = () => {
    setIsEditing(false);
    setSelectedModule(null);
  };

  // Save changes to Firestore
  const handleSaveModule = async () => {
    if (!selectedModule) return;
    setSavingState('saving');
    try {
      await updateModule(selectedModule.id, editFormData);
      setSavingState('success');
      showToast(`Module "${selectedModule.name}" mis à jour avec succès.`);
      setTimeout(() => {
        closeModuleEditor();
      }, 500);
    } catch (err) {
      console.error('Failed to save module config:', err);
      setSavingState('error');
      showToast('Erreur lors de la sauvegarde Firestore.');
    }
  };

  // Quick toggle status directly
  const handleQuickStatusChange = async (moduleId: string, newStatus: ModuleStatus, modName: string) => {
    try {
      await setModuleStatus(moduleId, newStatus);
      showToast(`Statut de "${modName}" modifié : ${newStatus}`);
    } catch (err) {
      showToast('Erreur lors du changement de statut.');
    }
  };

  // Reset single module
  const handleResetModule = async (moduleId: string, modName: string) => {
    if (window.confirm(`Rétablir la configuration d'origine pour "${modName}" ?`)) {
      try {
        await resetModule(moduleId);
        showToast(`"${modName}" rétabli aux valeurs par défaut.`);
        closeModuleEditor();
      } catch (err) {
        showToast('Erreur de réinitialisation.');
      }
    }
  };

  // Reset all modules
  const handleResetAll = async () => {
    if (window.confirm('ATTENTION : Rétablir TOUS les 20 modules de l\'application à leurs configurations d\'origine ?')) {
      try {
        await resetAllModules();
        showToast('Tous les modules ont été réinitialisés.');
      } catch (err) {
        showToast('Erreur lors de la réinitialisation globale.');
      }
    }
  };

  // Filtered modules
  const filteredModules = useMemo(() => {
    return modulesList.filter((mod) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = mod.name.toLowerCase().includes(q);
        const matchesDesc = (mod.description || '').toLowerCase().includes(q) || (mod.shortDescription || '').toLowerCase().includes(q);
        const matchesRoute = (mod.route || '').toLowerCase().includes(q);
        const matchesCategory = (mod.category || '').toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesRoute && !matchesCategory) {
          return false;
        }
      }

      // Status
      if (selectedStatusFilter !== 'ALL' && mod.status !== selectedStatusFilter) {
        return false;
      }

      // Category
      if (selectedCategoryFilter !== 'all' && mod.category !== selectedCategoryFilter) {
        return false;
      }

      return true;
    });
  }, [modulesList, searchQuery, selectedStatusFilter, selectedCategoryFilter]);

  // Helpers
  const getStatusBadge = (status: ModuleStatus) => {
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
      case 'core': return <Globe className="w-3.5 h-3.5 text-blue-400" />;
      case 'safety': return <AlertOctagon className="w-3.5 h-3.5 text-red-400" />;
      case 'intelligence': return <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />;
      case 'mobility': return <Compass className="w-3.5 h-3.5 text-emerald-400" />;
      case 'community': return <Users className="w-3.5 h-3.5 text-purple-400" />;
      case 'services': return <Wrench className="w-3.5 h-3.5 text-amber-400" />;
      case 'business': return <Briefcase className="w-3.5 h-3.5 text-indigo-400" />;
      case 'finance': return <WalletIcon className="w-3.5 h-3.5 text-yellow-400" />;
      case 'account': return <UserCheck className="w-3.5 h-3.5 text-teal-400" />;
      case 'support': return <HelpCircle className="w-3.5 h-3.5 text-sky-400" />;
      case 'system': return <Server className="w-3.5 h-3.5 text-gray-400" />;
      case 'founder': return <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />;
      default: return <Layers className="w-3.5 h-3.5 text-gray-400" />;
    }
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-2xl bg-black/90 text-[#D4AF37] border border-[#D4AF37]/50 shadow-2xl flex items-center gap-2 text-xs font-bold font-mono animate-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP HEADER & METRICS BAR (Android First) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-[#D4AF37]/30 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#8C6D1F] text-black flex items-center justify-center font-black shadow-md">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black font-serif text-white light:text-[#171513] tracking-wide flex items-center gap-2">
                <span>FOUNDER DEPLOYMENT CENTER</span>
              </h1>
              <p className="text-[10px] font-mono text-[#D4AF37] light:text-[#A98720] font-bold">
                Registre Opérationnel Centralisé • Synchronisation Firestore
              </p>
            </div>
          </div>

          <button
            onClick={handleResetAll}
            className="p-2 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-gray-400 hover:text-red-400 transition-colors text-xs flex items-center gap-1"
            title="Rétablir les 20 modules par défaut"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[10px] font-mono font-bold">Rétablir tout</span>
          </button>
        </div>

        {/* METRICS COUNTER CARDS (5 Cards Grid) */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 pt-1">
          
          {/* Total */}
          <div className="p-2.5 rounded-2xl bg-[#111624] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-center">
            <span className="text-xs sm:text-sm font-black font-mono text-white light:text-[#171513] block">
              {stats.total}
            </span>
            <span className="text-[9px] text-gray-400 light:text-[#6B6661] font-bold uppercase truncate block">
              Total
            </span>
          </div>

          {/* Actifs */}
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

          {/* Bientôt Dispo */}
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

          {/* Maintenance */}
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

          {/* Inactifs / Masqués */}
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
      </div>

      {/* 2. SEARCH & FILTER CONTROLS */}
      <div className="space-y-2">
        {/* Search Bar */}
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

        {/* Category Scrollable Chips */}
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

      {/* 3. MODULE LIST (Android Compact Cards) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-mono font-extrabold uppercase text-gray-400 light:text-[#6B6661]">
            Modules recensés ({filteredModules.length})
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
              Réinitialiser les filtres
            </button>
          )}
        </div>

        {filteredModules.length === 0 ? (
          <div className="p-8 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800 text-center space-y-2">
            <Layers className="w-8 h-8 text-gray-600 mx-auto" />
            <h4 className="text-xs font-bold text-gray-300">Aucun module ne correspond aux critères</h4>
            <p className="text-[10px] text-gray-500">Modifiez votre recherche ou réinitialisez les filtres.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredModules.map((mod) => {
              return (
                <div
                  key={mod.id}
                  className="p-3.5 sm:p-4 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 shadow-sm space-y-3 transition-all"
                >
                  {/* Top Bar: Icon + Name + Category + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center shrink-0 mt-0.5">
                        {getCategoryIcon(mod.category)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-xs sm:text-sm font-black text-white light:text-[#171513] truncate">
                            {mod.name}
                          </h3>
                          <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/5 light:bg-[#F0EDE4] text-gray-400 light:text-[#6B6661] uppercase">
                            {mod.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 light:text-[#6B6661] line-clamp-1 mt-0.5">
                          {mod.shortDescription || mod.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {getStatusBadge(mod.status)}
                    </div>
                  </div>

                  {/* Route & Component Tags */}
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-gray-900 light:bg-[#F5F2EB] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]">
                      Route: /{mod.route}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-gray-900 light:bg-[#F5F2EB] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]">
                      &lt;{mod.componentName} /&gt;
                    </span>
                    {mod.sensitiveFeatures && mod.sensitiveFeatures.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold">
                        Sensible
                      </span>
                    )}
                  </div>

                  {/* Visibility & Access Summary Chips */}
                  <div className="pt-2 border-t border-gray-800/60 light:border-[#E5E0D5] flex items-center justify-between gap-2 flex-wrap text-[10px]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-gray-500 font-mono">Surfaces:</span>
                      {mod.showInNav && <span className="px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-400 font-bold">Nav</span>}
                      {mod.showInDrawer && <span className="px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-400 font-bold">Drawer</span>}
                      {mod.showInHome && <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 font-bold">Accueil</span>}
                      {mod.showInExplore && <span className="px-1.5 py-0.2 rounded bg-[#D4AF37]/10 text-[#D4AF37] font-bold">Explore</span>}
                      {mod.showInProfile && <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 font-bold">Profil</span>}
                      {!mod.showInNav && !mod.showInDrawer && !mod.showInHome && !mod.showInExplore && !mod.showInProfile && (
                        <span className="text-gray-500 italic">Aucune surface</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-gray-500 font-mono">Accès:</span>
                      {mod.allowGuest ? (
                        <span className="text-emerald-400 font-bold">Invités</span>
                      ) : (
                        <span className="text-amber-400 font-bold">Auth Requis</span>
                      )}
                    </div>
                  </div>

                  {/* Action Button: Open Bottom Sheet */}
                  <div className="pt-1">
                    <button
                      onClick={() => openModuleEditor(mod)}
                      className="w-full py-2.5 px-3 rounded-2xl bg-white/5 light:bg-[#F5F2EB] hover:bg-[#D4AF37]/15 hover:border-[#D4AF37]/40 border border-white/10 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-between transition-all active:scale-[0.99] group min-h-[44px]"
                    >
                      <div className="flex items-center gap-2">
                        <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Piloter & Configurer</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 group-hover:text-[#D4AF37] transition-all" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. ANDROID BOTTOM SHEET MODAL (Configuration approfondie) */}
      {isEditing && selectedModule && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center animate-in fade-in duration-200">
          
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/80 backdrop-blur-xs transition-opacity"
            onClick={closeModuleEditor}
            aria-hidden="true"
          />

          {/* Bottom Sheet Container (Android Style) */}
          <div 
            className="relative w-full max-w-lg bg-[#0C0F18] light:bg-[#FFFFFF] border-t-2 border-[#D4AF37] rounded-t-3xl shadow-2xl max-h-[90vh] flex flex-col z-10 overflow-hidden animate-in slide-in-from-bottom duration-300 text-white light:text-[#171513]"
          >
            {/* Sheet Handle */}
            <div className="w-12 h-1.5 bg-gray-700 rounded-full mx-auto mt-2.5 mb-1 shrink-0" />

            {/* Header */}
            <div className="p-4 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between bg-[#080B12] light:bg-[#F9F7F1] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-white light:text-[#171513] truncate">
                    {selectedModule.name}
                  </h2>
                  <span className="text-[10px] font-mono text-[#D4AF37] light:text-[#A98720] font-bold">
                    Configuration du déploiement
                  </span>
                </div>
              </div>

              <button
                onClick={closeModuleEditor}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 light:text-[#171513]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 scroll-smooth">
              
              {/* A. STATUS SELECTOR (5 Options) */}
              <div className="space-y-2">
                <label className="text-xs font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                  1. État Administratif du Module
                </label>

                <div className="space-y-1.5">
                  {STATUS_OPTIONS.map((opt) => {
                    const isSelected = editFormData.status === opt.status;
                    const Icon = opt.icon;
                    return (
                      <div
                        key={opt.status}
                        onClick={() => setEditFormData(prev => ({ ...prev, status: opt.status }))}
                        className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all min-h-[44px] ${
                          isSelected
                            ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                            : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] hover:border-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-xl ${opt.bg} ${opt.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className={`text-xs font-black block ${isSelected ? opt.color : 'text-white light:text-[#171513]'}`}>
                              {opt.label}
                            </span>
                            <span className="text-[10px] text-gray-400 light:text-[#6B6661] leading-tight block">
                              {opt.desc}
                            </span>
                          </div>
                        </div>

                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          isSelected ? 'border-[#D4AF37] bg-[#D4AF37] text-black' : 'border-gray-600'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* B. CUSTOM MESSAGES (Maintenance & Coming soon) */}
              {(editFormData.status === 'MAINTENANCE' || editFormData.status === 'COMING_SOON') && (
                <div className="p-3.5 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#D4AF37]">
                    <Info className="w-4 h-4" />
                    <span>Message personnalisé affiché aux utilisateurs</span>
                  </div>

                  {editFormData.status === 'MAINTENANCE' && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-gray-400 uppercase">
                        Motif de la maintenance :
                      </label>
                      <textarea
                        value={editFormData.maintenanceMessage || ''}
                        onChange={(e) => setEditFormData(prev => ({ ...prev, maintenanceMessage: e.target.value }))}
                        placeholder="Ex: Optimisation des serveurs en cours. Retour prévu à 18h."
                        rows={2}
                        className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                  )}

                  {editFormData.status === 'COMING_SOON' && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-gray-400 uppercase">
                        Annonce Bientôt Disponible :
                      </label>
                      <textarea
                        value={editFormData.comingSoonMessage || ''}
                        onChange={(e) => setEditFormData(prev => ({ ...prev, comingSoonMessage: e.target.value }))}
                        placeholder="Ex: Déploiement prévu au trimestre prochain avec de nouvelles fonctionnalités."
                        rows={2}
                        className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* C. VISIBILITY CONTROLS (Toggles) */}
              <div className="space-y-2">
                <label className="text-xs font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                  2. Présence et Visibilité dans l'Interface
                </label>

                <div className="p-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
                  
                  {/* Show in Nav */}
                  <label className="flex items-center justify-between cursor-pointer py-1">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Barre de navigation principale (Bas)
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Afficher comme onglet principal en bas d'écran
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.showInNav)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, showInNav: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                  {/* Show in Drawer */}
                  <label className="flex items-center justify-between cursor-pointer py-1 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Menu latéral coulissant (Drawer)
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Afficher dans les rubriques du menu latéral
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.showInDrawer)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, showInDrawer: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                  {/* Show in Home */}
                  <label className="flex items-center justify-between cursor-pointer py-1 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Page d'Accueil (Actions rapides & Modules)
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Présenter la carte d'accès rapide sur l'accueil
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.showInHome)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, showInHome: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                  {/* Show in Explore */}
                  <label className="flex items-center justify-between cursor-pointer py-1 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Section Explorer & Quartiers
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Présenter parmi les services et découvertes
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.showInExplore)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, showInExplore: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                  {/* Show in Profile */}
                  <label className="flex items-center justify-between cursor-pointer py-1 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Espace Profil & Paramètres
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Afficher les raccourcis dans la vue Profil
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.showInProfile)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, showInProfile: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                </div>
              </div>

              {/* D. ACCESS CONTROL & PERMISSIONS */}
              <div className="space-y-2">
                <label className="text-xs font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                  3. Contrôle d'Accès & Permissions
                </label>

                <div className="p-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
                  
                  {/* Allow Guest */}
                  <label className="flex items-center justify-between cursor-pointer py-1">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Autoriser les invités non connectés
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Accessible immédiatement en mode visiteur
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.allowGuest)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, allowGuest: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                  {/* Allow Logged In User */}
                  <label className="flex items-center justify-between cursor-pointer py-1 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Autoriser les utilisateurs connectés
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Accessible à tout citoyen authentifié
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(editFormData.allowUser)}
                      onChange={(e) => setEditFormData(prev => ({ ...prev, allowUser: e.target.checked }))}
                      className="w-5 h-5 rounded text-[#D4AF37] focus:ring-0 accent-[#D4AF37]"
                    />
                  </label>

                </div>
              </div>

            </div>

            {/* Bottom Actions Bar */}
            <div className="p-4 border-t border-gray-800 light:border-[#E5E0D5] bg-[#080B12] light:bg-[#F9F7F1] flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => handleResetModule(selectedModule.id, selectedModule.name)}
                className="px-3.5 py-3 rounded-2xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-xs font-mono font-bold text-gray-300 light:text-[#171513] hover:text-red-400 active:scale-95 transition-all flex items-center gap-1.5 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden sm:inline">Défaut</span>
              </button>

              <button
                onClick={handleSaveModule}
                disabled={savingState === 'saving'}
                className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/20 active:scale-[0.98] transition-all disabled:opacity-50 min-h-[44px]"
              >
                {savingState === 'saving' ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>Synchronisation...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Enregistrer et Déployer</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
