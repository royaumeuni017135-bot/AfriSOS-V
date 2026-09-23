import { CitizenPublication } from '../types';
import { IncidentRepository } from './IncidentRepository';

const PUBLICATIONS_STORAGE_KEY = 'afrisos_publications_v1';

// Publications communautaires canoniques initiales (suppression des simulations pour n'avoir que du contenu réel)
const INITIAL_PUBLICATIONS: CitizenPublication[] = [];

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
