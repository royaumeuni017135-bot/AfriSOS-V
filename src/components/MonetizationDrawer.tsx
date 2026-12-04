import React, { useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { OffersPage, RayonOffers, useRayonAccess, RayonNotice } from './OffersPage';
import type { RayonId } from './OffersPage';
import { PopupHeader } from './Navigation/PopupHeader';
import { ModuleStatusGuard } from './ModuleStatusGuard';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
}

export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose, onOpenFamily }) => {
  const [showOffersPage, setShowOffersPage] = useState(false);
  const [rayon, setRayon] = useState<RayonId>('me');

  const { visibleRayons, stateOf } = useRayonAccess();

  if (!isOpen) return null;

  const activeRayon: RayonId = visibleRayons.some(r => r.id === rayon) ? rayon : (visibleRayons[0]?.id ?? rayon);
  const rayonState = visibleRayons.length ? stateOf(activeRayon) : 'maintenance';

  return (
    <>
      <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 light:bg-black/45 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
        <div 
          className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/30 light:border-[#D4AF37]/40 rounded-t-3xl shadow-2xl relative max-h-[88vh] overflow-y-auto font-sans animate-bottom-sheet"
          onClick={(e) => e.stopPropagation()}
        >
          <ModuleStatusGuard moduleId="monetization" onBack={onClose} onGoHome={onClose}>
            <PopupHeader icon={Crown} title="Offres & Espace Pro" subtitle="Offres officielles AfriSOS • Tarifs en FCFA" onClose={onClose} />
            <div className="p-5 pb-8">
          <p className="text-xs text-gray-400 light:text-[#57524D] mb-4">
            Découvrez la suite de services professionnels et premium AfriSOS. Tarifs officiels en XOF (FCFA).
          </p>

          {/* Rayons : Pour moi / Ma famille / Mon entreprise */}
          <div role="tablist" aria-label="Rayons d'offres" className="grid grid-cols-3 gap-1.5 mb-4 p-1 rounded-2xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5]">
            {visibleRayons.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeRayon === id}
                onClick={() => setRayon(id)}
                className={`min-h-[44px] px-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${activeRayon === id ? 'bg-[#D4AF37] text-[#050505] shadow' : 'text-gray-300 light:text-[#57524D] hover:bg-white/10'}`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {rayonState !== 'open' && <div className="mb-4"><RayonNotice state={rayonState} /></div>}
          {rayonState === 'open' && (
            <div className="mb-4">
              <RayonOffers rayon={activeRayon} onOpenFamily={() => { onClose(); onOpenFamily?.(); }} />
            </div>
          )}

          <div className="space-y-2">
            <button
              onClick={() => setShowOffersPage(true)}
              className="w-full min-h-[48px] py-3 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Voir toutes les offres</span>
            </button>
            <button
              onClick={onClose}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] text-gray-300 light:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
            </div>
          </ModuleStatusGuard>

        </div>
      </div>

      <OffersPage isOpen={showOffersPage} onClose={() => setShowOffersPage(false)} onOpenFamily={() => { setShowOffersPage(false); onClose(); onOpenFamily?.(); }} />

    </>
  );
};
