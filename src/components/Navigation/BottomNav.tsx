import React from 'react';
import { Home, Map, PlusCircle, ShieldCheck, Bell } from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

export type MainTab = 'home' | 'map' | 'report' | 'sentinel' | 'alerts' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  unreadAlertsCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount = 0
}) => {
  const { isModuleVisible } = useModuleRegistry();

  const showHome = isModuleVisible('home', 'nav');
  const showMap = isModuleVisible('map', 'nav');
  const showReport = isModuleVisible('report', 'nav');
  const showSentinel = isModuleVisible('sentinel', 'nav');
  const showAlerts = isModuleVisible('alerts', 'nav');

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#050505]/95 light:bg-[#FBF9F4]/95 backdrop-blur-lg border-t border-gray-800/80 light:border-[#E5E0D5] safe-pb pt-1.5 px-3">
      <div className="flex items-center justify-around w-full max-w-lg mx-auto relative h-14">

        {/* 1. Accueil */}
        {showHome && (
          <button
            onClick={() => onTabChange('home')}
            className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
              activeTab === 'home'
                ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold'
                : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'
            }`}
          >
            <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className="text-[10px] mt-1 font-medium">Accueil</span>
          </button>
        )}

        {/* 2. Carte */}
        {showMap && (
          <button
            onClick={() => onTabChange('map')}
            className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
              activeTab === 'map'
                ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold'
                : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'
            }`}
          >
            <Map className={`w-5 h-5 ${activeTab === 'map' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className="text-[10px] mt-1 font-medium">Carte</span>
          </button>
        )}

        {/* 3. Signaler (Elevated Center Button) */}
        {showReport && (
          <div className="relative -top-5 flex flex-col items-center">
            <button
              onClick={() => onTabChange('report')}
              className={`flex items-center justify-center w-14 h-14 rounded-full bg-[#D4AF37] text-black shadow-lg shadow-black/40 border-4 border-[#050505] light:border-[#FBF9F4] transform transition-all active:scale-95 hover:bg-[#E6C65A] ${
                activeTab === 'report' ? 'ring-2 ring-[#D4AF37] scale-105' : ''
              }`}
              title="Publier un signalement"
            >
              <PlusCircle className="w-8 h-8 stroke-[2.2]" />
            </button>
            <span className={`text-[10px] font-bold -mt-0.5 ${
              activeTab === 'report' ? 'text-[#D4AF37] light:text-[#A98720]' : 'text-gray-300 light:text-[#171513]'
            }`}>
              Signaler
            </span>
          </div>
        )}

        {/* 4. Sentinelles */}
        {showSentinel && (
          <button
            onClick={() => onTabChange('sentinel')}
            className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
              activeTab === 'sentinel'
                ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold'
                : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'
            }`}
          >
            <ShieldCheck className={`w-5 h-5 ${activeTab === 'sentinel' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            <span className="text-[10px] mt-1 font-medium">Sentinelles</span>
          </button>
        )}

        {/* 5. Notifications */}
        {showAlerts && (
          <button
            onClick={() => onTabChange('alerts')}
            className={`flex flex-col items-center justify-center w-14 py-1 relative transition-all ${
              activeTab === 'alerts'
                ? 'text-[#D4AF37] light:text-[#A98720] scale-105 font-bold'
                : 'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]'
            }`}
          >
            <Bell className={`w-5 h-5 ${activeTab === 'alerts' ? 'stroke-[2.5]' : 'stroke-2'}`} />
            {unreadAlertsCount > 0 && (
              <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#050505] light:ring-[#FBF9F4]" />
            )}
            <span className="text-[10px] mt-1 font-medium">Notifications</span>
          </button>
        )}

      </div>
    </nav>
  );
};

