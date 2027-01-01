import React, { useState } from 'react';
import { Car, Plus, Power, ChevronDown, ChevronUp, UserCheck } from 'lucide-react';
import { Vehicle, BusinessMember } from '../../types';
import { ProButton, ProTrashButton } from './ProButton';
import { getSectorVocab } from '../../shared/businessSectors';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProFleetProps {
  vehicles: Vehicle[];
  members?: BusinessMember[];
  canManage?: boolean;
  onAddVehicle: () => void;
  onToggleStatus: (vehicleId: string, currentStatus: 'ACTIF' | 'INACTIF') => void;
  onAssignDriver?: (vehicleId: string, driverMemberId: string | null) => void;
  onDeleteVehicle: (vehicle: Vehicle) => void;
  isSubmitting?: boolean;
  sector?: string | null;
}

export const ProFleet: React.FC<ProFleetProps> = ({
  vehicles,
  members = [],
  canManage = true,
  onAddVehicle,
  onToggleStatus,
  onAssignDriver,
  onDeleteVehicle,
  isSubmitting = false,
  sector
}) => {
  const vocab = getSectorVocab(sector);
  const { t } = useProLanguage();
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
      {/* Header collapsible */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
          aria-expanded={isOpen}
          aria-label={t(`Replier ou déplier la liste : ${vocab.unitPlural}`, `Collapse or expand the list: ${vocab.unitPlural}`)}
        >
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0">
            <Car className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#171513] dark:text-white truncate">
                {vocab.fleetTitle}
              </h3>
              {isOpen ? (
                <ChevronUp className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              )}
            </div>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono">
              {t(`${vehicles.length} ${vocab.unitSingular}(s) enregistrés`, `${vehicles.length} ${vocab.unitSingular}(s) registered`)}
            </p>
          </div>
        </button>

        {canManage && (
          <ProButton
            onClick={onAddVehicle}
            disabled={isSubmitting}
            aria-label={vocab.addUnit}
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            className="h-9 min-h-[44px] text-xs px-3 shrink-0"
          >
            <span>{t('Ajouter', 'Add')}</span>
          </ProButton>
        )}
      </div>

      {isOpen && (
        <>
          {/* Empty State */}
          {vehicles.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-gray-50 dark:bg-white/5 border border-dashed border-[#D4AF37]/40 dark:border-gray-800 space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center border border-[#D4AF37]/30">
                <Car className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-[#171513] dark:text-white">{vocab.emptyTitle}</h4>
                <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] max-w-xs mx-auto">
                  {vocab.emptyHint}
                </p>
              </div>
              {canManage && (
                <ProButton
                  onClick={onAddVehicle}
                  variant="primary"
                  leftIcon={<Plus className="w-4 h-4" />}
                  className="w-full max-w-xs mx-auto min-h-[44px]"
                >
                  <span>{vocab.addUnit}</span>
                </ProButton>
              )}
            </div>
          ) : (
            /* Vehicle List */
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                          {v.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                            v.status === 'ACTIF'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                              : 'bg-gray-200 dark:bg-gray-800 text-[#57524D] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {v.status === 'ACTIF' ? t('ACTIF', 'ACTIVE') : t('INACTIF', 'INACTIVE')}
                        </span>
                      </div>
                      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono mt-0.5 truncate">
                        {t('Immatriculation : ', 'Registration: ')}<strong className="text-[#8A6A12] dark:text-[#D4AF37] font-bold">{v.registration || '—'}</strong>
                      </p>
                    </div>

                    {/* Actions 44px min */}
                    {canManage && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => onToggleStatus(v.id, v.status)}
                          title={v.status === 'ACTIF' ? t('Désactiver le véhicule', 'Deactivate the vehicle') : t('Activer le véhicule', 'Activate the vehicle')}
                          aria-label={v.status === 'ACTIF' ? t('Désactiver le véhicule', 'Deactivate the vehicle') : t('Activer le véhicule', 'Activate the vehicle')}
                          className={`min-h-[44px] min-w-[44px] w-11 h-11 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            v.status === 'ACTIF'
                              ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-200'
                              : 'bg-gray-200 dark:bg-gray-800 text-[#57524D] dark:text-[#A1A1AA] border-gray-300 dark:border-gray-700'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <ProTrashButton onClick={() => onDeleteVehicle(v)} />
                      </div>
                    )}
                  </div>

                  {/* Driver assignment row */}
                  <div className="pt-2 border-t border-gray-200/70 dark:border-gray-800 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-xs text-[#57524D] dark:text-[#CBD5E1]">
                      <UserCheck className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                      <span>{vocab.assignLabel}</span>
                      <strong className="text-[#171513] dark:text-white">
                        {v.assignedDriverName || t('Non assigné', 'Not assigned')}
                      </strong>
                    </div>

                    {canManage && onAssignDriver && members.length > 0 && (
                      <select
                        aria-label={t(`Assigner un chauffeur à ${v.name}`, `Assign a driver to ${v.name}`)}
                        value={
                          members.find(
                            (m) => m.id === v.assignedDriverId || m.userId === v.assignedDriverId
                          )?.id || ''
                        }
                        onChange={(e) => onAssignDriver(v.id, e.target.value || null)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-[#0A0D14] border border-gray-200 dark:border-gray-700 text-xs outline-none cursor-pointer"
                      >
                        <option value="">{vocab.noAssign}</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
