import { IncidentType } from '../types';

/**
 * SOURCE UNIQUE DE VÉRITÉ POUR LES DURÉES DE VIE (en heures)
 */
export const EXPIRATION_HOURS_BY_TYPE: Record<IncidentType, number> = {
  trafic: 2,
  accident: 6,
  danger: 6,
  autre: 6,
  incendie: 8,
  inondation: 24,
  route_bloquee: 24,
  coupure: 24,
};

export const PUBLICATION_EXPIRATION_HOURS = 24;
export const CONFIRMATION_EXTENSION_HOURS = 2; // +2h par confirmation
export const MAX_EXTENSION_MULTIPLIER = 2; // Plafonné à 2x la durée de base

/**
 * Récupère la durée de visibilité de base (en heures) pour un type d'incident donné
 */
export function getExpirationDurationHours(type: IncidentType): number {
  return EXPIRATION_HOURS_BY_TYPE[type] ?? 6;
}

export function parseDateToMs(input: any): number {
  if (!input) return Date.now();
  if (input instanceof Date) {
    const t = input.getTime();
    return isNaN(t) ? Date.now() : t;
  }
  if (typeof input === 'number') {
    return input < 1e12 ? input * 1000 : input;
  }
  if (typeof input === 'object') {
    if (typeof input.toDate === 'function') {
      const d = input.toDate();
      return d instanceof Date && !isNaN(d.getTime()) ? d.getTime() : Date.now();
    }
    if (typeof input.seconds === 'number') {
      return input.seconds * 1000;
    }
    if (typeof input._seconds === 'number') {
      return input._seconds * 1000;
    }
  }
  const parsed = new Date(input).getTime();
  return isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Calcule la date initiale d'expiration (ISO String) à partir de la date de création et du type
 */
export function calculateInitialExpiresAt(createdAt: any, type: IncidentType): string {
  const baseHours = getExpirationDurationHours(type);
  const createdMs = parseDateToMs(createdAt);
  return new Date(createdMs + baseHours * 3600000).toISOString();
}

/**
 * Calcule la date initiale d'expiration d'une publication citoyenne (24h)
 */
export function calculatePublicationExpiresAt(createdAt: any): string {
  const createdMs = parseDateToMs(createdAt);
  return new Date(createdMs + PUBLICATION_EXPIRATION_HOURS * 3600000).toISOString();
}

/**
 * Règle de vie : Chaque confirmation communautaire repousse expiresAt de 2h, plafonné à 2 fois la durée de base
 */
export function calculateExtendedExpiresAtOnConfirmation(
  currentExpiresAt: string | undefined,
  createdAt: any,
  type: IncidentType
): string {
  const baseHours = getExpirationDurationHours(type);
  const createdMs = parseDateToMs(createdAt);
  const maxExpiresAtMs = createdMs + (baseHours * MAX_EXTENSION_MULTIPLIER) * 3600000;

  const currentMs = currentExpiresAt && !isNaN(new Date(currentExpiresAt).getTime())
    ? new Date(currentExpiresAt).getTime()
    : (createdMs + baseHours * 3600000);
    
  const extendedMs = currentMs + (CONFIRMATION_EXTENSION_HOURS * 3600000);

  // Plafonnement strict à 2x la durée de base
  const finalMs = Math.min(extendedMs, maxExpiresAtMs);
  return new Date(finalMs).toISOString();
}
