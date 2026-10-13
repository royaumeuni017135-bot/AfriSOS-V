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
    <div className="p-4 sm:p-5 rounded-2xl bg-[#0D1527] border border-amber-500/25 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-800/80">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Car className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-black text-white">Gestion de Flotte & Véhicules</h3>
            <p className="text-[10px] text-gray-400">{vehicles.length} véhicule(s) enregistrés</p>
          </div>
        </div>

        <button
          onClick={onAddVehicle}
          disabled={isSubmitting}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>

      {/* Empty State */}
      {vehicles.length === 0 ? (
        <div className="p-6 text-center rounded-xl bg-[#070B14]/70 border border-dashed border-gray-800 space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20">
            <Car className="w-6 h-6 opacity-70" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-gray-200">Aucun véhicule enregistré dans la flotte</h4>
            <p className="text-[11px] text-gray-400 max-w-xs mx-auto">
              Ajoutez vos taxis, VTC ou véhicules de patrouille pour suivre leur activité et recevoir des alertes de zone.
            </p>
          </div>
          <button
            onClick={onAddVehicle}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-black font-extrabold text-xs inline-flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter mon premier véhicule</span>
          </button>
        </div>
      ) : (
        /* Vehicles List */
        <div className="space-y-2.5">
          {vehicles.map((v) => (
            <div
              key={v.id}
              className="p-3 sm:p-3.5 rounded-xl bg-[#070B14] border border-gray-800/80 hover:border-gray-700 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2 rounded-lg border ${
                  v.status === 'ACTIF'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-gray-800/60 text-gray-400 border-gray-700'
                }`}>
                  <Car className="w-4 h-4 shrink-0" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-white truncate">{v.name}</h4>
                    <span className="text-[9px] px-2 py-0.5 rounded-md font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {v.type}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-400 font-mono mt-0.5 truncate">
                    Immatriculation : <strong className="text-gray-300">{v.registration || '—'}</strong>
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => onToggleStatus(v.id, v.status)}
                  title={v.status === 'ACTIF' ? 'Désactiver le véhicule' : 'Activer le véhicule'}
                  className={`min-h-[44px] min-w-[44px] p-2 rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                    v.status === 'ACTIF'
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDeleteVehicle(v)}
                  title="Supprimer le véhicule"
                  className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 flex items-center justify-center transition-all cursor-pointer"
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
