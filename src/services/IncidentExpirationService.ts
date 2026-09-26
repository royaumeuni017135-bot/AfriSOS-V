import { Incident, IncidentType } from '../types';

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

export function isIncidentExpired(incident: Incident): boolean {
  if (incident.intelligenceStatus === 'EXPIRED') {
    return true;
  }
  const maxHours = EXPIRATION_HOURS_BY_TYPE[incident.type] || 6;
  const createdMs = new Date(incident.createdAt).getTime();
  const nowMs = Date.now();
  const elapsedHours = (nowMs - createdMs) / (1000 * 60 * 60);
  return elapsedHours >= maxHours;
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
