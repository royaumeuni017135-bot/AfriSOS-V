import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FOUNDER_MODULES, FOUNDER_WHEEL_POLES, getModulePoleId } from './founderModules';
import { FounderTab } from './founderTypes';

interface Props {
  onNavigateTab: (tab: FounderTab) => void;
}

/**
 * Accès rangés par familles : toutes les pages du tableau fondateur, classées par grand domaine
 * (Gouvernance, Sécurité, Territoire, Support, Finance). Pliées par défaut ; une seule famille ouverte à la fois.
 * Purement un raccourci de navigation : ne change aucune donnée.
 */
export const FounderFamilyShortcuts: React.FC<Props> = ({ onNavigateTab }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const families = useMemo(
    () =>
      FOUNDER_WHEEL_POLES.map((pole) => ({
        pole,
        items: FOUNDER_MODULES.filter((m) => getModulePoleId(m) === pole.id)
      })).filter((f) => f.items.length > 0),
    []
  );

  return (
    <section data-testid="founder-family-shortcuts" className="space-y-2">
      <h2 className="px-1 text-[12px] font-black font-mono uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
        Tous les accès, par famille
      </h2>
      <div className="grid grid-cols-1 gap-2">
        {families.map(({ pole, items }) => {
          const open = openId === pole.id;
          return (
            <div key={pole.id} data-testid={`founder-family-${pole.id}`} className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-[#0A0D14] overflow-hidden">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : pole.id)}
                className="w-full min-h-[52px] px-3 py-2 flex items-center gap-3 text-left cursor-pointer"
              >
                <span className="text-xl shrink-0">{pole.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-extrabold text-[#171513] dark:text-white truncate">{pole.label}</span>
                  <span className="block text-[11px] leading-snug text-[#57524D] dark:text-gray-400 line-clamp-2 break-words">{pole.subtitle}</span>
                </span>
                <span className="text-[11px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] shrink-0">{items.length}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 text-[#57524D] dark:text-gray-300 transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <div className="px-2 pb-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {items.map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onNavigateTab(m.id as FounderTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2DCD2] dark:border-gray-800 bg-[#FAF7F0] dark:bg-gray-900/70 flex items-center gap-2 text-left cursor-pointer hover:border-[#D4AF37]/60 overflow-hidden"
                      >
                        <Icon className="w-4 h-4 shrink-0" style={{ color: m.colorHex }} />
                        <span className="min-w-0 text-[12px] font-bold text-[#171513] dark:text-gray-100 truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
