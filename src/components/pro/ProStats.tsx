import React from 'react';
import { Car, Users, Layers, AlertTriangle } from 'lucide-react';

interface ProStatsProps {
  vehiclesCount: number | null;
  maxVehicles: number;
  membersCount: number | null;
  maxMembers: number;
  fleetsCount: number | null;
  maxFleets: number;
  alertsInRadiusCount: number | null;
  radiusKm: number;
}

export const ProStats: React.FC<ProStatsProps> = ({
  vehiclesCount,
  maxVehicles,
  membersCount,
  maxMembers,
  fleetsCount,
  maxFleets,
  alertsInRadiusCount,
  radiusKm
}) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {/* 1. Véhicules */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-sm space-y-1 text-gray-950 dark:text-white">
        <div className="flex items-center justify-between text-[#B8860B] dark:text-[#D4AF37]">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-600 dark:text-gray-400 font-bold">Véhicules</span>
          <Car className="w-4 h-4 opacity-90" />
        </div>
        <p className="text-lg font-mono font-black text-gray-950 dark:text-white">
          {vehiclesCount !== null ? `${vehiclesCount} / ${maxVehicles}` : '—'}
        </p>
      </div>

      {/* 2. Membres d'équipe */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-sm space-y-1 text-gray-950 dark:text-white">
        <div className="flex items-center justify-between text-[#B8860B] dark:text-[#D4AF37]">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-600 dark:text-gray-400 font-bold">Équipe</span>
          <Users className="w-4 h-4 opacity-90" />
        </div>
        <p className="text-lg font-mono font-black text-gray-950 dark:text-white">
          {membersCount !== null ? `${membersCount} / ${maxMembers}` : '—'}
        </p>
      </div>

      {/* 3. Flottes */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-sm space-y-1 text-gray-950 dark:text-white">
        <div className="flex items-center justify-between text-[#B8860B] dark:text-[#D4AF37]">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-600 dark:text-gray-400 font-bold">Flottes</span>
          <Layers className="w-4 h-4 opacity-90" />
        </div>
        <p className="text-lg font-mono font-black text-gray-950 dark:text-white">
          {fleetsCount !== null ? `${fleetsCount} / ${maxFleets}` : '—'}
        </p>
      </div>

      {/* 4. Alertes dans le rayon du forfait */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-sm space-y-1 text-gray-950 dark:text-white">
        <div className="flex items-center justify-between text-[#B8860B] dark:text-[#D4AF37]">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-600 dark:text-gray-400 font-bold">Zone ({radiusKm} km)</span>
          <AlertTriangle className="w-4 h-4 opacity-90 text-amber-500 dark:text-amber-400" />
        </div>
        <p className="text-lg font-mono font-black text-gray-950 dark:text-white">
          {alertsInRadiusCount !== null ? alertsInRadiusCount : '—'}
        </p>
      </div>
    </div>
  );
};
