import React, { useState } from 'react';
import { Search, Navigation, Ban } from 'lucide-react';

interface Props {
  /** Ouvert depuis le bouton « Trajet » de la boîte à outils de la carte. */
  open: boolean;
  onClose: () => void;
  /** Nom de la destination du trajet en cours, ou null s'il n'y en a pas. */
  activeDestination: string | null;
  /** Ouvre la page « Mon trajet » (départ, arrivée, proches). */
  onOpenMyTrip: () => void;
  /** Annule le trajet en cours (même action que « Arrêter »). */
  onCancelTrip: () => void;
}

/**
 * Raccourci « Trajet » de la boîte à outils de la carte (bouton « Trajet » sous le rond Calques).
 * - Sans trajet : barre « Où vas-tu ? » qui ouvre la page Mon trajet (départ → arrivée).
 * - Avec trajet : retour à Mon trajet, ou annulation (avec confirmation).
 * Aucune logique de trajet n'est dupliquée : les actions sont celles de l'application.
 */
export const MapTripShortcut: React.FC<Props> = ({ open, onClose, activeDestination, onOpenMyTrip, onCancelTrip }) => {
  const [confirmCancel, setConfirmCancel] = useState(false);

  const close = () => { setConfirmCancel(false); onClose(); };
  if (!open) return null;

  return (
    <div data-testid="map-trip-shortcut" className="absolute right-3 top-16 z-[455] pointer-events-none">
      {(
        <div
          role="dialog"
          aria-label="Raccourci trajet"
          className="pointer-events-auto w-[min(260px,calc(100vw-90px))] p-2.5 rounded-2xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/98 border border-[#D4AF37]/50 shadow-xl backdrop-blur-lg space-y-2"
        >
          {activeDestination ? (
            <>
              <p className="text-[12px] font-bold text-[#D4AF37] light:text-[#8A6A12] truncate">Trajet vers {activeDestination}</p>
              <button
                type="button"
                data-testid="map-shortcut-open-trip"
                onClick={() => { close(); onOpenMyTrip(); }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#D4AF37] text-black text-[13px] font-black flex items-center gap-2 cursor-pointer"
              >
                <Navigation className="w-4 h-4 shrink-0" /> Retour à mon trajet
              </button>
              {!confirmCancel ? (
                <button
                  type="button"
                  data-testid="map-shortcut-cancel-trip"
                  onClick={() => setConfirmCancel(true)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-red-500/60 text-red-400 text-[13px] font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Ban className="w-4 h-4 shrink-0" /> Annuler mon trajet
                </button>
              ) : (
                <div className="rounded-xl border border-red-500/50 p-2 space-y-1.5">
                  <p className="text-[12px] text-gray-200 light:text-[#171513]">Annuler ce trajet ? Tes proches ne suivront plus ce trajet.</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { close(); onCancelTrip(); }} className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-[12px] font-black cursor-pointer">Oui, annuler</button>
                    <button type="button" onClick={() => setConfirmCancel(false)} className="flex-1 min-h-[44px] rounded-xl border border-gray-600 text-gray-200 light:text-[#171513] text-[12px] font-bold cursor-pointer">Non</button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              data-testid="map-shortcut-search"
              onClick={() => { close(); onOpenMyTrip(); }}
              className="w-full min-h-[48px] px-3 rounded-xl bg-gray-800/80 light:bg-[#EAE6DD] border border-[#D4AF37]/40 text-left flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0 text-[#D4AF37]" />
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-white light:text-[#171513] truncate">Où vas-tu ?</span>
                <span className="block text-[12px] text-gray-400 light:text-[#57524D] truncate">Départ → arrivée, puis suivi du trajet</span>
              </span>
            </button>
          )}
          <button type="button" data-testid="map-shortcut-close" onClick={close} className="w-full min-h-[44px] rounded-xl text-[12px] font-bold text-gray-400 light:text-[#57524D] cursor-pointer">Fermer</button>
        </div>
      )}
    </div>
  );
};
