import { usePullToRefresh, RefreshRoundButton } from '../../hooks/usePullToRefresh';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  CheckCircle, 
  Clock, 
  Lock, 
  Activity, 
  X, 
  MapPin, 
  Plus, 
  Flame, 
  ChevronRight, 
  Compass,
  Coins,
  Navigation,
  MessageCircle,
  ThumbsUp,
  AlertTriangle,
  Siren,
  Lightbulb,
  Bug,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { NotificationItem, CityPreset, FavoritePlace } from '../../types';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { NotificationService } from '../../services/NotificationService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { IVORIAN_GEOGRAPHIC_DATABASE } from '../../services/GeographicSearchService';
import { getNotificationTimeAgo } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/locations';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { isSupremeFounder } from '../../config/founder';
import { EXTRA_NOTIF_CATEGORIES, matchesNotifCategory, isCodeNotification, isFamilyNotification } from '../../utils/notificationCategories';

export type NotificationContextTarget =
  | 'wallet'
  | 'receipts'
  | 'sos'
  | 'alerts'
  | 'map'
  | 'trip-protection'
  | 'family'
  | 'publication'
  | 'communications'
  | 'missing-persons'
  | 'lost-found'
  | 'founder-missing'
  | 'founder-feedback'
  | 'founder-finance'
  | 'founder-support'
  | 'founder-partners'
  | 'support-chat'
  | 'scam-report'
  | 'pro'
  | 'sentinel'
  | 'community-trust'
  | 'announcement'
  | 'legal'
  | 'copilot';

interface InboxViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: NotificationContextTarget, params?: any) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({ selectedCity, onBack, onNavigate }) => {
  // Sub-feature hooks
  const broadcastsSub = useSubFeature('inbox_broadcasts');
  const activitySub = useSubFeature('inbox_activity');

  // Notification states
  const [notifications, setNotifications] = useState<NotificationItem[]>(NotificationRepository.getAll());
  const [activeFilter, setActiveFilter] = useState<string>(() => {
    try {
      const f = sessionStorage.getItem('afrisos_inbox_filter');
      if (f) sessionStorage.removeItem('afrisos_inbox_filter');
      return f === 'family' ? 'family' : 'all';
    } catch { return 'all'; }
  });
  const [trashed, setTrashed] = useState<NotificationItem[]>(() => NotificationRepository.getTrashed());
  const { user: authUser } = useAuth();
  const isFounderViewer = Boolean(authUser && (isSupremeFounder(authUser) || (authUser as any).role === 'FOUNDER' || (authUser as any).role === 'SUPER_FOUNDER'));
  
  // Monitored Places states (avec coordonnées GPS réelles et rayon de surveillance de 2 km par défaut)
  const [monitoredPlaces, setMonitoredPlaces] = useState<FavoritePlace[]>(() => {
    // Aucun lieu par défaut : la liste ne contient que les lieux ajoutés par l'utilisateur.
    return ProtectedTripRepository.getFavoritePlaces();
  });

  // Options de quartiers et communes avec coordonnées GPS réelles
  const locationZoneOptions = useMemo(() => {
    const options: Array<{ id: string; label: string; district: string; city: string; lat: number; lng: number }> = [];
    IVORIAN_GEOGRAPHIC_DATABASE.forEach((pt, idx) => {
      options.push({
        id: `geo_${idx}`,
        label: `${pt.name} (${pt.city})`,
        district: pt.district || pt.name,
        city: pt.city,
        lat: pt.lat,
        lng: pt.lng
      });
    });
    CITY_PRESETS.forEach((preset) => {
      if (!options.some(o => o.label.toLowerCase().includes(preset.name.toLowerCase()))) {
        options.push({
          id: `city_${preset.id}`,
          label: `${preset.name} (Centre)`,
          district: preset.name,
          city: preset.name,
          lat: preset.lat,
          lng: preset.lng
        });
      }
    });
    return options;
  }, []);

  // Modal for adding a place
  const [isAddPlaceOpen, setIsAddPlaceOpen] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [newPlaceRadiusKm, setNewPlaceRadiusKm] = useState<number>(2);
  const [customGpsCoords, setCustomGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  // Selected Notification for Detail Modal
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);
  const [trashDays, setTrashDays] = useState<number>(() => NotificationRepository.getTrashRetentionDays());
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Sync notifications and monitored places on mount, subscribe to updates, and refresh relative timestamps periodically
  useEffect(() => {
    NotificationRepository.purgeOldTrash(NotificationRepository.getTrashRetentionDays());
    setNotifications(NotificationRepository.getAll());
    setTrashed(NotificationRepository.getTrashed());
    setNowMs(Date.now());
    NotificationService.syncCitizenNotifications();

    // Synchroniser les lieux surveillés avec Firestore (users/{uid}/favoritePlaces)
    ProtectedTripRepository.syncFavoritePlacesFromFirestore().then((syncedPlaces) => {
      if (syncedPlaces && syncedPlaces.length > 0) {
        setMonitoredPlaces(syncedPlaces);
      }
    }).catch(() => {});

    const unsubscribe = NotificationService.subscribe((updatedNotifs) => {
      setNotifications(updatedNotifs);
      setTrashed(NotificationRepository.getTrashed());
      setNowMs(Date.now());
    });

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  const { ref: pullRef, indicator: pullIndicator } = usePullToRefresh(async () => {
    await NotificationService.syncCitizenNotifications();
    setNotifications(NotificationRepository.getAll());
    setTrashed(NotificationRepository.getTrashed());
    setNowMs(Date.now());
  });

  // Filter logic
  const baseList = activeFilter === 'trash' ? trashed : notifications;
  const filteredNotifs = baseList.filter(n => {
    if (activeFilter === 'trash') return true;
    // Les codes reçus ne sont jamais montrés aux citoyens
    if (!isFounderViewer && isCodeNotification(n)) return false;
    // Check sub-feature visibility
    const isBroadcast = ['alert', 'alert_update', 'alert_resolved', 'security'].includes(n.type);
    const isActivity = ['mission', 'sentinel', 'wallet', 'system'].includes(n.type);

    if (isBroadcast && !broadcastsSub.visible) return false;
    if (isActivity && !activitySub.visible) return false;

    // Famille : espace dédié. Jamais mélangé au reste ; visible via le bouton « Famille » de l'en-tête.
    if (activeFilter === 'family') return isFamilyNotification(n);
    if (isFamilyNotification(n)) return false;

    if (activeFilter === 'all') return true;
    if (activeFilter === 'security') {
      return (
        n.type === 'alert' || 
        n.type === 'alert_update' || 
        n.type === 'alert_resolved' || 
        n.type === 'security' ||
        n.severity === 'critique' ||
        n.severity === 'eleve'
      );
    }
    if (EXTRA_NOTIF_CATEGORIES.some(c => c.id === activeFilter)) {
      return matchesNotifCategory(n, activeFilter as any);
    }
    if (activeFilter === 'places') {
      if (n.metadata?.isWatchedPlaceAlert) return true;
      if (n.metadata?.placeId && monitoredPlaces.some(p => p.id === n.metadata?.placeId)) return true;
      const text = `${n.title} ${n.message}`.toLowerCase();
      return monitoredPlaces.some(p => {
        const placeNameLower = (p.customName || p.label || '').toLowerCase();
        const addressLower = (p.address || '').toLowerCase();
        return (placeNameLower && text.includes(placeNameLower)) || (addressLower && text.includes(addressLower.split(',')[0].toLowerCase()));
      });
    }
    return true;
  });

  const familyNotifs = notifications.filter(n => isFamilyNotification(n));
  const familyUnread = familyNotifs.filter(n => !n.read).length;
  const unreadCount = notifications.filter(n => !n.read && (activeFilter === 'family' ? isFamilyNotification(n) : !isFamilyNotification(n))).length;

  // Actions
  const handleMarkAsRead = (id: string) => {
    const updated = notifications.map(n => {
      if (n.id === id) {
        return { ...n, read: true, status: 'READ' as const, readAt: new Date().toISOString() };
      }
      return n;
    });
    setNotifications(updated);
    NotificationRepository.saveAll(updated);
  };

  const handleMarkAllRead = () => {
    const updated = NotificationRepository.markAllRead();
    setNotifications(updated);
  };

  const refreshAfterTrashChange = (visible: NotificationItem[]) => {
    setNotifications(visible);
    setTrashed(NotificationRepository.getTrashed());
    NotificationService.emitChange();
  };

  // « Vider » met tout à la corbeille (récupérable 30 jours)
  const handleClearAll = () => {
    const visible = NotificationRepository.moveToTrash(notifications.map(n => n.id));
    refreshAfterTrashChange(visible);
  };

  const handleTrashOne = (id: string) => {
    const visible = NotificationRepository.moveToTrash([id]);
    setSelectedNotif(null);
    refreshAfterTrashChange(visible);
  };

  const handleRestoreOne = (id: string) => {
    const visible = NotificationRepository.restoreFromTrash([id]);
    refreshAfterTrashChange(visible);
  };

  const handleDeleteForeverOne = (id: string) => {
    NotificationRepository.deleteForever([id]);
    refreshAfterTrashChange(NotificationRepository.getAll());
  };

  const handleEmptyTrash = () => {
    NotificationRepository.emptyTrash();
    refreshAfterTrashChange(NotificationRepository.getAll());
    setConfirmEmptyTrash(false);
  };

  const handleChooseRetention = (days: 7 | 15 | 30) => {
    NotificationRepository.setTrashRetentionDays(days);
    setTrashDays(days);
    NotificationRepository.purgeOldTrash(days);
    refreshAfterTrashChange(NotificationRepository.getAll());
  };

  const handleOpenDetail = (notif: NotificationItem) => {
    handleMarkAsRead(notif.id);
    setSelectedNotif(notif);
  };

  /** Où mène « Ouvrir Contexte » pour cette notification ? null = nulle part de logique (le bouton est alors caché). */
  const resolveContext = (notif: NotificationItem): { target: NotificationContextTarget; params?: any } | null => {
    const titleUpper = (notif.title || '').toUpperCase();
    const msgUpper = (notif.message || '').toUpperCase();
    const rawType = String(notif.type || '');
    const meta = notif.metadata || {};
    const kind = String(meta.kind || '');
    const view = String(meta.view || '');
    const route = String(meta.route || (notif as any).route || '');
    const targetPubOrIncidentId =
      meta.targetId ||
      meta.publicationId ||
      meta.incidentId ||
      notif.incidentId ||
      (notif as any).targetId ||
      (notif as any).publicationId;

    const contentNotifTypes = [
      'community',
      'confirmation',
      'contestation',
      'comment',
      'report_published',
      'resolved',
      'incident_published',
      'author_reaction'
    ];

    // 1. Routes explicites (metadata.view / route)
    if (view === 'communications' || kind === 'sentinel_invite') {
      return { target: 'communications' };
    }
    if (rawType === 'MISSING_PERSON_PENDING' || route === 'founder_missing') {
      return { target: 'founder-missing', params: { missingId: meta.missingId } };
    }
    if ((notif.type as string) === 'lost_found' || notif.metadata?.view === 'lost-found') {
      return { target: 'lost-found', params: { itemId: String(notif.metadata?.itemId || '') } };
    }
    if (
      rawType === 'missing_person' ||
      view === 'missing_persons' ||
      Boolean(meta.missingId) ||
      /PERSONNE DISPARUE|PERSONNES DISPARUES|AVIS DE RECHERCHE|DISPARITION/.test(titleUpper) ||
      /AVIS DE RECHERCHE|FICHE.*DISPARU/.test(msgUpper)
    ) {
      return { target: 'missing-persons', params: { missingId: meta.missingId } };
    }

    // 2. Reçus de paiement / factures -> directement "Mes reçus"
    if (
      kind === 'purchase_receipt' ||
      rawType === 'receipt' ||
      /\bRE[ÇC]US?\b|FACTURE/.test(titleUpper) ||
      /REÇU DE PAIEMENT|TON REÇU|VOTRE REÇU|FACTURE/.test(msgUpper)
    ) {
      return { target: 'receipts', params: { receiptId: meta.receiptId || meta.orderId } };
    }

    // 3. Portefeuille, achats, jetons, recharges
    if (
      route === 'founder_finance' ||
      route === 'topup_request' ||
      kind === 'topup_request'
    ) {
      return { target: 'founder-finance' };
    }
    if (
      rawType === 'wallet' ||
      kind === 'WALLET_TOPUP' ||
      /ACHAT|BOUTIQUE|PAIEMENT|JETON|TICKET|RECHARGE/.test(titleUpper) ||
      /ACHAT|BOUTIQUE|PAIEMENT|JETON|TICKET|RECHARGE/.test(msgUpper)
    ) {
      return { target: 'wallet' };
    }

    // 4. SOS & sécurité critique
    if (rawType === 'security' && (titleUpper.includes('SOS') || msgUpper.includes('SOS'))) {
      return { target: 'sos' };
    }

    // 5. Signalements d'arnaque, Espace Pro, Partenaires, Annonces, Légal
    if (kind === 'scam_report_validated' || Boolean(meta.reportId)) {
      return { target: 'scam-report', params: { reportId: meta.reportId } };
    }
    if (kind === 'pro_team' || Boolean(meta.businessId)) {
      return { target: 'pro', params: { businessId: meta.businessId } };
    }
    if (route === 'founder_partners') {
      return { target: 'founder-partners' };
    }
    if (meta.announcementId) {
      return { target: 'announcement', params: { announcementId: meta.announcementId } };
    }
    if (Boolean(meta.isLegal) || /conditions d'utilisation|confidentialit|document légal|politique de/i.test(`${notif.title || ''} ${notif.message || ''}`)) {
      return { target: 'legal' };
    }

    // 6. Retours utilisateurs / Bugs / Suggestions / Assistance
    if (rawType === 'BUG_REPORTED' || rawType === 'SUGGESTION_CREATED' || route === 'founder_feedback' || route === 'founder-feedback') {
      const feedbackId = meta.feedbackId || meta.suggestionId || (notif as any).feedbackId;
      return isFounderViewer
        ? { target: 'founder-feedback', params: { feedbackId } }
        : { target: 'support-chat' };
    }
    if (route === 'founder_support') {
      return { target: 'founder-support' };
    }
    if (rawType === 'support' || /ASSISTANCE|SUPPORT|TICKET DE SUPPORT/.test(titleUpper)) {
      return { target: 'support-chat' };
    }

    // 7. Sentinelle & numéros de Sentinelle, Missions & Confiance, Raphaël
    if (rawType === 'SENTINEL_NUMBER' || rawType === 'SENTINEL_NUMBER_REQUEST' || rawType === 'sentinel') {
      return { target: 'sentinel', params: { requestId: (notif as any).requestId || meta.requestId } };
    }
    if (rawType === 'mission' || /BADGE|MISSION|POINTS DE CONFIANCE/.test(titleUpper)) {
      return { target: 'community-trust' };
    }
    if (rawType === 'RAPHAEL_PROACTIVE' || rawType === 'copilot') {
      return { target: 'copilot' };
    }

    // 8. Cercle familial (signal explicite). Les mots-clés « cercle / trajet » sont testés plus bas,
    //    après les publications et alertes, pour ne pas détourner un commentaire qui contient ces mots.
    if (isFamilyNotification(notif)) {
      return { target: 'family', params: { circleId: meta.circleId } };
    }

    // 9. Publications, commentaires, confirmations, contestations
    if (
      targetPubOrIncidentId ||
      meta.isAuthorReactionNotification ||
      meta.isAuthorCommentNotification ||
      contentNotifTypes.includes(rawType)
    ) {
      const shouldOpenComments =
        rawType === 'comment' ||
        Boolean(meta.isAuthorCommentNotification || meta.openComments);
      return {
        target: 'publication',
        params: {
          notifId: notif.id,
          targetId: targetPubOrIncidentId,
          publicationId: targetPubOrIncidentId,
          incidentId: targetPubOrIncidentId,
          openComments: shouldOpenComments,
          openCommentsSheet: shouldOpenComments
        }
      };
    }

    // 10. Alertes officielles & Radar
    if (notif.alertId || rawType === 'alert' || rawType === 'alert_update' || rawType === 'alert_resolved') {
      return { target: 'alerts', params: { alertId: notif.alertId || targetPubOrIncidentId, incidentId: notif.incidentId } };
    }

    // 10b. Trajet protégé / cercle familial reconnus par le texte (dernier recours)
    if (
      titleUpper.includes('CERCLE') ||
      msgUpper.includes('CERCLE') ||
      titleUpper.includes('FAMILIAL') ||
      msgUpper.includes('FAMILIAL') ||
      titleUpper.includes('FAMILLE')
    ) {
      return { target: 'family', params: { circleId: meta.circleId } };
    }
    if (titleUpper.includes('TRAJET') || msgUpper.includes('TRAJET') || msgUpper.includes('ITINÉRAIRE') || titleUpper.includes('SUIVI')) {
      return { target: 'trip-protection' };
    }

    // 11. Fallback sur deepLink explicite (si présent)
    const deep = String(notif.deepLink || meta.actionUrl || '').trim();
    if (deep) {
      if (deep.includes('missing')) return { target: 'missing-persons' };
      if (deep.includes('receipt')) return { target: 'receipts' };
      if (deep.includes('wallet') || deep.includes('token')) return { target: 'wallet' };
      if (deep.includes('family')) return { target: 'family' };
      if (deep.includes('trip')) return { target: 'trip-protection' };
      if (deep.includes('support')) return { target: 'support-chat' };
      if (deep.includes('sentinel')) return { target: 'sentinel' };
      if (deep.includes('communication')) return { target: 'communications' };
      if (deep.includes('scam')) return { target: 'scam-report' };
      if (deep.includes('copilot') || deep.includes('raphael')) return { target: 'copilot' };
      if (deep.includes('legal')) return { target: 'legal' };
      if (deep.includes('map')) return { target: 'map' };
    }

    return null;
  };

  const handleOpenContext = (notif: NotificationItem) => {
    setSelectedNotif(null);
    if (!onNavigate) {
      onBack();
      return;
    }
    const ctx = resolveContext(notif);
    if (!ctx) return;
    onNavigate(ctx.target, ctx.params);
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusMsg('Position GPS non disponible sur cet appareil.');
      return;
    }
    setIsLocatingGps(true);
    setGpsStatusMsg('Acquisition de votre position GPS précise...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5))
        };
        setCustomGpsCoords(coords);
        setIsLocatingGps(false);
        setGpsStatusMsg(`Coordonnées GPS capturées (${coords.lat}, ${coords.lng})`);
      },
      () => {
        setIsLocatingGps(false);
        setGpsStatusMsg('Impossible de capter le GPS. Sélectionnez votre quartier dans la liste.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  };

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaceName.trim()) return;

    // Aucun lieu par défaut : il faut choisir un quartier ou utiliser sa position GPS.
    const chosenZone = locationZoneOptions.find(z => z.id === selectedZoneId);
    if (!chosenZone && !customGpsCoords) {
      setGpsStatusMsg('Choisis un quartier ou utilise ta position GPS.');
      return;
    }
    const finalLat = customGpsCoords ? customGpsCoords.lat : (chosenZone?.lat ?? selectedCity.lat);
    const finalLng = customGpsCoords ? customGpsCoords.lng : (chosenZone?.lng ?? selectedCity.lng);
    const finalCity = chosenZone?.city || selectedCity.name;
    const finalDistrict = customGpsCoords ? `Position GPS (${finalCity})` : (chosenZone?.district || selectedCity.name);
    const safeRadiusKm = Number(newPlaceRadiusKm) > 0 ? Number(newPlaceRadiusKm) : 2;

    const newPlace: FavoritePlace = {
      id: `fav_${Date.now()}`,
      label: newPlaceName.trim(),
      customName: newPlaceName.trim(),
      address: `${finalDistrict}, ${finalCity}`,
      lat: finalLat,
      lng: finalLng,
      city: finalCity,
      alertRadiusKm: safeRadiusKm,
      active: true,
      point: {
        name: newPlaceName.trim(),
        lat: finalLat,
        lng: finalLng,
        city: finalCity,
        district: finalDistrict,
        isGpsPosition: Boolean(customGpsCoords)
      },
      type: 'OTHER',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const updated = await ProtectedTripRepository.saveFavoritePlace(newPlace);
    setMonitoredPlaces(updated);
    setNewPlaceName('');
    setCustomGpsCoords(null);
    setGpsStatusMsg(null);
    setNewPlaceRadiusKm(2);
    setIsAddPlaceOpen(false);
  };

  const handleDeletePlace = async (placeId: string) => {
    const updated = await ProtectedTripRepository.deleteFavoritePlace(placeId);
    setMonitoredPlaces(updated);
  };

  // Contextual icon & badge metadata based on notification content and type
  const getNotifVisualMeta = (notif: NotificationItem) => {
    const combinedText = `${notif.title || ''} ${notif.message || ''}`.toLowerCase();
    const isWatchedPlace =
      Boolean(notif.metadata?.isWatchedPlaceAlert) ||
      notif.iconName === 'MapPin' ||
      combinedText.includes('lieu surveillé') ||
      monitoredPlaces.some(p => {
        const nameLower = (p.customName || p.label || '').toLowerCase();
        return nameLower && combinedText.includes(nameLower);
      });

    if (isWatchedPlace) {
      return {
        emoji: '📍',
        label: 'Lieu surveillé',
        icon: <MapPin className="w-4 h-4 text-[#D4AF37]" />,
        iconBoxClass: 'bg-[#D4AF37]/15 border-[#D4AF37]/35 text-[#D4AF37]',
        badgeClass: 'bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D14] border border-[#D4AF37]/30'
      };
    }

    if (notif.type === 'SUGGESTION_CREATED' || combinedText.includes('suggestion')) {
      return {
        emoji: '💡',
        label: 'Suggestion',
        icon: <Lightbulb className="w-4 h-4 text-amber-400" />,
        iconBoxClass: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-400 light:text-amber-700 border border-amber-500/25'
      };
    }

    if (notif.type === 'BUG_REPORTED' || combinedText.includes('bug')) {
      return {
        emoji: '🐞',
        label: 'Signalement Bug',
        icon: <Bug className="w-4 h-4 text-rose-400" />,
        iconBoxClass: 'bg-rose-500/15 border-rose-500/30 text-rose-400',
        badgeClass: 'bg-rose-500/15 text-rose-400 light:text-rose-700 border border-rose-500/25'
      };
    }

    if (
      notif.severity === 'critique' ||
      notif.type === 'security' ||
      combinedText.includes('sos') ||
      combinedText.includes('urgence')
    ) {
      return {
        emoji: '🚨',
        label: 'Urgence',
        icon: <Siren className="w-4 h-4 text-red-400 animate-pulse" />,
        iconBoxClass: 'bg-red-500/15 border-red-500/35 text-red-400',
        badgeClass: 'bg-red-500/15 text-red-400 light:text-red-700 border border-red-500/30'
      };
    }

    if (
      notif.iconName === 'MessageCircle' ||
      combinedText.includes('commentaire') ||
      combinedText.includes('répondu') ||
      combinedText.includes('message')
    ) {
      return {
        emoji: '💬',
        label: 'Commentaire',
        icon: <MessageCircle className="w-4 h-4 text-sky-400" />,
        iconBoxClass: 'bg-sky-500/15 border-sky-500/30 text-sky-400',
        badgeClass: 'bg-sky-500/15 text-sky-400 light:text-sky-700 border border-sky-500/25'
      };
    }

    if (
      notif.metadata?.reactionType === 'dislike' ||
      notif.iconName === 'Info' ||
      combinedText.includes('contesté votre signalement')
    ) {
      return {
        emoji: 'ℹ️',
        label: 'Vérification utile',
        icon: <Activity className="w-4 h-4 text-blue-400" />,
        iconBoxClass: 'bg-blue-500/15 border-blue-500/30 text-blue-400',
        badgeClass: 'bg-blue-500/15 text-blue-400 light:text-blue-700 border border-blue-500/25'
      };
    }

    if (
      notif.metadata?.reactionType === 'like' ||
      notif.iconName === 'ThumbsUp' ||
      combinedText.includes('vote') ||
      combinedText.includes('confirmé') ||
      combinedText.includes('confirmation') ||
      combinedText.includes('approuvé')
    ) {
      return {
        emoji: '👍',
        label: 'Confirmation',
        icon: <ThumbsUp className="w-4 h-4 text-emerald-400" />,
        iconBoxClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/25'
      };
    }

    if (notif.type === 'alert_resolved') {
      return {
        emoji: '✅',
        label: 'Résolu',
        icon: <CheckCircle className="w-4 h-4 text-emerald-400" />,
        iconBoxClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/25'
      };
    }

    if (notif.type === 'alert' || notif.type === 'alert_update' || notif.severity === 'eleve' || notif.severity === 'modere') {
      return {
        emoji: '⚠️',
        label: 'Incident',
        icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
        iconBoxClass: 'bg-amber-500/15 border-amber-500/35 text-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-400 light:text-amber-700 border border-amber-500/30'
      };
    }

    if (notif.type === 'wallet') {
      return {
        emoji: '🪙',
        label: 'Paiements',
        icon: <Coins className="w-4 h-4 text-[#D4AF37]" />,
        iconBoxClass: 'bg-[#D4AF37]/15 border-[#D4AF37]/30 text-[#D4AF37]',
        badgeClass: 'bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D14] border border-[#D4AF37]/30'
      };
    }

    return {
      emoji: '⚠️',
      label: 'Info Réseau',
      icon: <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />,
      iconBoxClass: 'bg-[#1A2234] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-[#D4AF37]',
      badgeClass: 'bg-gray-800/80 light:bg-[#FAF7F0] text-gray-300 light:text-[#57524D] border border-gray-700/60 light:border-[#E5E0D5]'
    };
  };

  // Icon renderer based on type (used in detail modal)
  const getNotifIcon = (type: NotificationItem['type'], severity?: string, notif?: NotificationItem) => {
    if (notif) {
      return getNotifVisualMeta(notif).icon;
    }
    if (severity === 'critique') {
      return <Flame className="w-4 h-4 text-red-500 animate-pulse" />;
    }
    switch (type) {
      case 'alert':
      case 'alert_update':
        return <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />;
      case 'alert_resolved':
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'mission':
        return <Compass className="w-4 h-4 text-sky-400" />;
      case 'sentinel':
        return <Activity className="w-4 h-4 text-amber-500" />;
      case 'wallet':
        return <Coins className="w-4 h-4 text-[#D4AF37]" />;
      case 'security':
        return <Lock className="w-4 h-4 text-rose-400" />;
      case 'system':
        return <Activity className="w-4 h-4 text-gray-400" />;
      default:
        return <Bell className="w-4 h-4 text-gray-400" />;
    }
  };

  const placesFilterCount = useMemo(() => {
    return notifications.filter(n => {
      if (n.metadata?.isWatchedPlaceAlert) return true;
      if (n.metadata?.placeId && monitoredPlaces.some(p => p.id === n.metadata?.placeId)) return true;
      const text = `${n.title} ${n.message}`.toLowerCase();
      return monitoredPlaces.some(p => {
        const placeNameLower = (p.customName || p.label || '').toLowerCase();
        const addressLower = (p.address || '').toLowerCase();
        return (placeNameLower && text.includes(placeNameLower)) || (addressLower && text.includes(addressLower.split(',')[0].toLowerCase()));
      });
    }).length;
  }, [notifications, monitoredPlaces]);

  const securityFilterCount = useMemo(() => {
    return notifications.filter(n =>
      n.type === 'alert' ||
      n.type === 'alert_update' ||
      n.type === 'alert_resolved' ||
      n.type === 'security' ||
      n.severity === 'critique' ||
      n.severity === 'eleve'
    ).length;
  }, [notifications]);

  return (
    <div
      ref={pullRef}
      id="notification_center_main"
      className="h-full max-h-[calc(100dvh-112px)] min-h-0 w-full flex flex-col font-sans bg-[var(--afri-bg)] text-[var(--afri-text)] overflow-hidden"
    >
      {pullIndicator}
      
      {/* Scrollable Content with generous bottom padding (navbar height + safety margin) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-4 pt-4 pb-28 space-y-5">

        {/* 1. MODULE : LIEUX SURVEILLÉS */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-[#131924] to-[#10141D] light:from-[#FFFFFF] light:to-[#FAF7F0] border border-[#D4AF37]/25 light:border-[#E5E0D5] space-y-3.5 shadow-md text-left">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 shrink-0 shadow-xs">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase text-[#171513] dark:text-white font-serif tracking-wider">
                  Lieux Surveillés
                </h3>
                <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
                  Alerte automatique en cas d'incident dans le rayon choisi (1 à 5 km)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddPlaceOpen(true)}
              className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3C649] hover:brightness-105 text-black text-[11px] font-black flex items-center gap-1.5 transition-all shadow-sm shrink-0 cursor-pointer min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un lieu</span>
            </button>
          </div>

          {/* List of Monitored Places */}
          <div className="flex flex-wrap gap-2 pt-0.5">
            {monitoredPlaces.length === 0 ? (
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] italic">
                Aucun lieu surveillé configuré. Ajoutez votre domicile ou bureau pour recevoir une alerte dès qu'un incident survient dans le rayon que vous choisissez (1 à 5 km).
              </p>
            ) : (
              monitoredPlaces.map((place) => {
                const radius = place.alertRadiusKm || 2;
                return (
                  <div 
                    key={place.id}
                    className="px-3 py-2 rounded-2xl bg-black/45 light:bg-[#FFFFFF] border border-gray-800/90 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 flex items-center gap-2.5 text-xs shadow-xs transition-all"
                  >
                    <span className="text-sm leading-none" aria-hidden="true">📍</span>
                    <div className="flex flex-col leading-tight">
                      <span className="font-extrabold text-[#171513] dark:text-white text-[11px]">
                        {place.customName || place.label}
                      </span>
                      <span className="text-[10px] text-[#D4AF37] light:text-[#8C6D14] font-medium">
                        Rayon {radius} km {place.address ? `• ${place.address.split(',')[0]}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePlace(place.id)}
                      className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#E5E0D5] dark:border-transparent bg-[#F1EEE6] dark:bg-transparent light:!bg-[#F1EEE6] light:!text-[#000000] light:!border-[#E5E0D5] text-[#000000] dark:text-gray-500 dark:hover:text-red-400 transition-colors cursor-pointer ml-1"
                      title="Supprimer ce lieu"
                    >
                      <X strokeWidth={2.5} className="w-4 h-4 text-[#000000] stroke-[#000000] dark:text-gray-500 dark:stroke-current light:!text-[#000000] light:!stroke-[#000000]" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 2. BARRE D'ACTIONS ET FILTRES PREMIUM AFRISOS */}
        <div className="space-y-3 text-left">
          <div className="flex items-center justify-between px-1 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="inbox-family-button"
                onClick={() => setActiveFilter(activeFilter === 'family' ? 'all' : 'family')}
                aria-pressed={activeFilter === 'family'}
                title="Notifications du Cercle familial"
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${activeFilter === 'family' ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8C6D14]'}`}
              >
                <span aria-hidden="true">👨‍👩‍👧</span>
                <span>Famille</span>
                {familyUnread > 0 && <span className="px-1.5 rounded-full bg-rose-500 text-white text-xs">{familyUnread}</span>}
              </button>
              <span className="text-gray-300 light:text-[#171513] font-bold text-xs">
                {filteredNotifs.length} notification{filteredNotifs.length > 1 ? 's' : ''}
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D14] border border-[#D4AF37]/30 font-extrabold text-[10px]">
                  {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {activeFilter === 'trash' ? (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyTrash(true)}
                  disabled={trashed.length === 0}
                  className="text-red-400 hover:underline font-bold text-xs disabled:opacity-35 cursor-pointer"
                >
                  Vider la corbeille
                </button>
              ) : (<>
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0}
                className="text-[#D4AF37] light:text-[#A98720] hover:underline font-bold text-xs disabled:opacity-35 cursor-pointer transition-opacity"
              >
                Tout marquer comme lu
              </button>
              <span className="text-gray-700 light:text-gray-300">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={notifications.length === 0}
                className="text-gray-400 light:text-[#6B6661] hover:text-red-400 font-bold text-xs disabled:opacity-35 cursor-pointer transition-colors"
              >
                Tout mettre à la corbeille
              </button>
              </>)}
            </div>
          </div>

          {/* Filter Buttons aligned with AfriSOS Gold/Obsidian Identity */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'all', label: 'Toutes', icon: '🌐', count: notifications.filter(n => (isFounderViewer || !isCodeNotification(n)) && !isFamilyNotification(n)).length },
              { id: 'places', label: 'Mes Lieux', icon: '📍', count: placesFilterCount },
              { id: 'security', label: 'Sécurité & Urgences', icon: '🚨', count: securityFilterCount },
              // Catégories légères : affichées seulement quand elles contiennent quelque chose
              ...EXTRA_NOTIF_CATEGORIES
                .filter(c => !c.founderOnly || isFounderViewer)
                .map(c => ({ id: c.id as string, label: c.label, icon: c.icon, count: notifications.filter(n => !isFamilyNotification(n) && matchesNotifCategory(n, c.id)).length }))
                .filter(c => c.count > 0 || activeFilter === c.id),
              { id: 'trash', label: 'Corbeille', icon: '🗑️', count: trashed.length }
            ].map((pill) => {
              const isActive = activeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setActiveFilter(pill.id as any)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-[#10141D] font-black shadow-md border border-[#D4AF37]'
                      : 'bg-[#10141D] light:bg-[#FFFFFF] text-gray-300 light:text-[#57524D] hover:border-[#D4AF37]/40 border border-gray-800 light:border-[#E5E0D5] shadow-xs'
                  }`}
                >
                  <span>{pill.icon}</span>
                  <span>{pill.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                      isActive
                        ? 'bg-black/20 text-[#10141D]'
                        : 'bg-gray-800/90 light:bg-[#FAF7F0] text-[#D4AF37] light:text-[#8C6D14]'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. FIL DE NOTIFICATIONS DE SÉCURITÉ */}
        <div className="space-y-3 pb-6 text-left">
          {activeFilter === 'trash' && (
            <div data-testid="trash-settings" className="p-2.5 rounded-2xl bg-[#10141D] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1.5">
              <p className="text-[11px] font-bold text-gray-300 light:text-[#57524D]">Suppression automatique après</p>
              {!confirmEmptyTrash ? (
                <div className="flex items-center gap-1.5">
                  {[7, 15, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      data-testid={`trash-days-${d}`}
                      aria-pressed={trashDays === d}
                      onClick={() => handleChooseRetention(d as 7 | 15 | 30)}
                      className={`min-h-[44px] min-w-[44px] px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        trashDays === d
                          ? 'bg-[#D4AF37] text-[#171513] border-[#D4AF37]'
                          : 'bg-transparent text-gray-300 light:text-[#57524D] border-gray-700 light:border-[#E5E0D5]'
                      }`}
                    >
                      {d} j
                    </button>
                  ))}
                  <button
                    type="button"
                    data-testid="trash-empty-now"
                    disabled={trashed.length === 0}
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-red-500/10 text-red-400 light:text-red-700 border border-red-500/40 text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" /> <span className="truncate">Tout supprimer</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5" data-testid="trash-confirm">
                  <p className="text-xs text-red-400 light:text-red-700 font-bold">
                    Supprimer définitivement {trashed.length} notification{trashed.length > 1 ? 's' : ''} ? Irréversible.
                  </p>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setConfirmEmptyTrash(false)} className="flex-1 min-h-[44px] rounded-xl border border-gray-700 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] cursor-pointer">Annuler</button>
                    <button type="button" data-testid="trash-confirm-yes" onClick={handleEmptyTrash} className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer">Oui, tout supprimer</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {!broadcastsSub.active && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 light:text-amber-700 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Les diffusions d'urgence sont temporairement suspendues.</span>
            </div>
          )}
          {!activitySub.active && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 light:text-amber-700 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Le flux d'activité du réseau est temporairement suspendu.</span>
            </div>
          )}

          {filteredNotifs.length === 0 ? (
            <div className="py-12 text-center space-y-3 bg-[#10141D] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] p-6 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-[#1A2234] light:bg-[#FAF7F0] border border-[#D4AF37]/20 flex items-center justify-center mx-auto text-[#D4AF37]">
                <Bell className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-serif font-bold text-[#171513] dark:text-white">
                  {activeFilter === 'trash' ? 'La corbeille est vide' : 'Aucune notification dans cette catégorie'}
                </p>
                <p className="text-xs text-gray-400 light:text-[#6B6661] max-w-xs mx-auto leading-relaxed">
                  Vos alertes d'urgence, signalements proches de vos lieux surveillés et activités s'afficheront ici en temps réel.
                </p>
              </div>
            </div>
          ) : (
            filteredNotifs.map((notif) => {
              const isBroadcast = ['alert', 'alert_update', 'alert_resolved', 'security'].includes(notif.type);
              const isActivity = ['mission', 'sentinel', 'wallet', 'system'].includes(notif.type);
              const isNotifDisabled = (isBroadcast && !broadcastsSub.active) || (isActivity && !activitySub.active);
              const visualMeta = getNotifVisualMeta(notif);

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (isNotifDisabled) return;
                    if (activeFilter === 'trash') return;
                    const targetId =
                      notif.metadata?.targetId ||
                      notif.metadata?.publicationId ||
                      notif.metadata?.incidentId ||
                      notif.incidentId ||
                      (notif as any).targetId;
                    const contentNotifTypes = [
                      'community',
                      'confirmation',
                      'contestation',
                      'comment',
                      'report_published',
                      'resolved',
                      'incident_published',
                      'author_reaction'
                    ];
                    if (
                      targetId ||
                      notif.metadata?.isAuthorReactionNotification ||
                      notif.type === 'missing_person' ||
                      notif.metadata?.view === 'missing_persons' ||
                      contentNotifTypes.includes(notif.type)
                    ) {
                      handleMarkAsRead(notif.id);
                      handleOpenContext(notif);
                      return;
                    }
                    handleOpenDetail(notif);
                  }}
                  className={`flex items-start gap-2 px-2.5 py-2 rounded-xl border text-left transition-all relative overflow-hidden ${
                    isNotifDisabled ? 'opacity-40 pointer-events-none select-none' : 'cursor-pointer group'
                  } ${
                    notif.read
                      ? 'bg-[#10141D]/65 light:bg-[#FFFFFF]/80 border-gray-800/75 light:border-[#E5E0D5] text-gray-400 shadow-xs hover:border-gray-700'
                      : 'bg-gradient-to-br from-[#161E2E] via-[#121824] to-[#10141D] light:from-[#FFFDF6] light:via-[#FFFFFF] light:to-[#FAF7F0] border-[#D4AF37]/50 light:border-[#D4AF37]/60 shadow-md hover:border-[#D4AF37] ring-1 ring-[#D4AF37]/15'
                  }`}
                >
                  {/* Barre latérale dorée pour les notifications non lues */}
                  {!notif.read && (
                    <div className="absolute top-0 bottom-0 left-0 w-1 bg-gradient-to-b from-[#F5D061] to-[#D4AF37]" />
                  )}

                  {/* Icône contextuelle selon le type (⚠️ incident, 🚨 urgence, 📍 lieu surveillé, 💬 commentaire, 👍 vote) */}
                  <div className={`w-7 h-7 rounded-lg border flex flex-col items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-xs ${visualMeta.iconBoxClass}`}>
                    <span className="text-xs leading-none" aria-hidden="true">
                      {visualMeta.emoji}
                    </span>
                  </div>

                  {/* Contenu hiérarchisé */}
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[9px] tracking-wider font-extrabold uppercase px-1.5 py-0.5 rounded-md ${visualMeta.badgeClass}`}>
                          {visualMeta.label}
                        </span>
                        {!notif.read && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#D4AF37] light:text-[#9A7B1C]">
                            <span className="w-2 h-2 rounded-full bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.9)] animate-pulse" />
                            Nouveau
                          </span>
                        )}
                      </div>

                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-medium flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-[#D4AF37]/80" />
                        {getNotificationTimeAgo(notif, nowMs)}
                      </span>
                    </div>

                    <h3
                      className={`text-[11.5px] font-extrabold leading-snug group-hover:text-[#D4AF37] transition-colors ${
                        notif.read
                          ? 'text-gray-300 light:text-[#57524D] font-semibold'
                          : 'text-[#171513] dark:text-white'
                      }`}
                    >
                      {notif.title}
                    </h3>

                    <p
                      className={`text-[10.5px] leading-snug line-clamp-2 ${
                        notif.read
                          ? 'text-gray-500 light:text-[#6B6661]'
                          : 'text-gray-300 light:text-[#3F3B37]'
                      }`}
                    >
                      {notif.message}
                    </p>
                  </div>

                  {/* Flèche d'action */}
                  {activeFilter === 'trash' ? (
                    <div className="self-center shrink-0 flex flex-col gap-1 pl-1">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleRestoreOne(notif.id); }}
                        className="px-2 py-1 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer min-h-[28px]"
                      >
                        <RotateCcw className="w-3 h-3" /> Restaurer
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDeleteForeverOne(notif.id); }}
                        className="px-2 py-1 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer min-h-[28px]"
                      >
                        <Trash2 className="w-3 h-3" /> Supprimer
                      </button>
                    </div>
                  ) : (
                    <div className="self-center shrink-0 flex items-center gap-1 pl-1">
                      <button
                        type="button"
                        aria-label="Mettre à la corbeille"
                        onClick={(e) => { e.stopPropagation(); handleTrashOne(notif.id); }}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] transition-colors" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

      </div>

      {/* MODAL : AJOUTER UN LIEU SURVEILLÉ */}
      <AnimatePresence>
        {isAddPlaceOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 backdrop-blur-lg flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setIsAddPlaceOpen(false)}
                className="absolute top-4 right-4 w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#E5E0D5] dark:border-transparent bg-[#F1EEE6] dark:bg-transparent light:!bg-[#F1EEE6] light:!text-[#000000] light:!border-[#E5E0D5] text-[#000000] dark:text-gray-400 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X strokeWidth={2.5} className="w-5 h-5 text-[#000000] stroke-[#000000] dark:text-gray-400 dark:stroke-current light:!text-[#000000] light:!stroke-[#000000]" />
              </button>

              <form onSubmit={handleAddPlace} className="space-y-4">
                <div className="flex items-center gap-2.5 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                  <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white">
                      Ajouter un lieu surveillé
                    </h3>
                    <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
                      Alerte automatique en cas d'incident à proximité
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-gray-300 light:text-[#171513] block mb-1">
                      Nom du lieu
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Domicile, Bureau, École des enfants..."
                      value={newPlaceName}
                      onChange={(e) => setNewPlaceName(e.target.value)}
                      className="w-full bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-xl p-2.5 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-300 light:text-[#171513] block mb-1">
                      Quartier / Commune précise (Coordonnées GPS)
                    </label>
                    <select
                      value={selectedZoneId}
                      onChange={(e) => {
                        setSelectedZoneId(e.target.value);
                        setCustomGpsCoords(null);
                        setGpsStatusMsg(null);
                      }}
                      className="w-full bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-xl p-2.5 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none"
                    >
                      <option value="" className="bg-[#10141D] text-white">Choisis un quartier…</option>
                      {locationZoneOptions.map((zone) => (
                        <option key={zone.id} value={zone.id} className="bg-[#10141D] text-white">
                          {zone.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={handleUseCurrentGps}
                      disabled={isLocatingGps}
                      className="w-full py-2 px-3 rounded-xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-[#D4AF37] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{isLocatingGps ? 'Localisation GPS en cours...' : '📍 Utiliser ma position GPS exacte'}</span>
                    </button>
                    {gpsStatusMsg && (
                      <p className="text-[10px] text-[#D4AF37] mt-1 font-medium">
                        {gpsStatusMsg}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-300 light:text-[#171513] block mb-1">
                      Rayon d'alerte autour du lieu
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setNewPlaceRadiusKm(r)}
                          className={`py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                            newPlaceRadiusKm === r
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-extrabold'
                              : 'bg-black/40 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] border-gray-800 light:border-[#E5E0D5]'
                          }`}
                        >
                          {r} km
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddPlaceOpen(false)}
                    className="py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 text-gray-300 light:text-gray-800 text-xs font-bold text-center cursor-pointer"
                  >
                    Annuler
                  </button>

                  <button
                    type="submit"
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs text-center shadow transition-all hover:brightness-105 cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DETAIL OVERLAY MODAL (0 TECHNICAL IDS) */}
      <AnimatePresence>
        {selectedNotif && (
          <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 backdrop-blur-lg flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="w-full max-w-sm bg-[#10141D] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#E5E0D5] rounded-3xl p-5 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="absolute top-4 right-4 w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#E5E0D5] dark:border-transparent bg-[#F1EEE6] dark:bg-transparent light:!bg-[#F1EEE6] light:!text-[#000000] light:!border-[#E5E0D5] text-[#000000] dark:text-gray-400 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X strokeWidth={2.5} className="w-5 h-5 text-[#000000] stroke-[#000000] dark:text-gray-400 dark:stroke-current light:!text-[#000000] light:!stroke-[#000000]" />
              </button>

              <div className="space-y-4">
                <div className="flex items-center gap-2.5 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                  <div className="p-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37]">
                    {getNotifIcon(selectedNotif.type, selectedNotif.severity)}
                  </div>
                  <div>
                    <span className="text-[9px] font-mono font-black uppercase bg-gray-900 light:bg-[#FAF7F0] px-1.5 py-0.2 rounded text-[#D4AF37]">
                      {selectedNotif.severity || selectedNotif.type.replace('_', ' ')}
                    </span>
                    <h4 className="text-[10px] text-gray-500 light:text-[#6B6661] font-mono mt-0.5">
                      {getNotificationTimeAgo(selectedNotif, nowMs)}
                    </h4>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white leading-snug">
                    {selectedNotif.title}
                  </h3>
                  <p className="text-xs text-gray-300 light:text-[#4A4642] leading-relaxed whitespace-pre-wrap bg-black/40 light:bg-[#FAF7F0] p-3.5 rounded-xl border border-gray-900 light:border-[#E5E0D5]">
                    {selectedNotif.message}
                  </p>
                </div>

                {/* Clean human metadata without technical IDs */}
                <div className="p-3 bg-[#1A2234]/30 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] rounded-xl space-y-1.5 text-xs text-gray-400 light:text-[#6B6661]">
                  {selectedNotif.severity && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold">Niveau de gravité :</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        selectedNotif.severity === 'critique' ? 'bg-red-950/60 text-red-400 border border-red-800/40' :
                        selectedNotif.severity === 'eleve' ? 'bg-amber-950/60 text-amber-400 border border-amber-800/40' :
                        'bg-gray-800 text-gray-300'
                      }`}>
                        {selectedNotif.severity}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold">Zone concernée :</span>
                    <span className="text-gray-200 light:text-gray-800 font-semibold">{selectedCity?.name || 'Abidjan'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleTrashOne(selectedNotif.id)}
                    className="col-span-2 py-2 rounded-xl border border-red-500/30 text-red-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Mettre à la corbeille
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedNotif(null)}
                    className="py-2.5 rounded-xl bg-gray-800 light:bg-gray-200 hover:bg-gray-700 light:hover:bg-gray-300 text-gray-300 light:text-gray-800 text-xs font-bold text-center transition-all cursor-pointer"
                  >
                    Fermer
                  </button>

                  {(!onNavigate || resolveContext(selectedNotif)) && (
                  <button
                    type="button"
                    data-testid="notif-open-context"
                    onClick={() => handleOpenContext(selectedNotif)}
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs text-center shadow transition-all hover:brightness-105 cursor-pointer"
                  >
                    Ouvrir Contexte
                  </button>
                  )}
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
