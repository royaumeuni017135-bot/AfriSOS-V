import React from 'react';
import { Award, Briefcase, DollarSign, Smartphone, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface BusinessCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const BusinessCenter: React.FC<BusinessCenterProps> = ({ triggerQuickAction }) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Business Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Abonnements Chauffeurs Pro</span>
          <span className="text-2xl font-black text-white font-mono block">1,420 actifs</span>
          <span className="text-[10px] text-emerald-400 font-mono">5,000 FCFA / mois / chauffeur</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Partenaires Entreprises</span>
          <span className="text-2xl font-black text-[#D4AF37] font-mono block">38 partenaires</span>
          <span className="text-[10px] text-gray-400 font-mono">Assurances & Logistique</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Volume Mensuel Évalué</span>
          <span className="text-2xl font-black text-emerald-400 font-mono block">7.1M FCFA</span>
          <span className="text-[10px] text-emerald-400 font-mono">Devise officielle XOF</span>
        </div>
      </div>

      {/* Local Mobile Money Gateway Readiness */}
      <div className="p-5 rounded-3xl bg-[#121212] border border-[#D4AF37]/30 space-y-4 shadow-xl">
        <div className="border-b border-gray-800 pb-3">
          <h3 className="text-sm font-black text-white font-serif flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#D4AF37]" />
            <span>Passerelles de Paiement Mobile Money & Partenaires locaux</span>
          </h3>
          <p className="text-[11px] text-gray-400">
            État des intégrations financières en zone UEMOA (XOF) et CEMAC.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { name: 'Wave Money', status: 'En attente API Live', active: false, color: 'text-emerald-400 bg-emerald-950/20 border-emerald-500/30' },
            { name: 'Orange Money', status: 'Prêt (Sandbox)', active: true, color: 'text-orange-400 bg-orange-950/20 border-orange-500/30' },
            { name: 'MTN MoMo', status: 'Prêt (Sandbox)', active: true, color: 'text-yellow-400 bg-yellow-950/20 border-yellow-500/30' },
            { name: 'Moov Money', status: 'En attente', active: false, color: 'text-gray-400 bg-gray-800/20 border-gray-500/30' }
          ].map((gw, idx) => (
            <div key={idx} className={`p-4 rounded-2xl border ${gw.color} space-y-2`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-white">{gw.name}</span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${gw.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                  {gw.active ? '● Actif' : '○ Bientôt'}
                </span>
              </div>
              <p className="text-[10px] text-gray-300 font-mono">Statut : {gw.status}</p>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
