import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  CloudSun, 
  Server, 
  Zap, 
  RefreshCw 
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
    <div className="p-5 sm:p-6 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/40 light:border-[#E5E0D5] shadow-2xl space-y-5">
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-800 light:border-gray-200 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#D4AF37] animate-pulse" />
          <h2 className="text-sm sm:text-base font-black font-serif text-[#171513] dark:text-white uppercase tracking-wider">
            LIVE COMMAND CENTER
          </h2>
        </div>
        
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-[10px] font-mono font-extrabold text-emerald-400 uppercase bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
            FLUX TEMPS RÉEL CONNECTÉ
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* WIDGET 1: MÉTÉO TEMPS RÉEL (OFFICIAL OPEN-METEO DATA) */}
        <div className="p-4 rounded-2xl bg-[#101420] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase text-[#D4AF37] flex items-center gap-1.5">
              <CloudSun className="w-4 h-4" />
              <span>MÉTÉO RÉGIONALE RÉELLE</span>
            </span>

            {/* City selector dropdown for real weather */}
            <select
              value={weatherCity.id}
              onChange={(e) => {
                const city = CITY_PRESETS.find(c => c.id === e.target.value) || CITY_PRESETS[0];
                setWeatherCity(city);
              }}
              className="bg-[#050505] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-[11px] font-mono text-gray-200 light:text-[#171513] rounded-lg px-2 py-0.5 outline-none cursor-pointer"
            >
              {CITY_PRESETS.map(c => (
                <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
              ))}
            </select>
          </div>

          {weatherData.loading ? (
            <div className="py-4 text-center space-y-1">
              <RefreshCw className="w-5 h-5 text-[#D4AF37] animate-spin mx-auto" />
              <span className="text-[11px] font-mono text-gray-400 block">Connexion station météo ({weatherCity.name})...</span>
            </div>
          ) : weatherData.error ? (
            <div className="py-3 text-center space-y-1">
              <span className="text-[11px] font-mono text-amber-400 block font-bold">Station météo en attente de signal</span>
              <span className="text-[10px] text-gray-400 block font-mono">{weatherCity.name}, {weatherCity.country}</span>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-1">
              <div className="space-y-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black font-mono text-[#171513] dark:text-white">{weatherData.temp}°C</span>
                  <span className="text-xl">{getWeatherInfo(weatherData.code).icon}</span>
                </div>
                <span className="text-xs font-semibold text-gray-300 light:text-[#171513] block">
                  {getWeatherInfo(weatherData.code).label}
                </span>
                <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661] block">
                  Vent: {weatherData.wind} km/h • {weatherCity.flag} {weatherCity.name}
                </span>
              </div>

              <div className="text-right">
                <button 
                  onClick={() => fetchWeather(weatherCity)}
                  className="p-1.5 rounded-lg bg-white dark:bg-gray-800/80 border border-[#E5E0D5] dark:border-gray-700 text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white transition-colors cursor-pointer"
                  title="Actualiser la météo"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 block pt-2">Données Directes</span>
              </div>
            </div>
          )}
        </div>

        {/* WIDGET 2: ÉTAT SYSTÈME & INFRASTRUCTURE */}
        <div className="p-4 rounded-2xl bg-[#101420] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase text-[#D4AF37] flex items-center gap-1.5">
              <Server className="w-4 h-4" />
              <span>RÉSEAU & NŒUDS B6</span>
            </span>
            <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
              100% NOMINAL
            </span>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-gray-400 light:text-[#6B6661]">Métropoles Régionales :</span>
              <span className="font-bold text-[#171513] dark:text-white">8/8 Connectées</span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-gray-400 light:text-[#6B6661]">Base de Données Firestore :</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Opérationnelle</span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-gray-400 light:text-[#6B6661]">Protocole Code Rouge :</span>
              <span className={globalCrisisMode ? "font-bold text-red-500 animate-pulse" : "font-bold text-gray-300 light:text-[#171513]"}>
                {globalCrisisMode ? "ACTIVÉ (CRISE)" : "Standby (Nominal)"}
              </span>
            </div>
          </div>
        </div>

        {/* WIDGET 3: ALERTES & ACTIVITÉ TEMPS RÉEL */}
        <div className="p-4 rounded-2xl bg-[#101420] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase text-[#D4AF37] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>ALERTES & ACTIVITÉ DIRECTE</span>
            </span>
            <span className="text-[10px] font-mono font-extrabold text-amber-600 dark:text-amber-400">
              RÉSEAU ACTIF
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
            <div className="p-2 rounded-xl bg-white dark:bg-[#050505] border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-xs text-red-500 dark:text-red-400 font-bold block">{criticalIncidentsCount}</span>
              <span className="text-[9px] text-[#57524D] dark:text-gray-400 block">Critiques</span>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-[#050505] border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-xs text-[#A98720] dark:text-[#D4AF37] font-bold block">{incidents.length}</span>
              <span className="text-[9px] text-[#57524D] dark:text-gray-400 block">Signalements</span>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-[#050505] border border-[#E5E0D5] dark:border-gray-800">
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold block">{verifiedIncidentsCount}</span>
              <span className="text-[9px] text-[#57524D] dark:text-gray-400 block">Certifiés</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
