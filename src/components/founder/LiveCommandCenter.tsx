import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  CloudSun, 
  Server, 
  Zap, 
  RefreshCw,
  Radio,
  Clock,
  ShieldCheck,
  AlertOctagon,
  CheckCircle2
} from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';
import { CityPreset, Incident } from '../../types';

interface LiveCommandCenterProps {
  incidents: Incident[];
  globalCrisisMode: boolean;
}

export const LiveCommandCenter: React.FC<LiveCommandCenterProps> = ({
  incidents,
  globalCrisisMode
}) => {
  // Weather State & Real API Fetching (Open-Meteo)
  const [weatherCity, setWeatherCity] = useState<CityPreset>(CITY_PRESETS[0]); // Default Abidjan
  const [weatherData, setWeatherData] = useState<{
    temp: number;
    code: number;
    wind: number;
    loading: boolean;
    error: boolean;
  }>({ temp: 0, code: 0, wind: 0, loading: true, error: false });

  const fetchWeather = (city: CityPreset) => {
    setWeatherData(prev => ({ ...prev, loading: true, error: false }));
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lng}&current_weather=true`)
      .then(res => {
        if (!res.ok) throw new Error('API Weather error');
        return res.json();
      })
      .then(data => {
        if (data && data.current_weather) {
          setWeatherData({
            temp: Math.round(data.current_weather.temperature),
            code: data.current_weather.weathercode,
            wind: Math.round(data.current_weather.windspeed),
            loading: false,
            error: false
          });
        } else {
          setWeatherData(prev => ({ ...prev, loading: false, error: true }));
        }
      })
      .catch(() => {
        setWeatherData(prev => ({ ...prev, loading: false, error: true }));
      });
  };

  useEffect(() => {
    fetchWeather(weatherCity);
  }, [weatherCity]);

  // Weather Code helper
  const getWeatherInfo = (code: number) => {
    if (code === 0) return { label: 'Ciel dégagé', icon: '☀️' };
    if ([1, 2, 3].includes(code)) return { label: 'Nuageux', icon: '⛅' };
    if ([45, 48].includes(code)) return { label: 'Brouillard', icon: '🌫️' };
    if ([51, 53, 55, 61, 63, 65, 80, 81].includes(code)) return { label: 'Pluie / Averses', icon: '🌧️' };
    if ([95, 96, 99].includes(code)) return { label: 'Orage local', icon: '🌩️' };
    return { label: 'Conditions normales', icon: '🌤️' };
  };

  const verifiedIncidentsCount = incidents.filter(i => i.confirmationsCount > 2).length;
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* 1. EN-TÊTE SOUVERAIN DU COMMANDEMENT DIRECT */}
      <div 
        id="live-command-hero"
        className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Activity className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 1 · GOUVERNANCE & SYSTÈME
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  FLUX TEMPS RÉEL CONNECTÉ
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Commandement Direct & Météo Réseau
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Supervision en temps réel des conditions atmosphériques, de la santé des nœuds B6 et de la réactivité opérationnelle.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button 
              onClick={() => fetchWeather(weatherCity)}
              className="px-3.5 py-2 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white text-xs font-mono font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-all active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37] ${weatherData.loading ? 'animate-spin' : ''}`} />
              <span>Actualiser les flux</span>
            </button>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. BLOCS STRUCTURÉS DU COMMANDEMENT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* BLOC 1: MÉTÉO RÉGIONALE (OPEN-METEO) */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                <CloudSun className="w-4 h-4" />
              </div>
              <h3 className="text-xs sm:text-sm font-black font-mono uppercase tracking-wider text-[#171513] dark:text-white">
                Météo Régionale Réelle
              </h3>
            </div>

            <select
              value={weatherCity.id}
              onChange={(e) => {
                const city = CITY_PRESETS.find(c => c.id === e.target.value) || CITY_PRESETS[0];
                setWeatherCity(city);
              }}
              className="bg-white dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-700 text-xs font-mono text-[#171513] dark:text-white rounded-xl px-2.5 py-1.5 outline-none cursor-pointer shadow-2xs font-semibold"
            >
              {CITY_PRESETS.map(c => (
                <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
              ))}
            </select>
          </div>

          {weatherData.loading ? (
            <div className="py-8 text-center space-y-2">
              <RefreshCw className="w-6 h-6 text-[#8A6A12] dark:text-[#D4AF37] animate-spin mx-auto" />
              <span className="text-xs font-mono text-[#57524D] dark:text-gray-400 block font-medium">Interrogation station météo ({weatherCity.name})...</span>
            </div>
          ) : weatherData.error ? (
            <div className="py-6 text-center space-y-1 bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4">
              <span className="text-xs font-mono text-amber-700 dark:text-amber-400 block font-bold">Station météo en attente de signal</span>
              <span className="text-[11px] text-[#57524D] dark:text-gray-400 block font-mono">{weatherCity.name}, {weatherCity.country}</span>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10">
                <div className="space-y-1">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-3xl sm:text-4xl font-black font-mono text-[#171513] dark:text-white">{weatherData.temp}°C</span>
                    <span className="text-2xl">{getWeatherInfo(weatherData.code).icon}</span>
                  </div>
                  <span className="text-xs font-bold text-[#171513] dark:text-white block font-serif">
                    {getWeatherInfo(weatherData.code).label}
                  </span>
                </div>

                <div className="text-right space-y-1">
                  <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 block">
                    Vent : {weatherData.wind} km/h
                  </span>
                  <span className="text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full inline-block border border-emerald-500/30">
                    🟢 Station Active
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-[#57524D] dark:text-gray-400 leading-relaxed font-sans">
                Station télémétrique : {weatherCity.flag} {weatherCity.name}, coordonnées {weatherCity.lat.toFixed(2)}°N / {weatherCity.lng.toFixed(2)}°W.
              </p>
            </div>
          )}
        </div>

        {/* BLOC 2: SANTÉ DU RÉSEAU & NŒUDS B6 */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#F7FCFD] via-white to-[#EBF6F8] dark:from-[#0C1520] dark:via-[#080E16] dark:to-[#05090F] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                <Server className="w-4 h-4" />
              </div>
              <h3 className="text-xs sm:text-sm font-black font-mono uppercase tracking-wider text-[#171513] dark:text-white">
                Nœuds & Infrastructure B6
              </h3>
            </div>
            <span className="text-[10px] font-mono font-extrabold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
              100% NOMINAL
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 flex items-center justify-between text-xs font-mono">
              <span className="text-[#57524D] dark:text-gray-400">Métropoles Régionales :</span>
              <span className="font-extrabold text-[#171513] dark:text-white">8/8 Connectées</span>
            </div>
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 flex items-center justify-between text-xs font-mono">
              <span className="text-[#57524D] dark:text-gray-400">Base Firestore :</span>
              <span className="font-extrabold text-emerald-700 dark:text-emerald-400">Opérationnelle (Faible latence)</span>
            </div>
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 flex items-center justify-between text-xs font-mono">
              <span className="text-[#57524D] dark:text-gray-400">Protocole Crise :</span>
              <span className={globalCrisisMode ? "font-black text-red-600 dark:text-red-400 animate-pulse" : "font-extrabold text-[#171513] dark:text-white"}>
                {globalCrisisMode ? "🔴 CODE ROUGE ACTIF" : "🟢 Standby Réglementaire"}
              </span>
            </div>
          </div>
        </div>

        {/* BLOC 3: SYNTHÈSE ACTIVITÉ & ALERTES */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#FFFBFB] via-white to-[#F8EEEF] dark:from-[#170E18] dark:via-[#0E0A12] dark:to-[#07050A] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                <Zap className="w-4 h-4 text-amber-500" />
              </div>
              <h3 className="text-xs sm:text-sm font-black font-mono uppercase tracking-wider text-[#171513] dark:text-white">
                Vigilance Temps Réel
              </h3>
            </div>
            <span className="text-[10px] font-mono font-extrabold text-[#8A6A12] dark:text-[#D4AF37] bg-[#D4AF37]/15 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/30">
              VIGILANCE
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1 text-center font-mono">
            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 space-y-1">
              <span className="text-base font-black text-red-600 dark:text-red-400 block">{criticalIncidentsCount}</span>
              <span className="text-[9px] font-bold text-[#57524D] dark:text-gray-400 uppercase block">Critiques</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 space-y-1">
              <span className="text-base font-black text-[#8A6A12] dark:text-[#D4AF37] block">{incidents.length}</span>
              <span className="text-[9px] font-bold text-[#57524D] dark:text-gray-400 uppercase block">Signalements</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 space-y-1">
              <span className="text-base font-black text-emerald-700 dark:text-emerald-400 block">{verifiedIncidentsCount}</span>
              <span className="text-[9px] font-bold text-[#57524D] dark:text-gray-400 uppercase block">Certifiés</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/80 dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 flex items-center justify-between text-xs font-mono">
            <span className="text-[#57524D] dark:text-gray-400">Taux de résolution :</span>
            <span className="font-extrabold text-[#171513] dark:text-white">
              {incidents.length > 0 ? `${Math.round((verifiedIncidentsCount / incidents.length) * 100)}%` : '100%'}
            </span>
          </div>
        </div>

      </div>

    </div>
  );
};
