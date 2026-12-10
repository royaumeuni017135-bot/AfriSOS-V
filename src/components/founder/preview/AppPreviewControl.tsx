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
  ChevronUp,
  RefreshCw,
  X
} from 'lucide-react';
import { useModuleRegistry } from '../../../context/ModuleRegistryContext';
import { ModuleStatus, SystemModuleConfig, ModuleCategory } from '../../../types/moduleRegistry';
import { CANONICAL_DEFAULT_MODULES } from '../../../config/defaultModules';
import { HomeStudioCenter } from '../HomeStudioCenter';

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
  { id: 'drawer_menu_content', name: 'Contenu du menu latéral', route: 'drawer', category: 'system', icon: Layers, summary: 'Groupement des 4 modules parents du menu latéral : Sécurité et vigilance, Découvertes et services, Mon espace et offres, Application et support' },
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
  { id: 'pro_dashboard', name: 'Espace Pro & Ultra', route: 'pro', category: 'business', icon: Building, summary: 'Supervision de flottes logistiques et alertes de zones industrielles' },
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
    activateModule,
    deactivateModule,
    syncMissingModules,
    resetModule, 
    resetAllModules,
    isSuperFounder
  } = useModuleRegistry();

  // Selected state
  const [selectedPageId, setSelectedPageId] = useState<string>('report');
  const [selectedElementId, setSelectedElementId] = useState<string>('report');
  const [isInspectorModalOpen, setIsInspectorModalOpen] = useState<boolean>(false);
  const [studioMode, setStudioMode] = useState<'home_studio' | 'modules_mirror'>('home_studio');
  const [viewMode, setViewMode] = useState<'founder' | 'citizen'>('founder');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isSaving, setIsSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isPageSelectorOpen, setIsPageSelectorOpen] = useState<boolean>(true);
  const [showAdvancedControls, setShowAdvancedControls] = useState<boolean>(false);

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

  // Handlers avec feedback explicite (aucun échec silencieux)
  const handleGlobalActivate = async (moduleId: string) => {
    try {
      setIsSaving(true);
      const res = await activateModule(moduleId);
      if (res.success) {
        const saved = res.data;
        const visibleToCitizen = saved && saved.status === 'ACTIVE' && saved.isCitizenVisible !== false;
        setActionMessage({
          type: 'success',
          text: `Module "${getModuleConfig(moduleId).name}" ACTIVÉ : Statut=ACTIVE et Visibilité=Oui. Résultat pour un citoyen : ${visibleToCitizen ? 'VISIBLE' : 'MASQUÉ (parent inactif)'}.`
        });
      } else {
        setActionMessage({
          type: 'error',
          text: `Échec de l'activation pour "${getModuleConfig(moduleId).name}" : ${res.error || 'Erreur inconnue'}`
        });
      }
      setTimeout(() => setActionMessage(null), 6000);
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Exception lors de l'activation : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleGlobalDeactivate = async (moduleId: string) => {
    try {
      setIsSaving(true);
      const res = await deactivateModule(moduleId);
      if (res.success) {
        setActionMessage({
          type: 'success',
          text: `Module "${getModuleConfig(moduleId).name}" DÉSACTIVÉ : Statut=INACTIVE et Visibilité=Non. Résultat pour un citoyen : MASQUÉ.`
        });
      } else {
        setActionMessage({
          type: 'error',
          text: `Échec de la désactivation pour "${getModuleConfig(moduleId).name}" : ${res.error || 'Erreur inconnue'}`
        });
      }
      setTimeout(() => setActionMessage(null), 6000);
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Exception lors de la désactivation : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (moduleId: string, newStatus: ModuleStatus) => {
    try {
      setIsSaving(true);
      const res = await setModuleStatus(moduleId, newStatus);
      if (res.success) {
        setActionMessage({
          type: 'success',
          text: `Succès : Statut de "${getModuleConfig(moduleId).name}" mis à jour sur ${newStatus} et persisté dans Firestore.`
        });
      } else {
        setActionMessage({
          type: 'error',
          text: `Échec de mise à jour pour "${getModuleConfig(moduleId).name}" : ${res.error || 'Erreur inconnue'}`
        });
      }
      setTimeout(() => setActionMessage(null), 5000);
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Exception lors de la mise à jour : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleVisibilityToggle = async (moduleId: string, currentVisible: boolean) => {
    try {
      setIsSaving(true);
      const nextVal = !currentVisible;
      const res = await setModuleCitizenVisibility(moduleId, nextVal);
      if (res.success) {
        setActionMessage({
          type: 'success',
          text: `Succès : Visibilité citoyenne de "${getModuleConfig(moduleId).name}" mise à jour (${nextVal ? 'Visible' : 'Masqué'}) dans Firestore.`
        });
      } else {
        setActionMessage({
          type: 'error',
          text: `Échec de visibilité pour "${getModuleConfig(moduleId).name}" : ${res.error || 'Erreur inconnue'}`
        });
      }
      setTimeout(() => setActionMessage(null), 5000);
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Exception lors du basculement de visibilité : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncModules = async () => {
    try {
      setIsSaving(true);
      const res = await syncMissingModules();
      if (res.errors.length > 0) {
        setActionMessage({
          type: 'error',
          text: `Synchronisation partielle : ${res.created} module(s) créé(s) sur ${res.total}. Erreurs: ${res.errors.join(', ')}`
        });
      } else {
        setActionMessage({
          type: 'success',
          text: `Synchronisation réussie : ${res.created} nouveau(x) module(s) créé(s) dans Firestore (total ${res.total} vérifiés). Aucun statut existant écrasé.`
        });
      }
      setTimeout(() => setActionMessage(null), 6000);
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Erreur lors de la synchronisation : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async (moduleId: string) => {
    try {
      setIsSaving(true);
      const success = await resetModule(moduleId);
      if (success) {
        setActionMessage({
          type: 'success',
          text: `Module "${getModuleConfig(moduleId).name}" réinitialisé aux paramètres usine.`
        });
        setTimeout(() => setActionMessage(null), 3500);
      }
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Erreur lors de la réinitialisation : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 3500);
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
        setActionMessage({
          type: 'success',
          text: "Tous les modules ont été réinitialisés aux valeurs d'usine."
        });
        setTimeout(() => setActionMessage(null), 4000);
      }
    } catch (e: any) {
      setActionMessage({
        type: 'error',
        text: `Erreur lors de la réinitialisation globale : ${e?.message || e}`
      });
      setTimeout(() => setActionMessage(null), 4000);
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
    <div className="space-y-6 text-[#171513] dark:text-white max-w-7xl mx-auto select-none">
      {/* Sélecteur Principal : Studio de l'Accueil vs Miroir des Modules */}
      <div className="p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#080B12] border-2 border-[#D4AF37]/40 flex flex-wrap items-center gap-2 shadow-md">
        <button
          type="button"
          onClick={() => setStudioMode('home_studio')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[44px] ${
            studioMode === 'home_studio'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black shadow-md'
              : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>1. Studio de l'Accueil (Sections, Cartes & Navigation)</span>
        </button>

        <button
          type="button"
          onClick={() => setStudioMode('modules_mirror')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[44px] ${
            studioMode === 'modules_mirror'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black shadow-md'
              : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>2. Miroir des Pages & Statuts des Modules</span>
        </button>
      </div>

      {studioMode === 'home_studio' ? (
        <HomeStudioCenter />
      ) : (
        <>
      {/* 1. Header & Live Indicator */}
      <div className="bg-[#FAF7F0] dark:bg-gradient-to-r dark:from-gray-900 dark:via-gray-900/90 dark:to-black border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-5 shadow-sm dark:shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                Miroir Structurel & Contrôle de Déploiement
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-[#171513] dark:text-white mt-1 font-serif">
              Architecture & Gouvernance des Modules AfriSOS
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 max-w-3xl leading-relaxed">
              Inspectez et activez/désactivez en temps réel chaque page, section, zone fonctionnelle et bouton de l'application sans rechargement.
            </p>
          </div>

          {/* Quick Global Stats & Actions */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-800/80 border border-[#E5E0D5] dark:border-gray-700 text-[#57524D] dark:text-gray-300">
              Total : <strong className="text-[#171513] dark:text-white">{stats.total}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-600/40 text-emerald-800 dark:text-emerald-300 font-bold">
              Actifs : <strong>{stats.active}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-600/40 text-rose-800 dark:text-rose-300 font-bold">
              Verrouillés : <strong>{stats.inactive}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-600/40 text-amber-800 dark:text-amber-300 font-bold">
              Maintenance : <strong>{stats.maintenance}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-yellow-50 dark:bg-yellow-950/60 border border-yellow-300 dark:border-yellow-600/40 text-yellow-800 dark:text-yellow-300 font-bold">
              Bientôt : <strong>{stats.comingSoon}</strong>
            </span>

            {/* Bouton Synchroniser les modules (Fondateur) */}
            {isSuperFounder && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSyncModules}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-bold text-xs flex items-center gap-1.5 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                title="Crée dans Firestore tous les modules canoniques manquants sans écraser les statuts existants"
              >
                <RefreshCw className={`w-3.5 h-3.5 stroke-[2.5] ${isSaving ? 'animate-spin' : ''}`} />
                <span>Synchroniser les modules</span>
              </button>
            )}
          </div>
        </div>

        {/* Action toast message avec détails réels et aucune erreur silencieuse */}
        {actionMessage && (
          <div className={`mt-4 p-3.5 rounded-xl border text-xs font-mono flex items-center justify-between animate-fadeIn ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/50 text-rose-800 dark:text-rose-200'
          }`}>
            <span className="font-medium">{actionMessage.text}</span>
            <span className="text-[10px] font-bold shrink-0 ml-3">
              {actionMessage.type === 'success' ? 'Firestore ✓' : 'Échec ⚠️'}
            </span>
          </div>
        )}
      </div>

      {/* 2. Top Navigation Bar: Perspective View Mode & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF7F0] dark:bg-[#0C101A] border border-[#E5E0D5] dark:border-gray-800 p-3 rounded-2xl shadow-xs">
        
        {/* View Mode Toggle: Mode Fondateur vs Mode Citoyen */}
        <div className="flex items-center gap-2 bg-[#FAF7F0] dark:bg-gray-900/90 p-1 rounded-xl border border-[#E5E0D5] dark:border-gray-800">
          <button
            onClick={() => setViewMode('founder')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === 'founder'
                ? 'bg-[#D4AF37] text-black shadow-md font-black'
                : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Vue Fondateur (Tout afficher)</span>
          </button>

          <button
            onClick={() => setViewMode('citizen')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === 'citizen'
                ? 'bg-emerald-500 text-black shadow-md font-black'
                : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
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
            { id: 'finance', label: 'Boutique & Finances' },
            { id: 'services', label: 'Services' },
            { id: 'support', label: 'Assistance' },
            { id: 'system', label: 'Système' }
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                  : 'bg-[#FAF7F0] dark:bg-gray-900/50 text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-gray-200 border border-[#E5E0D5] dark:border-gray-800/60'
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
          <div className="bg-[#FAF7F0] dark:bg-[#0C101A] border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-3.5 shadow-xs">
            <div 
              onClick={() => setIsPageSelectorOpen(!isPageSelectorOpen)}
              className="text-[10px] font-mono uppercase font-bold text-[#57524D] dark:text-gray-400 px-1 flex items-center justify-between cursor-pointer select-none py-1 hover:text-[#171513] dark:hover:text-white transition-colors"
            >
              <div className="flex items-center gap-2 truncate pr-2">
                <span>Sélectionner une page réelle ({filteredPages.length}) :</span>
                <span className="text-[#8A6A12] dark:text-[#D4AF37] font-black truncate">Route : /{selectedPageConfig.route}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#8A6A12] dark:text-[#D4AF37] shrink-0 bg-[#D4AF37]/10 px-2 py-1 rounded-lg border border-[#D4AF37]/30">
                <span className="text-[9px] font-bold">{isPageSelectorOpen ? 'Replier' : 'Déplier'}</span>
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

                  if (viewMode === 'citizen' && !isVisible) {
                    return null;
                  }

                  return (
                    <button
                      key={page.id}
                      onClick={() => {
                        setSelectedPageId(page.id);
                        setSelectedElementId(page.id);
                        setIsInspectorModalOpen(true);
                      }}
                      className={`p-2.5 rounded-xl text-left transition-all border flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#171513] dark:text-white shadow-md ring-1 ring-[#D4AF37]/50'
                          : isLocked
                          ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/50 text-rose-800 dark:text-rose-300 hover:border-rose-500'
                          : 'bg-[#FAF7F0] dark:bg-gray-900/70 border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:border-[#D4AF37]/50 hover:text-[#171513] dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <div className="flex items-center gap-1.5 truncate">
                          <PageIcon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#8A6A12] dark:text-[#D4AF37]' : isLocked ? 'text-rose-500' : 'text-gray-500 dark:text-gray-400'}`} />
                          <span className="text-xs font-bold truncate">{page.name}</span>
                        </div>
                        {isLocked && <Lock className="w-3 h-3 text-rose-500 shrink-0" />}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#8C867E] dark:text-gray-400 font-mono">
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
          <div className="bg-[#FAF7F0] dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-5 shadow-xs space-y-4">
            
            {/* Mirror Header: Title & Identity of the inspected page */}
            <div className={`p-4 rounded-xl border transition-all ${
              selectedElementId === selectedPageConfig.id
                ? 'bg-[#D4AF37]/10 border-[#D4AF37]'
                : isElementLocked(selectedPageConfig.id)
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-600/50'
                : 'bg-[#FAF7F0] dark:bg-gray-900/80 border-[#E5E0D5] dark:border-gray-800'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-700 font-bold">
                      Page Principale
                    </span>
                    <span className="text-xs text-[#8C867E] dark:text-gray-400 font-mono">
                      Route: /{selectedPageConfig.route} • Composant: {selectedPageConfig.componentName}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-[#171513] dark:text-white mt-1 flex items-center gap-2">
                    {selectedPageConfig.name}
                    {isElementLocked(selectedPageConfig.id) && (
                      <span className="text-xs text-rose-600 dark:text-rose-400 font-mono font-bold flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" /> VERROUILLÉ
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400 mt-0.5 leading-relaxed">
                    {selectedPageConfig.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {renderStatusBadge(selectedPageConfig.status, selectedPageConfig.isCitizenVisible)}
                  <button
                    onClick={() => {
                      setSelectedElementId(selectedPageConfig.id);
                      setIsInspectorModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 bg-[#D4AF37] text-black border-[#D4AF37] shadow-xs cursor-pointer active:scale-95"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Contrôler en Pop-up</span>
                  </button>
                </div>
              </div>
            </div>

            {/* In Citizen View Mode: If Page is locked/inactive, show warning banner */}
            {viewMode === 'citizen' && isElementLocked(selectedPageConfig.id) && (
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-600/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0" />
                <div>
                  <strong className="block font-bold">Page Temporairement Inaccessible (Verrouillée)</strong>
                  <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-0.5">
                    Cette page a été verrouillée par le commandement central. Les citoyens voient un écran de sécurité restreint.
                  </p>
                </div>
              </div>
            )}

            {/* In Citizen View Mode: If Page is in maintenance, show maintenance banner */}
            {viewMode === 'citizen' && selectedPageConfig.status === 'MAINTENANCE' && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-600/60 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                <div>
                  <strong className="block font-bold">Page en Maintenance Technique</strong>
                  <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                    {selectedPageConfig.maintenanceMessage || 'Mise à niveau opérationnelle en cours. Accès temporairement suspendu.'}
                  </p>
                </div>
              </div>
            )}

            {/* In Citizen View Mode: If Page is Coming Soon */}
            {viewMode === 'citizen' && selectedPageConfig.status === 'COMING_SOON' && (
              <div className="p-4 rounded-xl bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-300 dark:border-yellow-600/60 text-yellow-800 dark:text-yellow-200 text-xs flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-yellow-500 shrink-0" />
                <div>
                  <strong className="block font-bold">Fonctionnalité Bientôt Disponible</strong>
                  <p className="text-[11px] text-yellow-700/80 dark:text-yellow-300/80 mt-0.5">
                    {selectedPageConfig.comingSoonMessage || 'Ce service est en cours de déploiement progressif sur votre zone.'}
                  </p>
                </div>
              </div>
            )}

            {/* HIERARCHICAL STRUCTURAL BLUEPRINT / SKELETON ZONES */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-[#57524D] dark:text-gray-400 border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
                <span className="flex items-center gap-1.5 text-[#8A6A12] dark:text-[#D4AF37]">
                  <Layers className="w-3.5 h-3.5" />
                  Zones Fonctionnelles & Sous-Modules Déclarés ({pageChildren.length})
                </span>
                <span className="text-[10px] text-[#8C867E] dark:text-gray-500">
                  Cliquez pour ouvrir la pop-up de contrôle
                </span>
              </div>

              {pageChildren.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#FAF7F0] dark:bg-gray-900/40 border border-dashed border-[#E5E0D5] dark:border-gray-800 text-center text-xs text-[#57524D] dark:text-gray-400">
                  <Info className="w-4 h-4 mx-auto text-[#8A6A12] dark:text-[#D4AF37] mb-1" />
                  Cette page est un composant unitaire sans sous-modules enfants déclarés. Son état est contrôlé au niveau global de la page.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pageChildren.map((child, index) => {
                    const isChildSelected = selectedElementId === child.id;
                    const isChildLocked = isElementLocked(child.id);
                    const isChildCitizenVisible = isElementCitizenVisible(child.id);

                    if (viewMode === 'citizen' && !isChildCitizenVisible) {
                      return null;
                    }

                    return (
                      <div
                        key={child.id}
                        onClick={() => {
                          setSelectedElementId(child.id);
                          setIsInspectorModalOpen(true);
                        }}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isChildSelected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-md'
                            : isChildLocked
                            ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/40 hover:border-rose-500'
                            : 'bg-[#FAF7F0] dark:bg-gray-900/60 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 hover:bg-white dark:hover:bg-gray-900/90'
                        }`}
                      >
                        {/* Element Identity & Structure */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-black/40 text-[#57524D] dark:text-gray-400 border border-[#E5E0D5] dark:border-gray-800">
                              Zone #{index + 1}
                            </span>
                            <span className="text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5">
                              {child.name}
                              {child.isRequiredForParent && (
                                <span className="text-[9px] font-mono text-[#8A6A12] dark:text-[#D4AF37] uppercase font-black" title="Fonctionnalité indispensable protégée">
                                  [Essentiel]
                                </span>
                              )}
                            </span>
                          </div>

                          <p className="text-xs text-[#57524D] dark:text-gray-400 leading-snug">
                            {child.shortDescription || child.description}
                          </p>

                          {/* Technical identifier */}
                          <div className="flex items-center gap-2 text-[10px] font-mono text-[#8C867E] dark:text-gray-500">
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
                              : 'bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-700'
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
          
          <div className="bg-[#FAF7F0] dark:bg-[#0C101A] border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-5 shadow-sm dark:shadow-2xl space-y-5 sticky top-4">
            
            {/* Dock Header: Selected Element Identity */}
            <div className="border-b border-[#E5E0D5] dark:border-gray-800/80 pb-4">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span className="text-[10px] font-mono uppercase font-black tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                    Panneau de Contrôle Associé
                  </span>
                </div>
                {renderStatusBadge(selectedConfig.status, selectedConfig.isCitizenVisible)}
              </div>

              <h3 className="text-base font-black text-[#171513] dark:text-white">
                {selectedConfig.name}
              </h3>
              
              {/* Hierarchy Breadcrumb */}
              {parentOfSelected ? (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-[#57524D] dark:text-gray-400">
                  <span className="text-[#8C867E] dark:text-gray-500">Module Parent :</span>
                  <button
                    onClick={() => {
                      setSelectedPageId(parentOfSelected.id);
                      setSelectedElementId(parentOfSelected.id);
                    }}
                    className="text-[#8A6A12] dark:text-[#D4AF37] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{parentOfSelected.name}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 font-mono flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Module Parent Principal ({pageChildren.length} sous-zones déclarées)</span>
                </div>
              )}

              <p className="text-xs text-[#57524D] dark:text-gray-400 mt-2 leading-relaxed">
                {selectedConfig.description || selectedConfig.shortDescription}
              </p>
            </div>

            {/* 1. État Unique et Clair : Ce que voit un citoyen */}
            {(() => {
              const isModActive = selectedConfig.status === 'ACTIVE';
              const isModCitizenVisible = selectedConfig.isCitizenVisible !== false;
              const hasParent = Boolean(parentOfSelected);
              const isParentActive = !parentOfSelected || parentOfSelected.status === 'ACTIVE';
              const isParentVisible = !parentOfSelected || parentOfSelected.isCitizenVisible !== false;

              let citizenSeesVisible = false;
              let reason = '';

              if (!isModActive) {
                citizenSeesVisible = false;
                reason = `Statut technique "${selectedConfig.status}" (inactif pour le public)`;
              } else if (!isModCitizenVisible) {
                citizenSeesVisible = false;
                reason = "Interrupteur de visibilité citoyenne basculé sur Masqué";
              } else if (hasParent && !isParentActive) {
                citizenSeesVisible = false;
                reason = `Module parent "${parentOfSelected?.name}" inactif (${parentOfSelected?.status})`;
              } else if (hasParent && !isParentVisible) {
                citizenSeesVisible = false;
                reason = `Module parent "${parentOfSelected?.name}" masqué par l'administration`;
              } else {
                citizenSeesVisible = true;
                reason = "Module et parent pleinement opérationnels et publiés";
              }

              return (
                <div className={`p-4 rounded-2xl border ${
                  citizenSeesVisible 
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-600/40 text-emerald-900 dark:text-emerald-100' 
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-600/40 text-rose-900 dark:text-rose-100'
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono uppercase font-black tracking-wider opacity-80">
                      Ce que voit un citoyen
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                      citizenSeesVisible 
                        ? 'bg-emerald-500 text-black' 
                        : 'bg-rose-600 text-white'
                    }`}>
                      {citizenSeesVisible ? <Check className="w-3 h-3 stroke-[3]" /> : <EyeOff className="w-3 h-3" />}
                      <span>{citizenSeesVisible ? 'Visible' : 'Masqué'}</span>
                    </span>
                  </div>
                  <p className="text-xs font-bold mt-1">
                    {reason}
                  </p>
                </div>
              );
            })()}

            {/* 2. Boutons Principaux : Activer = Apparaître Réellement */}
            <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 space-y-3">
              <div className="text-[11px] font-mono font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                Action Principale Souveraine
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleGlobalActivate(selectedConfig.id)}
                  className="py-3 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black text-xs uppercase tracking-wider shadow-md hover:scale-[1.02] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  title="Met ensemble status = ACTIVE et isCitizenVisible = true"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Activer</span>
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleGlobalDeactivate(selectedConfig.id)}
                  className="py-3 px-3 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-md hover:scale-[1.02] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  title="Met ensemble status = INACTIVE et isCitizenVisible = false"
                >
                  <EyeOff className="w-4 h-4" />
                  <span>Désactiver</span>
                </button>
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug">
                « Activer » publie le module immédiatement (Active + Visible). « Désactiver » le verrouille et le masque complètement.
              </p>
            </div>

            {/* 3. Mode Avancé (Optionnel / Dépliable) */}
            <div className="rounded-xl border border-[#E5E0D5] dark:border-gray-800/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedControls(!showAdvancedControls)}
                className="w-full p-3 bg-[#FAF7F0] dark:bg-gray-900/60 text-left flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Mode Avancé : Interrupteurs Séparés</span>
                </div>
                {showAdvancedControls ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showAdvancedControls && (
                <div className="p-4 bg-white dark:bg-black/40 border-t border-[#E5E0D5] dark:border-gray-800 space-y-4 animate-in fade-in duration-200">
                  {/* État technique seul */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-300">
                        Statut technique seul
                      </label>
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-[#D4AF37] border border-amber-500/20">
                        {selectedConfig.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { status: 'ACTIVE' as ModuleStatus, label: 'Actif', desc: 'Opérationnel' },
                        { status: 'INACTIVE' as ModuleStatus, label: 'Inactif', desc: 'Verrouillé' },
                        { status: 'MAINTENANCE' as ModuleStatus, label: 'Maintenance', desc: 'Message technique' },
                        { status: 'COMING_SOON' as ModuleStatus, label: 'Bientôt Dispo', desc: 'En préparation' },
                      ].map((st) => {
                        const isCurrent = selectedConfig.status === st.status;
                        return (
                          <button
                            key={st.status}
                            disabled={isSaving}
                            onClick={() => handleStatusChange(selectedConfig.id, st.status)}
                            className={`p-2 rounded-xl text-left transition-all border flex flex-col justify-between cursor-pointer ${
                              isCurrent
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#171513] dark:text-white shadow-md'
                                : 'bg-[#FAF7F0] dark:bg-gray-900/60 border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full mb-0.5">
                              <span className="text-xs font-bold">{st.label}</span>
                              {isCurrent && <Check className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />}
                            </div>
                            <span className="text-[9px] text-[#8C867E] dark:text-gray-400">{st.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Visibilité seule */}
                  <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-gray-900/80 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#171513] dark:text-white block">
                        Visibilité Citoyenne Seule
                      </span>
                      <span className="text-[10px] text-[#57524D] dark:text-gray-400 block">
                        {selectedConfig.isCitizenVisible !== false ? 'Affiché' : 'Masqué'}
                      </span>
                    </div>

                    <button
                      disabled={isSaving}
                      onClick={() => handleVisibilityToggle(selectedConfig.id, selectedConfig.isCitizenVisible !== false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        selectedConfig.isCitizenVisible !== false
                          ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                          : 'bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700'
                      }`}
                    >
                      {selectedConfig.isCitizenVisible !== false ? 'Oui' : 'Non'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Parent / Child Rules & Hierarchy Inspector */}
            <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#080B11] border border-[#E5E0D5] dark:border-gray-800/80 space-y-3">
              <span className="text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-gray-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                Règles de Cohérence & Héritage
              </span>

              {/* If element is an essential child */}
              {selectedConfig.isRequiredForParent && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-600/40 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Fonctionnalité indispensable protégée
                  </div>
                  <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 leading-normal">
                    Cette fonctionnalité est essentielle au module parent "{parentOfSelected?.name}". Elle reste active tant que le parent est ouvert.
                  </p>
                </div>
              )}

              {/* If parent is inactive, explain automatic child inaccessibility */}
              {parentOfSelected && parentOfSelected.status === 'INACTIVE' && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-600/40 text-[11px] text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    Inaccessibilité citoyenne héritée
                  </div>
                  <p className="text-[10px] text-rose-700/80 dark:text-rose-300/80 leading-normal">
                    Le module parent "{parentOfSelected.name}" est actuellement inactif. Cet élément hérite automatiquement de l'inaccessibilité sans écraser sa propre configuration.
                  </p>
                </div>
              )}

              {/* Technical Details */}
              <div className="space-y-1.5 text-[11px] text-[#57524D] dark:text-gray-400 font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">ID Module :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">Composant Réel :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.componentName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">Catégorie :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">Dernière MaJ :</span>
                  <span className="text-[#57524D] dark:text-gray-400">{new Date(selectedConfig.updatedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            </div>

            {/* 4. Reset to default button */}
            <div className="pt-2 flex items-center justify-between border-t border-[#E5E0D5] dark:border-gray-800/80">
              <button
                disabled={isSaving}
                onClick={() => handleReset(selectedConfig.id)}
                className="text-xs font-bold text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rétablir configuration usine</span>
              </button>

              {isSuperFounder && (
                <button
                  disabled={isSaving}
                  onClick={handleResetAll}
                  className="text-[10px] font-mono text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:underline cursor-pointer"
                >
                  Tout Réinitialiser
                </button>
              )}
            </div>

          </div>
        </div>

      </div>

      {/* POP-UP MODAL OVERLAY INSPECTOR FOR INSTANT ZERO-SCROLL CONFIGURATION */}
      {isInspectorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div 
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FAF7F0] dark:bg-[#0C101A] border-2 border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl space-y-5 text-[#171513] dark:text-white animate-in zoom-in-95 duration-200"
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E0D5] dark:border-gray-800 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span className="text-[10px] font-mono uppercase font-black tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                    Contrôle de Déploiement Souverain
                  </span>
                </div>
                <h3 className="text-lg font-black font-serif text-[#171513] dark:text-white truncate">
                  {selectedConfig.name}
                </h3>
                <p className="text-xs text-[#57524D] dark:text-gray-400">
                  {selectedConfig.description || selectedConfig.shortDescription}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsInspectorModalOpen(false)}
                className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-white/5 text-gray-400 hover:text-[#171513] dark:hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Switcher in Modal */}
            <div className="space-y-2">
              <label className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-300 uppercase block">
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
                      className={`p-3 rounded-xl text-left transition-all border flex flex-col justify-between cursor-pointer ${
                        isCurrent
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#171513] dark:text-white shadow-md ring-1 ring-[#D4AF37]'
                          : 'bg-[#FAF7F0] dark:bg-gray-900/60 border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white hover:border-[#D4AF37]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-xs font-bold">{st.label}</span>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />}
                      </div>
                      <span className="text-[10px] text-[#8C867E] dark:text-gray-400">{st.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visibility Toggle in Modal */}
            <div className="p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900/80 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-[#171513] dark:text-white block">Visibilité Citoyenne</span>
                <span className="text-[11px] text-[#57524D] dark:text-gray-400 block">
                  {selectedConfig.isCitizenVisible !== false ? 'Affiché normalement' : 'Totalement masqué'}
                </span>
              </div>

              <button
                disabled={isSaving}
                onClick={() => handleVisibilityToggle(selectedConfig.id, selectedConfig.isCitizenVisible !== false)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  selectedConfig.isCitizenVisible !== false
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/40 font-bold'
                    : 'bg-white dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-700'
                }`}
              >
                {selectedConfig.isCitizenVisible !== false ? '👁️ Affiché' : '🙈 Masqué'}
              </button>
            </div>

            {/* Rules of Coherence in Modal */}
            <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#080B11] border border-[#E5E0D5] dark:border-gray-800/80 space-y-2.5">
              <span className="text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-gray-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                Règles de Cohérence & Héritage
              </span>

              <div className="space-y-1.5 text-[11px] text-[#57524D] dark:text-gray-400 font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">ID Module :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">Composant Réel :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.componentName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C867E] dark:text-gray-500">Catégorie :</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedConfig.category}</span>
                </div>
              </div>
            </div>

            {/* Close Button in Modal */}
            <div className="pt-2 border-t border-[#E5E0D5] dark:border-gray-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsInspectorModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-mono font-black text-xs hover:bg-amber-400 transition-colors cursor-pointer shadow-md"
              >
                Fermer la pop-up
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

    </div>
  );
};
