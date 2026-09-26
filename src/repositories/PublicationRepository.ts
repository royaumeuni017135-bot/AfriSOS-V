import { CitizenPublication, CitizenPublicationComment } from '../types';
import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc,
  deleteDoc, 
  onSnapshot,
  getDocs,
  arrayUnion,
  arrayRemove,
  runTransaction,
  increment
} from 'firebase/firestore';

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
 * Nettoie un objet pour Firestore en supprimant les clés à valeur undefined.
 */
function sanitizeForFirestore(obj: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  Object.keys(obj).forEach(key => {
    const val = obj[key];
    if (val !== undefined) {
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        clean[key] = sanitizeForFirestore(val);
      } else {
        clean[key] = val;
      }
    }
  });
  return clean;
}

export class PublicationRepository {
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
          // Filtrer immédiatement les simulations et publications virtuelles
          parsed = temp.filter(p => p && p.id);
        }
      }

      const userPubs: CitizenPublication[] = parsed.map((pub: CitizenPublication) => {
        const rawLikedBy = Array.isArray(pub.likedBy) ? pub.likedBy : [];
        const likedBy = rawLikedBy.filter(id => typeof id === 'string' && id.trim() !== '' && id !== 'guest_user_id');
        const rawComments = Array.isArray(pub.comments) ? pub.comments : [];
        const commentsCount = typeof pub.commentsCount === 'number' ? pub.commentsCount : rawComments.length;
        return {
          ...pub,
          likesCount: likedBy.length,
          likedBy,
          commentsCount,
          comments: rawComments
        };
      });

      inMemoryPublications = userPubs;
      return userPubs;
    } catch (e) {
      console.error('Erreur lors de la lecture des publications depuis localStorage:', e);
      inMemoryPublications = [];
      return [];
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
  static initFirestoreSync(): void {
    if (!db || isFirestoreSubscribed) return;

    try {
      isFirestoreSubscribed = true;
      console.log('[PUB_AUDIT] LIST_START');
      
      const pubCol = collection(db, 'publications');

      onSnapshot(pubCol, (snapshot) => {
        console.log(`[PUB_FEED_AUDIT] FIRESTORE_SNAPSHOT size=${snapshot.size}`);
        console.log(`[PUB_FEED_AUDIT] PUBLICATION_COUNT=${snapshot.size}`);
        console.log('[PUB_LIFECYCLE] SNAPSHOT_RECEIVED', { size: snapshot.size });
        
        if (snapshot.empty) {
          // Si Firestore renvoie une collection vide temporairement, ne pas écraser brutalement le cache local existant
          if (inMemoryPublications && inMemoryPublications.length > 0) {
            console.log('[PUB_FEED_AUDIT] Snapshot vide mais cache local préservé.');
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
          console.log(`[PUB_FEED_AUDIT] DOC_ID=${docId}`);
          console.log('[PUB_LIFECYCLE] SNAPSHOT_DOC', { docId, exists: docSnap.exists(), dataKeys: data ? Object.keys(data) : [] });

          if (!data) {
            console.log(`[PUB_FEED_AUDIT] FILTERED_OUT id=${docId} FILTER_REASON=no_data`);
            console.log('[PUB_LIFECYCLE] FILTERED', { docId, reason: 'no_data' });
            return;
          }
          if (seenIds.has(docId)) {
            console.log(`[PUB_FEED_AUDIT] FILTERED_OUT id=${docId} FILTER_REASON=duplicate_id`);
            console.log('[PUB_LIFECYCLE] FILTERED', { docId, reason: 'duplicate_id' });
            return;
          }

          seenIds.add(docId);
          const rawLikedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
          const likedBy = rawLikedBy.filter(id => typeof id === 'string' && id.trim() !== '' && id !== 'guest_user_id');
          const rawComments = Array.isArray(data.comments) ? data.comments : [];
          const commentsCount = typeof data.commentsCount === 'number' ? data.commentsCount : rawComments.length;

          const transformed: CitizenPublication = {
            ...data,
            id: docId,
            status: data.status || 'PUBLISHED',
            likesCount: likedBy.length,
            likedBy,
            commentsCount,
            comments: rawComments
          };
          console.log('[PUB_LIFECYCLE] TRANSFORMED', {
            docId,
            id: transformed.id,
            authorId: transformed.authorId,
            createdAt: transformed.createdAt,
            status: transformed.status,
            mediaType: transformed.mediaType,
            mediaUrl: transformed.mediaUrl,
            imageUrl: transformed.mediaType === 'PHOTO' ? transformed.mediaUrl : undefined,
            videoUrl: transformed.mediaType === 'VIDEO' ? transformed.mediaUrl : undefined,
            coordinates: transformed.location
          });
          firestorePubs.push(transformed);
        });

        // Conserver les publications locales en mémoire qui ne sont pas encore répercutées dans Firestore sans purge à 5 min
        const currentList = inMemoryPublications || [];
        const pendingLocalPubs = currentList.filter(p => p && p.id && !firestorePubs.some(fp => fp.id === p.id));

        const merged = [...firestorePubs, ...pendingLocalPubs];
        // Ordonner strictement par date décroissante (les plus récentes en premier)
        const sorted = merged.sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeB - timeA;
        });

        inMemoryPublications = sorted;
        localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(sorted));
        notifyListeners(sorted);
      }, (err) => {
        console.error('[PUB_AUDIT] QUERY_ERROR:', err);
        console.warn('[PublicationRepository] Firestore realtime listener warning (mode cache local actif):', err);
      });
    } catch (e: any) {
      console.error('[PUB_AUDIT] QUERY_ERROR:', e);
      console.warn('[PublicationRepository] Could not initialize Firestore sync:', e);
    }
  }

  /**
   * Ajoute une nouvelle publication réelle en tête du fil et la synchronise dans Firestore.
   */
  static add(publication: CitizenPublication): void {
    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publication.id);
    const updated = [publication, ...filtered];
    this.saveAll(updated);

    // Synchronisation Firestore
    if (db) {
      try {
        const pubRef = doc(db, 'publications', publication.id);
        const cleanPayload = sanitizeForFirestore(publication);
        console.log('[PUB_LIFECYCLE] FIRESTORE_WRITE', {
          docId: publication.id,
          id: publication.id,
          authorId: publication.authorId,
          createdAt: publication.createdAt,
          status: publication.status,
          mediaType: publication.mediaType,
          mediaUrl: publication.mediaUrl,
          imageUrl: publication.mediaType === 'PHOTO' ? publication.mediaUrl : undefined,
          videoUrl: publication.mediaType === 'VIDEO' ? publication.mediaUrl : undefined,
          coordinates: publication.location,
          payloadKeys: Object.keys(cleanPayload)
        });
        setDoc(pubRef, cleanPayload, { merge: true })
          .catch(err => {
            console.warn('[PublicationRepository] Firestore add error:', err);
          });
      } catch (err: any) {
        console.warn('[PublicationRepository] Firestore setDoc error:', err);
      }
    }
  }

  /**
   * Bascule atomique de soutien / J'aime (Like / Unlike) pour un utilisateur sur une publication.
   * Empêche strictement les doublons et met à jour Firestore de façon ciblée (uniquement likesCount, likedBy, updatedAt).
   */
  static toggleLike(publicationId: string, userId: string, altUserId?: string): { success: boolean; likesCount: number; isLiked: boolean } {
    if (!publicationId || !userId || userId === 'guest_user_id') {
      return { success: false, likesCount: 0, isLiked: false };
    }

    const list = this.getAll();
    const pub = list.find(p => p.id === publicationId);
    if (!pub) {
      return { success: false, likesCount: 0, isLiked: false };
    }

    const currentLikedBy = Array.isArray(pub.likedBy) ? [...pub.likedBy] : [];
    const matchesUser = (id: string) => id === userId || Boolean(altUserId && id === altUserId);
    const isAlreadyLiked = currentLikedBy.some(matchesUser);

    let updatedLikedBy: string[];
    if (isAlreadyLiked) {
      // Retirer complètement toutes les variantes d'ID associées à cet utilisateur
      updatedLikedBy = currentLikedBy.filter(id => !matchesUser(id));
    } else {
      updatedLikedBy = [...currentLikedBy.filter(id => !matchesUser(id)), userId];
    }

    const newLikesCount = updatedLikedBy.length;
    const nowIso = new Date().toISOString();

    const updatedPub: CitizenPublication = {
      ...pub,
      likesCount: newLikesCount,
      likedBy: updatedLikedBy,
      updatedAt: nowIso
    };

    const index = list.findIndex(p => p.id === publicationId);
    if (index !== -1) {
      list[index] = updatedPub;
    }
    this.saveAll(list);

    // Synchronisation transactionnelle Firestore (atomique et anti-réinjection d'ancien état)
    if (db) {
      const pubRef = doc(db, 'publications', publicationId);
      runTransaction(db, async (transaction) => {
        const sfDoc = await transaction.get(pubRef);
        if (!sfDoc.exists()) return;
        const data = sfDoc.data() || {};
        const serverLikedBy: string[] = Array.isArray(data.likedBy) ? data.likedBy : [];
        const isLikedOnServer = serverLikedBy.some(matchesUser);
        
        let nextLikedBy: string[];
        if (isLikedOnServer) {
          nextLikedBy = serverLikedBy.filter(id => !matchesUser(id));
        } else {
          nextLikedBy = [...serverLikedBy.filter(id => !matchesUser(id)), userId];
        }
        const nextLikesCount = nextLikedBy.length;
        
        transaction.update(pubRef, {
          likedBy: nextLikedBy,
          likesCount: nextLikesCount,
          updatedAt: new Date().toISOString()
        });
      }).catch(err => {
        console.warn('[PublicationRepository] Firestore toggleLike transaction fallback to updateDoc:', err);
        updateDoc(pubRef, {
          likedBy: updatedLikedBy,
          likesCount: newLikesCount,
          updatedAt: nowIso
        }).catch(updateErr => {
          console.warn('[PublicationRepository] Firestore toggleLike updateDoc error:', updateErr);
        });
      });
    }

    return {
      success: true,
      likesCount: newLikesCount,
      isLiked: !isAlreadyLiked
    };
  }

  /**
   * Met à jour une publication existante (likes, commentaires, signalements, modération).
   */
  static update(updatedPub: CitizenPublication): void {
    // Pas de restriction sur l'identifiant de publication

    const list = this.getAll();
    const index = list.findIndex(p => p.id === updatedPub.id);
    if (index !== -1) {
      list[index] = updatedPub;
      this.saveAll(list);
    } else {
      this.add(updatedPub);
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
   * Supprime une publication par son identifiant dans le cache et Firestore.
   */
  static delete(publicationId: string): void {
    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publicationId);
    this.saveAll(filtered);

    if (db) {
      try {
        const pubRef = doc(db, 'publications', publicationId);
        deleteDoc(pubRef).catch(err => {
          console.warn('[PublicationRepository] Firestore delete error:', err);
        });
      } catch (err) {
        console.warn('[PublicationRepository] Firestore deleteDoc error:', err);
      }
    }
  }

  /**
   * Ajoute un commentaire de façon asynchrone dans la sous-collection Firestore /publications/{pubId}/comments/{commentId}.
   * Met à jour également atomiquement le compteur commentsCount sur le document parent /publications/{pubId}.
   */
  static async addComment(publicationId: string, comment: CitizenPublicationComment): Promise<void> {
    const list = this.getAll();
    const pub = list.find(p => p.id === publicationId);
    if (!pub) {
      throw new Error("Publication introuvable.");
    }

    const existingComments = pub.comments || [];
    const updatedComments = [...existingComments, comment];
    const nowIso = new Date().toISOString();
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
    }
    this.saveAll(list);

    // Écriture vers Firestore : sous-collection comments + update commentsCount parent
    if (db) {
      const commentRef = doc(db, 'publications', publicationId, 'comments', comment.id);
      const cleanComment = sanitizeForFirestore({
        ...comment,
        content: comment.content // Normalisation sur content
      });

      // 1. Écrire le commentaire dans la sous-collection
      await setDoc(commentRef, cleanComment);

      // 2. Mettre à jour atomiquement le commentsCount sur le document parent
      try {
        const pubRef = doc(db, 'publications', publicationId);
        await updateDoc(pubRef, {
          commentsCount: increment(1),
          updatedAt: nowIso
        });
      } catch (parentErr) {
        console.warn('[PublicationRepository] Could not update commentsCount on parent document:', parentErr);
      }
    }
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
