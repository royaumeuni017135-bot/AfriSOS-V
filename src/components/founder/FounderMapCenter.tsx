import React, { useState, useEffect } from 'react';
import { MapView } from '../Views/MapView';
import { Incident, SentinelProfile, SentinelMission, SentinelleUser } from '../../types';
import { TerritoryNode } from '../../types/territory';
import { CITY_PRESETS } from '../../data/mockData';
import { MapPin, Globe, Shield, Briefcase, AlertTriangle, Users, Target } from 'lucide-react';
import { SentinelService } from '../../services/SentinelService';

interface FounderMapCenterProps {
  incidents: Incident[];
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  user?: SentinelleUser;
  focusedTerritoryNode?: TerritoryNode | null;
}

export const FounderMapCenter: React.FC<FounderMapCenterProps> = ({
  incidents,
  onVoteIncident,
  onShareIncident,
  user,
  focusedTerritoryNode
}) => {
  const [selectedCity, setSelectedCity] = useState(CITY_PRESETS[0]);
  const [activeSentinels, setActiveSentinels] = useState<SentinelProfile[]>([]);
  const [activeMissions, setActiveMissions] = useState<SentinelMission[]>([]);
  const [mapMode, setMapMode] = useState<'FOUNDER' | 'USER'>('FOUNDER');

  useEffect(() => {
    if (focusedTerritoryNode && typeof focusedTerritoryNode.lat === 'number' && typeof focusedTerritoryNode.lng === 'number') {
      setSelectedCity({
        id: focusedTerritoryNode.id,
        name: focusedTerritoryNode.displayName,
        country: "Côte d'Ivoire",
        flag: '',
        lat: focusedTerritoryNode.lat,
        lng: focusedTerritoryNode.lng,
        zoom: focusedTerritoryNode.zoomHint || 13,
        districts: []
      });
    }
  }, [focusedTerritoryNode]);

  useEffect(() => {
    // Load dynamic data
    const profiles = SentinelService.getStoredProfiles().filter(p => p.status === 'ACTIVE');
    setActiveSentinels(profiles);

    const missions = SentinelService.getStoredMissions();
    setActiveMissions(missions);
  }, [selectedCity]);

  // Filter sentinels for the currently selected city (e.g. Abidjan, Dakar, etc.)
  const citySentinels = activeSentinels.filter(p => 
    p.primaryZone.toLowerCase().includes(selectedCity.name.toLowerCase()) ||
    p.assignedZones.some(z => z.toLowerCase().includes(selectedCity.name.toLowerCase()))
  );

  // Filter missions for the currently selected city
  const cityMissions = activeMissions.filter(m => 
    m.zone.toLowerCase().includes(selectedCity.name.toLowerCase())
  );

  // Filter alerts for the currently selected city
  const cityAlerts = incidents.filter(i => 
    i.location?.city?.toLowerCase() === selectedCity.id.toLowerCase() ||
    i.location?.addressName?.toLowerCase().includes(selectedCity.name.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DE LA GÉOSURVEILLANCE OPÉRATIONNELLE */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Globe className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  TERRITOIRE & MOBILITÉ
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  CONSOLE SPATIALE & SENTINELLES
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Console de Géosurveillance Opérationnelle
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {CITY_PRESETS.map((city) => (
              <button
                key={city.id}
                onClick={() => setSelectedCity(city)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedCity.id === city.id
                    ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm'
                    : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
                }`}
              >
                <span>{city.flag}</span>
                <span>{city.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Supervisez en temps réel le maillage spatial : Sentinelles, Zones assignées, Alertes et Missions en cours d'intervention sur le continent.
        </p>
      </div>

      {/* Control Map Simulation Mode (Sovereign vs. Citizen view) */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-bold text-xs text-amber-600 dark:text-[#D4AF37]">
            <Shield className="w-4 h-4" />
            <span>MODE DE RESTRICTION CARTOGRAPHIQUE</span>
          </div>
          <p className="text-[10.5px] text-[#6B6661] dark:text-gray-400">
            {mapMode === 'FOUNDER' 
              ? "🌐 MODE SOUVERAIN (FOUNDER) : Accès total sans restriction. Toutes les zones et alertes sont visibles."
              : "🔒 APERÇU UTILISATEUR : Restitue fidèlement le blocage des territoires fermés (LOCKED) avec cadenas et masquage."
            }
          </p>
        </div>
        <div className="flex bg-[#FAF7F0] dark:bg-black/40 p-1 rounded-2xl border border-[#E5E0D5] dark:border-white/5 gap-1 shrink-0 w-full sm:w-auto">
          <button
            onClick={() => setMapMode('FOUNDER')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mapMode === 'FOUNDER'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            Carte Fondateur 👑
          </button>
          <button
            onClick={() => setMapMode('USER')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mapMode === 'USER'
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            Vue Utilisateur 👤
          </button>
        </div>
      </div>

      {/* Main Dashboard Workspace split-screen */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Left 2 cols: Interactive Geolocation Map */}
        <div className="lg:col-span-2 w-full h-[500px] sm:h-[600px] rounded-3xl overflow-hidden border border-[#D4AF37]/30 light:border-[#D4AF37]/50 shadow-2xl relative">
          <MapView
            incidents={incidents}
            selectedCity={selectedCity}
            user={user}
            mode={mapMode}
            focusedLocation={focusedTerritoryNode && focusedTerritoryNode.lat && focusedTerritoryNode.lng ? { lat: focusedTerritoryNode.lat, lng: focusedTerritoryNode.lng } : null}
            onVoteIncident={onVoteIncident}
            onShareIncident={onShareIncident}
            onOpenReport={() => {}}
          />

          {/* Quick HUD Legend Overlay on Map */}
          <div className="absolute bottom-4 left-4 p-3 rounded-2xl bg-black/90 light:bg-white/95 backdrop-blur-md border border-gray-800 light:border-[#E5E0D5] text-[10px] text-[#171513] dark:text-white space-y-1.5 font-mono z-10 max-w-[200px]">
            <span className="font-bold text-gray-400 light:text-[#57524D] block uppercase border-b border-gray-800 light:border-[#E5E0D5] pb-1 mb-1">LÉGENDE CARTE HUD</span>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
              <span>Incident Critique</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
              <span>Sentinelle Active</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>Mission Terrain</span>
            </div>
          </div>
        </div>

        {/* Right 1 col: Operational Command Center Sidebar */}
        <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-4 max-h-[600px] overflow-y-auto no-scrollbar shadow-lg">
          
          {/* Active Sentinels HUD */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-1.5">
              <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                <span>Sentinelles Actives ({citySentinels.length})</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-400 light:text-emerald-700 font-bold">EN DIRECT</span>
            </div>

            {citySentinels.length === 0 ? (
              <p className="text-[10px] text-gray-500 light:text-[#8C867E] italic py-2">Aucune sentinelle active connectée sur cette région.</p>
            ) : (
              <div className="space-y-2">
                {citySentinels.map((sentinel) => (
                  <div key={sentinel.userId} className="p-2 rounded-2xl bg-black/50 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <img 
                        src={sentinel.avatar} 
                        alt={sentinel.userName}
                        className="w-7 h-7 rounded-lg object-cover border border-[#D4AF37]/50"
                      />
                      <div className="min-w-0">
                        <span className="font-extrabold text-[#171513] dark:text-white block truncate text-[11px]">{sentinel.userName}</span>
                        <span className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono block truncate">📍 {sentinel.primaryZone}</span>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 light:bg-emerald-100 text-emerald-400 light:text-emerald-800 border border-emerald-800 light:border-emerald-300 shrink-0 font-bold">
                      Score: {sentinel.trustScore}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned Zones Covered */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider flex items-center gap-1.5 border-b border-gray-800 light:border-[#E5E0D5] pb-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-400 light:text-emerald-700" />
              <span>Secteurs Assignés ({Array.from(new Set(citySentinels.flatMap(s => s.assignedZones || []))).length})</span>
            </span>

            <div className="flex flex-wrap gap-1">
              {Array.from(new Set(citySentinels.flatMap(s => s.assignedZones || []))).map((zone, idx) => (
                <span key={idx} className="text-[9px] font-mono px-2 py-0.5 rounded bg-gray-950 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513]">
                  📍 {zone}
                </span>
              ))}
              {citySentinels.length === 0 && (
                <span className="text-[10px] text-gray-500 light:text-[#8C867E] italic">Aucune zone patrouillée actuellement.</span>
              )}
            </div>
          </div>

          {/* Active Missions HUD */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider flex items-center gap-1.5 border-b border-gray-800 light:border-[#E5E0D5] pb-1.5">
              <Briefcase className="w-3.5 h-3.5 text-amber-400 light:text-amber-700" />
              <span>Missions du Réseau ({cityMissions.length})</span>
            </span>

            {cityMissions.length === 0 ? (
              <p className="text-[10px] text-gray-500 light:text-[#8C867E] italic py-2">Aucune mission opérationnelle planifiée.</p>
            ) : (
              <div className="space-y-2">
                {cityMissions.map((mission) => (
                  <div key={mission.id} className="p-2.5 rounded-2xl bg-black/50 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#D4AF37] light:text-[#A98720] block text-[11px] truncate max-w-[120px]">{mission.title}</span>
                      <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded ${
                        mission.status === 'COMPLETED' ? 'bg-emerald-950 light:bg-emerald-100 text-emerald-400 light:text-emerald-800 border border-emerald-800 light:border-emerald-300 font-bold' :
                        mission.status === 'IN_PROGRESS' ? 'bg-amber-950 light:bg-amber-100 text-amber-400 light:text-amber-800 border border-amber-800 light:border-amber-300 animate-pulse font-bold' :
                        'bg-gray-900 light:bg-gray-200 text-gray-400 light:text-[#57524D] border border-gray-800 light:border-gray-300'
                      }`}>
                        {mission.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-400 light:text-[#57524D] line-clamp-2">{mission.description}</p>
                    <div className="flex items-center justify-between text-[8px] text-gray-500 light:text-[#6B6661] font-mono pt-1">
                      <span>Secteur: {mission.zone}</span>
                      <span>+{mission.xpReward} XP</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incidents Alerts HUD */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider flex items-center gap-1.5 border-b border-gray-800 light:border-[#E5E0D5] pb-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-red-500 light:text-red-600" />
              <span>Alertes Emergences ({cityAlerts.length})</span>
            </span>

            {cityAlerts.length === 0 ? (
              <p className="text-[10px] text-gray-500 light:text-[#8C867E] italic py-2">Aucune alerte active dans cette région.</p>
            ) : (
              <div className="space-y-2">
                {cityAlerts.map((incident) => (
                  <div key={incident.id} className="p-2 rounded-2xl bg-black/50 light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-1 text-xs">
                    <div>
                      <span className="font-bold text-gray-200 light:text-[#171513] block text-[11px] truncate max-w-[150px]">{incident.title}</span>
                      <span className="text-[9px] text-gray-500 light:text-[#6B6661] font-mono block">📍 {incident.location?.addressName || incident.location?.city} • {incident.type}</span>
                    </div>
                    <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                      incident.severity === 'critique' ? 'bg-rose-950 light:bg-rose-100 text-rose-400 light:text-rose-800 border border-rose-800 light:border-rose-300 animate-pulse font-bold' :
                      incident.severity === 'eleve' ? 'bg-orange-950 light:bg-orange-100 text-orange-400 light:text-orange-800 border border-orange-800 light:border-orange-300 font-bold' :
                      'bg-gray-900 light:bg-gray-200 text-gray-400 light:text-[#57524D] border border-gray-800 light:border-gray-300'
                    }`}>
                      {incident.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
