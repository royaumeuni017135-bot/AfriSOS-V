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
    incident.intelligenceStatus === 'EXPIRED' ||
    incident.intelligenceStatus === 'RESOLVED' ||
    incident.currentStatus === 'termine' ||
    incident.confidenceStatus === 'resolu' ||
    (incident as any).status === 'EXPIRED' ||
    (incident as any).status === 'RESOLVED'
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
  if (pub.isIndefinite) {
    return new Date(Date.now() + 100 * 365 * 24 * 3600 * 1000); // Sans durée (infinie)
  }
  if (pub.validUntil) {
    const d = new Date(pub.validUntil);
    if (!isNaN(d.getTime())) return d;
  }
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
 * Détermine si une publication citoyenne est expirée ou pas encore active.
 */
export function isPublicationExpired(pub: CitizenPublication, incidents?: Incident[]): boolean {
  if (
    (pub as any).status === 'EXPIRED' ||
    (pub as any).status === 'RESOLVED' ||
    pub.status === 'REMOVED' ||
    pub.currentStatus === 'termine' ||
    (pub as any).intelligenceStatus === 'EXPIRED' ||
    (pub as any).intelligenceStatus === 'RESOLVED' ||
    (pub as any).confidenceStatus === 'resolu'
  ) {
    return true;
  }

  // Si une date de début programmée dans le futur existe, invisible avant validFrom
  if (pub.validFrom) {
    const fromDate = new Date(pub.validFrom);
    if (!isNaN(fromDate.getTime()) && Date.now() < fromDate.getTime()) {
      return true;
    }
  }

  // Publication sans durée (« Sans durée ») : jamais expirée
  if (pub.isIndefinite) {
    return false;
  }

  // Si une date de fin validUntil est définie
  if (pub.validUntil) {
    const untilDate = new Date(pub.validUntil);
    if (!isNaN(untilDate.getTime())) {
      return Date.now() >= untilDate.getTime();
    }
  }

  // 2) SIGNAL SOUVERAIN OFFICIEL : une publication isOfficial && isIndefinite ne doit JAMAIS être masquée parce qu'un incident lié a expiré.
  if (!(pub.isOfficial && pub.isIndefinite)) {
    const linkedId = pub.emergencyEventId || pub.incidentId;
    if (linkedId && incidents && incidents.length > 0) {
      const linkedInc = incidents.find(i => i.id === linkedId);
      if (linkedInc) {
        return isIncidentExpired(linkedInc);
      }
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
