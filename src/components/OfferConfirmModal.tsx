import React from 'react';
import { X, Check, ShieldCheck, RefreshCw } from 'lucide-react';

export interface OfferConfirmModalProps {
  isOpen: boolean;
  title: string;
  /** Prix final, frais inclus, ex. « 3 200 FCFA ». */
  priceLabel: string;
  /** Durée ou période, ex. « 30 jours », « par mois ». */
  periodLabel?: string;
  features: string[];
  /** Ligne d'information sous la liste (ex. « Pour : proche@mail.com »). */
  note?: string;
  confirmLabel?: string;
  /** Petit titre au-dessus du nom (par défaut « Confirmation d'achat »). */
  heading?: string;
  /** Remplace la phrase sur le paiement Mobile Money (ex. pour une simple présentation des avantages). */
  footerNote?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Fenêtre de confirmation avant tout achat : montre tous les avantages, le prix final, puis le bouton d'achat. */
export const OfferConfirmModal: React.FC<OfferConfirmModalProps> = ({
  isOpen, title, priceLabel, periodLabel, features, note, confirmLabel = 'Confirmer et acheter', heading = "Confirmation d'achat", footerNote, busy, onConfirm, onClose
}) => {
  if (!isOpen) return null;
  return (
    <div
      data-desktop-overlay="true"
      className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0E0E0E] light:bg-[#FFFDF8] text-white light:text-[#171513] border border-[#D4AF37]/50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-[#D4AF37]/20">
          <div className="min-w-0">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">{heading}</p>
            <h3 className="text-lg font-black leading-tight">{title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 light:bg-black/5 flex items-center justify-center cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-black text-[#D4AF37] light:text-[#A98720]">{priceLabel}</span>
            {periodLabel && <span className="text-sm text-gray-300 light:text-[#57524D]">{periodLabel}</span>}
          </div>

          <div>
            <p className="text-sm font-black mb-2">Ce que tu obtiens :</p>
            <ul className="space-y-2">
              {features.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-200 light:text-[#171513]">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400 light:text-emerald-700" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {note && <p className="text-sm text-gray-300 light:text-[#57524D] font-semibold">{note}</p>}

          <p className="text-xs text-gray-400 light:text-[#57524D]">
            {footerNote ?? "Paiement direct par Mobile Money (Orange, MTN, Moov, Wave). Frais inclus dans le prix. L'offre s'active toute seule dès que le paiement est reçu."}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="flex-1 min-h-[50px] py-3 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer active:scale-[0.98]"
            >
              {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{busy ? 'Ouverture du paiement…' : confirmLabel}</span>
            </button>
            <button type="button" onClick={onClose} disabled={busy} className="min-h-[50px] px-4 rounded-xl bg-white/10 light:bg-black/5 font-bold text-sm cursor-pointer">
              Annuler
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
