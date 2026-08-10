import React from 'react';
import { X, Crown, Car, Shield, Store, Zap, Check } from 'lucide-react';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
      <div 
        className="w-full max-w-lg bg-[#121212] text-white border border-[#D4AF37]/30 rounded-t-3xl p-5 shadow-2xl relative overflow-hidden max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-base font-black text-white uppercase tracking-wider font-serif">
              Offres & Espace Pro AfriSOS
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full bg-gray-800 text-gray-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-gray-400 mb-4">
          Découvrez la suite de services professionnels et premium AfriSOS. Les fonctionnalités de paiement en ligne seront déployées lors de la version v1.1.
        </p>

        {/* Offers Grid */}
        <div className="space-y-3 mb-4">
          
          {/* 1. AfriSOS Premium */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#121212] border border-[#D4AF37]/50 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                <Crown className="w-4 h-4" /> AfriSOS Premium
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] font-semibold border border-[#D4AF37]/30">
                Bientôt
              </span>
            </div>
            <p className="text-xs text-gray-300 mb-2">
              Alertes SMS/WhatsApp illimitées en cas de danger, zones de sécurité personnalisées illimitées, et support prioritaire.
            </p>
            <div className="flex items-center gap-3 text-[10px] text-gray-400">
              <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400" /> Alertes WhatsApp VIP</span>
              <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400" /> Sans pub</span>
            </div>
          </div>

          {/* 2. AfriSOS Chauffeur */}
          <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#E6C75A] flex items-center gap-1.5">
                <Car className="w-4 h-4 text-[#D4AF37]" /> AfriSOS Chauffeur
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border border-[#D4AF37]/30">
                Chauffeurs VTC & Taxis
              </span>
            </div>
            <p className="text-xs text-gray-300 mb-2">
              Bouton SOS spécifique en conduite, navigation d'itinéraire anti-embouteillage et alertes de barrages ou contrôles routiers.
            </p>
          </div>

          {/* 3. AfriSOS Pro & Partenaires Vérifiés */}
          <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#E6C75A] flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#D4AF37]" /> AfriSOS Pro & Partenaires
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border border-[#D4AF37]/30">
                Sociétés & Communes
              </span>
            </div>
            <p className="text-xs text-gray-300 mb-2">
              Plateforme d'analyse territoriale pour compagnies d'assurance, communes, transporteurs et agents de sécurité privée.
            </p>
          </div>

          {/* 4. Marketplace & Services utiles */}
          <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Store className="w-4 h-4" /> Marketplace Sécurité
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/30">
                Services Locaux
              </span>
            </div>
            <p className="text-xs text-gray-300">
              Mise en relation avec dépanneuses, serruriers, gardiennage et électriciens agréés AfriSOS.
            </p>
          </div>

        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-bold text-xs hover:bg-[#F3C649]"
        >
          Fermer l'Aperçu
        </button>

      </div>
    </div>
  );
};
