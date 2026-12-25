/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { IncidentRepository } from '../repositories/IncidentRepository';
import { PublicationsView } from '../components/Views/PublicationsView';
import { InboxView } from '../components/Views/InboxView';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { Incident, SentinelleUser, CityPreset } from '../types';

let onSnapshotCallback: ((snap: any) => void) | null = null;

const { mockAuth, mockDeleteDoc, mockDoc } = vi.hoisted(() => ({
  mockAuth: {
    currentUser: {
      uid: 'author_user_789',
      email: 'author@afrisos.org'
    },
    onIdTokenChanged: vi.fn(() => () => {}),
    onAuthStateChanged: vi.fn(() => () => {})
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

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isGuest: false,
    firebaseUser: { uid: 'author_user_789', email: 'author@afrisos.org' },
    user: {
      id: 'author_user_789',
      name: 'Testeur Citoyen',
      publicPseudo: 'Sentinelle-Test',
      role: 'citizen',
      level: 'Sentinelle',
      avatar: '/icons/icon-192.png'
    },
    triggerAuthRequiredModal: vi.fn()
  })
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true }),
  useFeatureBlocked: () => false,
  useModuleRegistry: () => ({
    modules: [],
    categories: [],
    isModuleVisible: () => true,
    isModuleCitizenVisible: () => true,
    getModuleStatus: () => 'ACTIVE'
  })
}));

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

const mockUser: SentinelleUser = {
  id: 'author_user_789',
  name: 'Testeur Citoyen',
  email: 'author@afrisos.org',
  role: 'USER',
  level: 'Sentinelle',
  badgeTitle: '🛡 SENTINELLE ACTIVE',
  points: 100,
  trustScore: 85,
  totalReports: 5,
  totalConfirmations: 2,
  usefulIncidentsCount: 5,
  isOfficialNeighborhoodSentinelle: false,
  badges: [],
  city: 'Abidjan',
  district: 'Cocody',
  avatar: '/icons/icon-192.png'
};

describe('A & B — Resilience Signalements Supprimés & Focus Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuth.currentUser = {
      uid: 'author_user_789',
      email: 'author@afrisos.org'
    };
    IncidentRepository.resetFirestoreSyncForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('(a) un signalement absent du snapshot et ni en attente ni récent est retiré du cache local et de la liste', () => {
    // Incident plus ancien (> 2 min), autre auteur, absent du snapshot Firestore
    const oldIncident: Incident = {
      id: 'inc_old_other_1',
      title: 'Vieux Signalement Étranger',
      description: 'Incident créé par un tiers il y a plus de 10 minutes',
      type: 'accident',
      severity: 'eleve',
      location: { lat: 5.35, lng: -3.98, addressName: 'Zone 4', city: 'Abidjan', district: 'Marcory' },
      createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'other_user_999',
      authorName: 'Tiers'
    };

    // Incident présent dans Firestore
    const snapshotIncident: Incident = {
      id: 'inc_firestore_server_1',
      title: 'Incident Serveur Actif',
      description: 'Incident bien présent sur Firestore',
      type: 'inondation',
      severity: 'critique',
      location: { lat: 5.35, lng: -3.98, addressName: 'Cocody', city: 'Abidjan', district: 'Cocody' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'other_user_999',
      authorName: 'Tiers'
    };

    // Enregistrer l'ancien incident dans le cache local initial
    IncidentRepository.saveAll([oldIncident]);
    expect(IncidentRepository.getAll().map(i => i.id)).toContain('inc_old_other_1');

    // Démarrer la synchro Firestore
    IncidentRepository.initFirestoreSync();

    // Simuler le snapshot Firestore ne contenant que inc_firestore_server_1
    const mockSnapshot = {
      empty: false,
      metadata: { fromCache: false },
      docs: [
        {
          id: 'inc_firestore_server_1',
          data: () => snapshotIncident
        }
      ],
      forEach: function(cb: any) { this.docs.forEach(cb); },
      docChanges: () => []
    };

    act(() => {
      onSnapshotCallback!(mockSnapshot);
    });

    const currentIncidents = IncidentRepository.getAll();
    const currentIds = currentIncidents.map(i => i.id);

    // inc_old_other_1 doit avoir été retiré du cache local et de la liste
    expect(currentIds).not.toContain('inc_old_other_1');
    expect(currentIds).toContain('inc_firestore_server_1');
  });

  it('(b) un signalement en attente de synchronisation (PENDING_SYNC_KEY) reste conserve', () => {
    const pendingIncident: Incident = {
      id: 'inc_pending_local_1',
      title: 'Signalement En Attente Réseau',
      description: 'Enregistré hors-ligne, en attente de sync',
      type: 'route_bloquee',
      severity: 'modere',
      location: { lat: 5.35, lng: -3.98, addressName: 'Riviéra 2', city: 'Abidjan', district: 'Cocody' },
      createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'author_user_789',
      authorName: 'Moi'
    };

    // Placer dans la file PENDING_SYNC_KEY
    localStorage.setItem('afrisos_pending_incidents_sync_v1', JSON.stringify([pendingIncident]));
    IncidentRepository.saveAll([pendingIncident]);

    IncidentRepository.initFirestoreSync();

    // Snapshot Firestore vide (serveur n'a pas encore reçu le pending)
    const mockSnapshot = {
      empty: true,
      metadata: { fromCache: false },
      docs: [],
      forEach: function(_cb: any) {},
      docChanges: () => []
    };

    act(() => {
      onSnapshotCallback!(mockSnapshot);
    });

    const currentIncidents = IncidentRepository.getAll();
    expect(currentIncidents.map(i => i.id)).toContain('inc_pending_local_1');
  });

  it('(c) un signalement récent (< 2 min) de l\'auteur connecté reste conserve', () => {
    const recentAuthorIncident: Incident = {
      id: 'inc_recent_author_1',
      title: 'Signalement Récent Auteur',
      description: 'Créé il y a 30 secondes par moi-même',
      type: 'danger',
      severity: 'eleve',
      location: { lat: 5.35, lng: -3.98, addressName: 'Plateau', city: 'Abidjan', district: 'Plateau' },
      createdAt: new Date(Date.now() - 30 * 1000).toISOString(), // 30s
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'author_user_789',
      authorName: 'Testeur Citoyen'
    };

    IncidentRepository.saveAll([recentAuthorIncident]);
    IncidentRepository.initFirestoreSync();

    // Snapshot Firestore vide
    const mockSnapshot = {
      empty: true,
      metadata: { fromCache: false },
      docs: [],
      forEach: function(_cb: any) {},
      docChanges: () => []
    };

    act(() => {
      onSnapshotCallback!(mockSnapshot);
    });

    const currentIncidents = IncidentRepository.getAll();
    expect(currentIncidents.map(i => i.id)).toContain('inc_recent_author_1');
  });

  it('(d) snapshot vide → seulement les signalements en attente, récents ou démo', () => {
    const oldNonAuthorIncident: Incident = {
      id: 'inc_old_to_purge',
      title: 'Ancien Signalement À Purger',
      description: 'Signalement obsolète',
      type: 'accident',
      severity: 'faible',
      location: { lat: 5.35, lng: -3.98, addressName: 'Cocody', city: 'Abidjan', district: 'Cocody' },
      createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'other_author',
      authorName: 'Autre'
    };

    const pendingIncident: Incident = {
      id: 'inc_pending_keep',
      title: 'Pending Keep',
      description: 'En attente',
      type: 'inondation',
      severity: 'eleve',
      location: { lat: 5.35, lng: -3.98, addressName: 'Cocody', city: 'Abidjan', district: 'Cocody' },
      createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'author_user_789',
      authorName: 'Moi'
    };

    localStorage.setItem('afrisos_pending_incidents_sync_v1', JSON.stringify([pendingIncident]));
    IncidentRepository.saveAll([oldNonAuthorIncident, pendingIncident]);

    IncidentRepository.initFirestoreSync();

    const mockSnapshot = {
      empty: true,
      metadata: { fromCache: false },
      docs: [],
      forEach: function(_cb: any) {},
      docChanges: () => []
    };

    act(() => {
      onSnapshotCallback!(mockSnapshot);
    });

    const resultIds = IncidentRepository.getAll().map(i => i.id);
    expect(resultIds).toContain('inc_pending_keep');
    expect(resultIds).not.toContain('inc_old_to_purge');
  });

  it('(e) clic sur notification dans InboxView avec targetId → appelle onNavigate("publication", { targetId })', () => {
    const onNavigate = vi.fn();
    const notifItem: any = {
      id: 'notif_like_1',
      title: 'Information sur votre signalement',
      message: 'Quelqu\'un a aimé votre publication',
      type: 'community',
      severity: 'faible',
      read: false,
      timeAgo: 'À l\'instant',
      createdAt: new Date().toISOString(),
      metadata: {
        targetId: 'pub_target_99',
        isAuthorReactionNotification: true
      }
    };

    NotificationRepository.saveAll([notifItem]);

    render(
      <InboxView
        selectedCity={mockCity}
        onBack={vi.fn()}
        onNavigate={onNavigate}
      />
    );

    // Simuler le clic sur la notification dans la liste
    const notifTitle = screen.getByText('Information sur votre signalement');
    fireEvent.click(notifTitle.closest('div[class*="flex items-start"]')!);

    expect(onNavigate).toHaveBeenCalledWith('publication', expect.objectContaining({
      targetId: 'pub_target_99'
    }));
  });

  it('(f) notification Personnes disparues → ouvre directement le module avec l’identifiant de la fiche', () => {
    const onNavigate = vi.fn();
    const notifItem: any = {
      id: 'notif_missing_1',
      title: 'Avis de recherche dans ta commune',
      message: 'Une personne est recherchée à Abidjan.',
      type: 'missing_person',
      severity: 'faible',
      read: false,
      timeAgo: 'À l’instant',
      createdAt: new Date().toISOString(),
      metadata: { view: 'missing_persons', missingId: 'missing_123' }
    };
    NotificationRepository.saveAll([notifItem]);
    render(<InboxView selectedCity={mockCity} onBack={vi.fn()} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByText('Avis de recherche dans ta commune').closest('div[class*="flex items-start"]')!);
    fireEvent.click(screen.getByTestId('notif-open-context'));
    expect(onNavigate).toHaveBeenCalledWith('missing-persons', { missingId: 'missing_123' });
  });

  it('(f) contenu introuvable → PublicationsView affiche le message "Ce contenu n\'existe plus ou n\'est plus visible" et ne plante pas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    const onClearFocused = vi.fn();

    render(
      <PublicationsView
        user={mockUser}
        selectedCity={mockCity}
        incidents={[]}
        alerts={[]}
        focusedPublicationId="pub_missing_404"
        onClearFocusedPublicationId={onClearFocused}
        onBack={vi.fn()}
      />
    );

    // Avancer le temps pour passer les 5 secondes de tentatives de défilement (17 * 300ms = 5100ms)
    await act(async () => {
      vi.advanceTimersByTime(5500);
    });

    await waitFor(() => {
      expect(screen.getByText("Ce contenu n'existe plus ou n'est plus visible")).toBeTruthy();
    });

    expect(onClearFocused).toHaveBeenCalled();
  });

  it('(g) filtre actif masquant la carte → réinitialise le filtre et met en évidence la carte', async () => {
    const sampleIncident: Incident = {
      id: 'inc_target_filter_test',
      title: 'Feu de brousse à Yopougon',
      description: 'Fumée dense observée près de l autoroute',
      type: 'incendie',
      severity: 'critique',
      location: { lat: 5.33, lng: -4.02, addressName: 'Yopougon', city: 'Abidjan', district: 'Yopougon' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE',
      confidenceStatus: 'confirme',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorLevel: 'Sentinelle',
      authorId: 'author_user_789',
      authorName: 'Veilleur'
    };

    const onClearFocused = vi.fn();

    render(
      <PublicationsView
        user={mockUser}
        selectedCity={mockCity}
        incidents={[sampleIncident]}
        alerts={[]}
        focusedPublicationId="inc_target_filter_test"
        onClearFocusedPublicationId={onClearFocused}
        initialFilter="VIDEOS" // Filtre initial masquant normalement un incident sans vidéo
        onBack={vi.fn()}
      />
    );

    await waitFor(() => {
      const cardEl = document.getElementById('pub-card-inc_target_filter_test');
      expect(cardEl).toBeTruthy();
    });
  });
});
