import React from 'react';
import { Users, Car, Layers, MapPin } from 'lucide-react';
import { useProLanguage } from '../../context/ProLanguageContext';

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
  const { t } = useProLanguage();
  return (
    <div className="grid grid-cols-2 gap-3">
      {/* 1. Membres */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-1">
        <div className="flex items-center justify-between text-[#8A6A12] dark:text-[#D4AF37]">
          <span className="text-xs font-mono uppercase tracking-wider text-[#57524D] dark:text-[#CBD5E1] font-bold">{t('Membres', 'Members')}</span>
          <Users className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        </div>
        <p className="text-lg font-mono font-black text-[#171513] dark:text-white">
          {membersCount !== null ? `${membersCount} / ${maxMembers}` : '—'}
        </p>
      </div>

      {/* 2. Véhicules */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-1">
        <div className="flex items-center justify-between text-[#8A6A12] dark:text-[#D4AF37]">
          <span className="text-xs font-mono uppercase tracking-wider text-[#57524D] dark:text-[#CBD5E1] font-bold">{t('Véhicules', 'Vehicles')}</span>
          <Car className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        </div>
        <p className="text-lg font-mono font-black text-[#171513] dark:text-white">
          {vehiclesCount !== null ? `${vehiclesCount} / ${maxVehicles}` : '—'}
        </p>
      </div>

      {/* 3. Flottes */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-1">
        <div className="flex items-center justify-between text-[#8A6A12] dark:text-[#D4AF37]">
          <span className="text-xs font-mono uppercase tracking-wider text-[#57524D] dark:text-[#CBD5E1] font-bold">{t('Flottes', 'Fleets')}</span>
          <Layers className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        </div>
        <p className="text-lg font-mono font-black text-[#171513] dark:text-white">
          {fleetsCount !== null ? `${fleetsCount} / ${maxFleets}` : '—'}
        </p>
      </div>

      {/* 4. Zone */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-1">
        <div className="flex items-center justify-between text-[#8A6A12] dark:text-[#D4AF37]">
          <span className="text-xs font-mono uppercase tracking-wider text-[#57524D] dark:text-[#CBD5E1] font-bold">{t(`Zone (${radiusKm} km)`, `Area (${radiusKm} km)`)}</span>
          <MapPin className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        </div>
        <p className="text-lg font-mono font-black text-[#171513] dark:text-white">
          {alertsInRadiusCount !== null ? t(`${alertsInRadiusCount} alertes`, `${alertsInRadiusCount} alerts`) : t('0 alerte', '0 alert')}
        </p>
      </div>
    </div>
  );
};
