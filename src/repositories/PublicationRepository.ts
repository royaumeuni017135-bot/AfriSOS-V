import { CitizenPublication } from '../types';
import { IncidentRepository } from './IncidentRepository';

const PUBLICATIONS_STORAGE_KEY = 'afrisos_publications_v1';

// Publications communautaires canoniques initiales (exemples réels du terrain d'Abidjan géolocalisés)
const INITIAL_PUBLICATIONS: CitizenPublication[] = [
  {
    id: 'pub_canonical_1',
    authorId: 'sentinel_koffi_01',
    authorName: 'Koffi Kouamé',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
    authorLevel: '🛡 SENTINELLE ACTIVE',
    caption: 'Trafic fluide ce matin sur le Pont HKB en direction du Plateau. Présence rassurante des agents de régulation au péage.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&auto=format&fit=crop&q=80',
    createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(), // Il y a 35 min
    location: {
      lat: 5.3188,
      lng: -3.9982,
      latitude: 5.3188,
      longitude: -3.9982,
      city: 'Abidjan',
      district: 'Marcory / Cocody',
      zone: 'Pont HKB',
      addressName: 'Pont Henri Konan Bédié (HKB)',
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 14,
    likedBy: [],
    comments: [
      {
        id: 'comm_can_1',
        authorId: 'sentinel_mariam_02',
        authorName: 'Mariam Diop',
        authorAvatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=120&auto=format&fit=crop&q=80',
        authorLevel: '⭐ SENTINELLE EXPERTE',
        content: 'Merci pour le point de situation Koffi. Confirmation de la bonne visibilité ce matin.',
        createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString()
      }
    ]
  },
  {
    id: 'pub_canonical_2',
    authorId: 'sentinel_mariam_02',
    authorName: 'Mariam Diop',
    authorAvatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=120&auto=format&fit=crop&q=80',
    authorLevel: '⭐ SENTINELLE EXPERTE',
    caption: 'Chaussée glissante suite aux averses vers le carrefour Duncan. Soyez prudents à l\'approche du rond-point.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?w=800&auto=format&fit=crop&q=80',
    createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(), // Il y a 2h
    location: {
      lat: 5.3585,
      lng: -3.9850,
      latitude: 5.3585,
      longitude: -3.9850,
      city: 'Abidjan',
      district: 'Cocody',
      zone: 'Carrefour Duncan',
      addressName: 'Boulevard François Mitterrand',
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 27,
    likedBy: [],
    comments: [
      {
        id: 'comm_can_2',
        authorId: 'sentinel_yao_03',
        authorName: 'Yao N\'Goran',
        authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
        authorLevel: '🌱 SENTINELLE INITIÉE',
        content: 'Prudence aux motocyclistes, une flaque d\'eau s\'est formée sur la voie de droite.',
        createdAt: new Date(Date.now() - 75 * 60 * 1000).toISOString()
      }
    ]
  },
  {
    id: 'pub_canonical_3',
    authorId: 'sentinel_yao_03',
    authorName: 'Yao N\'Goran',
    authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
    authorLevel: '🌱 SENTINELLE INITIÉE',
    caption: 'Éclairage public réparé par les équipes techniques sur l\'axe principal de Yopougon Niangon. Visibilité restaurée pour les usagers.',
    mediaType: 'PHOTO',
    mediaUrl: 'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?w=800&auto=format&fit=crop&q=80',
    createdAt: new Date(Date.now() - 360 * 60 * 1000).toISOString(), // Il y a 6h
    location: {
      lat: 5.3340,
      lng: -4.0750,
      latitude: 5.3340,
      longitude: -4.0750,
      city: 'Abidjan',
      district: 'Yopougon',
      zone: 'Niangon Sud',
      addressName: 'Axe Principal Niangon',
      isGpsConfirmed: true
    },
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    reportCount: 0,
    likesCount: 19,
    likedBy: [],
    comments: []
  }
];

type PublicationListener = (publications: CitizenPublication[]) => void;
const listeners: Set<PublicationListener> = new Set();

function notifyListeners(publications: CitizenPublication[]): void {
  listeners.forEach(listener => {
    try {
      listener(publications);
    } catch (err) {
      console.error('Erreur lors de la notification des auditeurs de publications:', err);
    }
  });
}

export class PublicationRepository {
  /**
   * Récupère toutes les publications stockées (ou initialise avec le jeu canonique si vide).
   */
  static getAll(): CitizenPublication[] {
    try {
      const raw = localStorage.getItem(PUBLICATIONS_STORAGE_KEY);
      let parsed: CitizenPublication[] = [];
      if (!raw) {
        localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(INITIAL_PUBLICATIONS));
        parsed = INITIAL_PUBLICATIONS;
      } else {
        const temp = JSON.parse(raw);
        if (Array.isArray(temp)) {
          parsed = temp;
        } else {
          parsed = INITIAL_PUBLICATIONS;
        }
      }

      const userPubs: CitizenPublication[] = parsed.map((pub: CitizenPublication) => ({
        ...pub,
        comments: Array.isArray(pub.comments) ? pub.comments : []
      }));

      // Fusionner dynamiquement les incidents depuis IncidentRepository (source unique de vérité)
      const incidents = IncidentRepository.getAll();
      const mergedList: CitizenPublication[] = [...userPubs];

      incidents.forEach((inc) => {
        const alreadyHasPub = mergedList.some(
          (p) => p.incidentId === inc.id || p.emergencyEventId === inc.id || p.id === `pub_inc_${inc.id}`
        );
        if (!alreadyHasPub) {
          const isVideo = inc.mediaUrl && (
            inc.mediaUrl.endsWith('.mp4') || 
            inc.mediaUrl.includes('video') || 
            inc.mediaUrl.includes('data:video/')
          );
          const virtualPub: CitizenPublication = {
            id: `pub_inc_${inc.id}`,
            authorId: inc.authorId || 'sentinel_guest',
            authorName: inc.authorName || 'Citoyen Sentinelle',
            authorAvatar: inc.authorAvatar,
            authorLevel: inc.authorLevel || '🛡️ SENTINELLE',
            caption: inc.description || inc.title,
            mediaType: inc.mediaUrl ? (isVideo ? 'VIDEO' : 'PHOTO') : 'PHOTO',
            mediaUrl: inc.mediaUrl,
            createdAt: inc.createdAt || new Date().toISOString(),
            location: {
              lat: inc.location.lat,
              lng: inc.location.lng,
              latitude: inc.location.lat,
              longitude: inc.location.lng,
              city: inc.location.city,
              district: inc.location.district || inc.location.addressName,
              addressName: inc.location.addressName,
              isGpsConfirmed: true
            },
            status: 'PUBLISHED',
            visibility: 'PUBLIC',
            reportCount: 0,
            reportedBy: [],
            likesCount: inc.confirmationsCount || 0,
            likedBy: [],
            comments: [],
            incidentId: inc.id,
            emergencyEventId: inc.id,
            emergencyTitle: inc.title
          };
          mergedList.push(virtualPub);
        }
      });

      return mergedList;
    } catch (e) {
      console.error('Erreur lors de la lecture des publications depuis localStorage:', e);
      return INITIAL_PUBLICATIONS;
    }
  }

  /**
   * Sauvegarde la liste complète des publications et notifie les observateurs.
   */
  static saveAll(publications: CitizenPublication[]): void {
    try {
      localStorage.setItem(PUBLICATIONS_STORAGE_KEY, JSON.stringify(publications));
      notifyListeners(publications);
    } catch (e) {
      console.error('Erreur lors de la sauvegarde des publications:', e);
    }
  }

  /**
   * Ajoute une nouvelle publication en tête du fil.
   */
  static add(publication: CitizenPublication): void {
    const list = this.getAll();
    const updated = [publication, ...list];
    this.saveAll(updated);
  }

  /**
   * Met à jour une publication existante.
   */
  static update(updatedPub: CitizenPublication): void {
    const list = this.getAll();
    const index = list.findIndex(p => p.id === updatedPub.id);
    if (index !== -1) {
      list[index] = updatedPub;
      this.saveAll(list);
    }
  }

  /**
   * Supprime une publication par son identifiant.
   */
  static delete(publicationId: string): void {
    const list = this.getAll();
    const filtered = list.filter(p => p.id !== publicationId);
    this.saveAll(filtered);
  }

  /**
   * Souscription aux modifications du fil en temps réel.
   */
  static subscribe(listener: PublicationListener): () => void {
    listeners.add(listener);
    // Notification immédiate avec l'état actuel
    listener(this.getAll());
    return () => {
      listeners.delete(listener);
    };
  }
}
