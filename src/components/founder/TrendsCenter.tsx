import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Info,
  Plus,
  Trash2,
  Edit3,
  Send,
  Upload,
  Image as ImageIcon,
  Video as VideoIcon,
  Bell,
  Rocket
} from 'lucide-react';
import { TrendsService, DEFAULT_TRENDS_CONFIG } from '../../services/TrendsService';
import { FounderAnnouncementService } from '../../services/FounderAnnouncementService';
import { TrendsConfig, PinnedTrend, FounderAnnouncement, AnnouncementType, AnnouncementStatus, AnnouncementFeature } from '../../types';
import { useUnifiedFeed, VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { Incident, CitizenPublication, Alert } from '../../types';
import { auth } from '../../config/firebase';
import { MediaUploadService } from '../../services/MediaUploadService';
import { subscribeToContactSettings } from '../../services/contactConfigService';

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
  const [activeSubTab, setActiveSubTab] = useState<'config' | 'announcements'>('config');

  // CONFIGURATION DES TENDANCES
  const [config, setConfig] = useState<TrendsConfig>(DEFAULT_TRENDS_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<VigilanceFeedItem | null>(null);
  const [pinExpirationDate, setPinExpirationDate] = useState<string>('');

  // ANNONCES DU FONDATEUR
  const [announcements, setAnnouncements] = useState<FounderAnnouncement[]>([]);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Partial<FounderAnnouncement> | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [notifConfirmId, setNotifConfirmId] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  // Features temp list pour le formulaire
  const [featureTitleInput, setFeatureTitleInput] = useState('');
  const [featureDescInput, setFeatureDescInput] = useState('');

  // Unification du flux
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

  const [contactEmail, setContactEmail] = useState<string>('');

  // Souscriptions temps réel
  useEffect(() => {
    setIsLoading(true);
    const unsubConfig = TrendsService.subscribeConfig((newConfig) => {
      setConfig(newConfig);
      setIsLoading(false);
    });

    const unsubAnnouncements = FounderAnnouncementService.subscribeAnnouncements((items) => {
      setAnnouncements(items);
    }, true); // true = inclure les brouillons pour le Fondateur

    const unsubContact = subscribeToContactSettings((settings) => {
      setContactEmail(settings?.email?.trim() || '');
    });

    return () => {
      unsubConfig();
      unsubAnnouncements();
      unsubContact();
    };
  }, []);

  const founderEmail = auth.currentUser?.email || (contactEmail || 'Contact non configuré');

  // Sauvegarde globale de la config tendances
  const handleSaveConfig = async (newPartial: Partial<TrendsConfig>) => {
    setIsSaving(true);
    setSaveStatus(null);
    const updated = { ...config, ...newPartial };
    const res = await TrendsService.saveConfig(updated, founderEmail);
    setIsSaving(false);

    if (res.success) {
      setSaveStatus({ type: 'success', message: 'Paramètres du module Tendances enregistrés avec succès !' });
      if (onAddAuditLog) {
        onAddAuditLog('UPDATE_TRENDS_CONFIG', 'publicConfig/trends', `Mise à jour par ${founderEmail}`);
      }
      setTimeout(() => setSaveStatus(null), 4000);
    } else {
      setSaveStatus({ type: 'error', message: res.error || 'Erreur lors de la sauvegarde.' });
    }
  };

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

  // Épinglage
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

  const handleUnpinItem = (pubId: string) => {
    const updatedPinned = config.pinned.filter(p => p.pubId !== pubId);
    handleSaveConfig({ pinned: updatedPinned });
  };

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

  const handleHideItem = (pubId: string) => {
    const newHidden = Array.from(new Set([...config.hidden, pubId]));
    const newPinned = config.pinned.filter(p => p.pubId !== pubId);
    handleSaveConfig({ hidden: newHidden, pinned: newPinned });
  };

  const handleUnhideItem = (pubId: string) => {
    const newHidden = config.hidden.filter(id => id !== pubId);
    handleSaveConfig({ hidden: newHidden });
  };

  // Liste des annonces actives publiées
  const publishedAnnouncements = useMemo(() => {
    const now = new Date().toISOString();
    return announcements.filter(a => a.status === 'published' && (!a.endAt || a.endAt >= now));
  }, [announcements]);

  // Tendances actives calculées
  const activeTrendList = useMemo(() => {
    const pinnedMap = new Map(config.pinned.map(p => [p.pubId, p]));
    const hiddenSet = new Set(config.hidden);
    const now = Date.now();

    // 1. Annonces prioritaires du Fondateur (max 2)
    const priorityAnnouncements = publishedAnnouncements
      .filter(a => a.priority)
      .slice(0, 2);

    // 2. Épinglées valides
    const pinnedItems: { item: VigilanceFeedItem; isPinned: boolean; pinnedOrder?: number; score: number; confirmations: number }[] = [];
    config.pinned.forEach(p => {
      if (p.expiresAt && new Date(p.expiresAt).getTime() < now) return;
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

    // 3. Automatiques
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

    const combined = [...pinnedItems, ...autoItems].slice(0, Math.max(1, config.maxCards - priorityAnnouncements.length));
    return { priorityAnnouncements, combined };
  }, [config, feedItems, publishedAnnouncements]);

  const candidateItems = useMemo(() => {
    const pinnedSet = new Set(config.pinned.map(p => p.pubId));
    return feedItems.filter(f => {
      const targetId = f.publicationData?.id || f.incidentData?.id || f.id;
      return !pinnedSet.has(targetId) && f.status !== 'RESOLVED';
    });
  }, [config.pinned, feedItems]);

  // ANNONCES : Gestion du formulaire
  const handleOpenCreateAnnouncement = () => {
    setEditingAnnouncement({
      title: '',
      summary: '',
      body: '',
      type: 'INFO',
      priority: false,
      status: 'published',
      mediaUrl: null,
      ctaLabel: null,
      ctaRoute: null,
      versionTag: '',
      plannedDate: '',
      features: []
    });
  };

  const handleAddFeature = () => {
    if (!featureTitleInput.trim()) return;
    const currentFeats = editingAnnouncement?.features || [];
    setEditingAnnouncement(prev => ({
      ...prev,
      features: [...currentFeats, { title: featureTitleInput.trim(), description: featureDescInput.trim() }]
    }));
    setFeatureTitleInput('');
    setFeatureDescInput('');
  };

  const handleRemoveFeature = (index: number) => {
    const currentFeats = editingAnnouncement?.features || [];
    setEditingAnnouncement(prev => ({
      ...prev,
      features: currentFeats.filter((_, i) => i !== index)
    }));
  };

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingMedia(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const targetFolder = isVideo ? 'announcements/videos' : 'announcements/images';
      const res = await MediaUploadService.uploadFile(file, targetFolder);
      if (res.success && res.mediaUrl) {
        setEditingAnnouncement(prev => ({ ...prev, mediaUrl: res.mediaUrl }));
        setSaveStatus({ type: 'success', message: 'Média de l\'annonce téléversé avec succès !' });
      } else {
        setSaveStatus({ type: 'error', message: res.error || 'Erreur lors du téléversement du média.' });
      }
    } catch (err: any) {
      setSaveStatus({ type: 'error', message: err?.message || 'Échec téléversement.' });
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleSaveAnnouncement = async () => {
    if (!editingAnnouncement?.title?.trim() || !editingAnnouncement?.summary?.trim()) {
      setSaveStatus({ type: 'error', message: 'Veuillez saisir au moins le titre et le résumé de l\'annonce.' });
      return;
    }

    setIsSaving(true);
    const res = await FounderAnnouncementService.saveAnnouncement(
      editingAnnouncement as any,
      founderEmail
    );
    setIsSaving(false);

    if (res.success) {
      setSaveStatus({ type: 'success', message: 'Annonce enregistrée et publiée avec succès !' });
      setEditingAnnouncement(null);
      if (onAddAuditLog) {
        onAddAuditLog('SAVE_ANNOUNCEMENT', `founderAnnouncements/${res.id}`, `Annonce "${editingAnnouncement.title}" enregistrée par ${founderEmail}`);
      }
      setTimeout(() => setSaveStatus(null), 4000);
    } else {
      setSaveStatus({ type: 'error', message: res.error || 'Erreur lors de l\'enregistrement de l\'annonce.' });
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer cette annonce ?')) {
      const res = await FounderAnnouncementService.deleteAnnouncement(id, founderEmail);
      if (res.success) {
        setSaveStatus({ type: 'success', message: 'Annonce supprimée.' });
        setTimeout(() => setSaveStatus(null), 3000);
      }
    }
  };

  const handleSendNotificationConfirm = async (id: string) => {
    setNotifConfirmId(null);
    setIsSaving(true);
    const res = await FounderAnnouncementService.markAsNotified(id, founderEmail);
    setIsSaving(false);

    if (res.success) {
      setSaveStatus({ type: 'success', message: 'Notification enregistrée pour cette annonce.' });
    } else {
      setSaveStatus({ type: 'error', message: res.error || 'Échec d\'envoi de la notification.' });
    }
    setTimeout(() => setSaveStatus(null), 4000);
  };

  return (
    <div className="space-y-6 text-[#171513] dark:text-white select-none">
      
      {/* EN-TÊTE PRINCIPAL ET SUB-TABS */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--gold)]/10 border border-[var(--gold)]/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-[var(--gold)]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                <span>MODULE TENDANCES & ANNONCES</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase border ${
                  config.enabled 
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                }`}>
                  {config.enabled ? 'ACTIF SUR L\'ACCUEIL' : 'DÉSACTIVÉ'}
                </span>
              </h2>
              <p className="text-xs text-[#57524D] dark:text-gray-400 font-sans">
                Épinglage souverain, directives prioritaires et carrousel d'accueil.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={isSaving}
              className={`px-3.5 py-2 rounded-xl font-mono text-xs font-black uppercase tracking-wider flex items-center gap-2 border cursor-pointer active:scale-95 transition-all ${
                config.enabled
                  ? 'bg-emerald-500 text-white border-emerald-600'
                  : 'bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${config.enabled ? 'bg-white' : 'bg-gray-400'}`} />
              <span>{config.enabled ? 'Section Active' : 'Section Désactivée'}</span>
            </button>
          </div>
        </div>

        {/* NAVIGATION SUB-TABS */}
        <div className="flex items-center gap-2 pt-2 border-t border-gray-200 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('config')}
            className={`px-4 py-2 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'config'
                ? 'bg-[var(--gold)] text-black shadow-md'
                : 'bg-[#FAF7F0] dark:bg-black/30 text-gray-700 dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>🔥 Carrousel & Épinglage</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('announcements')}
            className={`px-4 py-2 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'announcements'
                ? 'bg-[var(--gold)] text-black shadow-md'
                : 'bg-[#FAF7F0] dark:bg-black/30 text-gray-700 dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-800'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>📢 Annonces du Fondateur ({announcements.length})</span>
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

      {/* MODAL CONFIRMATION DÉSACTIVATION */}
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
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold"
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

      {/* SUB-TAB 1 : CARROUSEL & ÉPINGLAGE */}
      {activeSubTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            
            {/* TENDANCES ACTIVES (AVEC PRIORITAIRES FONDATEUR EN PREMIER) */}
            <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--gold)]" />
                  <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white">
                    Tendances Diffusées ({activeTrendList.priorityAnnouncements.length + activeTrendList.combined.length}/{config.maxCards})
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                  Aperçu temps réel
                </span>
              </div>

              {/* ANNONCES PRIORITAIRES DU FONDATEUR EN PREMIER */}
              {activeTrendList.priorityAnnouncements.length > 0 && (
                <div className="space-y-2.5 border-b border-gray-200 dark:border-gray-800 pb-3">
                  <span className="text-[10px] font-mono font-extrabold text-red-500 uppercase tracking-wider block">
                    🚨 Annonces Prioritaires Souveraines (Plafonnées à 2) :
                  </span>
                  {activeTrendList.priorityAnnouncements.map((pAnn) => (
                    <div key={pAnn.id} className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-red-600 text-white uppercase tracking-wider">
                          🚨 À LA UNE • ANNONCE FONDATEUR
                        </span>
                        <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">{pAnn.title}</h4>
                        <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">{pAnn.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('announcements')}
                        className="px-2.5 py-1 rounded-xl bg-red-500/20 text-red-600 dark:text-red-300 font-mono text-[10px] font-bold border border-red-500/30 shrink-0"
                      >
                        Gérer
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* AUTRES TENDANCES */}
              <div className="space-y-3">
                {activeTrendList.combined.map(({ item, isPinned, pinnedOrder, score, confirmations }, idx) => {
                  const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
                  const displayIndex = activeTrendList.priorityAnnouncements.length + idx + 1;
                  return (
                    <div 
                      key={`${item.id}-${idx}`}
                      className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 group hover:border-[var(--gold)]/50 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-lg bg-[var(--gold)]/10 text-[var(--gold)] font-mono text-xs font-black flex items-center justify-center shrink-0">
                          #{displayIndex}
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

                          <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">{item.title}</h4>
                          <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">{item.authorName} • {item.locationName}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isPinned && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMovePinned(targetId, 'up')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePinned(targetId, 'down')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUnpinItem(targetId)}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold border border-amber-500/20"
                            >
                              Désépingler
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleHideItem(targetId)}
                          className="px-2 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 font-mono text-[10px] font-bold border border-red-500/20 flex items-center gap-1"
                        >
                          <EyeOff className="w-3 h-3" /> Masquer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* PUBLICATIONS CANDIDATES */}
            <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
              <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white">
                Publications Candidates Récentes ({candidateItems.length})
              </h3>

              <div className="space-y-2.5 max-h-[300px] overflow-y-auto no-scrollbar">
                {candidateItems.slice(0, 10).map((cand) => {
                  const targetId = cand.publicationData?.id || cand.incidentData?.id || cand.id;
                  const confs = TrendsService.getHumanConfirmationsCount(cand);
                  const isHidden = config.hidden.includes(targetId);

                  return (
                    <div key={cand.id} className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800/60 flex items-center justify-between gap-3 text-xs">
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
                            className="px-2.5 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 font-mono text-[10px] font-bold"
                          >
                            Réintégrer
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedCandidate(cand)}
                            className="px-2.5 py-1.5 rounded-xl bg-[var(--gold)]/15 text-[#8A6A12] dark:text-[var(--gold)] border border-[var(--gold)]/30 font-mono text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                          >
                            <Pin className="w-3 h-3" /> Mettre en tendance
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RÉGLAGES AUTOMATIQUES */}
          <div className="space-y-6">
            <div className="p-5 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800/80 space-y-4">
              <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                <Sliders className="w-4 h-4 text-[var(--gold)]" /> Réglages de l'Automatique
              </h3>

              <div className="space-y-4 text-xs font-mono">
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

                <div className="space-y-1.5">
                  <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                    Seuil min. de confirmations humaines :
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={config.autoMinConfirmations}
                    onChange={(e) => handleSaveConfig({ autoMinConfirmations: parseInt(e.target.value) || 1 })}
                    className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                    Fenêtre d'âge max. (en heures) :
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={config.autoWindowHours}
                    onChange={(e) => handleSaveConfig({ autoWindowHours: parseInt(e.target.value) || 1 })}
                    className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  />
                </div>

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
                    className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  />
                </div>

                <div className="pt-2 border-t border-gray-200 dark:border-gray-800 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(config.includeRaphaelSummary)}
                      onChange={(e) => handleSaveConfig({ includeRaphaelSummary: e.target.checked })}
                      className="rounded border-gray-300 text-[var(--gold)]"
                    />
                    <span className="text-[11px] font-sans">Inclure le Sommaire Raphaël AI</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(config.includeEditorial)}
                      onChange={(e) => handleSaveConfig({ includeEditorial: e.target.checked })}
                      className="rounded border-gray-300 text-[var(--gold)]"
                    />
                    <span className="text-[11px] font-sans">Inclure le Message Éditorial Souverain</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2 : ANNONCES DU FONDATEUR */}
      {activeSubTab === 'announcements' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-mono font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[var(--gold)]" /> Gestion des Directives & Annonces
            </h3>

            <button
              type="button"
              onClick={handleOpenCreateAnnouncement}
              className="px-4 py-2 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md hover:brightness-110 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" /> Nouvelle Annonce
            </button>
          </div>

          {/* FORMULAIRE D'ÉDITION OU CRÉATION D'ANNONCE */}
          {editingAnnouncement && (
            <div className="p-6 rounded-3xl bg-white dark:bg-[#070A10] border-2 border-[var(--gold)]/50 shadow-xl space-y-5 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
                <h4 className="text-xs font-mono font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-[var(--gold)]" />
                  {editingAnnouncement.id ? 'Éditer l\'Annonce' : 'Nouvelle Annonce du Fondateur'}
                </h4>
                <button onClick={() => setEditingAnnouncement(null)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Titre de l'Annonce *</label>
                  <input
                    type="text"
                    placeholder="Ex: Déploiement de la Mise à jour v1.5.0 — Nouvelles cartes interactives"
                    value={editingAnnouncement.title || ''}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Type d'Annonce</label>
                  <select
                    value={editingAnnouncement.type || 'INFO'}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, type: e.target.value as any }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  >
                    <option value="INFO">📢 INFO (Message Général)</option>
                    <option value="NOUVEAUTE">✨ NOUVEAUTÉ (Disponible)</option>
                    <option value="MISE_A_JOUR_A_VENIR">🚀 MISE À JOUR À VENIR (Feuille de Route)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Statut de Publication</label>
                  <select
                    value={editingAnnouncement.status || 'published'}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, status: e.target.value as any }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  >
                    <option value="published">🟢 Publié (Visible)</option>
                    <option value="draft">🟡 Brouillon (Fondateur Seul)</option>
                  </select>
                </div>

                {/* INTERRUPTEUR PRIORITAIRE */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-red-500/10 border border-red-500/20 md:col-span-2">
                  <div className="space-y-0.5">
                    <span className="font-bold text-red-500 text-xs uppercase flex items-center gap-1.5">
                      🚨 Tendance Prioritaire "À LA UNE"
                    </span>
                    <p className="text-[10px] font-sans text-gray-400">
                      Sera affichée en toute première position dans les tendances (plafonné à 2 annonces prioritaires).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(editingAnnouncement.priority)}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, priority: e.target.checked }))}
                    className="w-5 h-5 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Résumé / Extrait Carte *</label>
                  <input
                    type="text"
                    placeholder="Courte phrase synthétique affichée sur la carte de tendance..."
                    value={editingAnnouncement.summary || ''}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, summary: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Corps Complet de la Fiche Fiche</label>
                  <textarea
                    rows={4}
                    placeholder="Description détaillée de l'annonce ou de la directive..."
                    value={editingAnnouncement.body || ''}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, body: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white font-sans"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Tag Version (Optionnel)</label>
                  <input
                    type="text"
                    placeholder="Ex: v1.5.0"
                    value={editingAnnouncement.versionTag || ''}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, versionTag: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Date Prévue (Optionnel)</label>
                  <input
                    type="text"
                    placeholder="Ex: Octobre 2026 / 15 Octobre"
                    value={editingAnnouncement.plannedDate || ''}
                    onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, plannedDate: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                  />
                </div>

                {/* MÉDIA IMAGE / VIDÉO */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">Illustration Média (Image ou Courte Vidéo)</label>
                  <div className="flex items-center gap-3">
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleUploadMedia}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={() => mediaInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 text-xs font-mono font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[var(--gold)]" />
                      <span>{isUploadingMedia ? 'Téléversement en cours...' : 'Ajouter une Image / Vidéo'}</span>
                    </button>

                    {editingAnnouncement.mediaUrl && (
                      <span className="text-[10px] text-emerald-500 font-mono font-bold truncate">
                        ✓ Média lié
                      </span>
                    )}
                  </div>
                </div>

                {/* AU PROGRAMME / FEATURES */}
                <div className="space-y-2 md:col-span-2 pt-2 border-t border-gray-200 dark:border-gray-800">
                  <label className="text-[10px] text-gray-400 uppercase font-bold block">
                    Points "Au Programme" / Fonctionnalités
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Titre du point..."
                      value={featureTitleInput}
                      onChange={(e) => setFeatureTitleInput(e.target.value)}
                      className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Description du point..."
                      value={featureDescInput}
                      onChange={(e) => setFeatureDescInput(e.target.value)}
                      className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-xs font-mono font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter ce point
                  </button>

                  <div className="space-y-1.5 pt-2">
                    {(editingAnnouncement.features || []).map((feat, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800 text-xs">
                        <div>
                          <span className="font-bold text-[#171513] dark:text-white">{feat.title}</span>
                          <p className="text-[10px] text-gray-400">{feat.description}</p>
                        </div>
                        <button onClick={() => handleRemoveFeature(idx)} className="text-red-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAnnouncement(null)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveAnnouncement}
                  className="flex-1 py-2.5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 cursor-pointer"
                >
                  {isSaving ? 'Enregistrement...' : 'Enregistrer et Publier'}
                </button>
              </div>
            </div>
          )}

          {/* LISTE DES ANNONCES EXISTANTES */}
          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="p-8 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-2">
                <Megaphone className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="text-xs text-gray-400 italic">Aucune annonce promulguée pour le moment.</p>
              </div>
            ) : (
              announcements.map((ann) => (
                <div key={ann.id} className="p-4 rounded-3xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider border ${
                        ann.status === 'published' 
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                      }`}>
                        {ann.status === 'published' ? '🟢 PUBLIÉ' : '🟡 BROUILLON'}
                      </span>

                      {ann.priority && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-red-500 text-white shadow-sm">
                          🚨 PRIORITAIRE
                        </span>
                      )}

                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {ann.type}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-[#171513] dark:text-white truncate">{ann.title}</h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-400 truncate">{ann.summary}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    {/* BOUTON NOTIFIER DESACTIVÉ PAR DÉFAUT */}
                    <button
                      type="button"
                      disabled={ann.notified || ann.status === 'draft'}
                      onClick={() => setNotifConfirmId(ann.id)}
                      className={`px-3 py-1.5 rounded-xl font-mono text-[10px] font-bold flex items-center gap-1.5 border transition-all ${
                        ann.notified
                          ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 border-gray-300 dark:border-gray-700 cursor-not-allowed'
                          : 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/20 cursor-pointer'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{ann.notified ? 'Notifié' : 'Notifier les utilisateurs'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingAnnouncement(ann)}
                      className="p-2 rounded-xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 text-gray-700 dark:text-gray-200 cursor-pointer"
                      title="Éditer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(ann.id)}
                      className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* CONFIRMATION NOTIFICATION */}
          {notifConfirmId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
              <div className="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#0E131F] border border-[#E5E0D5] dark:border-gray-800 shadow-2xl space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-500">
                  <Bell className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black font-mono text-[#171513] dark:text-white uppercase">
                    Notifier les utilisateurs ?
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 leading-relaxed">
                    Un push de type INFO sera transmis aux abonnés. Cette action ne peut être effectuée qu'une seule fois par annonce.
                  </p>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setNotifConfirmId(null)}
                    className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendNotificationConfirm(notifConfirmId)}
                    className="flex-1 py-2.5 rounded-xl bg-cyan-600 text-white font-mono text-xs font-black uppercase tracking-wider hover:bg-cyan-700 cursor-pointer shadow-md"
                  >
                    Confirmer l'Envoi
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* MODAL D'ÉPINGLAGE CANDIDATE */}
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
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold"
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
