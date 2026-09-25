import { CitizenPublication, CitizenPublicationComment } from '../types';
import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot 
} from 'firebase/firestore';

const PUBLICATIONS_STORAGE_KEY = 'afrisos_publications_v1';

const INITIAL_PUBLICATIONS: CitizenPublication[] = [
  {
    id: 'pub_seed_1',
    authorId: 'sentinel_01',
    authorName: 'Aka Kouassi',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    authorLevel: 'Sentinelle Expert',
    caption: 'Intervention rapide sur l\'avenue principale suite à un obstacle sur la chaussée. Circulation rétablie par l\'équipe de quartier.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Cocody',
      zone: 'Riviera Palmeraie',
      addressName: 'Boulevard Mitterrand, Abidjan',
      lat: 5.3599,
      lng: -4.0083,
      latitude: 5.3599,
      longitude: -4.0083,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 14,
    likedBy: ['user_1', 'user_2'],
    comments: [
      {
        id: 'comm_1',
        authorId: 'user_2',
        authorName: 'Marie Diallo',
        content: 'Merci pour la vigilance ! Signal bien reçu.',
        createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString()
      }
    ]
  },
  {
    id: 'pub_seed_2',
    authorId: 'sentinel_02',
    authorName: 'Fatou Traoré',
    authorAvatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150',
    authorLevel: 'Sentinelle Citoyenne',
    caption: 'Travaux de curage des caniveaux en cours pour prévenir les inondations en saison des pluies. Bravo aux riverains mobilisés.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?auto=format&fit=crop&q=80&w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Yopougon',
      zone: 'Toits Rouges',
      addressName: 'Avenue Principale, Yopougon',
      lat: 5.3364,
      lng: -4.0783,
      latitude: 5.3364,
      longitude: -4.0783,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 28,
    likedBy: ['user_1'],
    comments: []
  },
  {
    id: 'pub_seed_3',
    authorId: 'sentinel_03',
    authorName: 'Marc Kouadio',
    authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    authorLevel: 'Capitaine de Zone',
    caption: 'Veille nocturne active au point de contrôle de quartier. RAS, tout est calme et sécurisé.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1509099836639-18ba1795216d?auto=format&fit=crop&q=80&w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Marcory',
      zone: 'Biétry',
      addressName: 'Zone 4C, Marcory',
      lat: 5.2979,
      lng: -3.9903,
      latitude: 5.2979,
      longitude: -3.9903,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 42,
    likedBy: [],
    comments: []
  },
  {
    id: 'pub_seed_4',
    authorId: 'sentinel_04',
    authorName: 'Kassi Jean',
    authorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    authorLevel: 'Sentinelle Citoyenne',
    caption: 'Distribution de kits de premier secours et sensibilisation aux bons réflexes en cas d’urgence.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1516574187841-cb9cc2ca948b?w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Plateau',
      zone: 'Centre Affaires',
      addressName: 'Avenue Chardy, Plateau',
      lat: 5.3201,
      lng: -4.0187,
      latitude: 5.3201,
      longitude: -4.0187,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 19,
    likedBy: [],
    comments: []
  },
  {
    id: 'pub_seed_5',
    authorId: 'sentinel_05',
    authorName: 'Aïcha Koné',
    authorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
    authorLevel: 'Sentinelle Expert',
    caption: 'Signalement pris en compte : feu tricolore défectueux signalé aux services techniques compétents.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 480).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Cocody',
      zone: 'Angré',
      addressName: 'Boulevard Latrille, Cocody',
      lat: 5.3789,
      lng: -3.9921,
      latitude: 5.3789,
      longitude: -3.9921,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 31,
    likedBy: [],
    comments: []
  },
  {
    id: 'pub_seed_6',
    authorId: 'sentinel_06',
    authorName: 'Serge N\'Guessan',
    authorAvatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150',
    authorLevel: 'Capitaine de Zone',
    caption: 'Exercice de simulation d’évacuation et de premiers secours mené avec succès avec les jeunes du quartier.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&q=80&w=800',
    createdAt: new Date(Date.now() - 1000 * 60 * 600).toISOString(),
    location: {
      city: 'Abidjan',
      district: 'Adjamé',
      zone: '220 Logements',
      addressName: 'Avenue de la République, Adjamé',
      lat: 5.3542,
      lng: -4.0231,
      latitude: 5.3542,
      longitude: -4.0231,
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 55,
    likedBy: [],
    comments: []
  }
];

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

const BROKEN_IMAGE_MAP: Record<string, string> = {
  'https://images.unsplash.com/photo-1589939705384-5185138a04b9?w=800': 'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1555854816-801838a5a7ec?w=800': 'https://images.unsplash.com/photo-1509099836639-18ba1795216d?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1531266752426-aad4966a9238?w=800': 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1526662095394-6d2cbd0a6042?w=800': 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&q=80&w=800'
};

function normalizePublicationMedia(pub: CitizenPublication): CitizenPublication {
  const correctedUrl = pub.mediaUrl && BROKEN_IMAGE_MAP[pub.mediaUrl] ? BROKEN_IMAGE_MAP[pub.mediaUrl] : pub.mediaUrl;
  return {
    ...pub,
    mediaUrl: correctedUrl
  };
}

export class PublicationRepository {
  /**
   * Récupère toutes les publications communautaires réelles.
   * Nettoie automatiquement les anciennes publications virtuelles résiduelles (pub_inc_*).
   * La collection Firestore /publications est la source de vérité globale.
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
          // Filtrer immédiatement toute publication virtuelle pub_inc_*
          parsed = temp
            .filter(p => p && p.id && !p.id.startsWith('pub_inc_'))
            .map(normalizePublicationMedia);
        }
      }

      // Merge seeds if not already present by ID
      const seedIds = new Set(INITIAL_PUBLICATIONS.map(p => p.id));
      const firestoreItems = parsed.filter(p => !seedIds.has(p.id));
      const merged = [...INITIAL_PUBLICATIONS, ...firestoreItems];

      const userPubs: CitizenPublication[] = merged.map((pub: CitizenPublication) => ({
        ...normalizePublicationMedia(pub),
        likesCount: typeof pub.likesCount === 'number' ? pub.likesCount : (pub.likedBy?.length || 0),
        likedBy: Array.isArray(pub.likedBy) ? pub.likedBy : [],
        comments: Array.isArray(pub.comments) ? pub.comments : []
      }));

      inMemoryPublications = userPubs;
      return userPubs;
    } catch (e) {
      console.error('Erreur lors de la lecture des publications depuis localStorage:', e);
      inMemoryPublications = INITIAL_PUBLICATIONS;
      return INITIAL_PUBLICATIONS;
    }
  }

  /**
   * Sauvegarde la liste complète des publications dans le cache local et notifie.
   */
  static saveAll(publications: CitizenPublication[]): void {
    try {
      // Filtrer rigoureusement toute publication virtuelle pub_inc_*
      const cleanPubs = publications.filter(p => p && p.id && !p.id.startsWith('pub_inc_'));
      inMemoryPublications = cleanPubs;
      localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(cleanPubs));
      notifyListeners(cleanPubs);
    } catch (e) {
      console.error('Erreur lors de la sauvegarde des publications:', e);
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
      const pubCol = collection(db, 'publications');

      onSnapshot(pubCol, (snapshot) => {
        if (snapshot.empty) {
          // Si Firestore est vide, ne rien faire de destructif pour préserver les seeds et les données locales en attente
          console.log('[PublicationRepository] Firestore collection is empty, keeping local data.');
          return;
        }

        const firestorePubs: CitizenPublication[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as CitizenPublication;
          if (data && data.id && !data.id.startsWith('pub_inc_')) {
            firestorePubs.push(normalizePublicationMedia({
              ...data,
              id: docSnap.id || data.id,
              likesCount: typeof data.likesCount === 'number' ? data.likesCount : (data.likedBy?.length || 0),
              likedBy: Array.isArray(data.likedBy) ? data.likedBy : [],
              comments: Array.isArray(data.comments) ? data.comments : []
            }));
          }
        });

        // Merge with seeds
        const seedIds = new Set(INITIAL_PUBLICATIONS.map(p => p.id));
        const filteredFirestore = firestorePubs.filter(p => !seedIds.has(p.id));
        const allPubs = [...INITIAL_PUBLICATIONS, ...filteredFirestore];

        // Ordonner strictement par date décroissante
        const sorted = allPubs.sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        inMemoryPublications = sorted;
        localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(sorted));
        notifyListeners(sorted);
      }, (err) => {
        console.warn('[PublicationRepository] Firestore realtime listener warning (mode cache local actif):', err);
      });
    } catch (e) {
      console.warn('[PublicationRepository] Could not initialize Firestore sync:', e);
    }
  }

  /**
   * Ajoute une nouvelle publication en tête du fil et la synchronise dans Firestore.
   */
  static add(publication: CitizenPublication): void {
    // Interdire expressément l'enregistrement de publications virtuelles
    if (publication.id.startsWith('pub_inc_')) {
      return;
    }

    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publication.id);
    const updated = [publication, ...filtered];
    this.saveAll(updated);

    // Synchronisation Firestore
    if (db) {
      try {
        console.log(`[DIAGNOSTIC R2] FIRESTORE WRITING: Trying to save publication ${publication.id}...`);
        const pubRef = doc(db, 'publications', publication.id);
        const cleanPayload = sanitizeForFirestore(publication);
        setDoc(pubRef, cleanPayload, { merge: true })
          .then(() => {
            console.log(`[DIAGNOSTIC R2] FIRESTORE: CREATED (Doc ID: ${publication.id})`);
          })
          .catch(err => {
            console.warn('[PublicationRepository] Firestore add error:', err);
            console.log(`[DIAGNOSTIC R2] FIRESTORE: NOT CREATED (Error: ${err.message})`);
          });
      } catch (err: any) {
        console.warn('[PublicationRepository] Firestore setDoc error:', err);
        console.log(`[DIAGNOSTIC R2] FIRESTORE: NOT CREATED (Exception: ${err.message})`);
      }
    } else {
      console.log(`[DIAGNOSTIC R2] FIRESTORE: NOT CREATED (Local-only: Firestore DB reference not available)`);
    }
  }

  /**
   * Met à jour une publication existante (likes, commentaires, signalements, modération).
   */
  static update(updatedPub: CitizenPublication): void {
    if (updatedPub.id.startsWith('pub_inc_')) {
      return;
    }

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
   * Ajoute un commentaire et synchronise à la fois le document parent et la sous-collection Firestore.
   */
  static addComment(publicationId: string, comment: CitizenPublicationComment): void {
    const list = this.getAll();
    const pub = list.find(p => p.id === publicationId);
    if (!pub) return;

    const existingComments = pub.comments || [];
    const updatedComments = [...existingComments, comment];
    const updatedPub = {
      ...pub,
      comments: updatedComments
    };

    this.update(updatedPub);

    // Enregistrer également dans la sous-collection /publications/{pubId}/comments/{commentId}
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
