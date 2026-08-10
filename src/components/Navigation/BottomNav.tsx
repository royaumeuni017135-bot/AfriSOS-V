import React from 'react';
import { Home, Map, PlusCircle, Bell, User } from 'lucide-react';

export type MainTab = 'home' | 'map' | 'report' | 'alerts' | 'profile';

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
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#000000]/95 light:bg-[#F5F1E6]/95 backdrop-blur-lg border-t border-[#D4AF37]/20 light:border-[#D4AF37]/30 safe-pb pt-1.5 px-3">
      <div className="flex items-center justify-around w-full max-w-lg mx-auto relative h-14">

        {/* 1. Accueil */}
        <button
          onClick={() => onTabChange('home')}
          className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
            activeTab === 'home'
              ? 'text-[#D4AF37] scale-105 font-bold'
              : 'text-gray-400 light:text-gray-500 hover:text-gray-200'
          }`}
        >
          <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[10px] mt-1 font-medium">Accueil</span>
        </button>

        {/* 2. Carte */}
        <button
          onClick={() => onTabChange('map')}
          className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
            activeTab === 'map'
              ? 'text-[#D4AF37] scale-105 font-bold'
              : 'text-gray-400 light:text-gray-500 hover:text-gray-200'
          }`}
        >
          <Map className={`w-5 h-5 ${activeTab === 'map' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[10px] mt-1 font-medium">Carte</span>
        </button>

        {/* 3. Signaler (Elevated Center Button) */}
        <div className="relative -top-5 flex flex-col items-center">
          <button
            onClick={() => onTabChange('report')}
            className={`flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr from-[#D4AF37] via-[#F3C649] to-[#FFE285] text-black shadow-lg shadow-[#D4AF37]/30 border-4 border-[#000000] light:border-[#F5F1E6] transform transition-all active:scale-95 ${
              activeTab === 'report' ? 'ring-4 ring-[#D4AF37]/40 scale-105' : ''
            }`}
            title="Publier un signalement"
          >
            <PlusCircle className="w-8 h-8 stroke-[2.5]" />
          </button>
          <span className={`text-[10px] font-bold -mt-0.5 ${
            activeTab === 'report' ? 'text-[#D4AF37]' : 'text-gray-300 light:text-gray-700'
          }`}>
            Signaler
          </span>
        </div>

        {/* 4. Alertes */}
        <button
          onClick={() => onTabChange('alerts')}
          className={`flex flex-col items-center justify-center w-14 py-1 relative transition-all ${
            activeTab === 'alerts'
              ? 'text-[#D4AF37] scale-105 font-bold'
              : 'text-gray-400 light:text-gray-500 hover:text-gray-200'
          }`}
        >
          <Bell className={`w-5 h-5 ${activeTab === 'alerts' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          {unreadAlertsCount > 0 && (
            <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#000000] light:ring-[#F5F1E6]" />
          )}
          <span className="text-[10px] mt-1 font-medium">Alertes</span>
        </button>

        {/* 5. Profil */}
        <button
          onClick={() => onTabChange('profile')}
          className={`flex flex-col items-center justify-center w-14 py-1 transition-all ${
            activeTab === 'profile'
              ? 'text-[#D4AF37] scale-105 font-bold'
              : 'text-gray-400 light:text-gray-500 hover:text-gray-200'
          }`}
        >
          <User className={`w-5 h-5 ${activeTab === 'profile' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[10px] mt-1 font-medium">Profil</span>
        </button>

      </div>
    </nav>
  );
};
