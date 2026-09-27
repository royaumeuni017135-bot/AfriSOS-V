import { useMemo } from 'react';
import { Alert, Incident, CitizenPublication, CityPreset } from '../types';
import { filterAlertsForCity, filterIncidentsForCity } from '../data/locations';
import { formatTimeAgo } from '../utils/storage';
import { formatAlertTerritory } from '../utils/territoryFormatters';

export type VigilanceItemType = 'ALERT' | 'INCIDENT' | 'PUBLICATION';

export interface VigilanceFeedItem {
  id: string;
  itemType: VigilanceItemType;
  timestamp: string;
  timeAgo: string;
  title?: string;
  content: string;
  badgeLabel: string;
  badgeType: 'critical' | 'warning' | 'community' | 'info';
  status: 'ACTIVE' | 'RECENT' | 'RESOLVED';
  isCritical: boolean;
  isNearby: boolean;
  locationName: string;
  alertData?: Alert;
  incidentData?: Incident;
  publicationData?: CitizenPublication;
}

export const useUnifiedFeed = (
  alerts: Alert[],
  incidents: Incident[],
  publications: CitizenPublication[],
  selectedCity: CityPreset
): VigilanceFeedItem[] => {
  return useMemo(() => {
    const items: VigilanceFeedItem[] = [];

    const cityAlerts = filterAlertsForCity(alerts, selectedCity);
    const validCityIncidents = filterIncidentsForCity(incidents, selectedCity);

    // A. ALERTES
    cityAlerts.forEach((alt) => {
      const isResolved = alt.status === 'RESOLVED';
      const isCritical = alt.severity === 'critique' || alt.severity === 'eleve';
      const timestamp = alt.updatedAt || alt.createdAt;

      items.push({
        id: `alert_${alt.alertId}`,
        itemType: 'ALERT',
        timestamp,
        timeAgo: formatTimeAgo(timestamp),
        title: alt.title,
        content: alt.description,
        badgeLabel: isCritical ? '🚨 ALERTE CRITIQUE' : '⚠️ ALERTE ACTIVE',
        badgeType: isCritical ? 'critical' : 'warning',
        status: isResolved ? 'RESOLVED' : 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: formatAlertTerritory(alt),
        alertData: alt
      });
    });

    // B. INCIDENTS (hors EXPIRED)
    validCityIncidents.forEach((inc) => {
      if (inc.intelligenceStatus === 'EXPIRED') return;

      const isResolved = inc.confidenceStatus === 'resolu';
      const isConfirmed = inc.confidenceStatus === 'confirme';
      const isCritical = inc.type === 'incendie' || inc.type === 'accident' || (inc.confirmationsCount || 0) >= 3;

      let badgeLabel = '🟡 SIGNALEMENT EN COURS';
      let badgeType: 'critical' | 'warning' | 'info' = 'warning';
      if (isConfirmed) {
        badgeLabel = '🔴 INCIDENT CONFIRMÉ';
        badgeType = 'critical';
      } else if (inc.confidenceStatus === 'peu_fiable') {
        badgeLabel = '🟢 PEU FIABLE / CONTESTÉ';
        badgeType = 'info';
      }

      items.push({
        id: `inc_${inc.id}`,
        itemType: 'INCIDENT',
        timestamp: inc.createdAt,
        timeAgo: formatTimeAgo(inc.createdAt),
        title: inc.title,
        content: inc.description || 'Incident signalé par un citoyen sentinelle.',
        badgeLabel,
        badgeType,
        status: isResolved ? 'RESOLVED' : 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: `${inc.location.addressName} (${inc.location.district || inc.location.city})`,
        incidentData: inc
      });
    });

    // C. PUBLICATIONS
    publications.forEach((pub) => {
      const timestamp = pub.createdAt;
      const isCritical = Boolean(pub.emergencyEventId || pub.incidentId);

      items.push({
        id: `pub_${pub.id}`,
        itemType: 'PUBLICATION',
        timestamp,
        timeAgo: formatTimeAgo(timestamp),
        title: pub.caption || (pub.mediaType === 'PHOTO' ? 'Photo citoyenne' : 'Vidéo citoyenne'),
        content: pub.caption || '',
        badgeLabel: pub.mediaType === 'PHOTO' ? '📷 PHOTO CITOYENNE' : '🎥 VIDÉO CITOYENNE',
        badgeType: 'info',
        status: 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: pub.location?.addressName || pub.location?.district || selectedCity.name,
        publicationData: pub
      });
    });

    return items.sort((a, b) => {
      const isTermA = a.status === 'RESOLVED';
      const isTermB = b.status === 'RESOLVED';
      if (isTermA && !isTermB) return 1;
      if (!isTermA && isTermB) return -1;

      if (a.isCritical && !b.isCritical) {
        const ageA = Date.now() - new Date(a.timestamp).getTime();
        if (ageA < 24 * 3600 * 1000) return -1;
      }
      if (b.isCritical && !a.isCritical) {
        const ageB = Date.now() - new Date(b.timestamp).getTime();
        if (ageB < 24 * 3600 * 1000) return 1;
      }

      const timeA = new Date(a.timestamp).getTime() || 0;
      const timeB = new Date(b.timestamp).getTime() || 0;
      return timeB - timeA;
    });
  }, [alerts, incidents, publications, selectedCity]);
};
