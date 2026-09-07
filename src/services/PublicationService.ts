import { CitizenPublication, CitizenPublicationStatus, CreatePublicationInput } from '../types';
import { PublicationRepository } from '../repositories/PublicationRepository';

export const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

// Cache pour bloquer les doubles clics rapides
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
   * Création d'une nouvelle publication citoyenne avec contrôle anti-rebond / double envoi.
   */
  static createPublication(input: CreatePublicationInput): { 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  } {
    // 1. Validation de contenu
    const captionTrimmed = (input.caption || '').trim();
    if (!captionTrimmed && !input.mediaUrl) {
      return { 
        success: false, 
        error: 'Veuillez renseigner un texte explicatif ou joindre une photo/vidéo.' 
      };
    }

    // 2. Protection contre les doubles publications rapides (multi-clics dans les 3 secondes)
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

    // 3. Construction du modèle de publication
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
      createdAt: new Date().toISOString(),
      location: input.location,
      status: 'PUBLISHED',
      visibility: input.visibility || 'PUBLIC',
      reportCount: 0,
      reportedBy: [],
      likesCount: 0,
      likedBy: [],
      emergencyEventId: input.emergencyEventId,
      emergencyTitle: input.emergencyTitle
    };

    // 4. Enregistrement pérenne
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
   * Mention de soutien citoyen (J'aime / Soutien d'information)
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

    const likedBy = pub.likedBy || [];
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
}
