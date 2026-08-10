import React, { useState } from 'react';
import { 
  X, 
  PhoneCall, 
  Share2, 
  Check, 
  ShieldAlert, 
  MapPin, 
  AlertOctagon,
  Users
} from 'lucide-react';
import { CityPreset } from '../types';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

interface SOSModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
}

export const SOSModal: React.FC<SOSModalProps> = ({ isOpen, onClose, selectedCity }) => {
  const [copiedGps, setCopiedGps] = useState(false);
  const [activeCallNotice, setActiveCallNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  // Emergency numbers mapping per country
  const emergencyNumbers = {
    Abidjan: { ambulance: '185', police: '111 / 170', fire: '180' },
    Dakar: { ambulance: '15', police: '17', fire: '18' },
    Douala: { ambulance: '119', police: '117', fire: '118' },
    Kinshasa: { ambulance: '112', police: '112', fire: '118' },
    Yaoundé: { ambulance: '119', police: '117', fire: '118' },
    Lagos: { ambulance: '112', police: '112', fire: '767' }
  }[selectedCity.name] || { ambulance: '112', police: '112', fire: '112' };

  const currentLat = selectedCity.lat.toFixed(4);
  const currentLng = selectedCity.lng.toFixed(4);
  const gpsText = `SOS AFRISOS ! J'ai besoin d'aide d'urgence à ${selectedCity.name}. Position GPS: ${currentLat}, ${currentLng}. L'application AfriSOS me localise.`;

  const handleShareGps = () => {
    if (navigator.share) {
      navigator.share({
        title: 'SOS AfriSOS - Urgence',
        text: gpsText,
        url: 'https://afrisos.app'
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(gpsText);
      setCopiedGps(true);
      setTimeout(() => setCopiedGps(false), 3000);
    }
  };

  const triggerEmergencyCall = (type: string, number: string) => {
    setActiveCallNotice(`Appel d'urgence vers ${type} (${number})...`);
    window.location.href = `tel:${number.split('/')[0].trim()}`;
    setTimeout(() => setActiveCallNotice(null), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4 animate-in fade-in">
      <div 
        className="w-full max-w-lg bg-[#121212] light:bg-white text-white light:text-black border border-red-500/30 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl relative overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Emergency Glow Accent */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-red-600 via-[#D4AF37] to-red-600 animate-pulse" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <AfriSOSLogo variant="symbol" size="sm" animated={true} />
            <div>
              <h2 className="text-lg font-black tracking-wide text-white light:text-black flex items-center gap-2">
                URGENCE <span className="text-[#D4AF37]">AFRISOS</span> <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-600 text-white uppercase font-mono font-bold">SOS</span>
              </h2>
              <p className="text-xs text-gray-400 light:text-gray-600">Assistance immédiate à {selectedCity.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-gray-800/80 light:bg-gray-100 text-gray-400 light:text-gray-700 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice Toast */}
        {activeCallNotice && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/20 border border-red-500 text-red-300 text-xs font-semibold flex items-center gap-2 animate-bounce">
            <PhoneCall className="w-4 h-4 animate-spin" />
            <span>{activeCallNotice}</span>
          </div>
        )}

        {/* Emergency Services Grid */}
        <div className="space-y-3 mb-5">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Services de Secours Rapides</p>
          
          {/* Ambulance */}
          <button
            onClick={() => triggerEmergencyCall('SAMU / Ambulance', emergencyNumbers.ambulance)}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-red-950/60 to-red-900/30 border border-red-800/50 hover:border-red-500 transition-all active:scale-[0.98] group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🚑</span>
              <div className="text-left">
                <h3 className="font-bold text-sm text-white group-hover:text-red-400">Ambulance / SAMU</h3>
                <p className="text-xs text-gray-400">Urgence médicale & blessés</p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-red-600 text-white font-mono font-bold text-sm px-3 py-1.5 rounded-xl">
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{emergencyNumbers.ambulance}</span>
            </div>
          </button>

          {/* Police */}
          <button
            onClick={() => triggerEmergencyCall('Police Secours', emergencyNumbers.police)}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#121212] border border-[#D4AF37]/40 hover:border-[#D4AF37] transition-all active:scale-[0.98] group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🚓</span>
              <div className="text-left">
                <h3 className="font-bold text-sm text-white group-hover:text-[#D4AF37]">Police / Gendarmerie</h3>
                <p className="text-xs text-gray-400">Agression, vol ou danger imminent</p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-[#D4AF37] text-black font-mono font-bold text-sm px-3 py-1.5 rounded-xl">
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{emergencyNumbers.police}</span>
            </div>
          </button>

          {/* Pompiers */}
          <button
            onClick={() => triggerEmergencyCall('Sapeurs Pompiers', emergencyNumbers.fire)}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-orange-950/60 to-orange-900/30 border border-orange-800/50 hover:border-orange-500 transition-all active:scale-[0.98] group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🚒</span>
              <div className="text-left">
                <h3 className="font-bold text-sm text-white group-hover:text-orange-400">Sapeurs-Pompiers</h3>
                <p className="text-xs text-gray-400">Incendie, inondation ou désincarcération</p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-orange-600 text-white font-mono font-bold text-sm px-3 py-1.5 rounded-xl">
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{emergencyNumbers.fire}</span>
            </div>
          </button>
        </div>

        {/* Personal Circle & GPS Sharing */}
        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
          <p className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-4 h-4" /> Cercle de Confiance & Localisation
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleShareGps}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black font-bold text-xs transition-all active:scale-95"
            >
              {copiedGps ? <Check className="w-4 h-4 text-green-400" /> : <MapPin className="w-4 h-4" />}
              <span>{copiedGps ? 'GPS Copié !' : 'Partager ma position'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(gpsText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-600 hover:text-white font-bold text-xs transition-all active:scale-95"
            >
              <Share2 className="w-4 h-4" />
              <span>Prévenir par WhatsApp</span>
            </a>
          </div>

          <p className="text-[10px] text-gray-400 text-center italic">
            Coordonnées simulées pour {selectedCity.name}: {currentLat}, {currentLng}
          </p>
        </div>

        <div className="mt-4 text-center">
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium text-xs hover:bg-gray-700"
          >
            Fermer le menu d'urgence
          </button>
        </div>

      </div>
    </div>
  );
};
