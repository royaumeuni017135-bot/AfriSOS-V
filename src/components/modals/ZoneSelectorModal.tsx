import React, { useState, useMemo } from 'react';
import { Globe, X, Search, Sparkles, Lock, Compass, Check, Building2, MapPin, ChevronDown } from 'lucide-react';
import { CityPreset } from '../../types';
import { IVORIAN_COMMUNES_AND_CITIES, SupportedCountry } from '../../data/locations';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { APP_VERSION } from '../../config/appVersion';
import { useAppVersion } from '../../hooks/useAppVersion';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { isSupremeFounder } from '../../config/founder';

interface ZoneSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  testId?: string;
}

export const ZoneSelectorModal: React.FC<ZoneSelectorModalProps> = ({
  isOpen,
  onClose,
  selectedCity,
  onCityChange,
  testId = 'header-zone-modal',
}) => {
  const appVersionState = useAppVersion();
  const { visibleCountriesList } = useCountryRegistry();
  const [expandedCountry, setExpandedCountry] = useState<string>('CI');
  const [searchQuery, setSearchQuery] = useState('');
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);

  const filteredIvorianCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return IVORIAN_COMMUNES_AND_CITIES;
    return IVORIAN_COMMUNES_AND_CITIES.filter(c => 
      c.name.toLowerCase().includes(q) ||
      (c.regionName && c.regionName.toLowerCase().includes(q)) ||
      (c.districts && c.districts.some(d => d.toLowerCase().includes(q)))
    );
  }, [searchQuery]);

  const metroCities = useMemo(() => filteredIvorianCities.filter(c => c.category === 'metro'), [filteredIvorianCities]);
  const abidjanCommunes = useMemo(() => filteredIvorianCities.filter(c => c.category === 'commune'), [filteredIvorianCities]);
  const interiorCities = useMemo(() => filteredIvorianCities.filter(c => c.category === 'interior'), [filteredIvorianCities]);

  const handleCountryToggle = (country: SupportedCountry) => {
    if (!country.active) {
      setInactiveNotice(`Le réseau opérationnel AfriSOS pour ${country.name} est actuellement en cours de déploiement.`);
      setTimeout(() => setInactiveNotice(null), 3500);
      return;
    }
    setExpandedCountry(prev => prev === country.code ? '' : country.code);
  };

  // Villes pas encore déployées : grisées pour les citoyens (le Fondateur peut tout choisir pour tester)
  const isCityNotDeployed = (city: CityPreset): boolean => {
    try {
      if (isSupremeFounder()) return false;
      return !TerritoryRegistryRepository.isTerritoryOpen(city.id);
    } catch {
      return false;
    }
  };

  const handleSelectCity = (city: CityPreset) => {
    if (isCityNotDeployed(city)) {
      setInactiveNotice(`AfriSOS n'est pas encore déployé à ${city.name}. Nous arrivons bientôt, merci de ta patience ! En attendant, tu peux utiliser AfriSOS à Abidjan. 💛`);
      return;
    }
    setInactiveNotice(null);
    onCityChange(city);
    onClose();
    setSearchQuery('');
  };

  if (!isOpen) return null;

  return (
    <>
      <div 
        className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={() => {
          onClose();
          setSearchQuery('');
        }} 
      />

      <div
        data-testid={testId}
        className="fixed left-4 right-4 top-12 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[480px] max-w-[calc(100vw-32px)] max-h-[85vh] z-[10001] rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header du sélecteur */}
        <div className="px-4 py-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between bg-white/[0.02] light:bg-black/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37]">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white tracking-wide">
                Territoire &amp; Zone d&apos;Opération
              </h3>
              <p className="text-[11px] text-gray-400 light:text-[#8C867E]">
                Sélectionnez votre pays et votre commune d&apos;intervention
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              setSearchQuery('');
            }}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/10 hover:bg-white/20 text-white light:bg-gray-200 light:hover:bg-gray-300 light:text-gray-900 border border-white/10 light:border-gray-300 shadow-sm flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Barre de recherche */}
        <div className="p-3 border-b border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-[#FAF7F0]">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une commune, ville (ex: Cocody, Bouaké, Yamoussoukro)..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#141414] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-gray-400 hover:text-white light:hover:text-black p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Notice pays inactif */}
        {inactiveNotice && (
          <div className="mx-3 mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 light:text-amber-700 flex items-center gap-2 animate-in fade-in duration-150">
            <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{inactiveNotice}</span>
          </div>
        )}

        {/* Liste scrollable indépendante */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 afrisos-keyboard-scroll-pad">
          {(visibleCountriesList || []).map((country) => {
            const isCountryOpen = expandedCountry === country.code || searchQuery.trim().length > 0;
            const isCountryActive = country.status === 'ACTIVE' || country.active;

            return (
              <div 
                key={country.code} 
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isCountryActive 
                    ? 'bg-[#0A0A0A] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]' 
                    : 'bg-white/[0.02] light:bg-black/[0.02] border-gray-800/40 light:border-gray-200/60 opacity-75'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleCountryToggle(country)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 text-left transition-colors ${
                    isCountryActive 
                      ? 'hover:bg-white/5 light:hover:bg-[#F2ECE1] cursor-pointer' 
                      : 'hover:bg-white/[0.02] cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xl shrink-0">{country.flag}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs sm:text-sm text-[#171513] dark:text-white truncate">
                          {country.name}
                        </span>
                        {isCountryActive && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 light:text-emerald-600 border border-emerald-500/20">
                            Actif
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 light:text-[#8C867E] block">
                        {isCountryActive 
                          ? `${country.availableCitiesCount || 24} communes & villes couvertes` 
                          : country.region || "Afrique de l'Ouest"
                        }
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isCountryActive ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 light:text-amber-700 border border-amber-500/20 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{country.statusBadge || 'Bientôt disponible'}</span>
                      </span>
                    ) : (
                      <ChevronDown 
                        className={`w-4 h-4 text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${
                          isCountryOpen ? 'rotate-180 text-[#D4AF37]' : ''
                        }`} 
                      />
                    )}
                  </div>
                </button>

                {isCountryActive && isCountryOpen && (
                  <div className="px-2.5 pb-2.5 pt-1 space-y-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-white">
                    {metroCities.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                          <Compass className="w-3 h-3" />
                          <span>Zone Globale de Coordination</span>
                        </div>
                        <div className="space-y-1">
                          {metroCities.map(city => {
                            const isSelected = selectedCity.id === city.id;
                            return (
                              <button
                                key={city.id}
                                type="button"
                                onClick={() => handleSelectCity(city)}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left transition-all ${
                                  isSelected
                                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                    : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="text-base shrink-0">{city.flag}</span>
                                  <div className="min-w-0">
                                    <span className="block truncate font-bold">{city.name}</span>
                                    <span className="text-[10px] text-gray-400 light:text-[#8C867E] block truncate">
                                      Coordination métropolitaine
                                    </span>
                                  </div>
                                </div>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-[#D4AF37] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {abidjanCommunes.length > 0 && (
                      <div className="space-y-1 pt-1.5">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Building2 className="w-3 h-3 text-gray-400" />
                            <span>Communes du Grand Abidjan</span>
                          </span>
                          <span className="text-[9px] font-mono text-gray-400">
                            {abidjanCommunes.length} communes
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {abidjanCommunes.map(city => {
                            const isSelected = selectedCity.id === city.id;
                            return (
                              <button
                                key={city.id}
                                type="button"
                                onClick={() => handleSelectCity(city)}
                                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-left transition-all ${
                                  isSelected
                                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                    : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0] border border-transparent'
                                }`}
                              >
                                <div className="min-w-0 pr-1">
                                  <span className="block truncate font-bold text-xs">{city.name}</span>
                                  <span className="text-[9.5px] text-gray-400 light:text-[#8C867E] block truncate">
                                    {city.districts ? `${city.districts.length} quartiers` : city.regionName}
                                  </span>
                                </div>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {interiorCities.length > 0 && (
                      <div className="space-y-1 pt-1.5">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-[#D4AF37]" />
                            <span>Villes de l&apos;Intérieur &amp; Capitales</span>
                          </span>
                          <span className="text-[9px] font-mono text-gray-400">
                            {interiorCities.length} villes
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {interiorCities.map(city => {
                            const isSelected = selectedCity.id === city.id;
                            const notDeployed = isCityNotDeployed(city);
                            return (
                              <button
                                key={city.id}
                                type="button"
                                aria-disabled={notDeployed}
                                onClick={() => handleSelectCity(city)}
                                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-left transition-all ${
                                  notDeployed ? 'opacity-50 grayscale' : ''
                                } ${
                                  isSelected
                                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                    : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0] border border-transparent'
                                }`}
                              >
                                <div className="min-w-0 pr-1">
                                  <span className="block truncate font-bold text-xs">{city.name}</span>
                                  <span className="text-[9.5px] text-gray-400 light:text-[#8C867E] block truncate">
                                    {city.regionName || city.country}
                                  </span>
                                </div>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                )}
                                {notDeployed && !isSelected && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-gray-500/20 text-gray-400 shrink-0">Bientôt</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {filteredIvorianCities.length === 0 && (
                      <div className="p-4 text-center text-xs text-gray-400">
                        Aucune commune ou ville ne correspond à &quot;{searchQuery}&quot;.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer informatif */}
        <div className="px-4 py-2.5 bg-black/40 light:bg-[#FAF7F0] border-t border-gray-800 light:border-[#E5E0D5] flex items-center justify-between text-[10px] text-gray-400 light:text-[#8C867E]">
          <span>Zone sélectionnée : <strong className="text-[#171513] dark:text-white">{selectedCity.flag} {selectedCity.name}</strong></span>
          <span className="font-mono text-[#D4AF37]">AfriSOS Sentinel {appVersionState.displayVersion}</span>
        </div>
      </div>
    </>
  );
};
