import React from 'react';
import { Gauge } from 'lucide-react';
import { isDataSaverSetting, setDataSaverSetting } from '../../utils/dataSaver';

/** Réglage « Économie de données » : coupe le préchargement en arrière-plan (écrans et débuts de vidéos). */
export const DataSaverToggle: React.FC = () => {
  const [on, setOn] = React.useState<boolean>(() => isDataSaverSetting());
  const toggle = () => {
    const next = !on;
    setOn(next);
    setDataSaverSetting(next);
  };
  return (
    <div className="rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5] px-3">
      <button
        type="button"
        onClick={toggle}
        role="switch"
        aria-checked={on}
        data-testid="data-saver-toggle"
        className="flex min-h-[44px] w-full items-center gap-3 text-left"
      >
        <Gauge className="h-5 w-5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-gray-200 light:text-[#171513]">Économie de données</span>
          <span className="block text-xs text-gray-400 light:text-[#5A5347]">
            {on
              ? 'Activée : pas de préchargement, et les vidéos sans image d’aperçu ne se téléchargent qu’au toucher.'
              : 'Désactivée : l’application prépare les écrans et les débuts de vidéos pour aller plus vite (consomme un peu plus de données).'}
          </span>
        </span>
        <span
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
            on ? 'bg-[#D4AF37]' : 'bg-gray-600 light:bg-gray-300'
          }`}
          aria-hidden="true"
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              on ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </span>
      </button>
    </div>
  );
};
