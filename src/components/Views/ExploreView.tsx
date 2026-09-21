import React from 'react';
import { 
  Compass, 
  MapPin, 
  ShieldCheck, 
  Users, 
  Store, 
  PhoneCall, 
  AlertTriangle, 
  ChevronRight, 
  Sparkles, 
  Search 
} from 'lucide-react';
import { CityPreset } from '../../types';
import { LEADERBOARD_SENTINELLES } from '../../data/mockData';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

interface ExploreViewProps {
  selectedCity: CityPreset;
  onOpenMonetization: () => void;
  onBack: () => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  selectedCity,
  onOpenMonetization,
  onBack
}) => {
  const { isModuleCitizenVisible } = useModuleRegistry();
  const showSentinel = isModuleCitizenVisible('sentinel');
  const showServices = isModuleCitizenVisible('services');
  const showPro = isModuleCitizenVisible('pro_dashboard');
  const showMonetization = isModuleCitizenVisible('monetization');
  return (
    <div className="w-full pb-28 space-y-4 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <AndroidBackButton onClick={onBack} label="Retour" />
          <h1 className="text-sm font-black text-white light:text-[#171513] font-serif">
            Explorer {selectedCity.name}
          </h1>
        </div>

        {showMonetization && (
          <button
            onClick={onOpenMonetization}
            className="flex items-center gap-1 text-[11px] font-black px-3 py-2 rounded-xl bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/30 transition-all min-h-[44px]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Marketplace</span>
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-3.5 top-3.5" />
        <input
          type="text"
          placeholder="Rechercher un quartier, service ou point de repère..."
          className="w-full pl-10 pr-3.5 py-3 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none shadow-sm transition-all"
        />
      </div>

      {/* 1. Quartiers Populaires & Surveillés */}
      <div className="space-y-2">
        <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider">
          Quartiers Populaires & Surveillance
        </h2>

        <div className="grid grid-cols-2 gap-2">
          {selectedCity.districts.slice(0, 6).map((district) => (
            <div
              key={district}
              className="p-3.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between shadow-sm hover:border-[#D4AF37]/40 transition-all"
            >
              <div className="min-w-0 pr-1">
                <h3 className="text-xs font-bold text-white light:text-[#171513] truncate">{district}</h3>
                <p className="text-[10px] text-emerald-400 light:text-emerald-600 font-bold flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 light:bg-emerald-600 shrink-0" />
                  <span className="truncate">Faible Risque</span>
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-600 light:text-[#8C867E] shrink-0" />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Sentinelles Actives du Secteur */}
      {showSentinel && (
        <div className="space-y-2.5 p-4 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black text-white light:text-[#171513] uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Sentinelles Actives en Garde</span>
            </h2>
            <span className="text-[10px] text-gray-400 light:text-[#8C867E] font-medium">4 sentinelles en ligne</span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto no-scrollbar py-1">
            {LEADERBOARD_SENTINELLES.map((sent) => (
              <div
                key={sent.id}
                className="p-2.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] shrink-0 w-32 text-center space-y-1"
              >
                <img src={sent.avatar} alt={sent.name} className="w-10 h-10 rounded-full mx-auto object-cover border-2 border-[#D4AF37]" />
                <h3 className="text-[11px] font-bold text-white light:text-[#171513] truncate">{sent.name}</h3>
                <span className="text-[9px] text-[#D4AF37] light:text-[#A98720] font-bold block">{sent.level}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Services Utiles Locaux */}
      {showServices && (
        <div className="space-y-2">
          <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider">
            Services Utiles & Dépannage
          </h2>

          <div className="grid grid-cols-2 gap-2">
            {[
              { name: 'Dépanneuses Auto', icon: '🚙', desc: 'Assistance 24h/24' },
              { name: 'Pharmacies de Garde', icon: '💊', desc: 'Disponibilités' },
              { name: 'Serruriers Agréés', icon: '🔑', desc: 'Intervention urgente' },
              { name: 'Gardiennage Privé', icon: '🛡️', desc: 'Sécurité événementielle' }
            ].map((srv) => (
              <div
                key={srv.name}
                onClick={onOpenMonetization}
                className="p-3.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37] cursor-pointer transition-all shadow-sm group min-h-[44px]"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform inline-block">{srv.icon}</span>
                <h3 className="text-xs font-bold text-white light:text-[#171513] mt-1">{srv.name}</h3>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661] mt-0.5">{srv.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Marketplace Teaser Banner */}
      {showPro && showMonetization && (
        <div 
          onClick={onOpenMonetization}
          className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#1A160B] to-[#0E0E0E] light:from-[#F7F4EC] light:to-[#FFFFFF] border border-[#D4AF37]/45 shadow-lg cursor-pointer hover:scale-[1.01] transition-all flex items-center justify-between min-h-[44px]"
        >
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-black text-[#D4AF37] light:text-[#A98720] uppercase font-mono tracking-widest block">
              AFRISOS MARKETPLACE
            </span>
            <h3 className="text-sm font-extrabold text-white light:text-[#171513] font-serif mt-0.5">
              Offres Chauffeurs VTC & Partenaires Pro
            </h3>
            <p className="text-[11px] text-gray-300 light:text-[#57524D] mt-1">
              Rejoignez le réseau professionnel certifié AfriSOS.
            </p>
          </div>
          <Store className="w-8 h-8 text-[#D4AF37] light:text-[#A98720] shrink-0" />
        </div>
      )}

    </div>
  );
};
