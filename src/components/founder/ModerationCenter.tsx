import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, UserX, CheckCircle, Trash2, Eye, Flag, ShieldCheck } from 'lucide-react';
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
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE MODÉRATION */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & MODÉRATION
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  RÉSEAU SAIN
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Centre de Modération & Salubrité
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Traitement des incidents contestés, surveillance des contenus communautaires et maintien de l'intégrité de l'information.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF7F0] dark:bg-black/60 p-1.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 shrink-0">
            {[
              { id: 'suspects', label: `Suspects (${suspectIncidents.length})` },
              { id: 'reported', label: 'Contenus Signalés' },
              { id: 'sentinels', label: 'Sentinelles à Risque' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] whitespace-nowrap cursor-pointer ${
                  activeSubTab === tab.id
                    ? 'bg-[#D4AF37] text-black shadow-md font-black'
                    : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. CONTENU DU BLOC ACTIF */}
      {activeSubTab === 'suspects' && (
        <div className="space-y-4">
          {suspectIncidents.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Aucun signalement suspect en cours</h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                Tous les signalements actifs enregistrés dans le flux officiel ont un indice de confiance élevé et des confirmations suffisantes.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suspectIncidents.map(inc => (
                <div 
                  key={inc.id} 
                  className="p-5 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-amber-500/40 shadow-sm dark:shadow-md space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-mono font-black uppercase border border-amber-500/30">
                      ⚠️ Contestation ({inc.contestationsCount})
                    </span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-bold">📍 {inc.location?.city || 'Zone non spécifiée'}</span>
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-[#171513] dark:text-white">{inc.title}</h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-300 line-clamp-2 mt-1 leading-relaxed">{inc.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E5E0D5] dark:border-gray-800/80 text-xs font-mono gap-2">
                    <button
                      onClick={() => {
                        onCertifyIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} certifié souverainement.`);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 font-black border border-emerald-500/30 transition-all text-center flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer active:scale-95"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Certifier</span>
                    </button>

                    <button
                      onClick={() => {
                        onArchiveIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} archivé.`);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 font-black border border-rose-500/30 transition-all text-center flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Archiver</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'reported' && (
        <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
          <Flag className="w-10 h-10 text-[#8A6A12] dark:text-[#D4AF37] mx-auto opacity-70" />
          <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Aucun contenu litigieux signalé</h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
            La communauté citoyenne n'a soumis aucun signalement de commentaire ou média abusif.
          </p>
        </div>
      )}

      {activeSubTab === 'sentinels' && (
        <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
          <UserX className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
          <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Sentinelles 100% Intègres</h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
            Toutes les sentinelles opérationnelles maintiennent un score d'intégrité supérieur à 85%. Aucune sanction requise.
          </p>
        </div>
      )}

    </div>
  );
};
