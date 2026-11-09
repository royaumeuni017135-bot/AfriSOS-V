import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PublicationsView } from '../components/Views/PublicationsView';
import { HomeView } from '../components/Views/HomeView';
import { ReportView } from '../components/Views/ReportView';
import { VoteButtons } from '../components/VoteButtons';
import { CommentsBottomSheet } from '../components/publications/CommentsBottomSheet';
import { PublicationService } from '../services/PublicationService';
import { MediaJobQueue } from '../services/MediaJobQueue';
import * as storage from '../utils/storage';
import { auth } from '../config/firebase';
import { UNVERIFIED_EMAIL_BLOCKED_EVENT } from '../utils/emailVerificationGuard';
import { CitizenPublication, Incident, SentinelleUser, CityPreset } from '../types';

const mockTriggerAuthRequiredModal = vi.fn();

const mockAuthState: {
  user: any;
  firebaseUser: any;
  isGuest: boolean;
  isAuthenticated: boolean;
  triggerAuthRequiredModal: typeof mockTriggerAuthRequiredModal;
  systemConfig: any;
} = {
  user: {
    id: 'user_123',
    name: 'Citoyen Test',
    email: 'citoyen@afrisos.ci',
    role: 'USER',
    level: 'Citoyen',
    points: 100,
    trustScore: 90
  },
  firebaseUser: null,
  isGuest: false,
  isAuthenticated: true,
  triggerAuthRequiredModal: mockTriggerAuthRequiredModal,
  systemConfig: {
    googleLoginEnabled: true,
    appleLoginEnabled: true,
    emailLoginEnabled: true,
    phoneLoginEnabled: false,
    signupEnabled: true,
    maintenanceMode: false
  }
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleOperationalForCitizen: () => true,
    isModuleVisible: () => true,
    getModuleStatus: () => 'ACTIVE',
    isModuleCitizenVisible: () => true,
    getModule: () => ({ isCitizenVisible: true }),
    getParentModule: () => undefined,
    isSuperFounder: false
  }),
  useSubFeature: () => ({ visible: true, active: true, operational: true, status: 'ACTIVE' })
}));

vi.mock('../config/founder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../config/founder')>();
  return {
    ...actual,
    isFounderAuthor: () => false,
    isSupremeFounder: () => false
  };
});

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    collection: () => ({}),
    query: () => ({}),
    where: () => ({}),
    orderBy: () => ({}),
    limit: () => ({}),
    onSnapshot: () => () => {},
    doc: () => ({}),
    getDoc: vi.fn(),
    getDocs: vi.fn().mockResolvedValue({ docs: [] }),
    setDoc: vi.fn(),
    updateDoc: vi.fn(),
    deleteDoc: vi.fn()
  };
});

const testCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  lat: 5.348,
  lng: -4.027,
  zoom: 12,
  districts: ['Cocody', 'Plateau']
};

const testUser = {
  id: 'user_123',
  name: 'Citoyen Test',
  email: 'citoyen@afrisos.ci',
  points: 100,
  level: 'Sentinelle',
  trustScore: 90,
  role: 'USER'
} as unknown as SentinelleUser;

const samplePub: CitizenPublication = {
  id: 'pub_test_1',
  authorId: 'other_author_1',
  authorName: 'Auteur Pub',
  authorPseudo: 'AuteurPub',
  caption: 'Publication citoyenne de test',
  title: 'Titre publication test',
  mediaType: 'PHOTO',
  mediaUrl: 'https://example.com/photo.jpg',
  createdAt: new Date().toISOString(),
  location: {
    city: 'Abidjan',
    district: 'Cocody',
    zone: 'Abidjan',
    addressName: 'Cocody, Abidjan',
    lat: 5.348,
    lng: -4.027,
    latitude: 5.348,
    longitude: -4.027,
    isGpsConfirmed: true
  },
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  reportCount: 0,
  reportedBy: [],
  likesCount: 10,
  likedBy: [],
  dislikesCount: 2,
  dislikedBy: [],
  commentsCount: 0,
  comments: []
};

const sampleIncident = {
  id: 'inc_test_1',
  authorId: 'other_author_2',
  authorName: 'Auteur Incident',
  authorLevel: 'Sentinelle',
  title: 'Incident routier test',
  description: 'Route bloquée à Cocody',
  type: 'accident',
  severity: 'modere',
  location: {
    lat: 5.348,
    lng: -4.027,
    city: 'Abidjan',
    district: 'Cocody',
    addressName: 'Cocody Riviera'
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
  confirmationsCount: 7,
  confirmerIds: [],
  contestationsCount: 3,
  contesterIds: [],
  status: 'ACTIVE'
} as unknown as Incident;

const derivedIncidentPub: CitizenPublication = {
  ...samplePub,
  id: 'inc_test_1',
  incidentId: 'inc_test_1',
  emergencyEventId: 'inc_test_1',
  isDerivedFromIncident: true,
  caption: 'Incident routier test',
  likesCount: 7,
  likedBy: [],
  dislikesCount: 3,
  dislikedBy: [],
  confirmationsCount: 7,
  contestationsCount: 3
};

describe('UnverifiedEmailActionsGuard — Contrôle e-mail non vérifié et annulation optimiste', () => {
  let blockedEventsCount = 0;
  const handleBlockedEvent = () => {
    blockedEventsCount += 1;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTriggerAuthRequiredModal.mockReset();
    blockedEventsCount = 0;
    window.addEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, handleBlockedEvent);
    localStorage.clear();

    (auth as any).currentUser = null;
    mockAuthState.user = { ...testUser };
    mockAuthState.firebaseUser = null;
    mockAuthState.isGuest = false;
    mockAuthState.isAuthenticated = true;

    vi.spyOn(PublicationService, 'toggleLike').mockResolvedValue({
      success: true,
      isLiked: true,
      likesCount: 11,
      likedBy: ['user_123'],
      dislikesCount: 2,
      dislikedBy: []
    });
    vi.spyOn(PublicationService, 'toggleDislike').mockResolvedValue({
      success: true,
      isDisliked: true,
      likesCount: 10,
      likedBy: [],
      dislikesCount: 3,
      dislikedBy: ['user_123']
    });
    vi.spyOn(PublicationService, 'addComment').mockResolvedValue({
      success: true,
      comment: {
        id: 'cmt_1',
        authorId: 'user_123',
        authorName: 'Citoyen Test',
        content: 'Bonjour',
        createdAt: new Date().toISOString()
      }
    });
    vi.spyOn(PublicationService, 'reportPublication').mockResolvedValue({
      success: true
    });
    vi.spyOn(PublicationService, 'createPublication').mockResolvedValue({
      success: true
    } as any);
    vi.spyOn(PublicationService, 'getUnifiedPublications').mockReturnValue([
      { ...samplePub },
      { ...derivedIncidentPub }
    ]);
    vi.spyOn(PublicationService, 'getSavedPublicationIds').mockReturnValue([]);
    vi.spyOn(storage, 'voteIncident').mockResolvedValue({
      pointsEarned: 5,
      incidents: [sampleIncident]
    });
  });

  afterEach(() => {
    window.removeEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, handleBlockedEvent);
    (auth as any).currentUser = null;
  });

  it("1. Compte e-mail non vérifié (emailVerified = false) : clic sur J'aime et Contester (publication ET signalement) déclenche le bandeau, aucun appel service, compteurs et états inchangés", () => {
    const unverifiedFbUser = {
      uid: 'user_123',
      email: 'citoyen@afrisos.ci',
      emailVerified: false,
      providerData: [{ providerId: 'password', email: 'citoyen@afrisos.ci' }]
    };
    (auth as any).currentUser = unverifiedFbUser;
    mockAuthState.firebaseUser = unverifiedFbUser;

    render(
      <PublicationsView
        user={testUser}
        selectedCity={testCity}
        incidents={[sampleIncident]}
        alerts={[]}
        onBack={() => {}}
      />
    );

    const pubLikeBtn = screen.getByTestId('vote-like-btn-pub_test_1');
    const pubDislikeBtn = screen.getByTestId('vote-dislike-btn-pub_test_1');
    const incLikeBtn = screen.getByTestId('vote-like-btn-inc_test_1');
    const incDislikeBtn = screen.getByTestId('vote-dislike-btn-inc_test_1');

    expect(screen.getByTestId('like-count-pub_test_1').textContent).toBe('10');
    expect(screen.getByTestId('dislike-count-pub_test_1').textContent).toBe('2');
    expect(screen.getByTestId('like-count-inc_test_1').textContent).toBe('7');
    expect(screen.getByTestId('dislike-count-inc_test_1').textContent).toBe('3');

    // Clic J'aime sur publication
    fireEvent.click(pubLikeBtn);
    expect(blockedEventsCount).toBe(1);
    expect(PublicationService.toggleLike).not.toHaveBeenCalled();
    expect(screen.getByTestId('like-count-pub_test_1').textContent).toBe('10');
    expect(pubLikeBtn.getAttribute('aria-pressed')).toBe('false');

    // Clic Contester sur publication
    fireEvent.click(pubDislikeBtn);
    expect(blockedEventsCount).toBe(2);
    expect(PublicationService.toggleDislike).not.toHaveBeenCalled();
    expect(screen.getByTestId('dislike-count-pub_test_1').textContent).toBe('2');
    expect(pubDislikeBtn.getAttribute('aria-pressed')).toBe('false');

    // Clic Confirmer (J'aime) sur signalement
    fireEvent.click(incLikeBtn);
    expect(blockedEventsCount).toBe(3);
    expect(storage.voteIncident).not.toHaveBeenCalled();
    expect(screen.getByTestId('like-count-inc_test_1').textContent).toBe('7');
    expect(incLikeBtn.getAttribute('aria-pressed')).toBe('false');

    // Clic Contester sur signalement
    fireEvent.click(incDislikeBtn);
    expect(blockedEventsCount).toBe(4);
    expect(storage.voteIncident).not.toHaveBeenCalled();
    expect(screen.getByTestId('dislike-count-inc_test_1').textContent).toBe('3');
    expect(incDislikeBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('2. Même compte non vérifié : clic sur publier (envoi rapide), signaler, commenter -> bloqué, aucun appel au service', () => {
    const unverifiedFbUser = {
      uid: 'user_123',
      email: 'citoyen@afrisos.ci',
      emailVerified: false,
      providerData: [{ providerId: 'password', email: 'citoyen@afrisos.ci' }]
    };
    (auth as any).currentUser = unverifiedFbUser;
    mockAuthState.firebaseUser = unverifiedFbUser;

    vi.spyOn(MediaJobQueue, 'enqueue').mockResolvedValue('job_1');

    // A) Commenter via CommentsBottomSheet
    const { unmount: unmountComments } = render(
      <CommentsBottomSheet
        isOpen={true}
        onClose={() => {}}
        publication={samplePub}
      />
    );

    const commentInput = screen.getByPlaceholderText(/Ajouter une observation citoyenne/i);
    fireEvent.change(commentInput, { target: { value: 'Mon commentaire test' } });
    const commentForm = commentInput.closest('form')!;
    fireEvent.submit(commentForm);

    expect(blockedEventsCount).toBe(1);
    expect(PublicationService.addComment).not.toHaveBeenCalled();
    unmountComments();

    // B) Signaler une publication (menu ⋯ -> Signaler ce contenu dans PublicationsView)
    const { unmount: unmountPubs } = render(
      <PublicationsView
        user={testUser}
        selectedCity={testCity}
        incidents={[]}
        alerts={[]}
        onBack={() => {}}
      />
    );

    const moreBtn = screen.getByTestId('feed-more-btn-pub_test_1');
    fireEvent.click(moreBtn);
    const reportMenuBtn = screen.getByText(/Signaler ce contenu/i);
    fireEvent.click(reportMenuBtn);

    expect(blockedEventsCount).toBe(2);
    expect(PublicationService.reportPublication).not.toHaveBeenCalled();
    unmountPubs();

    // C) Publier / Signaler (envoi rapide via ReportView)
    render(
      <ReportView
        selectedCity={testCity}
        onReportSuccess={() => {}}
        onClose={() => {}}
        initialDescription="Observation terrain importante à Cocody"
        initialDraft={{
          type: 'accident',
          severity: 'modere',
          district: 'Cocody',
          addressName: 'Riviera 2',
          description: 'Observation terrain importante à Cocody',
          latitude: 5.348,
          longitude: -4.027
        } as any}
      />
    );

    const publishBtn = screen.getByRole('button', { name: /Publier/i });
    fireEvent.click(publishBtn);

    expect(blockedEventsCount).toBe(3);
    expect(MediaJobQueue.enqueue).not.toHaveBeenCalled();
    expect(PublicationService.createPublication).not.toHaveBeenCalled();
  });

  it("3. Compte e-mail vérifié (emailVerified = true) -> J'aime accepté normalement", async () => {
    const verifiedFbUser = {
      uid: 'user_123',
      email: 'citoyen@afrisos.ci',
      emailVerified: true,
      providerData: [{ providerId: 'password', email: 'citoyen@afrisos.ci' }]
    };
    (auth as any).currentUser = verifiedFbUser;
    mockAuthState.firebaseUser = verifiedFbUser;

    render(
      <PublicationsView
        user={testUser}
        selectedCity={testCity}
        incidents={[]}
        alerts={[]}
        onBack={() => {}}
      />
    );

    const pubLikeBtn = screen.getByTestId('vote-like-btn-pub_test_1');
    fireEvent.click(pubLikeBtn);

    expect(blockedEventsCount).toBe(0);
    await waitFor(() => {
      expect(PublicationService.toggleLike).toHaveBeenCalledWith(
        'pub_test_1',
        'user_123',
        'user_123',
        true
      );
    });
    expect(screen.getByTestId('like-count-pub_test_1').textContent).toBe('11');
  });

  it('4. Compte Google (providerData google.com) -> accepté normalement', async () => {
    const googleFbUser = {
      uid: 'user_123',
      email: 'citoyen@gmail.com',
      emailVerified: false,
      providerData: [{ providerId: 'google.com', email: 'citoyen@gmail.com' }]
    };
    (auth as any).currentUser = googleFbUser;
    mockAuthState.firebaseUser = googleFbUser;

    render(
      <PublicationsView
        user={{ ...testUser, email: 'citoyen@gmail.com' }}
        selectedCity={testCity}
        incidents={[]}
        alerts={[]}
        onBack={() => {}}
      />
    );

    const pubLikeBtn = screen.getByTestId('vote-like-btn-pub_test_1');
    fireEvent.click(pubLikeBtn);

    expect(blockedEventsCount).toBe(0);
    await waitFor(() => {
      expect(PublicationService.toggleLike).toHaveBeenCalledWith(
        'pub_test_1',
        'user_123',
        'user_123',
        true
      );
    });
  });

  it('5. Invité -> modal de connexion comme avant (triggerAuthRequiredModal appelé, pas le bandeau)', () => {
    (auth as any).currentUser = null;
    mockAuthState.isGuest = true;
    mockAuthState.isAuthenticated = false;
    mockAuthState.firebaseUser = null;
    mockAuthState.user = {
      ...testUser,
      id: 'guest_user_id',
      name: 'Invité'
    };

    render(
      <PublicationsView
        user={mockAuthState.user}
        selectedCity={testCity}
        incidents={[]}
        alerts={[]}
        onBack={() => {}}
      />
    );

    const pubLikeBtn = screen.getByTestId('vote-like-btn-pub_test_1');
    fireEvent.click(pubLikeBtn);

    expect(mockTriggerAuthRequiredModal).toHaveBeenCalledTimes(1);
    expect(blockedEventsCount).toBe(0);
    expect(PublicationService.toggleLike).not.toHaveBeenCalled();
    expect(screen.getByTestId('like-count-pub_test_1').textContent).toBe('10');
  });

  it('6. SOS reste possible pour le compte e-mail non vérifié', () => {
    const unverifiedFbUser = {
      uid: 'user_123',
      email: 'citoyen@afrisos.ci',
      emailVerified: false,
      providerData: [{ providerId: 'password', email: 'citoyen@afrisos.ci' }]
    };
    (auth as any).currentUser = unverifiedFbUser;
    mockAuthState.firebaseUser = unverifiedFbUser;

    const onOpenSOSMock = vi.fn();

    render(
      <HomeView
        user={testUser}
        incidents={[]}
        selectedCity={testCity}
        onNavigateTab={() => {}}
        onOpenSOS={onOpenSOSMock}
        onOpenCopilot={() => {}}
        onOpenExplore={() => {}}
        onOpenTripProtection={() => {}}
        onVoteIncident={() => {}}
        onShareIncident={() => {}}
      />
    );

    const sosBtn = screen.getByTestId('floating-sos-button');
    fireEvent.click(sosBtn);

    expect(onOpenSOSMock).toHaveBeenCalledTimes(1);
    expect(blockedEventsCount).toBe(0);
  });

  it("7. VoteButtons : si le service renvoie un refus, l'état optimiste est annulé", async () => {
    const verifiedFbUser = {
      uid: 'user_123',
      email: 'citoyen@afrisos.ci',
      emailVerified: true,
      providerData: [{ providerId: 'password', email: 'citoyen@afrisos.ci' }]
    };
    (auth as any).currentUser = verifiedFbUser;
    mockAuthState.firebaseUser = verifiedFbUser;

    let resolveVote!: (val: any) => void;
    const mockServiceToggleLike = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveVote = resolve;
        })
    );

    render(
      <VoteButtons
        itemId="inc_refusal_1"
        itemType="incident"
        likesCount={5}
        likedBy={['u1', 'u2', 'u3', 'u4', 'u5']}
        dislikesCount={1}
        dislikedBy={['u9']}
        firebaseUser={verifiedFbUser}
        currentUserId="user_123"
        isGuest={false}
        isDerivedFromIncident={true}
        triggerAuthRequiredModal={mockTriggerAuthRequiredModal}
        serviceToggleLike={mockServiceToggleLike}
      />
    );

    const likeBtn = screen.getByTestId('vote-like-btn-inc_refusal_1');
    const countSpan = screen.getByTestId('like-count-inc_refusal_1');

    expect(countSpan.textContent).toBe('5');

    fireEvent.click(likeBtn);

    // Pendant l'appel : état optimiste à 6
    expect(countSpan.textContent).toBe('6');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('true');

    // Le service renvoie un refus (pointsEarned: 0, incidents: [])
    resolveVote({ pointsEarned: 0, incidents: [] });

    await waitFor(() => {
      expect(countSpan.textContent).toBe('5');
      expect(likeBtn.getAttribute('aria-pressed')).toBe('false');
    });
  });
});
