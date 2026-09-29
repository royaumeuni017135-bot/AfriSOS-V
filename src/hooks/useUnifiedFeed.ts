import { useMemo } from 'react';
import { Alert, Incident, CitizenPublication, CityPreset } from '../types';
import { filterIncidentsForCity } from '../data/locations';
import { isIncidentExpired, isPublicationExpired } from '../services/IncidentExpirationService';
import { IncidentRepository, isMockIncident } from '../repositories/IncidentRepository';

export type VigilanceItemType = 'INCIDENT' | 'PUBLICATION' | 'ALERT';

export interface VigilanceFeedItem {
  id: string;
  itemType: VigilanceItemType;
  timestamp: string; // ISO String valide garantie
  timeAgo: string; // Format lisible garanti sans NaN
  title: string;
  content: string;
  badgeLabel: string;
  badgeType: 'critical' | 'warning' | 'community' | 'info';
  status: 'ACTIVE' | 'RECENT' | 'RESOLVED';
  isCritical: boolean;
  isNearby: boolean;
  locationName: string;
  authorId?: string;
  authorName: string;
  authorAvatar?: string;
  authorLevel?: string;
  mediaType?: 'PHOTO' | 'VIDEO' | 'TEXT';
  mediaUrl?: string;
  likesCount?: number;
  likedBy?: string[];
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

export const useUnifiedFeed = (
  alerts: Alert[],
  incidents: Incident[],
  publications: CitizenPublication[],
  selectedCity: CityPreset
): UnifiedFeedResult => {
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

    // A. D'abord les publications citoyennes (qui contiennent les médias terrain vérifiés)
    publications.forEach((pub) => {
      if (pub.status === 'REMOVED' || pub.status === 'HIDDEN') return;
      if (isPublicationExpired(pub, incidents)) return;
      const validDate = parseValidDate(pub.createdAt);
      if (!validDate) return; // Exclusion des documents sans date valide

      // Marquer les liens d'incidents pour éviter de les doubler
      if (pub.id) seenFeedIds.add(pub.id);
      if (pub.emergencyEventId) seenIncidentIds.add(pub.emergencyEventId);
      if (pub.incidentId) seenIncidentIds.add(pub.incidentId);

      const isCritical = Boolean(pub.emergencyEventId || pub.incidentId);

      feedItems.push({
        id: pub.id,
        itemType: 'PUBLICATION',
        timestamp: validDate,
        timeAgo: safeTimeAgo(validDate),
        title: pub.caption || (pub.mediaType === 'PHOTO' ? 'Photo citoyenne' : 'Vidéo citoyenne'),
        content: pub.caption || '',
        badgeLabel: pub.mediaType === 'PHOTO' ? '📷 PHOTO CITOYENNE' : '🎥 VIDÉO CITOYENNE',
        badgeType: 'info',
        status: 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: pub.location?.addressName || pub.location?.district || selectedCity.name,
        authorId: pub.authorId,
        authorName: pub.authorName || 'Citoyen AfriSOS',
        authorAvatar: pub.authorAvatar,
        authorLevel: pub.authorLevel || 'Sentinelle Citoyenne',
        mediaType: pub.mediaType,
        mediaUrl: pub.mediaUrl,
        likesCount: pub.likesCount || 0,
        likedBy: pub.likedBy || [],
        commentsCount: pub.commentsCount || 0,
        comments: pub.comments || [],
        publicationData: pub
      });
    });

    // B. Ensuite les incidents réels de terrain (en éliminant strictement les doublons et les expirés)
    validCityIncidents.forEach((inc) => {
      if (isIncidentExpired(inc)) return;
      if (seenIncidentIds.has(inc.id) || seenFeedIds.has(inc.id)) return; // Déjà présent via une publication

      const validDate = parseValidDate(inc.createdAt);
      if (!validDate) return; // Exclusion des dates invalides

      seenFeedIds.add(inc.id);

      const isResolved = inc.confidenceStatus === 'resolu';
      const isConfirmed = inc.confidenceStatus === 'confirme';
      const isCritical = inc.severity === 'critique' || inc.type === 'incendie' || (inc.confirmationsCount || 0) >= 3;

      let badgeLabel = '🟡 SIGNALEMENT EN COURS';
      let badgeType: 'critical' | 'warning' | 'info' = 'warning';
      if (isConfirmed) {
        badgeLabel = '🔴 INCIDENT CONFIRMÉ';
        badgeType = 'critical';
      } else if (inc.confidenceStatus === 'peu_fiable') {
        badgeLabel = '🟢 PEU FIABLE / CONTESTÉ';
        badgeType = 'info';
      }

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
        isCritical,
        isNearby: true,
        locationName: `${inc.location.addressName} (${inc.location.district || inc.location.city})`,
        authorId: inc.authorId,
        authorName: inc.authorName || 'Citoyen Sentinelle',
        authorAvatar: inc.authorAvatar,
        authorLevel: inc.authorLevel || 'Sentinelle',
        mediaType: (inc.mediaUrl?.includes('/videos/') || inc.mediaUrl?.endsWith('.mp4')) ? 'VIDEO' : (inc.mediaUrl ? 'PHOTO' : undefined),
        mediaUrl: inc.mediaUrl,
        likesCount: inc.confirmationsCount || 0,
        incidentData: inc
      });
    });

    // C. Tri rigoureux par date décroissante (plus récents en haut, résolus en bas)
    feedItems.sort((a, b) => {
      const isTermA = a.status === 'RESOLVED';
      const isTermB = b.status === 'RESOLVED';
      if (isTermA && !isTermB) return 1;
      if (!isTermA && isTermB) return -1;

      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return timeB - timeA;
    });

    return {
      feedItems,
      criticalIncidents
    };
  }, [alerts, incidents, publications, selectedCity]);
};
