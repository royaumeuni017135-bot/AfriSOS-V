import React, { useState } from 'react';
import { 
  Compass, 
  MapPin, 
  ShieldCheck, 
  Users, 
  Store, 
  ChevronRight, 
  Sparkles, 
  Search,
  Building2,
  Ambulance,
  PhoneCall,
  Navigation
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

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'districts' | 'services' | 'hubs'>('all');

  // Filter districts based on search
  const filteredDistricts = selectedCity.districts.filter(d => 
    d.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Useful services data
  const servicesList = [
    { name: 'Dépanneuses Auto 24/7', icon: '🚙', desc: 'Remorquage et assistance rapide', category: 'auto' },
    { name: 'Pharmacies de Garde', icon: '💊', desc: 'Disponibilités et gardes de nuit', category: 'health' },
    { name: 'Serruriers Agréés', icon: '🔑', desc: 'Intervention d’urgence sécurisée', category: 'home' },
    { name: 'Gardiennage Privé', icon: '🛡️', desc: 'Protection événementielle et lieux', category: 'security' },
  ];

  const filteredServices = servicesList.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.desc.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Strategic hubs in the metropolis
  const strategicHubs = [
    { name: `Centre Hospitalier de ${selectedCity.name}`, type: 'Santé Urgence', icon: Ambulance, color: 'text-red-500 light:text-red-600', badge: 'Ouvert 24h/24' },
    { name: `Commissariat Central - ${selectedCity.name}`, type: 'Sécurité Publique', icon: ShieldCheck, color: 'text-blue-500 light:text-blue-600', badge: 'Secteur Protégé' },
    { name: `Caserne Principale Sapeurs-Pompiers`, type: 'Secours Civils', icon: Building2, color: 'text-amber-500 light:text-amber-600', badge: 'Garde Active' },
  ];

  return (
    <div className="w-full min-h-full px-3.5 sm:px-6 py-3 pb-36 space-y-5 sm:space-y-7 animate-in fade-in duration-200 touch-pan-y overscroll-y-contain [webkit-overflow-scrolling:touch]">
      
      {/* Header Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AndroidBackButton onClick={onBack} label="Retour" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-lg">{selectedCity.flag}</span>
                <h1 className="text-base sm:text-lg font-black text-white light:text-[#171513] font-serif truncate">
                  Métropole de {selectedCity.name}
                </h1>
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] truncate font-medium mt-0.5">
                {selectedCity.districts.length} quartiers & axes de surveillance active
              </p>
            </div>
          </div>

          {showMonetization && (
            <button
              onClick={onOpenMonetization}
              className="flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2.5 rounded-2xl bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/30 active:scale-95 transition-all shrink-0 min-h-[48px]"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Marketplace</span>
              <span className="sm:hidden">Pro</span>
            </button>
          )}
        </div>

        {/* Search Bar & Filters */}
        <div className="space-y-2.5 pt-1">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un quartier, service ou lieu..."
              className="w-full pl-11 pr-4 py-3 sm:py-3.5 rounded-2xl bg-[#141414] light:bg-[#FAF8F3] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none shadow-inner transition-all min-h-[48px]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 text-xs text-gray-400 hover:text-white px-2 py-1 rounded-lg"
              >
                Effacer
              </button>
            )}
          </div>

          {/* Quick Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 touch-pan-x">
            {[
              { id: 'all', label: 'Tout explorer' },
              { id: 'districts', label: `Quartiers (${selectedCity.districts.length})` },
              { id: 'services', label: 'Services 24/7' },
              { id: 'hubs', label: 'Lieux de secours' }
            ].map((chip) => {
              const active = selectedFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  onClick={() => setSelectedFilter(chip.id as any)}
                  className={`text-[11px] font-bold px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all border shrink-0 min-h-[36px] flex items-center ${
                    active
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-xs'
                      : 'bg-[#141414] light:bg-[#FAF8F3] text-gray-300 light:text-[#57524D] border-gray-800 light:border-[#E5E0D5] hover:border-gray-700'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1. Quartiers Populaires & Surveillance */}
      {(selectedFilter === 'all' || selectedFilter === 'districts') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#D4AF37]" />
              <span>Quartiers & Surveillance Territoriale</span>
            </h2>
            <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720]">
              {filteredDistricts.length} sur {selectedCity.districts.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {filteredDistricts.slice(0, 8).map((district) => (
              <div
                key={district}
                className="p-4 sm:p-4.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between shadow-sm hover:border-[#D4AF37]/50 active:scale-[0.98] transition-all cursor-pointer min-h-[64px]"
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 light:bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-emerald-400 light:text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-white light:text-[#171513] truncate">
                      {district}
                    </h3>
                    <p className="text-[10px] text-emerald-400 light:text-emerald-600 font-bold flex items-center gap-1 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 light:bg-emerald-600 shrink-0 animate-pulse" />
                      <span className="truncate">Secteur Sécurisé • Surveillance active</span>
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-500 light:text-[#8C867E] shrink-0" />
              </div>
            ))}

            {filteredDistricts.length === 0 && (
              <div className="col-span-full p-6 text-center rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-400 text-xs">
                Aucun quartier ne correspond à votre recherche.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Sentinelles Actives du Secteur */}
      {showSentinel && (selectedFilter === 'all' || selectedFilter === 'districts') && (
        <div className="p-4 sm:p-6 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-black text-white light:text-[#171513] uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Sentinelles Actives en Garde</span>
            </h2>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
              4 gardes en ligne
            </span>
          </div>

          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1 touch-pan-x scroll-smooth">
            {LEADERBOARD_SENTINELLES.map((sent) => (
              <div
                key={sent.id}
                className="snap-center shrink-0 w-36 sm:w-44 p-4 rounded-2xl bg-[#141414] light:bg-[#F8F5EE] border border-gray-800 light:border-[#E5E0D5] text-center space-y-2 active:scale-[0.97] transition-all min-h-[148px] flex flex-col items-center justify-center shadow-xs"
              >
                <div className="relative">
                  <img 
                    src={sent.avatar} 
                    alt={sent.name} 
                    className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shadow-md" 
                  />
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#141414] light:border-[#F8F5EE]" />
                </div>
                <div className="w-full min-w-0">
                  <h3 className="text-xs font-extrabold text-white light:text-[#171513] truncate">
                    {sent.name}
                  </h3>
                  <span className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-bold block mt-0.5">
                    {sent.level}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Services Utiles Locaux */}
      {showServices && (selectedFilter === 'all' || selectedFilter === 'services') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Store className="w-4 h-4 text-[#D4AF37]" />
              <span>Services Utiles & Intervention 24/7</span>
            </h2>
            <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720]">Agréés AfriSOS</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {filteredServices.map((srv) => (
              <div
                key={srv.name}
                onClick={onOpenMonetization}
                className="p-4 sm:p-5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center gap-4 min-h-[80px] shadow-sm hover:border-[#D4AF37] active:scale-[0.98] transition-all cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/20 border border-[#D4AF37]/30 flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                  {srv.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-extrabold text-white light:text-[#171513] truncate">
                    {srv.name}
                  </h3>
                  <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5 truncate">
                    {srv.desc}
                  </p>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-gray-500 light:text-[#8C867E] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Points Stratégiques & Lieux de Secours */}
      {(selectedFilter === 'all' || selectedFilter === 'hubs') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#D4AF37]" />
              <span>Points Stratégiques & Secours de la Métropole</span>
            </h2>
          </div>

          <div className="space-y-3">
            {strategicHubs.map((hub, idx) => {
              const IconComp = hub.icon;
              return (
                <div
                  key={idx}
                  className="p-4 sm:p-5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-4 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={`w-11 h-11 rounded-2xl bg-gray-900 light:bg-[#F5F2EB] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center shrink-0 ${hub.color}`}>
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold text-white light:text-[#171513] truncate">
                          {hub.name}
                        </h3>
                      </div>
                      <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5 flex items-center gap-2">
                        <span>{hub.type}</span>
                        <span>•</span>
                        <span className="text-[#D4AF37] light:text-[#A98720] font-bold">{hub.badge}</span>
                      </p>
                    </div>
                  </div>
                  <Navigation className="w-4 h-4 text-[#D4AF37] shrink-0" />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Marketplace Teaser Banner */}
      {showPro && showMonetization && (
        <div 
          onClick={onOpenMonetization}
          className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#1A160B] to-[#0E0E0E] light:from-[#F8F5EC] light:to-[#FFFFFF] border border-[#D4AF37]/50 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer active:scale-[0.98] transition-all min-h-[88px]"
        >
          <div className="min-w-0 pr-2 space-y-1">
            <span className="text-[10px] font-black text-[#D4AF37] light:text-[#A98720] uppercase font-mono tracking-widest block">
              AFRISOS MARKETPLACE
            </span>
            <h3 className="text-sm sm:text-base font-black text-white light:text-[#171513] font-serif">
              Chauffeurs VTC & Partenaires Pro Certifiés
            </h3>
            <p className="text-xs text-gray-300 light:text-[#57524D]">
              Accédez aux offres de mobilité et de sécurité professionnelle dans la métropole.
            </p>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black shrink-0 self-end sm:self-auto shadow-xs">
            Découvrir
          </div>
        </div>
      )}

    </div>
  );
};
