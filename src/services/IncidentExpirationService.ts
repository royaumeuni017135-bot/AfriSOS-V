import { Incident, CitizenPublication } from '../types';
import { 
  EXPIRATION_HOURS_BY_TYPE, 
  PUBLICATION_EXPIRATION_HOURS, 
  calculateInitialExpiresAt, 
  calculatePublicationExpiresAt,
  calculateExtendedExpiresAtOnConfirmation,
  getExpirationDurationHours
} from '../config/expirationConfig';

export { 
  EXPIRATION_HOURS_BY_TYPE, 
  PUBLICATION_EXPIRATION_HOURS, 
  calculateInitialExpiresAt, 
  calculatePublicationExpiresAt,
  calculateExtendedExpiresAtOnConfirmation,
  getExpirationDurationHours
};

/**
 * Calcule la date exacte d'expiration d'un incident.
 * S'il possède un champ expiresAt, l'utilise directement.
 * Sinon, calcule dynamiquement à partir de createdAt et de son type (rétrocompatibilité).
 */
export function getIncidentExpirationDate(incident: Incident): Date {
  if (incident.expiresAt) {
    const d = new Date(incident.expiresAt);
    if (!isNaN(d.getTime())) return d;
  }
  const initialIso = calculateInitialExpiresAt(incident.createdAt, incident.type);
  return new Date(initialIso);
}

/**
 * Détermine de façon déterministe et fiable côté client si un incident est expiré ou résolu.
 */
export function isIncidentExpired(incident: Incident): boolean {
  if (
    incident.confidenceStatus === 'resolu' || 
    incident.intelligenceStatus === 'RESOLVED' || 
    incident.intelligenceStatus === 'EXPIRED'
  ) {
    return true;
  }
  const expDate = getIncidentExpirationDate(incident);
  return Date.now() >= expDate.getTime();
}

/**
 * Calcule la date d'expiration d'une publication citoyenne.
 * Si elle est rattachée à un incident, hérite de la durée de l'incident.
 */
export function getPublicationExpirationDate(pub: CitizenPublication, incidents?: Incident[]): Date {
  if (pub.expiresAt) {
    const d = new Date(pub.expiresAt);
    if (!isNaN(d.getTime())) return d;
  }
  const linkedId = pub.emergencyEventId || pub.incidentId;
  if (linkedId && incidents && incidents.length > 0) {
    const linkedInc = incidents.find(i => i.id === linkedId);
    if (linkedInc) {
      return getIncidentExpirationDate(linkedInc);
    }
  }
  const initialIso = calculatePublicationExpiresAt(pub.createdAt);
  return new Date(initialIso);
}

/**
 * Détermine si une publication citoyenne est expirée.
 */
export function isPublicationExpired(pub: CitizenPublication, incidents?: Incident[]): boolean {
  if ((pub as any).status === 'EXPIRED' || pub.status === 'REMOVED') {
    return true;
  }
  const linkedId = pub.emergencyEventId || pub.incidentId;
  if (linkedId && incidents && incidents.length > 0) {
    const linkedInc = incidents.find(i => i.id === linkedId);
    if (linkedInc) {
      return isIncidentExpired(linkedInc);
    }
  }
  const expDate = getPublicationExpirationDate(pub, incidents);
  return Date.now() >= expDate.getTime();
}

/**
 * Filtre les incidents en deux listes : actifs et expirés.
 */
export function processAndFilterIncidents(incidents: Incident[]): { activeIncidents: Incident[]; expiredIncidents: Incident[] } {
  const activeIncidents: Incident[] = [];
  const expiredIncidents: Incident[] = [];

  for (const inc of incidents) {
    if (isIncidentExpired(inc)) {
      expiredIncidents.push({
        ...inc,
        expiresAt: inc.expiresAt || getIncidentExpirationDate(inc).toISOString(),
        intelligenceStatus: 'EXPIRED'
      });
    } else {
      activeIncidents.push({
        ...inc,
        expiresAt: inc.expiresAt || getIncidentExpirationDate(inc).toISOString()
      });
    }
  }

  return { activeIncidents, expiredIncidents };
}
