import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, X, Sparkles, Navigation, ChevronRight, Loader2 } from 'lucide-react';
import { CityPreset, GeographicPoint } from '../../types';
import { GeographicSearchService } from '../../services/GeographicSearchService';

interface LocationSearchModalProps {
  isOpen: boolean;
  selectedCity: CityPreset;
  onClose: () => void;
  onSelect: (point: GeographicPoint) => void;
}

const POPULAR_SUGGESTIONS = [
  'Carrefour Duncan',
  'Riviera Palmeraie',
  'Cocody Angré',
  'CHU de Cocody',
  'Boulevard Mitterrand'
];

export const LocationSearchModal: React.FC<LocationSearchModalProps> = ({
  isOpen,
  selectedCity,
  onClose,
  onSelect
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeographicPoint[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Focus and initial suggestions on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      const initial = GeographicSearchService.searchPlaces('', selectedCity);
      setResults(initial);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, selectedCity]);

  // Search logic
  useEffect(() => {
    if (!isOpen) return;

    // Immediate local search
    const instantResults = GeographicSearchService.searchPlaces(query, selectedCity);
    setResults(instantResults);

    // If query has 3+ chars, perform async online geocoding
    if (query.trim().length >= 3 && navigator.onLine) {
      setIsSearching(true);
      const timer = setTimeout(async () => {
        try {
          const asyncResults = await GeographicSearchService.searchPlacesAsync(query, selectedCity);
          setResults(asyncResults);
        } catch (e) {
          // Keep local results on error
        } finally {
          setIsSearching(false);
        }
      }, 350);

      return () => {
        clearTimeout(timer);
        setIsSearching(false);
      };
    } else {
      setIsSearching(false);
    }
  }, [query, isOpen, selectedCity]);

  if (!isOpen) return null;

  const handleSelectPoint = (point: GeographicPoint) => {
    onSelect(point);
    onClose();
  };

  const handleApplyPreset = (suggestion: string) => {
    setQuery(suggestion);
  };

  return (
    <div
      id="location-search-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#0F0F0F] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-bottom-sheet">
        
        {/* Header */}
        <div className="p-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
              <Search className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white light:text-[#171513]">
                Rechercher un lieu
              </h3>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
                Carrefour, quartier, boulevard, repère ({selectedCity.name})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Bar */}
        <div className="p-3.5 border-b border-gray-800/80 light:border-[#E5E0D5]/80 bg-[#0A0A0A] light:bg-[#FAF7F0] space-y-2.5">
          <div className="relative flex items-center">
            <Search className="absolute left-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex: Carrefour Duncan, Riviera Palmeraie..."
              className="w-full pl-10 pr-10 py-3 rounded-2xl bg-black/50 light:bg-white border border-gray-700 light:border-[#D5CEBF] text-xs font-semibold text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#78716C] focus:border-[#D4AF37] outline-none transition-all shadow-inner"
            />
            {isSearching ? (
              <Loader2 className="absolute right-3.5 w-4 h-4 text-[#D4AF37] animate-spin" />
            ) : query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 p-1.5 text-gray-400 hover:text-white light:hover:text-black min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {/* Quick Suggestions Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <span className="text-[10px] text-gray-400 light:text-[#78716C] font-mono shrink-0 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#D4AF37]" /> Repères :
            </span>
            {POPULAR_SUGGESTIONS.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => handleApplyPreset(sug)}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-bold shrink-0 transition-all border ${
                  query.toLowerCase() === sug.toLowerCase()
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-white/5 light:bg-white text-gray-300 light:text-[#44403C] border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50'
                }`}
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        {/* Results List - Scrollable */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[45vh] divide-y divide-gray-800/40 light:divide-gray-200/60">
          {results.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-gray-400 light:text-[#78716C]">
              <MapPin className="w-8 h-8 mx-auto text-gray-600 light:text-gray-400" />
              <p className="text-xs font-bold">Aucun lieu correspondant trouvé</p>
              <p className="text-[11px]">
                Vous pouvez saisir manuellement le nom ou pointer directement sur la carte.
              </p>
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.name}-${item.lat}-${item.lng}-${idx}`}
                type="button"
                onClick={() => handleSelectPoint(item)}
                className="w-full p-3 rounded-2xl bg-white/[0.02] light:bg-white hover:bg-[#D4AF37]/10 light:hover:bg-[#F2EFE8] border border-transparent hover:border-[#D4AF37]/30 transition-all flex items-center justify-between gap-3 text-left group min-h-[48px] active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] group-hover:scale-110 transition-transform shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white light:text-[#171513] truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-gray-400 light:text-[#6B6661] truncate flex items-center gap-1.5">
                      <span>{item.district || item.city}</span>
                      {item.city && item.district && <span>• {item.city}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[9px] font-mono text-gray-500 light:text-[#8C827A] hidden sm:inline">
                    {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] transition-colors" />
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-gray-800 light:border-[#E5E0D5] bg-[#0A0A0A] light:bg-[#FAF7F0] flex items-center justify-between text-[11px]">
          <span className="text-gray-400 light:text-[#6B6661]">
            {results.length} lieu{results.length > 1 ? 'x' : ''} trouvé{results.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/5 light:bg-white border border-gray-700 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] font-bold hover:bg-white/10 text-xs min-h-[44px]"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
