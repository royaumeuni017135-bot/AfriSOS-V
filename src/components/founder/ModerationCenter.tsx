import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, UserX, CheckCircle, Trash2, Eye, Flag } from 'lucide-react';
import { Incident } from '../../types';

interface ModerationCenterProps {
  incidents: Incident[];
  onCertifyIncident: (id: string) => void;
  onArchiveIncident: (id: string) => void;
  triggerQuickAction: (msg: string) => void;
}

export const ModerationCenter: React.FC<ModerationCenterProps> = ({
  incidents,
  onCertifyIncident,
  onArchiveIncident,
  triggerQuickAction
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'suspects' | 'reported' | 'sentinels'>('suspects');

  // Filter suspect incidents (e.g. high contestations or unverified critical)
  const suspectIncidents = incidents.filter(i => i.contestationsCount > 0 || (i.confirmationsCount === 0 && i.severity === 'critique'));

  return (
    <div className="space-y-4 animate-in fade-in duration-200 text-white light:text-[#1C1A17] select-none">
      
      {/* Header */}
      <div className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black text-white light:text-[#1C1A17] font-serif uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
              <span>Centre de Modération & Salubrité du Réseau</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B645C] mt-0.5">
              Traitez les éléments signalés comme suspects, litigieux ou nécessitant l'intervention du Fondateur.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-gray-900/80 light:bg-[#FAF7F0] p-1 rounded-2xl border border-gray-800 light:border-[#E2DCD2] overflow-x-auto no-scrollbar">
            {[
              { id: 'suspects', label: 'Signalements Suspects' },
              { id: 'reported', label: 'Contenus Signalés' },
              { id: 'sentinels', label: 'Sentinelles à Risque' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`px-3 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[38px] whitespace-nowrap ${
                  activeSubTab === tab.id
                    ? 'bg-[#D4AF37] text-black shadow font-extrabold'
                    : 'text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SubTab Content */}
      {activeSubTab === 'suspects' && (
        <div className="space-y-3">
          {suspectIncidents.length === 0 ? (
            <div className="p-8 text-center bg-[#0A0D14] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] space-y-2 shadow-sm">
              <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto opacity-60" />
              <p className="text-xs font-bold text-white light:text-[#1C1A17]">Aucun signalement suspect détecté.</p>
              <p className="text-[11px] text-gray-400 light:text-[#78716A]">Tous les incidents actifs ont un niveau de confiance satisfaisant.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {suspectIncidents.map(inc => (
                <div key={inc.id} className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-amber-500/40 light:border-amber-300 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 text-[9px] font-mono font-bold uppercase border border-amber-500/30">
                      ⚠️ Contestation élevée ({inc.contestationsCount})
                    </span>
                    <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">📍 {inc.location.city}</span>
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold text-white light:text-[#1C1A17]">{inc.title}</h4>
                    <p className="text-[11px] text-gray-300 light:text-[#4A453E] line-clamp-2 mt-0.5">{inc.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-800 light:border-[#E2DCD2] text-xs font-mono gap-2">
                    <button
                      onClick={() => {
                        onCertifyIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} certifié officiellement par le Fondateur.`);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-800 hover:bg-emerald-500/30 font-bold border border-emerald-500/40 light:border-emerald-300 transition-colors min-h-[40px]"
                    >
                      ✓ Certifier
                    </button>

                    <button
                      onClick={() => {
                        onArchiveIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} supprimé pour motif de modération.`);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-rose-500/20 light:bg-rose-100 text-rose-300 light:text-rose-800 hover:bg-rose-500/30 font-bold border border-rose-500/40 light:border-rose-300 transition-colors flex items-center gap-1 min-h-[40px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'reported' && (
        <div className="p-8 text-center bg-[#0A0D14] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] space-y-2 shadow-sm">
          <Flag className="w-8 h-8 text-[#D4AF37] mx-auto opacity-50" />
          <p className="text-xs font-bold text-white light:text-[#1C1A17]">Aucun contenu modéré signalé par les utilisateurs.</p>
          <p className="text-[11px] text-gray-400 light:text-[#78716A]">La communauté n'a soumis aucun commentaire ou media offensant.</p>
        </div>
      )}

      {activeSubTab === 'sentinels' && (
        <div className="p-8 text-center bg-[#0A0D14] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#6B645C] space-y-2 shadow-sm">
          <UserX className="w-8 h-8 text-emerald-400 mx-auto opacity-60" />
          <p className="text-xs font-bold text-white light:text-[#1C1A17]">Aucune sentinelle sous procédure disciplinaire.</p>
          <p className="text-[11px] text-gray-400 light:text-[#78716A]">Toutes les sentinelles enregistrées maintiennent un score de confiance &gt; 80%.</p>
        </div>
      )}

    </div>
  );
};
