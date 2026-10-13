import React from 'react';
import { Car, Users, Layers, AlertTriangle } from 'lucide-react';

interface ProStatsProps {
  vehiclesCount: number | null;
  membersCount: number | null;
  maxMembers: number;
  fleetsCount: number | null;
  alertsInRadiusCount: number | null;
  radiusKm: number;
}

export const ProStats: React.FC<ProStatsProps> = ({
  vehiclesCount,
  membersCount,
  maxMembers,
  fleetsCount,
  alertsInRadiusCount,
  radiusKm
}) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {/* 1. Véhicules */}
      <div className="p-3.5 rounded-2xl bg-[#0D1527] border border-amber-500/20 shadow-md space-y-1">
        <div className="flex items-center justify-between text-amber-400">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Véhicules</span>
          <Car className="w-4 h-4 opacity-80" />
        </div>
        <p className="text-lg font-mono font-black text-white">
          {vehiclesCount !== null ? vehiclesCount : '—'}
        </p>
      </div>

      {/* 2. Membres d'équipe */}
      <div className="p-3.5 rounded-2xl bg-[#0D1527] border border-amber-500/20 shadow-md space-y-1">
        <div className="flex items-center justify-between text-amber-400">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Équipe</span>
          <Users className="w-4 h-4 opacity-80" />
        </div>
        <p className="text-lg font-mono font-black text-white">
          {membersCount !== null ? `${membersCount} / ${maxMembers >= 100 ? '∞' : maxMembers}` : '—'}
        </p>
      </div>

      {/* 3. Flottes */}
      <div className="p-3.5 rounded-2xl bg-[#0D1527] border border-amber-500/20 shadow-md space-y-1">
        <div className="flex items-center justify-between text-amber-400">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Flottes</span>
          <Layers className="w-4 h-4 opacity-80" />
        </div>
        <p className="text-lg font-mono font-black text-white">
          {fleetsCount !== null ? fleetsCount : '—'}
        </p>
      </div>

      {/* 4. Alertes dans le rayon du forfait */}
      <div className="p-3.5 rounded-2xl bg-[#0D1527] border border-amber-500/20 shadow-md space-y-1">
        <div className="flex items-center justify-between text-amber-400">
          <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Zone ({radiusKm} km)</span>
          <AlertTriangle className="w-4 h-4 opacity-80 text-amber-400" />
        </div>
        <p className="text-lg font-mono font-black text-white">
          {alertsInRadiusCount !== null ? alertsInRadiusCount : '—'}
        </p>
      </div>
    </div>
  );
};
