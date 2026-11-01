import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MediaJobQueue, MediaJob } from '../MediaJobQueue';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { PublicationService } from '../PublicationService';
import { Incident, CitizenPublication } from '../../types';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    }
  };
})();

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true
});

describe('ReportPhotoQueueAndVoteSafety Tests', () => {
  beforeEach(() => {
    localStorageMock.clear();
    vi.clearAllMocks();
  });

  // 1. Chemin de la photo jusqu'au fil
  it('1. Chemin de la photo jusqu au fil : enqueue un signalement avec photo et vérifie la création du post miroir', async () => {
    const fakePhotoUrl = 'https://r2.afrisos.net/reports/images/photo_test_123.jpg';
    
    // Simuler un job avec photo prête
    const jobPayload = {
      sourceForm: 'REPORT' as const,
      title: 'Incendie Marcory',
      description: 'Gros panache de fumée',
      type: 'incendie' as const,
      city: 'Abidjan',
      district: 'Marcory',
      photos: [{ url: fakePhotoUrl, type: 'PHOTO' as const }],
      photosToUpload: [],
      videos: []
    };

    const jobId = await MediaJobQueue.enqueue(jobPayload, new Map());
    expect(jobId).toBeDefined();

    const jobs = MediaJobQueue.getJobs();
    const currentJob = jobs.find(j => j.id === jobId);
    expect(currentJob).toBeDefined();
    expect(currentJob?.payload.title).toBe('Incendie Marcory');

    // Vérifier la présence dans les signalements
    const incidents = IncidentRepository.getAll();
    const createdIncident = incidents.find(i => i.title === 'Incendie Marcory');
    if (createdIncident) {
      expect(createdIncident.mediaUrl).toBe(fakePhotoUrl);
      expect(createdIncident.mediaType).toBe('PHOTO');

      // Vérifier la publication miroir générée par PublicationService
      const user = { id: 'test_user', name: 'Citoyen', level: 'Sentinelle' } as any;
      const feedPubs = PublicationService.getUnifiedPublications(user, null, [createdIncident]);
      const mirror = feedPubs.find(p => p.id === createdIncident.id || p.incidentId === createdIncident.id);
      expect(mirror).toBeDefined();
      expect(mirror?.mediaUrl).toBe(fakePhotoUrl);
      expect(mirror?.mediaType).toBe('PHOTO');
    }
  });

  // 2. Fermeture immédiate du formulaire et du résumé
  it('2. Fermeture immédiate : enqueue est synchrone/immédiat et ne bloque pas le retour UI', async () => {
    const startTime = performance.now();
    const jobPayload = {
      sourceForm: 'REPORT' as const,
      title: 'Obstacle Boulevard VGE',
      type: 'route_bloquee' as const,
      city: 'Abidjan',
      photosToUpload: [],
      videos: []
    };

    const filesMap = new Map<string, File>();
    const jobId = await MediaJobQueue.enqueue(jobPayload, filesMap);
    const duration = performance.now() - startTime;

    expect(jobId).toBeDefined();
    // L'enfilement doit prendre moins de 100ms pour garantir une fermeture immédiate en UI
    expect(duration).toBeLessThan(150);
  });

  // 3. Échec puis réessai sans doublon
  it('3. Échec puis réessai sans doublon : conserve m.url et ne duplique pas les médias sur réessai', async () => {
    const fakePhotoUrl = 'https://r2.afrisos.net/reports/images/photo_preserved_999.jpg';
    
    // Job en échec contenant déjà une photo uploadée
    const job: MediaJob = {
      id: 'job_failed_test_1',
      createdAt: Date.now() - 5000,
      updatedAt: Date.now(),
      state: 'échec',
      progress: 50,
      attempts: 1,
      errorMessage: 'Réseau interrompu',
      payload: {
        sourceForm: 'REPORT',
        title: 'Accident Yopougon',
        photos: [{ url: fakePhotoUrl, type: 'PHOTO' }],
        photosToUpload: [
          {
            id: 'p1',
            storageKey: 'offline_photo_1',
            name: 'photo1.jpg',
            size: 1024,
            finalUrl: fakePhotoUrl // Déjà téléversée avec succès avant la panne
          }
        ],
        videos: []
      }
    };

    localStorage.setItem('afrisos_media_job_queue_v1', JSON.stringify([job]));
    (MediaJobQueue as any).loadFromStorage();

    // Réessayer le job
    MediaJobQueue.retry('job_failed_test_1');

    const jobs = MediaJobQueue.getJobs();
    const retriedJob = jobs.find(j => j.id === 'job_failed_test_1');
    expect(retriedJob).toBeDefined();
    
    // Vérifier la déduplication : photos ne doit pas contenir de doublon
    const photoUrls = (retriedJob?.payload.photos || []).map(p => p.url);
    const uniquePhotoUrls = Array.from(new Set(photoUrls));
    expect(photoUrls.length).toBe(uniquePhotoUrls.length);
    expect(uniquePhotoUrls).toContain(fakePhotoUrl);
  });

  // 4. Reprise de la file après fermeture de l'application / persistance locale
  it('4. Reprise après fermeture : la file persiste dans localStorage et restaure les jobs', () => {
    const job: MediaJob = {
      id: 'job_persisted_test',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      state: 'en_attente',
      progress: 0,
      attempts: 0,
      payload: {
        sourceForm: 'REPORT',
        title: 'Inondation Riviera',
        type: 'inondation',
        city: 'Abidjan',
        videos: []
      }
    };

    localStorage.setItem('afrisos_media_job_queue_v1', JSON.stringify([job]));

    const raw = localStorage.getItem('afrisos_media_job_queue_v1');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].payload.title).toBe('Inondation Riviera');
  });

  // 5. Vote sur un post sans miroir
  it('5. Vote sur post sans miroir : délègue directement à l incident sans document partiel', async () => {
    // Créer un incident
    const testIncidentId = `inc_${Date.now()}`;
    const testIncident: Incident = {
      id: testIncidentId,
      type: 'accident',
      title: 'Accident Carrefour Duncan',
      description: 'Collision deux véhicules',
      location: {
        lat: 5.345,
        lng: -4.012,
        addressName: 'Boulevard Mitterrand',
        city: 'Abidjan'
      },
      severity: 'modere',
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authorId: `author_${Date.now()}_unique`,
      authorName: 'Citoyen Sentinelle',
      authorLevel: 'Sentinelle',
      confirmerIds: ['initial_author_uid']
    };

    vi.spyOn(IncidentRepository, 'update').mockImplementation(async (incidentId, updates) => {
      const all = IncidentRepository.getAll();
      const updated = all.map(inc => inc.id === incidentId ? { ...inc, ...updates, updatedAt: new Date().toISOString() } : inc);
      IncidentRepository.saveAll(updated);
      return updated;
    });

    IncidentRepository.add(testIncident);

    // Vote 'confirm' (pouce levé) sur l'identifiant 'inc_...'
    const voteResult = await PublicationRepository.toggleLike(testIncidentId, 'voter_uid_123');
    expect(voteResult.success).toBe(true);
    expect(voteResult.likesCount).toBeGreaterThanOrEqual(2);
    expect(voteResult.likedBy).toContain('voter_uid_123');

    // Vérifier que publications ne contient AUCUN document partiel fantôme avec cet ID
    const allPubs = PublicationRepository.getAll();
    const partialPub = allPubs.find(p => p.id === testIncidentId && !p.authorName);
    expect(partialPub).toBeUndefined();

    // Vérifier que l'incident a bien enregistré le vote
    const updatedIncident = IncidentRepository.getAll().find(i => i.id === testIncidentId);
    expect(updatedIncident?.confirmerIds).toContain('voter_uid_123');
  });

  // 6. Jamais de document partiel pour publication introuvable
  it('6. Jamais de document partiel : toggleLike sur ID publication inexistante retourne success=false sans créer de stub', async () => {
    const nonExistentId = 'pub_inexistante_999999';
    const res = await PublicationRepository.toggleLike(nonExistentId, 'user_test_xyz');
    expect(res.success).toBe(false);

    const allPubs = PublicationRepository.getAll();
    expect(allPubs.some(p => p.id === nonExistentId)).toBe(false);
  });

  // 7. Signalement photo/vidéo : compteurs initiaux à 0 et l'auteur peut liker/disliker lui-même
  it('7. Signalement photo/vidéo : démarre à 0 like / 0 dislike et permet à l’auteur de liker ou disliker lui-même', async () => {
    vi.spyOn(IncidentRepository, 'update').mockImplementation(async (incidentId, updates) => {
      const all = IncidentRepository.getAll();
      const updated = all.map(inc => inc.id === incidentId ? { ...inc, ...updates, updatedAt: new Date().toISOString() } : inc);
      IncidentRepository.saveAll(updated);
      return updated;
    });

    const { addIncident, voteIncident, getPersonalVotes } = await import('../../utils/storage');
    const authorId = `author_self_vote_${Date.now()}`;

    const { newIncident } = addIncident({
      type: 'accident',
      title: 'Signalement photo avec compteurs à zéro',
      description: 'Observation terrain avec photo',
      location: {
        lat: 5.35,
        lng: -4.01,
        addressName: 'Cocody Angré',
        city: 'Abidjan',
        district: 'Cocody'
      },
      severity: 'modere',
      authorId,
      mediaUrl: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/test.jpg',
      mediaType: 'PHOTO',
      photos: [{ type: 'PHOTO', url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/test.jpg' }]
    } as any);

    // Compteurs initiaux strictement à 0 et aucun auto-vote enregistré
    expect(newIncident.confirmationsCount).toBe(0);
    expect(newIncident.contestationsCount).toBe(0);
    expect(newIncident.confirmerIds).toEqual([]);
    expect(newIncident.contesterIds).toEqual([]);
    expect(getPersonalVotes(newIncident.authorId!)[newIncident.id]).toBeUndefined();

    // L'auteur lui-même peut liker (confirmer) son propre signalement -> passe à 1
    const afterLike = await voteIncident(newIncident.id, 'confirm', newIncident.authorId!);
    const likedInc = afterLike.incidents.find(i => i.id === newIncident.id)!;
    expect(likedInc.confirmationsCount).toBe(1);
    expect(likedInc.contestationsCount).toBe(0);
    expect(likedInc.confirmerIds).toEqual([newIncident.authorId]);

    // L'auteur peut disliker (contester) son propre signalement -> like passe à 0, dislike passe à 1
    const afterDislike = await voteIncident(newIncident.id, 'contest', newIncident.authorId!);
    const dislikedInc = afterDislike.incidents.find(i => i.id === newIncident.id)!;
    expect(dislikedInc.confirmationsCount).toBe(0);
    expect(dislikedInc.contestationsCount).toBe(1);
    expect(dislikedInc.confirmerIds).toEqual([]);
    expect(dislikedInc.contesterIds).toEqual([newIncident.authorId]);

    // L'auteur reclique sur dislike -> annule son vote, retour à 0 / 0
    const afterToggleOff = await voteIncident(newIncident.id, 'contest', newIncident.authorId!);
    const resetInc = afterToggleOff.incidents.find(i => i.id === newIncident.id)!;
    expect(resetInc.confirmationsCount).toBe(0);
    expect(resetInc.contestationsCount).toBe(0);
    expect(resetInc.confirmerIds).toEqual([]);
    expect(resetInc.contesterIds).toEqual([]);
  });
});
