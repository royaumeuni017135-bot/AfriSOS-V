import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { MediaJobQueue } from '../MediaJobQueue';
import { Incident } from '../../types';

// Mock Firebase Auth
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onIdTokenChanged: () => () => {},
  onAuthStateChanged: () => () => {}
}));

// Mock Firebase doc & setDoc
vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: true,
  db: { __mockDb: true },
  auth: { currentUser: { uid: 'user_sentinel_test' } }
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn((_db, coll, id) => ({ path: `${coll}/${id}`, id })),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  getDoc: vi.fn(),
  deleteDoc: vi.fn(),
  onSnapshot: vi.fn(),
  getDocs: vi.fn()
}));

describe('Slow Connection & Stalled Firestore Write Simulation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should timeout and unblock when Firestore write hangs indefinitely on a 40 KB/s slow link', async () => {
    const { setDoc } = await import('firebase/firestore');

    // Simulate stalled Firestore write (never resolves on degraded 40 KB/s link)
    (setDoc as any).mockImplementation(() => new Promise(() => {
      // Hangs indefinitely without rejecting or resolving (typical Firestore WebChannel reconnect loop)
    }));

    const mockIncident: Incident = {
      id: 'inc_slow_network_123',
      title: 'Accident Carrefour Anono',
      description: 'Accident deux véhicules au carrefour Anono',
      type: 'accident',
      severity: 'eleve',
      location: {
        lat: 5.345,
        lng: -3.987,
        addressName: 'Carrefour Anono, Cocody',
        city: 'Abidjan',
        district: 'Cocody'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7200000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_sentinel_test',
      authorName: 'Sentinelle Citoyenne',
      authorLevel: 'Sentinelle'
    };

    // Save locally first
    IncidentRepository.saveAll([mockIncident]);

    // Call sync with a 100ms test timeout (to test the timeout race mechanism)
    const result = await IncidentRepository.syncToFirestoreWithTimeout(mockIncident, 100);

    // Verify it timed out cleanly without throwing
    expect(result.timedOut).toBe(true);
    expect(result.synced).toBe(false);

    // Verify incident was automatically enqueued in PENDING_SYNC_KEY
    const pendingRaw = localStorage.getItem('afrisos_pending_incidents_sync_v1');
    expect(pendingRaw).not.toBeNull();
    const pendingList: Incident[] = JSON.parse(pendingRaw!);
    expect(pendingList.some(i => i.id === 'inc_slow_network_123')).toBe(true);
  });

  it('should resolve immediately when Firestore write succeeds within timeout', async () => {
    const { setDoc } = await import('firebase/firestore');

    // Simulate fast ACK from Firestore
    (setDoc as any).mockResolvedValueOnce(undefined);

    const mockIncident: Incident = {
      id: 'inc_fast_network_456',
      title: 'Voie inondée Riviera Palmeraie',
      description: 'Importante montée des eaux sur la voie principale',
      type: 'inondation',
      severity: 'modere',
      location: {
        lat: 5.361,
        lng: -3.972,
        addressName: 'Riviera Palmeraie',
        city: 'Abidjan',
        district: 'Cocody'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7200000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_sentinel_test',
      authorName: 'Sentinelle Citoyenne',
      authorLevel: 'Sentinelle'
    };

    const result = await IncidentRepository.syncToFirestoreWithTimeout(mockIncident, 2000);

    expect(result.synced).toBe(true);
    expect(result.timedOut).toBe(false);
  });

  it('should persist photo jobs in MediaJobQueue so closing the window does not lose submission', async () => {
    const photoFile = new File(['fake-photo-data'], 'terrain.jpg', { type: 'image/jpeg' });
    const filesMap = new Map<string, File>();
    filesMap.set('photo_key_1', photoFile);

    const jobId = await MediaJobQueue.enqueue({
      sourceForm: 'REPORT',
      type: 'accident',
      title: 'Accident Boulevard VGE',
      location: {
        lat: 5.312,
        lng: -3.992,
        addressName: 'Boulevard VGE',
        city: 'Abidjan',
        district: 'Marcory'
      },
      severity: 'eleve',
      photosToUpload: [{
        id: 'photo_1',
        storageKey: 'photo_key_1',
        name: 'terrain.jpg',
        size: photoFile.size
      }],
      videos: []
    }, filesMap);

    expect(jobId).toBeDefined();

    // Verify job is stored in queue
    const queuedJob = MediaJobQueue.getJob(jobId);
    expect(queuedJob).toBeDefined();
    expect(queuedJob?.payload.title).toBe('Accident Boulevard VGE');
    expect(queuedJob?.payload.photosToUpload?.length).toBe(1);

    // Verify localStorage has persisted the job
    const storedRaw = localStorage.getItem('afrisos_media_job_queue_v1');
    expect(storedRaw).not.toBeNull();
    expect(storedRaw).toContain('Accident Boulevard VGE');
  });
});
