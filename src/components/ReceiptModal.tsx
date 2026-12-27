import React from 'react';
import { X, Printer, CheckCircle2 } from 'lucide-react';
import { buildReceiptHtml, ReceiptData } from '../utils/receiptHtml';

const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

interface Props {
  receipt: ReceiptData | null;
  customerName: string;
  onClose: () => void;
}

/** Reçu de paiement affiché directement dans l'application, lisible sans zoom (fond blanc fixe, quel que soit le thème). */
export const ReceiptModal: React.FC<Props> = ({ receipt, customerName, onClose }) => {
  if (!receipt) return null;
  const date = receipt.at ? new Date(receipt.at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
  const print = () => {
    // Vraie page (adresse temporaire) et non une page vide : l'affichage s'adapte alors à l'écran du téléphone.
    const url = URL.createObjectURL(new Blob([buildReceiptHtml(receipt, customerName)], { type: 'text/html;charset=utf-8' }));
    const w = window.open(url, '_blank');
    if (!w) window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  };
  return (
    <div
      className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/80 backdrop-blur-lg p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-label="Reçu de paiement"
        data-testid="receipt-modal"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-3xl bg-white text-[#171513] shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
      >
        <div className="rounded-t-3xl px-5 py-4 text-center" style={{ backgroundColor: '#D4AF37' }}>
          <div className="text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: '#171513' }}>AfriSOS</div>
          <div className="mt-1 text-lg font-black" style={{ color: '#171513' }}>Reçu de paiement</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full"
          style={{ backgroundColor: '#171513', border: '2px solid #FFFFFF' }}
        >
          <X className="h-5 w-5" color="#FFFFFF" strokeWidth={3} />
        </button>

        <div className="space-y-4 px-5 py-5">
          <div className="text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
            <p className="mt-2 text-3xl font-black tabular-nums">{money(receipt.totalXof)}</p>
            <p className="text-xs font-semibold text-[#57524D]">Paiement confirmé</p>
            {receipt.test && <p className="mt-1 text-xs font-bold text-red-700">Paiement de test : sans valeur.</p>}
          </div>

          <dl className="space-y-2 rounded-2xl border border-[#E5E0D5] bg-[#FAF7F0] p-4 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-[#57524D]">Numéro</dt><dd className="font-mono font-bold break-all text-right">{receipt.number}</dd></div>
            {date && <div className="flex justify-between gap-3"><dt className="text-[#57524D]">Date</dt><dd className="font-bold text-right">{date}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-[#57524D]">Client</dt><dd className="font-bold text-right">{customerName || 'Client AfriSOS'}</dd></div>
          </dl>

          <div className="space-y-2 rounded-2xl border border-[#E5E0D5] p-4 text-sm">
            <div className="flex justify-between gap-3"><span>{receipt.label}</span><span className="font-bold whitespace-nowrap">{money(receipt.netXof)}</span></div>
            <div className="flex justify-between gap-3 text-[#57524D]"><span>Frais de paiement Mobile Money</span><span className="whitespace-nowrap">{money(receipt.feesXof)}</span></div>
            <div className="flex justify-between gap-3 border-t border-[#E5E0D5] pt-2 text-base font-black"><span>Total payé</span><span className="whitespace-nowrap">{money(receipt.totalXof)}</span></div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#57524D]">Ce reçu confirme ton paiement. Il ne remplace pas une facture fiscale.</p>

          <div className="flex gap-2">
            <button type="button" onClick={print} className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] text-sm font-black text-black">
              <Printer className="h-4 w-4" /> Imprimer / PDF
            </button>
            <button type="button" onClick={onClose} className="min-h-[46px] rounded-xl border border-[#D8D2C5] px-4 text-sm font-bold">Fermer</button>
          </div>
        </div>
      </div>
    </div>
  );
};
