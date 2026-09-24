import { CitizenPublication, CitizenPublicationComment, CitizenPublicationStatus, CreatePublicationInput } from '../types';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { calculateDistanceKm } from '../data/locations';

export const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';
const SAVED_PUBLICATIONS_STORAGE_PREFIX = 'afrisos_saved_pubs_';

// Cache anti-rebond pour éviter les soumissions accidentelles en double
const recentSubmissionsCache = new Map<string, number>();

export class PublicationService {
  /**
   * Vérifie si un utilisateur est le Fondateur Suprême
   */
  static isFounder(email?: string): boolean {
    if (!email) return false;
    return email.toLowerCase().trim() === SUPER_FOUNDER_EMAIL;
  }

  /**
   * Récupère le flux de publications autorisé pour l'utilisateur actuel.
   * - Le Fondateur voit toutes les publications (y compris PENDING, HIDDEN, REMOVED)
   * - L'utilisateur régulier ne voit que les contenus PUBLISHED et ses propres PENDING
   */
  static getPublicationsForUser(currentUserId: string, currentUserEmail?: string): CitizenPublication[] {
    const all = PublicationRepository.getAll();
    const isSuperFounder = this.isFounder(currentUserEmail);

    if (isSuperFounder) {
      return all;
    }

    return all.filter(pub => {
      // Les publications supprimées ne sont jamais affichées aux utilisateurs normaux
      if (pub.status === 'REMOVED' || pub.status === 'HIDDEN') {
        return false;
      }
      // Contenus publiés visibles par tous
      if (pub.status === 'PUBLISHED') {
        return true;
      }
      // Les contenus en attente ne sont visibles que par leur propre auteur
      if (pub.status === 'PENDING' && pub.authorId === currentUserId) {
        return true;
      }
      return false;
    });
  }

  /**
   * Récupère uniquement les publications de l'utilisateur connecté ("Mes publications").
   */
  static getMyPublications(currentUserId: string): CitizenPublication[] {
    const all = PublicationRepository.getAll();
    return all.filter(pub => pub.authorId === currentUserId && pub.status !== 'REMOVED');
  }

  /**
   * Récupère uniquement les publications citoyennes visibles disposant de coordonnées GPS valides.
   */
  static getGeolocatedPublications(currentUserId: string, currentUserEmail?: string): CitizenPublication[] {
    const pubs = this.getPublicationsForUser(currentUserId, currentUserEmail);
    return pubs.filter(pub => {
      const lat = pub.location?.lat ?? pub.location?.latitude;
      const lng = pub.location?.lng ?? pub.location?.longitude;
      return typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng);
    });
  }

  /**
   * Ordonnancement / Classement du flux communautaire commun :
   * - Le flux reste ENTIER et COMMUN à tous les utilisateurs (aucune publication n'est éliminée).
   * - Publications pertinentes et proches géographiquement en priorité.
   * - Publications associées à une urgence récente (< 24h) en avant.
   * - Puis publications globales récentes par ordre chronologique décroissant.
   */
  static rankPublicationsForViewer(
    publications: CitizenPublication[],
    viewerCoords?: { lat: number; lng: number } | null
  ): CitizenPublication[] {
    const now = Date.now();

    return [...publications].sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime() || 0;
      const timeB = new Date(b.createdAt).getTime() || 0;
      const ageHoursA = (now - timeA) / (1000 * 3600);
      const ageHoursB = (now - timeB) / (1000 * 3600);

      const isEmA = Boolean(a.emergencyEventId) && ageHoursA < 24;
      const isEmB = Boolean(b.emergencyEventId) && ageHoursB < 24;

      // 1. Urgence active récente prioritaire absolue
      if (isEmA && !isEmB) return -1;
      if (isEmB && !isEmA) return 1;

      // 2. Proximité géographique si des coordonnées de l'utilisateur sont fournies
      if (viewerCoords && typeof viewerCoords.lat === 'number' && typeof viewerCoords.lng === 'number') {
        const latA = a.location?.lat ?? a.location?.latitude;
        const lngA = a.location?.lng ?? a.location?.longitude;
        const latB = b.location?.lat ?? b.location?.latitude;
        const lngB = b.location?.lng ?? b.location?.longitude;

        const hasGeoA = typeof latA === 'number' && typeof lngA === 'number' && !isNaN(latA);
        const hasGeoB = typeof latB === 'number' && typeof lngB === 'number' && !isNaN(latB);

        const distA = hasGeoA ? calculateDistanceKm(viewerCoords.lat, viewerCoords.lng, latA!, lngA!) : 9999;
        const distB = hasGeoB ? calculateDistanceKm(viewerCoords.lat, viewerCoords.lng, latB!, lngB!) : 9999;

        const isNearbyA = distA <= 25;
        const isNearbyB = distB <= 25;

        // Si l'une est dans le périmètre proche (< 25km) et pas l'autre (pour des publications récentes < 72h)
        if (isNearbyA && !isNearbyB && ageHoursA < 72) return -1;
        if (isNearbyB && !isNearbyA && ageHoursB < 72) return 1;

        // Si les deux sont proches, la plus proche et la plus récente est mise en avant
        if (isNearbyA && isNearbyB) {
          const scoreA = (distA * 0.4) + (ageHoursA * 0.6);
          const scoreB = (distB * 0.4) + (ageHoursB * 0.6);
          return scoreA - scoreB;
        }
      }

      // 3. Décroissant chronologique strict par défaut
      return timeB - timeA;
    });
  }

  /**
   * Création d'une nouvelle publication citoyenne avec contrôle anti-rebond / double envoi.
   */
  static createPublication(input: CreatePublicationInput): { 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  } {
    // 1. Validation de contenu : Obligation stricte d'une PHOTO ou d'une VIDÉO hébergée R2 (Base64 et texte seul interdits)
    const captionTrimmed = (input.caption || '').trim();
    if (!input.mediaUrl || input.mediaUrl.startsWith('data:') || (input.mediaType !== 'PHOTO' && input.mediaType !== 'VIDEO')) {
      return { 
        success: false, 
        error: "Impossible d'envoyer la photo pour le moment. Réessayez." 
      };
    }

    // 2. Protection contre les doubles publications rapides (multi-clics dans les 3.5 secondes)
    const idempotencyKey = `${input.authorId}_${captionTrimmed.slice(0, 30)}_${input.mediaType}`;
    const now = Date.now();
    const lastSubTime = recentSubmissionsCache.get(idempotencyKey);
    if (lastSubTime && now - lastSubTime < 3500) {
      return { 
        success: false, 
        error: 'Une publication identique est déjà en cours de transmission. Veuillez patienter un instant.' 
      };
    }
    recentSubmissionsCache.set(idempotencyKey, now);

    // 3. Construction du modèle de publication avec coordonnées unifiées
    const loc = input.location ? {
      ...input.location,
      lat: input.location.lat ?? input.location.latitude,
      lng: input.location.lng ?? input.location.longitude,
      latitude: input.location.latitude ?? input.location.lat,
      longitude: input.location.longitude ?? input.location.lng,
    } : undefined;

    const publicationId = `pub_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const newPublication: CitizenPublication = {
      id: publicationId,
      authorId: input.authorId,
      authorName: input.authorName || 'Citoyen AfriSOS',
      authorAvatar: input.authorAvatar,
      authorLevel: input.authorLevel || 'Sentinelle Citoyenne',
      caption: captionTrimmed,
      mediaType: input.mediaType,
      mediaUrl: input.mediaUrl,
      mediaThumbnail: input.mediaThumbnail,
      createdAt: new Date().toISOString(),
      location: loc,
      status: 'PUBLISHED',
      visibility: input.visibility || 'PUBLIC',
      reportCount: 0,
      reportedBy: [],
      likesCount: 0,
      likedBy: [],
      comments: [],
      emergencyEventId: input.emergencyEventId,
      emergencyTitle: input.emergencyTitle
    };

    // 4. Enregistrement pérenne et synchronisation
    PublicationRepository.add(newPublication);

    return { 
      success: true, 
      publication: newPublication 
    };
  }

  /**
   * Signalement citoyen d'une publication (contenu inapproprié, diffamation, fausse alerte).
   * Si 3 signalements distincts sont enregistrés, le statut passe automatiquement à HIDDEN.
   */
  static reportPublication(
    publicationId: string, 
    reporterId: string, 
    reason?: string
  ): { success: boolean; error?: string; newStatus?: CitizenPublicationStatus } {
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const reportedBy = pub.reportedBy || [];
    if (reportedBy.includes(reporterId)) {
      return { success: false, error: 'Vous avez déjà signalé cette publication.' };
    }

    const updatedReportedBy = [...reportedBy, reporterId];
    const newReportCount = (pub.reportCount || 0) + 1;
    let newStatus = pub.status;

    // Modération automatique à partir de 3 signalements indépendants
    if (newReportCount >= 3 && pub.status === 'PUBLISHED') {
      newStatus = 'HIDDEN';
    }

    const updatedPub: CitizenPublication = {
      ...pub,
      reportCount: newReportCount,
      reportedBy: updatedReportedBy,
      status: newStatus
    };

    PublicationRepository.update(updatedPub);

    return { 
      success: true, 
      newStatus 
    };
  }

  /**
   * Suppression d'une publication : autorisée UNIQUEMENT pour l'auteur ou le Fondateur Suprême.
   */
  static deletePublication(
    publicationId: string, 
    requestingUserId: string, 
    requestingUserEmail?: string
  ): { success: boolean; error?: string } {
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const isAuthor = pub.authorId === requestingUserId;
    const isSuperFounder = this.isFounder(requestingUserEmail);

    if (!isAuthor && !isSuperFounder) {
      return { 
        success: false, 
        error: 'Opération non autorisée. Seul l\'auteur ou le Fondateur peut supprimer cette publication.' 
      };
    }

    PublicationRepository.delete(publicationId);
    return { success: true };
  }

  /**
   * Mention de soutien citoyen (J'aime / Soutien d'information).
   * Persistant et synchronisé dans Firestore.
   */
  static toggleLike(
    publicationId: string, 
    userId: string
  ): { success: boolean; likesCount: number; isLiked: boolean } {
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, likesCount: 0, isLiked: false };
    }

    const likedBy = Array.isArray(pub.likedBy) ? [...pub.likedBy] : [];
    const isAlreadyLiked = likedBy.includes(userId);

    let updatedLikedBy: string[];
    if (isAlreadyLiked) {
      updatedLikedBy = likedBy.filter(id => id !== userId);
    } else {
      updatedLikedBy = [...likedBy, userId];
    }

    const updatedPub: CitizenPublication = {
      ...pub,
      likesCount: updatedLikedBy.length,
      likedBy: updatedLikedBy
    };

    PublicationRepository.update(updatedPub);

    return { 
      success: true, 
      likesCount: updatedLikedBy.length, 
      isLiked: !isAlreadyLiked 
    };
  }

  /**
   * Arbitrage direct de modération réservé au Fondateur Suprême
   */
  static setPublicationStatus(
    publicationId: string,
    newStatus: CitizenPublicationStatus,
    requestingUserEmail?: string
  ): { success: boolean; error?: string } {
    if (!this.isFounder(requestingUserEmail)) {
      return { success: false, error: 'Action réservée au Fondateur Suprême.' };
    }

    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const updatedPub: CitizenPublication = {
      ...pub,
      status: newStatus
    };

    PublicationRepository.update(updatedPub);
    return { success: true };
  }

  /**
   * Ajoute un commentaire réel à une publication citoyenne.
   * Enregistre dans l'array du document et dans la sous-collection Firestore.
   */
  static addComment(
    publicationId: string,
    author: { id: string; name: string; avatar?: string; level?: string },
    content: string
  ): { success: boolean; comment?: CitizenPublicationComment; error?: string } {
    const trimmed = content.trim();
    if (!trimmed) {
      return { success: false, error: 'Le commentaire ne peut pas être vide.' };
    }

    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const newComment: CitizenPublicationComment = {
      id: `comm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: author.id,
      authorName: author.name,
      authorAvatar: author.avatar,
      authorLevel: author.level,
      content: trimmed,
      createdAt: new Date().toISOString()
    };

    PublicationRepository.addComment(publicationId, newComment);

    return { success: true, comment: newComment };
  }

  /**
   * Récupère la liste des identifiants des publications enregistrées par l'utilisateur.
   */
  static getSavedPublicationIds(userId: string): string[] {
    try {
      const raw = localStorage.getItem(`${SAVED_PUBLICATIONS_STORAGE_PREFIX}${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Enregistre ou désenregistre une publication dans le stockage local pérenne.
   */
  static toggleSavePublication(publicationId: string, userId: string): boolean {
    const current = this.getSavedPublicationIds(userId);
    const isSaved = current.includes(publicationId);
    let updated: string[];
    if (isSaved) {
      updated = current.filter(id => id !== publicationId);
    } else {
      updated = [publicationId, ...current];
    }
    try {
      localStorage.setItem(`${SAVED_PUBLICATIONS_STORAGE_PREFIX}${userId}`, JSON.stringify(updated));
    } catch (e) {
      console.error('Erreur sauvegarde publication:', e);
    }
    return !isSaved;
  }

  /**
   * Vérifie si une publication est enregistrée par l'utilisateur.
   */
  static isPublicationSaved(publicationId: string, userId: string): boolean {
    return this.getSavedPublicationIds(userId).includes(publicationId);
  }
}
