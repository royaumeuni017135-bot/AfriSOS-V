import React, { useState, useMemo } from 'react';
import { 
  Eye, 
  EyeOff, 
  ShieldCheck, 
  ShieldAlert, 
  Sparkles, 
  Map, 
  AlertTriangle, 
  User, 
  Users, 
  Navigation, 
  Bell, 
  HelpCircle, 
  Settings, 
  Wallet, 
  Wrench, 
  Building, 
  Activity, 
  RotateCcw, 
  Check, 
  Lock, 
  Layers, 
  Sliders, 
  Smartphone, 
  Info, 
  ChevronRight, 
  PlusCircle, 
  Compass, 
  Radio, 
  Inbox, 
  FileText, 
  Share2, 
  MessageSquare, 
  AlertOctagon, 
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useModuleRegistry } from '../../../context/ModuleRegistryContext';
import { ModuleStatus, SystemModuleConfig, ModuleCategory } from '../../../types/moduleRegistry';
import { CANONICAL_DEFAULT_MODULES } from '../../../config/defaultModules';

// Real page definitions in AfriSOS
interface RealPageInfo {
  id: string;
  name: string;
  route: string;
  category: ModuleCategory;
  icon: any;
  summary: string;
}

const REAL_PAGES: RealPageInfo[] = [
  { id: 'home', name: 'Accueil', route: 'home', category: 'core', icon: Activity, summary: 'Tableau de bord de vigilance et synthèse de risque urbain' },
  { id: 'map', name: 'Carte Temps Réel', route: 'map', category: 'core', icon: Map, summary: 'Cartographie sécuritaire, signalements, clusters IA et radar SOS' },
  { id: 'report', name: 'Signaler un Incident', route: 'report', category: 'core', icon: PlusCircle, summary: 'Signalement d\'urgences avec médias Cloudflare R2' },
  { id: 'copilot', name: 'Raphaël IA', route: 'copilot', category: 'intelligence', icon: Sparkles, summary: 'Copilote d\'intelligence territoriale et analyse de corridors' },
  { id: 'alerts', name: 'Centre d\'Alertes', route: 'alerts', category: 'safety', icon: Bell, summary: 'Diffusion d\'alertes officielles et locales par degré de criticité' },
  { id: 'publications', name: 'Publications Citoyennes', route: 'publications', category: 'community', icon: FileText, summary: 'Fil d\'actualité communautaire et partage de médias locaux' },
  { id: 'trip_protection', name: 'Trajets Protégés', route: 'trip', category: 'mobility', icon: Navigation, summary: 'Calcul d\'itinéraires sécurisés OSRM avec évitement de zones à risque' },
  { id: 'family', name: 'Family Circle', route: 'family', category: 'community', icon: Users, summary: 'Tableau de bord familial et suivi GPS sécurisé des proches' },
  { id: 'profile', name: 'Profil & Compte Citoyen', route: 'profile', category: 'account', icon: User, summary: 'Progression Sentinelle, badges civiques, publications et compte' },
  { id: 'sentinel', name: 'Réseau Sentinelles', route: 'sentinel', category: 'community', icon: ShieldCheck, summary: 'Portail des veilleurs, classement territorial et candidatures' },
  { id: 'wallet', name: 'Wallet Souverain', route: 'wallet', category: 'finance', icon: Wallet, summary: 'Portefeuille prépayé XOF et recharges Mobile Money' },
  { id: 'services', name: 'Marketplace Prestataires', route: 'services', category: 'services', icon: Wrench, summary: 'Catalogue de dépannage 24/7 (remorquage, mécanique, serrurerie)' },
  { id: 'intelligence', name: 'AfriSOS Intelligence 2.2', route: 'intelligence', category: 'intelligence', icon: Activity, summary: 'Moteur d\'agrégation spatio-temporelle de situations et indice de risque' },
  { id: 'explore', name: 'Explorer & Quartiers', route: 'explore', category: 'core', icon: Compass, summary: 'Annuaire des quartiers urbains et sentinelles de garde' },
  { id: 'inbox', name: 'Boîte de Réception', route: 'inbox', category: 'safety', icon: Inbox, summary: 'Historique des diffusions officielles et notifications de sécurité' },
  { id: 'support', name: 'Assistance & FAQ', route: 'help', category: 'support', icon: HelpCircle, summary: 'Base de connaissances, guides citoyens et support de garde' },
  { id: 'support_chat', name: 'Messagerie Directe Assistance', route: 'support-chat', category: 'support', icon: MessageSquare, summary: 'Salon de discussion direct avec les équipes d\'urgence' },
  { id: 'settings', name: 'Paramètres & Préférences', route: 'settings', category: 'system', icon: Settings, summary: 'Thème d\'affichage, notifications push et mode hors-ligne' },
  { id: 'monetization', name: 'Forfaits & Pass Sentinelle', route: 'monetization', category: 'finance', icon: Wallet, summary: 'Boutique souveraine des abonnements et formules de secours' },
  { id: 'pro_dashboard', name: 'Espace Pro & Entreprise', route: 'pro', category: 'business', icon: Building, summary: 'Supervision de flottes logistiques et alertes de zones industrielles' },
  { id: 'pwa_diagnostic', name: 'Diagnostic PWA & Cache', route: 'pwa-diagnostic', category: 'system', icon: Smartphone, summary: 'État Service Worker, synchronisation et stockage local' },
  { id: 'sos', name: 'SOS Urgence Critique', route: 'sos', category: 'safety', icon: AlertOctagon, summary: 'Déclencheur immédiat avec sirène et diffusion aux secours' },
  { id: 'shared_position', name: 'Partage Sécurisé de Position', route: '/position-partagee', category: 'mobility', icon: Share2, summary: 'Lien web temporaire crypté de suivi direct pour proches et secours' }
];

export const AppPreviewControl: React.FC = () => {
  const { 
    modules, 
    stats,
    setModuleStatus, 
    setModuleCitizenVisibility, 
    resetModule, 
    resetAllModules,
    isSuperFounder
  } = useModuleRegistry();

  // Selected state
  const [selectedPageId, setSelectedPageId] = useState<string>('report');
  const [selectedElementId, setSelectedElementId] = useState<string>('report');
  const [viewMode, setViewMode] = useState<'founder' | 'citizen'>('founder');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isSaving, setIsSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isPageSelectorOpen, setIsPageSelectorOpen] = useState<boolean>(true);

  // Helper to get module config
  const getModuleConfig = (id: string): SystemModuleConfig => {
    return modules[id] || CANONICAL_DEFAULT_MODULES.find(m => m.id === id) || {
      id,
      name: id,
      shortDescription: '',
      description: '',
      category: 'core',
      status: 'ACTIVE',
      route: '',
      componentName: '',
      allowGuest: true,
      allowUser: true,
      allowedRoles: ['GUEST', 'USER', 'SENTINEL', 'ADMIN', 'FOUNDER'],
      showInNav: false,
      showInDrawer: false,
      showInExplore: false,
      showInProfile: false,
      showInHome: false,
      isCitizenVisible: true,
      dependencies: [],
      updatedAt: new Date().toISOString(),
      updatedBy: 'SYSTEM'
    };
  };

  // Selected element config
  const selectedConfig = useMemo(() => {
    return getModuleConfig(selectedElementId);
  }, [selectedElementId, modules]);

  // Selected page config
  const selectedPageConfig = useMemo(() => {
    return getModuleConfig(selectedPageId);
  }, [selectedPageId, modules]);

  // Children of the selected page
  const pageChildren = useMemo(() => {
    const canonicalChildren = (selectedPageConfig.childrenIds || []).map(id => getModuleConfig(id));
    const dynamicChildren = Object.values(modules).filter(m => m.parentId === selectedPageId && !canonicalChildren.some(c => c.id === m.id));
    return [...canonicalChildren, ...dynamicChildren];
  }, [selectedPageConfig, modules]);

  // Parent of selected element (if selected element is a child)
  const parentOfSelected = useMemo(() => {
    if (!selectedConfig.parentId) return null;
    return getModuleConfig(selectedConfig.parentId);
  }, [selectedConfig, modules]);

  // Effective citizen visibility calculation
  const isElementCitizenVisible = (id: string): boolean => {
    const mod = getModuleConfig(id);
    if (mod.status === 'HIDDEN' || mod.isCitizenVisible === false) return false;

    // Check parent inheritance
    if (mod.parentId) {
      const parent = getModuleConfig(mod.parentId);
      if (parent.status === 'HIDDEN' || parent.status === 'INACTIVE' || parent.isCitizenVisible === false) {
        return false;
      }
    }
    return true;
  };

  // Check if an element is locked
  const isElementLocked = (id: string): boolean => {
    const mod = getModuleConfig(id);
    if (mod.status === 'INACTIVE') return true;
    if (mod.parentId) {
      const parent = getModuleConfig(mod.parentId);
      if (parent.status === 'INACTIVE') return true;
    }
    return false;
  };

  // Handlers
  const handleStatusChange = async (moduleId: string, newStatus: ModuleStatus) => {
    try {
      setIsSaving(true);
      const success = await setModuleStatus(moduleId, newStatus);
      if (success) {
        setActionMessage(`Statut de "${getModuleConfig(moduleId).name}" mis à jour : ${newStatus}`);
        setTimeout(() => setActionMessage(null), 3500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleVisibilityToggle = async (moduleId: string, currentVisible: boolean) => {
    try {
      setIsSaving(true);
      const nextVal = !currentVisible;
      const success = await setModuleCitizenVisibility(moduleId, nextVal);
      if (success) {
        setActionMessage(`Visibilité de "${getModuleConfig(moduleId).name}" : ${nextVal ? 'Affiché' : 'Masqué'}`);
        setTimeout(() => setActionMessage(null), 3500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async (moduleId: string) => {
    try {
      setIsSaving(true);
      const success = await resetModule(moduleId);
      if (success) {
        setActionMessage(`Module "${getModuleConfig(moduleId).name}" réinitialisé aux paramètres usine.`);
        setTimeout(() => setActionMessage(null), 3500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (!window.confirm("Êtes-vous sûr de vouloir réinitialiser l'ensemble des modules aux configurations par défaut ?")) {
      return;
    }
    try {
      setIsSaving(true);
      const success = await resetAllModules();
      if (success) {
        setActionMessage("Tous les modules ont été réinitialisés aux valeurs d'usine.");
        setTimeout(() => setActionMessage(null), 4000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered list of real pages
  const filteredPages = useMemo(() => {
    if (categoryFilter === 'all') return REAL_PAGES;
    return REAL_PAGES.filter(p => p.category === categoryFilter);
  }, [categoryFilter]);

  // Render Status Badge
  const renderStatusBadge = (status: ModuleStatus, isCitizenVisible: boolean = true) => {
    if (isCitizenVisible === false) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-gray-800 text-gray-400 border border-gray-700">
          <EyeOff className="w-3 h-3" /> MASQUÉ
        </span>
      );
    }

    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <Check className="w-3 h-3" /> ACTIF
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
            <Lock className="w-3 h-3" /> VERROUILLÉ
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <AlertTriangle className="w-3 h-3" /> MAINTENANCE
          </span>
        );
      case 'COMING_SOON':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/40">
            <Sparkles className="w-3 h-3" /> BIENTÔT DISPONIBLE
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-gray-800 text-gray-300 border border-gray-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 text-white max-w-7xl mx-auto">
      
      {/* 1. Header & Live Indicator */}
      <div className="bg-gradient-to-r from-gray-900 via-gray-900/90 to-black border border-gray-800 rounded-2xl p-5 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
                Miroir Structurel & Contrôle de Déploiement
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white mt-1">
              Architecture & Gouvernance des Modules AfriSOS
            </h2>
            <p className="text-xs text-gray-400 mt-1 max-w-3xl">
              Inspectez et activez/désactivez en temps réel chaque page, section, zone fonctionnelle et bouton de l'application sans rechargement.
            </p>
          </div>

          {/* Quick Global Stats */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-xl bg-gray-800/80 border border-gray-700 text-gray-300">
              Total : <strong className="text-white">{stats.total}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-600/40 text-emerald-300">
              Actifs : <strong>{stats.active}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-600/40 text-rose-300">
              Verrouillés : <strong>{stats.inactive}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-950/60 border border-amber-600/40 text-amber-300">
              Maintenance : <strong>{stats.maintenance}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-yellow-950/60 border border-yellow-600/40 text-yellow-300">
              Bientôt : <strong>{stats.comingSoon}</strong>
            </span>
          </div>
        </div>

        {/* Action toast message */}
        {actionMessage && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/50 text-emerald-200 text-xs font-mono flex items-center justify-between animate-fadeIn">
            <span>{actionMessage}</span>
            <span className="text-[10px] text-emerald-400 font-bold">Synchronisé Firestore ✓</span>
          </div>
        )}
      </div>

      {/* 2. Top Navigation Bar: Perspective View Mode & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0C101A] border border-gray-800 p-3 rounded-2xl">
        
        {/* View Mode Toggle: Mode Fondateur vs Mode Citoyen */}
        <div className="flex items-center gap-2 bg-gray-900/90 p-1 rounded-xl border border-gray-800">
          <button
            onClick={() => setViewMode('founder')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              viewMode === 'founder'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Vue Fondateur (Tout afficher)</span>
          </button>

          <button
            onClick={() => setViewMode('citizen')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              viewMode === 'citizen'
                ? 'bg-emerald-500 text-black shadow-md font-black'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Vue Citoyen (Rendu en direct)</span>
          </button>
        </div>

        {/* Category Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
          {[
            { id: 'all', label: 'Toutes' },
            { id: 'core', label: 'Cœur & Carte' },
            { id: 'safety', label: 'Sécurité & SOS' },
            { id: 'intelligence', label: 'Intelligence IA' },
            { id: 'mobility', label: 'Mobilité' },
            { id: 'community', label: 'Communauté' },
            { id: 'finance', label: 'Wallet & Finances' },
            { id: 'services', label: 'Services' },
            { id: 'support', label: 'Assistance' },
            { id: 'system', label: 'Système' }
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                categoryFilter === cat.id
                  ? 'bg-gray-700 text-white border border-gray-600'
                  : 'bg-gray-900/50 text-gray-400 hover:text-gray-200 border border-gray-800/60'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Main Split View: Left (Page Selector & Skeleton Mirror), Right (Control Dock) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* ==================================================================== */}
        {/* LEFT COLUMN (7 COLS): PAGE SELECTOR & STRUCTURAL WIREFRAME SKELETON */}
        {/* ==================================================================== */}
        <div className="lg:col-span-7 space-y-4">
          
          {/* Horizontal Page Tabs Selector */}
          <div className="bg-[#0C101A] border border-gray-800 rounded-2xl p-3">
            <div 
              onClick={() => setIsPageSelectorOpen(!isPageSelectorOpen)}
              className="text-[10px] font-mono uppercase font-bold text-gray-400 px-1 flex items-center justify-between cursor-pointer select-none py-1 hover:text-white transition-colors"
            >
              <div className="flex items-center gap-2 truncate pr-2">
                <span>Sélectionner une page réelle ({filteredPages.length}) :</span>
                <span className="text-[#D4AF37] truncate">Route : /{selectedPageConfig.route}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#D4AF37] shrink-0 bg-[#D4AF37]/10 px-2 py-1 rounded-lg border border-[#D4AF37]/30">
                <span className="text-[9px]">{isPageSelectorOpen ? 'Replier' : 'Déplier'}</span>
                {isPageSelectorOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </div>
            </div>

            {isPageSelectorOpen && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 animate-in fade-in duration-200">
                {filteredPages.map(page => {
                const pageCfg = getModuleConfig(page.id);
                const isSelected = selectedPageId === page.id;
                const isLocked = isElementLocked(page.id);
                const isVisible = isElementCitizenVisible(page.id);
                const PageIcon = page.icon;

                // In citizen view mode, if the page is completely hidden/inactive, we adjust styling
                if (viewMode === 'citizen' && !isVisible) {
                  return null; // Omit completely in Citizen mode with NO empty space
                }

                return (
                  <button
                    key={page.id}
                    onClick={() => {
                      setSelectedPageId(page.id);
                      setSelectedElementId(page.id);
                    }}
                    className={`p-2.5 rounded-xl text-left transition-all border flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white shadow-lg ring-1 ring-[#D4AF37]/50'
                        : isLocked
                        ? 'bg-rose-950/20 border-rose-900/50 text-rose-300 hover:border-rose-700'
                        : 'bg-gray-900/70 border-gray-800 text-gray-300 hover:border-gray-700 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <div className="flex items-center gap-1.5 truncate">
                        <PageIcon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#D4AF37]' : isLocked ? 'text-rose-400' : 'text-gray-400'}`} />
                        <span className="text-xs font-bold truncate">{page.name}</span>
                      </div>
                      {isLocked && <Lock className="w-3 h-3 text-rose-400 shrink-0" />}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-mono">
                      <span>/{page.route}</span>
                      <span>{pageCfg.childrenIds?.length || 0} sub</span>
                    </div>
                  </button>
                );
              })}
              </div>
            )}
          </div>

          {/* SKELETON WIREFRAME MIRROR OF THE SELECTED PAGE */}
          <div className="bg-[#0A0D14] border border-gray-800 rounded-2xl p-5 shadow-2xl space-y-4">
            
            {/* Mirror Header: Title & Identity of the inspected page */}
            <div className={`p-4 rounded-xl border transition-all ${
              selectedElementId === selectedPageConfig.id
                ? 'bg-[#D4AF37]/10 border-[#D4AF37]'
                : isElementLocked(selectedPageConfig.id)
                ? 'bg-rose-950/30 border-rose-600/50'
                : 'bg-gray-900/80 border-gray-800'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-gray-800 text-gray-300 border border-gray-700 font-bold">
                      Page Principale
                    </span>
                    <span className="text-xs text-gray-400 font-mono">
                      Route: /{selectedPageConfig.route} • Composant: {selectedPageConfig.componentName}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-white mt-1 flex items-center gap-2">
                    {selectedPageConfig.name}
                    {isElementLocked(selectedPageConfig.id) && (
                      <span className="text-xs text-rose-400 font-mono font-bold flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" /> VERROUILLÉ
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                    {selectedPageConfig.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {renderStatusBadge(selectedPageConfig.status, selectedPageConfig.isCitizenVisible)}
                  <button
                    onClick={() => setSelectedElementId(selectedPageConfig.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                      selectedElementId === selectedPageConfig.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700'
                    }`}
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Contrôler la Page</span>
                  </button>
                </div>
              </div>
            </div>

            {/* In Citizen View Mode: If Page is locked/inactive, show warning banner */}
            {viewMode === 'citizen' && isElementLocked(selectedPageConfig.id) && (
              <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-600/60 text-rose-200 text-xs flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  <strong className="block font-bold">Page Temporairement Inaccessible (Verrouillée)</strong>
                  <p className="text-[11px] text-rose-300/80 mt-0.5">
                    Cette page a été verrouillée par le commandement central. Les citoyens voient un écran de sécurité restreint.
                  </p>
                </div>
              </div>
            )}

            {/* In Citizen View Mode: If Page is in maintenance, show maintenance banner */}
            {viewMode === 'citizen' && selectedPageConfig.status === 'MAINTENANCE' && (
              <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-600/60 text-amber-200 text-xs flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <strong className="block font-bold">Page en Maintenance Technique</strong>
                  <p className="text-[11px] text-amber-300/80 mt-0.5">
                    {selectedPageConfig.maintenanceMessage || 'Mise à niveau opérationnelle en cours. Accès temporairement suspendu.'}
                  </p>
                </div>
              </div>
            )}

            {/* In Citizen View Mode: If Page is Coming Soon */}
            {viewMode === 'citizen' && selectedPageConfig.status === 'COMING_SOON' && (
              <div className="p-4 rounded-xl bg-yellow-950/40 border border-yellow-600/60 text-yellow-200 text-xs flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-yellow-400 shrink-0" />
                <div>
                  <strong className="block font-bold">Fonctionnalité Bientôt Disponible</strong>
                  <p className="text-[11px] text-yellow-300/80 mt-0.5">
                    {selectedPageConfig.comingSoonMessage || 'Ce service est en cours de déploiement progressif sur votre zone.'}
                  </p>
                </div>
              </div>
            )}

            {/* HIERARCHICAL STRUCTURAL BLUEPRINT / SKELETON ZONES */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-gray-400 border-b border-gray-800 pb-2">
                <span className="flex items-center gap-1.5 text-[#D4AF37]">
                  <Layers className="w-3.5 h-3.5" />
                  Zones Fonctionnelles & Sous-Modules Déclarés ({pageChildren.length})
                </span>
                <span className="text-[10px] text-gray-500">
                  Cliquez sur un élément pour modifier son statut
                </span>
              </div>

              {pageChildren.length === 0 ? (
                <div className="p-6 rounded-xl bg-gray-900/40 border border-dashed border-gray-800 text-center text-xs text-gray-400">
                  <Info className="w-4 h-4 mx-auto text-gray-500 mb-1" />
                  Cette page est un composant unitaire sans sous-modules enfants déclarés. Son état est contrôlé au niveau global de la page.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pageChildren.map((child, index) => {
                    const isChildSelected = selectedElementId === child.id;
                    const isChildLocked = isElementLocked(child.id);
                    const isChildCitizenVisible = isElementCitizenVisible(child.id);

                    // In Citizen Mode: If child is completely hidden or inactive (and parent inactive), omit cleanly
                    if (viewMode === 'citizen' && !isChildCitizenVisible) {
                      return null; // Omit with zero empty space
                    }

                    return (
                      <div
                        key={child.id}
                        onClick={() => setSelectedElementId(child.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isChildSelected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-md'
                            : isChildLocked
                            ? 'bg-rose-950/20 border-rose-800/40 hover:border-rose-600'
                            : 'bg-gray-900/60 border-gray-800 hover:border-gray-700 hover:bg-gray-900/90'
                        }`}
                      >
                        {/* Element Identity & Structure */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/40 text-gray-400 border border-gray-800">
                              Zone #{index + 1}
                            </span>
                            <span className="text-xs font-bold text-white flex items-center gap-1.5">
                              {child.name}
                              {child.isRequiredForParent && (
                                <span className="text-[9px] font-mono text-[#D4AF37] uppercase font-black" title="Fonctionnalité indispensable protégée">
                                  [Essentiel]
                                </span>
                              )}
                            </span>
                          </div>

                          <p className="text-xs text-gray-400 leading-snug">
                            {child.shortDescription || child.description}
                          </p>

                          {/* Technical identifier */}
                          <div className="flex items-center gap-2 text-[10px] font-mono text-gray-500">
                            <span>ID: {child.id}</span>
                            <span>•</span>
                            <span>Dépendances: {child.dependencies?.join(', ') || 'Aucune'}</span>
                          </div>
                        </div>

                        {/* Status indication & Select button */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          {renderStatusBadge(child.status, child.isCitizenVisible)}
                          <div className={`p-1.5 rounded-lg border transition-colors ${
                            isChildSelected
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                              : 'bg-gray-800 text-gray-400 border-gray-700'
                          }`}>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* ==================================================================== */}
        {/* RIGHT COLUMN (5 COLS): THE ASSOCIATED GOVERNANCE & CONTROL DOCK       */}
        {/* ==================================================================== */}
        <div className="lg:col-span-5 space-y-4">
          
          <div className="bg-[#0C101A] border border-gray-800 rounded-2xl p-5 shadow-2xl space-y-5 sticky top-4">
            
            {/* Dock Header: Selected Element Identity */}
            <div className="border-b border-gray-800/80 pb-4">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#D4AF37]" />
                  <span className="text-[10px] font-mono uppercase font-black tracking-wider text-[#D4AF37]">
                    Panneau de Contrôle Associé
                  </span>
                </div>
                {renderStatusBadge(selectedConfig.status, selectedConfig.isCitizenVisible)}
              </div>

              <h3 className="text-base font-black text-white">
                {selectedConfig.name}
              </h3>
              
              {/* Hierarchy Breadcrumb */}
              {parentOfSelected ? (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-400">
                  <span className="text-gray-500">Module Parent :</span>
                  <button
                    onClick={() => {
                      setSelectedPageId(parentOfSelected.id);
                      setSelectedElementId(parentOfSelected.id);
                    }}
                    className="text-[#D4AF37] hover:underline font-bold flex items-center gap-1"
                  >
                    <span>{parentOfSelected.name}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="mt-1 text-xs text-emerald-400 font-mono flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Module Parent Principal ({pageChildren.length} sous-zones déclarées)</span>
                </div>
              )}

              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                {selectedConfig.description || selectedConfig.shortDescription}
              </p>
            </div>

            {/* 1. Operational Status Switch (ACTIF, INACTIF, MAINTENANCE, BIENTÔT DISPONIBLE) */}
            <div className="space-y-2">
              <label className="text-xs font-mono font-bold text-gray-300 uppercase block">
                Modifier le Statut Opérationnel :
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { status: 'ACTIVE' as ModuleStatus, label: 'Actif', desc: 'Déployé normalement' },
                  { status: 'INACTIVE' as ModuleStatus, label: 'Verrouillé', desc: 'Bloqué côté citoyen' },
                  { status: 'MAINTENANCE' as ModuleStatus, label: 'Maintenance', desc: 'Message technique' },
                  { status: 'COMING_SOON' as ModuleStatus, label: 'Bientôt Dispo', desc: 'Indicateur d\'arrivée' },
                ].map((st) => {
                  const isCurrent = selectedConfig.status === st.status;
                  return (
                    <button
                      key={st.status}
                      disabled={isSaving}
                      onClick={() => handleStatusChange(selectedConfig.id, st.status)}
                      className={`p-2.5 rounded-xl text-left transition-all border flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white shadow-md'
                          : 'bg-gray-900/60 border-gray-800 text-gray-400 hover:text-white hover:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-xs font-bold">{st.label}</span>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-[#D4AF37]" />}
                      </div>
                      <span className="text-[10px] text-gray-400">{st.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Citizen Visibility Switch (AFFICHÉ / MASQUÉ) */}
            <div className="p-3.5 rounded-xl bg-gray-900/80 border border-gray-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">Visibilité Citoyenne</span>
                <span className="text-[11px] text-gray-400 block">
                  {selectedConfig.isCitizenVisible !== false
                    ? 'Visible pour les citoyens sur l\'interface'
                    : 'Masqué complètement (sans espace vide)'}
                </span>
              </div>

              <button
                disabled={isSaving}
                onClick={() => handleVisibilityToggle(selectedConfig.id, selectedConfig.isCitizenVisible !== false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  selectedConfig.isCitizenVisible !== false
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                    : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700'
                }`}
              >
                {selectedConfig.isCitizenVisible !== false ? 'Affiché' : 'Masqué'}
              </button>
            </div>

            {/* 3. Parent / Child Rules & Hierarchy Inspector */}
            <div className="p-4 rounded-xl bg-[#080B11] border border-gray-800/80 space-y-3">
              <span className="text-[11px] font-mono uppercase font-black text-gray-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#D4AF37]" />
                Règles de Cohérence & Héritage
              </span>

              {/* If element is an essential child */}
              {selectedConfig.isRequiredForParent && (
                <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-600/40 text-[11px] text-emerald-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Fonctionnalité indispensable protégée
                  </div>
                  <p className="text-[10px] text-emerald-300/80 leading-normal">
                    Cette fonctionnalité est essentielle au module parent "{parentOfSelected?.name}". Elle reste active tant que le parent est ouvert.
                  </p>
                </div>
              )}

              {/* If parent is inactive, explain automatic child inaccessibility */}
              {parentOfSelected && parentOfSelected.status === 'INACTIVE' && (
                <div className="p-2.5 rounded-lg bg-rose-950/30 border border-rose-600/40 text-[11px] text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                    Inaccessibilité citoyenne héritée
                  </div>
                  <p className="text-[10px] text-rose-300/80 leading-normal">
                    Le module parent "{parentOfSelected.name}" est actuellement inactif. Cet élément hérite automatiquement de l'inaccessibilité sans écraser sa propre configuration.
                  </p>
                </div>
              )}

              {/* Technical Details */}
              <div className="space-y-1 text-[11px] text-gray-400 font-mono">
                <div className="flex justify-between">
                  <span className="text-gray-500">ID Module :</span>
                  <span className="text-white">{selectedConfig.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Composant Réel :</span>
                  <span className="text-white">{selectedConfig.componentName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Catégorie :</span>
                  <span className="text-white">{selectedConfig.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Dernière MaJ :</span>
                  <span className="text-gray-400">{new Date(selectedConfig.updatedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            </div>

            {/* 4. Reset to default button */}
            <div className="pt-2 flex items-center justify-between border-t border-gray-800/80">
              <button
                disabled={isSaving}
                onClick={() => handleReset(selectedConfig.id)}
                className="text-xs font-bold text-gray-400 hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rétablir configuration usine</span>
              </button>

              {isSuperFounder && (
                <button
                  disabled={isSaving}
                  onClick={handleResetAll}
                  className="text-[10px] font-mono text-rose-400 hover:text-rose-300 hover:underline"
                >
                  Tout Réinitialiser
                </button>
              )}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
