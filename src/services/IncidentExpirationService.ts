import { Incident, IncidentType, CitizenPublication } from '../types';

export const EXPIRATION_HOURS_BY_TYPE: Record<IncidentType, number> = {
  accident: 6,
  inondation: 12,
  incendie: 12,
  route_bloquee: 12,
  trafic: 2,
  coupure: 12,
  danger: 6,
  autre: 6,
};

// Durée de validité par défaut des publications citoyennes d'actualité terrain (24 heures)
export const PUBLICATION_EXPIRATION_HOURS = 24;

/**
 * Calcule la date exacte d'expiration d'un incident selon sa typologie
 */
export function getIncidentExpirationDate(incident: Incident): Date {
  const maxHours = EXPIRATION_HOURS_BY_TYPE[incident.type] || 6;
  const createdMs = new Date(incident.createdAt).getTime();
  if (isNaN(createdMs)) return new Date();
  return new Date(createdMs + maxHours * 3600000);
}

/**
 * Détermine de façon déterministe et fiable côté client si un incident est expiré
 */
export function isIncidentExpired(incident: Incident): boolean {
  if (incident.intelligenceStatus === 'EXPIRED') {
    return true;
  }
  const expDate = getIncidentExpirationDate(incident);
  return Date.now() >= expDate.getTime();
}

/**
 * Calcule la date d'expiration d'une publication citoyenne
 * Si elle est rattachée à un incident, hérite de la durée de l'incident
 */
export function getPublicationExpirationDate(pub: CitizenPublication, incidents?: Incident[]): Date {
  const linkedId = pub.emergencyEventId || pub.incidentId;
  if (linkedId && incidents && incidents.length > 0) {
    const linkedInc = incidents.find(i => i.id === linkedId);
    if (linkedInc) {
      return getIncidentExpirationDate(linkedInc);
    }
  }
  const createdMs = new Date(pub.createdAt).getTime();
  if (isNaN(createdMs)) return new Date();
  return new Date(createdMs + PUBLICATION_EXPIRATION_HOURS * 3600000);
}

/**
 * Détermine de façon déterministe si une publication citoyenne est expirée
 */
export function isPublicationExpired(pub: CitizenPublication, incidents?: Incident[]): boolean {
  if ((pub as any).status === 'EXPIRED') {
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

export function processAndFilterIncidents(incidents: Incident[]): { activeIncidents: Incident[]; expiredIncidents: Incident[] } {
  const activeIncidents: Incident[] = [];
  const expiredIncidents: Incident[] = [];

  for (const inc of incidents) {
    if (isIncidentExpired(inc)) {
      expiredIncidents.push({
        ...inc,
        intelligenceStatus: 'EXPIRED'
      });
    } else {
      activeIncidents.push(inc);
    }
  }

  return { activeIncidents, expiredIncidents };
}
