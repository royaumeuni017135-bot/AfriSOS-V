import React from 'react';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { ShieldAlert, Bell, CheckCircle2, AlertTriangle, Database } from 'lucide-react';

export const NotificationsDiagnostic: React.FC = () => {
  const { counts, totalPendingCount } = useFounderPendingCounts();

  const categories = [
    { key: 'finance', label: 'Recharges Wallet (Finance)', count: counts.finance, docs: counts.financeDocs },
    { key: 'sentinels', label: 'Candidatures Sentinelles', count: counts.sentinels, docs: counts.sentinelsDocs },
    { key: 'moderation', label: 'Publications signalées (Modération)', count: counts.moderation, docs: counts.moderationDocs },
    { key: 'emergency', label: 'Incidents critiques actifs (Urgences)', count: counts.emergency, docs: counts.emergencyDocs },
    { key: 'services', label: 'Dépannages & Services', count: counts.services, docs: counts.servicesDocs },
    { key: 'feedback', label: 'Retours utilisateurs / Feedback', count: counts.feedback, docs: counts.feedbackDocs },
    { key: 'business', label: 'Abonnements Bêta', count: counts.business, docs: counts.businessDocs },
  ];

  const founderHeaderBadgeTotal = counts.total;
  const leftDrawerBadgeTotal = totalPendingCount;
  const founderModulesBadgeTotal = counts.total;

  const allTotalsMatch = founderHeaderBadgeTotal === leftDrawerBadgeTotal && leftDrawerBadgeTotal === founderModulesBadgeTotal;

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* En-tête du Diagnostic */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <ShieldAlert className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  AUDIT & CONTRÔLE SOUVERAIN
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  LECTURE SEULE
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Diagnostic des Notifications & Compteurs
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-3 py-1.5 rounded-2xl border font-mono text-xs font-bold flex items-center gap-1.5 shadow-sm ${
              allTotalsMatch 
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-400'
            }`}>
              <span className={`w-2 h-2 rounded-full ${allTotalsMatch ? 'bg-emerald-500' : 'bg-red-500'} animate-pulse`} />
              <span>{allTotalsMatch ? 'Cohérence Totaux Badge : 100% OK' : 'Alerte Discordance Totaux'}</span>
            </span>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        {/* Comparaison des totaux badge par composant */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/55 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-400">FounderHeader Total:</span>
            <span className="text-sm font-mono font-black text-[#D4AF37] px-2.5 py-0.5 rounded-lg bg-amber-500/10">
              {founderHeaderBadgeTotal}
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/55 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-400">LeftDrawer Total:</span>
            <span className="text-sm font-mono font-black text-[#D4AF37] px-2.5 py-0.5 rounded-lg bg-amber-500/10">
              {leftDrawerBadgeTotal}
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/55 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-400">FounderModules Total:</span>
            <span className="text-sm font-mono font-black text-[#D4AF37] px-2.5 py-0.5 rounded-lg bg-amber-500/10">
              {founderModulesBadgeTotal}
            </span>
          </div>
        </div>
      </div>

      {/* Détail par catégorie */}
      <div className="space-y-4">
        <h3 className="text-sm font-black font-serif uppercase tracking-wider text-[#171513] dark:text-white px-1">
          Détail Analytique des 7 Catégories & Documents Comptés
        </h3>

        {categories.map((cat) => {
          const badgeCount = cat.count;
          const moduleListCount = cat.docs.length;
          const isMatch = badgeCount === moduleListCount;

          return (
            <div key={cat.key} className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
                  <h4 className="text-sm font-black font-serif uppercase text-[#171513] dark:text-white">
                    {cat.label}
                  </h4>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-mono font-bold">
                    Badge: {badgeCount}
                  </span>
                  <span className={`px-2.5 py-1 rounded-xl border text-xs font-mono font-bold ${
                    isMatch 
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400' 
                      : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400'
                  }`}>
                    Module Liste: {moduleListCount} {isMatch ? '✓ (Conforme)' : '✗ (Différence)'}
                  </span>
                </div>
              </div>

              {!isMatch && (
                <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono font-bold">
                  ⚠️ Discordance détectée entre le compteur badge et la liste du module.
                </div>
              )}

              {cat.docs.length === 0 ? (
                <p className="text-xs text-[#6B6661] dark:text-gray-400 italic py-2">
                  Aucun document en attente dans cette catégorie.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 uppercase text-[10px]">
                        <th className="py-2 px-3">ID Document</th>
                        <th className="py-2 px-3">Statut</th>
                        <th className="py-2 px-3">Date Création</th>
                        <th className="py-2 px-3">Utilisateur (Fin)</th>
                        <th className="py-2 px-3">Raison du Comptage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0D5]/60 dark:divide-gray-800/60">
                      {cat.docs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#FAF7F0] dark:hover:bg-white/5 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-[#171513] dark:text-white truncate max-w-[140px]" title={doc.id}>
                            {doc.id}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              {doc.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[#6B6661] dark:text-gray-400 text-[11px]">
                            {doc.createdAt}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#A98720] dark:text-[#D4AF37]">
                            •••{doc.userIdTail}
                          </td>
                          <td className="py-2.5 px-3 text-[#6B6661] dark:text-gray-400 text-[11px] italic">
                            {doc.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
};
