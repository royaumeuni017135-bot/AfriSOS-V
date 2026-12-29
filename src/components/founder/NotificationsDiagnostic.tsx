import React, { useState } from 'react';
import { useFounderPendingCounts, PendingDocInfo } from '../../hooks/useFounderPendingCounts';
import { ShieldAlert, Bell, CheckCircle2, AlertTriangle, Database, Archive, ArchiveRestore, Eye, Sparkles } from 'lucide-react';

export const NotificationsDiagnostic: React.FC = () => {
  const { 
    counts, 
    totalPendingCount, 
    rawDocsByCategory, 
    activeDocsByCategory, 
    archivedDocsByCategory,
    notificationState,
    archiveDoc,
    unarchiveDoc 
  } = useFounderPendingCounts();

  const [activeTabPerCat, setActiveTabPerCat] = useState<Record<string, 'pending' | 'archived'>>({});
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const categories = [
    { key: 'finance', label: 'Recharges Boutique (Finance)', count: counts.finance, docs: counts.financeDocs, rawDocs: rawDocsByCategory.finance, activeDocs: activeDocsByCategory.finance, archivedDocs: archivedDocsByCategory.finance },
    { key: 'sentinels', label: 'Candidatures Sentinelles', count: counts.sentinels, docs: counts.sentinelsDocs, rawDocs: rawDocsByCategory.sentinels, activeDocs: activeDocsByCategory.sentinels, archivedDocs: archivedDocsByCategory.sentinels },
    { key: 'moderation', label: 'Publications signalées (Modération)', count: counts.moderation, docs: counts.moderationDocs, rawDocs: rawDocsByCategory.moderation, activeDocs: activeDocsByCategory.moderation, archivedDocs: archivedDocsByCategory.moderation },
    { key: 'emergency', label: 'Incidents critiques actifs (Urgences)', count: counts.emergency, docs: counts.emergencyDocs, rawDocs: rawDocsByCategory.emergency, activeDocs: activeDocsByCategory.emergency, archivedDocs: archivedDocsByCategory.emergency },
    { key: 'services', label: 'Dépannages & Services', count: counts.services, docs: counts.servicesDocs, rawDocs: rawDocsByCategory.services, activeDocs: activeDocsByCategory.services, archivedDocs: archivedDocsByCategory.services },
    { key: 'feedback', label: 'Retours utilisateurs / Feedback', count: counts.feedback, docs: counts.feedbackDocs, rawDocs: rawDocsByCategory.feedback, activeDocs: activeDocsByCategory.feedback, archivedDocs: archivedDocsByCategory.feedback },
    { key: 'business', label: 'Abonnements Bêta', count: counts.business, docs: counts.businessDocs, rawDocs: rawDocsByCategory.business, activeDocs: activeDocsByCategory.business, archivedDocs: archivedDocsByCategory.business },
  ];

  const founderHeaderBadgeTotal = counts.total;
  const leftDrawerBadgeTotal = totalPendingCount;
  const founderModulesBadgeTotal = counts.total;

  const allTotalsMatch = founderHeaderBadgeTotal === leftDrawerBadgeTotal && leftDrawerBadgeTotal === founderModulesBadgeTotal;

  const handleArchive = async (docId: string) => {
    setActionLoadingId(docId);
    try {
      await archiveDoc(docId);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUnarchive = async (docId: string) => {
    setActionLoadingId(docId);
    try {
      await unarchiveDoc(docId);
    } finally {
      setActionLoadingId(null);
    }
  };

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
                  AUDIT & DIAGNOSTIC NOTIFICATIONS
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  SOURCE UNIQUE & ARCHIVAGE SOUVERAIN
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
              <span>{allTotalsMatch ? 'Cohérence Totaux Badge : 100% OK' : 'Discordance Totaux Détectée'}</span>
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
          Détail Analytique des 7 Catégories (Badges, Vus & Archivés)
        </h3>

        {categories.map((cat) => {
          const badgeCount = cat.count;
          const activeDocsCount = cat.activeDocs.length;
          const archivedDocsCount = cat.archivedDocs.length;
          const subTab = activeTabPerCat[cat.key] || 'pending';

          // Un document est considéré "orphelin" s'il est compté dans le badge mais absent de la liste active du module
          const isSeen = (docId: string) => Boolean(notificationState.seen?.[cat.key]?.[docId]);
          const isArchived = (docId: string) => Boolean(notificationState.archived?.[docId]);

          return (
            <div key={cat.key} className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
                  <h4 className="text-sm font-black font-serif uppercase text-[#171513] dark:text-white">
                    {cat.label}
                  </h4>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-mono font-bold">
                    Badge non-vu : {badgeCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-400 text-xs font-mono font-bold">
                    Total actif : {activeDocsCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-gray-500/10 border border-gray-500/30 text-gray-600 dark:text-gray-400 text-xs font-mono font-bold">
                    Archivés : {archivedDocsCount}
                  </span>
                </div>
              </div>

              {/* Sélecteur de sous-vue : En attente / Archivés */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTabPerCat(prev => ({ ...prev, [cat.key]: 'pending' }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all ${
                    subTab === 'pending'
                      ? 'bg-[#D4AF37] text-black shadow-xs'
                      : 'bg-black/5 dark:bg-white/5 text-gray-500 hover:text-black dark:hover:text-white'
                  }`}
                >
                  Documents en cours ({cat.activeDocs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTabPerCat(prev => ({ ...prev, [cat.key]: 'archived' }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all ${
                    subTab === 'archived'
                      ? 'bg-[#D4AF37] text-black shadow-xs'
                      : 'bg-black/5 dark:bg-white/5 text-gray-500 hover:text-black dark:hover:text-white'
                  }`}
                >
                  Documents archivés ({cat.archivedDocs.length})
                </button>
              </div>

              {subTab === 'pending' ? (
                cat.activeDocs.length === 0 ? (
                  <p className="text-xs text-[#6B6661] dark:text-gray-400 italic py-2">
                    Aucun document actif dans cette catégorie.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 uppercase text-[10px]">
                          <th className="py-2 px-3">ID Document</th>
                          <th className="py-2 px-3">Statut Base</th>
                          <th className="py-2 px-3">État Fondateur</th>
                          <th className="py-2 px-3">Date Création</th>
                          <th className="py-2 px-3">Utilisateur (Fin)</th>
                          <th className="py-2 px-3 text-right">Action Souveraine</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0D5]/60 dark:divide-gray-800/60">
                        {cat.activeDocs.map((doc) => {
                          const seen = isSeen(doc.id);
                          return (
                            <tr key={doc.id} className="hover:bg-[#FAF7F0] dark:hover:bg-white/5 transition-colors">
                              <td className="py-2.5 px-3 font-bold text-[#171513] dark:text-white truncate max-w-[140px]" title={doc.id}>
                                {doc.id}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                  {doc.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  seen 
                                    ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' 
                                    : 'bg-red-500/15 text-red-600 dark:text-red-400 animate-pulse'
                                }`}>
                                  {seen ? 'VU (Badge désactivé)' : 'NON VU (Compte dans badge)'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[#6B6661] dark:text-gray-400 text-[11px]">
                                {doc.createdAt}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-[#A98720] dark:text-[#D4AF37]">
                                •••{doc.userIdTail}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleArchive(doc.id)}
                                  disabled={actionLoadingId === doc.id}
                                  className="px-2.5 py-1 rounded-lg bg-gray-900/10 dark:bg-white/10 hover:bg-[#D4AF37] hover:text-black text-gray-700 dark:text-gray-300 text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                                  title="Archiver ce document (le retire du badge et de la liste active sans supprimer la donnée citoyenne)"
                                >
                                  <Archive className="w-3 h-3" />
                                  <span>{actionLoadingId === doc.id ? 'Archivage...' : 'Archiver'}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                cat.archivedDocs.length === 0 ? (
                  <p className="text-xs text-[#6B6661] dark:text-gray-400 italic py-2">
                    Aucun document archivé dans cette catégorie.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 uppercase text-[10px]">
                          <th className="py-2 px-3">ID Document</th>
                          <th className="py-2 px-3">Statut</th>
                          <th className="py-2 px-3">Date Archivage</th>
                          <th className="py-2 px-3 text-right">Restauration</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0D5]/60 dark:divide-gray-800/60">
                        {cat.archivedDocs.map((doc) => (
                          <tr key={doc.id} className="hover:bg-[#FAF7F0] dark:hover:bg-white/5 transition-colors opacity-80">
                            <td className="py-2.5 px-3 font-bold text-[#171513] dark:text-white truncate max-w-[140px]" title={doc.id}>
                              {doc.id}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-md bg-gray-500/10 text-gray-600 dark:text-gray-400 text-[10px] font-bold">
                                {doc.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[#6B6661] dark:text-gray-400 text-[11px]">
                              {notificationState.archived[doc.id] || 'Archivé'}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleUnarchive(doc.id)}
                                disabled={actionLoadingId === doc.id}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 hover:text-white text-emerald-600 text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                              >
                                <ArchiveRestore className="w-3 h-3" />
                                <span>{actionLoadingId === doc.id ? 'Restauration...' : 'Désarchiver'}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
};
