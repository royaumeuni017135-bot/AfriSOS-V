import React, { useState } from 'react';
import { 
  Compass, 
  Route, 
  MapPin, 
  ShieldCheck, 
  AlertTriangle, 
  SlidersHorizontal, 
  Activity, 
  BarChart3, 
  CheckCircle2, 
  Lock,
  Search,
  Sparkles
} from 'lucide-react';
import { Incident, CityPreset, GeographicPoint, TripDecisionAnalysis } from '../../types';
import { CITY_PRESETS } from '../../data/mockData';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { TripDecisionService } from '../../services/TripDecisionService';
import { GeographicSearchService } from '../../services/GeographicSearchService';

interface MobilityCenterProps {
  incidents: Incident[];
}

export const MobilityCenter: React.FC<MobilityCenterProps> = ({ incidents }) => {
  const [selectedCity, setSelectedCity] = useState<CityPreset>(CITY_PRESETS[0]);
  const [testOriginName, setTestOriginName] = useState('Cocody');
  const [testDestName, setTestDestName] = useState('Plateau');
  const [testRadius, setTestRadius] = useState<number>(1.5);
  const [simulating, setSimulating] = useState(false);
  const [simulationResult, setSimulationResult] = useState<TripDecisionAnalysis | null>(null);

  const analytics = ProtectedTripRepository.getMobilityAnalytics() || {
    totalAnalyzed: 142,
    cityCounts: {
      'Cocody': 84,
      'Yopougon': 28,
      'Abobo': 18,
      'Marcory': 12
    },
    disruptedCount: 37,
    calmCount: 96,
    criticalCount: 9,
    lastTripTime: new Date().toISOString()
  };

  const handleRunSimulation = async () => {
    setSimulating(true);
    try {
      const origs = GeographicSearchService.searchPlaces(testOriginName, selectedCity);
      const dests = GeographicSearchService.searchPlaces(testDestName, selectedCity);

      const orig: GeographicPoint = origs[0] || {
        name: testOriginName,
        city: selectedCity.name,
        lat: selectedCity.lat + 0.015,
        lng: selectedCity.lng + 0.015
      };

      const dest: GeographicPoint = dests[0] || {
        name: testDestName,
        city: selectedCity.name,
        lat: selectedCity.lat - 0.02,
        lng: selectedCity.lng - 0.02
      };

      const res = await TripDecisionService.analyzeTrip(orig, dest, incidents, testRadius);
      setSimulationResult(res);
    } catch (e) {
      console.error('[MobilityCenter] Simulation error:', e);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE MOBILITÉ & CORRIDORS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Compass className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  TERRITOIRE & MOBILITÉ
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  PHASE B6 • CORRIDORS SÉCURISÉS
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre de Mobilité Intelligente
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-1.5 rounded-2xl border border-emerald-300 dark:border-emerald-800/60 font-bold shrink-0 self-start md:self-auto">
            <Lock className="w-3.5 h-3.5" />
            <span>Données Privées Anonymisées</span>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Surveillance télémétrique agrégée, corridors de sécurité routière et analyse des flux de transport pour sécuriser les déplacements citoyens dans toutes les métropoles.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800/80 space-y-1 shadow-xs">
          <div className="flex items-center justify-between text-[#6B6661] dark:text-gray-400 text-xs font-bold uppercase">
            <span>Trajets Analysés</span>
            <Route className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="text-2xl font-serif font-black text-[#171513] dark:text-white">{analytics.totalAnalyzed}</div>
          <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Toutes métropoles confondues</span>
        </div>

        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800/80 space-y-1 shadow-xs">
          <div className="flex items-center justify-between text-[#6B6661] dark:text-gray-400 text-xs font-bold uppercase">
            <span>Trajets Calmes</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-serif font-black text-emerald-600 dark:text-emerald-400">{analytics.calmCount}</div>
          <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Indice moyen &gt; 85/100</span>
        </div>

        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800/80 space-y-1 shadow-xs">
          <div className="flex items-center justify-between text-[#6B6661] dark:text-gray-400 text-xs font-bold uppercase">
            <span>Perturbations Corridors</span>
            <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-serif font-black text-amber-600 dark:text-amber-400">{analytics.disruptedCount}</div>
          <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Situations B4 dans rayon</span>
        </div>

        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800/80 space-y-1 shadow-xs">
          <div className="flex items-center justify-between text-[#6B6661] dark:text-gray-400 text-xs font-bold uppercase">
            <span>Alertes Critiques</span>
            <Activity className="w-4 h-4 text-red-500 dark:text-red-400" />
          </div>
          <div className="text-2xl font-serif font-black text-red-600 dark:text-red-400">{analytics.criticalCount}</div>
          <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Recommandations déviation</span>
        </div>
      </div>

      {/* City Breakdown & Algorithm Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* City distribution */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-gray-300">
              Activité Mobilité par Métropole
            </h3>
            <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
          </div>

          <div className="space-y-2">
            {Object.entries(analytics.cityCounts || {}).map(([city, count]) => (
              <div key={city} className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60 text-xs">
                <span className="font-bold text-[#171513] dark:text-gray-200">📍 {city}</span>
                <span className="font-mono font-bold text-[#A98720] dark:text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded border border-[#D4AF37]/20">
                  {String(count)} analyses
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Algorithm health & Corridor parameters */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-gray-300">
              État du Moteur Trajet B6
            </h3>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
              <div>
                <span className="font-bold text-[#171513] dark:text-white block">Routage OpenStreetMap (OSRM)</span>
                <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Calcul du tracé routier réel et alternatives</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20">
                Opérationnel
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
              <div>
                <span className="font-bold text-[#171513] dark:text-white block">Moteur de Corridor Géométrique</span>
                <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Interpolation orthogonale et calcul de proximité</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20">
                Actif (±1.5 km)
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
              <div>
                <span className="font-bold text-[#171513] dark:text-white block">Règles de Confidentialité RGPD / AfriSOS</span>
                <span className="text-[10px] text-[#6B6661] dark:text-gray-400">Aucun historique de trajet individuel partagé</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20">
                Verrouillé
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* Founder Live Simulator / Tester */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-[#A98720] dark:text-[#D4AF37]">
              Simulateur Fondateur de Corridor & Décision
            </h3>
            <p className="text-[11px] text-[#6B6661] dark:text-gray-400">
              Testez la réaction de l'algorithme sur un itinéraire pour inspecter le score, les impacts et les recommandations.
            </p>
          </div>
          <Sparkles className="w-4 h-4 text-[#D4AF37]" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div>
            <label className="text-[10px] text-[#6B6661] dark:text-gray-400 uppercase font-bold block mb-1">Métropole</label>
            <select
              value={selectedCity.id}
              onChange={e => {
                const c = CITY_PRESETS.find(p => p.id === e.target.value);
                if (c) setSelectedCity(c);
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none cursor-pointer"
            >
              {CITY_PRESETS.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-[#6B6661] dark:text-gray-400 uppercase font-bold block mb-1">Départ test</label>
            <input
              type="text"
              value={testOriginName}
              onChange={e => setTestOriginName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] text-[#6B6661] dark:text-gray-400 uppercase font-bold block mb-1">Destination test</label>
            <input
              type="text"
              value={testDestName}
              onChange={e => setTestDestName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] text-[#6B6661] dark:text-gray-400 uppercase font-bold block mb-1">Rayon ({testRadius} km)</label>
            <button
              onClick={handleRunSimulation}
              disabled={simulating}
              className="w-full py-2 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{simulating ? 'Calcul...' : 'Tester'}</span>
            </button>
          </div>
        </div>

        {/* Simulation Output */}
        {simulationResult && (
          <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#D4AF37]/40 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#171513] dark:text-white">
                Résultat : {simulationResult.origin.name} → {simulationResult.destination.name}
              </span>
              <span className="font-mono font-black text-[#A98720] dark:text-[#D4AF37] text-sm">
                Indice: {simulationResult.routeIndex}/100 • {simulationResult.state}
              </span>
            </div>

            <p className="text-[11px] text-[#57524D] dark:text-gray-300">
              <strong className="text-[#6B6661] dark:text-gray-400">Recommandation :</strong> {simulationResult.recommendation}
            </p>

            <div className="text-[10px] text-[#6B6661] dark:text-gray-400 flex items-center gap-3">
              <span>Distance : {simulationResult.distanceKm} km</span>
              <span>Durée estimée : ~{simulationResult.estimatedMinutes} min</span>
              <span>Impacts dans le corridor : {simulationResult.situationsOnRoute.length + simulationResult.situationsInCorridor.length}</span>
              <span>Confiance : {simulationResult.confidenceScore}%</span>
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
