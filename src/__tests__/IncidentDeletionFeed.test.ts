/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PublicationService } from '../services/PublicationService';
import { IncidentRepository } from '../repositories/IncidentRepository';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { Incident } from '../types';

let onSnapshotCallback: ((snap: any) => void) | null = null;

const { mockAuth, mockDeleteDoc, mockDoc } = vi.hoisted(() => ({
  mockAuth: {
    currentUser: {
      uid: 'author-user-123',
      email: 'citoyen.auteur@afrisos.org'
    },
    onIdTokenChanged: vi.fn(),
    onAuthStateChanged: vi.fn()
  },
  mockDeleteDoc: vi.fn(),
  mockDoc: vi.fn((_db: any, col: string, id: string) => ({ path: `${col}/${id}`, id }))
}));

vi.mock('../config/firebase', () => ({
  db: { __mockDb: true },
  get auth() {
    return mockAuth;
  }
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    collection: vi.fn((_db: any, name: string) => ({ path: name })),
    // Requête limitée (allègement du fil) : simulée sans changement de comportement
    query: vi.fn((col: any) => col),
    orderBy: vi.fn(),
    limit: vi.fn(),
    // Un signalement retiré du snapshot est considéré supprimé seulement s'il n'existe plus dans Firestore
    getDoc: vi.fn(async () => ({ exists: () => false })),
    doc: (...args: any[]) => mockDoc(...(args as [any, string, string])),
    deleteDoc: (...args: any[]) => mockDeleteDoc(...args),
    onSnapshot: vi.fn((_col: any, cb: (snap: any) => void) => {
      onSnapshotCallback = cb;
      return () => {
        onSnapshotCallback = null;
      };
    })
  };
});

describe('Suppression des signalements citoyens du fil (IncidentRepository & PublicationService)', () => {
  const incidentAuthorId = 'author-user-123';
  const otherUserId = 'stranger-user-456';
  const founderEmail = 'jhs.kmj7@gmail.com';
  const founderUserId = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';

  const sampleIncident: Incident = {
    id: 'inc_1700000000000',
    title: 'Inondation Boulevard Mitterrand',
    description: 'Montée des eaux importante devant le carrefour',
    type: 'inondation',
    severity: 'eleve',
    location: {
      lat: 5.35,
      lng: -3.98,
      addressName: 'Boulevard Mitterrand',
      city: 'Abidjan',
      district: 'Cocody'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'ACTIVE',
    confidenceStatus: 'confirme',
    authorId: incidentAuthorId,
    authorName: 'Veilleur-123',
    authorLevel: 'Nouveau',
    confirmationsCount: 2,
    contestationsCount: 0
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuth.currentUser = {
      uid: incidentAuthorId,
      email: 'citoyen.auteur@afrisos.org'
    };
    mockDeleteDoc.mockResolvedValue(undefined);
    IncidentRepository.resetFirestoreSyncForTests();
    // Sauvegarder l'incident initial
    IncidentRepository.saveAll([sampleIncident]);
    PublicationRepository.saveAll([]);
  });

  it('1. auteur supprime son signalement → succès et retrait de la liste', async () => {
    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      incidentAuthorId,
      'citoyen.auteur@afrisos.org'
    );

    expect(res.success).toBe(true);
    expect(mockDeleteDoc).toHaveBeenCalledTimes(1);

    // Vérifier le retrait de la liste locale
    const remaining = IncidentRepository.getAll();
    expect(remaining.some(i => i.id === sampleIncident.id)).toBe(false);
  });

  it('2. un autre utilisateur tente de supprimer → « Suppression refusée »', async () => {
    mockAuth.currentUser = {
      uid: otherUserId,
      email: 'inconnu@afrisos.org'
    };

    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      otherUserId,
      'inconnu@afrisos.org'
    );

    expect(res.success).toBe(false);
    expect(res.error).toBe('Suppression refusée');
    expect(mockDeleteDoc).not.toHaveBeenCalled();

    // L'incident doit rester présent
    const remaining = IncidentRepository.getAll();
    expect(remaining.some(i => i.id === sampleIncident.id)).toBe(true);
  });

  it('3. fondateur supprime le signalement → succès', async () => {
    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      founderUserId,
      founderEmail
    );

    expect(res.success).toBe(true);
    expect(mockDeleteDoc).toHaveBeenCalledTimes(1);

    const remaining = IncidentRepository.getAll();
    expect(remaining.some(i => i.id === sampleIncident.id)).toBe(false);
  });

  it('4. identifiant inconnu → « Publication introuvable. »', async () => {
    const res = await PublicationService.deletePublication(
      'inc_non_existant_999',
      incidentAuthorId,
      'citoyen.auteur@afrisos.org'
    );

    expect(res.success).toBe(false);
    expect(res.error).toBe('Publication introuvable.');
    expect(mockDeleteDoc).not.toHaveBeenCalled();
  });

  it('5. échec Firestore → signalement reste présent et erreur explicite renvoyée', async () => {
    mockDeleteDoc.mockRejectedValueOnce(new Error('Permission denied'));

    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      incidentAuthorId,
      'citoyen.auteur@afrisos.org'
    );

    expect(res.success).toBe(false);
    expect(res.error).toBe('Suppression refusée');

    // Le signalement reste toujours affiché dans le cache local
    const remaining = IncidentRepository.getAll();
    expect(remaining.some(i => i.id === sampleIncident.id)).toBe(true);
  });

  it('6. après la suppression, une mise à jour Firestore simulée ne remet pas le signalement dans la liste (anti-résurrection)', async () => {
    // Écouter Firestore
    IncidentRepository.initFirestoreSync();
    expect(onSnapshotCallback).toBeDefined();

    // L'auteur supprime son signalement avec succès
    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      incidentAuthorId,
      'citoyen.auteur@afrisos.org'
    );
    expect(res.success).toBe(true);
    expect(IncidentRepository.getAll().some(i => i.id === sampleIncident.id)).toBe(false);

    // Simulation d'une mise à jour Firestore (par ex. un snapshot qui contenait encore l'ancien document avant réplication)
    const mockSnapshotWithOldIncident = {
      empty: false,
      forEach: (cb: (doc: any) => void) => {
        cb({
          id: sampleIncident.id,
          data: () => sampleIncident
        });
      }
    };

    onSnapshotCallback!(mockSnapshotWithOldIncident);

    // Le signalement ne doit PAS ressusciter dans la liste des incidents
    const currentList = IncidentRepository.getAll();
    expect(currentList.some(i => i.id === sampleIncident.id)).toBe(false);
  });

  it('7. si une publication est liée à ce signalement, elle est également supprimée', async () => {
    // Ajouter une publication liée
    const linkedPublication: any = {
      id: 'pub_linked_123',
      authorId: incidentAuthorId,
      authorName: 'Veilleur-123',
      content: 'Partage de signalement',
      caption: 'Partage de signalement',
      mediaType: 'none',
      visibility: 'public',
      reportCount: 0,
      createdAt: new Date().toISOString(),
      status: 'active' as const,
      incidentId: sampleIncident.id,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0
    };
    PublicationRepository.saveAll([linkedPublication]);

    expect(PublicationRepository.getAll().some(p => p.id === 'pub_linked_123')).toBe(true);

    const res = await PublicationService.deletePublication(
      sampleIncident.id,
      incidentAuthorId,
      'citoyen.auteur@afrisos.org'
    );

    expect(res.success).toBe(true);
    // Vérifier que le signalement ET la publication liée ont été supprimés
    expect(IncidentRepository.getAll().some(i => i.id === sampleIncident.id)).toBe(false);
    expect(PublicationRepository.getAll().some(p => p.id === 'pub_linked_123')).toBe(false);
  });
});
