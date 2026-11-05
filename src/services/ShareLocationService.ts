import { SharedLocation, ShareDurationMinutes } from '../types';
import { ShareLocationRepository } from '../repositories/ShareLocationRepository';

declare module '../types' {
  interface SharedLocation {
    expiresAtMs?: number;
  }
}

/**
 * Durées explicites autorisées (en minutes) :
 * - 15 minutes
 * - 1 heure (60 min)
 * - 8 heures (480 min)
 */
export const ALLOWED_DURATIONS: readonly ShareDurationMinutes[] = [15, 60, 480] as const;

export interface GpsPositionInput {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  locationAvailable?: boolean;
}

/**
 * Génère un identifiant cryptographiquement sécurisé et imprévisible (128 bits minimum).
 * Ne contient jamais de coordonnées, ni userId, ni identifiant SOS, ni timestamp seul, ni Math.random seul.
 */
export function generateSecureShareId(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      // Format standard UUID v4 RFC 4122 (128 bits)
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  }

  throw new Error('Générateur cryptographique sécurisé indisponible dans cet environnement.');
}

/**
 * Extrait uniquement le prénom pour ne jamais exposer de nom de famille, email ou numéro sur /s/:shareId.
 */
export function sanitizeFirstNameOnly(rawName?: string): string | undefined {
  if (!rawName || typeof rawName !== 'string') return undefined;
  const trimmed = rawName.trim();
  if (!trimmed) return undefined;
  const firstToken = trimmed.split(/\s+/)[0].replace(/[@0-9+()]/g, '').trim();
  return firstToken || undefined;
}

/**
 * Résout le domaine public officiel pour les liens de partage (https://afrisos.online par défaut).
 */
export function getPublicShareBaseOrigin(): string {
  try {
    const envVal = typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_ORIGIN
      ? String(import.meta.env.VITE_APP_ORIGIN).split(',')[0].trim().replace(/\/+$/, '')
      : '';
    if (envVal) return envVal;
  } catch {}
  return 'https://afrisos.online';
}

export class ShareLocationService {
  /**
   * Valide strictement une position GPS réelle.
   * Refuse immédiatement toute position incomplète, artificielle ou hors-limites.
   * Ne remplace JAMAIS une position invalide par une position par défaut.
   */
  static validateGps(position: GpsPositionInput | null | undefined): { lat: number; lng: number; accuracy: number } {
    if (!position || typeof position !== 'object') {
      throw new Error('Position GPS invalide: position null ou undefined refusée.');
    }

    if (position.locationAvailable === false) {
      throw new Error('Position GPS refusée: locationAvailable est false.');
    }

    const { lat, lng, accuracy } = position;

    if (typeof lat !== 'number' || !Number.isFinite(lat)) {
      throw new Error('Position GPS refusée: latitude non finie ou non numérique.');
    }

    if (typeof lng !== 'number' || !Number.isFinite(lng)) {
      throw new Error('Position GPS refusée: longitude non finie ou non numérique.');
    }

    if (typeof accuracy !== 'number' || !Number.isFinite(accuracy)) {
      throw new Error('Position GPS refusée: précision (accuracy) non finie ou non numérique.');
    }

    if (accuracy < 0) {
      throw new Error('Position GPS refusée: précision (accuracy) négative invalide.');
    }

    if (lat < -90 || lat > 90) {
      throw new Error(`Position GPS refusée: latitude ${lat} hors de l'intervalle [-90, 90].`);
    }

    if (lng < -180 || lng > 180) {
      throw new Error(`Position GPS refusée: longitude ${lng} hors de l'intervalle [-180, 180].`);
    }

    if (lat === 0 && lng === 0) {
      throw new Error('Position GPS refusée: coordonnées nulles (0, 0) refusées.');
    }

    return { lat, lng, accuracy };
  }

  /**
   * Crée un nouveau partage de position sécurisé.
   *
   * @param position Coordonnées GPS réelles et valides
   * @param userId Identifiant strict du créateur
   * @param userName Nom affiché facultatif de l'émetteur
   * @param durationMinutes Durée de validité en minutes (15, 60 ou 480). Par défaut 15.
   */
  static async createShare(
    position: GpsPositionInput | null | undefined,
    userId: string,
    userName?: string,
    durationMinutes: number = 15
  ): Promise<SharedLocation> {
    // 1. Validation de l'utilisateur
    if (!userId || typeof userId !== 'string' || userId.trim() === '') {
      throw new Error('Identifiant utilisateur (userId) obligatoire et non vide.');
    }

    // 2. Validation de la durée
    if (!ALLOWED_DURATIONS.includes(durationMinutes as ShareDurationMinutes)) {
      throw new Error(
        `Durée de partage non autorisée (${durationMinutes} min). Seules les durées de 15 minutes, 1 heure (60 min) ou 8 heures (480 min) sont acceptées.`
      );
    }

    // 3. Validation stricte de la position GPS réelle
    const validCoords = this.validateGps(position);

    // 4. Génération d'un shareId cryptographique imprévisible
    const shareId = generateSecureShareId();

    // 5. Calcul des horodatages et anonymisation stricte (prénom uniquement)
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAtMs = now.getTime() + durationMinutes * 60 * 1000;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const firstNameOnly = sanitizeFirstNameOnly(userName);

    const sharedLocation: SharedLocation = {
      shareId,
      userId: userId.trim(),
      ...(firstNameOnly ? { userName: firstNameOnly } : {}),
      coordinates: {
        lat: validCoords.lat,
        lng: validCoords.lng,
        accuracy: validCoords.accuracy
      },
      createdAt,
      updatedAt: createdAt,
      expiresAt,
      expiresAtMs,
      status: 'ACTIVE'
    };

    // 6. Enregistrement dans le repository (collection sharedLocations)
    return ShareLocationRepository.create(sharedLocation);
  }

  /**
   * Met à jour en direct les coordonnées GPS d'un partage actif.
   */
  static async updatePosition(
    shareId: string,
    position: GpsPositionInput | null | undefined
  ): Promise<boolean> {
    if (!shareId || typeof shareId !== 'string') return false;
    const validCoords = this.validateGps(position);
    return ShareLocationRepository.updateCoordinates(shareId.trim(), validCoords);
  }

  /**
   * Vérifie si un partage est actuellement valide.
   * Vérifie :
   * - Existence du partage
   * - Statut STRICTEMENT 'ACTIVE'
   * - expiresAt non dépassé par rapport à l'heure actuelle
   */
  static isShareValid(share: SharedLocation | null | undefined): boolean {
    if (!share) return false;
    if (share.status !== 'ACTIVE') return false;

    const expiresAtMs =
      typeof share.expiresAtMs === 'number' && Number.isFinite(share.expiresAtMs)
        ? share.expiresAtMs
        : new Date(share.expiresAt).getTime();
    if (isNaN(expiresAtMs) || expiresAtMs <= Date.now()) {
      return false;
    }

    return true;
  }

  /**
   * Révoque un partage de position existant.
   * Seul le propriétaire (userId) peut révoquer son propre partage.
   * Statut positionné à 'REVOKED', aucune suppression physique.
   */
  static async revokeShare(shareId: string, userId: string): Promise<{ success: boolean; error?: string }> {
    if (!shareId || typeof shareId !== 'string') {
      return { success: false, error: 'shareId obligatoire.' };
    }
    if (!userId || typeof userId !== 'string') {
      return { success: false, error: 'userId obligatoire.' };
    }

    return ShareLocationRepository.revoke(shareId.trim(), userId.trim());
  }

  /**
   * Génère le chemin souverain de partage AfriSOS.
   * Format strict : /s/{shareId}
   * Ne contient aucune coordonnée GPS, aucun token, aucun identifiant SOS, aucun userId.
   */
  static getShareUrl(shareId: string): string {
    if (!shareId || typeof shareId !== 'string' || shareId.trim() === '') {
      throw new Error('shareId obligatoire pour générer l’URL.');
    }

    return `/s/${encodeURIComponent(shareId.trim())}`;
  }

  /**
   * Génère l'URL complète https://afrisos.online/s/<shareId> pour WhatsApp et SMS.
   */
  static getFullShareUrl(shareId: string): string {
    const base = getPublicShareBaseOrigin();
    return `${base}${this.getShareUrl(shareId)}`;
  }
}
