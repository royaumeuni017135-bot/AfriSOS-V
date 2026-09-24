import React, { useState } from 'react';
import { 
  Smartphone, 
  Eye, 
  Users, 
  ShieldCheck, 
  RotateCcw, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Lock, 
  Sliders, 
  MapPin, 
  Camera, 
  Video, 
  Mic, 
  FileText, 
  MessageSquare, 
  Send, 
  Heart, 
  Navigation, 
  Compass, 
  Sparkles, 
  Crown, 
  ExternalLink, 
  Layers, 
  ChevronRight, 
  ArrowRight,
  Info,
  Check,
  X,
  Volume2,
  Menu,
  Bell,
  Home,
  Map,
  PlusCircle,
  User,
  Share2,
  Search,
  Filter,
  ShieldAlert
} from 'lucide-react';
import { useModuleRegistry } from '../../../context/ModuleRegistryContext';
import { SystemModuleConfig, ModuleStatus } from '../../../types/moduleRegistry';
import { AfriSOSLogo } from '../../branding/AfriSOSLogo';

const PREVIEW_CITIES = [
  { name: 'Abidjan (Cocody)' },
  { name: 'Abidjan (Plateau)' },
  { name: 'Abidjan (Yopougon)' },
  { name: 'Bouaké' },
  { name: 'Yamoussoukro' },
  { name: 'San-Pédro' },
  { name: 'Korhogo' }
];

export type PreviewPageId = 
  | 'home' 
  | 'map' 
  | 'report' 
  | 'copilot' 
  | 'publications' 
  | 'trip_protection' 
  | 'family' 
  | 'profile' 
  | 'alerts';

export const AppPreviewControl: React.FC = () => {
  const { 
    modules, 
    modulesList, 
    getModule, 
    getParentModule, 
    getChildModules, 
    isModuleCitizenVisible, 
    isModuleActive, 
    setModuleStatus, 
    setModuleCitizenVisibility, 
    validateStatusChange,
    resetModule
  } = useModuleRegistry();

  // Mode: Founder Omniscient vs Citizen Strict
  const [viewMode, setViewMode] = useState<'founder' | 'citizen'>('founder');
  
  // Current screen in the phone simulator
  const [activePage, setActivePage] = useState<PreviewPageId>('home');

  // Currently inspected module or sub-feature in the Compact Control Dock
  const [selectedModuleId, setSelectedModuleId] = useState<string>('home');

  // Phone simulator interactive states
  const [phoneDrawerOpen, setPhoneDrawerOpen] = useState(false);
  const [selectedCityIndex, setSelectedCityIndex] = useState(0);
  const currentCity = PREVIEW_CITIES[selectedCityIndex] || PREVIEW_CITIES[0];

  // Feedback notifications for actions
  const [actionNotice, setActionNotice] = useState<{ message: string; type: 'success' | 'warning' | 'error' } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Helper to show notice
  const showNotice = (message: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setActionNotice({ message, type });
    setTimeout(() => setActionNotice(null), 4500);
  };

  const selectedModule = getModule(selectedModuleId) || getModule('home')!;
  const parentOfSelected = selectedModule.parentId ? getModule(selectedModule.parentId) : undefined;
  const childrenOfSelected = getChildModules(selectedModule.id);

  // Status change handler with validation
  const handleStatusChange = async (targetId: string, newStatus: ModuleStatus) => {
    const validation = validateStatusChange(targetId, newStatus);
    if (!validation.allowed) {
      showNotice(validation.reason || 'Modification non autorisée pour préserver la cohérence parent-enfant.', 'error');
      return;
    }

    try {
      setIsSaving(true);
      const ok = await setModuleStatus(targetId, newStatus);
      if (ok) {
        showNotice(`Statut de "${getModule(targetId)?.name || targetId}" mis à jour : ${newStatus}`, 'success');
      } else {
        showNotice('Impossible de sauvegarder la configuration.', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Erreur technique lors de la sauvegarde.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCitizenVisibilityToggle = async (targetId: string, currentVisible: boolean) => {
    try {
      setIsSaving(true);
      const ok = await setModuleCitizenVisibility(targetId, !currentVisible);
      if (ok) {
        showNotice(`Visibilité citoyenne de "${getModule(targetId)?.name}" modifiée.`, 'success');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToDefault = async (targetId: string) => {
    try {
      setIsSaving(true);
      await resetModule(targetId);
      showNotice(`Configuration de "${getModule(targetId)?.name}" réinitialisée par défaut.`, 'success');
    } finally {
      setIsSaving(false);
    }
  };

  // Check visibility according to the active mode
  const isElementVisibleInCurrentMode = (id: string): boolean => {
    if (viewMode === 'founder') return true;
    return isModuleCitizenVisible(id);
  };

  const isElementActiveInCurrentMode = (id: string): boolean => {
    if (viewMode === 'founder') return true;
    return isModuleActive(id);
  };

  // Dynamic status badge styling
  const renderStatusBadge = (status: ModuleStatus, isCitizenVisible = true) => {
    if (isCitizenVisible === false || status === 'HIDDEN') {
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 border border-gray-700">
          <Eye className="w-2.5 h-2.5" /> MASQUÉ
        </span>
      );
    }
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> ACTIF
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
            <Lock className="w-2.5 h-2.5" /> INACTIF
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <Sliders className="w-2.5 h-2.5" /> MAINTENANCE
          </span>
        );
      case 'COMING_SOON':
        return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
            <Clock className="w-2.5 h-2.5" /> BIENTÔT
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-700 text-gray-300">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Mode Toggle */}
      <div className="bg-[#0C101A] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-40 bg-[#D4AF37]/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Smartphone className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="text-lg font-black tracking-wide text-white uppercase font-sans">
                APP — Aperçu Miniature & Contrôle Souverain
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                Temps Réel
              </span>
            </div>
            <p className="text-xs text-gray-400 max-w-2xl leading-relaxed">
              Naviguez dans l'application comme sur un smartphone réel. Cliquez sur n'importe quel élément ou zone pour ajuster son statut, sa visibilité et inspecter l'héritage parent/enfant sans quitter l'interface.
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center gap-2 bg-[#05070D] p-1.5 rounded-xl border border-gray-800">
            <button
              onClick={() => setViewMode('founder')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'founder'
                  ? 'bg-[#D4AF37] text-black shadow-lg shadow-[#D4AF37]/20 font-black'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Aperçu Fondateur</span>
            </button>

            <button
              onClick={() => setViewMode('citizen')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'citizen'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 font-black'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Vision Citoyen Réelle</span>
            </button>
          </div>
        </div>

        {/* Quick Page Jump Pills */}
        <div className="mt-4 pt-3 border-t border-gray-800/80 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
          <span className="text-[10px] font-mono uppercase text-gray-500 font-bold shrink-0 mr-1">
            Écran actif :
          </span>
          {[
            { id: 'home', label: 'Accueil' },
            { id: 'map', label: 'Carte' },
            { id: 'report', label: 'Signaler' },
            { id: 'copilot', label: 'Raphaël AI' },
            { id: 'publications', label: 'Publications' },
            { id: 'trip_protection', label: 'Trajets' },
            { id: 'family', label: 'Famille' },
            { id: 'profile', label: 'Profil' },
            { id: 'alerts', label: 'Alertes' },
          ].map((item) => {
            const pageMod = getModule(item.id);
            const isCitizenAllowed = pageMod ? isModuleCitizenVisible(pageMod.id) : true;
            const isSelected = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActivePage(item.id as PreviewPageId);
                  setSelectedModuleId(item.id);
                  setPhoneDrawerOpen(false);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/50 shadow'
                    : 'bg-gray-900/60 text-gray-400 hover:text-gray-200 border border-gray-800/60'
                } ${viewMode === 'citizen' && !isCitizenAllowed ? 'opacity-40 line-through' : ''}`}
              >
                <span>{item.label}</span>
                {viewMode === 'founder' && pageMod && pageMod.status !== 'ACTIVE' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Action Notice Toast */}
      {actionNotice && (
        <div className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 shadow-2xl ${
          actionNotice.type === 'error'
            ? 'bg-rose-950/90 text-rose-200 border-rose-600/60'
            : actionNotice.type === 'warning'
              ? 'bg-amber-950/90 text-amber-200 border-amber-500/60'
              : 'bg-emerald-950/90 text-emerald-200 border-emerald-500/60'
        }`}>
          <div className="flex items-center gap-2">
            {actionNotice.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : actionNotice.type === 'warning' ? (
              <Info className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{actionNotice.message}</span>
          </div>
          <button 
            onClick={() => setActionNotice(null)}
            className="text-gray-400 hover:text-white p-1 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Dual Grid: Smartphone Preview + Compact Control Dock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* ==================================================================== */}
        {/* LEFT COLUMN: THE REALISTIC SMARTPHONE PREVIEW (Android First)        */}
        {/* ==================================================================== */}
        <div className="lg:col-span-7 flex flex-col items-center">
          
          {/* Smartphone Hardware Shell */}
          <div className="w-full max-w-[390px] bg-[#121417] p-3 rounded-[46px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] border-4 border-gray-800/90 relative select-none">
            
            {/* Physical Hardware Buttons (Volume & Power) */}
            <div className="absolute -left-[7px] top-28 w-[3px] h-10 bg-gray-700 rounded-l" />
            <div className="absolute -left-[7px] top-42 w-[3px] h-14 bg-gray-700 rounded-l" />
            <div className="absolute -right-[7px] top-32 w-[3px] h-12 bg-gray-700 rounded-r" />

            {/* Inner Phone Screen Frame */}
            <div className="bg-[#050505] rounded-[38px] overflow-hidden border border-gray-900 flex flex-col h-[700px] relative text-white">
              
              {/* 1. Android Status Bar with Camera Punch-hole */}
              <div className="h-7 bg-black/90 backdrop-blur px-5 flex items-center justify-between text-[11px] font-mono text-gray-400 shrink-0 z-40 border-b border-gray-900/50">
                <span className="font-bold text-gray-200">09:41</span>
                {/* Punch-hole camera */}
                <div className="w-3.5 h-3.5 rounded-full bg-black border border-gray-800 shadow-inner flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#05111F]" />
                </div>
                <div className="flex items-center gap-1.5 text-gray-300">
                  <span className="text-[9px] font-black text-[#D4AF37]">5G</span>
                  <div className="w-4 h-2.5 border border-gray-400 rounded-sm p-0.5 flex items-center">
                    <div className="h-full w-full bg-emerald-400 rounded-2xs" />
                  </div>
                </div>
              </div>

              {/* 2. Global AfriSOS Header */}
              <div className="bg-[#080B11]/95 backdrop-blur-md px-3.5 py-2.5 border-b border-gray-800/80 flex items-center justify-between shrink-0 z-30">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPhoneDrawerOpen(prev => !prev)}
                    className="p-1.5 rounded-lg bg-gray-900/80 hover:bg-gray-800 text-gray-300 transition-colors"
                    title="Menu latéral"
                  >
                    <Menu className="w-4 h-4 text-[#D4AF37]" />
                  </button>
                  <div 
                    onClick={() => {
                      setActivePage('home');
                      setSelectedModuleId('home');
                    }}
                    className="cursor-pointer flex items-center gap-1.5"
                  >
                    <AfriSOSLogo size="sm" />
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* City selector dropdown */}
                  <select
                    value={selectedCityIndex}
                    onChange={(e) => setSelectedCityIndex(Number(e.target.value))}
                    className="bg-gray-900 border border-gray-700/80 text-[10px] text-[#D4AF37] font-bold rounded-lg px-2 py-1 outline-none"
                  >
                    {PREVIEW_CITIES.map((city, idx) => (
                      <option key={city.name} value={idx}>
                        {city.name}
                      </option>
                    ))}
                  </select>

                  {/* Bell Notifications */}
                  <button
                    onClick={() => {
                      setActivePage('alerts');
                      setSelectedModuleId('alerts');
                    }}
                    className="p-1.5 rounded-lg bg-gray-900/80 text-gray-300 relative"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-[#D4AF37] rounded-full" />
                  </button>

                  {/* Profile avatar */}
                  <button
                    onClick={() => {
                      setActivePage('profile');
                      setSelectedModuleId('profile');
                    }}
                    className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#D4AF37] to-amber-200 text-black flex items-center justify-center font-black text-[10px]"
                  >
                    F
                  </button>
                </div>
              </div>

              {/* 3. Slide-over Miniature Left Drawer */}
              {phoneDrawerOpen && (
                <div className="absolute inset-0 z-50 bg-black/70 backdrop-blur-sm flex animate-in fade-in duration-150">
                  <div className="w-64 bg-[#0A0D14] h-full border-r border-gray-800 p-4 flex flex-col justify-between overflow-y-auto">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-gray-800">
                        <div className="flex items-center gap-2">
                          <AfriSOSLogo size="sm" />
                        </div>
                        <button
                          onClick={() => setPhoneDrawerOpen(false)}
                          className="p-1 rounded-lg hover:bg-gray-800 text-gray-400"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-3 space-y-1 text-xs">
                        {[
                          { id: 'home', label: 'Accueil & Risques', icon: Home },
                          { id: 'map', label: 'Carte Interactive', icon: Map },
                          { id: 'report', label: 'Signaler un Danger', icon: PlusCircle },
                          { id: 'copilot', label: 'Raphaël AI', icon: Sparkles },
                          { id: 'publications', label: 'Publications Citoyennes', icon: Camera },
                          { id: 'trip_protection', label: 'Trajet Protégé', icon: Navigation },
                          { id: 'family', label: 'Cercle Famille', icon: Users },
                          { id: 'alerts', label: 'Centre d\'Alertes', icon: Bell },
                          { id: 'profile', label: 'Mon Profil Sentinelle', icon: User },
                        ].map((navItem) => {
                          const itemMod = getModule(navItem.id);
                          const isCitVisible = itemMod ? isModuleCitizenVisible(navItem.id) : true;
                          
                          // If in citizen view and not visible, omit cleanly
                          if (viewMode === 'citizen' && !isCitVisible) return null;

                          const IconComponent = navItem.icon;
                          const isCurrent = activePage === navItem.id;

                          return (
                            <button
                              key={navItem.id}
                              onClick={() => {
                                setActivePage(navItem.id as PreviewPageId);
                                setSelectedModuleId(navItem.id);
                                setPhoneDrawerOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors ${
                                isCurrent
                                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40'
                                  : 'text-gray-300 hover:bg-gray-900'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <IconComponent className="w-4 h-4 text-[#D4AF37] shrink-0" />
                                <span className="truncate text-xs">{navItem.label}</span>
                              </div>
                              {viewMode === 'founder' && itemMod && renderStatusBadge(itemMod.status, itemMod.isCitizenVisible)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-800 text-[10px] text-gray-500 font-mono">
                      AfriSOS Sovereign Preview
                    </div>
                  </div>
                  <div className="flex-1" onClick={() => setPhoneDrawerOpen(false)} />
                </div>
              )}

              {/* 4. Active Page Main Scrollable Canvas */}
              <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3 bg-[#050505]">
                
                {/* ---------------------------------------------------------------- */}
                {/* PAGE: ACCUEIL (HOME)                                             */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'home' && (
                  <div className="space-y-3">
                    {/* Element: Synthèse du risque communal (home_risk_banner) */}
                    {isElementVisibleInCurrentMode('home_risk_banner') && (
                      <div 
                        onClick={() => setSelectedModuleId('home_risk_banner')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer relative ${
                          selectedModuleId === 'home_risk_banner'
                            ? 'ring-2 ring-[#D4AF37] bg-[#121620]'
                            : 'bg-[#0E121A] border-gray-800 hover:border-gray-700'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[10px] text-gray-400 uppercase font-bold flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#D4AF37]" /> Vigilance {currentCity.name}
                          </span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('home_risk_banner')?.status || 'ACTIVE')}
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <div>
                            <span className="text-base font-black text-white">Niveau Modéré (2/5)</span>
                            <p className="text-[10px] text-gray-400">Circulation fluide avec 3 ralentissements signalés.</p>
                          </div>
                          <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping" />
                        </div>
                      </div>
                    )}

                    {/* Element: Alertes officielles actives (home_active_alerts) */}
                    {isElementVisibleInCurrentMode('home_active_alerts') && (
                      <div 
                        onClick={() => setSelectedModuleId('home_active_alerts')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer relative bg-amber-950/30 border-amber-600/40 ${
                          selectedModuleId === 'home_active_alerts' ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[10px] font-mono font-black text-amber-300 uppercase flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Alerte Prioritaire Sécurité
                          </span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('home_active_alerts')?.status || 'ACTIVE')}
                        </div>
                        <p className="text-[11px] text-amber-100/90 leading-tight">
                          Fortes pluies prévues sur la lagune Ébrié. Privilégiez les corridors sécurisés.
                        </p>
                      </div>
                    )}

                    {/* Element: Bouton Signalement Rapide (home_quick_report) */}
                    {isElementVisibleInCurrentMode('home_quick_report') && (
                      <div
                        onClick={() => setSelectedModuleId('home_quick_report')}
                        className={`p-3 rounded-2xl bg-gradient-to-r from-red-600 to-rose-700 text-white flex items-center justify-between cursor-pointer shadow-lg transition-all ${
                          selectedModuleId === 'home_quick_report' ? 'ring-2 ring-white scale-[1.01]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                            <PlusCircle className="w-5 h-5 text-white" />
                          </div>
                          <div>
                            <span className="font-black text-xs">Signalement Rapide</span>
                            <p className="text-[10px] text-white/80">Transmettre un danger en 10 secondes</p>
                          </div>
                        </div>
                        {viewMode === 'founder' ? (
                          renderStatusBadge(getModule('home_quick_report')?.status || 'ACTIVE')
                        ) : (
                          <ChevronRight className="w-4 h-4 text-white/80" />
                        )}
                      </div>
                    )}

                    {/* Element: Flux unifié de vigilance (home_vigilance_feed) */}
                    {isElementVisibleInCurrentMode('home_vigilance_feed') && (
                      <div 
                        onClick={() => setSelectedModuleId('home_vigilance_feed')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                          selectedModuleId === 'home_vigilance_feed'
                            ? 'ring-2 ring-[#D4AF37] bg-[#121620]'
                            : 'bg-[#0A0E17] border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[10px] text-[#D4AF37] uppercase font-black">
                            Flux de Vigilance Locale
                          </span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('home_vigilance_feed')?.status || 'ACTIVE')}
                        </div>

                        {/* Miniature Card 1 */}
                        <div className="p-2 rounded-xl bg-gray-900/90 border border-gray-800/80 text-[11px] space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-gray-400">
                            <span className="text-[#D4AF37] font-bold">Cocody Blockhauss</span>
                            <span>Il y a 12 min</span>
                          </div>
                          <p className="text-gray-200">Feu tricolore en panne au carrefour Duncan. Prudence.</p>
                        </div>

                        {/* Miniature Card 2 */}
                        <div className="p-2 rounded-xl bg-gray-900/90 border border-gray-800/80 text-[11px] space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-gray-400">
                            <span className="text-[#D4AF37] font-bold">Plateau Indénié</span>
                            <span>Il y a 34 min</span>
                          </div>
                          <p className="text-gray-200">Ralentissement important sens Adjamé-Plateau.</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: CARTE (MAP)                                                */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'map' && (
                  <div className="space-y-3">
                    {/* Simulated Leaflet Map Canvas */}
                    <div 
                      onClick={() => setSelectedModuleId('map')}
                      className={`relative h-64 rounded-2xl overflow-hidden border cursor-pointer ${
                        selectedModuleId === 'map' ? 'ring-2 ring-[#D4AF37]' : 'border-gray-800'
                      } bg-[#0c141f]`}
                    >
                      {/* Stylized Map Grid */}
                      <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />
                      
                      {/* Markers for sub-features */}
                      {isElementVisibleInCurrentMode('map_incidents') && (
                        <div 
                          onClick={(e) => { e.stopPropagation(); setSelectedModuleId('map_incidents'); }}
                          className="absolute top-12 left-20 bg-red-600 text-white p-1 rounded-full shadow-lg animate-bounce"
                          title="Incident géolocalisé"
                        >
                          <MapPin className="w-4 h-4" />
                        </div>
                      )}

                      {isElementVisibleInCurrentMode('map_publications') && (
                        <div 
                          onClick={(e) => { e.stopPropagation(); setSelectedModuleId('map_publications'); }}
                          className="absolute top-28 right-16 bg-[#D4AF37] text-black p-1 rounded-full shadow-lg"
                          title="Publication citoyenne"
                        >
                          <Camera className="w-4 h-4" />
                        </div>
                      )}

                      {isElementVisibleInCurrentMode('map_alerts_official') && (
                        <div 
                          onClick={(e) => { e.stopPropagation(); setSelectedModuleId('map_alerts_official'); }}
                          className="absolute bottom-16 left-1/3 bg-amber-500 text-black p-1 rounded-full shadow-lg"
                          title="Alerte officielle"
                        >
                          <ShieldAlert className="w-4 h-4" />
                        </div>
                      )}

                      {isElementVisibleInCurrentMode('map_sos_radar') && (
                        <div 
                          onClick={(e) => { e.stopPropagation(); setSelectedModuleId('map_sos_radar'); }}
                          className="absolute bottom-8 right-10 bg-rose-600 text-white p-1.5 rounded-full ring-4 ring-rose-500/30 animate-pulse"
                          title="Radar SOS"
                        >
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                      )}

                      {/* GPS Recenter Button */}
                      {isElementVisibleInCurrentMode('map_location_picker') && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedModuleId('map_location_picker'); }}
                          className="absolute bottom-3 left-3 bg-[#0A0D14]/90 p-2 rounded-xl border border-gray-700 text-[#D4AF37] shadow"
                        >
                          <Navigation className="w-4 h-4" />
                        </button>
                      )}

                      {/* Map Layer Legend in founder mode */}
                      {viewMode === 'founder' && (
                        <div className="absolute top-2 right-2 bg-black/80 backdrop-blur px-2 py-1 rounded-lg border border-gray-800 text-[9px] font-mono text-gray-300 space-y-0.5">
                          <div>Incidents : {getModule('map_incidents')?.status}</div>
                          <div>Photos : {getModule('map_publications')?.status}</div>
                          <div>SOS Radar : {getModule('map_sos_radar')?.status}</div>
                        </div>
                      )}
                    </div>

                    {/* Sub-Feature Quick Pickers for the Map */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { id: 'map_incidents', label: 'Incidents bruts', icon: MapPin },
                        { id: 'map_publications', label: 'Photos / Vidéos', icon: Camera },
                        { id: 'map_alerts_official', label: 'Alertes décrets', icon: ShieldAlert },
                        { id: 'map_sos_radar', label: 'Radar SOS actif', icon: ShieldCheck },
                      ].map((item) => {
                        const m = getModule(item.id);
                        if (viewMode === 'citizen' && !isModuleCitizenVisible(item.id)) return null;
                        const IconC = item.icon;
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedModuleId(item.id)}
                            className={`p-2 rounded-xl border cursor-pointer transition-all ${
                              selectedModuleId === item.id
                                ? 'bg-[#121620] border-[#D4AF37]'
                                : 'bg-gray-900/60 border-gray-800 hover:border-gray-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 mb-1">
                              <IconC className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span className="font-bold text-[11px] truncate">{item.label}</span>
                            </div>
                            {viewMode === 'founder' && m && renderStatusBadge(m.status)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: SIGNALER (REPORT)                                          */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'report' && (
                  <div className="space-y-3">
                    <div className="text-xs">
                      <h3 className="font-black text-sm text-white">Transmettre un Signalement</h3>
                      <p className="text-[10px] text-gray-400">Protection géolocalisée et vérification R2.</p>
                    </div>

                    {/* Sub-Feature: Description (report_desc) [OBLIGATOIRE] */}
                    {isElementVisibleInCurrentMode('report_desc') && (
                      <div 
                        onClick={() => setSelectedModuleId('report_desc')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                          selectedModuleId === 'report_desc'
                            ? 'ring-2 ring-[#D4AF37] bg-[#121620]'
                            : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <label className="text-[11px] font-bold text-gray-300 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                            <span>Description du danger *</span>
                            <span className="text-[9px] text-[#D4AF37] font-mono">(Obligatoire)</span>
                          </label>
                          {viewMode === 'founder' && renderStatusBadge(getModule('report_desc')?.status || 'ACTIVE')}
                        </div>
                        <div className="w-full h-16 bg-black/50 rounded-xl border border-gray-800 p-2 text-[11px] text-gray-400">
                          Décrivez précisément ce qui se passe...
                        </div>
                      </div>
                    )}

                    {/* Sub-Features: Photo, Vidéo, Audio Media Uploads */}
                    <div className="grid grid-cols-3 gap-2">
                      {/* Photo (R2) */}
                      {isElementVisibleInCurrentMode('report_photo') && (
                        <div
                          onClick={() => setSelectedModuleId('report_photo')}
                          className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                            selectedModuleId === 'report_photo'
                              ? 'bg-[#121620] border-[#D4AF37]'
                              : 'bg-gray-900/70 border-gray-800 hover:border-gray-700'
                          }`}
                        >
                          <Camera className="w-4 h-4 mx-auto text-[#D4AF37] mb-1" />
                          <span className="text-[10px] font-bold block">Photo (R2)</span>
                          {viewMode === 'founder' && (
                            <div className="mt-1">
                              {renderStatusBadge(getModule('report_photo')?.status || 'ACTIVE')}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Vidéo (R2) */}
                      {isElementVisibleInCurrentMode('report_video') && (
                        <div
                          onClick={() => setSelectedModuleId('report_video')}
                          className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                            selectedModuleId === 'report_video'
                              ? 'bg-[#121620] border-[#D4AF37]'
                              : 'bg-gray-900/70 border-gray-800 hover:border-gray-700'
                          }`}
                        >
                          <Video className="w-4 h-4 mx-auto text-[#D4AF37] mb-1" />
                          <span className="text-[10px] font-bold block">Vidéo (R2)</span>
                          {viewMode === 'founder' && (
                            <div className="mt-1">
                              {renderStatusBadge(getModule('report_video')?.status || 'ACTIVE')}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Audio (COMING_SOON strictly) */}
                      {isElementVisibleInCurrentMode('report_audio') && (
                        <div
                          onClick={() => setSelectedModuleId('report_audio')}
                          className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                            selectedModuleId === 'report_audio'
                              ? 'bg-[#2A230F] border-[#D4AF37]'
                              : 'bg-gray-900/70 border-gray-800 hover:border-gray-700'
                          }`}
                        >
                          <Mic className="w-4 h-4 mx-auto text-[#D4AF37] mb-1" />
                          <span className="text-[10px] font-bold block">Audio</span>
                          <div className="mt-1">
                            {renderStatusBadge('COMING_SOON')}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Submit Button */}
                    <button className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/20">
                      <Send className="w-3.5 h-3.5" />
                      <span>Transmettre l'alerte</span>
                    </button>
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: RAPHAËL AI (COPILOT)                                       */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'copilot' && (
                  <div className="space-y-3">
                    {/* Header */}
                    <div 
                      onClick={() => setSelectedModuleId('copilot')}
                      className={`p-3 rounded-2xl bg-gradient-to-r from-[#17130A] to-[#0A0D14] border border-[#D4AF37]/40 cursor-pointer ${
                        selectedModuleId === 'copilot' ? 'ring-2 ring-[#D4AF37]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                          <span className="font-black text-xs text-white">Raphaël AI — Gardien Souverain</span>
                        </div>
                        {viewMode === 'founder' && renderStatusBadge(getModule('copilot')?.status || 'ACTIVE')}
                      </div>
                      <p className="text-[10px] text-gray-400 mt-1">
                        Analyse préventive et orientation sécuritaire en continu.
                      </p>
                    </div>

                    {/* Chat Bubble simulation (copilot_chat) */}
                    {isElementVisibleInCurrentMode('copilot_chat') && (
                      <div 
                        onClick={() => setSelectedModuleId('copilot_chat')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          selectedModuleId === 'copilot_chat' ? 'ring-2 ring-[#D4AF37] bg-[#121620]' : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] text-gray-400">
                          <span className="text-[#D4AF37] font-bold">Raphaël AI</span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('copilot_chat')?.status || 'ACTIVE')}
                        </div>
                        <p className="text-xs text-gray-200">
                          Bonjour Sentinelle. La circulation est dense sur le 3ème pont Henri Konan Bédié. Je vous conseille d'emprunter le boulevard lagunaire.
                        </p>
                      </div>
                    )}

                    {/* Copilot sub-features grid */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { id: 'copilot_analysis', label: 'Analyse de situation', icon: Sliders },
                        { id: 'copilot_trip', label: 'Conseil de trajet', icon: Navigation },
                        { id: 'copilot_intel', label: 'Synthèse d\'intelligence', icon: Sparkles },
                        { id: 'copilot_skills', label: 'Arbre de compétences', icon: Crown },
                      ].map((item) => {
                        const m = getModule(item.id);
                        if (viewMode === 'citizen' && !isModuleCitizenVisible(item.id)) return null;
                        const IconC = item.icon;
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedModuleId(item.id)}
                            className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                              selectedModuleId === item.id
                                ? 'bg-[#121620] border-[#D4AF37]'
                                : 'bg-gray-900/60 border-gray-800 hover:border-gray-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 mb-1">
                              <IconC className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span className="font-bold text-[11px] truncate">{item.label}</span>
                            </div>
                            {viewMode === 'founder' && m && renderStatusBadge(m.status)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: PUBLICATIONS CITOYENNES                                    */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'publications' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <h3 className="font-black text-sm text-white">Fil Communautaire</h3>
                      {viewMode === 'founder' && renderStatusBadge(getModule('publications')?.status || 'ACTIVE')}
                    </div>

                    {/* Sub-Feature: publications_feed */}
                    {isElementVisibleInCurrentMode('publications_feed') && (
                      <div 
                        onClick={() => setSelectedModuleId('publications_feed')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                          selectedModuleId === 'publications_feed'
                            ? 'ring-2 ring-[#D4AF37] bg-[#121620]'
                            : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#D4AF37] text-black font-black flex items-center justify-center text-[10px]">
                              A
                            </div>
                            <span className="font-bold text-white">Amadou K.</span>
                          </div>
                          <span className="text-[10px] text-gray-400">Yopougon Maroc</span>
                        </div>

                        <p className="text-xs text-gray-200">
                          Route dégagée après le carrefour sable. Les agents régulent le trafic.
                        </p>

                        {/* Simulated Photo (R2) */}
                        {isElementVisibleInCurrentMode('publications_photo') && (
                          <div 
                            onClick={(e) => { e.stopPropagation(); setSelectedModuleId('publications_photo'); }}
                            className={`h-28 rounded-xl bg-gradient-to-tr from-gray-900 to-gray-800 border flex items-center justify-center text-gray-400 text-xs ${
                              selectedModuleId === 'publications_photo' ? 'border-[#D4AF37]' : 'border-gray-800'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs text-gray-300">
                              <Camera className="w-4 h-4 text-[#D4AF37]" />
                              <span>Photo Cloudflare R2 certifiée</span>
                            </div>
                          </div>
                        )}

                        {/* Reactions and Comments */}
                        <div className="flex items-center justify-between pt-1 border-t border-gray-800/80 text-[11px] text-gray-400">
                          <button className="flex items-center gap-1.5 hover:text-[#D4AF37]">
                            <Heart className="w-3.5 h-3.5 text-[#D4AF37]" />
                            <span>14 J'aime</span>
                          </button>
                          
                          {isElementVisibleInCurrentMode('publications_comments') && (
                            <button 
                              onClick={(e) => { e.stopPropagation(); setSelectedModuleId('publications_comments'); }}
                              className="flex items-center gap-1.5 hover:text-[#D4AF37]"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                              <span>6 Commentaires</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: TRAJET PROTÉGÉ (TRIP)                                      */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'trip_protection' && (
                  <div className="space-y-3">
                    <div className="text-xs">
                      <h3 className="font-black text-sm text-white">Trajet Protégé OSRM</h3>
                      <p className="text-[10px] text-gray-400">Calcul d'itinéraires et évitement des zones à risque.</p>
                    </div>

                    {isElementVisibleInCurrentMode('trip_routing') && (
                      <div 
                        onClick={() => setSelectedModuleId('trip_routing')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          selectedModuleId === 'trip_routing' ? 'ring-2 ring-[#D4AF37] bg-[#121620]' : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[10px] text-[#D4AF37] font-bold">Itinéraire Actif</span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('trip_routing')?.status || 'ACTIVE')}
                        </div>
                        <div className="text-xs text-gray-200">
                          Plateau ➔ Aéroport Félix Houphouët-Boigny
                        </div>
                        <div className="text-[10px] text-emerald-400 font-mono">
                          22 min • 14.8 km • Corridor sécurisé
                        </div>
                      </div>
                    )}

                    {isElementVisibleInCurrentMode('trip_avoidance') && (
                      <div 
                        onClick={() => setSelectedModuleId('trip_avoidance')}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                          selectedModuleId === 'trip_avoidance' ? 'ring-2 ring-[#D4AF37] bg-[#121620]' : 'bg-amber-950/20 border-amber-600/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[10px] text-amber-400 font-bold">Évitement Dynamique</span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('trip_avoidance')?.status || 'ACTIVE')}
                        </div>
                        <p className="text-[11px] text-gray-300">
                          1 zone sous tension contournée à Treichville.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: PROFIL CITOYEN                                             */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'profile' && (
                  <div className="space-y-3">
                    <div 
                      onClick={() => setSelectedModuleId('profile')}
                      className={`p-3 rounded-2xl bg-gray-900 border cursor-pointer ${
                        selectedModuleId === 'profile' ? 'ring-2 ring-[#D4AF37]' : 'border-gray-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#D4AF37] text-black font-black flex items-center justify-center text-sm">
                          FS
                        </div>
                        <div>
                          <div className="font-black text-sm text-white">Fondateur Souverain</div>
                          <div className="text-[10px] text-[#D4AF37] font-mono">Niveau Sentinelle Élite • 1 250 XP</div>
                        </div>
                      </div>
                    </div>

                    {isElementVisibleInCurrentMode('profile_my_publications') && (
                      <div
                        onClick={() => setSelectedModuleId('profile_my_publications')}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                          selectedModuleId === 'profile_my_publications'
                            ? 'ring-2 ring-[#D4AF37] bg-[#121620]'
                            : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Camera className="w-4 h-4 text-[#D4AF37]" />
                          <div>
                            <span className="text-xs font-bold text-white">Mes Publications</span>
                            <p className="text-[10px] text-gray-400">Consulter et gérer mes partages R2</p>
                          </div>
                        </div>
                        {viewMode === 'founder' ? (
                          renderStatusBadge(getModule('profile_my_publications')?.status || 'ACTIVE')
                        ) : (
                          <ChevronRight className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: FAMILLE (FAMILY CIRCLE)                                    */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'family' && (
                  <div className="space-y-3">
                    <div className="text-xs">
                      <h3 className="font-black text-sm text-white">Family Circle</h3>
                      <p className="text-[10px] text-gray-400">Protection et localisation partagée des proches.</p>
                    </div>

                    {isElementVisibleInCurrentMode('family_members') && (
                      <div
                        onClick={() => setSelectedModuleId('family_members')}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all space-y-2 ${
                          selectedModuleId === 'family_members' ? 'ring-2 ring-[#D4AF37] bg-[#121620]' : 'bg-gray-900/80 border-gray-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">Cercle Proche (3 membres)</span>
                          {viewMode === 'founder' && renderStatusBadge(getModule('family_members')?.status || 'ACTIVE')}
                        </div>
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between p-1.5 rounded-lg bg-gray-950">
                            <span>Amina (Fille)</span>
                            <span className="text-emerald-400 font-mono text-[10px]">À l'école • En sécurité</span>
                          </div>
                          <div className="flex items-center justify-between p-1.5 rounded-lg bg-gray-950">
                            <span>Moussa (Conjoint)</span>
                            <span className="text-emerald-400 font-mono text-[10px]">Au bureau • En sécurité</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ---------------------------------------------------------------- */}
                {/* PAGE: ALERTES & FLUX                                             */}
                {/* ---------------------------------------------------------------- */}
                {activePage === 'alerts' && (
                  <div className="space-y-3">
                    <div className="text-xs">
                      <h3 className="font-black text-sm text-white">Centre d'Alertes</h3>
                      <p className="text-[10px] text-gray-400">Notifications d'urgence et décrets territoriaux.</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-950/20 border border-amber-600/40 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-amber-300 font-bold">
                        <span>Alerte Trafic</span>
                        <span>08:15</span>
                      </div>
                      <p className="text-gray-200">Ralentissement majeur carrefour Duncan.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Android Bottom Navigation (5 Canonical Tabs) */}
              <div className="bg-[#080B11]/95 backdrop-blur-lg border-t border-gray-800/80 px-2 py-1.5 shrink-0 z-30">
                <div className="flex items-center justify-around relative h-12">
                  
                  {/* Tab 1: Accueil */}
                  {isElementVisibleInCurrentMode('home') && (
                    <button
                      onClick={() => {
                        setActivePage('home');
                        setSelectedModuleId('home');
                      }}
                      className={`flex flex-col items-center justify-center transition-all ${
                        activePage === 'home' ? 'text-[#D4AF37] font-bold' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <Home className="w-4 h-4" />
                      <span className="text-[9px] mt-0.5">Accueil</span>
                    </button>
                  )}

                  {/* Tab 2: Carte */}
                  {isElementVisibleInCurrentMode('map') && (
                    <button
                      onClick={() => {
                        setActivePage('map');
                        setSelectedModuleId('map');
                      }}
                      className={`flex flex-col items-center justify-center transition-all ${
                        activePage === 'map' ? 'text-[#D4AF37] font-bold' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <Map className="w-4 h-4" />
                      <span className="text-[9px] mt-0.5">Carte</span>
                    </button>
                  )}

                  {/* Tab 3: Signaler (Central Elevated Button) */}
                  {isElementVisibleInCurrentMode('report') && (
                    <div className="relative -top-3.5 flex flex-col items-center">
                      <button
                        onClick={() => {
                          setActivePage('report');
                          setSelectedModuleId('report');
                        }}
                        className={`w-11 h-11 rounded-full bg-gradient-to-tr from-[#D4AF37] to-amber-200 text-black flex items-center justify-center shadow-lg transition-transform ${
                          activePage === 'report' ? 'scale-110 ring-2 ring-white' : 'hover:scale-105'
                        }`}
                      >
                        <PlusCircle className="w-6 h-6 stroke-[2.5]" />
                      </button>
                      <span className="text-[8px] font-black uppercase text-[#D4AF37] mt-0.5">Signaler</span>
                    </div>
                  )}

                  {/* Tab 4: Raphaël AI / Sentinelles */}
                  {isElementVisibleInCurrentMode('copilot') && (
                    <button
                      onClick={() => {
                        setActivePage('copilot');
                        setSelectedModuleId('copilot');
                      }}
                      className={`flex flex-col items-center justify-center transition-all ${
                        activePage === 'copilot' ? 'text-[#D4AF37] font-bold' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span className="text-[9px] mt-0.5">Raphaël</span>
                    </button>
                  )}

                  {/* Tab 5: Alertes */}
                  {isElementVisibleInCurrentMode('alerts') && (
                    <button
                      onClick={() => {
                        setActivePage('alerts');
                        setSelectedModuleId('alerts');
                      }}
                      className={`flex flex-col items-center justify-center transition-all ${
                        activePage === 'alerts' ? 'text-[#D4AF37] font-bold' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                      <span className="text-[9px] mt-0.5">Alertes</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Android Gesture Bar */}
              <div className="h-4 bg-black flex items-center justify-center shrink-0">
                <div className="w-28 h-1 bg-gray-600 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        {/* ==================================================================== */}
        {/* RIGHT COLUMN: THE COMPACT CONTROL DOCK (PANNEAU DE CONTRÔLE ASSOCIÉ) */}
        {/* ==================================================================== */}
        <div className="lg:col-span-5 space-y-4">
          
          <div className="bg-[#0C101A] border border-gray-800 rounded-2xl p-5 shadow-2xl space-y-5">
            
            {/* Dock Header: Selected Element Identity */}
            <div className="border-b border-gray-800/80 pb-4">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#D4AF37]" />
                  <span className="text-[10px] font-mono uppercase font-black tracking-wider text-[#D4AF37]">
                    Panneau de Contrôle Associé
                  </span>
                </div>
                {renderStatusBadge(selectedModule.status, selectedModule.isCitizenVisible)}
              </div>

              <h3 className="text-base font-black text-white">
                {selectedModule.name}
              </h3>
              
              {/* Hierarchy Breadcrumb */}
              {parentOfSelected ? (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-400">
                  <span className="text-gray-500">Module Parent :</span>
                  <button
                    onClick={() => setSelectedModuleId(parentOfSelected.id)}
                    className="text-[#D4AF37] hover:underline font-bold flex items-center gap-1"
                  >
                    <span>{parentOfSelected.name}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="mt-1 text-xs text-emerald-400 font-mono flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Module Parent Principal ({childrenOfSelected.length} sous-fonctionnalités)</span>
                </div>
              )}

              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                {selectedModule.description}
              </p>
            </div>

            {/* 1. Status Selection Buttons (ACTIF, INACTIF, MAINTENANCE, BIENTÔT, MASQUÉ) */}
            <div className="space-y-2">
              <label className="text-xs font-mono font-bold text-gray-300 uppercase block">
                Modifier le Statut Opérationnel :
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { status: 'ACTIVE' as ModuleStatus, label: 'Actif', color: 'emerald' },
                  { status: 'INACTIVE' as ModuleStatus, label: 'Inactif', color: 'rose' },
                  { status: 'MAINTENANCE' as ModuleStatus, label: 'Maintenance', color: 'amber' },
                  { status: 'COMING_SOON' as ModuleStatus, label: 'Bientôt Dispo', color: 'yellow' },
                ].map((st) => {
                  const isCurrent = selectedModule.status === st.status;
                  return (
                    <button
                      key={st.status}
                      disabled={isSaving}
                      onClick={() => handleStatusChange(selectedModule.id, st.status)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-between border ${
                        isCurrent
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white shadow-md'
                          : 'bg-gray-900/60 border-gray-800 text-gray-400 hover:text-white hover:border-gray-700'
                      }`}
                    >
                      <span>{st.label}</span>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-[#D4AF37]" />}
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
                  {selectedModule.isCitizenVisible !== false
                    ? 'Visible pour les citoyens sur les interfaces publiques'
                    : 'Masqué complètement aux citoyens (sans espace vide)'}
                </span>
              </div>

              <button
                disabled={isSaving}
                onClick={() => handleCitizenVisibilityToggle(selectedModule.id, selectedModule.isCitizenVisible !== false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  selectedModule.isCitizenVisible !== false
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                    : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700'
                }`}
              >
                {selectedModule.isCitizenVisible !== false ? 'Affiché' : 'Masqué'}
              </button>
            </div>

            {/* 3. Parent / Child Rules & Hierarchy Inspector */}
            <div className="p-4 rounded-xl bg-[#080B11] border border-gray-800/80 space-y-3">
              <span className="text-[11px] font-mono uppercase font-black text-gray-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#D4AF37]" />
                Règles de Cohérence & Héritage
              </span>

              {/* If element is an essential child */}
              {selectedModule.isRequiredForParent && (
                <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-600/40 text-[11px] text-emerald-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Fonctionnalité indispensable protégée
                  </div>
                  <p className="text-[10px] text-emerald-300/80 leading-normal">
                    Cette fonctionnalité est essentielle au module parent "{parentOfSelected?.name}". La désactiver individuellement rendrait le parent incohérent. Elle reste donc protégée tant que le parent est actif.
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
                    Le module parent "{parentOfSelected.name}" est actuellement inactif. Cet élément hérite automatiquement de l'inaccessibilité pour les citoyens sans écraser sa propre configuration.
                  </p>
                </div>
              )}

              {/* Sibling / Child sub-features explorer */}
              {childrenOfSelected.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-gray-800/80">
                  <span className="text-[10px] font-mono text-gray-400 uppercase font-bold block">
                    Sous-fonctionnalités ({childrenOfSelected.length}) :
                  </span>
                  <div className="space-y-1">
                    {childrenOfSelected.map((child) => (
                      <button
                        key={child.id}
                        onClick={() => setSelectedModuleId(child.id)}
                        className={`w-full p-2 rounded-lg text-left text-xs transition-colors flex items-center justify-between border ${
                          selectedModuleId === child.id
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white font-bold'
                            : 'bg-gray-900/60 border-gray-800 text-gray-300 hover:bg-gray-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <ChevronRight className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span className="truncate">{child.name}</span>
                          {child.isRequiredForParent && (
                            <span className="text-[9px] font-mono text-[#D4AF37] uppercase">*</span>
                          )}
                        </div>
                        {renderStatusBadge(child.status, child.isCitizenVisible)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4. Reset to default button */}
            <div className="pt-2 flex items-center justify-between border-t border-gray-800/80">
              <button
                disabled={isSaving}
                onClick={() => handleResetToDefault(selectedModule.id)}
                className="text-xs font-bold text-gray-400 hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rétablir configuration usine</span>
              </button>

              <span className="text-[10px] font-mono text-gray-500">
                Firestore afri-3e790
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
