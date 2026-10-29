import { useMemo, useState, useEffect } from 'react';
import { Alert, Incident, CitizenPublication, CityPreset } from '../types';
import { filterIncidentsForCity } from '../data/locations';
import { isIncidentExpired, isPublicationExpired } from '../services/IncidentExpirationService';
import { IncidentRepository, isMockIncident } from '../repositories/IncidentRepository';
import { auth } from '../config/firebase';
import { isOfficialPinnedPublication } from '../config/founder';

export type VigilanceItemType = 'INCIDENT' | 'PUBLICATION' | 'ALERT';

export interface VigilanceFeedItem {
  id: string;
  itemType: VigilanceItemType;
  timestamp: string; // ISO String valide garantie
  timeAgo: string; // Format lisible garanti sans NaN
  title: string;
  content: string;
  badgeLabel: string;
  badgeType: 'critical' | 'warning' | 'community' | 'info' | 'gold';
  status: 'ACTIVE' | 'RECENT' | 'RESOLVED';
  isPinned?: boolean;
  isCritical: boolean;
  isNearby: boolean;
  locationName: string;
  authorId?: string;
  authorName: string;
  authorPseudo?: string;
  authorAvatar?: string;
  authorLevel?: string;
  mediaType?: 'PHOTO' | 'VIDEO' | 'TEXT';
  mediaUrl?: string;
  posterUrl?: string;
  media?: any[];
  likesCount?: number;
  likedBy?: string[];
  dislikesCount?: number;
  dislikedBy?: string[];
  commentsCount?: number;
  comments?: any[];
  incidentData?: Incident;
  publicationData?: CitizenPublication;
  alertData?: Alert;
}

export interface UnifiedFeedResult {
  feedItems: VigilanceFeedItem[];
  criticalIncidents: Incident[];
}

/**
 * Calcul du score de priorité unifié pour le tri.
 */
export function getPriorityScore(item: VigilanceFeedItem): number {
  const severity = item.incidentData?.severity || (item.publicationData as any)?.severity || (item.isCritical ? 'critique' : 'faible');
  const type = (item.incidentData?.type || (item.publicationData as any)?.type || '').toLowerCase();
  
  if (severity === 'critique' || item.isCritical || type === 'incendie' || type === 'agression') {
    return 4; // Critique / Urgent
  }
  if (severity === 'eleve' || type === 'accident' || type === 'danger') {
    return 3; // Élevé / Incident majeur
  }
  if (severity === 'modere' || type === 'perturbation' || type === 'travaux' || type === 'panne') {
    return 2; // Modéré / Perturbation
  }
  return 1; // Faible ou simple publication
}

/**
 * Valide et convertit une chaîne en date ISO standardisée.
 * Retourne null si la date est corrompue ou invalide.
 */
function parseValidDate(input?: any): string | null {
  if (!input) return null;
  const d = new Date(input);
  const time = d.getTime();
  if (isNaN(time) || time <= 0) return null;
  return d.toISOString();
}

/**
 * Calcul du temps écoulé garanti sans aucun "NaN".
 */
export function safeTimeAgo(isoString: string): string {
  try {
    const time = new Date(isoString).getTime();
    if (isNaN(time)) return 'Récemment';
    const diffMs = Date.now() - time;
    if (isNaN(diffMs) || diffMs < 0) return "À l'instant";
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `Il y a ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (isNaN(diffDays)) return 'Récemment';
    return `Il y a ${diffDays} j`;
  } catch {
    return 'Récemment';
  }
}

export function sortFeedItems(a: VigilanceFeedItem, b: VigilanceFeedItem): number {
  // 0. Annonce officielle épinglée par le Fondateur : TOUJOURS en premier absolu dans le fil
  const isPinnedA = Boolean(a.isPinned);
  const isPinnedB = Boolean(b.isPinned);
  if (isPinnedA && !isPinnedB) return -1;
  if (!isPinnedA && isPinnedB) return 1;

  // 1. Terminé / Résolu à la fin
  const isResolvedA = a.status === 'RESOLVED' || a.incidentData?.confidenceStatus === 'resolu' || a.publicationData?.currentStatus === 'termine';
  const isResolvedB = b.status === 'RESOLVED' || b.incidentData?.confidenceStatus === 'resolu' || b.publicationData?.currentStatus === 'termine';
  
  if (isResolvedA && !isResolvedB) return 1;
  if (!isResolvedA && isResolvedB) return -1;

  // 2. Score par type / gravité
  const scoreA = getPriorityScore(a);
  const scoreB = getPriorityScore(b);

  if (scoreA !== scoreB) {
    return scoreB - scoreA; // Plus haute priorité en premier
  }

  // 3. Tri par date décroissante (plus récent en premier)
  const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
  const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
  return timeB - timeA;
}

export const useUnifiedFeed = (
  alerts: Alert[],
  incidents: Incident[],
  publications: CitizenPublication[],
  selectedCity: CityPreset,
  currentUserId?: string,
  options?: { excludeMine?: boolean; includeHidden?: boolean; isOfficialAnnouncementEnabled?: boolean; includeExpired?: boolean }
): UnifiedFeedResult => {
  // Réévaluation périodique toutes les 30 secondes pour retirer immédiatement les éléments qui expirent pendant que l'utilisateur reste sur l'accueil
  const [nowTick, setNowTick] = useState(() => Math.floor(Date.now() / 30000));
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Math.floor(Date.now() / 30000));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  return useMemo(() => {
    const demoMode = IncidentRepository.isDemoMode();
    const rawCityIncidents = filterIncidentsForCity(incidents, selectedCity);
    // Filtrage strict : éliminer tout incident mock (inc_101..inc_114) sauf si le mode démo est explicitement activé
    const validCityIncidents = demoMode ? rawCityIncidents : rawCityIncidents.filter(inc => !isMockIncident(inc));

    // 1. EXTRACTION DES INCIDENTS CRITIQUES À PART (Pour les alertes / notifications)
    const criticalIncidents = validCityIncidents.filter((inc) => {
      if (isIncidentExpired(inc)) return false;
      return (
        inc.severity === 'critique' ||
        inc.type === 'incendie' ||
        (inc.confirmationsCount || 0) >= 3
      );
    });

    // 2. CONSTITUTION DE LA LISTE UNIQUE DES PUBLICATIONS & INCIDENTS (SANS LES ALERTES)
    const feedItems: VigilanceFeedItem[] = [];
    const seenIncidentIds = new Set<string>();
    const seenFeedIds = new Set<string>();
    const allowPinnedOfficial = options?.isOfficialAnnouncementEnabled !== false;

    // A. D'abord les publications citoyennes (qui contiennent les médias terrain vérifiés)
    publications.forEach((pub) => {
      if (pub.status === 'REMOVED') return;
      if (pub.status === 'HIDDEN' && !options?.includeHidden) return;

      const isAuthor = Boolean(
        currentUserId && (
          pub.authorId === currentUserId || 
          (auth?.currentUser?.uid && pub.authorId === auth.currentUser.uid)
        )
      );
      
      // Option pour exclure ses propres publications du fil public
      if (options?.excludeMine && isAuthor) return;

      const isExpired = isPublicationExpired(pub, incidents) || pub.currentStatus === 'termine';
      if (isExpired && !options?.includeExpired) return;

      const validDate = parseValidDate(pub.createdAt);
      if (!validDate) return; // Exclusion des documents sans date valide

      // Marquer les liens d'incidents pour éviter de les doubler
      if (pub.id) seenFeedIds.add(pub.id);
      if (pub.emergencyEventId) seenIncidentIds.add(pub.emergencyEventId);
      if (pub.incidentId) seenIncidentIds.add(pub.incidentId);

      const isCritical = Boolean(pub.emergencyEventId || pub.incidentId);

      const isPinnedOfficial = allowPinnedOfficial && isOfficialPinnedPublication(pub);
      const badgeLabel = isPinnedOfficial 
        ? '📌 Annonce officielle' 
        : isExpired
          ? '✅ TERMINÉ / RÉSOLU'
          : (pub.mediaType === 'PHOTO' ? '📷 PHOTO CITOYENNE' : '🎥 VIDÉO CITOYENNE');
      const badgeType: 'critical' | 'warning' | 'community' | 'info' | 'gold' = isPinnedOfficial
        ? 'gold'
        : 'info';

      feedItems.push({
        id: pub.id,
        itemType: 'PUBLICATION',
        isPinned: isPinnedOfficial,
        timestamp: validDate,
        timeAgo: safeTimeAgo(validDate),
        title: pub.title || pub.caption || (pub.mediaType === 'PHOTO' ? 'Photo citoyenne' : 'Vidéo citoyenne'),
        content: pub.details || pub.caption || '',
        badgeLabel,
        badgeType,
        status: isExpired ? 'RESOLVED' : 'ACTIVE',
        isCritical: isExpired ? false : isCritical,
        isNearby: true,
        locationName: pub.location?.addressName || pub.location?.district || selectedCity.name,
        authorId: pub.authorId,
        authorName: pub.authorName || 'Citoyen AfriSOS',
        authorAvatar: pub.authorAvatar,
        authorLevel: pub.authorLevel,
        mediaType: pub.mediaType || pub.media?.[0]?.type || (pub.mediaUrl?.includes('/videos/') ? 'VIDEO' : 'PHOTO'),
        mediaUrl: pub.mediaUrl || pub.media?.[0]?.url,
        posterUrl: pub.posterUrl || pub.media?.[0]?.posterUrl,
        media: pub.media,
        likesCount: pub.likesCount || 0,
        likedBy: pub.likedBy || [],
        dislikesCount: pub.dislikesCount || 0,
        dislikedBy: pub.dislikedBy || [],
        commentsCount: pub.commentsCount || 0,
        comments: pub.comments || [],
        publicationData: pub
      });
    });

    // B. Ensuite les incidents réels de terrain (en éliminant strictly les doublons et les expirés)
    validCityIncidents.forEach((inc) => {
      const isAuthor = Boolean(
        currentUserId && (
          inc.authorId === currentUserId || 
          (auth?.currentUser?.uid && inc.authorId === auth.currentUser.uid)
        )
      );

      // Option pour exclure ses propres signalements du fil public
      if (options?.excludeMine && isAuthor) return;

      const isExpired = isIncidentExpired(inc) || inc.currentStatus === 'termine' || inc.confidenceStatus === 'resolu';
      if (isExpired && !options?.includeExpired) return;

      if (seenIncidentIds.has(inc.id) || seenFeedIds.has(inc.id)) return; // Déjà présent via une publication

      const validDate = parseValidDate(inc.createdAt);
      if (!validDate) return; // Exclusion des dates invalides

      seenFeedIds.add(inc.id);

      const isResolved = inc.confidenceStatus === 'resolu' || isExpired;
      const isConfirmed = inc.confidenceStatus === 'confirme';
      const isCritical = inc.severity === 'critique' || inc.type === 'incendie' || (inc.confirmationsCount || 0) >= 3;

      let badgeLabel = '🟡 SIGNALEMENT EN COURS';
      let badgeType: 'critical' | 'warning' | 'info' = 'warning';
      if (isResolved) {
        badgeLabel = '✅ INCIDENT TERMINÉ';
        badgeType = 'info';
      } else if (isConfirmed) {
        badgeLabel = '🔴 INCIDENT CONFIRMÉ';
        badgeType = 'critical';
      } else if (inc.confidenceStatus === 'peu_fiable') {
        badgeLabel = '🟢 PEU FIABLE / CONTESTÉ';
        badgeType = 'info';
      }

      const normalizedConfirms = Array.isArray(inc.confirmerIds)
        ? inc.confirmerIds.length
        : (inc.confirmationsCount === 1 && inc.confirmerIds === undefined && !isMockIncident(inc) ? 0 : (inc.confirmationsCount || 0));
      const normalizedContests = Array.isArray(inc.contesterIds)
        ? inc.contesterIds.length
        : (inc.contestationsCount || 0);

      feedItems.push({
        id: inc.id,
        itemType: 'INCIDENT',
        timestamp: validDate,
        timeAgo: safeTimeAgo(validDate),
        title: inc.title,
        content: inc.description || 'Incident signalé par un citoyen sentinelle.',
        badgeLabel,
        badgeType,
        status: isResolved ? 'RESOLVED' : 'ACTIVE',
        isCritical: isResolved ? false : isCritical,
        isNearby: true,
        locationName: `${inc.location.addressName} (${inc.location.district || inc.location.city})`,
        authorId: inc.authorId,
        authorName: inc.authorName || 'Citoyen Sentinelle',
        authorPseudo: (inc as any).authorPseudo || inc.authorName || 'Citoyen Sentinelle',
        authorAvatar: inc.authorAvatar,
        authorLevel: inc.authorLevel || 'Sentinelle',
        mediaType: (inc.media?.[0]?.type === 'VIDEO' || inc.mediaUrl?.includes('/videos/') || inc.mediaUrl?.endsWith('.mp4') || inc.mediaUrl?.endsWith('.webm')) ? 'VIDEO' : (inc.mediaUrl || inc.media?.[0]?.url ? 'PHOTO' : undefined),
        mediaUrl: inc.mediaUrl || inc.media?.[0]?.url,
        posterUrl: inc.posterUrl || inc.media?.[0]?.posterUrl,
        media: inc.media,
        likesCount: normalizedConfirms,
        likedBy: inc.confirmerIds || [],
        dislikesCount: normalizedContests,
        dislikedBy: inc.contesterIds || [],
        incidentData: inc
      });
    });

    // C. Tri unifié et rigoureux par type/criticité puis par date décroissante
    feedItems.sort(sortFeedItems);

    return {
      feedItems,
      criticalIncidents
    };
  }, [alerts, incidents, publications, selectedCity, currentUserId, options?.excludeMine, options?.includeHidden, options?.isOfficialAnnouncementEnabled, options?.includeExpired, nowTick]);
};
