import React, { useState } from 'react';
import { 
  AlertTriangle, 
  MapPin, 
  Camera, 
  Send, 
  Sparkles, 
  Navigation,
  CheckCircle2,
  Award,
  Upload
} from 'lucide-react';
import { IncidentType, CityPreset } from '../../types';
import { addIncident, AddIncidentResult } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';

interface ReportViewProps {
  selectedCity: CityPreset;
  onReportSuccess: () => void;
}

const INCIDENT_TYPES: { type: IncidentType; label: string; icon: string; bg: string; border: string }[] = [
  { type: 'accident', label: 'Accident', icon: '🚗', bg: 'bg-amber-500/10', border: 'border-amber-500/40' },
  { type: 'inondation', label: 'Inondation', icon: '🌧️', bg: 'bg-blue-500/10', border: 'border-blue-500/40' },
  { type: 'incendie', label: 'Incendie', icon: '🔥', bg: 'bg-red-500/10', border: 'border-red-500/40' },
  { type: 'route_bloquee', label: 'Route bloquée', icon: '🚧', bg: 'bg-orange-500/10', border: 'border-orange-500/40' },
  { type: 'trafic', label: 'Gros Trafic', icon: '🚦', bg: 'bg-yellow-500/10', border: 'border-yellow-500/40' },
  { type: 'coupure', label: 'Coupure d\'eau/courant', icon: '⚡', bg: 'bg-[#D4AF37]/10', border: 'border-[#D4AF37]/40' },
  { type: 'danger', label: 'Danger / Agression', icon: '🚨', bg: 'bg-rose-500/10', border: 'border-rose-500/40' },
  { type: 'autre', label: 'Autre Incident', icon: '📍', bg: 'bg-gray-500/10', border: 'border-gray-500/40' }
];

const PRESET_TAGS = [
  'Circulation bloquée',
  'Passage dangereux',
  'Feux tricolores hors service',
  'Chaussée inondée',
  'Coupure d\'électricité générale',
  'Véhicules accidentés'
];

export const ReportView: React.FC<ReportViewProps> = ({ selectedCity, onReportSuccess }) => {
  const { isGuest, triggerAuthRequiredModal } = useAuth();
  const [type, setType] = useState<IncidentType>('accident');
  const [district, setDistrict] = useState(selectedCity.districts[0] || 'Centre-ville');
  const [addressName, setAddressName] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastReportResult, setLastReportResult] = useState<AddIncidentResult | null>(null);

  const handleAddTag = (tag: string) => {
    if (description.includes(tag)) return;
    setDescription((prev) => (prev ? `${prev}. ${tag}` : tag));
  };

  const handleRequestGPS = () => {
    if (!('geolocation' in navigator)) {
      alert('La géolocalisation n\'est pas supportée sur ce navigateur.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setIsLocating(false);
      },
      (err) => {
        console.warn('GPS location failed or denied, falling back to city preset:', err);
        setIsLocating(false);
        // Fallback to city default coordinates
        setGpsLocation({
          lat: selectedCity.lat + (Math.random() * 0.01 - 0.005),
          lng: selectedCity.lng + (Math.random() * 0.01 - 0.005)
        });
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthRequiredModal('Pour publier un signalement d\'incident, vous devez vous connecter avec votre compte Google.');
      return;
    }
    setIsSubmitting(true);

    setTimeout(() => {
      const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || 'Incident'} - ${district}`;
      const lat = gpsLocation?.lat || (selectedCity.lat + (Math.random() * 0.02 - 0.01));
      const lng = gpsLocation?.lng || (selectedCity.lng + (Math.random() * 0.02 - 0.01));

      const result = addIncident({
        type,
        title,
        description: description || `Signalement rapide pour ${type} à ${district}.`,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        severity,
        mediaUrl: mediaPreview || undefined
      });

      setIsSubmitting(false);
      setLastReportResult(result);
    }, 500);
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Top Banner fast report timer badge */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#221B09] via-[#141A26] to-[#221B09] border border-[#D4AF37]/40 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37]" />
          <div>
            <h1 className="text-sm font-extrabold text-white">Signalement Express</h1>
            <p className="text-[11px] text-gray-300">Alerte publiée en moins de 15s sur le réseau</p>
          </div>
        </div>
        <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-[#D4AF37] text-black">
          ⚡ RAPIDE
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        
        {/* Step 1: Type Selection Grid */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
            1. Type d'incident <span className="text-red-400">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {INCIDENT_TYPES.map((t) => (
              <button
                type="button"
                key={t.type}
                onClick={() => setType(t.type)}
                className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                  type === t.type
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] ring-2 ring-[#D4AF37]/30 text-white font-bold scale-[1.02]'
                    : `${t.bg} ${t.border} text-gray-300 hover:bg-gray-800`
                }`}
              >
                <span className="text-xl">{t.icon}</span>
                <span className="text-xs font-semibold leading-tight">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Location with GPS */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#141A26] border border-gray-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" /> 2. Localisation ({selectedCity.name})
            </label>

            <button
              type="button"
              onClick={handleRequestGPS}
              disabled={isLocating}
              className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1 hover:bg-[#D4AF37]/30"
            >
              <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
              <span>{isLocating ? 'Fixation GPS...' : gpsLocation ? 'GPS OK ✓' : 'Utiliser GPS'}</span>
            </button>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] text-gray-400 block mb-1">Quartier</span>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white focus:border-[#D4AF37]"
              >
                {selectedCity.districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <span className="text-[10px] text-gray-400 block mb-1">Repère précis</span>
              <input
                type="text"
                placeholder="Ex: Carrefour, Face Pharmacie..."
                value={addressName}
                onChange={(e) => setAddressName(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37]"
              />
            </div>
          </div>
        </div>

        {/* Step 3: Severity Level */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#141A26] border border-gray-800">
          <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
            3. Niveau de gravité
          </label>
          
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'faible', label: 'Faible', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500' },
              { id: 'modere', label: 'Modéré', color: 'bg-amber-500/20 text-amber-400 border-amber-500' },
              { id: 'eleve', label: 'Élevé', color: 'bg-orange-500/20 text-orange-400 border-orange-500' },
              { id: 'critique', label: 'Critique', color: 'bg-red-500/20 text-red-400 border-red-500' }
            ].map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setSeverity(s.id as any)}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition-all ${
                  severity === s.id ? `${s.color} ring-2` : 'bg-gray-900 border-gray-800 text-gray-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 4: Quick Tags & Description */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#141A26] border border-gray-800">
          <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
            4. Précisions rapides (Tags au choix)
          </label>

          <div className="flex flex-wrap gap-1.5 mb-2">
            {PRESET_TAGS.map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() => handleAddTag(tag)}
                className="text-[10px] px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] text-gray-300 border border-gray-700 transition-colors"
              >
                + {tag}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            placeholder="Description rapide de la situation..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37]"
          />
        </div>

        {/* Step 5: Photo / Media Attachment */}
        <div className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-[#D4AF37]" />
              <div>
                <span className="text-xs font-bold text-white block">Preuve Visuelle (Optionnelle)</span>
                <span className="text-[10px] text-gray-400">+10 XP bonus si vous joignez une photo</span>
              </div>
            </div>

            <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black text-xs font-bold hover:bg-[#F3C649] transition-all flex items-center gap-1">
              <Upload className="w-3.5 h-3.5" />
              <span>{mediaPreview ? 'Changer' : 'Prendre/Joindre'}</span>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {mediaPreview && (
            <div className="relative rounded-xl overflow-hidden border border-[#D4AF37]/50 max-h-36 bg-black">
              <img src={mediaPreview} alt="Preuve" className="w-full h-36 object-cover" />
              <button
                type="button"
                onClick={() => setMediaPreview(null)}
                className="absolute top-2 right-2 bg-black/80 text-white rounded-full p-1 text-[10px]"
              >
                ✕ Retirer
              </button>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black font-extrabold text-sm shadow-xl shadow-[#D4AF37]/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <span className="animate-spin text-black font-bold">⏳ Enregistrement...</span>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Publier le signalement (+{mediaPreview ? '30' : '20'} XP)</span>
            </>
          )}
        </button>

      </form>

      {/* Success XP Modal */}
      {lastReportResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-[#121824] text-white border border-[#D4AF37] rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] text-3xl animate-bounce">
              🎉
            </div>

            <div>
              <h2 className="text-lg font-black text-white font-serif">Signalement Publié !</h2>
              <p className="text-xs text-gray-300 mt-1">
                Merci Sentinelle ! Votre alerte est désormais visible sur la carte.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs font-bold text-[#D4AF37] space-y-1">
              <span className="block text-sm">🏆 +{lastReportResult.pointsEarned} XP Gagnés !</span>
              {lastReportResult.hasLeveledUp && (
                <span className="block text-emerald-400 font-extrabold flex items-center justify-center gap-1">
                  <Award className="w-4 h-4" /> Passé au niveau {lastReportResult.newLevel} !
                </span>
              )}
              {lastReportResult.unlockedBadges.length > 0 && (
                <span className="block text-amber-300 font-semibold">
                  🎖️ Nouveau Badge : {lastReportResult.unlockedBadges.join(', ')}
                </span>
              )}
            </div>

            <button
              onClick={() => {
                setLastReportResult(null);
                onReportSuccess();
              }}
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649]"
            >
              Voir sur l'Accueil
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
