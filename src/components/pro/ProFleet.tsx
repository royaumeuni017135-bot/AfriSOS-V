import React from 'react';
import { Car, Plus, Trash2, Power, Shield } from 'lucide-react';
import { Vehicle } from '../../types';

interface ProFleetProps {
  vehicles: Vehicle[];
  onAddVehicle: () => void;
  onToggleStatus: (vehicleId: string, currentStatus: 'ACTIF' | 'INACTIF') => void;
  onDeleteVehicle: (vehicle: Vehicle) => void;
  isSubmitting?: boolean;
}

export const ProFleet: React.FC<ProFleetProps> = ({
  vehicles,
  onAddVehicle,
  onToggleStatus,
  onDeleteVehicle,
  isSubmitting = false
}) => {
  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xl space-y-4 text-gray-950 dark:text-white">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/20 dark:border-gray-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs">
            <Car className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-black text-gray-950 dark:text-white">Gestion de Flotte & Véhicules</h3>
            <p className="text-[10px] text-gray-600 dark:text-gray-400 font-mono">{vehicles.length} véhicule(s) enregistrés</p>
          </div>
        </div>

        <button
          onClick={onAddVehicle}
          disabled={isSubmitting}
          aria-label="Ajouter un véhicule"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md disabled:opacity-50"
        >
          <Plus className="w-4 h-4 text-black" />
          <span>Ajouter</span>
        </button>
      </div>

      {/* Empty State */}
      {vehicles.length === 0 ? (
        <div className="p-6 text-center rounded-3xl bg-[#FAF7F0] dark:bg-[#05070D] border border-dashed border-[#D4AF37]/40 dark:border-gray-800 space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center border border-[#D4AF37]/30 shadow-xs">
            <Car className="w-6 h-6 opacity-90" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-gray-950 dark:text-gray-200">Aucun véhicule enregistré dans la flotte</h4>
            <p className="text-[11px] text-gray-600 dark:text-gray-400 max-w-xs mx-auto">
              Ajoutez vos camions, taxis, citernes ou véhicules de patrouille pour suivre leur activité et recevoir des alertes de zone.
            </p>
          </div>
          <button
            onClick={onAddVehicle}
            aria-label="Ajouter mon premier véhicule"
            className="min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 text-black" />
            <span>+ Ajouter mon premier véhicule / camion</span>
          </button>
        </div>
      ) : (
        /* Vehicles List */
        <div className="space-y-2.5 max-h-72 overflow-y-auto">
          {vehicles.map((v) => (
            <div
              key={v.id}
              className="p-3.5 sm:p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#05070D] border border-[#D4AF37]/30 dark:border-gray-800 hover:border-[#D4AF37]/60 flex items-center justify-between gap-3 transition-all shadow-2xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2.5 rounded-xl border ${
                  v.status === 'ACTIF'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                    : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-300 dark:border-gray-700'
                }`}>
                  <Car className="w-4 h-4 shrink-0" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-black text-gray-950 dark:text-white truncate">{v.name}</h4>
                    <span className="text-[9px] px-2.5 py-0.5 rounded-md font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40">
                      {v.type}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-600 dark:text-gray-400 font-mono mt-0.5 truncate">
                    Immatriculation : <strong className="text-[#B8860B] dark:text-amber-400 font-bold">{v.registration || '—'}</strong>
                  </p>
                </div>
              </div>

              {/* Actions (Android-First min-h-[48px]) */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onToggleStatus(v.id, v.status)}
                  title={v.status === 'ACTIF' ? 'Désactiver le véhicule' : 'Activer le véhicule'}
                  aria-label={v.status === 'ACTIF' ? 'Désactiver le véhicule' : 'Activer le véhicule'}
                  className={`min-h-[48px] min-w-[48px] p-2.5 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                    v.status === 'ACTIF'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
                      : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-300 dark:border-gray-700 hover:bg-gray-300 dark:hover:bg-gray-700'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDeleteVehicle(v)}
                  title="Supprimer le véhicule"
                  aria-label="Supprimer le véhicule"
                  className="min-h-[48px] min-w-[48px] p-2.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/20 flex items-center justify-center transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

