import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  Pin, 
  PinOff, 
  Eye, 
  EyeOff, 
  ArrowUp, 
  ArrowDown, 
  Check, 
  AlertTriangle, 
  Sliders, 
  Bot, 
  Megaphone, 
  Calendar, 
  ShieldCheck, 
  ThumbsUp, 
  Clock, 
  X,
  RefreshCw,
  Info
} from 'lucide-react';
import { TrendsService, DEFAULT_TRENDS_CONFIG } from '../../services/TrendsService';
import { TrendsConfig, PinnedTrend } from '../../types';
import { useUnifiedFeed, VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { Incident, CitizenPublication, Alert } from '../../types';
import { auth } from '../../config/firebase';

interface TrendsCenterProps {
  incidents?: Incident[];
  publications?: CitizenPublication[];
  officialAlerts?: Alert[];
  onAddAuditLog?: (action: string, targetId: string, details: string) => void;
}

export const TrendsCenter: React.FC<TrendsCenterProps> = ({
  incidents = [],
  publications = [],
  officialAlerts = [],
  onAddAuditLog
}) => {
  const [config, setConfig] = useState<TrendsConfig>(DEFAULT_TRENDS_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal de confirmation de désactivation
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);

  // Modal de mise en tendance personnalisée
  const [selectedCandidate, setSelectedCandidate] = useState<VigilanceFeedItem | null>(null);
  const [pinExpirationDate, setPinExpirationDate] = useState<string>('');

  // Unification du flux pour évaluation candidates & aperçu
  const cityPreset = useMemo(() => ({
    id: 'abidjan',
    name: 'Abidjan',
    country: 'Côte d\'Ivoire',
    flag: '🇨🇮',
    lat: 5.36,
    lng: -4.008,
    zoom: 12,
    districts: []
  }), []);

  const { feedItems } = useUnifiedFeed(officialAlerts, incidents, publications, cityPreset);

  // Souscription temps réel à publicConfig/trends
  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = TrendsService.subscribeConfig((newConfig) => {
      setConfig(newConfig);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const founderEmail = auth.currentUser?.email || 'sylvester.founder@afrisos.org';

  // Sauvegarde globale
  const handleSaveConfig = async (newPartial: Partial<TrendsConfig>) => {
    setIsSaving(true);
    setSaveStatus(null);
    const updated = { ...config, ...newPartial };
    const res = await TrendsService.saveConfig(updated, founderEmail);
    setIsSaving(false);

    if (res.success) {
      setSaveStatus({ type: 'success', message: 'Paramètres du module Tendances enregistrés avec succès !' });
      if (onAddAuditLog) {
        onAddAuditLog('UPDATE_TRENDS_CONFIG', 'publicConfig/trends', `Prise en compte des modifications par ${founderEmail}`);
      }
      setTimeout(() => setSaveStatus(null), 4000);
    } else {
      setSaveStatus({ type: 'error', message: res.error || 'Erreur lors de la sauvegarde.' });
    }
  };

  // Bascule globale de l'interrupteur avec confirmation
  const handleToggleEnabled = () => {
    if (config.enabled) {
      setShowDisableConfirm(true);
    } else {
      handleSaveConfig({ enabled: true });
    }
  };

  const confirmDisableSection = () => {
    setShowDisableConfirm(false);
    handleSaveConfig({ enabled: false });
  };

  // Épinglage d'un élément
  const handlePinItem = (pubId: string, customExpiresAt?: string | null) => {
    const existingPinned = [...config.pinned];
    const newHidden = config.hidden.filter(id => id !== pubId);

    const maxOrder = existingPinned.reduce((max, p) => Math.max(max, p.order || 0), 0);
    const newPinnedItem: PinnedTrend = {
      pubId,
      order: maxOrder + 1,
      expiresAt: customExpiresAt || null
    };

    const updatedPinned = [...existingPinned.filter(p => p.pubId !== pubId), newPinnedItem];
    handleSaveConfig({ pinned: updatedPinned, hidden: newHidden });
    setSelectedCandidate(null);
    setPinExpirationDate('');
  };

  // Retirer des épinglées
  const handleUnpinItem = (pubId: string) => {
    const updatedPinned = config.pinned.filter(p => p.pubId !== pubId);
    handleSaveConfig({ pinned: updatedPinned });
  };

  // Réordonner une épinglée
  const handleMovePinned = (pubId: string, direction: 'up' | 'down') => {
    const sorted = [...config.pinned].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex(p => p.pubId === pubId);
    if (index === -1) return;

    if (direction === 'up' && index > 0) {
      const prev = sorted[index - 1];
      const tmpOrder = sorted[index].order;
      sorted[index].order = prev.order;
      sorted[index - 1].order = tmpOrder;
    } else if (direction === 'down' && index < sorted.length - 1) {
      const next = sorted[index + 1];
      const tmpOrder = sorted[index].order;
      sorted[index].order = next.order;
      sorted[index + 1].order = tmpOrder;
    }

    handleSaveConfig({ pinned: sorted });
  };

  // Masquer / Retirer des tendances automatiques
  const handleHideItem = (pubId: string) => {
    const newHidden = Array.from(new Set([...config.hidden, pubId]));
    const newPinned = config.pinned.filter(p => p.pubId !== pubId);
    handleSaveConfig({ hidden: newHidden, pinned: newPinned });
  };

  // Réintégrer un élément masqué
  const handleUnhideItem = (pubId: string) => {
    const newHidden = config.hidden.filter(id => id !== pubId);
    handleSaveConfig({ hidden: newHidden });
  };

  // Éléments actuellement en tendance (Épinglées + Automatiques)
  const activeTrendList = useMemo(() => {
    const pinnedMap = new Map(config.pinned.map(p => [p.pubId, p]));
    const hiddenSet = new Set(config.hidden);

    const now = Date.now();
    const result: { item: VigilanceFeedItem; isPinned: boolean; pinnedOrder?: number; score: number; confirmations: number }[] = [];

    // 1. Ajouter les épinglées valides
    const pinnedItems: { item: VigilanceFeedItem; isPinned: boolean; pinnedOrder?: number; score: number; confirmations: number }[] = [];
    config.pinned.forEach(p => {
      if (p.expiresAt && new Date(p.expiresAt).getTime() < now) return; // Expirée
      const feedItem = feedItems.find(f => f.id === p.pubId || f.publicationData?.id === p.pubId || f.incidentData?.id === p.pubId);
      if (feedItem) {
        const confs = TrendsService.getHumanConfirmationsCount(feedItem);
        pinnedItems.push({
          item: feedItem,
          isPinned: true,
          pinnedOrder: p.order,
          score: 9999 - p.order,
          confirmations: confs
        });
      }
    });
    pinnedItems.sort((a, b) => (a.pinnedOrder || 0) - (b.pinnedOrder || 0));

    // 2. Ajouter les automatiques si activé
    const autoItems: { item: VigilanceFeedItem; isPinned: boolean; pinnedOrder?: number; score: number; confirmations: number }[] = [];
    if (config.autoEnabled) {
      feedItems.forEach(item => {
        if (pinnedMap.has(item.id) || (item.publicationData && pinnedMap.has(item.publicationData.id))) return;
        if (hiddenSet.has(item.id) || (item.publicationData && hiddenSet.has(item.publicationData.id))) return;
        if (item.status === 'RESOLVED') return;

        const confs = TrendsService.getHumanConfirmationsCount(item);
        if (confs >= config.autoMinConfirmations) {
          const score = TrendsService.calculateTrendScore(confs, item.timestamp, config.autoWindowHours);
          if (score > 0) {
            autoItems.push({
              item,
              isPinned: false,
              score,
              confirmations: confs
            });
          }
        }
      });
      autoItems.sort((a, b) => b.score - a.score);
    }

    const combined = [...pinnedItems, ...autoItems].slice(0, config.maxCards);
    return combined;
  }, [config, feedItems]);

  // Candidats éligibles à l'épinglage / tendance
  const candidateItems = useMemo(() => {
    const pinnedSet = new Set(config.pinned.map(p => p.pubId));
    return feedItems.filter(f => {
      const targetId = f.publicationData?.id || f.incidentData?.id || f.id;
      return !pinnedSet.has(targetId) && f.status !== 'RESOLVED';
    });
  }, [config.pinned, feedItems]);

  return (
    <div className="space-y-6 text-[#171513] dark:text-white">
      {/* En-tête principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--gold)]/10 border border-[var(--gold)]/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6 text-[var(--gold)]" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
              <span>MODULE TENDANCES</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase border ${
                config.enabled 
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                  : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
              }`}>
                {config.enabled ? 'ACTIF SUR L\'ACCUEIL' : 'DÉSACTIVÉ'}
              </span>
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 font-sans">
              Épinglage souverain, algorithme de popularité et carrousel d'accueil citoyen.
            </p>
          </div>
        </div>

        {/* Interrupteur principal avec confirmation */}
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleToggleEnabled}
            disabled={isSaving}
            className={`px-4 py-2.5 rounded-2xl font-mono text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer active:scale-95 shadow-sm ${
              config.enabled
                ? 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600'
                : 'bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:bg-gray-300'
            }`}
          >
            <span className={`w-3 h-3 rounded-full ${config.enabled ? 'bg-white' : 'bg-gray-400'}`} />
            <span>{config.enabled ? 'Section Active' : 'Section Désactivée'}</span>
          </button>
        </div>
      </div>

      {saveStatus && (
        <div className={`p-4 rounded-2xl border font-mono text-xs flex items-center justify-between gap-2 animate-fadeIn ${
          saveStatus.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
            : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
        }`}>
          <span>{saveStatus.message}</span>
          <button onClick={() => setSaveStatus(null)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* MODAL DE CONFIRMATION DE DÉSACTIVATION */}
      {showDisableConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#0E131F] border border-[#E5E0D5] dark:border-gray-800 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black font-mono text-[#171513] dark:text-white uppercase">
                Désactiver la Section Tendances ?
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 leading-relaxed">
                La section "TENDANCES" sera immédiatement masquée pour tous les citoyens sur l'accueil. En tant que Fondateur, vous seul continuerez de la voir avec un badge d'avertissement.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDisableConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmDisableSection}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-mono text-xs font-black uppercase tracking-wider hover:bg-red-700 cursor-pointer shadow-md"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GRILLE À 2 COLONNES : TENDANCES ACTIVES & RÉGLAGES */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* COLONNE GAUCHE (2/3) : TENDANCES ACTIVES & CANDIDATES */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* SECTION : TENDANCES ACTUELLEMENT DIFFUSÉES */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800/80 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--gold)]" />
                <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white">
                  Tendances Actives ({activeTrendList.length}/{config.maxCards})
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                Ordre réel sur l'accueil
              </span>
            </div>

            {activeTrendList.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-dashed border-[#E5E0D5] dark:border-gray-800 text-center space-y-2">
                <p className="text-xs text-[#57524D] dark:text-gray-400 italic">
                  Aucune tendance active. L'accueil affichera la carte "🟢 Situation calme".
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeTrendList.map(({ item, isPinned, pinnedOrder, score, confirmations }, idx) => {
                  const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
                  return (
                    <div 
                      key={`${item.id}-${idx}`}
                      className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 group hover:border-[var(--gold)]/50 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-lg bg-[var(--gold)]/10 text-[var(--gold)] font-mono text-xs font-black flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {isPinned ? (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-[var(--gold)]/20 text-[#8A6A12] dark:text-[var(--gold)] border border-[var(--gold)]/40 flex items-center gap-1">
                                <Pin className="w-2.5 h-2.5" /> ÉPINGLÉE (#{pinnedOrder})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5" /> AUTOMATIQUE (Score: {score.toFixed(1)})
                              </span>
                            )}

                            <span className="text-[10px] font-mono text-[#8A6A12] dark:text-[var(--gold)] font-bold flex items-center gap-1">
                              <ThumbsUp className="w-3 h-3" /> {confirmations} confirmations
                            </span>
                          </div>

                          <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">
                            {item.title}
                          </h4>
                          <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">
                            {item.authorName} • {item.locationName}
                          </p>
                        </div>
                      </div>

                      {/* ACTIONS D'ÉPINGLAGE / RÉORDONNANCEMENT */}
                      <div className="flex items-center gap-1 shrink-0">
                        {isPinned && (
                          <>
                            <button
                              type="button"
                              title="Monter la tendance"
                              onClick={() => handleMovePinned(targetId, 'up')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Descendre la tendance"
                              onClick={() => handleMovePinned(targetId, 'down')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Retirer l'épinglage"
                              onClick={() => handleUnpinItem(targetId)}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold border border-amber-500/20 hover:bg-amber-500/20 flex items-center gap-1"
                            >
                              <PinOff className="w-3 h-3" /> Désépingler
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          title="Masquer des tendances"
                          onClick={() => handleHideItem(targetId)}
                          className="px-2 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 font-mono text-[10px] font-bold border border-red-500/20 hover:bg-red-500/20 flex items-center gap-1"
                        >
                          <EyeOff className="w-3 h-3" /> Masquer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION : CANDIDATES RÉCENTES (POUR ÉPINGLAGE RAPIDE) */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800/80 pb-3">
              <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                <span>Publications Candidates Récentes ({candidateItems.length})</span>
              </h3>
            </div>

            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1 no-scrollbar">
              {candidateItems.slice(0, 10).map((cand) => {
                const targetId = cand.publicationData?.id || cand.incidentData?.id || cand.id;
                const confs = TrendsService.getHumanConfirmationsCount(cand);
                const isHidden = config.hidden.includes(targetId);

                return (
                  <div
                    key={cand.id}
                    className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold text-[#8A6A12] dark:text-[var(--gold)] flex items-center gap-1">
                          <ThumbsUp className="w-3 h-3" /> {confs} confirmations
                        </span>
                        <span className="text-[10px] text-gray-400">• {cand.timeAgo}</span>
                      </div>
                      <h5 className="font-bold text-[#171513] dark:text-white truncate">{cand.title}</h5>
                      <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">{cand.locationName}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isHidden ? (
                        <button
                          type="button"
                          onClick={() => handleUnhideItem(targetId)}
                          className="px-2.5 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono text-[10px] font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> Réintégrer
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedCandidate(cand)}
                            className="px-2.5 py-1.5 rounded-xl bg-[var(--gold)]/15 text-[#8A6A12] dark:text-[var(--gold)] border border-[var(--gold)]/30 hover:bg-[var(--gold)]/25 font-mono text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                          >
                            <Pin className="w-3 h-3" /> Mettre en tendance
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHideItem(targetId)}
                            className="p-1.5 rounded-xl bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20 cursor-pointer"
                            title="Exclure des tendances"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* COLONNE DROITE (1/3) : RÉGLAGES AUTOMATIQUES & APERÇU */}
        <div className="space-y-6">

          {/* RÉGLAGES ALGORITHMIQUES */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800/80 pb-3">
              <Sliders className="w-4 h-4 text-[var(--gold)]" />
              <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white">
                Réglages de l'Automatique
              </h3>
            </div>

            <div className="space-y-4 text-xs font-mono">
              {/* Interrupteur Détection Automatique */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800">
                <span>Calcul Automatique</span>
                <button
                  type="button"
                  onClick={() => handleSaveConfig({ autoEnabled: !config.autoEnabled })}
                  className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                    config.autoEnabled ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    config.autoEnabled ? 'left-5' : 'left-1'
                  }`} />
                </button>
              </div>

              {/* Seuil de confirmations minimum */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Seuil min. de confirmations humaines :
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={config.autoMinConfirmations}
                  onChange={(e) => handleSaveConfig({ autoMinConfirmations: parseInt(e.target.value) || 1 })}
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[var(--gold)]"
                />
              </div>

              {/* Fenêtre temporelle en heures */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Fenêtre d'âge max. (en heures) :
                </label>
                <input
                  type="number"
                  min="1"
                  max="168"
                  value={config.autoWindowHours}
                  onChange={(e) => handleSaveConfig({ autoWindowHours: parseInt(e.target.value) || 1 })}
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[var(--gold)]"
                />
              </div>

              {/* Nombre max de cartes */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Nombre max de cartes (maxCards) :
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={config.maxCards}
                  onChange={(e) => handleSaveConfig({ maxCards: parseInt(e.target.value) || 5 })}
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[var(--gold)]"
                />
              </div>

              {/* Cases à cocher pour cartes spéciales */}
              <div className="pt-2 border-t border-gray-200 dark:border-gray-800 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config.includeRaphaelSummary)}
                    onChange={(e) => handleSaveConfig({ includeRaphaelSummary: e.target.checked })}
                    className="rounded border-gray-300 text-[var(--gold)] focus:ring-[var(--gold)]"
                  />
                  <span className="text-[11px] font-sans">Inclure le Sommaire Raphaël AI</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config.includeEditorial)}
                    onChange={(e) => handleSaveConfig({ includeEditorial: e.target.checked })}
                    className="rounded border-gray-300 text-[var(--gold)] focus:ring-[var(--gold)]"
                  />
                  <span className="text-[11px] font-sans">Inclure le Message Éditorial Souverain</span>
                </label>
              </div>
            </div>
          </div>

          {/* APERÇU ACCUEIL EN DIRECT */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-3">
            <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800/80 pb-3">
              <Eye className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white">
                Aperçu Citoyen
              </h3>
            </div>

            {!config.enabled ? (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] font-mono font-bold text-center">
                🚫 Section désactivée (absente pour les citoyens).
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold text-gray-400">
                  <span>🔥 TENDANCES • ABIDJAN</span>
                  <span>1/{activeTrendList.length || 1}</span>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black border border-gray-700/80 space-y-1.5 relative overflow-hidden">
                  <span className="text-[9px] font-mono font-bold text-[var(--gold)] bg-[var(--gold)]/10 px-2 py-0.5 rounded-full inline-block">
                    {activeTrendList[0]?.isPinned ? '📌 ÉPINGLÉE' : '⭐ TENDANCE CITOYENNE'}
                  </span>
                  <h5 className="text-xs font-bold text-white leading-tight">
                    {activeTrendList[0]?.item.title || "🟢 Situation calme & conseils de prudence"}
                  </h5>
                  <p className="text-[10px] text-gray-400 line-clamp-2">
                    {activeTrendList[0]?.item.content || "Vigilance citoyenne active. Aucun incident majeur signalé."}
                  </p>
                </div>
              </div>
            )}
          </div>

        </div>

      </div>

      {/* MODAL D'ÉPINGLAGE AVEC DATE DE FIN FACULTATIVE */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#0E131F] border border-[#E5E0D5] dark:border-gray-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
              <h3 className="text-sm font-black font-mono uppercase text-[#171513] dark:text-white flex items-center gap-2">
                <Pin className="w-4 h-4 text-[var(--gold)]" /> Épingler en Tendance
              </h3>
              <button onClick={() => setSelectedCandidate(null)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
                <h4 className="font-bold text-[#171513] dark:text-white">{selectedCandidate.title}</h4>
                <p className="text-[10px] text-[#57524D] dark:text-gray-400 mt-1">{selectedCandidate.locationName}</p>
              </div>

              <div className="space-y-1.5 font-mono">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Date d'expiration facultative :
                </label>
                <input
                  type="datetime-local"
                  value={pinExpirationDate}
                  onChange={(e) => setPinExpirationDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[var(--gold)]"
                />
                <p className="text-[9px] text-gray-500 italic">
                  Laissez vide pour garder l'élément épinglé indéfiniment jusqu'à retrait manuel.
                </p>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold text-gray-700 dark:text-gray-300"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handlePinItem(
                  selectedCandidate.publicationData?.id || selectedCandidate.incidentData?.id || selectedCandidate.id,
                  pinExpirationDate ? new Date(pinExpirationDate).toISOString() : null
                )}
                className="flex-1 py-2.5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 cursor-pointer"
              >
                Confirmer Épinglage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
