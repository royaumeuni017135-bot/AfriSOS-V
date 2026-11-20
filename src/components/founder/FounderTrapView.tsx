import React from 'react';
import { ArrowLeft } from 'lucide-react';

/** Faux tableau : montre des chiffres inventés. Aucune vraie donnée, aucun vrai accès. */
export const FounderTrapView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const stats = [
    { label: 'Utilisateurs', value: '1 248' },
    { label: 'Alertes actives', value: '17' },
    { label: 'Incidents du jour', value: '43' },
    { label: 'Revenus du mois', value: '412 500 F' },
  ];
  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-[#0A0D14] text-white">
      <div className="max-w-3xl mx-auto px-5 py-6 flex flex-col gap-5">
        <button type="button" onClick={onBack} className="self-start flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Retour
        </button>
        <h1 className="text-lg font-extrabold text-[#D4AF37]">Tableau Fondateur</h1>
        <div className="grid grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[11px] text-gray-400">{s.label}</div>
              <div className="text-2xl font-extrabold mt-1">{s.value}</div>
            </div>
          ))}
        </div>
        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs text-gray-400 leading-relaxed">
          Synchronisation en cours… Les modules se chargent. Merci de patienter quelques instants.
        </div>
      </div>
    </div>
  );
};
