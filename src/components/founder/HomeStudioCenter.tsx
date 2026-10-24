import React, { useState, useEffect, useMemo } from 'react';
import {
  Layout,
  Smartphone,
  Monitor,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  CheckCircle2,
  RotateCcw,
  Save,
  Sparkles,
  ShieldAlert,
  Navigation,
  Sliders,
  Columns,
  Grid,
  Rows,
  Camera,
  Video,
  PlusCircle,
  Map as MapIcon,
  Compass,
  Radio,
  Flame,
  Newspaper,
  Briefcase,
  Clock,
  Lock,
  RefreshCw,
  Check,
  AlertTriangle,
  History,
  ChevronRight,
  MapPin,
  Home,
  SatelliteDish,
  Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  HomeStudioService,
  HomeStudioConfig,
  HomeStudioSnapshotData,
  HomeSectionItemConfig,
  HomeSectionId,
  QuickActionItemConfig,
  ComplementaryModuleItemConfig,
  DEFAULT_HOME_STUDIO_CONFIG,
  normalizeHomeStudioConfig
} from '../../services/HomeStudioService';
import { NavigationConfigService, NavBarPosition } from '../../services/NavigationConfigService';

export const HomeStudioCenter: React.FC = () => {
  const { user, firebaseUser } = useAuth();
  const founderEmail = (firebaseUser?.email || user?.email || 'founder').toLowerCase().trim();

  const [publishedConfig, setPublishedConfig] = useState<HomeStudioConfig>(DEFAULT_HOME_STUDIO_CONFIG);
  const [draft, setDraft] = useState<HomeStudioSnapshotData>(() => ({
    syncAndroidAndPc: DEFAULT_HOME_STUDIO_CONFIG.syncAndroidAndPc,
    androidSections: DEFAULT_HOME_STUDIO_CONFIG.androidSections.map(s => ({ ...s })),
    pcSections: DEFAULT_HOME_STUDIO_CONFIG.pcSections.map(s => ({ ...s })),
    quickActions: {
      ...DEFAULT_HOME_STUDIO_CONFIG.quickActions,
      items: DEFAULT_HOME_STUDIO_CONFIG.quickActions.items.map(i => ({ ...i }))
    },
    complementaryModules: {
      ...DEFAULT_HOME_STUDIO_CONFIG.complementaryModules,
      items: DEFAULT_HOME_STUDIO_CONFIG.complementaryModules.items.map(i => ({ ...i }))
    },
    navigation: { ...DEFAULT_HOME_STUDIO_CONFIG.navigation }
  }));

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeDeviceTab, setActiveDeviceTab] = useState<'android' | 'pc'>('android');
  const [activeSubPanel, setActiveSubPanel] = useState<'sections' | 'cards' | 'navigation'>('sections');
  const [isPublishing, setIsPublishing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [previewRightDrawerOpen, setPreviewRightDrawerOpen] = useState(true);
  const [navBarPosition, setNavBarPosition] = useState<NavBarPosition>(() =>
    NavigationConfigService.getInitialPosition()
  );
  const [isSavingNavBarPos, setIsSavingNavBarPos] = useState(false);

  useEffect(() => {
    const unsubNavPos = NavigationConfigService.subscribeBarPosition((pos) => {
      setNavBarPosition(pos);
    });
    return () => unsubNavPos();
  }, []);

  const handleToggleNavBarPosition = async (nextPos: NavBarPosition) => {
    if (isSavingNavBarPos || navBarPosition === nextPos) return;
    setIsSavingNavBarPos(true);
    try {
      await NavigationConfigService.saveBarPosition(nextPos, founderEmail);
      setNavBarPosition(nextPos);
      setFeedback({
        type: 'success',
        message:
          nextPos === 'top'
            ? "Barre d'onglets en haut activée (BottomNav endormie, carré rouge Signaler dans l'en-tête)."
            : 'Barre du bas (BottomNav) réactivée.'
      });
    } catch (error) {
      console.error('[HomeStudioCenter] Erreur sauvegarde appConfig/navigation:', error);
      setFeedback({
        type: 'error',
        message: "Erreur lors de l'enregistrement de appConfig/navigation."
      });
    } finally {
      setIsSavingNavBarPos(false);
    }
  };

  useEffect(() => {
    const unsub = HomeStudioService.subscribeConfig((cfg) => {
      setPublishedConfig(cfg);
      setDraft((prev) => {
        // Ne remplace le brouillon que s'il n'y a pas de modifications locales en cours
        if (hasUnsavedChanges) return prev;
        return {
          syncAndroidAndPc: cfg.syncAndroidAndPc,
          androidSections: cfg.androidSections.map(s => ({ ...s })),
          pcSections: cfg.pcSections.map(s => ({ ...s })),
          quickActions: {
            ...cfg.quickActions,
            items: cfg.quickActions.items.map(i => ({ ...i }))
          },
          complementaryModules: {
            ...cfg.complementaryModules,
            items: cfg.complementaryModules.items.map(i => ({ ...i }))
          },
          navigation: { ...cfg.navigation }
        };
      });
    });
    return () => unsub();
  }, [hasUnsavedChanges]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  // Sections de l'appareil actuellement sélectionné dans l'éditeur
  const currentEditingSections = useMemo(() => {
    const list =
      activeDeviceTab === 'pc' && !draft.syncAndroidAndPc
        ? draft.pcSections
        : draft.androidSections;
    return [...list].sort((a, b) => a.order - b.order);
  }, [activeDeviceTab, draft]);

  const updateSectionsList = (nextSections: HomeSectionItemConfig[]) => {
    const normalized = nextSections.map((s, idx) => ({ ...s, order: idx }));
    setHasUnsavedChanges(true);
    setDraft((prev) => {
      if (prev.syncAndroidAndPc) {
        return {
          ...prev,
          androidSections: normalized.map(s => ({ ...s })),
          pcSections: normalized.map(s => ({ ...s }))
        };
      }
      if (activeDeviceTab === 'pc') {
        return {
          ...prev,
          pcSections: normalized.map(s => ({ ...s }))
        };
      }
      return {
        ...prev,
        androidSections: normalized.map(s => ({ ...s }))
      };
    });
  };

  const handleToggleSection = (id: HomeSectionId) => {
    const next = currentEditingSections.map((s) =>
      s.id === id ? { ...s, enabled: !s.enabled } : s
    );
    updateSectionsList(next);
  };

  const handleMoveSection = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentEditingSections.length) return;
    const copy = [...currentEditingSections];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    updateSectionsList(copy);
  };

  const handleToggleSyncAndroidPc = () => {
    setHasUnsavedChanges(true);
    setDraft((prev) => {
      const nextSync = !prev.syncAndroidAndPc;
      return {
        ...prev,
        syncAndroidAndPc: nextSync,
        pcSections: nextSync
          ? prev.androidSections.map(s => ({ ...s }))
          : prev.pcSections.map(s => ({ ...s }))
      };
    });
  };

  // Actions Rapides
  const orderedQuickActionItems = useMemo(() => {
    return [...draft.quickActions.items].sort((a, b) => a.order - b.order);
  }, [draft.quickActions.items]);

  const updateQuickActionsItems = (items: QuickActionItemConfig[]) => {
    const normalized = items.map((item, idx) => ({ ...item, order: idx }));
    setHasUnsavedChanges(true);
    setDraft((prev) => ({
      ...prev,
      quickActions: {
        ...prev.quickActions,
        items: normalized
      }
    }));
  };

  const handleToggleQuickActionItem = (id: string) => {
    const next = orderedQuickActionItems.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    updateQuickActionsItems(next);
  };

  const handleMoveQuickActionItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= orderedQuickActionItems.length) return;
    const copy = [...orderedQuickActionItems];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    updateQuickActionsItems(copy);
  };

  // Modules Complémentaires
  const orderedComplementaryItems = useMemo(() => {
    return [...draft.complementaryModules.items].sort((a, b) => a.order - b.order);
  }, [draft.complementaryModules.items]);

  const updateComplementaryItems = (items: ComplementaryModuleItemConfig[]) => {
    const normalized = items.map((item, idx) => ({ ...item, order: idx }));
    setHasUnsavedChanges(true);
    setDraft((prev) => ({
      ...prev,
      complementaryModules: {
        ...prev.complementaryModules,
        items: normalized
      }
    }));
  };

  const handleToggleComplementaryItem = (id: string) => {
    const next = orderedComplementaryItems.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    updateComplementaryItems(next);
  };

  const handleMoveComplementaryItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= orderedComplementaryItems.length) return;
    const copy = [...orderedComplementaryItems];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    updateComplementaryItems(copy);
  };

  // Publication & Restauration
  const handlePublish = async () => {
    setIsPublishing(true);
    try {
      const res = await HomeStudioService.publishConfig(draft, founderEmail);
      if (res.success && res.config) {
        setPublishedConfig(res.config);
        setHasUnsavedChanges(false);
        showToast(
          `Configuration v${res.config.version} publiée avec succès sur l'accueil public (Android & PC).`,
          'success'
        );
      } else {
        showToast(res.error || 'Erreur lors de la publication.', 'error');
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const handleRestorePreviousValid = async () => {
    if (!publishedConfig.previousValidConfig) {
      showToast('Aucune configuration précédente valide enregistrée.', 'info');
      return;
    }
    setIsRestoring(true);
    try {
      const res = await HomeStudioService.restorePreviousValidConfig(founderEmail);
      if (res.success && res.config) {
        setPublishedConfig(res.config);
        setDraft({
          syncAndroidAndPc: res.config.syncAndroidAndPc,
          androidSections: res.config.androidSections.map(s => ({ ...s })),
          pcSections: res.config.pcSections.map(s => ({ ...s })),
          quickActions: {
            ...res.config.quickActions,
            items: res.config.quickActions.items.map(i => ({ ...i }))
          },
          complementaryModules: {
            ...res.config.complementaryModules,
            items: res.config.complementaryModules.items.map(i => ({ ...i }))
          },
          navigation: { ...res.config.navigation }
        });
        setHasUnsavedChanges(false);
        showToast('Dernière configuration valide restaurée et republiée avec succès !', 'success');
      } else {
        showToast(res.error || 'Impossible de restaurer la configuration précédente.', 'error');
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDiscardDraft = () => {
    setDraft({
      syncAndroidAndPc: publishedConfig.syncAndroidAndPc,
      androidSections: publishedConfig.androidSections.map(s => ({ ...s })),
      pcSections: publishedConfig.pcSections.map(s => ({ ...s })),
      quickActions: {
        ...publishedConfig.quickActions,
        items: publishedConfig.quickActions.items.map(i => ({ ...i }))
      },
      complementaryModules: {
        ...publishedConfig.complementaryModules,
        items: publishedConfig.complementaryModules.items.map(i => ({ ...i }))
      },
      navigation: { ...publishedConfig.navigation }
    });
    setHasUnsavedChanges(false);
    showToast('Modifications non publiées annulées. Retour à la version publiée.', 'info');
  };

  const handleLoadSafeDefaultsIntoDraft = () => {
    const def = normalizeHomeStudioConfig(DEFAULT_HOME_STUDIO_CONFIG);
    setDraft({
      syncAndroidAndPc: def.syncAndroidAndPc,
      androidSections: def.androidSections.map(s => ({ ...s })),
      pcSections: def.pcSections.map(s => ({ ...s })),
      quickActions: {
        ...def.quickActions,
        items: def.quickActions.items.map(i => ({ ...i }))
      },
      complementaryModules: {
        ...def.complementaryModules,
        items: def.complementaryModules.items.map(i => ({ ...i }))
      },
      navigation: { ...def.navigation }
    });
    setHasUnsavedChanges(true);
    showToast('Valeurs par défaut chargées dans l\'aperçu. Cliquez sur « Publier » pour les appliquer.', 'info');
  };

  const getSectionIcon = (id: HomeSectionId) => {
    switch (id) {
      case 'zone_header':
        return <MapPin className="w-4 h-4 text-[#D4AF37]" />;
      case 'trends':
        return <Flame className="w-4 h-4 text-amber-500" />;
      case 'vigilance':
        return <ShieldAlert className="w-4 h-4 text-emerald-400" />;
      case 'quick_actions':
        return <Sparkles className="w-4 h-4 text-[#D4AF37]" />;
      case 'community_feed':
        return <Radio className="w-4 h-4 text-cyan-400" />;
      case 'complementary_modules':
        return <Grid className="w-4 h-4 text-blue-400" />;
    }
  };

  // Rendu miniature d'une section dans le simulateur d'aperçu
  const renderPreviewSectionBlock = (sec: HomeSectionItemConfig) => {
    if (!sec.enabled) return null;

    switch (sec.id) {
      case 'zone_header':
        return (
          <div
            key="prev-zone-header"
            className="p-2.5 rounded-2xl bg-[#101420] light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shrink-0">
                <MapPin className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-black text-white light:text-[#171513] truncate">
                    Abidjan
                  </span>
                  <span className="px-1.5 py-0.2 rounded-full text-[8px] font-mono font-bold bg-emerald-500/20 text-emerald-400">
                    CALME
                  </span>
                </div>
                <span className="text-[9px] text-gray-400 block truncate">
                  En-tête & infos de zone
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="px-2 py-1 rounded-lg bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-[9px] font-bold text-emerald-400">
                📷 Photo
              </span>
              <span className="px-2 py-1 rounded-lg bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-[9px] font-bold text-cyan-400">
                🎥 Vidéo
              </span>
            </div>
          </div>
        );

      case 'trends':
        return (
          <div key="prev-trends" className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[9px] font-mono font-black uppercase text-gray-400 light:text-[#57524D] flex items-center gap-1">
                <span>🔥</span>
                <span>TENDANCES • ABIDJAN</span>
              </span>
              <span className="text-[9px] font-mono font-bold text-[#D4AF37]">1/3</span>
            </div>
            <div className="p-3 rounded-2xl bg-gradient-to-br from-[#141928] to-[#0B0E17] light:from-white light:to-[#FAF7F0] border border-[#D4AF37]/30 space-y-1.5">
              <span className="inline-block px-2 py-0.5 rounded-full text-[8px] font-mono font-black bg-[#D4AF37]/20 text-[#D4AF37]">
                📌 TENDANCE ÉPINGLÉE
              </span>
              <div className="text-[11px] font-black text-white light:text-[#171513] line-clamp-1">
                Vigilance citoyenne et circulation fluide
              </div>
              <div className="text-[9px] text-gray-400 light:text-[#6B6661] line-clamp-1">
                Carrousel 16:9 préservé • Défilement horizontal
              </div>
            </div>
          </div>
        );

      case 'vigilance':
        return (
          <div
            key="prev-vigilance"
            className="p-2.5 rounded-2xl bg-[#101420] light:bg-white border border-gray-800 light:border-[#E5E0D5] space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-mono font-black uppercase text-gray-400">
                VIGILANCE • ABIDJAN
              </span>
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black bg-emerald-500/15 text-emerald-400">
                🟢 SITUATION CALME
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="p-1.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
                <span className="text-xs font-black font-mono text-white light:text-[#171513] block">2</span>
                <span className="text-[8px] text-gray-400 block">Incidents</span>
              </div>
              <div className="p-1.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
                <span className="text-xs font-black font-mono text-white light:text-[#171513] block">1</span>
                <span className="text-[8px] text-gray-400 block">Perturbations</span>
              </div>
              <div className="p-1.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
                <span className="text-xs font-black font-mono text-white light:text-[#171513] block">0</span>
                <span className="text-[8px] text-gray-400 block">Critiques</span>
              </div>
            </div>
          </div>
        );

      case 'quick_actions': {
        if (activeDeviceTab === 'pc') return null;
        const enabledQa = orderedQuickActionItems.filter(i => i.enabled);
        if (enabledQa.length === 0) return null;
        const isHoriz = draft.quickActions.layout === 'horizontal';
        const cols =
          draft.quickActions.columns === 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : draft.quickActions.columns === 2
            ? 'grid-cols-2'
            : 'grid-cols-3';

        return (
          <div key="prev-quick-actions" className="space-y-1.5">
            <span className="text-[9px] font-mono font-black uppercase text-gray-400 block px-0.5">
              ACTIONS RAPIDES ({isHoriz ? 'Horizontal compact' : `Grille ${draft.quickActions.columns} col.`})
            </span>
            {isHoriz ? (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {enabledQa.map(item => (
                  <div
                    key={item.id}
                    className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#101420] light:bg-white border border-[#D4AF37]/30 text-[10px] font-bold text-white light:text-[#171513] flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className={`grid ${cols} gap-1.5`}>
                {enabledQa.map(item => (
                  <div
                    key={item.id}
                    className="p-2 rounded-xl bg-[#101420] light:bg-white border border-gray-800 light:border-[#E5E0D5] text-left truncate"
                  >
                    <span className="text-[10px] font-bold text-white light:text-[#171513] block truncate">
                      {item.label}
                    </span>
                    <span className="text-[8px] text-gray-400 block truncate">
                      {item.subtitle}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'community_feed':
        return (
          <div key="prev-community-feed" className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[9px] font-mono font-black uppercase text-gray-300 light:text-[#171513] flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                <span>FIL COMMUNAUTAIRE EN DIRECT</span>
              </span>
              <span className="text-[9px] font-bold text-[#D4AF37]">Voir tout →</span>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#101420] light:bg-white border border-gray-800 light:border-[#E5E0D5] space-y-2">
              <div className="aspect-video w-full rounded-xl bg-gradient-to-br from-gray-900 to-black border border-gray-800 flex items-center justify-center text-[10px] font-mono text-gray-400">
                📺 Média 16:9 préservé (Photos & Vidéos)
              </div>
              <div className="flex items-center justify-between text-[9px] text-gray-400">
                <span className="font-bold text-white light:text-[#171513]">Observation terrain vérifiée</span>
                <span>👍 12 • 💬 4 • Carte →</span>
              </div>
            </div>
          </div>
        );

      case 'complementary_modules': {
        const enabledCm = orderedComplementaryItems.filter(i => i.enabled);
        if (enabledCm.length === 0) return null;
        const cmCols =
          draft.complementaryModules.columns === 1
            ? 'grid-cols-1'
            : draft.complementaryModules.columns === 3
            ? 'grid-cols-3'
            : 'grid-cols-2';
        return (
          <div key="prev-complementary" className="pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-1.5">
            <span className="text-[9px] font-mono font-black uppercase text-gray-400 block px-0.5">
              MODULES COMPLÉMENTAIRES ({draft.complementaryModules.columns} col.)
            </span>
            <div className={`grid ${cmCols} gap-1.5`}>
              {enabledCm.map(item => (
                <div
                  key={item.id}
                  className="p-2 rounded-xl bg-[#101420] light:bg-white border border-gray-800 light:border-[#E5E0D5] truncate"
                >
                  <span className="text-[10px] font-bold text-white light:text-[#171513] block truncate">
                    {item.label}
                  </span>
                  <span className="text-[8px] text-gray-400 block truncate">
                    {item.subtitle}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-5 text-[#171513] dark:text-white">
      {/* Notification Toast */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border shadow-xl flex items-center justify-between gap-3 text-xs font-bold animate-in fade-in duration-200 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200'
              : feedback.type === 'error'
              ? 'bg-rose-950/90 border-rose-500 text-rose-200'
              : 'bg-amber-950/90 border-[#D4AF37] text-[#FFE58F]'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#D4AF37]" />
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-[10px] font-mono underline">
            Fermer
          </button>
        </div>
      )}

      {/* En-tête du Studio de l'Accueil + Barre de Publication & Restauration */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-white border border-[#D4AF37]/40 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#8A6A12] text-[10px] font-mono font-black uppercase tracking-wider">
                STUDIO DE L'ACCUEIL • CENTRE DE COMMANDE PUBLIC
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 light:text-emerald-700 text-[10px] font-mono font-bold">
                Version publiée : v{publishedConfig.version || 1}
              </span>
              {hasUnsavedChanges && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 light:text-amber-800 text-[10px] font-mono font-black animate-pulse">
                  ● Brouillon modifié (non publié)
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white">
              Réforme & Organisation de l'Accueil Public AfriSOS
            </h3>
            <p className="text-xs text-gray-400 light:text-[#57524D] max-w-2xl">
               Pilotez en temps réel la visibilité et l'ordre des sections, l'organisation des cartes, le mode de la barre de navigation (fixe ou flottante) et la présentation Android / PC avec aperçu avant publication.
            </p>
          </div>

          {/* Boutons d'action : Publier, Restaurer dernière config valide, Annuler */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="py-2.5 px-3.5 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-xs font-mono font-bold text-gray-300 light:text-[#4A453E] hover:border-gray-500 flex items-center gap-1.5 cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Annuler brouillon</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestorePreviousValid}
              disabled={!publishedConfig.previousValidConfig || isRestoring}
              className="py-2.5 px-3.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-mono font-bold text-amber-300 light:text-amber-900 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5 cursor-pointer min-h-[44px]"
              title={
                publishedConfig.previousValidConfig
                  ? 'Restaurer immédiatement la dernière configuration valide publiée'
                  : 'Aucune configuration précédente archivée pour le moment'
              }
            >
              <History className="w-4 h-4" />
              <span>{isRestoring ? 'Restauration...' : 'Restaurer dernière valide'}</span>
            </button>

            <button
              type="button"
              onClick={handlePublish}
              disabled={isPublishing}
              className="py-2.5 px-5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-105 text-black text-xs font-mono font-black uppercase tracking-wider shadow-lg shadow-[#D4AF37]/20 flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              <span>{isPublishing ? 'Publication...' : 'Publier la configuration'}</span>
            </button>
          </div>
        </div>

        {/* Barre de sélection du format cible (Android vs PC) et sous-panneaux */}
        <div className="pt-3 border-t border-gray-800/80 light:border-[#E5E0D5] flex flex-wrap items-center justify-between gap-3">
          {/* Choix de l'appareil (Android vs PC) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDeviceTab('android')}
              className={`py-2 px-3.5 rounded-xl text-xs font-mono font-black uppercase flex items-center gap-2 transition-all cursor-pointer min-h-[40px] ${
                activeDeviceTab === 'android'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-black/40 light:bg-[#FAF7F0] text-gray-400 light:text-[#57524D] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Présentation Android</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDeviceTab('pc')}
              className={`py-2 px-3.5 rounded-xl text-xs font-mono font-black uppercase flex items-center gap-2 transition-all cursor-pointer min-h-[40px] ${
                activeDeviceTab === 'pc'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-black/40 light:bg-[#FAF7F0] text-gray-400 light:text-[#57524D] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>Présentation PC</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSyncAndroidPc}
              className={`py-2 px-3 rounded-xl text-[11px] font-mono font-bold border flex items-center gap-2 cursor-pointer min-h-[40px] ${
                draft.syncAndroidAndPc
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 light:text-emerald-800'
                  : 'bg-blue-500/15 border-blue-500/40 text-blue-300 light:text-blue-800'
              }`}
            >
              <span>
                {draft.syncAndroidAndPc
                  ? '🔗 Ordre Android & PC synchronisé'
                  : '⚡ Ordre Android & PC indépendant'}
              </span>
            </button>
          </div>

          {/* Sous-onglets de réglage */}
          <div className="flex items-center gap-1.5 bg-black/40 light:bg-[#FAF7F0] p-1 rounded-xl border border-gray-800 light:border-[#E5E0D5]">
            <button
              type="button"
              onClick={() => setActiveSubPanel('sections')}
              className={`py-1.5 px-3 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                activeSubPanel === 'sections'
                  ? 'bg-[#D4AF37] text-black font-black'
                  : 'text-gray-400 light:text-[#57524D]'
              }`}
            >
              1. Sections & Ordre
            </button>
            <button
              type="button"
              onClick={() => setActiveSubPanel('cards')}
              className={`py-1.5 px-3 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                activeSubPanel === 'cards'
                  ? 'bg-[#D4AF37] text-black font-black'
                  : 'text-gray-400 light:text-[#57524D]'
              }`}
            >
              2. Cartes & Colonnes
            </button>
            <button
              type="button"
              onClick={() => setActiveSubPanel('navigation')}
              className={`py-1.5 px-3 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                activeSubPanel === 'navigation'
                  ? 'bg-[#D4AF37] text-black font-black'
                  : 'text-gray-400 light:text-[#57524D]'
              }`}
            >
              3. Barre de Navigation
            </button>
          </div>
        </div>
      </div>

      {/* Grille principale : Commandes à gauche (7 col) + Aperçu Temps Réel à droite (5 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* COLONNE GAUCHE : COMMANDES DU STUDIO */}
        <div className="lg:col-span-7 space-y-4">
          {/* PANNEAU 1 : VISIBILITÉ & ORDRE DES SECTIONS */}
          {activeSubPanel === 'sections' && (
            <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-white border border-gray-800/80 light:border-[#E5E0D5] space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-gray-800/60 light:border-[#E5E0D5] pb-3">
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                    <Rows className="w-4 h-4 text-[#D4AF37]" />
                    <span>
                      Sections de l'accueil ({activeDeviceTab === 'pc' ? 'PC' : 'Android'})
                    </span>
                  </h4>
                  <p className="text-xs text-gray-400 light:text-[#6B6661] mt-0.5">
                    Activez, masquez ou réordonnez chaque section de l'accueil public sans perte de données ni arrêt des services métier.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSafeDefaultsIntoDraft}
                  className="px-3 py-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-[11px] font-mono font-bold text-gray-300 light:text-[#4A453E] hover:border-[#D4AF37] cursor-pointer shrink-0"
                >
                  Valeurs par défaut
                </button>
              </div>

              {/* Liste des sections avec interrupteur Activer/Désactiver et flèches Monter/Descendre */}
              <div className="space-y-2.5">
                {currentEditingSections.map((section, idx) => (
                  <div
                    key={section.id}
                    className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      section.enabled
                        ? 'bg-black/40 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                        : 'bg-rose-950/10 light:bg-rose-50/50 border-rose-500/30 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-xs font-mono font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="p-2 rounded-xl bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] shrink-0">
                        {getSectionIcon(section.id)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-black text-[#171513] dark:text-white">
                            {section.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                              section.enabled
                                ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-400 light:text-rose-700 border border-rose-500/30'
                            }`}
                          >
                            {section.enabled ? 'ACTIF' : 'MASQUÉ'}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 light:text-[#6B6661] line-clamp-1 mt-0.5">
                          {section.description}
                        </p>
                      </div>
                    </div>

                    {/* Contrôles : Monter, Descendre, Activer/Désactiver */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveSection(idx, 'up')}
                        className="w-9 h-9 rounded-xl bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center text-gray-300 light:text-[#171513] hover:border-[#D4AF37] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        title="Monter cette section"
                        aria-label="Monter cette section"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={idx === currentEditingSections.length - 1}
                        onClick={() => handleMoveSection(idx, 'down')}
                        className="w-9 h-9 rounded-xl bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center text-gray-300 light:text-[#171513] hover:border-[#D4AF37] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        title="Descendre cette section"
                        aria-label="Descendre cette section"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSection(section.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-mono font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all min-h-[38px] ${
                          section.enabled
                            ? 'bg-emerald-500/20 hover:bg-rose-500/20 text-emerald-300 light:text-emerald-800 border border-emerald-500/40'
                            : 'bg-rose-500/20 hover:bg-emerald-500/20 text-rose-300 light:text-rose-800 border border-rose-500/40'
                        }`}
                      >
                        {section.enabled ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Activé</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Désactivé</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Bloc de Protection Critique SOS */}
              <div className="p-3.5 rounded-2xl bg-red-950/25 light:bg-red-50 border border-red-500/40 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400 shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-red-400 light:text-red-700 uppercase font-mono">
                      Protection Critique : Bouton SOS Urgence Vitale Verrouillé Actif
                    </span>
                  </div>
                  <p className="text-gray-300 light:text-[#4A453E] text-[11px] leading-relaxed">
                    Conformément aux règles de sécurité citoyenne AfriSOS, le bouton rond flottant <strong>SOS Urgence</strong> et la fonction <strong>Signaler</strong> restent protégés et accessibles même lorsque des sections d'affichage de l'accueil sont masquées.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* PANNEAU 2 : ORGANISATION DES CARTES (ACTIONS RAPIDES & MODULES COMPLÉMENTAIRES) */}
          {activeSubPanel === 'cards' && (
            <div className="space-y-4">
              {/* A. Organisation des Actions Rapides */}
              <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-white border border-gray-800/80 light:border-[#E5E0D5] space-y-4">
                <div className="border-b border-gray-800/60 light:border-[#E5E0D5] pb-3">
                  <h4 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>Organisation des Actions Rapides</span>
                  </h4>
                  <p className="text-xs text-gray-400 light:text-[#6B6661] mt-0.5">
                    Choisissez entre un ruban horizontal compact sur Android ou une grille (2, 3 ou 4 colonnes), et ordonnez les raccourcis visibles.
                  </p>
                </div>

                {/* Mode d'affichage & Colonnes */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                      Disposition
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            quickActions: { ...prev.quickActions, layout: 'horizontal' }
                          }));
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.quickActions.layout === 'horizontal'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Ruban horiz.
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            quickActions: { ...prev.quickActions, layout: 'grid' }
                          }));
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.quickActions.layout === 'grid'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Grille
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                      Colonnes (en mode Grille)
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([2, 3, 4] as const).map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => {
                            setHasUnsavedChanges(true);
                            setDraft(prev => ({
                              ...prev,
                              quickActions: { ...prev.quickActions, layout: 'grid', columns: col }
                            }));
                          }}
                          className={`py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                            draft.quickActions.columns === col && draft.quickActions.layout === 'grid'
                              ? 'bg-[#D4AF37] text-black font-black'
                              : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                          }`}
                        >
                          {col} col.
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                      Taille des cartes
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            quickActions: { ...prev.quickActions, density: 'compact' }
                          }));
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.quickActions.density === 'compact'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Compacte
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            quickActions: { ...prev.quickActions, density: 'comfortable' }
                          }));
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.quickActions.density === 'comfortable'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Standard
                      </button>
                    </div>
                  </div>
                </div>

                {/* Liste des boutons d'actions rapides */}
                <div className="space-y-2">
                  {orderedQuickActionItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                            {item.label}
                          </span>
                          <span className="text-[10px] text-gray-400 block truncate">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveQuickActionItem(idx, 'up')}
                          className="w-8 h-8 rounded-lg bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedQuickActionItems.length - 1}
                          onClick={() => handleMoveQuickActionItem(idx, 'down')}
                          className="w-8 h-8 rounded-lg bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleQuickActionItem(item.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-black uppercase cursor-pointer ${
                            item.enabled
                              ? 'bg-emerald-500/20 text-emerald-300 light:text-emerald-800 border border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-300 light:text-rose-800 border border-rose-500/40'
                          }`}
                        >
                          {item.enabled ? 'Actif' : 'Masqué'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* B. Organisation des Modules Complémentaires */}
              <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-white border border-gray-800/80 light:border-[#E5E0D5] space-y-4">
                <div className="border-b border-gray-800/60 light:border-[#E5E0D5] pb-3">
                  <h4 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                    <Grid className="w-4 h-4 text-[#D4AF37]" />
                    <span>Organisation des Modules Complémentaires</span>
                  </h4>
                  <p className="text-xs text-gray-400 light:text-[#6B6661] mt-0.5">
                    Réglez le nombre de colonnes (1, 2 ou 3), l'homogénéité des cartes et l'ordre d'affichage des modules complémentaires.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                      Nombre de colonnes
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([1, 2, 3] as const).map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => {
                            setHasUnsavedChanges(true);
                            setDraft(prev => ({
                              ...prev,
                              complementaryModules: { ...prev.complementaryModules, columns: col }
                            }));
                          }}
                          className={`py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                            draft.complementaryModules.columns === col
                              ? 'bg-[#D4AF37] text-black font-black'
                              : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                          }`}
                        >
                          {col} col.
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                      Densité des cartes
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            complementaryModules: { ...prev.complementaryModules, density: 'compact' }
                          }));
                        }}
                        className={`py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.complementaryModules.density === 'compact'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Compacte
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setDraft(prev => ({
                            ...prev,
                            complementaryModules: { ...prev.complementaryModules, density: 'comfortable' }
                          }));
                        }}
                        className={`py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                          draft.complementaryModules.density === 'comfortable'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-white/5 light:bg-white text-gray-400 border border-gray-800 light:border-[#E5E0D5]'
                        }`}
                      >
                        Standard
                      </button>
                    </div>
                  </div>
                </div>

                {/* Liste ordonnée des 4 modules complémentaires */}
                <div className="space-y-2">
                  {orderedComplementaryItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                            {item.label}
                          </span>
                          <span className="text-[10px] text-gray-400 block truncate">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveComplementaryItem(idx, 'up')}
                          className="w-8 h-8 rounded-lg bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedComplementaryItems.length - 1}
                          onClick={() => handleMoveComplementaryItem(idx, 'down')}
                          className="w-8 h-8 rounded-lg bg-white/5 light:bg-white border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleComplementaryItem(item.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-black uppercase cursor-pointer ${
                            item.enabled
                              ? 'bg-emerald-500/20 text-emerald-300 light:text-emerald-800 border border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-300 light:text-rose-800 border border-rose-500/40'
                          }`}
                        >
                          {item.enabled ? 'Actif' : 'Masqué'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PANNEAU 3 : CONTRÔLE DE LA BARRE DE NAVIGATION & DISPOSITION PC */}
          {activeSubPanel === 'navigation' && (
            <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-white border border-gray-800/80 light:border-[#E5E0D5] space-y-5">
              {/* Interrupteur Souverain appConfig/navigation : "top" (défaut) vs "bottom" */}
              <div className="p-4 rounded-2xl bg-[#111520] light:bg-[#FAF7F0] border border-[#D4AF37]/30 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#D4AF37] font-mono">
                      Interrupteur Navigation Mobile (appConfig/navigation)
                    </h4>
                    <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5">
                      Choisit entre la barre d&apos;onglets en haut (style Facebook + carré rouge Signaler dans l&apos;en-tête) et la barre du bas (BottomNav).
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-mono font-black uppercase">
                    Actif : {navBarPosition === 'top' ? 'TOP (Barre en haut)' : 'BOTTOM (Barre en bas)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isSavingNavBarPos}
                    onClick={() => handleToggleNavBarPosition('top')}
                    data-testid="founder-nav-switch-top"
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      navBarPosition === 'top'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-md'
                        : 'bg-black/40 light:bg-white border-gray-800 light:border-[#E5E0D5]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase font-mono text-[#171513] dark:text-white">
                        Barre en haut (&quot;top&quot; — Défaut)
                      </span>
                      {navBarPosition === 'top' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-black text-[9px] font-mono font-black">
                          ACTIF
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 light:text-[#57524D] mt-1 leading-relaxed">
                      4 onglets sous l&apos;en-tête (Accueil, Carte, Sentinelles, Notifications), carré rouge Signaler en haut, barre du bas endormie (--afrisos-bottom-nav-h: 0px).
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={isSavingNavBarPos}
                    onClick={() => handleToggleNavBarPosition('bottom')}
                    data-testid="founder-nav-switch-bottom"
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      navBarPosition === 'bottom'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-md'
                        : 'bg-black/40 light:bg-white border-gray-800 light:border-[#E5E0D5]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase font-mono text-[#171513] dark:text-white">
                        Barre en bas (&quot;bottom&quot; — BottomNav)
                      </span>
                      {navBarPosition === 'bottom' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-black text-[9px] font-mono font-black">
                          ACTIF
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 light:text-[#57524D] mt-1 leading-relaxed">
                      Réactive la barre du bas (BottomNav) avec le bouton central &quot;+&quot; et recale automatiquement la hauteur --afrisos-bottom-nav-h.
                    </p>
                  </button>
                </div>
              </div>

              <div className="border-b border-gray-800/60 light:border-[#E5E0D5] pb-3">
                <h4 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-[#D4AF37]" />
                  <span>Contrôle de la Barre de Navigation (BottomNav) & Carte PC</span>
                </h4>
                <p className="text-xs text-gray-400 light:text-[#6B6661] mt-0.5">
                  Configurez le mode de présentation de la barre de navigation existante sans créer de doublon ni déconnecter de destination.
                </p>
              </div>

              {/* Choix du mode : Fixe en bas vs Flottant */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setHasUnsavedChanges(true);
                    setDraft(prev => ({
                      ...prev,
                      navigation: { ...prev.navigation, mode: 'fixed' }
                    }));
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                    draft.navigation.mode === 'fixed'
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-md'
                      : 'bg-black/40 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase font-mono text-[#171513] dark:text-white">
                      1. Mode fixe en bas
                    </span>
                    {draft.navigation.mode === 'fixed' && (
                      <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-black text-[9px] font-mono font-black">
                        SÉLECTIONNÉ
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-relaxed">
                    La barre est attachée sur toute la largeur au bas de l'écran avec prise en charge de la zone de sécurité Android et décalage automatique du bouton SOS.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHasUnsavedChanges(true);
                    setDraft(prev => ({
                      ...prev,
                      navigation: { ...prev.navigation, mode: 'floating' }
                    }));
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                    draft.navigation.mode === 'floating'
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-md'
                      : 'bg-black/40 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase font-mono text-[#171513] dark:text-white">
                      2. Mode flottant
                    </span>
                    {draft.navigation.mode === 'floating' && (
                      <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-black text-[9px] font-mono font-black">
                        SÉLECTIONNÉ
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-relaxed">
                    La barre est visuellement détachée du bord inférieur sous forme de capsule arrondie centrée avec espacement maîtrisé.
                  </p>
                </button>
              </div>

              {/* Option de pliage de la barre inférieure */}
              <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">
                    Poignée de repli de la barre inférieure
                  </span>
                  <span className="text-[11px] text-gray-400 light:text-[#6B6661]">
                    Permet à l'utilisateur de replier temporairement la barre de navigation sur petit écran.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHasUnsavedChanges(true);
                    setDraft(prev => ({
                      ...prev,
                      navigation: {
                        ...prev.navigation,
                        showCollapseToggle: !prev.navigation.showCollapseToggle
                      }
                    }));
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono font-black uppercase cursor-pointer ${
                    draft.navigation.showCollapseToggle
                      ? 'bg-emerald-500/20 text-emerald-300 light:text-emerald-800 border border-emerald-500/40'
                      : 'bg-gray-700/40 text-gray-400 border border-gray-700'
                  }`}
                >
                  {draft.navigation.showCollapseToggle ? 'Activée' : 'Masquée'}
                </button>
              </div>

              {/* Comportement du Tiroir Carte sur PC */}
              <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">
                    Tiroir Carte & Alertes à droite (Disposition PC)
                  </span>
                  <span className="text-[11px] text-gray-400 light:text-[#6B6661]">
                    Choisissez l'état initial du panneau latéral droit contenant la carte en direct sur PC.
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'auto' as const,
                      label: 'Automatique (Recommandé)',
                      desc: 'Déplié sur grand écran PC (≥1280px), plié sur téléphone en mode PC'
                    },
                    {
                      id: 'open' as const,
                      label: 'Déplié par défaut',
                      desc: 'Ouvert dès 900px avec bouton Plier sur le bord'
                    },
                    {
                      id: 'collapsed' as const,
                      label: 'Plié par défaut',
                      desc: 'Plié à droite pour maximiser le fil central'
                    }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setHasUnsavedChanges(true);
                        setDraft(prev => ({
                          ...prev,
                          navigation: { ...prev.navigation, pcRightDrawerDefault: opt.id }
                        }));
                      }}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        draft.navigation.pcRightDrawerDefault === opt.id
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                          : 'bg-white/5 light:bg-white border-gray-800 light:border-[#E5E0D5]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#171513] dark:text-white block">
                        {opt.label}
                      </span>
                      <span className="text-[10px] text-gray-400 block mt-0.5 leading-snug">
                        {opt.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* COLONNE DROITE : APERÇU EN DIRECT AVANT PUBLICATION */}
        <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-4">
          <div className="p-4 rounded-3xl bg-[#080B12] light:bg-white border-2 border-[#D4AF37]/50 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-gray-800/80 light:border-[#E5E0D5] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-mono font-black uppercase text-[#D4AF37] light:text-[#8A6A12]">
                  Aperçu Temps Réel ({activeDeviceTab === 'pc' ? 'Disposition PC' : 'Android'})
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveDeviceTab('android')}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                    activeDeviceTab === 'android'
                      ? 'bg-[#D4AF37] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Android
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDeviceTab('pc')}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                    activeDeviceTab === 'pc'
                      ? 'bg-[#D4AF37] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  PC
                </button>
              </div>
            </div>

            {/* SIMULATEUR VISUEL FIDÈLE */}
            {activeDeviceTab === 'android' ? (
              /* Cadre Smartphone Android */
              <div className="mx-auto w-full max-w-[350px] h-[540px] rounded-[32px] bg-[#050505] light:bg-[#FBF9F4] border-4 border-gray-800 light:border-[#D5CEBF] shadow-2xl flex flex-col overflow-hidden relative">
                {/* Header miniature */}
                <div className="px-3.5 py-2.5 bg-[#0A0D14] light:bg-white border-b border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
                    <span className="text-[11px] font-black font-serif text-white light:text-[#171513]">
                      AfriSOS • Abidjan
                    </span>
                  </div>
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                    Direct
                  </span>
                </div>

                {/* Corps défilant avec les sections dans l'ordre exact configuré */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 pb-24">
                  {currentEditingSections.filter(s => s.enabled).length === 0 ? (
                    <div className="p-6 text-center text-xs text-gray-400">
                      Toutes les sections facultatives sont masquées. Le bouton SOS reste actif.
                    </div>
                  ) : (
                    currentEditingSections.map(sec => renderPreviewSectionBlock(sec))
                  )}
                </div>

                {/* Bouton SOS Rond Flottant (Toujours protégé) */}
                <div
                  className={`absolute right-3 z-20 ${
                    draft.navigation.mode === 'fixed' ? 'bottom-16' : 'bottom-18'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-red-700 via-red-600 to-amber-600 border-2 border-red-300 shadow-xl flex flex-col items-center justify-center text-white">
                    <ShieldAlert className="w-4 h-4" />
                    <span className="text-[7px] font-black leading-none">SOS</span>
                  </div>
                </div>

                {/* Barre de navigation inférieure (Fixe vs Flottante) */}
                <div
                  className={`absolute bottom-0 left-0 right-0 z-10 flex flex-col items-center ${
                    draft.navigation.mode === 'fixed' ? 'pb-0' : 'pb-2 px-3'
                  }`}
                >
                  <div
                    className={
                      draft.navigation.mode === 'fixed'
                        ? 'w-full bg-[#080B12] light:bg-white border-t border-gray-800 light:border-[#E5E0D5] py-2 px-3 flex items-center justify-between'
                        : 'w-full rounded-full bg-[#080B12] light:bg-white border border-gray-700 light:border-[#E5E0D5] py-1.5 px-3 shadow-xl flex items-center justify-between'
                    }
                  >
                    <span className="text-[9px] font-bold text-[#D4AF37] flex flex-col items-center">
                      <Home className="w-3.5 h-3.5" />
                      <span>Accueil</span>
                    </span>
                    <span className="text-[9px] text-gray-400 flex flex-col items-center">
                      <MapIcon className="w-3.5 h-3.5" />
                      <span>Carte</span>
                    </span>
                    <span className="w-8 h-8 -mt-4 rounded-full bg-[#D4AF37] text-black flex items-center justify-center font-black shadow-md">
                      +
                    </span>
                    <span className="text-[9px] text-gray-400 flex flex-col items-center">
                      <SatelliteDish className="w-3.5 h-3.5" />
                      <span>Sentinelles</span>
                    </span>
                    <span className="text-[9px] text-gray-400 flex flex-col items-center">
                      <Bell className="w-3.5 h-3.5" />
                      <span>Alertes</span>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* Cadre PC (Menu gauche + Fil central + Tiroir Carte pliable à droite) */
              <div className="w-full h-[500px] rounded-2xl bg-[#050505] light:bg-[#F5F1E8] border-2 border-gray-800 light:border-[#D5CEBF] flex overflow-hidden relative">
                {/* 1. Menu latéral gauche PC */}
                <div className="w-28 bg-[#0A0D14] light:bg-white border-r border-gray-800 light:border-[#E5E0D5] p-2.5 flex flex-col justify-between shrink-0">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black text-[#D4AF37] truncate">AfriSOS PC</div>
                    <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] text-[9px] font-bold">
                      Accueil
                    </div>
                    <div className="p-1.5 rounded-lg text-gray-400 text-[9px]">Carte Live</div>
                    <div className="p-1.5 rounded-lg text-gray-400 text-[9px]">Sentinelles</div>
                    <div className="p-1.5 rounded-lg text-gray-400 text-[9px]">Publications</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-[#D4AF37] text-black text-[9px] font-black text-center">
                    + Signaler
                  </div>
                </div>

                {/* 2. Colonne centrale PC */}
                <div className="flex-1 flex flex-col min-w-0 bg-[#050505] light:bg-[#FBF9F4] relative">
                  <div className="px-3 py-2 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between text-[10px] font-bold">
                    <span>Fil Central PC ({currentEditingSections.filter(s => s.enabled).length} sections)</span>
                    <button
                      type="button"
                      onClick={() => setPreviewRightDrawerOpen(!previewRightDrawerOpen)}
                      className="px-2 py-0.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] text-[9px] font-mono cursor-pointer"
                    >
                      {previewRightDrawerOpen ? 'Plier Carte →' : '← Déplier Carte'}
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2 pb-16">
                    {currentEditingSections.map(sec => renderPreviewSectionBlock(sec))}
                  </div>
                  {/* SOS Flottant PC */}
                  <div className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-red-600 border-2 border-red-300 shadow-lg flex items-center justify-center text-[8px] font-black text-white">
                    SOS
                  </div>
                </div>

                {/* 3. Tiroir Carte à droite pliable */}
                {previewRightDrawerOpen && (
                  <div className="w-32 bg-[#0A0D14] light:bg-white border-l border-gray-800 light:border-[#E5E0D5] p-2 flex flex-col justify-between shrink-0">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black text-[#D4AF37]">Tiroir Carte</span>
                        <button
                          type="button"
                          onClick={() => setPreviewRightDrawerOpen(false)}
                          className="text-[8px] px-1.5 py-0.5 rounded bg-white/10 text-gray-300 cursor-pointer"
                        >
                          Plier
                        </button>
                      </div>
                      <div className="h-28 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-center text-[9px] text-emerald-300 text-center p-1">
                        🗺️ Carte interactive
                      </div>
                    </div>
                    <div className="text-[8px] text-gray-400">
                      Défaut : {draft.navigation.pcRightDrawerDefault}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="text-[11px] text-gray-400 light:text-[#6B6661] flex items-center justify-between pt-1">
              <span>
                 Mode nav : <strong className="text-[#D4AF37]">{draft.navigation.mode === 'fixed' ? 'Fixe en bas' : 'Flottant'}</strong>
              </span>
              <span>
                Dernière modif : {new Date(publishedConfig.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
