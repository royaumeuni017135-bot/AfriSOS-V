import React, { useState } from 'react';
import { MapView } from '../Views/MapView';
import { Incident } from '../../types';
import { CITY_PRESETS } from '../../data/mockData';
import { MapPin, Globe } from 'lucide-react';

interface FounderMapCenterProps {
  incidents: Incident[];
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
}

export const FounderMapCenter: React.FC<FounderMapCenterProps> = ({
  incidents,
  onVoteIncident,
  onShareIncident
}) => {
  const [selectedCity, setSelectedCity] = useState(CITY_PRESETS[0]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Header & City Selector */}
      <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#D4AF37]" />
            <span>Carte Opérationnelle des Incidents en Direct</span>
          </h3>
          <p className="text-[11px] text-gray-400">
            Supervisez la géolocalisation spatiale des urgences signalées sur le territoire.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto no-scrollbar">
          {CITY_PRESETS.map((city) => (
            <button
              key={city.id}
              onClick={() => setSelectedCity(city)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedCity.id === city.id
                  ? 'bg-[#D4AF37] text-black font-extrabold'
                  : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
              }`}
            >
              <span>{city.flag}</span>
              <span>{city.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Embedded Map Container */}
      <div className="w-full h-[500px] sm:h-[600px] rounded-3xl overflow-hidden border border-[#D4AF37]/30 shadow-2xl relative">
        <MapView
          incidents={incidents}
          selectedCity={selectedCity}
          onVoteIncident={onVoteIncident}
          onShareIncident={onShareIncident}
          onOpenReport={() => {}}
        />
      </div>

    </div>
  );
};
