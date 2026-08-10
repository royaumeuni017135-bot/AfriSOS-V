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
  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="text-xs text-[#D4AF37] font-bold">
            ← Retour
          </button>
          <h1 className="text-base font-extrabold text-white font-serif">Explorer {selectedCity.name}</h1>
        </div>

        <button
          onClick={onOpenMonetization}
          className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40"
        >
          <Sparkles className="w-3 h-3" />
          <span>Marketplace Pro</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
        <input
          type="text"
          placeholder="Rechercher un quartier, service ou gare..."
          className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#121212] border border-gray-800 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37]"
        />
      </div>

      {/* 1. Quartiers Populaires & Surveillés */}
      <div className="space-y-2">
        <h2 className="text-xs font-bold text-gray-300 uppercase tracking-wider">
          Quartiers Populaires & Surveillance
        </h2>

        <div className="grid grid-cols-2 gap-2">
          {selectedCity.districts.slice(0, 6).map((district) => (
            <div
              key={district}
              className="p-3 rounded-2xl bg-[#121212] border border-gray-800 flex items-center justify-between"
            >
              <div>
                <h3 className="text-xs font-bold text-white">{district}</h3>
                <p className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>Surveillance Faible Risque</span>
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Sentinelles Actives du Secteur */}
      <div className="space-y-2 p-4 rounded-2xl bg-[#121212] border border-gray-800">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#D4AF37]" /> Sentinelles Actives en Garde
          </h2>
          <span className="text-[10px] text-gray-400">4 sentinelles en ligne</span>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
          {LEADERBOARD_SENTINELLES.map((sent) => (
            <div
              key={sent.id}
              className="p-2.5 rounded-xl bg-gray-900 border border-gray-800 shrink-0 w-32 text-center space-y-1"
            >
              <img src={sent.avatar} alt={sent.name} className="w-10 h-10 rounded-full mx-auto object-cover border border-[#D4AF37]" />
              <h3 className="text-[11px] font-bold text-white truncate">{sent.name}</h3>
              <span className="text-[9px] text-[#D4AF37] font-semibold block">{sent.level}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Services Utiles Locaux */}
      <div className="space-y-2">
        <h2 className="text-xs font-bold text-gray-300 uppercase tracking-wider">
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
              className="p-3 rounded-2xl bg-[#121212] border border-gray-800 hover:border-[#D4AF37] cursor-pointer transition-all"
            >
              <span className="text-2xl">{srv.icon}</span>
              <h3 className="text-xs font-bold text-white mt-1">{srv.name}</h3>
              <p className="text-[10px] text-gray-400 mt-0.5">{srv.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Marketplace Teaser Banner */}
      <div 
        onClick={onOpenMonetization}
        className="p-4 rounded-3xl bg-gradient-to-r from-[#1F190B] to-[#121212] border border-[#D4AF37]/50 shadow-xl cursor-pointer hover:scale-[1.01] transition-all flex items-center justify-between"
      >
        <div>
          <span className="text-[10px] font-bold text-[#D4AF37] uppercase font-mono tracking-widest block">
            AFRISOS MARKETPLACE
          </span>
          <h3 className="text-sm font-extrabold text-white font-serif mt-0.5">
            Offres Chauffeurs VTC & Partenaires Pro
          </h3>
          <p className="text-[11px] text-gray-300 mt-1">
            Rejoignez le réseau professionnel certifié AfriSOS.
          </p>
        </div>
        <Store className="w-8 h-8 text-[#D4AF37] shrink-0" />
      </div>

    </div>
  );
};
