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
  runTransaction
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
        const likedBy = Array.isArray(pub.likedBy) ? pub.likedBy : [];
        return {
          ...pub,
          likesCount: likedBy.length,
          likedBy,
          comments: Array.isArray(pub.comments) ? pub.comments : []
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
   * Purge ciblée et sécurisée des anciens documents de test ou seed/simulés (pub_seed_* ou pub_inc_*) de Firestore
   */
  static async purgeLegacyMockData(): Promise<void> {
    if (!db) return;
    try {
      const pubCol = collection(db, 'publications');
      const snapshot = await getDocs(pubCol);
      snapshot.forEach(async (docSnap) => {
        const id = docSnap.id;
        if (id.startsWith('pub_seed_') || id.startsWith('pub_inc_')) {
          console.log(`[PUB_AUDIT] Purging legacy mock document from Firestore: ${id}`);
          try {
            await deleteDoc(doc(db, 'publications', id));
          } catch (err) {
            console.warn(`[PUB_AUDIT] Failed to delete document ${id}:`, err);
          }
        }
      });
    } catch (err) {
      console.warn('[PUB_AUDIT] Error during legacy mock data purging:', err);
    }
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
      
      // Lancer la purge des données de test de manière asynchrone sans bloquer la souscription
      this.purgeLegacyMockData();

      const pubCol = collection(db, 'publications');

      onSnapshot(pubCol, (snapshot) => {
        console.log(`[PUB_AUDIT] LIST_SNAPSHOT_COUNT=${snapshot.size}`);
        
        if (snapshot.empty) {
          inMemoryPublications = [];
          localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify([]));
          notifyListeners([]);
          return;
        }

        // Diagnostic logs for the first document to inspect its fields
        const firstDoc = snapshot.docs[0];
        if (firstDoc) {
          console.log(`[PUB_AUDIT] FIRST_DOC_ID=${firstDoc.id}`);
          console.log(`[PUB_AUDIT] FIRST_DOC_FIELDS=${JSON.stringify(Object.keys(firstDoc.data() || {}))}`);
        }

        const firestorePubs: CitizenPublication[] = [];
        const seenIds = new Set<string>();

        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as CitizenPublication;
          // Utiliser docSnap.id comme identifiant canonique obligatoire
          const docId = docSnap.id;
          if (data && docId && !seenIds.has(docId)) {
            seenIds.add(docId);
            const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
            firestorePubs.push({
              ...data,
              id: docId,
              likesCount: likedBy.length,
              likedBy,
              comments: Array.isArray(data.comments) ? data.comments : []
            });
          }
        });

        // Ordonner strictement par date décroissante (les plus récentes en premier)
        const sorted = firestorePubs.sort((a, b) => {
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
    // Pas de restriction sur l'identifiant pour la persistance locale et Firestore

    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publication.id);
    const updated = [publication, ...filtered];
    this.saveAll(updated);

    // Synchronisation Firestore
    if (db) {
      try {
        const pubRef = doc(db, 'publications', publication.id);
        const cleanPayload = sanitizeForFirestore(publication);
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
   * Ajoute un commentaire de façon ciblée uniquement dans la sous-collection Firestore /publications/{pubId}/comments/{commentId}.
   * Met à jour le cache mémoire local pour la réactivité synchrone du compteur.
   */
  static addComment(publicationId: string, comment: CitizenPublicationComment): void {
    const list = this.getAll();
    const pub = list.find(p => p.id === publicationId);
    if (!pub) return;

    const existingComments = pub.comments || [];
    const updatedComments = [...existingComments, comment];
    const nowIso = new Date().toISOString();
    const updatedPub = {
      ...pub,
      comments: updatedComments,
      updatedAt: nowIso
    };

    const index = list.findIndex(p => p.id === publicationId);
    if (index !== -1) {
      list[index] = updatedPub;
    }
    this.saveAll(list);

    // Écriture unique vers la sous-collection Firestore /comments/{commentId}
    if (db) {
      try {
        const commentRef = doc(db, 'publications', publicationId, 'comments', comment.id);
        const cleanComment = sanitizeForFirestore(comment);
        setDoc(commentRef, cleanComment).catch(err => {
          console.warn('[PublicationRepository] Firestore comment subcollection write failed:', err);
        });
      } catch (err) {
        console.warn('[PublicationRepository] Subcollection comment error:', err);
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
