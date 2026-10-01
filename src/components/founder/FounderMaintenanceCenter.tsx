import React, { useState, useMemo } from 'react';
import { 
  Wrench, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Power, 
  ChevronRight, 
  Search, 
  RefreshCw,
  Lock,
  Unlock,
  Sliders,
  Info,
  Clock,
  Check,
  X,
  Sparkles,
  Ban,
  Eye,
  EyeOff
} from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { SystemModuleConfig, ModuleStatus } from '../../types/moduleRegistry';

export const FounderMaintenanceCenter: React.FC = () => {
  const { 
    modulesList, 
    updateModule, 
    setModuleStatus, 
    resetModule, 
    resetAllModules, 
    getChildModules,
    stats 
  } = useModuleRegistry();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedModuleForModal, setSelectedModuleForModal] = useState<SystemModuleConfig | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter root parent modules
  const parentModules = useMemo(() => {
    return modulesList.filter(m => {
      const isParent = !m.parentId && !m.isSubFeature;
      const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (m.description && m.description.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const children = getChildModules(m.id);
      const hasMatchingChild = children.some(c => 
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) || c.id.toLowerCase().includes(searchQuery.toLowerCase())
      );

      const matchesStatus = statusFilter === 'ALL' || m.status === statusFilter || children.some(c => c.status === statusFilter);

      return (isParent && (matchesSearch || hasMatchingChild) && matchesStatus);
    });
  }, [modulesList, searchQuery, statusFilter, getChildModules]);

  const handleToggleMaintenance = async (mod: SystemModuleConfig) => {
    try {
      setUpdatingId(mod.id);
      const newStatus: ModuleStatus = mod.status === 'MAINTENANCE' ? 'ACTIVE' : 'MAINTENANCE';
      await setModuleStatus(mod.id, newStatus);
      setSuccessMsg(`Module "${mod.name}" basculé en statut : ${newStatus}`);
      setTimeout(() => setSuccessMsg(null), 3000);
      if (selectedModuleForModal && selectedModuleForModal.id === mod.id) {
        setSelectedModuleForModal({ ...selectedModuleForModal, status: newStatus });
      }
    } catch (err) {
      console.error('Failed to toggle maintenance status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = async (modId: string, newStatus: ModuleStatus) => {
    try {
      setUpdatingId(modId);
      await setModuleStatus(modId, newStatus);
      setSuccessMsg(`Statut mis à jour avec succès pour ${modId} -> ${newStatus}`);
      setTimeout(() => setSuccessMsg(null), 3000);
      if (selectedModuleForModal && selectedModuleForModal.id === modId) {
        setSelectedModuleForModal({ ...selectedModuleForModal, status: newStatus });
      }
    } catch (err) {
      console.error('Failed to change status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="w-full space-y-6 transition-colors text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE MAINTENANCE */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Wrench className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  GOUVERNANCE & DÉPLOIEMENT
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  SOURCE UNIQUE DE VÉRITÉ
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre de Maintenance des Modules
              </h2>
            </div>
          </div>

          {/* STATS QUICK BADGES */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3.5 py-2 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-center shadow-xs">
              <div className="text-[9px] font-mono text-[#8C867E] dark:text-gray-400 uppercase">Actifs</div>
              <div className="text-sm font-black font-mono text-emerald-600 dark:text-green-400">{stats.active}</div>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-center shadow-xs">
              <div className="text-[9px] font-mono text-[#8C867E] dark:text-gray-400 uppercase">Maintenance</div>
              <div className="text-sm font-black font-mono text-amber-600 dark:text-amber-400">{stats.maintenance}</div>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-center shadow-xs">
              <div className="text-[9px] font-mono text-[#8C867E] dark:text-gray-400 uppercase">Total</div>
              <div className="text-sm font-black font-mono text-[#171513] dark:text-white">{stats.total}</div>
            </div>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Basculez instantanément les modules et sous-modules en mode maintenance (inaccessibles aux citoyens, avec conservation de l'accès souverain pour le Fondateur).
        </p>
      </div>

      {/* SUCCESS NOTIFICATION */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-mono font-bold flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* SEARCH & FILTERS BAR */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-[#080B12] border border-[#E5E0D5] dark:border-gray-800 p-3.5 rounded-2xl shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un module ou sous-module..."
            className="w-full bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 rounded-xl pl-9 pr-3 py-2 text-xs text-[#171513] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'ACTIVE', 'MAINTENANCE', 'COMING_SOON', 'INACTIVE', 'HIDDEN'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#D4AF37] text-black shadow-md font-black'
                  : 'bg-[#FAF7F0] dark:bg-black/40 text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
              }`}
            >
              {st === 'ALL' ? 'Tous les statuts' : st}
            </button>
          ))}
        </div>
      </div>

      {/* FIXED LIST OF MODULES (COMPACT CARDS, NO INLINE ELONGATION) */}
      <div className="space-y-3">
        {parentModules.length === 0 ? (
          <div className="p-12 text-center bg-white dark:bg-[#080B12] border border-[#E5E0D5] dark:border-gray-800 rounded-3xl">
            <Wrench className="w-10 h-10 text-gray-400 dark:text-gray-600 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-[#171513] dark:text-gray-300">Aucun module trouvé</h3>
            <p className="text-xs text-[#57524D] dark:text-gray-500 mt-1">Essayez de modifier vos filtres ou votre recherche.</p>
          </div>
        ) : (
          parentModules.map((mod) => {
            const children = getChildModules(mod.id);
            const isMaintenance = mod.status === 'MAINTENANCE';
            const isUpdating = updatingId === mod.id;

            let badgeStyle = 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30';
            if (mod.status === 'MAINTENANCE') badgeStyle = 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/40 animate-pulse';
            if (mod.status === 'INACTIVE') badgeStyle = 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30';
            if (mod.status === 'COMING_SOON') badgeStyle = 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/40';
            if (mod.status === 'HIDDEN') badgeStyle = 'bg-gray-200 dark:bg-gray-700/40 text-[#57524D] dark:text-gray-300 border-gray-300 dark:border-gray-600';

            return (
              <div 
                key={mod.id}
                className={`bg-white dark:bg-[#080B12] border rounded-2xl transition-all shadow-xs hover:border-[#D4AF37]/40 overflow-hidden ${
                  isMaintenance 
                    ? 'border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/10' 
                    : 'border-[#E5E0D5] dark:border-gray-800'
                }`}
              >
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div 
                    onClick={() => setSelectedModuleForModal(mod)}
                    className="flex items-start gap-3.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${
                      isMaintenance 
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-600 dark:text-amber-400' 
                        : 'bg-[#FAF7F0] dark:bg-gray-900 border-[#E5E0D5] dark:border-gray-800 text-[#8A6A12] dark:text-[#D4AF37]'
                    }`}>
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                        <h3 className="text-sm sm:text-base font-black font-serif text-[#171513] dark:text-white hover:text-[#D4AF37] transition-colors leading-normal break-words">
                          {mod.name}
                        </h3>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase border shrink-0 ${badgeStyle}`}>
                            {mod.status}
                          </span>
                          {children.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#FAF7F0] dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-700 shrink-0">
                              {children.length} sous-module{children.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 leading-normal">
                        {mod.description || `ID technique : ${mod.id}`}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 border-t border-[#E5E0D5]/50 dark:border-gray-800/50 pt-3 sm:pt-0 sm:border-0 justify-between sm:justify-start">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleToggleMaintenance(mod)}
                      className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-mono font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 min-h-[44px] ${
                        isMaintenance
                          ? 'bg-green-600 hover:bg-green-500 text-white shadow-xs'
                          : 'bg-amber-500 hover:bg-amber-400 text-black shadow-xs'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{isMaintenance ? 'Remettre Actif' : 'Mettre en Maintenance'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedModuleForModal(mod)}
                      className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-gray-300 hover:text-[#D4AF37] hover:border-[#D4AF37] transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                      title="Configurer dans la pop-up modale"
                    >
                      <ChevronRight className="w-4 h-4 text-[#D4AF37]" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* POP-UP MODAL OVERLAY FOR MODULE MAINTENANCE DETAILS & SUB-MODULES */}
      {selectedModuleForModal && (() => {
        const mod = selectedModuleForModal;
        const children = getChildModules(mod.id);
        const isMaintenance = mod.status === 'MAINTENANCE';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div 
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0A0D18] border-2 border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl space-y-5 text-[#171513] dark:text-white animate-in zoom-in-95 duration-200"
              role="dialog"
              aria-modal="true"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#E5E0D5] dark:border-gray-800 pb-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                      {mod.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase border ${
                      mod.status === 'ACTIVE' ? 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30' :
                      mod.status === 'MAINTENANCE' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/40' :
                      'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
                    }`}>
                      {mod.status}
                    </span>
                  </div>
                  <h3 className="text-lg font-black font-serif text-[#171513] dark:text-white truncate">
                    {mod.name}
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed">
                    {mod.description || `ID technique : ${mod.id}`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedModuleForModal(null)}
                  className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-white/5 text-gray-400 hover:text-[#171513] dark:hover:text-white shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick toggle maintenance button */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-[#171513] dark:text-white block">État Rapide de Maintenance</span>
                  <span className="text-[11px] text-[#57524D] dark:text-gray-400">
                    {isMaintenance ? 'Actuellement indisponible pour les citoyens' : 'Module actif et opérationnel'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleMaintenance(mod)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-mono font-black flex items-center gap-2 transition-all cursor-pointer ${
                    isMaintenance
                      ? 'bg-green-600 hover:bg-green-500 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-black'
                  }`}
                >
                  <Power className="w-4 h-4" />
                  <span>{isMaintenance ? 'Rétablir en Mode Actif' : 'Basculer en Maintenance'}</span>
                </button>
              </div>

              {/* Detailed status control & message */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-[#57524D] dark:text-gray-400 font-bold uppercase block">
                    Statut Opérationnel Précis
                  </label>
                  <select
                    value={mod.status}
                    onChange={(e) => handleStatusChange(mod.id, e.target.value as ModuleStatus)}
                    className="w-full bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-mono text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="ACTIVE">🟢 ACTIF (Opérationnel)</option>
                    <option value="MAINTENANCE">🔧 EN MAINTENANCE (Bloqué citoyens)</option>
                    <option value="COMING_SOON">⏳ BIENTÔT DISPONIBLE</option>
                    <option value="INACTIVE">🔴 DÉSACTIVÉ</option>
                    <option value="HIDDEN">🕶️ MASQUÉ</option>
                    <option value="ERROR">⚠️ ERREUR TECHNIQUE</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-[#57524D] dark:text-gray-400 font-bold uppercase block">
                    Message de Maintenance
                  </label>
                  <input
                    type="text"
                    defaultValue={mod.maintenanceMessage || 'Nos équipes effectuent une mise à niveau pour améliorer la fiabilité.'}
                    onBlur={(e) => updateModule(mod.id, { maintenanceMessage: e.target.value })}
                    className="w-full bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-mono text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#D4AF37]"
                    placeholder="Message personnalisé affiché aux citoyens..."
                  />
                </div>
              </div>

              {/* Submodules list */}
              {children.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-[#E5E0D5] dark:border-gray-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37]">
                      Sous-modules associés ({children.length})
                    </span>
                    <span className="text-[10px] text-gray-400 font-mono">Contrôle granulaire</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1">
                    {children.map((sub) => {
                      const subIsMaintenance = sub.status === 'MAINTENANCE';
                      return (
                        <div 
                          key={sub.id}
                          className="flex items-center justify-between p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${subIsMaintenance ? 'bg-amber-500 animate-pulse' : sub.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-[#171513] dark:text-white truncate block">
                                {sub.name}
                              </span>
                              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                                {sub.id} • {sub.status}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleMaintenance(sub)}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-black flex items-center gap-1 transition-all cursor-pointer ${
                              subIsMaintenance
                                ? 'bg-green-600 text-white'
                                : 'bg-amber-500 text-black'
                            }`}
                          >
                            <Wrench className="w-3 h-3" />
                            <span>{subIsMaintenance ? 'Activer' : 'Maintenance'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Close action */}
              <div className="pt-3 border-t border-[#E5E0D5] dark:border-gray-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedModuleForModal(null)}
                  className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-mono font-black text-xs hover:bg-amber-400 transition-colors cursor-pointer shadow-md"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
