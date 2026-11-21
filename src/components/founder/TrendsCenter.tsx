import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Sparkles, 
  Pin, 
  EyeOff, 
  ArrowUp, 
  ArrowDown, 
  AlertTriangle, 
  Sliders, 
  Megaphone, 
  ThumbsUp, 
  X,
  Plus,
  Trash2,
  Edit3,
  Upload,
  Image as ImageIcon,
  Bell,
  Check
} from 'lucide-react';
import { TrendsService, DEFAULT_TRENDS_CONFIG } from '../../services/TrendsService';
import { FounderAnnouncementService } from '../../services/FounderAnnouncementService';
import { TrendsConfig, PinnedTrend, FounderAnnouncement, Incident, CitizenPublication, Alert } from '../../types';
import { useUnifiedFeed, VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { auth } from '../../config/firebase';
import { MediaUploadService } from '../../services/MediaUploadService';
import { subscribeToContactSettings } from '../../services/contactConfigService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository } from '../../repositories/IncidentRepository';

interface TrendsCenterProps {
  incidents?: Incident[];
  publications?: CitizenPublication[];
  officialAlerts?: Alert[];
  onAddAuditLog?: (action: string, targetId: string, details: string) => void;
}

interface EditingFeedTrendState {
  item: VigilanceFeedItem;
  title: string;
  description: string;
  locationName: string;
  mediaUrl: string;
  posterUrl?: string;
  mediaType: 'PHOTO' | 'VIDEO' | 'TEXT';
  isPinned: boolean;
  expiresAt: string;
}

export const TrendsCenter: React.FC<TrendsCenterProps> = ({
  incidents: propIncidents = [],
  publications: propPublications = [],
  officialAlerts = [],
  onAddAuditLog
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'config' | 'announcements'>('config');

  // CONFIGURATION DES TENDANCES
  const [config, setConfig] = useState<TrendsConfig>(DEFAULT_TRENDS_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Données temps réel locales synchronisées avec les dépôts Firestore
  const [livePublications, setLivePublications] = useState<CitizenPublication[]>(() => PublicationRepository.getAll());
  const [liveIncidents, setLiveIncidents] = useState<Incident[]>(() => IncidentRepository.getAll());

  // Modals
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<VigilanceFeedItem | null>(null);
  const [pinExpirationDate, setPinExpirationDate] = useState<string>('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // ÉDITION D'UNE TENDANCE DU FIL (Publication ou Incident épinglé / auto / candidat)
  const [editingFeedTrend, setEditingFeedTrend] = useState<EditingFeedTrendState | null>(null);
  const [isUploadingFeedMedia, setIsUploadingFeedMedia] = useState(false);
  const feedMediaInputRef = useRef<HTMLInputElement>(null);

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

  const effectivePublications = useMemo(() => {
    if (livePublications.length > 0) return livePublications;
    return propPublications;
  }, [livePublications, propPublications]);

  const effectiveIncidents = useMemo(() => {
    if (liveIncidents.length > 0) return liveIncidents;
    return propIncidents;
  }, [liveIncidents, propIncidents]);

  const { feedItems } = useUnifiedFeed(officialAlerts, effectiveIncidents, effectivePublications, cityPreset, undefined, { includeHidden: true });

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

    const unsubPubs = PublicationRepository.subscribe((pubs) => {
      setLivePublications(pubs);
    });

    const unsubIncs = IncidentRepository.subscribe((incs) => {
      setLiveIncidents(incs);
    });

    return () => {
      unsubConfig();
      unsubAnnouncements();
      unsubContact();
      unsubPubs();
      unsubIncs();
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

    // 1.5. Annonces standards du Fondateur publiées
    const standardAnnouncements = publishedAnnouncements
      .filter(a => !a.priority);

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
    return { priorityAnnouncements, standardAnnouncements, combined };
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
      priority: true,
      status: 'published',
      mediaUrl: null,
      ctaLabel: null,
      ctaRoute: null,
      versionTag: '',
      plannedDate: '',
      features: []
    });
  };

  const handleOpenEditAnnouncement = (ann: FounderAnnouncement) => {
    setEditingAnnouncement({
      ...ann,
      features: Array.isArray(ann.features) ? [...ann.features] : []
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

  const handleUpdateFeature = (index: number, field: 'title' | 'description', value: string) => {
    const currentFeats = [...(editingAnnouncement?.features || [])];
    if (!currentFeats[index]) return;
    currentFeats[index] = { ...currentFeats[index], [field]: value };
    setEditingAnnouncement(prev => ({
      ...prev,
      features: currentFeats
    }));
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
        setSaveStatus({ type: 'success', message: 'Média téléversé et prêt pour la publication !' });
      } else {
        setSaveStatus({ type: 'error', message: res.error || 'Erreur lors du téléversement du média.' });
      }
    } catch (err: any) {
      setSaveStatus({ type: 'error', message: err?.message || 'Échec téléversement.' });
    } finally {
      setIsUploadingMedia(false);
      if (mediaInputRef.current) {
        mediaInputRef.current.value = '';
      }
    }
  };

  const handleSaveAnnouncement = async (forcedStatus?: 'published' | 'draft') => {
    if (!editingAnnouncement?.title?.trim() || !editingAnnouncement?.summary?.trim()) {
      setSaveStatus({ type: 'error', message: 'Veuillez saisir au moins le titre et le résumé de la tendance / annonce.' });
      return;
    }

    const payloadToSave = {
      ...editingAnnouncement,
      status: forcedStatus || editingAnnouncement.status || 'published'
    };

    setIsSaving(true);
    const res = await FounderAnnouncementService.saveAnnouncement(
      payloadToSave as any,
      founderEmail
    );
    setIsSaving(false);

    if (res.success) {
      setSaveStatus({
        type: 'success',
        message: payloadToSave.status === 'published'
          ? 'Tendance / Annonce modifiée et publiée avec succès !'
          : 'Brouillon enregistré avec succès !'
      });
      setEditingAnnouncement(null);
      if (onAddAuditLog) {
        onAddAuditLog('SAVE_ANNOUNCEMENT', `founderAnnouncements/${res.id}`, `Annonce "${payloadToSave.title}" enregistrée par ${founderEmail}`);
      }
      setTimeout(() => setSaveStatus(null), 4000);
    } else {
      setSaveStatus({ type: 'error', message: res.error || 'Erreur lors de l\'enregistrement de l\'annonce.' });
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    setDeleteConfirmId(null);
    const res = await FounderAnnouncementService.deleteAnnouncement(id, founderEmail);
    if (res.success) {
      setSaveStatus({ type: 'success', message: 'Tendance / Annonce supprimée.' });
      setTimeout(() => setSaveStatus(null), 3000);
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

  // ÉDITION COMPLÈTE D'UNE TENDANCE DU FIL (PUBLICATION OU INCIDENT)
  const handleOpenEditFeedTrend = (item: VigilanceFeedItem) => {
    const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
    const pinnedEntry = config.pinned.find(p => p.pubId === targetId);
    const currentMediaUrl = item.mediaUrl || item.publicationData?.mediaUrl || item.incidentData?.mediaUrl || '';
    const currentPosterUrl = item.posterUrl || item.publicationData?.posterUrl || item.incidentData?.posterUrl;
    const isVideo = item.mediaType === 'VIDEO' || currentMediaUrl.includes('/videos/') || currentMediaUrl.endsWith('.mp4');

    setEditingFeedTrend({
      item,
      title: item.publicationData?.title || item.publicationData?.caption || item.incidentData?.title || item.title || '',
      description: item.publicationData?.details || item.incidentData?.description || '',
      locationName: item.publicationData?.location?.addressName || item.incidentData?.location?.addressName || item.locationName || '',
      mediaUrl: currentMediaUrl,
      posterUrl: currentPosterUrl,
      mediaType: isVideo ? 'VIDEO' : (currentMediaUrl ? 'PHOTO' : 'TEXT'),
      isPinned: Boolean(pinnedEntry),
      expiresAt: pinnedEntry?.expiresAt ? new Date(pinnedEntry.expiresAt).toISOString().slice(0, 16) : ''
    });
  };

  const handleUploadFeedTrendMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingFeedTrend) return;

    setIsUploadingFeedMedia(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const isIncident = editingFeedTrend.item.itemType === 'INCIDENT';
      const targetFolder = isIncident
        ? (isVideo ? 'reports/videos' : 'reports/images')
        : (isVideo ? 'publications/videos' : 'publications/images');

      const res = await MediaUploadService.uploadFile(file, targetFolder);
      if (res.success && res.mediaUrl) {
        setEditingFeedTrend(prev => prev ? {
          ...prev,
          mediaUrl: res.mediaUrl!,
          posterUrl: res.posterUrl || prev.posterUrl,
          mediaType: isVideo ? 'VIDEO' : 'PHOTO'
        } : null);
        setSaveStatus({ type: 'success', message: 'Nouveau média téléversé avec succès !' });
      } else {
        setSaveStatus({ type: 'error', message: res.error || 'Erreur lors du téléversement du média.' });
      }
    } catch (err: any) {
      setSaveStatus({ type: 'error', message: err?.message || 'Échec du téléversement.' });
    } finally {
      setIsUploadingFeedMedia(false);
      if (feedMediaInputRef.current) {
        feedMediaInputRef.current.value = '';
      }
    }
  };

  const handleSaveFeedTrend = async () => {
    if (!editingFeedTrend) return;
    if (!editingFeedTrend.title.trim()) {
      setSaveStatus({ type: 'error', message: 'Veuillez saisir un titre ou texte principal pour cette tendance.' });
      return;
    }

    setIsSaving(true);
    try {
      const { item, title, description, locationName, mediaUrl, posterUrl, mediaType, isPinned, expiresAt } = editingFeedTrend;
      const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
      const nowIso = new Date().toISOString();

      if (item.itemType === 'PUBLICATION' && item.publicationData) {
        const pub = item.publicationData;
        const cleanMediaUrl = mediaUrl.trim() || undefined;
        const effectiveMediaType: 'PHOTO' | 'VIDEO' | 'TEXT' = cleanMediaUrl
          ? (mediaType === 'VIDEO' || cleanMediaUrl.includes('/videos/') || cleanMediaUrl.endsWith('.mp4') ? 'VIDEO' : 'PHOTO')
          : 'TEXT';

        const updatedMediaArray = cleanMediaUrl
          ? [{ type: (effectiveMediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO') as 'PHOTO' | 'VIDEO', url: cleanMediaUrl, posterUrl }]
          : [];

        const updatedPub: CitizenPublication = {
          ...pub,
          title: title.trim(),
          caption: title.trim(),
          details: description.trim() || undefined,
          mediaUrl: cleanMediaUrl,
          posterUrl: cleanMediaUrl ? posterUrl : undefined,
          mediaType: effectiveMediaType,
          media: updatedMediaArray,
          status: 'PUBLISHED',
          location: {
            ...(pub.location || {}),
            addressName: locationName.trim() || pub.location?.addressName || 'Abidjan'
          },
          updatedAt: nowIso
        };

        PublicationRepository.update(updatedPub);
      } else if (item.itemType === 'INCIDENT' && item.incidentData) {
        const inc = item.incidentData;
        const cleanMediaUrl = mediaUrl.trim() || undefined;
        const isVideo = mediaType === 'VIDEO' || Boolean(cleanMediaUrl && (cleanMediaUrl.includes('/videos/') || cleanMediaUrl.endsWith('.mp4')));
        const updatedMediaArray = cleanMediaUrl
          ? [{ type: (isVideo ? 'VIDEO' : 'PHOTO') as 'PHOTO' | 'VIDEO', url: cleanMediaUrl, posterUrl }]
          : [];

        await IncidentRepository.update(inc.id, {
          title: title.trim(),
          description: description.trim(),
          mediaUrl: cleanMediaUrl || '',
          posterUrl: cleanMediaUrl ? posterUrl : undefined,
          media: updatedMediaArray,
          location: {
            ...inc.location,
            addressName: locationName.trim() || inc.location.addressName
          },
          updatedAt: nowIso
        });
      }

      // Mise à jour de l'épinglage si demandé
      const currentlyPinned = config.pinned.some(p => p.pubId === targetId);
      if (isPinned) {
        const existingPinned = [...config.pinned];
        const existingOrder = existingPinned.find(p => p.pubId === targetId)?.order;
        const maxOrder = existingPinned.reduce((max, p) => Math.max(max, p.order || 0), 0);
        const newPinnedItem: PinnedTrend = {
          pubId: targetId,
          order: existingOrder ?? (maxOrder + 1),
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null
        };
        const updatedPinned = [...existingPinned.filter(p => p.pubId !== targetId), newPinnedItem];
        const newHidden = config.hidden.filter(id => id !== targetId);
        await TrendsService.saveConfig({ ...config, pinned: updatedPinned, hidden: newHidden }, founderEmail);
      } else if (currentlyPinned && !isPinned) {
        const updatedPinned = config.pinned.filter(p => p.pubId !== targetId);
        await TrendsService.saveConfig({ ...config, pinned: updatedPinned }, founderEmail);
      }

      if (onAddAuditLog) {
        onAddAuditLog('UPDATE_TREND_ITEM', targetId, `Modification et publication de la tendance "${title.trim()}" par ${founderEmail}`);
      }

      setEditingFeedTrend(null);
      setSaveStatus({ type: 'success', message: 'Tendance modifiée et publiée avec succès !' });
      setTimeout(() => setSaveStatus(null), 4000);
    } catch (err: any) {
      setSaveStatus({ type: 'error', message: err?.message || 'Erreur lors de la mise à jour de la tendance.' });
    } finally {
      setIsSaving(false);
    }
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
              <h2 className="text-base sm:text-lg font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2 flex-wrap">
                <span>MODULE ANNONCE OFFICIELLE</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase border ${
                  config.enabled 
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                }`}>
                  {config.enabled ? 'ACTIF SUR L\'ACCUEIL' : 'DÉSACTIVÉ'}
                </span>
              </h2>
              <p className="text-xs text-[#57524D] dark:text-gray-400 font-sans">
                Publiez ou épinglez une annonce officielle en tête du fil citoyen de l'accueil.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleOpenCreateAnnouncement}
              className="px-3.5 py-2 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md hover:brightness-110 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Publier une Annonce</span>
            </button>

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
              <span>{config.enabled ? 'Module Actif' : 'Module Désactivé'}</span>
            </button>
          </div>
        </div>

        {/* NAVIGATION SUB-TABS */}
        <div className="flex items-center gap-2 pt-2 border-t border-gray-200 dark:border-gray-800 flex-wrap">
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
            <span>📢 Annonce Officielle & Épinglage</span>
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
            <span>📜 Annonces Fondateur ({announcements.length})</span>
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

      {/* FORMULAIRE GLOBAL D'ÉDITION / CRÉATION DE TENDANCE FONDATEUR (VISIBLE DEPUIS N'IMPORTE QUEL ONGLET) */}
      {editingAnnouncement && (
        <div className="p-6 rounded-3xl bg-white dark:bg-[#070A10] border-2 border-[var(--gold)] shadow-2xl space-y-5 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
            <h4 className="text-xs sm:text-sm font-mono font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-[var(--gold)]" />
              {editingAnnouncement.id ? 'Modifier la Tendance / Annonce du Fondateur' : 'Nouvelle Tendance / Annonce du Fondateur'}
            </h4>
            <button onClick={() => setEditingAnnouncement(null)} className="p-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-red-500 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Titre de la Tendance / Annonce *</label>
              <input
                type="text"
                placeholder="Ex: 🚨 C’est officiel ! 🇨🇮"
                value={editingAnnouncement.title || ''}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, title: e.target.value }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Catégorie de Tendance</label>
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
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Statut de Publication</label>
              <select
                value={editingAnnouncement.status || 'published'}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, status: e.target.value as any }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
              >
                <option value="published">🟢 Publié (Visible immédiatement)</option>
                <option value="draft">🟡 Brouillon (Fondateur seul)</option>
              </select>
            </div>

            {/* INTERRUPTEUR PRIORITAIRE */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 md:col-span-2">
              <div className="space-y-0.5">
                <span className="font-bold text-red-500 text-xs uppercase flex items-center gap-1.5">
                  🚨 Tendance Prioritaire "À LA UNE"
                </span>
                <p className="text-[10px] font-sans text-[#57524D] dark:text-gray-400">
                  Sera affichée en toute première position dans le carrousel des tendances sur l'accueil.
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
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Sous-titre / Résumé affiché sur la carte de tendance *</label>
              <input
                type="text"
                placeholder="Ex: 🎉 BIENVENUE SUR AFRISOS ! 🇨🇮"
                value={editingAnnouncement.summary || ''}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, summary: e.target.value }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Écrit Complet / Contenu Détaillé de la Tendance</label>
              <textarea
                rows={5}
                placeholder="Rédigez ou modifiez tout le texte de la publication..."
                value={editingAnnouncement.body || ''}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, body: e.target.value }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white font-sans leading-relaxed"
              />
            </div>

            {/* MÉDIA IMAGE / VIDÉO AVEC APERÇU COMPLET ET REMPLACEMENT */}
            <div className="space-y-3 md:col-span-2 p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>Image ou Vidéo de la Tendance</span>
                </label>
                {editingAnnouncement.mediaUrl && (
                  <button
                    type="button"
                    onClick={() => setEditingAnnouncement(prev => ({ ...prev, mediaUrl: null }))}
                    className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Retirer l'image / vidéo
                  </button>
                )}
              </div>

              {editingAnnouncement.mediaUrl ? (
                <div className="relative rounded-2xl overflow-hidden border border-[#E5E0D5] dark:border-gray-800 bg-black/80 max-h-72 flex items-center justify-center">
                  {(editingAnnouncement.mediaUrl.includes('/videos/') || editingAnnouncement.mediaUrl.endsWith('.mp4')) ? (
                    <video
                      src={editingAnnouncement.mediaUrl}
                      controls
                      className="max-h-64 w-auto object-contain rounded-xl"
                    />
                  ) : (
                    <img
                      src={editingAnnouncement.mediaUrl}
                      alt={editingAnnouncement.title || 'Aperçu tendance'}
                      className="max-h-64 w-auto object-contain rounded-xl"
                    />
                  )}
                </div>
              ) : (
                <div className="p-6 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-center text-gray-400 text-xs">
                  Aucune image ou vidéo sélectionnée pour le moment.
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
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
                  onClick={() => {
                    if (mediaInputRef.current) mediaInputRef.current.value = '';
                    mediaInputRef.current?.click();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[var(--gold)] text-black hover:brightness-110 text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {isUploadingMedia
                      ? 'Téléversement en cours...'
                      : editingAnnouncement.mediaUrl
                        ? 'Changer l\'Image / Vidéo'
                        : 'Téléverser une Image / Vidéo'}
                  </span>
                </button>

                <input
                  type="url"
                  placeholder="Ou coller/modifier directement l'URL de l'image..."
                  value={editingAnnouncement.mediaUrl || ''}
                  onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, mediaUrl: e.target.value.trim() || null }))}
                  className="flex-1 p-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-[#171513] dark:text-white font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Tag Version (Optionnel)</label>
              <input
                type="text"
                placeholder="Ex: v1.5.0"
                value={editingAnnouncement.versionTag || ''}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, versionTag: e.target.value }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">Date Prévue / Affichée (Optionnel)</label>
              <input
                type="text"
                placeholder="Ex: 21 Octobre 2026"
                value={editingAnnouncement.plannedDate || ''}
                onChange={(e) => setEditingAnnouncement(prev => ({ ...prev, plannedDate: e.target.value }))}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
              />
            </div>

            {/* AU PROGRAMME / FEATURES */}
            <div className="space-y-2 md:col-span-2 pt-2 border-t border-gray-200 dark:border-gray-800">
              <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                Points Clés / "Au Programme" (Modifiables)
              </label>

              <div className="space-y-2">
                {(editingAnnouncement.features || []).map((feat, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800 text-xs">
                    <input
                      type="text"
                      value={feat.title}
                      onChange={(e) => handleUpdateFeature(idx, 'title', e.target.value)}
                      placeholder="Titre du point"
                      className="sm:col-span-4 p-2 rounded-lg bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-700 font-bold text-[#171513] dark:text-white text-xs"
                    />
                    <input
                      type="text"
                      value={feat.description}
                      onChange={(e) => handleUpdateFeature(idx, 'description', e.target.value)}
                      placeholder="Description du point"
                      className="sm:col-span-7 p-2 rounded-lg bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white text-xs font-sans"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveFeature(idx)}
                      className="sm:col-span-1 p-2 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center justify-center cursor-pointer"
                      title="Supprimer ce point"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Nouveau point (titre)..."
                  value={featureTitleInput}
                  onChange={(e) => setFeatureTitleInput(e.target.value)}
                  className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                />
                <input
                  type="text"
                  placeholder="Description du point..."
                  value={featureDescInput}
                  onChange={(e) => setFeatureDescInput(e.target.value)}
                  className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleAddFeature}
                className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-xs font-mono font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter ce point
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-gray-200 dark:border-gray-800">
            <button
              type="button"
              onClick={() => setEditingAnnouncement(null)}
              className="py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={isSaving || isUploadingMedia}
              onClick={() => handleSaveAnnouncement('draft')}
              className="py-2.5 px-4 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-white font-mono text-xs font-bold cursor-pointer hover:bg-gray-300 dark:hover:bg-gray-700"
            >
              Enregistrer en Brouillon
            </button>
            <button
              type="button"
              disabled={isSaving || isUploadingMedia}
              onClick={() => handleSaveAnnouncement('published')}
              className="flex-1 py-2.5 px-5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 cursor-pointer flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Publication en cours...' : 'Enregistrer et Publier la Tendance'}</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL D'ÉDITION D'UNE TENDANCE DU FIL (PUBLICATION OU SIGNALEMENT) */}
      {editingFeedTrend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="max-w-xl w-full p-6 rounded-3xl bg-white dark:bg-[#0E131F] border-2 border-[var(--gold)] shadow-2xl space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
              <h3 className="text-sm font-black font-mono uppercase text-[#171513] dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[var(--gold)]" /> Modifier & Publier la Tendance
              </h3>
              <button onClick={() => setEditingFeedTrend(null)} className="p-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-red-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs font-mono">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Titre / Texte Principal de la Tendance *
                </label>
                <input
                  type="text"
                  value={editingFeedTrend.title}
                  onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, title: e.target.value } : null)}
                  placeholder="Titre ou légende affiché sur la carte de tendance..."
                  className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Écrit / Description Complémentaire
                </label>
                <textarea
                  rows={4}
                  value={editingFeedTrend.description}
                  onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, description: e.target.value } : null)}
                  placeholder="Détails ou description complète..."
                  className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white font-sans"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                  Lieu affiché
                </label>
                <input
                  type="text"
                  value={editingFeedTrend.locationName}
                  onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, locationName: e.target.value } : null)}
                  placeholder="Ex: Cocody, Abidjan"
                  className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                />
              </div>

              {/* IMAGE / VIDÉO DE LA TENDANCE */}
              <div className="space-y-3 p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--gold)]" />
                    <span>Image ou Vidéo de la Tendance</span>
                  </label>
                  {editingFeedTrend.mediaUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingFeedTrend(prev => prev ? { ...prev, mediaUrl: '', posterUrl: undefined, mediaType: 'TEXT' } : null)}
                      className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Retirer le média
                    </button>
                  )}
                </div>

                {editingFeedTrend.mediaUrl ? (
                  <div className="relative rounded-2xl overflow-hidden border border-[#E5E0D5] dark:border-gray-800 bg-black/80 max-h-60 flex items-center justify-center">
                    {(editingFeedTrend.mediaType === 'VIDEO' || editingFeedTrend.mediaUrl.includes('/videos/') || editingFeedTrend.mediaUrl.endsWith('.mp4')) ? (
                      <video
                        src={editingFeedTrend.mediaUrl}
                        poster={editingFeedTrend.posterUrl}
                        controls
                        className="max-h-56 w-auto object-contain rounded-xl"
                      />
                    ) : (
                      <img
                        src={editingFeedTrend.mediaUrl}
                        alt={editingFeedTrend.title}
                        className="max-h-56 w-auto object-contain rounded-xl"
                      />
                    )}
                  </div>
                ) : (
                  <div className="p-5 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 text-center text-gray-400 text-xs">
                    Aucun média associé à cette tendance.
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    ref={feedMediaInputRef}
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleUploadFeedTrendMedia}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingFeedMedia}
                    onClick={() => {
                      if (feedMediaInputRef.current) feedMediaInputRef.current.value = '';
                      feedMediaInputRef.current?.click();
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {isUploadingFeedMedia
                        ? 'Téléversement...'
                        : editingFeedTrend.mediaUrl
                          ? 'Changer l\'Image / Vidéo'
                          : 'Ajouter une Image / Vidéo'}
                    </span>
                  </button>

                  <input
                    type="url"
                    value={editingFeedTrend.mediaUrl}
                    onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, mediaUrl: e.target.value } : null)}
                    placeholder="Ou coller l'URL d'une image..."
                    className="flex-1 p-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-[#171513] dark:text-white font-mono"
                  />
                </div>
              </div>

              {/* OPTION ÉPINGLAGE EN TENDANCE */}
              <div className="p-3.5 rounded-2xl bg-[var(--gold)]/10 border border-[var(--gold)]/30 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-[#8A6A12] dark:text-[var(--gold)] text-xs uppercase flex items-center gap-1.5">
                    <Pin className="w-3.5 h-3.5" /> Épingler dans le Carrousel des Tendances
                  </span>
                  <input
                    type="checkbox"
                    checked={editingFeedTrend.isPinned}
                    onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, isPinned: e.target.checked } : null)}
                    className="w-4 h-4 rounded border-gray-300 text-[var(--gold)] cursor-pointer"
                  />
                </label>

                {editingFeedTrend.isPinned && (
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#57524D] dark:text-gray-400 uppercase font-bold block">
                      Date d'expiration de l'épinglage (Optionnel) :
                    </label>
                    <input
                      type="datetime-local"
                      value={editingFeedTrend.expiresAt}
                      onChange={(e) => setEditingFeedTrend(prev => prev ? { ...prev, expiresAt: e.target.value } : null)}
                      className="w-full p-2 rounded-xl bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingFeedTrend(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSaving || isUploadingFeedMedia}
                onClick={handleSaveFeedTrend}
                className="flex-1 py-2.5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Publication...' : 'Enregistrer et Publier'}</span>
              </button>
            </div>
          </div>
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
                Désactiver l'Annonce Officielle ?
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 leading-relaxed">
                Le module d'annonce officielle sera désactivé sur l'accueil. Aucune annonce ne sera épinglée en tête du fil citoyen.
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

      {/* MODAL CONFIRMATION SUPPRESSION ANNONCE */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#0E131F] border border-[#E5E0D5] dark:border-gray-800 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black font-mono text-[#171513] dark:text-white uppercase">
                Supprimer cette Annonce Officielle ?
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 leading-relaxed">
                Cette annonce sera définitivement retirée de l'accueil et de l'application.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAnnouncement(deleteConfirmId)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-mono text-xs font-black uppercase tracking-wider hover:bg-red-700 cursor-pointer shadow-md"
              >
                Supprimer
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
                    Tendances Diffusées ({activeTrendList.priorityAnnouncements.length + activeTrendList.standardAnnouncements.length + activeTrendList.combined.length})
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                  Cliquez sur « Modifier » pour changer l'écrit ou l'image
                </span>
              </div>

              {/* ANNONCES DU FONDATEUR (PRIORITAIRES & STANDARDS) */}
              {(activeTrendList.priorityAnnouncements.length > 0 || activeTrendList.standardAnnouncements.length > 0) && (
                <div className="space-y-2.5 border-b border-gray-200 dark:border-gray-800 pb-3">
                  <span className="text-[10px] font-mono font-extrabold text-[var(--gold)] uppercase tracking-wider block">
                    👑 Vos Tendances & Annonces Fondateur Actives :
                  </span>
                  {[...activeTrendList.priorityAnnouncements, ...activeTrendList.standardAnnouncements].map((pAnn) => (
                    <div key={pAnn.id} className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      pAnn.priority
                        ? 'bg-red-500/10 border-red-500/30'
                        : 'bg-[#FAF7F0] dark:bg-black/40 border-[#E5E0D5] dark:border-gray-800'
                    }`}>
                      <div className="flex items-center gap-3 min-w-0">
                        {pAnn.mediaUrl ? (
                          <div className="w-14 h-14 rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0">
                            {(pAnn.mediaUrl.includes('/videos/') || pAnn.mediaUrl.endsWith('.mp4')) ? (
                              <video src={pAnn.mediaUrl} className="w-full h-full object-cover" muted />
                            ) : (
                              <img src={pAnn.mediaUrl} alt={pAnn.title} className="w-full h-full object-cover" />
                            )}
                          </div>
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-[var(--gold)]/10 border border-[var(--gold)]/30 flex items-center justify-center shrink-0">
                            <Megaphone className="w-5 h-5 text-[var(--gold)]" />
                          </div>
                        )}
                        <div className="space-y-1 min-w-0">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider inline-block ${
                            pAnn.priority ? 'bg-red-600 text-white' : 'bg-[var(--gold)]/20 text-[#8A6A12] dark:text-[var(--gold)]'
                          }`}>
                            {pAnn.priority ? '🚨 À LA UNE • ANNONCE FONDATEUR' : `📢 ${pAnn.type}`}
                          </span>
                          <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">{pAnn.title}</h4>
                          <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">{pAnn.summary}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleOpenEditAnnouncement(pAnn)}
                          className="px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black font-mono text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm hover:brightness-110"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Modifier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(pAnn.id)}
                          className="p-1.5 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* AUTRES TENDANCES DU FIL */}
              <div className="space-y-3">
                {activeTrendList.combined.map(({ item, isPinned, pinnedOrder, score, confirmations }, idx) => {
                  const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
                  const displayIndex = activeTrendList.priorityAnnouncements.length + idx + 1;
                  return (
                    <div 
                      key={`${item.id}-${idx}`}
                      className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:border-[var(--gold)]/50 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-lg bg-[var(--gold)]/10 text-[var(--gold)] font-mono text-xs font-black flex items-center justify-center shrink-0">
                          #{displayIndex}
                        </span>

                        {item.mediaUrl && (
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0">
                            {item.mediaType === 'VIDEO' ? (
                              <video src={item.mediaUrl} poster={item.posterUrl} className="w-full h-full object-cover" muted />
                            ) : (
                              <img src={item.mediaUrl} alt={item.title} className="w-full h-full object-cover" />
                            )}
                          </div>
                        )}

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
                          <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">
                            {item.publicationData?.details || item.incidentData?.description || `${item.authorName} • ${item.locationName}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleOpenEditFeedTrend(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--gold)] text-black font-mono text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shadow-sm hover:brightness-110"
                        >
                          <Edit3 className="w-3 h-3" /> Modifier
                        </button>

                        {isPinned && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMovePinned(targetId, 'up')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-200 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePinned(targetId, 'down')}
                              className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-200 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUnpinItem(targetId)}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold border border-amber-500/20 cursor-pointer"
                            >
                              Désépingler
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleHideItem(targetId)}
                          className="px-2 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 font-mono text-[10px] font-bold border border-red-500/20 flex items-center gap-1 cursor-pointer"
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
                Publications & Signalements du Fil ({candidateItems.length})
              </h3>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto no-scrollbar">
                {candidateItems.slice(0, 20).map((cand) => {
                  const targetId = cand.publicationData?.id || cand.incidentData?.id || cand.id;
                  const confs = TrendsService.getHumanConfirmationsCount(cand);
                  const isHidden = config.hidden.includes(targetId);

                  return (
                    <div key={cand.id} className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        {cand.mediaUrl && (
                          <div className="w-11 h-11 rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0">
                            {cand.mediaType === 'VIDEO' ? (
                              <video src={cand.mediaUrl} poster={cand.posterUrl} className="w-full h-full object-cover" muted />
                            ) : (
                              <img src={cand.mediaUrl} alt={cand.title} className="w-full h-full object-cover" />
                            )}
                          </div>
                        )}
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
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleOpenEditFeedTrend(cand)}
                          className="px-2.5 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-[#171513] dark:text-white font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 text-[var(--gold)]" /> Modifier
                        </button>

                        {isHidden ? (
                          <button
                            type="button"
                            onClick={() => handleUnhideItem(targetId)}
                            className="px-2.5 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 font-mono text-[10px] font-bold cursor-pointer"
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

                  <div className="space-y-1">
                    <span className="text-[11px] font-sans font-bold">Message du jour (page « Sommaire du jour »)</span>
                    <textarea
                      key={String(config.dailySummaryMessage || '')}
                      defaultValue={String(config.dailySummaryMessage || '')}
                      maxLength={300}
                      rows={2}
                      placeholder="Ex : Fortes pluies attendues ce soir, évitez les routes inondables."
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== String(config.dailySummaryMessage || '')) handleSaveConfig({ dailySummaryMessage: v });
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-[#171513] dark:text-white"
                    />
                    <span className="text-[10px] opacity-60 block">Laisse vide pour ne rien afficher. S'enregistre quand tu quittes le champ.</span>
                  </div>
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
              <Megaphone className="w-4 h-4 text-[var(--gold)]" /> Gestion des Directives & Tendances du Fondateur
            </h3>

            <button
              type="button"
              onClick={handleOpenCreateAnnouncement}
              className="px-4 py-2 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md hover:brightness-110 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" /> Nouvelle Annonce
            </button>
          </div>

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
                  <div className="flex items-center gap-3.5 min-w-0">
                    {ann.mediaUrl ? (
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-black/50 border border-white/10 shrink-0">
                        {(ann.mediaUrl.includes('/videos/') || ann.mediaUrl.endsWith('.mp4')) ? (
                          <video src={ann.mediaUrl} className="w-full h-full object-cover" muted />
                        ) : (
                          <img src={ann.mediaUrl} alt={ann.title} className="w-full h-full object-cover" />
                        )}
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[var(--gold)]/10 border border-[var(--gold)]/30 flex items-center justify-center shrink-0">
                        <Megaphone className="w-6 h-6 text-[var(--gold)]" />
                      </div>
                    )}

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
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleOpenEditAnnouncement(ann)}
                      className="px-3.5 py-2 rounded-xl bg-[var(--gold)] text-black font-mono text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm hover:brightness-110"
                      title="Modifier le texte, l'image et publier"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>

                    <button
                      type="button"
                      disabled={ann.notified || ann.status === 'draft'}
                      onClick={() => setNotifConfirmId(ann.id)}
                      className={`px-3 py-2 rounded-xl font-mono text-[10px] font-bold flex items-center gap-1.5 border transition-all ${
                        ann.notified
                          ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 border-gray-300 dark:border-gray-700 cursor-not-allowed'
                          : 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/20 cursor-pointer'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{ann.notified ? 'Notifié' : 'Notifier'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(ann.id)}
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
