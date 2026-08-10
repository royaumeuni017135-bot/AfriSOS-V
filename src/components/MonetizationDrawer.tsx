import React, { useState } from 'react';
import { X, Crown, Car, Shield, Store, Zap, Check, Sparkles } from 'lucide-react';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose }) => {
  const [showSubModal, setShowSubModal] = useState(false);

  if (!isOpen) return null;

  return (
    <>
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
            Découvrez la suite de services professionnels et premium AfriSOS. Tarifs officiels en XOF (FCFA).
          </p>

          {/* Offers Grid */}
          <div className="space-y-3 mb-4">
            
            {/* 1. AfriSOS Chauffeur Premium */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#121212] border border-[#D4AF37]/50 relative">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-[#D4AF37]" /> Chauffeur Premium
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] font-semibold border border-[#D4AF37]/30 font-mono">
                  3 000 FCFA / mois
                </span>
              </div>
              <p className="text-xs text-gray-300 mb-2">
                Alertes avancées en temps réel, zones à risque et contournements, SOS spécifique conducteurs.
              </p>
              <div className="flex items-center gap-3 text-[10px] text-gray-400">
                <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400" /> Zones à risque</span>
                <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400" /> Historique VIP</span>
              </div>
            </div>

            {/* 2. AfriSOS Pro */}
            <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#E6C75A] flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#D4AF37]" /> Compte Pro & Indépendant
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold border border-purple-500/30 font-mono">
                  10 000 FCFA / mois
                </span>
              </div>
              <p className="text-xs text-gray-300 mb-2">
                Outils professionnels & analytiques avancés, rapports de sécurité géolocalisés détaillés.
              </p>
            </div>

            {/* 3. Entreprise & Flotte */}
            <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-gray-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-[#D4AF37]" /> Entreprise & Flottes
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30 font-mono">
                  Sur mesure
                </span>
              </div>
              <p className="text-xs text-gray-300">
                Gestion multi-utilisateurs et flottes de véhicules pour compagnies de transport et sécurité.
              </p>
            </div>

          </div>

          <div className="space-y-2">
            <button
              onClick={() => setShowSubModal(true)}
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Voir tous les abonnements & tarifs</span>
            </button>
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700"
            >
              Fermer
            </button>
          </div>

        </div>
      </div>

      <SubscriptionPlansModal 
        isOpen={showSubModal}
        onClose={() => setShowSubModal(false)}
      />
    </>
  );
};
