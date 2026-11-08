/**
 * @vitest-environment jsdom
 */
import React, { act } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InboxView } from '../components/Views/InboxView';
import { PublicationsView } from '../components/Views/PublicationsView';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { SentinelleUser, CityPreset, CitizenPublication } from '../types';

vi.mock('../config/founder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../config/founder')>();
  return {
    ...actual,
    FOUNDER_UID: 'founder_supreme_1',
    SUPER_FOUNDER_EMAIL: 'founder@afrisos.org',
    isSupremeFounder: vi.fn((email?: string | null) => email === 'founder@afrisos.org')
  };
});

vi.mock('../config/firebase', () => ({
  db: null,
  auth: {
    currentUser: { uid: 'user_target_123', email: 'author@afrisos.org' },
    onIdTokenChanged: vi.fn(() => () => {}),
    onAuthStateChanged: vi.fn(() => () => {})
  }
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isGuest: false,
    firebaseUser: { uid: 'user_target_123', email: 'author@afrisos.org' },
    user: {
      id: 'user_target_123',
      name: 'Auteur AfriSOS',
      publicPseudo: 'Veilleur-123',
      role: 'citizen',
      level: 2,
      avatar: ''
    },
    triggerAuthRequiredModal: vi.fn()
  })
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true, visible: true }),
  useModuleRegistry: () => ({
    isModuleVisible: vi.fn(() => true),
    getModuleStatus: vi.fn(() => 'ACTIVE')
  })
}));

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.36,
  lng: -4.0083,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: []
};

const mockUser = {
  id: 'user_target_123',
  name: 'Auteur AfriSOS',
  publicPseudo: 'Veilleur-123',
  role: 'CITOYEN',
  level: 'NIVEAU_1',
  avatar: '',
  city: 'abidjan',
  district: 'Cocody',
  badgeTitle: 'Veilleur',
  points: 100
} as unknown as SentinelleUser;

describe('AuthorCommentFlowAndUI — Clic Inbox & Auto-ouverture commentaires', () => {
  beforeEach(() => {
    localStorage.clear();
    NotificationRepository.saveAll([]);
    PublicationRepository.saveAll([]);
    vi.clearAllMocks();
  });

  it('1. Clic sur une notification type comment dans InboxView déclenche onNavigate vers publication avec openComments: true', async () => {
    NotificationRepository.saveAll([
      {
        id: 'notif_comment_pub_test_1',
        title: 'Nouveau commentaire',
        message: "Quelqu'un a commenté votre publication : Alerte route",
        timeAgo: 'à l’instant',
        type: 'comment',
        severity: 'faible',
        read: false,
        createdAt: new Date().toISOString(),
        metadata: {
          isAuthorCommentNotification: true,
          targetId: 'pub_test_1',
          targetKind: 'publication',
          publicationId: 'pub_test_1',
          openComments: '1'
        }
      }
    ]);

    const onNavigateMock = vi.fn();
    render(<InboxView selectedCity={mockCity} onBack={vi.fn()} onNavigate={onNavigateMock} />);

    // Trouver la notification
    const notifItem = await screen.findByText('Nouveau commentaire');
    expect(notifItem).toBeTruthy();

    // Cliquer sur la notification
    fireEvent.click(notifItem.closest('div[role="button"]') || notifItem);

    expect(onNavigateMock).toHaveBeenCalledWith('publication', expect.objectContaining({
      targetId: 'pub_test_1',
      openComments: true,
      openCommentsSheet: true
    }));
  });

  it('2. PublicationsView ouvre automatiquement le volet de commentaires quand autoOpenComments=true et focusedPublicationId est fourni', async () => {
    const pub = {
      id: 'pub_existing_777',
      authorId: 'user_target_123',
      authorName: 'Veilleur-123',
      authorPseudo: 'Veilleur-123',
      mediaType: 'PHOTO',
      caption: 'Accident sur la voie express',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      reportCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      commentsCount: 2,
      comments: [
        {
          id: 'comm_1',
          authorId: 'other_user',
          authorName: 'Veilleur-999',
          authorPseudo: 'Veilleur-999',
          authorAvatar: '',
          content: 'Prudence sur la voie !',
          createdAt: new Date().toISOString()
        }
      ]
    } as unknown as CitizenPublication;

    PublicationRepository.saveAll([pub]);

    render(
      <PublicationsView
        user={mockUser}
        selectedCity={mockCity}
        incidents={[]}
        alerts={[]}
        focusedPublicationId="pub_existing_777"
        autoOpenComments={true}
        onBack={vi.fn()}
      />
    );

    // Vérifier que la fiche de publication et le volet de commentaires s'ouvrent
    await waitFor(() => {
      expect(screen.getByText('Accident sur la voie express')).toBeTruthy();
      // Le contenu du commentaire dans le bottom sheet doit être présent
      expect(screen.getByText('Prudence sur la voie !')).toBeTruthy();
    });
  });

  it('3. PublicationsView affiche "Ce contenu n\'existe plus" quand la publication ciblée n\'existe pas', async () => {
    vi.useFakeTimers();

    render(
      <PublicationsView
        user={mockUser}
        selectedCity={mockCity}
        incidents={[]}
        alerts={[]}
        focusedPublicationId="pub_inexistante_999"
        autoOpenComments={true}
        onBack={vi.fn()}
      />
    );

    // Faire avancer les intervalles (17 tentatives de 300ms = 5100ms)
    await act(async () => {
      vi.advanceTimersByTime(5500);
    });

    expect(screen.getByText(/Ce contenu n'existe plus/)).toBeTruthy();

    vi.useRealTimers();
  });
});
