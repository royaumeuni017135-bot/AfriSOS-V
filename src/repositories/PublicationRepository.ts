import { explainWriteDenied } from '../utils/writeDeniedExplainer';
import { CitizenPublication, CitizenPublicationComment, PublicationDeliveryStatus } from '../types';
import { auth, db } from '../config/firebase';
import { calculatePublicationExpiresAt } from '../config/expirationConfig';
import { getSafePublicAvatar, isFounderOrCofounder, isSimplePublicAvatarUrl, getPublicAuthorName, generateStablePublicPseudo, isCitizenPublicPseudo } from '../utils/publicIdentity';
import { isSupremeFounder, isFounderAuthor } from '../config/founder';
import { UserRepository } from './UserRepository';
import { AuthorReactionNotificationService } from '../services/AuthorReactionNotificationService';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';
import { stampAuthorPublicId } from '../services/PublicIdService';
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc,
  getDoc,
  deleteDoc, 
  onSnapshot,
  getDocs,
  query,
  orderBy,
  limit,
  arrayUnion,
  arrayRemove,
  runTransaction,
  increment
} from 'firebase/firestore';

const PUBLICATIONS_FEED_PAGE = 50;
let publicationsFeedLimit = 100;
let lastPublicationsSnapshotSize = 0;
// Vrai dès que Firebase (serveur, pas la copie du téléphone) a répondu : évite d'afficher une publication supprimée qui n'existe plus.
let serverFeedConfirmed = false;
let publicationsFeedUnsubscribe: (() => void) | null = null;
const PUBLICATIONS_STORAGE_KEY = 'afrisos_publications_v1';

type PublicationListener = (publications: CitizenPublication[]) => void;
const listeners: Set<PublicationListener> = new Set();
let isFirestoreSubscribed = false;
let inMemoryPublications: CitizenPublication[] | null = null;

function notifyListeners(publications: CitizenPublication[]): void {
  listeners.forEach(listener => {
    try {
      listener(publications);
    } catch (err) {
      console.error('Erreur lors de la notification des auditeurs de publications:', err);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afrisos_publications_updated', { detail: publications }));
  }
}

/**
 * Nettoie récursivement un objet ou un tableau pour Firestore en supprimant toutes les clés/éléments undefined.
 * Préserve strictement les valeurs null, false, 0, et les chaînes vides.
 */
export function sanitizeForFirestore(obj: any): any {
  if (obj === undefined) {
    return undefined;
  }
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj
      .map(item => sanitizeForFirestore(item))
      .filter(item => item !== undefined);
  }
  const clean: Record<string, any> = {};
  Object.keys(obj).forEach(key => {
    const val = obj[key];
    if (val !== undefined) {
      const sanitizedVal = sanitizeForFirestore(val);
      if (sanitizedVal !== undefined) {
        clean[key] = sanitizedVal;
      }
    }
  });
  return clean;
}

/**
 * Détecte si une publication est une donnée de test à ignorer.
 */
export function isTestPublication(p: any): boolean {
  if (!p) return false;
  const id = String(p.id || '').toLowerCase();
  if (id.startsWith('test_') || id.startsWith('test-') || id.startsWith('pub_test_')) return true;
  const text = [id, p.caption || '', p.title || '', p.description || ''].join(' ').toLowerCase();
  if (
    text.includes('test signalement') || 
    text.includes('test-signalement') || 
    text.includes('palmerale') ||
    text.includes('accident grave riviera 3') ||
    text.includes('incendie de marché')
  ) {
    return true;
  }
  return false;
}

/**
 * Vérifie si une publication est valide (doit posséder soit un texte/titre non vide, soit un ou meillseurs médias valides).
 * Un document sans texte et sans média valide est formellement rejeté.
 */
function isValidMedia(p: { mediaUrl?: string; mediaType?: string; media?: any[]; photos?: any[]; caption?: string; title?: string }): boolean {
  if (!p) return false;
  if (isTestPublication(p)) return false;
  const hasValidText = Boolean((p.caption && p.caption.trim().length > 0) || (p.title && p.title.trim().length > 0));
  const hasMediaUrl = Boolean(p.mediaUrl && typeof p.mediaUrl === 'string' && p.mediaUrl.trim().length > 0);
  const hasMediaArray = Array.isArray(p.media) && p.media.length > 0 && p.media.some(m => m && (m.url || typeof m === 'string'));
  const hasPhotosArray = Array.isArray(p.photos) && p.photos.length > 0 && p.photos.some(m => m && (m.url || typeof m === 'string'));
  const hasValidMedia = hasMediaUrl || hasMediaArray || hasPhotosArray;

  return hasValidMedia || hasValidText;
}

/**
 * Normalise le type de média.
 */
function getNormalizedMediaType(p: { mediaUrl?: string; mediaType?: string; media?: any[]; photos?: any[] }): 'PHOTO' | 'VIDEO' | 'TEXT' {
  const mType = String(p.mediaType || '').toUpperCase().trim();
  if (mType === 'VIDEO') return 'VIDEO';
  if (mType === 'TEXT') return 'TEXT';
  if (mType === 'PHOTO') return 'PHOTO';

  const mediaList = (Array.isArray(p.media) && p.media.length > 0)
    ? p.media
    : (Array.isArray(p.photos) && p.photos.length > 0)
      ? p.photos
      : [];
  
  if (mediaList.length > 0) {
    const first = mediaList[0];
    const typeStr = String(typeof first === 'object' ? (first.type || '') : '').toUpperCase();
    if (typeStr === 'VIDEO') return 'VIDEO';
    if (typeStr === 'PHOTO') return 'PHOTO';
  }

  const lowerUrl = (p.mediaUrl || '').toLowerCase().split('?')[0];
  if (lowerUrl.endsWith('.mp4') || lowerUrl.endsWith('.webm') || lowerUrl.endsWith('.mov') || lowerUrl.endsWith('.qt')) {
    return 'VIDEO';
  }
  if (p.mediaUrl && p.mediaUrl.trim().length > 0) {
    return 'PHOTO';
  }
  return 'TEXT';
}

export class PublicationRepository {
  // Ensemble des identifiants de publications ayant un vote (like/dislike) en cours
  static pendingVoteIds = new Set<string>();

  /**
   * Vérifie si un vote est actuellement en cours sur une publication
   */
  static isVotePending(publicationId: string): boolean {
    return this.pendingVoteIds.has(publicationId);
  }

  /**
   * Récupère toutes les publications communautaires réelles.
   * Filtre strictement toute simulation ou ancienne publication virtuelle (pub_seed_*, pub_inc_*).
   * La collection Firestore /publications est la source de vérité absolue.
   */
  static getAll(): CitizenPublication[] {
    if (inMemoryPublications !== null) {
      return inMemoryPublications;
    }

    try {
      const raw = localStorage.getItem(PUBLICATIONS_STORAGE_KEY);
      let parsed: CitizenPublication[] = [];
      if (raw) {
        const temp = JSON.parse(raw);
        if (Array.isArray(temp)) {
          // Filtrer immédiatement avec isValidMedia (insensible à la casse + filet de sécurité)
          parsed = temp.filter(p => isValidMedia(p));
        }
      }

      const userPubs: CitizenPublication[] = parsed.map((pub: CitizenPublication) => {
        const rawLikedBy = Array.isArray(pub.likedBy) ? pub.likedBy : [];
        const likedBy = rawLikedBy.filter(id => typeof id === 'string' && id.trim() !== '' && id !== 'guest_user_id');
        const rawComments = Array.isArray(pub.comments) ? pub.comments : [];
        const commentsCount = typeof pub.commentsCount === 'number' ? pub.commentsCount : rawComments.length;
        return {
          ...pub,
          mediaType: getNormalizedMediaType(pub),
          likesCount: likedBy.length,
          likedBy,
          commentsCount,
          comments: rawComments,
          expiresAt: pub.isIndefinite ? undefined : (pub.validUntil || pub.expiresAt || calculatePublicationExpiresAt(pub.createdAt || new Date().toISOString())),
          deliveryStatus: pub.deliveryStatus || 'sent'
        };
      });

      const normalizedPubs = PublicationRepository.normalizeAuthorAvatars(userPubs);
      inMemoryPublications = normalizedPubs;
      return normalizedPubs;
    } catch (e) {
      console.error('Erreur lors de la lecture des publications depuis localStorage:', e);
      inMemoryPublications = [];
      return [];
    }
  }

  /**
   * Retourne l'avatar le plus récent connu pour un auteur donné parmi toutes ses publications ou son profil local.
   */
  static getLatestAuthorAvatar(authorId?: string): string | undefined {
    if (!authorId) return undefined;
    try {
      const localUser = UserRepository.get();
      if (
        localUser &&
        localUser.id === authorId &&
        isFounderOrCofounder(localUser) &&
        localUser.avatar &&
        !localUser.avatar.includes('dicebear')
      ) {
        return localUser.avatar;
      }
    } catch {
      // ignore
    }
    const list = inMemoryPublications || [];
    const authorPubs = list.filter((pub) => pub.authorId === authorId);
    const isOfficialAuthor =
      isFounderOrCofounder(authorId) || authorPubs.some((pub) => isFounderOrCofounder(pub));
    if (!isOfficialAuthor) {
      return undefined;
    }
    for (const pub of authorPubs) {
      if (pub.authorAvatar && !pub.authorAvatar.includes('dicebear') && !pub.authorAvatar.includes('googleusercontent.com')) {
        return pub.authorAvatar;
      }
    }
    for (const pub of authorPubs) {
      if (pub.authorAvatar && !pub.authorAvatar.includes('dicebear')) {
        return pub.authorAvatar;
      }
    }
    return undefined;
  }

  /**
   * Harmonise l'avatar de toutes les publications des comptes officiels (Fondateur / Cofondateur)
   * avec leur photo de profil la plus récente, et applique l'anonymat strict et le nouvel avatar public aux citoyens.
   */
  static normalizeAuthorAvatars(publications: CitizenPublication[]): CitizenPublication[] {
    if (!Array.isArray(publications) || publications.length === 0) return publications;

    const sorted = [...publications].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    const latestByAuthor = new Map<string, string>();
    const latestCitizenAvatarByAuthor = new Map<string, string>();
    const latestCitizenNameByAuthor = new Map<string, string>();
    try {
      const localUser = UserRepository.get();
      if (localUser && localUser.id) {
        if (
          isFounderOrCofounder(localUser) &&
          localUser.avatar &&
          !localUser.avatar.includes('dicebear')
        ) {
          latestByAuthor.set(localUser.id, localUser.avatar);
        } else if (!isFounderOrCofounder(localUser)) {
          latestCitizenAvatarByAuthor.set(localUser.id, getSafePublicAvatar(localUser, localUser.publicAvatar));
          latestCitizenNameByAuthor.set(localUser.id, getPublicAuthorName(localUser));
        }
      }
    } catch {
      // ignore
    }

    // 1er passage (Fondateur & Cofondateur uniquement) : privilégier la photo personnalisée la plus récente
    for (const pub of sorted) {
      if (!pub.authorId || !pub.authorAvatar || !isFounderOrCofounder(pub)) continue;
      if (!latestByAuthor.has(pub.authorId) && !pub.authorAvatar.includes('dicebear') && !pub.authorAvatar.includes('googleusercontent.com')) {
        latestByAuthor.set(pub.authorId, pub.authorAvatar);
      }
    }
    // 2e passage (Fondateur & Cofondateur uniquement) : repli sur le premier avatar non-DiceBear le plus récent
    for (const pub of sorted) {
      if (!pub.authorId || !pub.authorAvatar || !isFounderOrCofounder(pub)) continue;
      if (!latestByAuthor.has(pub.authorId) && !pub.authorAvatar.includes('dicebear')) {
        latestByAuthor.set(pub.authorId, pub.authorAvatar);
      }
    }
    // 3e passage (Citoyens) : propager le nouvel avatar public (robot/icône) et le nom anonyme aux anciennes publications à l'affichage
    for (const pub of sorted) {
      if (!pub.authorId || isFounderOrCofounder(pub)) continue;
      if (!latestCitizenAvatarByAuthor.has(pub.authorId) && pub.authorAvatar && isSimplePublicAvatarUrl(pub.authorAvatar)) {
        latestCitizenAvatarByAuthor.set(pub.authorId, pub.authorAvatar);
      }
      if (!latestCitizenNameByAuthor.has(pub.authorId)) {
        const candidateName = getPublicAuthorName(pub);
        if (candidateName && isCitizenPublicPseudo(candidateName)) {
          latestCitizenNameByAuthor.set(pub.authorId, candidateName);
        }
      }
    }

    return sorted.map((pub) => {
      if (isFounderOrCofounder(pub)) {
        if (pub.authorId && latestByAuthor.has(pub.authorId)) {
          const latestAvatar = latestByAuthor.get(pub.authorId)!;
          if (pub.authorAvatar !== latestAvatar) {
            return { ...pub, authorAvatar: latestAvatar };
          }
        }
        return pub;
      }
      // Citoyen ordinaire : anonymat strict + nouvel avatar public propagé à l'affichage sans modifier en ligne
      const safeCitizenAvatar =
        (pub.authorId && latestCitizenAvatarByAuthor.get(pub.authorId)) ||
        getSafePublicAvatar(pub as any, pub.authorAvatar);
      const safeCitizenName =
        (pub.authorId && latestCitizenNameByAuthor.get(pub.authorId)) ||
        getPublicAuthorName(pub);
      if (
        pub.authorAvatar !== safeCitizenAvatar ||
        pub.authorName !== safeCitizenName ||
        pub.authorPseudo !== safeCitizenName
      ) {
        return {
          ...pub,
          authorAvatar: safeCitizenAvatar,
          authorName: safeCitizenName,
          authorPseudo: safeCitizenName
        };
      }
      return pub;
    });
  }

  /**
   * Met à jour l'avatar de toutes les publications d'un compte Fondateur ou Cofondateur uniquement.
   * N'écrit jamais de base64 (data:image/) dans Firestore (uniquement des URLs https:// distantes / R2).
   */
  static async syncAuthorAvatarAcrossPublications(authorId: string, newAvatar: string): Promise<void> {
    if (!authorId || !newAvatar || newAvatar.includes('dicebear')) return;
    const localUser = UserRepository.get();
    const isOfficial =
      isFounderOrCofounder(authorId) ||
      (localUser && localUser.id === authorId && isFounderOrCofounder(localUser));
    if (!isOfficial) return;

    const currentList = this.getAll();
    let changedLocal = false;
    const updatedList = currentList.map((pub) => {
      if (pub.authorId === authorId && isFounderOrCofounder(pub) && pub.authorAvatar !== newAvatar) {
        changedLocal = true;
        return { ...pub, authorAvatar: newAvatar };
      }
      return pub;
    });

    if (changedLocal) {
      this.saveAll(updatedList);
    }

    // Écriture Firestore uniquement pour Fondateur/Cofondateur et uniquement si URL https:// (jamais de base64 data:image/)
    const isRemoteHttpsUrl = newAvatar.startsWith('https://') && !newAvatar.startsWith('data:');
    if (db && auth?.currentUser?.uid === authorId && isRemoteHttpsUrl) {
      for (const pub of currentList) {
        if (pub.authorId === authorId && isFounderOrCofounder(pub) && pub.authorAvatar !== newAvatar) {
          updateDoc(doc(db, 'publications', pub.id), { authorAvatar: newAvatar }).catch(() => {});
        }
      }
    }
  }

  /**
   * Sauvegarde la liste complète des publications réelles dans le cache local et notifie.
   */
  static saveAll(publications: CitizenPublication[]): void {
    try {
      // Filtrer rigoureusement toute publication virtuelle ou simulation
      const cleanPubs = publications.filter(p => p && p.id);
      inMemoryPublications = cleanPubs;
      localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(cleanPubs));
      notifyListeners(cleanPubs);
    } catch (e) {
      console.error('Erreur lors de la sauvegarde des publications:', e);
    }
  }

  /**
   * Neutralisé : ne supprime aucune publication pour préserver l'intégrité de la base.
   */
  static async purgeLegacyMockData(): Promise<void> {
    // Neutralisé pour éviter toute suppression involontaire de publications réelles
    return;
  }

  /**
   * Initialise la synchronisation temps réel avec la collection Firestore globale /publications.
   * Firestore est l'unique source de vérité absolue.
   */
  /** Vrai quand le serveur Firebase a confirmé la liste (sinon on n'a que la copie du téléphone, qui peut contenir des éléments supprimés). */
  static hasServerConfirmedFeed(): boolean {
    return serverFeedConfirmed;
  }

  /** Vrai seulement si l'écoute Firebase est active mais n'a pas encore répondu depuis le serveur. */
  static isAwaitingServerConfirmation(): boolean {
    return isFirestoreSubscribed && !serverFeedConfirmed;
  }

  /** Vrai s'il y a probablement d'autres publications plus anciennes à charger (« Voir plus »). */
  static canLoadMoreFeed(): boolean {
    return lastPublicationsSnapshotSize >= publicationsFeedLimit;
  }

  /** « Voir plus » : élargit la fenêtre d'écoute de 50 publications et se réabonne. */
  static loadMoreFeed(): void {
    if (!db) return;
    publicationsFeedLimit += PUBLICATIONS_FEED_PAGE;
    try { publicationsFeedUnsubscribe?.(); } catch {}
    publicationsFeedUnsubscribe = null;
    isFirestoreSubscribed = false;
    this.initFirestoreSync();
  }

  static initFirestoreSync(): void {
    if (!db || isFirestoreSubscribed) return;

    try {
      isFirestoreSubscribed = true;
      console.log('[PUB_AUDIT] LIST_START');
      
      // Allègement : seules les publications les plus récentes sont écoutées (coût Firestore et vitesse)
      const pubCol = query(collection(db, 'publications'), orderBy('createdAt', 'desc'), limit(publicationsFeedLimit));

      publicationsFeedUnsubscribe = onSnapshot(pubCol, (snapshot) => {
        lastPublicationsSnapshotSize = snapshot.size;
        if (!snapshot.metadata.fromCache) serverFeedConfirmed = true;
        
        if (snapshot.empty) {
          // Si Firestore renvoie une collection vide temporairement, ne pas écraser brutalement le cache local existant
          if (inMemoryPublications && inMemoryPublications.length > 0) {
            return;
          }
          inMemoryPublications = [];
          localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify([]));
          notifyListeners([]);
          return;
        }

        const firestorePubs: CitizenPublication[] = [];
        const seenIds = new Set<string>();

        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as CitizenPublication;
          const docId = docSnap.id;

          if (!data) {
            return;
          }
          // Garde-fou strict : toute publication affichée doit posséder un média R2 hébergé valide (via isValidMedia)
          if (!isValidMedia(data)) {
            return;
          }
          if (seenIds.has(docId)) {
            return;
          }

          seenIds.add(docId);
          const rawLikedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
          const likedBy = rawLikedBy.filter(id => typeof id === 'string' && id.trim() !== '' && id !== 'guest_user_id');
          const rawComments = Array.isArray(data.comments) ? data.comments : [];
          const commentsCount = typeof data.commentsCount === 'number' ? data.commentsCount : rawComments.length;

          let finalLikedBy = likedBy;
          let finalLikesCount = likedBy.length;
          let finalDislikedBy = Array.isArray(data.dislikedBy) ? data.dislikedBy : [];
          let finalDislikesCount = typeof data.dislikesCount === 'number' ? data.dislikesCount : finalDislikedBy.length;

          // Si un vote est en cours sur ce document, ne pas écraser l'état optimiste par un snapshot intermédiaire
          if (PublicationRepository.pendingVoteIds.has(docId)) {
            const existingLocal = (inMemoryPublications || []).find(p => p.id === docId);
            if (existingLocal) {
              finalLikedBy = existingLocal.likedBy || finalLikedBy;
              finalLikesCount = typeof existingLocal.likesCount === 'number' ? existingLocal.likesCount : finalLikesCount;
              finalDislikedBy = existingLocal.dislikedBy || finalDislikedBy;
              finalDislikesCount = typeof existingLocal.dislikesCount === 'number' ? existingLocal.dislikesCount : finalDislikesCount;
            }
          }

          const rawMedia = (data as any).media;
          const rawPhotos = (data as any).photos;
          const normalizedMedia = (Array.isArray(rawMedia) && rawMedia.length > 0)
            ? rawMedia
            : (Array.isArray(rawPhotos) && rawPhotos.length > 0)
              ? rawPhotos.map((p: any) => typeof p === 'string' ? { type: 'PHOTO' as const, url: p } : { type: (p.type || 'PHOTO') as any, url: p.url || p.src, posterUrl: p.posterUrl })
              : (data.mediaUrl ? [{ type: (data.mediaType || 'PHOTO') as any, url: data.mediaUrl, posterUrl: data.posterUrl }] : []);
          const primaryMediaUrl = data.mediaUrl || (normalizedMedia[0] ? normalizedMedia[0].url : undefined);
          const primaryMediaType = getNormalizedMediaType({ ...data, mediaUrl: primaryMediaUrl, media: normalizedMedia });

          const transformed: CitizenPublication = {
            ...data,
            id: docId,
            status: data.status || 'PUBLISHED',
            mediaType: primaryMediaType,
            ...(primaryMediaUrl ? { mediaUrl: primaryMediaUrl } : {}),
            ...(normalizedMedia.length > 0 ? { media: normalizedMedia } : {}),
            deliveryStatus: 'sent', // Confirmé par la base de données Firestore
            likesCount: finalLikesCount,
            likedBy: finalLikedBy,
            dislikesCount: finalDislikesCount,
            dislikedBy: finalDislikedBy,
            commentsCount,
            comments: rawComments,
            expiresAt: data.isIndefinite ? undefined : (data.validUntil || data.expiresAt || calculatePublicationExpiresAt(data.createdAt || new Date().toISOString()))
          };
          firestorePubs.push(transformed);
        });

        // FUSION INTELLIGENTE :
        // 1. Les publications confirmées par Firestore (firestorePubs) mettent à jour leurs entrées locales.
        // 2. Les publications locales en cours d'envoi ('sending') ou en échec ('failed')
        //    DOIVENT RESTER affichées et ne JAMAIS être supprimées du simple fait qu'elles sont absentes du snapshot.
        const currentList = inMemoryPublications || [];
        const localPendingOrFailedPubs = currentList.filter(p => {
          if (!p || !p.id) return false;
          // Si déjà confirmée et présente dans le snapshot distant, firestorePubs fait foi
          const existsInRemote = firestorePubs.some(fp => fp.id === p.id);
          if (existsInRemote) return false;
          // Conserver toute publication locale en attente d'envoi ou en échec
          return p.deliveryStatus === 'sending' || p.deliveryStatus === 'failed';
        });

        const merged = [...firestorePubs, ...localPendingOrFailedPubs];
        // Ordonner strictement par date décroissante et harmoniser les avatars d'auteurs avec leur photo la plus récente
        const sorted = PublicationRepository.normalizeAuthorAvatars(merged);

        // Si le Fondateur ou Cofondateur connecté possède d'anciennes publications dans Firestore avec une ancienne photo,
        // les mettre à jour en tâche de fond uniquement si la nouvelle photo est une URL https:// (jamais de base64 data:image/)
        const currentUid = auth?.currentUser?.uid;
        const localUser = UserRepository.get();
        const isCurrentUserOfficial =
          Boolean(currentUid) &&
          (isFounderOrCofounder(currentUid) || (localUser && localUser.id === currentUid && isFounderOrCofounder(localUser)));
        if (db && currentUid && isCurrentUserOfficial) {
          const latestAvatar = sorted.find(p => p.authorId === currentUid && isFounderOrCofounder(p))?.authorAvatar;
          if (latestAvatar && latestAvatar.startsWith('https://') && !latestAvatar.startsWith('data:') && !latestAvatar.includes('dicebear')) {
            firestorePubs.forEach((rawPub) => {
              if (rawPub.authorId === currentUid && isFounderOrCofounder(rawPub) && rawPub.authorAvatar !== latestAvatar) {
                updateDoc(doc(db, 'publications', rawPub.id), { authorAvatar: latestAvatar }).catch(() => {});
              }
            });
          }
        }

        inMemoryPublications = sorted;
        localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(sorted));
        notifyListeners(sorted);
      }, (err) => {
        serverFeedConfirmed = true; // ne pas bloquer l'affichage si l'écoute échoue
        console.error('[PUB_AUDIT] QUERY_ERROR:', err);
        console.warn('[PublicationRepository] Firestore realtime listener warning (mode cache local actif):', err);
      });
    } catch (e: any) {
      console.error('[PUB_AUDIT] QUERY_ERROR:', e);
      console.warn('[PublicationRepository] Could not initialize Firestore sync:', e);
    }
  }

  /**
   * Met à jour le statut de distribution ('sending' | 'sent' | 'failed') d'une publication.
   */
  static updateDeliveryStatus(publicationId: string, deliveryStatus: PublicationDeliveryStatus): void {
    const list = this.getAll();
    const updated = list.map(p => {
      if (p.id === publicationId) {
        return { ...p, deliveryStatus };
      }
      return p;
    });
    this.saveAll(updated);
  }

  /**
   * Ajoute une nouvelle publication réelle en tête du fil et attend la confirmation réelle de Firestore.
   * - Sauvegarde optimiste locale immédiate en statut 'sending'.
   * - Retourne { success: true } uniquement après confirmation réelle de setDoc().
   * - En cas d'erreur ou timeout, bascule le statut en 'failed' et retourne l'erreur explicite.
   */
  static async add(publication: CitizenPublication): Promise<{ 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  }> {
    if (!assertEmailVerifiedForAction()) {
      return {
        success: false,
        error: UNVERIFIED_EMAIL_ACTION_MESSAGE
      };
    }
    // Garde-fou : vérification des données de publication (média hébergé R2 OU publication texte)
    const isTextOnly = publication.mediaType === 'TEXT' || (!publication.mediaUrl && Boolean(publication.caption || publication.title));
    if (!isTextOnly) {
      if (!publication.mediaUrl || typeof publication.mediaUrl !== 'string' || !publication.mediaUrl.startsWith('https://')) {
        console.error('[PublicationRepository] Tentative de création rejetée: aucun média R2 valide', publication);
        return {
          success: false,
          error: "Impossible d'enregistrer une publication sans média hébergé valide."
        };
      }
    }

    const initialPub: CitizenPublication = {
      ...publication,
      authorAvatar: getSafePublicAvatar(publication as any, publication.authorAvatar),
      likesCount: Array.isArray(publication.likedBy) ? publication.likedBy.length : 0,
      likedBy: Array.isArray(publication.likedBy) ? [...publication.likedBy] : [],
      commentsCount: Array.isArray(publication.comments) ? publication.comments.length : 0,
      comments: Array.isArray(publication.comments) ? [...publication.comments] : [],
      ...(publication.isIndefinite 
        ? (publication.expiresAt ? { expiresAt: publication.expiresAt } : {})
        : { expiresAt: publication.expiresAt || calculatePublicationExpiresAt(publication.createdAt || new Date().toISOString()) }),
      deliveryStatus: 'sending'
    };

    // 1. Affichage optimiste instantané UNIQUEMENT après validation du média
    const list = this.getAll();
    const filtered = list.filter(p => p.id !== initialPub.id);
    const updated = [initialPub, ...filtered];
    this.saveAll(updated);

    // 2. Vérification de la disponibilité Firestore
    if (!db) {
      this.updateDeliveryStatus(initialPub.id, 'failed');
      return {
        success: false,
        error: "Connexion à la base de données Firestore indisponible."
      };
    }

    try {
      const pubRef = doc(db, 'publications', initialPub.id);
      
      // Assurer que authorId correspond exactement à l'UID Firebase connecté pour respecter la règle create
      const currentAuthUid = auth?.currentUser?.uid;
      const effectiveAuthorId = currentAuthUid || initialPub.authorId;

      // Préparation du payload sans deliveryStatus
      const { deliveryStatus: _ds, ...cleanForDb } = initialPub;
      cleanForDb.authorId = effectiveAuthorId;
      if (!cleanForDb.authorPseudo) {
        cleanForDb.authorPseudo = generateStablePublicPseudo(effectiveAuthorId, undefined, cleanForDb.authorName);
      }
      cleanForDb.likesCount = typeof initialPub.likesCount === 'number' ? initialPub.likesCount : 0;
      cleanForDb.dislikesCount = typeof initialPub.dislikesCount === 'number' ? initialPub.dislikesCount : 0;
      cleanForDb.commentsCount = typeof initialPub.commentsCount === 'number' ? initialPub.commentsCount : 0;
      cleanForDb.likedBy = Array.isArray(initialPub.likedBy) ? initialPub.likedBy : [];
      cleanForDb.dislikedBy = Array.isArray(initialPub.dislikedBy) ? initialPub.dislikedBy : [];
      cleanForDb.comments = Array.isArray(initialPub.comments) ? initialPub.comments : [];
      const cleanPayload = sanitizeForFirestore(stampAuthorPublicId(cleanForDb, currentAuthUid));

      console.log('[PUB_LIFECYCLE] FIRESTORE_WRITE_START', {
        docId: initialPub.id,
        authorId: cleanPayload.authorId,
        authUid: currentAuthUid,
        createdAt: initialPub.createdAt,
        status: initialPub.status,
        mediaType: initialPub.mediaType,
        mediaUrl: initialPub.mediaUrl,
        payloadKeys: Object.keys(cleanPayload)
      });

      // 1. Timeout adapté : 35s pour photo, 45s pour vidéo (pour absorber la latence mobile après upload R2)
      const timeoutDuration = initialPub.mediaType === 'VIDEO' ? 45000 : 35000;
      let timeoutId: any;
      let hasTimedOut = false;

      // 2. Définition de l'écriture Firestore
      const writePromise = setDoc(pubRef, cleanPayload, { merge: true });

      // 3. Suivi asynchrone non orphelin : si l'écriture réussit (même après le timeout),
      // la publication repasse AUTOMATIQUEMENT en 'sent' et n'est jamais bloquée en 'failed' !
      const monitoredWrite = writePromise
        .then(() => {
          if (timeoutId) clearTimeout(timeoutId);
          console.log('[PUB_LIFECYCLE] FIRESTORE_WRITE_SUCCESS', {
            docId: initialPub.id,
            resolvedAfterTimeout: hasTimedOut
          });
          // Mise à jour pérenne du statut en 'sent'
          this.updateDeliveryStatus(initialPub.id, 'sent');
          return true;
        })
        .catch((writeErr: any) => {
          if (timeoutId) clearTimeout(timeoutId);
          console.error('[DIAGNOSTIC_FIRESTORE_WRITE_FAILED] setDoc error:', {
            docId: initialPub.id,
            errorCode: writeErr?.code || 'UNKNOWN',
            errorMessage: writeErr?.message || String(writeErr),
            authUid: auth?.currentUser?.uid || 'NO_AUTH',
            authorId: cleanPayload.authorId,
            writeErr
          });
          this.updateDeliveryStatus(initialPub.id, 'failed');
          throw writeErr;
        });

      // 4. Promesse de timeout de sécurité
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          hasTimedOut = true;
          const timeoutErr = new Error(`Délai d'attente dépassé (timeout ${Math.round(timeoutDuration / 1000)}s). La publication reste en cours d'envoi.`);
          (timeoutErr as any).code = 'deadline-exceeded';
          reject(timeoutErr);
        }, timeoutDuration);
      });

      // 5. Attente de la première promesse résolue
      await Promise.race([monitoredWrite, timeoutPromise]);

      const confirmedPub: CitizenPublication = {
        ...initialPub,
        authorId: effectiveAuthorId,
        deliveryStatus: 'sent'
      };

      return {
        success: true,
        publication: confirmedPub
      };
    } catch (err: any) {
      console.error('[DIAGNOSTIC_FIRESTORE_WRITE_FAILED]', {
        docId: initialPub.id,
        errorCode: err?.code || 'NO_CODE',
        errorMessage: err?.message || String(err),
        authUid: auth?.currentUser?.uid || 'NO_AUTH',
        authorId: initialPub.authorId
      });

      // Échec ou timeout : bascule en 'failed' (sera automatiquement remis en 'sent' dès que monitoredWrite réussit)
      this.updateDeliveryStatus(initialPub.id, 'failed');

      let userError = "Échec de l'enregistrement sur les serveurs AfriSOS.";
      if (err?.code === 'permission-denied' || err?.message?.includes('permission')) {
        const explained = await explainWriteDenied(err);
        userError = explained.message;
      } else if (err?.code === 'deadline-exceeded' || err?.message?.includes('timeout') || err?.message?.includes('Délai')) {
        userError = "La connexion est lente. La synchronisation continue en arrière-plan.";
      } else if (err?.message) {
        userError = err.message;
      }

      return {
        success: false,
        error: userError
      };
    }
  }

  /**
   * Relance la tentative d'enregistrement Firestore pour une publication en échec ('failed'),
   * sans redemander ni ré-uploader le média qui est déjà sur R2.
   */
  static async retryPublication(publicationId: string): Promise<{ 
    success: boolean; 
    publication?: CitizenPublication; 
    error?: string; 
  }> {
    const list = this.getAll();
    const pub = list.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, error: "Publication introuvable." };
    }
    this.updateDeliveryStatus(publicationId, 'sending');
    return this.add(pub);
  }

  /**
   * Bascule atomique de soutien / J'aime (Like / Unlike) pour un utilisateur sur une publication.
   * Empêche strictement les doublons, retire l'UID de la liste opposée (Dislike) si présent,
   * et met à jour Firestore de façon groupée.
   */
  static async toggleLike(
    publicationId: string,
    userId: string,
    altUserId?: string,
    desiredLiked?: boolean
  ): Promise<{ 
    success: boolean; 
    likesCount: number; 
    likedBy: string[]; 
    dislikesCount: number;
    dislikedBy: string[];
    isLiked: boolean 
  }> {
    if (!publicationId || !userId || typeof userId !== 'string' || userId.trim() === '' || userId === 'guest_user_id') {
      return { success: false, likesCount: 0, likedBy: [], dislikesCount: 0, dislikedBy: [], isLiked: false };
    }
    if (!assertEmailVerifiedForAction()) {
      return { success: false, likesCount: 0, likedBy: [], dislikesCount: 0, dislikedBy: [], isLiked: false };
    }

    this.pendingVoteIds.add(publicationId);

    // Si l'identifiant cible un incident (inc_*), déléguer directement au vote sur l'incident sans jamais créer de document partiel
    if (publicationId.startsWith('inc_')) {
      try {
        const { voteIncident } = await import('../utils/storage');
        const res = await voteIncident(publicationId, 'confirm', userId);
        const target = res.incidents.find(i => i.id === publicationId);
        const isLiked = (target?.confirmerIds || []).includes(userId);
        return {
          success: true,
          likesCount: target?.confirmationsCount || 0,
          likedBy: target?.confirmerIds || [],
          dislikesCount: target?.contestationsCount || 0,
          dislikedBy: target?.contesterIds || [],
          isLiked
        };
      } catch (err) {
        console.error('[PublicationRepository] voteIncident for toggleLike failed:', err);
        throw err;
      } finally {
        this.pendingVoteIds.delete(publicationId);
      }
    }

    const list = this.getAll();
    let pub = list.find(p => p.id === publicationId);
    const nowIso = new Date().toISOString();

    if (!pub) {
      if (db) {
        try {
          const pubRef = doc(db, 'publications', publicationId);
          const pubSnap = await getDoc(pubRef);
          if (!pubSnap.exists()) {
            console.warn('[PublicationRepository] Tentative de vote sur publication introuvable, aucun document partiel créé:', publicationId);
            this.pendingVoteIds.delete(publicationId);
            return { success: false, likesCount: 0, likedBy: [], dislikesCount: 0, dislikedBy: [], isLiked: false };
          }
          pub = { id: pubSnap.id, ...(pubSnap.data() as any) } as CitizenPublication;
          list.unshift(pub);
        } catch (fetchErr) {
          console.error('[PublicationRepository] Erreur vérification existence publication:', fetchErr);
          this.pendingVoteIds.delete(publicationId);
          throw fetchErr;
        }
      } else {
        this.pendingVoteIds.delete(publicationId);
        return { success: false, likesCount: 0, likedBy: [], dislikesCount: 0, dislikedBy: [], isLiked: false };
      }
    }

    if (pub && (pub.likesDisabled || pub.allowLikes === false)) {
      this.pendingVoteIds.delete(publicationId);
      return {
        success: false,
        likesCount: pub.likesCount || 0,
        likedBy: pub.likedBy || [],
        dislikesCount: pub.dislikesCount || 0,
        dislikedBy: pub.dislikedBy || [],
        isLiked: Array.isArray(pub.likedBy) && (pub.likedBy.includes(userId) || Boolean(altUserId && pub.likedBy.includes(altUserId)))
      };
    }

    const currentLikedBy = Array.isArray(pub.likedBy) ? [...pub.likedBy] : [];
    const currentDislikedBy = Array.isArray(pub.dislikedBy) ? [...pub.dislikedBy] : [];
    const isAlreadyLiked = currentLikedBy.includes(userId) || Boolean(altUserId && currentLikedBy.includes(altUserId));
    const shouldLike = typeof desiredLiked === 'boolean' ? desiredLiked : !isAlreadyLiked;

    let updatedLikedBy: string[];
    let updatedDislikedBy = [...currentDislikedBy];

    if (!shouldLike) {
      updatedLikedBy = currentLikedBy.filter(id => id !== userId && id !== altUserId);
    } else {
      updatedLikedBy = [...currentLikedBy.filter(id => id !== userId && id !== altUserId), userId];
      updatedDislikedBy = updatedDislikedBy.filter(id => id !== userId && id !== altUserId);
    }

    const newLikesCount = updatedLikedBy.length;
    const newDislikesCount = updatedDislikedBy.length;

    const updatedPub: CitizenPublication = {
      ...pub,
      likesCount: newLikesCount,
      likedBy: updatedLikedBy,
      dislikesCount: newDislikesCount,
      dislikedBy: updatedDislikedBy,
      updatedAt: nowIso
    };

    const index = list.findIndex(p => p.id === publicationId);
    if (index !== -1) {
      list[index] = updatedPub;
    } else {
      list.unshift(updatedPub);
    }
    this.saveAll(list);

    try {
      // Synchronisation Firestore atomique : updateDoc strict pour ne jamais créer de document partiel
      if (db) {
        const pubRef = doc(db, 'publications', publicationId);
        await updateDoc(pubRef, {
          likedBy: updatedLikedBy,
          likesCount: newLikesCount,
          dislikedBy: updatedDislikedBy,
          dislikesCount: newDislikesCount,
          updatedAt: nowIso
        });
      }

      if (shouldLike && pub.authorId) {
        try {
          AuthorReactionNotificationService.notifyAuthorOfReaction({
            targetId: pub.id,
            targetKind: pub.isDerivedFromIncident ? 'incident' : 'publication',
            authorId: pub.authorId,
            reactorId: userId,
            altReactorIds: [altUserId, auth?.currentUser?.uid],
            reactionType: 'like',
            type: (pub as any).type || (pub as any).incidentType,
            title: pub.emergencyTitle || pub.caption,
            caption: pub.caption,
            location: pub.location
          });
        } catch (notifErr) {
          console.warn('[PublicationRepository] Author like notification warning:', notifErr);
        }
      }

      return {
        success: true,
        likesCount: newLikesCount,
        likedBy: updatedLikedBy,
        dislikesCount: newDislikesCount,
        dislikedBy: updatedDislikedBy,
        isLiked: shouldLike
      };
    } catch (err) {
      console.error('[PublicationRepository] Firestore toggleLike failed:', err);
      const rollbackIndex = list.findIndex(p => p.id === publicationId);
      if (rollbackIndex !== -1) {
        list[rollbackIndex] = pub;
        this.saveAll(list);
      }
      throw err;
    } finally {
      this.pendingVoteIds.delete(publicationId);
    }
  }

  /**
   * Mention de contestation citoyenne (Pouce bas / Contestation).
   * Retire l'UID de la liste "J'aime" si présent.
   */
  static async toggleDislike(
    publicationId: string,
    userId: string,
    altUserId?: string,
    desiredDisliked?: boolean
  ): Promise<{ 
    success: boolean; 
    dislikesCount: number; 
    dislikedBy: string[]; 
    likesCount: number;
    likedBy: string[];
    isDisliked: boolean 
  }> {
    if (!publicationId || !userId || typeof userId !== 'string' || userId.trim() === '' || userId === 'guest_user_id') {
      return { success: false, dislikesCount: 0, dislikedBy: [], likesCount: 0, likedBy: [], isDisliked: false };
    }
    if (!assertEmailVerifiedForAction()) {
      return { success: false, dislikesCount: 0, dislikedBy: [], likesCount: 0, likedBy: [], isDisliked: false };
    }

    this.pendingVoteIds.add(publicationId);

    // Si l'identifiant cible un incident (inc_*), déléguer directement au vote sur l'incident sans jamais créer de document partiel
    if (publicationId.startsWith('inc_')) {
      try {
        const { voteIncident } = await import('../utils/storage');
        const res = await voteIncident(publicationId, 'contest', userId);
        const target = res.incidents.find(i => i.id === publicationId);
        const isDisliked = (target?.contesterIds || []).includes(userId);
        return {
          success: true,
          dislikesCount: target?.contestationsCount || 0,
          dislikedBy: target?.contesterIds || [],
          likesCount: target?.confirmationsCount || 0,
          likedBy: target?.confirmerIds || [],
          isDisliked
        };
      } catch (err) {
        console.error('[PublicationRepository] voteIncident for toggleDislike failed:', err);
        throw err;
      } finally {
        this.pendingVoteIds.delete(publicationId);
      }
    }

    const list = this.getAll();
    let pub = list.find(p => p.id === publicationId);
    const nowIso = new Date().toISOString();

    if (!pub) {
      if (db) {
        try {
          const pubRef = doc(db, 'publications', publicationId);
          const pubSnap = await getDoc(pubRef);
          if (!pubSnap.exists()) {
            console.warn('[PublicationRepository] Tentative de vote sur publication introuvable, aucun document partiel créé:', publicationId);
            this.pendingVoteIds.delete(publicationId);
            return { success: false, dislikesCount: 0, dislikedBy: [], likesCount: 0, likedBy: [], isDisliked: false };
          }
          pub = { id: pubSnap.id, ...(pubSnap.data() as any) } as CitizenPublication;
          list.unshift(pub);
        } catch (fetchErr) {
          console.error('[PublicationRepository] Erreur vérification existence publication:', fetchErr);
          this.pendingVoteIds.delete(publicationId);
          throw fetchErr;
        }
      } else {
        this.pendingVoteIds.delete(publicationId);
        return { success: false, dislikesCount: 0, dislikedBy: [], likesCount: 0, likedBy: [], isDisliked: false };
      }
    }

    if (pub && (pub.likesDisabled || pub.allowLikes === false)) {
      this.pendingVoteIds.delete(publicationId);
      return {
        success: false,
        dislikesCount: pub.dislikesCount || 0,
        dislikedBy: pub.dislikedBy || [],
        likesCount: pub.likesCount || 0,
        likedBy: pub.likedBy || [],
        isDisliked: Array.isArray(pub.dislikedBy) && (pub.dislikedBy.includes(userId) || Boolean(altUserId && pub.dislikedBy.includes(altUserId)))
      };
    }

    const currentDislikedBy = Array.isArray(pub.dislikedBy) ? [...pub.dislikedBy] : [];
    const currentLikedBy = Array.isArray(pub.likedBy) ? [...pub.likedBy] : [];
    const isAlreadyDisliked = currentDislikedBy.includes(userId) || Boolean(altUserId && currentDislikedBy.includes(altUserId));
    const shouldDislike = typeof desiredDisliked === 'boolean' ? desiredDisliked : !isAlreadyDisliked;

    let updatedDislikedBy: string[];
    let updatedLikedBy = [...currentLikedBy];

    if (!shouldDislike) {
      updatedDislikedBy = currentDislikedBy.filter(id => id !== userId && id !== altUserId);
    } else {
      updatedDislikedBy = [...currentDislikedBy.filter(id => id !== userId && id !== altUserId), userId];
      updatedLikedBy = updatedLikedBy.filter(id => id !== userId && id !== altUserId);
    }

    const newDislikesCount = updatedDislikedBy.length;
    const newLikesCount = updatedLikedBy.length;

    const updatedPub: CitizenPublication = {
      ...pub,
      dislikesCount: newDislikesCount,
      dislikedBy: updatedDislikedBy,
      likesCount: newLikesCount,
      likedBy: updatedLikedBy,
      updatedAt: nowIso
    };

    const index = list.findIndex(p => p.id === publicationId);
    if (index !== -1) {
      list[index] = updatedPub;
    } else {
      list.unshift(updatedPub);
    }
    this.saveAll(list);

    try {
      // Synchronisation Firestore : updateDoc strict pour ne jamais créer de document partiel
      if (db) {
        const pubRef = doc(db, 'publications', publicationId);
        await updateDoc(pubRef, {
          dislikedBy: updatedDislikedBy,
          dislikesCount: newDislikesCount,
          likedBy: updatedLikedBy,
          likesCount: newLikesCount,
          updatedAt: nowIso
        });
      }

      if (shouldDislike && pub.authorId) {
        try {
          AuthorReactionNotificationService.notifyAuthorOfReaction({
            targetId: pub.id,
            targetKind: pub.isDerivedFromIncident ? 'incident' : 'publication',
            authorId: pub.authorId,
            reactorId: userId,
            altReactorIds: [altUserId, auth?.currentUser?.uid],
            reactionType: 'dislike',
            type: (pub as any).type || (pub as any).incidentType,
            title: pub.emergencyTitle || pub.caption,
            caption: pub.caption,
            location: pub.location
          });
        } catch (notifErr) {
          console.warn('[PublicationRepository] Author dislike notification warning:', notifErr);
        }
      }

      return {
        success: true,
        dislikesCount: newDislikesCount,
        dislikedBy: updatedDislikedBy,
        likesCount: newLikesCount,
        likedBy: updatedLikedBy,
        isDisliked: shouldDislike
      };
    } catch (err) {
      console.error('[PublicationRepository] Firestore toggleDislike failed:', err);
      const rollbackIndex = list.findIndex(p => p.id === publicationId);
      if (rollbackIndex !== -1) {
        list[rollbackIndex] = pub;
        this.saveAll(list);
      }
      throw err;
    } finally {
      this.pendingVoteIds.delete(publicationId);
    }
  }

  /**
   * Met à jour une publication existante (likes, commentaires, signalements, modération).
   */
  static update(updatedPub: CitizenPublication): void {
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    // Pas de restriction sur l'identifiant de publication

    const list = this.getAll();
    const index = list.findIndex(p => p.id === updatedPub.id);
    if (index !== -1) {
      list[index] = updatedPub;
      this.saveAll(list);
    } else {
      list.unshift(updatedPub);
      this.saveAll(list);
    }

    // Synchronisation Firestore
    if (db) {
      try {
        const pubRef = doc(db, 'publications', updatedPub.id);
        const cleanPayload = sanitizeForFirestore(updatedPub);
        setDoc(pubRef, cleanPayload, { merge: true }).catch(err => {
          console.warn('[PublicationRepository] Firestore update error:', err);
        });
      } catch (err) {
        console.warn('[PublicationRepository] Firestore setDoc error:', err);
      }
    }
  }

  /**
   * Épingle ou désépingle une publication comme annonce officielle.
   * RÈGLES STRICTES :
   * 1. Seul le fondateur a le droit d'épingler ou désépingler.
   * 2. Une seule annonce épinglée à la fois : épingler une nouvelle désépingle automatiquement l'ancienne.
   * 3. SÉCURITÉ : La publication doit obligatoirement avoir été émise par le Fondateur.
   */
  static async togglePinPublication(
    publicationId: string,
    actor?: any
  ): Promise<{ success: boolean; isPinned?: boolean; error?: string }> {
    if (!assertEmailVerifiedForAction({ user: actor })) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    const isActorFounder = isSupremeFounder(actor || auth?.currentUser);
    if (!isActorFounder) {
      return { success: false, error: "Action non autorisée. Seul le Fondateur peut épingler une annonce officielle." };
    }

    const list = this.getAll();
    const target = list.find(p => p.id === publicationId);
    if (!target) {
      return { success: false, error: "Publication introuvable." };
    }

    const isTargetFounder = isFounderAuthor(target.authorId);
    if (!isTargetFounder) {
      return { success: false, error: "Sécurité : Seule une publication émise par le Fondateur peut être épinglée comme annonce officielle." };
    }

    const nextPinnedState = !target.isPinned;
    const nowIso = new Date().toISOString();

    // 1. Si on épingle cette publication, on désépingle TOUTES les autres annonces d'abord
    if (nextPinnedState) {
      for (const p of list) {
        if (p.id !== publicationId && p.isPinned) {
          p.isPinned = false;
          p.pinnedAt = undefined;
          p.updatedAt = nowIso;
          if (db) {
            try {
              const otherRef = doc(db, 'publications', p.id);
              setDoc(otherRef, { isPinned: false, pinnedAt: null, updatedAt: nowIso }, { merge: true }).catch(console.warn);
            } catch (err) {
              console.warn('[PublicationRepository] Unpin other error:', err);
            }
          }
        }
      }
    }

    // 2. Mettre à jour la publication ciblée
    target.isPinned = nextPinnedState;
    target.pinnedAt = nextPinnedState ? nowIso : undefined;
    target.updatedAt = nowIso;

    this.saveAll(list);

    if (db) {
      try {
        const targetRef = doc(db, 'publications', target.id);
        await setDoc(targetRef, {
          isPinned: nextPinnedState,
          pinnedAt: nextPinnedState ? nowIso : null,
          updatedAt: nowIso
        }, { merge: true });
      } catch (err: any) {
        console.warn('[PublicationRepository] Firestore togglePin failed:', err);
      }
    }

    notifyListeners(list);
    return { success: true, isPinned: nextPinnedState };
  }

  /**
   * Supprime une publication par son identifiant dans Firestore puis dans le cache local.
   */
  static async delete(publicationId: string): Promise<{ success: boolean; error?: string }> {
    if (!publicationId) {
      return { success: false, error: 'Identifiant de publication manquant.' };
    }
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }

    if (db) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const pubRef = doc(db, 'publications', publicationId);
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            const timeoutErr: any = new Error('Timeout suppression Firestore (10s)');
            timeoutErr.code = 'delete-timeout';
            reject(timeoutErr);
          }, 10000);
        });
        await Promise.race([deleteDoc(pubRef), timeoutPromise]);
      } catch (err: any) {
        console.warn('[PublicationRepository] Firestore delete error:', err);
        const code = String(err?.code || '').toLowerCase();
        const msg = String(err?.message || '').toLowerCase();
        if (code === 'delete-timeout') {
          return { success: false, error: 'Réseau indisponible, réessayez' };
        }
        if (
          code.includes('permission-denied') ||
          code.includes('unauthenticated') ||
          msg.includes('permission') ||
          msg.includes('insufficient permissions')
        ) {
          return { success: false, error: 'Suppression refusée' };
        }
        if (
          code.includes('unavailable') ||
          code.includes('network') ||
          code.includes('deadline-exceeded') ||
          msg.includes('offline') ||
          msg.includes('network') ||
          msg.includes('could not reach')
        ) {
          return { success: false, error: 'Réseau indisponible, réessayez' };
        }
        return { success: false, error: 'Suppression refusée ou réseau indisponible' };
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      }
    }

    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publicationId);
    this.saveAll(filtered);
    return { success: true };
  }

  /**
   * Ajoute un commentaire de façon asynchrone dans la sous-collection Firestore /publications/{pubId}/comments/{commentId}.
   * Met à jour également atomiquement le compteur commentsCount sur le document parent /publications/{pubId}.
   */
  static async addComment(publicationId: string, comment: CitizenPublicationComment): Promise<void> {
    if (!publicationId) throw new Error("ID de publication manquant.");
    if (!assertEmailVerifiedForAction()) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }

    const nowIso = new Date().toISOString();

    // 1. Écriture vers Firestore EN PREMIER : sous-collection comments + update commentsCount parent
    if (db) {
      const commentRef = doc(db, 'publications', publicationId, 'comments', comment.id);
      const currentUid = auth?.currentUser?.uid;
      const cleanComment = sanitizeForFirestore(stampAuthorPublicId({
        ...comment,
        authorId: currentUid || comment.authorId,
        authorAvatar: getSafePublicAvatar(comment as any, comment.authorAvatar),
        content: comment.content // Normalisation sur content
      }, currentUid));

      // Si setDoc échoue, aucune écriture locale n'est effectuée et l'erreur est relancée
      await setDoc(commentRef, cleanComment);

      // Mettre à jour atomiquement le document parent dans /publications
      try {
        const commentsColRef = collection(db, 'publications', publicationId, 'comments');
        const commentsSnapshot = await getDocs(commentsColRef);
        const exactCommentsCount = commentsSnapshot.size;

        const pubRef = doc(db, 'publications', publicationId);
        const parentSnap = await getDoc(pubRef);
        if (parentSnap.exists()) {
          const parentData = typeof parentSnap.data === 'function' ? parentSnap.data() : undefined;
          const nextCommentsCount =
            typeof parentData?.commentsCount === 'number'
              ? Math.max(0, parentData.commentsCount) + 1
              : exactCommentsCount;
          await updateDoc(pubRef, { commentsCount: nextCommentsCount, updatedAt: nowIso });
        }
      } catch (parentErr) {
        console.warn('[PublicationRepository] Could not update commentsCount on parent document:', parentErr);
      }
    }

    // 2. Mise à jour du stockage local UNIQUEMENT après la réussite de l'écriture Firestore
    const list = this.getAll();
    let pub = list.find(p => p.id === publicationId);

    if (!pub) {
      pub = {
        id: publicationId,
        authorId: comment.authorId,
        authorName: comment.authorName,
        caption: 'Signalement / Publication',
        mediaType: 'PHOTO',
        createdAt: nowIso,
        status: 'PUBLISHED',
        deliveryStatus: 'sent',
        visibility: 'PUBLIC',
        reportCount: 0,
        reportedBy: [],
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: []
      };
      list.unshift(pub);
    }

    const existingComments = pub.comments || [];
    const updatedComments = [...existingComments, comment];
    const currentCount = typeof pub.commentsCount === 'number' ? pub.commentsCount : existingComments.length;
    const nextCount = currentCount + 1;

    const updatedPub = {
      ...pub,
      comments: updatedComments,
      commentsCount: nextCount,
      updatedAt: nowIso
    };

    const index = list.findIndex(p => p.id === publicationId);
    if (index !== -1) {
      list[index] = updatedPub;
    } else {
      list.unshift(updatedPub);
    }
    this.saveAll(list);
  }

  /**
   * Souscription aux modifications du fil en temps réel.
   */
  static subscribe(listener: PublicationListener): () => void {
    listeners.add(listener);
    this.initFirestoreSync();
    // Notification immédiate avec l'état actuel
    listener(this.getAll());
    return () => {
      listeners.delete(listener);
    };
  }
}
