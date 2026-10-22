import React, { useState, useEffect } from 'react';
import { Home, Map, PlusCircle, SatelliteDish, Bell, MapPin, ChevronDown, ChevronUp, ShieldCheck, X } from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';

export type MainTab = 'home' | 'map' | 'report' | 'sentinel' | 'alerts' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  unreadAlertsCount?: number;
  isSuperFounder?: boolean;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount = 0,
  isSuperFounder = false,
  onOpenFounderTerritory,
  onOpenSovereignSignal
}) => {
  const { isModuleVisible } = useModuleRegistry();
  const { systemConfig, updateSystemConfig } = useAuth();
  const [showFounderMenu, setShowFounderMenu] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isPopupBlockingNav, setIsPopupBlockingNav] = useState(false);

  useEffect(() => {
    const handlePopupToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ isOpen?: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.isOpen === 'boolean') {
        setIsPopupBlockingNav(customEvent.detail.isOpen);
      }
    };
    window.addEventListener('afrisos:popup-toggle', handlePopupToggle);
    return () => window.removeEventListener('afrisos:popup-toggle', handlePopupToggle);
  }, []);

  const showHome = isModuleVisible('home', 'nav');
  const showMap = isModuleVisible('map', 'nav');
  const showReport = isModuleVisible('report', 'nav');
  const showSentinel = isModuleVisible('sentinel', 'nav');
  const showAlerts = isModuleVisible('alerts', 'nav');

  const handleDeactivateSovereign = async () => {
    if (window.confirm('Voulez-vous désactiver le bouton Signal Souverain ? Vous pourrez le réactiver depuis le tableau de bord.')) {
      await updateSystemConfig({ sovereignSignalEnabled: false });
      setShowFounderMenu(false);
    }
  };

  if (isPopupBlockingNav) {
    return null;
  }

  return (
    <div className={`fixed bottom-0 left-0 right-0 z-20 flex flex-col items-center transition-all duration-300 desktop:hidden ${isCollapsed ? 'pb-3' : 'pb-0.5'}`}>
      
      {/* Menu popup Founder (Uniquement si nav ouverte ou bouton seul) */}
      {!isCollapsed && showFounderMenu && isSuperFounder && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 bg-[#0C101A] light:bg-white border border-[#D4AF37]/50 rounded-2xl shadow-2xl p-2 w-64 z-30 animate-in fade-in slide-in-from-bottom-2 space-y-1">
          <div className="flex items-center justify-between px-2 py-1 border-b border-gray-800 light:border-gray-200">
            <div className="text-[10px] font-mono text-[#D4AF37] uppercase font-black">
              Centre de Contrôle Founder
            </div>
            <button 
              onClick={() => setShowFounderMenu(false)}
              className="p-1 rounded-full hover:bg-white/10 light:hover:bg-black/5 transition-colors"
              style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X className="w-4 h-4 text-gray-400" />
            </button>
          </div>

          <button onClick={() => { setShowFounderMenu(false); onTabChange('report'); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors">
            <PlusCircle className="w-4 h-4 text-[#D4AF37]" />
            <span>Publier un signalement</span>
          </button>

          {systemConfig.sovereignSignalEnabled ? (
            <div className="space-y-1 pt-1 border-t border-gray-800/50 light:border-gray-200/50">
              <button onClick={() => { setShowFounderMenu(false); if (onOpenSovereignSignal) onOpenSovereignSignal(); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-black text-[#D4AF37] hover:bg-[#D4AF37]/10 flex items-center gap-2 transition-colors">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span>Signal Souverain</span>
              </button>
              <button 
                onClick={handleDeactivateSovereign}
                className="w-full text-left px-3 py-1.5 rounded-lg text-[10px] font-bold text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors mt-1 opacity-70 hover:opacity-100"
              >
                <X className="w-3 h-3" />
                <span>Désactiver Signal Souverain</span>
              </button>
            </div>
          ) : (
            <button onClick={() => { setShowFounderMenu(false); if (onOpenFounderTerritory) onOpenFounderTerritory(); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors">
              <MapPin className="w-4 h-4 text-[#D4AF37]" />
              <span>Territoires & Carte</span>
            </button>
          )}
        </div>
      )}

      {/* Barre de navigation */}
      <nav className={`w-[calc(100%-1.5rem)] sm:w-[calc(100%-2.5rem)] max-w-md bg-[#050505] light:bg-[#FBF9F4] border border-gray-800/80 light:border-[#E5E0D5] rounded-full py-1.5 px-2 sm:px-4 shadow-sm transition-all duration-300 ${isCollapsed ? 'hidden' : 'flex'}`}>
        <div className="flex items-center justify-between w-full max-w-md mx-auto relative h-12 px-1">
          {/* 1. Accueil */}
          {showHome && (
            <button onClick={() => onTabChange('home')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'home' ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold' : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'}`}>
              <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.5]' : 'stroke-2'}`} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[56px] text-center">Accueil</span>
            </button>
          )}
          {/* 2. Carte */}
          {showMap && (
            <button onClick={() => onTabChange('map')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'map' ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold' : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'}`}>
              <Map className={`w-5 h-5 ${activeTab === 'map' ? 'stroke-[2.5]' : 'stroke-2'}`} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[56px] text-center">Carte</span>
            </button>
          )}
          {/* 3. Signaler (Elevated Center Button) */}
          {showReport && (
            <div className="relative -top-5 flex flex-col items-center">
              <button
                onClick={() => {
                  if (isSuperFounder) setShowFounderMenu(prev => !prev);
                  else onTabChange('report');
                }}
                className={`flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#D4AF37] text-black shadow-lg shadow-black/40 border-4 border-[#050505] light:border-[#FBF9F4] transform transition-all active:scale-95 hover:bg-[#E6C65A] ${activeTab === 'report' ? 'ring-2 ring-[#D4AF37] scale-105' : ''}`}
                title="Publier un signalement"
              >
                <PlusCircle className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.2]" />
              </button>
              <span className={`text-[9.5px] sm:text-[10px] font-bold -mt-0.5 ${activeTab === 'report' ? 'text-[#D4AF37] light:text-[#A98720]' : 'text-gray-300 light:text-[#171513]'}`}>
                Signaler
              </span>
            </div>
          )}
          {/* 4. Sentinelles */}
          {showSentinel && (
            <button onClick={() => onTabChange('sentinel')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'sentinel' ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold' : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'}`}>
              <SatelliteDish className={`w-5 h-5 ${activeTab === 'sentinel' ? 'stroke-[2.5]' : 'stroke-2'}`} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[60px] text-center">Sentinelles</span>
            </button>
          )}
          {/* 5. Notifications */}
          {showAlerts && (
            <button onClick={() => onTabChange('alerts')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 relative transition-all ${activeTab === 'alerts' ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold' : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'}`}>
              <Bell className={`w-5 h-5 ${activeTab === 'alerts' ? 'stroke-[2.5]' : 'stroke-2'}`} />
              {unreadAlertsCount > 0 && <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#050505] light:ring-[#FBF9F4]" />}
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[62px] text-center">Notifications</span>
            </button>
          )}
        </div>
      </nav>
      
      {/* Bouton de contrôle (Pliage/Dépliage) */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className={`p-1.5 rounded-full bg-[#0A0A0A] light:bg-[#FBF9F4] border border-gray-700 light:border-[#D5CEBF] text-[#D4AF37] flex items-center justify-center shadow-lg active:scale-95 transition-all -mt-0.5 ${isCollapsed ? 'mb-3' : 'mb-0.5'}`}
        title={isCollapsed ? "Ouvrir" : "Réduire"}
      >
        {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
    </div>
  );
};

