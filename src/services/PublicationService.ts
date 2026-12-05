import { explainWriteDenied } from '../utils/writeDeniedExplainer';
import { CitizenPublication, CitizenPublicationComment, CitizenPublicationStatus, CreatePublicationInput, Incident } from '../types';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { calculateDistanceKm } from '../data/locations';
import { auth, db } from '../config/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { generateStablePublicPseudo, getSafePublicAvatar, isCitizenPublicPseudo } from '../utils/publicIdentity';
import { OfflineReportQueue } from './OfflineReportQueue';
import { calculatePublicationExpiresAt } from '../config/expirationConfig';
import { SUPER_FOUNDER_EMAIL, isSupremeFounder, isBlacklistedFounderEmail } from '../config/founder';
import { isIncidentExpired, getIncidentExpirationDate } from './IncidentExpirationService';
import { IncidentRepository, isMockIncident } from '../repositories/IncidentRepository';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';
import { AuthorCommentNotificationService } from './AuthorCommentNotificationService';

export { SUPER_FOUNDER_EMAIL };
const SAVED_PUBLICATIONS_STORAGE_PREFIX = 'afrisos_saved_pubs_';

// Cache anti-rebond pour éviter les soumissions accidentelles en double
const recentSubmissionsCache = new Map<string, number>();

export class PublicationService {
  private static registeredCofounderEmails = new Set<string>();

  /**
   * Enregistre dynamiquement un e-mail de cofondateur vérifié
   */
  static registerCofounderEmail(email?: string | null): void {
    if (!email || isBlacklistedFounderEmail(email)) return;
    this.registeredCofounderEmails.add(email.toLowerCase().trim());
  }

  /**
   * Supprime immédiatement un e-mail de cofondateur révoqué
   */
  static removeCofounderEmail(email?: string | null): void {
    if (!email) return;
    this.registeredCofounderEmails.delete(email.toLowerCase().trim());
  }

  /**
   * Vides tous les e-mails de cofondateurs enregistrés (à la déconnexion)
   */
  static clearCofounderEmails(): void {
    this.registeredCofounderEmails.clear();
  }

  /**
   * Vérifie si un utilisateur est le Fondateur Suprême ou un Cofondateur accrédité
   */
  static isFounder(email?: string, userObj?: any): boolean {
    const targetEmail = email || userObj?.email || userObj?.authorEmail || userObj?.userEmail;
    if (isBlacklistedFounderEmail(targetEmail) || isBlacklistedFounderEmail(userObj)) {
      return false;
    }

    // Strict check for Supreme Founder (by UID or custom claim, never email string)
    if (isSupremeFounder(userObj)) return true;

    if (!targetEmail) return false;
    const cleanEmail = targetEmail.toLowerCase().trim();
    
    // Whitelist cofounders strictly by email
    if (this.registeredCofounderEmails.has(cleanEmail)) return true;

    // Optional: Allow cofounders if userObj has role AND is registered (safety double check)
    if (userObj && (userObj.displayRole === 'COFOUNDER' || userObj.isCoFounder === true)) {
      if (this.registeredCofounderEmails.has(cleanEmail)) return true;
    }

    return false;
  }

  /**
   * Source de vérité unique unifiée partagée entre HomeView et PublicationsView ("Voir tout")
   */
  static getUnifiedPublications(
    user: any,
    firebaseUser: any,
    incidents: Incident[]
  ): CitizenPublication[] {
    const rawAllowed = this.getPublicationsForUser(user.id, user.email);
    const allowed: CitizenPublication[] = rawAllowed.map(pub => {
      if (pub.isOfficial && pub.isIndefinite) return pub;
      const linkedId = pub.emergencyEventId || pub.incidentId;
      if (linkedId && incidents && incidents.length > 0) {
        const linkedInc = incidents.find(i => i.id === linkedId);
        if (linkedInc) {
          const incExpired = isIncidentExpired(linkedInc);
          const incExpIso = linkedInc.expiresAt || getIncidentExpirationDate(linkedInc).toISOString();
          return {
            ...pub,
            expiresAt: pub.validUntil || pub.expiresAt || incExpIso,
            currentStatus: incExpired ? 'termine' : pub.currentStatus,
            allowLikes: linkedInc.allowLikes !== undefined ? linkedInc.allowLikes : pub.allowLikes,
            allowComments: linkedInc.allowComments !== undefined ? linkedInc.allowComments : pub.allowComments,
            likesDisabled: linkedInc.likesDisabled !== undefined ? linkedInc.likesDisabled : pub.likesDisabled,
            commentsDisabled: linkedInc.commentsDisabled !== undefined ? linkedInc.commentsDisabled : pub.commentsDisabled
          };
        }
      }
      return pub;
    });

    const offlineQueued = OfflineReportQueue.getQueuedReports ? OfflineReportQueue.getQueuedReports() : [];
    const demoMode = IncidentRepository.isDemoMode();
    
    const pendingOfflinePubs: CitizenPublication[] = offlineQueued
      .filter((q: any) => q.itemType === 'PUBLICATION' && (q.authorId === user.id || (firebaseUser?.uid && q.authorId === firebaseUser.uid)))
      .map((q: any) => ({
        id: q.reportKey,
        authorId: q.authorId || user.id,
        authorName: q.authorName || user.name,
        authorAvatar: q.authorAvatar || getSafePublicAvatar(user, user?.publicAvatar),
        authorLevel: q.authorLevel || user.level,
        caption: q.description,
        mediaType: q.mediaType || 'PHOTO',
        mediaUrl: q.mediaUrl || '',
        createdAt: q.queuedAt,
        location: {
          city: q.location.city,
          district: q.location.district || q.location.city,
          zone: q.location.city,
          addressName: q.location.addressName,
          lat: q.location.lat,
          lng: q.location.lng,
          latitude: q.location.lat,
          longitude: q.location.lng,
          isGpsConfirmed: true
        },
        status: 'PUBLISHED' as const,
        deliveryStatus: 'sending' as const,
        visibility: 'PUBLIC' as const,
        reportCount: 0,
        reportedBy: [],
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        emergencyEventId: q.emergencyEventId,
        emergencyTitle: q.emergencyTitle
      }));

    const incidentPubs: CitizenPublication[] = (incidents || [])
      .filter(inc => {
        if (!inc || allowed.some(p => p.id === inc.id)) return false;
        if (!demoMode && isMockIncident(inc)) return false;
        const hasText = Boolean((inc.title && inc.title.trim()) || (inc.description && inc.description.trim()));
        const hasMedia = Boolean(
          (inc.mediaUrl && inc.mediaUrl.trim()) ||
          (Array.isArray((inc as any).media) && (inc as any).media.length > 0) ||
          (Array.isArray((inc as any).photos) && (inc as any).photos.length > 0)
        );
        return hasText || hasMedia;
      })
      .map(inc => {
        const rawMedia = (inc as any).media;
        const rawPhotos = (inc as any).photos;
        const normalizedMedia = (Array.isArray(rawMedia) && rawMedia.length > 0)
          ? rawMedia
          : (Array.isArray(rawPhotos) && rawPhotos.length > 0)
            ? rawPhotos.map((p: any) => typeof p === 'string' ? { type: 'PHOTO' as const, url: p } : { type: (p.type || 'PHOTO') as any, url: p.url || p.src, posterUrl: p.posterUrl })
            : (inc.mediaUrl ? [{ type: (inc.mediaType || 'PHOTO') as any, url: inc.mediaUrl, posterUrl: inc.posterUrl }] : []);

        const primaryMediaUrl = inc.mediaUrl || (normalizedMedia[0] ? normalizedMedia[0].url : undefined);
        const isVideo = primaryMediaUrl?.includes('/videos/') || primaryMediaUrl?.endsWith('.mp4') || normalizedMedia[0]?.type === 'VIDEO';
        const primaryMediaType = inc.mediaType || (isVideo ? 'VIDEO' : (primaryMediaUrl ? 'PHOTO' : 'TEXT'));
        const incExpired = isIncidentExpired(inc);
        const incExpIso = inc.expiresAt || getIncidentExpirationDate(inc).toISOString();

        return {
          id: inc.id,
          authorId: inc.authorId || user.id,
          authorName: inc.authorName || 'Citoyen AfriSOS',
          authorPseudo: (inc as any).authorPseudo || inc.authorPseudo || inc.authorName || 'Citoyen AfriSOS',
          authorAvatar: inc.authorAvatar,
          authorLevel: inc.authorLevel,
          caption: `${inc.title}${inc.description ? ' - ' + inc.description : ''}`,
          details: inc.details,
          mediaType: primaryMediaType as any,
          ...(primaryMediaUrl ? { mediaUrl: primaryMediaUrl } : {}),
          posterUrl: inc.posterUrl || normalizedMedia[0]?.posterUrl,
          ...(normalizedMedia.length > 0 ? { media: normalizedMedia } : {}),
          photos: inc.photos,
          createdAt: inc.createdAt,
          expiresAt: incExpIso,
          validUntil: incExpIso,
          currentStatus: incExpired ? 'termine' : inc.currentStatus,
          location: inc.location ? {
            city: inc.location.city,
            district: inc.location.district || '',
            zone: inc.location.city,
            addressName: inc.location.addressName || '',
            lat: inc.location.lat,
            lng: inc.location.lng,
            latitude: inc.location.lat,
            longitude: inc.location.lng,
            isGpsConfirmed: true
          } : undefined,
          status: incExpired ? ('EXPIRED' as any) : ('PUBLISHED' as const),
          deliveryStatus: 'sent' as const,
          visibility: 'PUBLIC' as const,
          reportCount: 0,
          reportedBy: [],
          likesCount: Array.isArray(inc.confirmerIds)
            ? inc.confirmerIds.length
            : (inc.confirmationsCount === 1 && inc.confirmerIds === undefined && !isMockIncident(inc) ? 0 : (inc.confirmationsCount || 0)),
          likedBy: inc.confirmerIds || [],
          dislikesCount: Array.isArray(inc.contesterIds)
            ? inc.contesterIds.length
            : (inc.contestationsCount || 0),
          dislikedBy: inc.contesterIds || [],
          confirmationsCount: Array.isArray(inc.confirmerIds)
            ? inc.confirmerIds.length
            : (inc.confirmationsCount === 1 && inc.confirmerIds === undefined && !isMockIncident(inc) ? 0 : (inc.confirmationsCount || 0)),
          contestationsCount: Array.isArray(inc.contesterIds)
            ? inc.contesterIds.length
            : (inc.contestationsCount || 0),
          confirmerIds: inc.confirmerIds || [],
          contesterIds: inc.contesterIds || [],
          commentsCount: 0,
          comments: [],
          incidentId: inc.id,
          emergencyEventId: inc.id,
          emergencyTitle: inc.title,
          isDerivedFromIncident: true,
          allowLikes: inc.allowLikes !== false && !inc.likesDisabled,
          allowComments: inc.allowComments !== false && !inc.commentsDisabled,
          likesDisabled: Boolean(inc.likesDisabled || inc.allowLikes === false),
          commentsDisabled: Boolean(inc.commentsDisabled || inc.allowComments === false)
        };
      });

    const merged = [...pendingOfflinePubs, ...allowed, ...incidentPubs].filter(p => {
      if (!p) return false;
      const hasText = Boolean((p.caption && p.caption.trim()) || ((p as any).title && (p as any).title.trim()));
      const hasMedia = Boolean(
        (p.mediaUrl && p.mediaUrl.trim()) ||
        (Array.isArray(p.media) && p.media.length > 0 && p.media.some(m => m && (m.url || typeof m === 'string'))) ||
        (Array.isArray(p.photos) && p.photos.length > 0 && p.photos.some(m => m && (m.url || typeof m === 'string')))
      );
      return hasText || hasMedia;
    });
    return merged.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }

  /**
   * Récupère le flux de publications autorisé pour l'utilisateur actuel.
   * - Le Fondateur voit toutes les publications (y compris PENDING, HIDDEN, REMOVED)
   * - L'utilisateur régulier ne voit que les contenus PUBLISHED et ses propres PENDING
   * - Applique un fallback automatique 'PUBLISHED' si le statut est absent ou mal typé
   */
  static getPublicationsForUser(
    currentUserId: string, 
    currentUserEmail?: string,
    options?: { archiveOnly?: boolean }
  ): CitizenPublication[] {
    const all = PublicationRepository.getAll();
    const isSuperFounder = this.isFounder(currentUserEmail);
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();

    const filtered = isSuperFounder ? all : all.filter(pub => {
      // Normalisation du statut avec fallback sécurisé à 'PUBLISHED'
      const rawStatus = pub.status ? String(pub.status).toUpperCase().trim() : 'PUBLISHED';
      const status: CitizenPublicationStatus = 
        (rawStatus === 'PENDING' || rawStatus === 'HIDDEN' || rawStatus === 'REMOVED' || rawStatus === 'PUBLISHED')
          ? (rawStatus as CitizenPublicationStatus)
          : 'PUBLISHED';

      // Les publications expressément supprimées ou masquées ne sont pas affichées
      if (status === 'REMOVED' || status === 'HIDDEN') {
        return false;
      }

      // Filtre optionnel pour l'onglet "Archives" (publications de plus de 30 jours)
      if (options?.archiveOnly) {
        const pubTime = pub.createdAt ? new Date(pub.createdAt).getTime() : 0;
        if (nowMs - pubTime <= thirtyDaysMs) {
          return false;
        }
      }

      // Contenus publiés visibles par tous
      if (status === 'PUBLISHED') {
        return true;
      }
      // Les contenus en attente ne sont visibles que par leur propre auteur
      if (status === 'PENDING' && (pub.authorId === currentUserId || (currentUserEmail && pub.authorId.includes(currentUserEmail)))) {
        return true;
      }
      return false;
    });

    return [...filtered].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }

  /**
   * Récupère séparément les publications archivées (de plus de 30 jours) sans affecter le fil principal.
   */
  static getArchivedPublications(currentUserId: string, currentUserEmail?: string): CitizenPublication[] {
    return this.getPublicationsForUser(currentUserId, currentUserEmail, { archiveOnly: true });
  }

  /**
   * Récupère uniquement les publications de l'utilisateur connecté ("Mes publications").
   */
  static getMyPublications(currentUserId: string): CitizenPublication[] {
    const all = PublicationRepository.getAll();
    const filtered = all.filter(pub => pub.authorId === currentUserId && pub.status !== 'REMOVED');
    return [...filtered].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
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
   * Ordonnancement du flux communautaire commun :
   * - Tri purement chronologique par date décroissante (les plus récentes en premier).
   * - Aucune élimination ou pénalisation arbitraire des publications sans GPS.
   */
  static rankPublicationsForViewer(
    publications: CitizenPublication[],
    _viewerCoords?: { lat: number; lng: number } | null
  ): CitizenPublication[] {
    return [...publications].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }

  /**
   * Création d'une nouvelle publication citoyenne avec contrôle anti-rebond / double envoi
   * et validation de l'écriture réseau Firestore réelle.
   */
  static async createPublication(input: CreatePublicationInput): Promise<{ 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  }> {
    // 0. Contrôle de vérification d'e-mail : publication bloquée pour les comptes e-mail non vérifiés
    if (!assertEmailVerifiedForAction()) {
      return {
        success: false,
        error: UNVERIFIED_EMAIL_ACTION_MESSAGE
      };
    }

    // 1. Validation de contenu : Accepte PHOTO, VIDEO ou publication TEXTE / sans média
    const captionTrimmed = (input.caption || input.title || '').trim();
    const isTextOnly = input.mediaType === 'TEXT' || (!input.mediaUrl && captionTrimmed.length > 0);

    if (!isTextOnly) {
      if (!input.mediaUrl || typeof input.mediaUrl !== 'string' || !input.mediaUrl.startsWith('https://')) {
        return { 
          success: false, 
          error: "Échec de l'envoi du média. Veuillez réessayer." 
        };
      }
    }

    // 2. Protection contre les doubles publications rapides (multi-clics dans les 3.5 secondes)
    const idempotencyKey = `${input.authorId}_${captionTrimmed.slice(0, 30)}_${input.mediaType || 'TEXT'}`;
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
    const inLoc: any = input.location || {};
    const rawLat = (typeof inLoc.lat === 'number' && inLoc.lat !== 0)
      ? inLoc.lat
      : (typeof inLoc.latitude === 'number' && inLoc.latitude !== 0)
        ? inLoc.latitude
        : 0;
    const rawLng = (typeof inLoc.lng === 'number' && inLoc.lng !== 0)
      ? inLoc.lng
      : (typeof inLoc.longitude === 'number' && inLoc.longitude !== 0)
        ? inLoc.longitude
        : 0;

    const loc = input.location ? {
      city: input.location.city || '',
      district: input.location.district || input.location.city || '',
      zone: input.location.zone || input.location.city || '',
      addressName: input.location.addressName || input.location.city || '',
      lat: rawLat,
      lng: rawLng,
      latitude: rawLat,
      longitude: rawLng,
      isGpsConfirmed: Boolean(input.location.isGpsConfirmed)
    } : undefined;

    // Assurer qu'aucun sous-objet du tableau media ne contient de champ undefined
    const cleanMedia = Array.isArray(input.media)
      ? input.media.map(m => {
          const item: any = { type: m.type, url: m.url };
          if (m.posterUrl) item.posterUrl = m.posterUrl;
          if ((m as any).mediaThumbnail) item.mediaThumbnail = (m as any).mediaThumbnail;
          return item;
        })
      : undefined;

    const isFounderUser = PublicationService.isFounder((input as any).authorEmail || (input as any).email, input);
    const authorPseudo =
      (input as any).authorPseudo && isCitizenPublicPseudo(String((input as any).authorPseudo).trim())
        ? String((input as any).authorPseudo).trim()
        : generateStablePublicPseudo(input.authorId, undefined, input.authorName);
    const publicAuthorName = isFounderUser ? (input.authorName || 'Fondateur Suprême') : authorPseudo;

    const publicationId = `pub_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const newPublication: CitizenPublication = {
      id: publicationId,
      authorId: input.authorId,
      authorName: publicAuthorName,
      authorPseudo: authorPseudo,
      authorAvatar: getSafePublicAvatar(input as any, input.authorAvatar),
      authorAvatarFrameId: (input as any).authorAvatarFrameId || null,
      authorAvatarAuraId: (input as any).authorAvatarAuraId || null,
      authorLevel: input.authorLevel,
      ...(input.title ? { title: input.title } : {}),
      caption: captionTrimmed,
      mediaType: input.mediaType || (input.mediaUrl ? 'PHOTO' : 'TEXT'),
      ...(input.mediaUrl ? { mediaUrl: input.mediaUrl } : {}),
      ...(input.mediaThumbnail ? { mediaThumbnail: input.mediaThumbnail } : {}),
      ...(input.posterUrl ? { posterUrl: input.posterUrl } : {}),
      ...(cleanMedia && cleanMedia.length > 0 ? { media: cleanMedia } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(loc ? { location: loc } : {}),
      status: 'PUBLISHED',
      deliveryStatus: 'sending',
      visibility: input.visibility || 'PUBLIC',
      reportCount: 0,
      reportedBy: [],
      likesCount: 0,
      likedBy: [],
      dislikesCount: 0,
      dislikedBy: [],
      commentsCount: 0,
      comments: [],
      ...(input.emergencyEventId ? { emergencyEventId: input.emergencyEventId } : {}),
      ...(input.emergencyTitle ? { emergencyTitle: input.emergencyTitle } : {}),
      ...(input.isOfficial !== undefined ? { isOfficial: input.isOfficial } : {}),
      ...(input.isIndefinite !== undefined ? { isIndefinite: input.isIndefinite } : {}),
      ...(!input.isIndefinite && input.validFrom ? { validFrom: input.validFrom } : {}),
      ...(!input.isIndefinite && input.validUntil ? { validUntil: input.validUntil } : {}),
      ...(!input.isIndefinite && input.validUntil ? { expiresAt: input.validUntil } : {}),
      ...(input.likesDisabled ? { likesDisabled: true } : {}),
      ...(input.commentsDisabled ? { commentsDisabled: true } : {}),
      allowLikes: input.allowLikes !== undefined ? input.allowLikes : (input.likesDisabled ? false : true),
      allowComments: input.allowComments !== undefined ? input.allowComments : (input.commentsDisabled ? false : true)
    };

    console.log('[PUB_LIFECYCLE] CREATE', {
      docId: publicationId,
      id: newPublication.id,
      authorId: newPublication.authorId,
      createdAt: newPublication.createdAt,
      status: newPublication.status,
      deliveryStatus: newPublication.deliveryStatus,
      mediaType: newPublication.mediaType,
      mediaUrl: newPublication.mediaUrl,
      imageUrl: newPublication.mediaType === 'PHOTO' ? newPublication.mediaUrl : undefined,
      videoUrl: newPublication.mediaType === 'VIDEO' ? newPublication.mediaUrl : undefined,
      coordinates: newPublication.location,
      source: 'PublicationService.createPublication'
    });

    // 4. Enregistrement pérenne et synchronisation confirmée avec Firestore
    const addResult = await PublicationRepository.add(newPublication);
    if (!addResult.success) {
      return {
        success: false,
        publication: newPublication,
        error: addResult.error || "Échec de l'enregistrement sur les serveurs AfriSOS."
      };
    }

    return { 
      success: true, 
      publication: addResult.publication || newPublication 
    };
  }

  /**
   * Relance l'enregistrement Firestore d'une publication en statut 'failed'.
   */
  static async retryPublication(publicationId: string): Promise<{ 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  }> {
    return PublicationRepository.retryPublication(publicationId);
  }

  /**
   * Signalement citoyen d'une publication (contenu inapproprié, diffamation, fausse alerte).
   * Appelle la route serveur sécurisée (POST /api/publications/:id/report).
   * Si 3 signalements distincts sont enregistrés, le statut passe automatiquement à HIDDEN.
   */
  static async reportPublication(
    publicationId: string, 
    reporterId: string, 
    reason?: string
  ): Promise<{ success: boolean; error?: string; newStatus?: CitizenPublicationStatus }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const reportedBy = pub.reportedBy || [];
    if (reportedBy.includes(reporterId)) {
      return { success: false, error: 'Vous avez déjà signalé cette publication.' };
    }

    try {
      const idToken = await auth?.currentUser?.getIdToken();
      const response = await fetch(`/api/publications/${publicationId}/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({ reason })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        return { success: false, error: data.error || 'Impossible d’enregistrer le signalement.' };
      }

      const updatedReportedBy = [...reportedBy, reporterId];
      const newReportCount = data.reportCount || (pub.reportCount || 0) + 1;
      const newStatus = data.newStatus || pub.status;
      const nowIso = new Date().toISOString();

      const updatedPub: CitizenPublication = {
        ...pub,
        reportCount: newReportCount,
        reportedBy: updatedReportedBy,
        status: newStatus,
        updatedAt: nowIso
      };

      const list = PublicationRepository.getAll();
      const idx = list.findIndex(p => p.id === publicationId);
      if (idx !== -1) {
        list[idx] = updatedPub;
        PublicationRepository.saveAll(list);
      }

      return { 
        success: true, 
        newStatus 
      };
    } catch (err: any) {
      console.error('[PublicationService] Error calling report endpoint:', err);
      return { success: false, error: 'Impossible de contacter le serveur de modération.' };
    }
  }

  /**
   * Démasque / Rétablit une publication masquée dans le fil communautaire public.
   */
  static unhidePublication(publicationId: string): { success: boolean; error?: string } {
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const updatedPub: CitizenPublication = {
      ...pub,
      status: 'PUBLISHED',
      reportCount: 0,
      reportedBy: [],
      updatedAt: new Date().toISOString()
    };

    PublicationRepository.update(updatedPub);

    return {
      success: true
    };
  }

  /**
   * Masque une publication (modération Fondateur).
   */
  static hidePublication(publicationId: string): { success: boolean; error?: string } {
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: 'Publication introuvable.' };
    }

    const updatedPub: CitizenPublication = {
      ...pub,
      status: 'HIDDEN',
      updatedAt: new Date().toISOString()
    };

    PublicationRepository.update(updatedPub);

    return {
      success: true
    };
  }

  /**
   * Suppression d'une publication ou d'un signalement citoyen.
   * Autorisée UNIQUEMENT pour l'auteur ou le Fondateur Suprême.
   * Attend la suppression Firestore avant de retirer l'élément de la liste locale.
   */
  static async deletePublication(
    publicationId: string, 
    requestingUserId: string, 
    requestingUserEmail?: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    const all = PublicationRepository.getAll();
    const pub = all.find(p => p.id === publicationId);

    const currentAuthUid = auth?.currentUser?.uid;
    const effectiveEmail = requestingUserEmail || auth?.currentUser?.email || undefined;
    const isSuperFounder =
      this.isFounder(effectiveEmail, { id: requestingUserId, uid: currentAuthUid, email: effectiveEmail }) ||
      isSupremeFounder(requestingUserId) ||
      isSupremeFounder(currentAuthUid);

    if (pub) {
      const isAuthor =
        (Boolean(requestingUserId) && pub.authorId === requestingUserId) ||
        (Boolean(currentAuthUid) && pub.authorId === currentAuthUid);

      if (!isAuthor && !isSuperFounder) {
        return { 
          success: false, 
          error: 'Suppression refusée' 
        };
      }

      const res = await PublicationRepository.delete(publicationId);
      if (res.success && pub.incidentId) {
        // Si la publication était liée à un signalement, le supprimer aussi
        await IncidentRepository.delete(pub.incidentId).catch(() => {});
      }
      return res;
    }

    // Si pas trouvé dans les publications, chercher dans les signalements citoyens
    const allIncidents = IncidentRepository.getAll();
    const incident = allIncidents.find(i => i.id === publicationId);
    if (incident) {
      const isIncidentAuthor =
        (Boolean(requestingUserId) && incident.authorId === requestingUserId) ||
        (Boolean(currentAuthUid) && incident.authorId === currentAuthUid);

      if (!isIncidentAuthor && !isSuperFounder) {
        return {
          success: false,
          error: 'Suppression refusée'
        };
      }

      const res = await IncidentRepository.delete(publicationId);
      if (res.success) {
        // Si une publication est liée à ce signalement, la supprimer aussi pour éviter les doublons dans le fil
        const linkedPub = all.find(p => p.incidentId === publicationId || p.emergencyEventId === publicationId);
        if (linkedPub) {
          await PublicationRepository.delete(linkedPub.id).catch(() => {});
        }
      }
      return res;
    }

    return { success: false, error: 'Publication introuvable.' };
  }

  /**
   * Mention de soutien citoyen (J'aime / Soutien d'information).
   * Persistant et synchronisé dans Firestore de façon atomique et sécurisée.
   */
  static async toggleLike(
    publicationId: string, 
    userId: string,
    _altUserId?: string,
    desiredLiked?: boolean
  ): Promise<{ 
    success: boolean; 
    likesCount: number; 
    likedBy: string[]; 
    dislikesCount: number;
    dislikedBy: string[];
    isLiked: boolean 
  }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, likesCount: 0, likedBy: [], dislikesCount: 0, dislikedBy: [], isLiked: false };
    }
    return PublicationRepository.toggleLike(publicationId, userId, _altUserId, desiredLiked);
  }

  /**
   * Mention de contestation citoyenne (Pouce bas).
   * Persistant et synchronisé dans Firestore.
   */
  static async toggleDislike(
    publicationId: string,
    userId: string,
    _altUserId?: string,
    desiredDisliked?: boolean
  ): Promise<{ 
    success: boolean; 
    dislikesCount: number; 
    dislikedBy: string[]; 
    likesCount: number;
    likedBy: string[];
    isDisliked: boolean 
  }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, dislikesCount: 0, dislikedBy: [], likesCount: 0, likedBy: [], isDisliked: false };
    }
    return PublicationRepository.toggleDislike(publicationId, userId, _altUserId, desiredDisliked);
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
   * Ajoute un commentaire réel à une publication citoyenne de façon asynchrone.
   * Écrit dans la sous-collection Firestore et met à jour le compteur du document parent.
   */
  static async addComment(
    publicationId: string,
    author: { 
      id: string; 
      name: string; 
      publicPseudo?: string;
      avatar?: string; 
      level?: string; 
      avatarFrameId?: string; 
      auraId?: string;
      avatarAuraId?: string;
      avatarAccessoryId?: string;
    },
    content: string,
    parentId?: string | null
  ): Promise<{ success: boolean; comment?: CitizenPublicationComment; error?: string }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    const trimmed = content.trim();
    if (!trimmed) {
      return { success: false, error: 'Le commentaire ne peut pas être vide.' };
    }

    const pubList = PublicationRepository.getAll();
    const existingPub = pubList.find(p => p.id === publicationId || p.incidentId === publicationId || p.emergencyEventId === publicationId);
    if (existingPub && (existingPub.commentsDisabled || existingPub.allowComments === false)) {
      return { success: false, error: 'Les commentaires sont désactivés sur cette publication.' };
    }

    const currentUid = auth?.currentUser?.uid;
    const authorEmail = (author as any).email || auth?.currentUser?.email;
    const isFounderUser = PublicationService.isFounder(authorEmail, author);
    const publicPseudo =
      (author as any).publicPseudo && isCitizenPublicPseudo(String((author as any).publicPseudo).trim())
        ? String((author as any).publicPseudo).trim()
        : (author as any).authorPseudo && isCitizenPublicPseudo(String((author as any).authorPseudo).trim())
        ? String((author as any).authorPseudo).trim()
        : generateStablePublicPseudo(currentUid || author.id, (author as any).role, author.name, (author as any).email);
    const publicName = isFounderUser ? author.name : publicPseudo;

    const newComment: CitizenPublicationComment = {
      id: `comm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: currentUid || author.id,
      authorName: publicName,
      authorPseudo: publicPseudo,
      authorAvatar: getSafePublicAvatar(author as any, author.avatar),
      authorAvatarFrameId: author.avatarFrameId || null,
      authorAvatarAuraId: author.avatarAuraId || author.auraId || null,
      authorAvatarAccessoryId: author.avatarAccessoryId || null,
      authorLevel: author.level,
      content: trimmed,
      createdAt: new Date().toISOString(),
      ...(parentId ? { parentId } : {})
    };

    try {
      await PublicationRepository.addComment(publicationId, newComment);

      // Notification asynchrone à l'auteur de la publication ou du signalement
      try {
        const commenterUid = currentUid || author.id;
        const targetAuthorId = existingPub?.authorId;
        if (targetAuthorId && targetAuthorId !== commenterUid) {
          AuthorCommentNotificationService.notifyAuthorOfComment({
            targetId: publicationId,
            targetKind: publicationId.startsWith('inc_') ? 'incident' : 'publication',
            authorId: targetAuthorId,
            commenterId: commenterUid,
            altCommenterIds: [currentUid, author.id],
            commentId: newComment.id,
            title: existingPub.caption || (existingPub as any).type,
            type: (existingPub as any).type,
            skipServerSync: false
          });
        } else if (!targetAuthorId) {
          AuthorCommentNotificationService.notifyAuthorOfComment({
            targetId: publicationId,
            targetKind: publicationId.startsWith('inc_') ? 'incident' : 'publication',
            commenterId: commenterUid,
            altCommenterIds: [currentUid, author.id],
            commentId: newComment.id,
            skipServerSync: false
          });
        }
      } catch (notifErr) {
        console.warn('[PublicationService] Error notifying author of comment:', notifErr);
      }

      return { success: true, comment: newComment };
    } catch (err: any) {
      console.error('[PublicationService] Error adding comment:', err);
      const isPermission = err?.code === 'permission-denied' || String(err?.message || '').toLowerCase().includes('permission');
      if (isPermission) {
        console.warn('[PublicationService] addComment permission-denied:', publicationId, err?.code, err?.message);
        if (!auth?.currentUser) {
          return {
            success: false,
            error: 'Permission refusée. Vous devez être connecté avec un compte Google vérifié pour commenter.'
          };
        }
        const explained = await explainWriteDenied(err);
        return { success: false, error: explained.message };
      }
      return { 
        success: false, 
        error: err?.message || 'Erreur lors de l\'enregistrement du commentaire.' 
      };
    }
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
