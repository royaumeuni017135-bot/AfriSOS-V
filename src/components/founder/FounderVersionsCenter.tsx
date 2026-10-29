import React, { useState, useEffect } from 'react';
import { 
  Tag, 
  PlusCircle, 
  History, 
  AlertTriangle, 
  CheckCircle2, 
  Save, 
  X, 
  Clock, 
  Layers, 
  Server, 
  Smartphone, 
  Cpu, 
  Sparkles, 
  Map, 
  ShieldCheck, 
  CreditCard,
  Crown,
  ChevronRight,
  Info
} from 'lucide-react';
import { 
  AppVersionService, 
  isValidSemver, 
  getDeployedCodeVersion 
} from '../../services/appVersionService';
import { 
  ComponentVersionInfo, 
  VersionHistoryEntry, 
  INITIAL_COMPONENT_VERSIONS,
  APP_VERSION,
  FOUNDER_VERSION,
  SERVER_VERSION
} from '../../config/appVersion';
import { useAuth } from '../../context/AuthContext';
import { useAppVersion } from '../../hooks/useAppVersion';

export const FounderVersionsCenter: React.FC = () => {
  const { firebaseUser, user } = useAuth();
  const founderEmail = (firebaseUser?.email || user?.email || 'SUPREME_FOUNDER').toLowerCase().trim();
  const appVersionState = useAppVersion();

  const [registry, setRegistry] = useState<Record<string, ComponentVersionInfo>>({ ...INITIAL_COMPONENT_VERSIONS });
  const [selectedCompForPublish, setSelectedCompForPublish] = useState<ComponentVersionInfo | null>(null);
  const [newVersionInput, setNewVersionInput] = useState('');
  const [newNotesInput, setNewNotesInput] = useState('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // History modal state
  const [selectedCompForHistory, setSelectedCompForHistory] = useState<ComponentVersionInfo | null>(null);
  const [historyList, setHistoryList] = useState<VersionHistoryEntry[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Feedback toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    // Seed initial registry documents in Firestore if empty
    AppVersionService.seedInitialRegistryIfEmpty();

    // Subscribe to real-time updates of all components
    const unsub = AppVersionService.subscribeRegistry((data) => {
      setRegistry(data);
    });

    return () => unsub();
  }, []);

  // Subscribe to history when a component is selected for history inspection
  useEffect(() => {
    if (!selectedCompForHistory) {
      setHistoryList([]);
      return;
    }

    setIsLoadingHistory(true);
    const unsub = AppVersionService.subscribeComponentHistory(selectedCompForHistory.id, (list) => {
      setHistoryList(list);
      setIsLoadingHistory(false);
    });

    return () => unsub();
  }, [selectedCompForHistory]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleOpenPublishModal = (comp: ComponentVersionInfo) => {
    setSelectedCompForPublish(comp);
    setNewVersionInput(comp.version);
    setNewNotesInput('');
    setPublishError(null);
  };

  const handleExecutePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompForPublish) return;

    const trimmedVer = newVersionInput.trim();
    const trimmedNotes = newNotesInput.trim();

    if (!trimmedVer) {
      setPublishError('Le numéro de version est requis.');
      return;
    }

    if (!trimmedNotes) {
      setPublishError('Les notes de version (changelog) sont obligatoires.');
      return;
    }

    // Validation SemVer pour les composants de code
    if (selectedCompForPublish.type === 'DEPLOYED_CODE' && !isValidSemver(trimmedVer)) {
      setPublishError('Format SemVer invalide. Exemple requis : 0.9.1 ou 1.0.0 (MAJOR.MINOR.PATCH).');
      return;
    }

    setIsPublishing(true);
    setPublishError(null);

    const result = await AppVersionService.publishVersion({
      componentId: selectedCompForPublish.id,
      name: selectedCompForPublish.name,
      version: trimmedVer,
      notes: trimmedNotes,
      founderEmail
    });

    setIsPublishing(false);

    if (result.success) {
      showToast(`Version ${trimmedVer} publiée pour ${selectedCompForPublish.name} !`, 'success');
      setSelectedCompForPublish(null);
    } else {
      setPublishError(result.error || 'Erreur lors de la publication.');
    }
  };

  const getComponentIcon = (id: string) => {
    switch (id) {
      case 'APP': return Smartphone;
      case 'FOUNDER': return Crown;
      case 'SERVER': return Server;
      case 'RAPHAEL_ENGINE': return Cpu;
      case 'INTELLIGENCE_ENGINE': return Sparkles;
      case 'TERRITORY_DATA': return Map;
      case 'FIRESTORE_RULES': return ShieldCheck;
      case 'PRICING_CATALOG': return CreditCard;
      default: return Layers;
    }
  };

  const componentsArray = Object.values(registry).map((comp) => {
    if (comp.id === 'APP' && appVersionState.isOverridden) {
      return {
        ...comp,
        version: appVersionState.version,
        notes: appVersionState.notes || comp.notes
      };
    }
    return comp;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      
      {/* Toast Feedback */}
      {toast && (
        <div className={`fixed top-4 right-4 left-4 z-50 p-3.5 rounded-2xl border shadow-2xl flex items-center justify-between gap-3 text-xs font-bold max-w-md mx-auto ${
          toast.type === 'success' 
            ? 'bg-emerald-950/95 border-emerald-500 text-emerald-200' 
            : 'bg-rose-950/95 border-rose-500 text-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="p-1 hover:opacity-80">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Header */}
      <div className="p-5 rounded-3xl bg-gradient-to-b from-[#141006] via-[#0D0A04] to-[#0A0D18] light:from-[#FFFDF7] light:to-[#FAF7F0] border border-[#D4AF37]/40 shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
                <Tag className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-mono font-black uppercase text-[#D4AF37] tracking-wider">
                Registre Central des Versions Logicielles
              </span>
            </div>
            <h2 className="text-lg font-black font-serif text-[#171513] dark:text-white">
              Gouvernance des Composants & Publications
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed max-w-3xl">
              Source unique de traçabilité pour les 8 composants majeurs d'AfriSOS. Chaque publication enregistre un instantané certifié dans le registre Firestore <code className="font-mono text-[#D4AF37]">appVersionRegistry</code> et synchronise le document public <code className="font-mono text-[#D4AF37]">publicConfig/appVersion</code> pour mise à jour instantanée de l'application citoyenne.
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
            <span className="text-[10px] font-mono text-gray-400 uppercase">
              {appVersionState.isOverridden ? 'Version Active (Gouvernance) :' : 'Version Code Citoyen :'}
            </span>
            <span className="px-3 py-1 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] font-mono font-black text-sm">
              {appVersionState.displayVersion} {appVersionState.isOverridden ? '(Actif)' : '(Bêta)'}
            </span>
          </div>
        </div>

        {/* Note de souveraineté */}
        <div className="p-3 rounded-2xl bg-black/40 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-start gap-2.5 text-xs text-gray-300 light:text-[#57524D]">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <p className="leading-relaxed text-[11px]">
            <strong>Source Unique de Vérité :</strong> L'application citoyenne écoute en temps réel le document Firestore <code className="font-mono text-[#D4AF37]">publicConfig/appVersion</code> (règle 603-608 : lecture publique, écriture réservée au Fondateur). Vous pouvez publier la version <code className="font-mono font-bold text-[#D4AF37]">1.0.0</code> directement ci-dessous : elle s'appliquera immédiatement sur tous les écrans sans modifier le code à la main, et un bandeau d'actualisation apparaîtra pour les utilisateurs.
          </p>
        </div>
      </div>

      {/* Components List / Table */}
      <div className="space-y-3">
        <h3 className="text-xs font-mono font-extrabold uppercase text-[#D4AF37] flex items-center gap-1.5 px-1">
          <Layers className="w-4 h-4" />
          <span>Composants Système Surveillés ({componentsArray.length})</span>
        </h3>

        <div className="grid grid-cols-1 gap-3">
          {componentsArray.map((comp) => {
            const Icon = getComponentIcon(comp.id);
            const deployedVersion = getDeployedCodeVersion(comp.id);
            const hasMismatch = deployedVersion !== null && deployedVersion !== comp.version;
            const formattedDate = comp.releasedAt ? new Date(comp.releasedAt).toLocaleDateString('fr-FR', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            }) : 'Initiale';

            return (
              <div 
                key={comp.id}
                className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all space-y-3 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 shrink-0 mt-0.5">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-sm text-[#171513] dark:text-white">
                          {comp.name}
                        </h4>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase tracking-wider ${
                          comp.type === 'DEPLOYED_CODE' 
                            ? 'bg-blue-500/10 text-blue-400 border border-blue-500/25'
                            : comp.type === 'DYNAMIC_ENGINE'
                            ? 'bg-purple-500/10 text-purple-400 border border-purple-500/25'
                            : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                        }`}>
                          {comp.type === 'DEPLOYED_CODE' ? 'Code Déployé' : comp.type === 'DYNAMIC_ENGINE' ? 'Moteur IA' : 'Spécification / Données'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
                        {comp.description}
                      </p>
                      <p className="text-[10px] font-mono text-gray-500">
                        Source : {comp.sourceFile}
                      </p>
                    </div>
                  </div>

                  {/* Version & Action Buttons */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-gray-800/40">
                    <div className="text-left sm:text-right">
                      <div className="flex items-center gap-1.5 sm:justify-end">
                        <span className="text-[10px] font-mono text-gray-400">Registre :</span>
                        <span className="text-sm font-mono font-black text-[#D4AF37]">
                          v{comp.version}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-gray-500 block">
                        Date : {formattedDate}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedCompForHistory(comp)}
                        className="py-1.5 px-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] hover:bg-white/10 text-xs font-mono font-bold text-gray-300 light:text-[#57524D] border border-gray-800 light:border-[#E5E0D5] flex items-center gap-1 min-h-[36px]"
                        title="Consulter l'historique"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Historique</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPublishModal(comp)}
                        className="py-1.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black text-xs font-black font-mono flex items-center gap-1.5 shadow-sm active:scale-95 transition-all min-h-[36px]"
                      >
                        <PlusCircle className="w-3.5 h-3.5 text-black" />
                        <span>Publier</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Mismatch / Sovereignty Notice */}
                {hasMismatch && (
                  <div className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs animate-in fade-in ${
                    comp.id === 'APP' && appVersionState.isOverridden
                      ? 'bg-emerald-950/60 light:bg-emerald-50 border-emerald-500/50 light:border-emerald-300 text-emerald-200 light:text-emerald-900'
                      : 'bg-amber-950/60 light:bg-amber-50 border-amber-500/50 light:border-amber-300 text-amber-200 light:text-amber-900'
                  }`}>
                    {comp.id === 'APP' && appVersionState.isOverridden ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <strong className="block font-bold">
                        {comp.id === 'APP' && appVersionState.isOverridden
                          ? '✨ Version souveraine active (publicConfig/appVersion) :'
                          : '⚠️ Décalage de version détecté :'}
                      </strong>
                      <span>
                        {comp.id === 'APP' && appVersionState.isOverridden ? (
                          <>La version active distribuée en direct à tous les citoyens est <code className="font-mono font-bold text-white bg-black/40 px-1 rounded">v{comp.version}</code> (pilotée en temps réel). La version initiale du bundle de compilation est <code className="font-mono font-bold text-white bg-black/40 px-1 rounded">v{deployedVersion}</code>.</>
                        ) : (
                          <>Le code déployé actif est actuellement en version <code className="font-mono font-bold text-white bg-black/40 px-1 rounded">v{deployedVersion}</code> alors que le registre indique <code className="font-mono font-bold text-white bg-black/40 px-1 rounded">v{comp.version}</code>. Pour que cette nouvelle version soit visible par les utilisateurs dans leurs navigateurs, un redéploiement du code source est nécessaire.</>
                        )}
                      </span>
                    </div>
                  </div>
                )}

                {/* Release Notes */}
                {comp.notes && (
                  <div className="p-2.5 rounded-xl bg-black/30 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5] text-[11px] text-gray-300 light:text-[#57524D] leading-relaxed">
                    <span className="font-bold text-[#D4AF37] mr-1">Changelog :</span>
                    {comp.notes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL : PUBLIER UNE NOUVELLE VERSION                                      */}
      {/* ========================================================================= */}
      {selectedCompForPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <form 
            onSubmit={handleExecutePublish}
            className="w-full max-w-lg bg-[#0C0F17] light:bg-white border-2 border-[#D4AF37] rounded-3xl p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-[#171513] dark:text-white"
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div>
                <span className="text-[10px] font-mono font-black uppercase text-[#D4AF37]">
                  Publication Souveraine
                </span>
                <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">
                  Nouvelle version : {selectedCompForPublish.name}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setSelectedCompForPublish(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {publishError && (
              <div className="p-3 rounded-2xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{publishError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-mono font-bold text-gray-400 mb-1">
                  Numéro de version (SemVer recommandé) :
                </label>
                <input 
                  type="text"
                  required
                  placeholder="Ex: 0.9.1 ou 1.0.0"
                  value={newVersionInput}
                  onChange={(e) => setNewVersionInput(e.target.value)}
                  className="w-full p-3 rounded-xl bg-black/50 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white font-mono text-sm focus:border-[#D4AF37] outline-none"
                />
                <span className="text-[10px] text-gray-500 mt-1 block">
                  Version actuelle : v{selectedCompForPublish.version}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-bold text-gray-400 mb-1">
                  Notes de version / Changelog (Obligatoire) :
                </label>
                <textarea 
                  required
                  rows={3}
                  placeholder="Détaillez les fonctionnalités ajoutées, correctifs ou évolutions apportées..."
                  value={newNotesInput}
                  onChange={(e) => setNewNotesInput(e.target.value)}
                  className="w-full p-3 rounded-xl bg-black/50 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white text-xs focus:border-[#D4AF37] outline-none"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[10px] font-mono text-gray-400">
                Auteur certifié : <strong className="text-white">{founderEmail}</strong>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
              <button
                type="button"
                onClick={() => setSelectedCompForPublish(null)}
                className="flex-1 py-3 rounded-xl bg-white/5 light:bg-gray-100 font-mono font-bold text-xs text-gray-400 min-h-[44px]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isPublishing}
                className="flex-1 py-3 rounded-xl bg-[#D4AF37] text-black font-black font-mono uppercase text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 min-h-[44px]"
              >
                {isPublishing ? (
                  <span>Publication en cours...</span>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Valider & Publier</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : HISTORIQUE D'UN COMPOSANT                                         */}
      {/* ========================================================================= */}
      {selectedCompForHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-[#0C0F17] light:bg-white border border-[#D4AF37]/50 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col text-[#171513] dark:text-white">
            <div className="flex items-start justify-between gap-3 border-b border-gray-800 light:border-[#E5E0D5] pb-3 shrink-0">
              <div>
                <span className="text-[10px] font-mono font-black uppercase text-[#D4AF37]">
                  Historique Immuable des Publications
                </span>
                <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">
                  {selectedCompForHistory.name}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setSelectedCompForHistory(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {isLoadingHistory ? (
                <div className="p-8 text-center text-xs font-mono text-gray-400">
                  Chargement de l'historique Firestore...
                </div>
              ) : historyList.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white/5 border border-white/10 text-center space-y-2">
                  <Clock className="w-8 h-8 text-gray-500 mx-auto" />
                  <p className="text-xs font-bold text-gray-300">Aucune publication antérieure enregistrée</p>
                  <p className="text-[10px] text-gray-500">La version initiale en cours est v{selectedCompForHistory.version}.</p>
                </div>
              ) : (
                historyList.map((entry) => {
                  const entryDate = entry.date ? new Date(entry.date).toLocaleString('fr-FR', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  }) : 'Non daté';

                  return (
                    <div 
                      key={entry.id}
                      className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-black text-[#D4AF37]">
                          v{entry.version}
                        </span>
                        <span className="text-[10px] font-mono text-gray-500 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gray-400" />
                          {entryDate}
                        </span>
                      </div>
                      <p className="text-xs text-gray-300 light:text-[#4A453E] leading-relaxed">
                        {entry.notes}
                      </p>
                      <div className="text-[9px] font-mono text-gray-500 pt-1">
                        Publié par : {entry.founderEmail}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCompForHistory(null)}
                className="w-full py-2.5 rounded-xl bg-white/5 light:bg-gray-100 font-mono font-bold text-xs text-gray-300 light:text-gray-800 min-h-[40px]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
