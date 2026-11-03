/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FeedCard } from '../shared/FeedCard';
import { CitizenPublication, SentinelleUser } from '../../types';

vi.mock('../../hooks/useLiveAvatar', () => ({
  useLiveAvatar: (_userId?: string, fallback?: string) => fallback || ''
}));

const defaultProps = {
  onOpenComments: vi.fn(),
  onShare: vi.fn(),
  onToggleSave: vi.fn()
};

const mockUser: SentinelleUser = {
  id: 'author-founder',
  name: 'Fondateur Afri SOS',
  pseudo: 'Fondateur',
  email: 'founder@afrisos.org',
  role: 'FOUNDER',
  isFounder: true,
  points: 1000,
  reliabilityScore: 100,
  reportsCount: 10,
  confirmedReportsCount: 10,
  joinedAt: '2026-01-01T00:00:00.000Z'
} as any;

const mockFirebaseUser = {
  uid: 'author-founder',
  email: 'founder@afrisos.org'
};

const basePub: CitizenPublication = ({
  id: 'pub-test-3points',
  authorId: 'author-founder',
  authorName: 'Fondateur Afri SOS',
  authorPseudo: 'Fondateur',
  title: 'Alerte Inondation',
  caption: 'Montée des eaux rapide suite aux fortes pluies dans le secteur.',
  mediaType: 'VIDEO',
  mediaUrl: 'https://example.com/video.mp4',
  createdAt: new Date(Date.now() - 3600000).toISOString(),
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  reportCount: 0,
  reportedBy: [],
  likesCount: 12,
  likedBy: [],
  dislikesCount: 1,
  dislikedBy: [],
  commentsCount: 3,
  comments: [],
  incidentType: 'inondation',
  severity: 'severe',
  situationStatus: 'in_progress',
  location: {
    city: 'Abidjan',
    district: 'Cocody Riviera Palmeraie',
    addressName: 'Boulevard François Mitterrand',
    lat: 5.352,
    lng: -3.98
  }
} as any);

describe('FeedCard 3 Points Correction Tests', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe('Point 1 : Badges Fondateur abrégés (P et VID) sans chevauchement', () => {
    it('affiche "P" au lieu de "PUBLISHED" et "VID" au lieu de "VIDÉO" pour lauteur/fondateur', () => {
      render(
        <FeedCard
          {...defaultProps}
          publication={basePub}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
        />
      );

      // Check badge P
      const badgeP = screen.getByText('P');
      expect(badgeP).toBeTruthy();
      expect(badgeP.getAttribute('title')).toBe('Publié (P)');

      // Check badge VID
      const badgeVid = screen.getByText(/VID/);
      expect(badgeVid).toBeTruthy();
      expect(badgeVid.getAttribute('title')).toBe('Format vidéo (VID)');

      // Old full words should NOT be present in badges
      expect(screen.queryByText('PUBLISHED')).toBeNull();
      expect(screen.queryByText('VIDÉO')).toBeNull();
    });
  });

  describe('Point 2 : Panneau "Mettre à jour la situation" repliable', () => {
    it('est replié par défaut (les 3 boutons de statut ne sont pas affichés)', () => {
      render(
        <FeedCard
          {...defaultProps}
          publication={basePub}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
        />
      );

      // The toggle trigger button is present
      const toggleBtn = screen.getByRole('button', { name: /Mettre à jour la situation/i });
      expect(toggleBtn).toBeTruthy();

      // The 3 action buttons should NOT be visible when collapsed
      expect(screen.queryByRole('button', { name: /En cours/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /En amélioration/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Terminé \/ Résolu/i })).toBeNull();
    });

    it('souvre au clic, et se referme après sélection dun statut (appelle onEdit sans modifier pub.status)', async () => {
      const handleEdit = vi.fn();
      const handleFounderStatusChange = vi.fn();

      render(
        <FeedCard
          {...defaultProps}
          publication={basePub}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
          onEdit={handleEdit}
          onFounderStatusChange={handleFounderStatusChange}
        />
      );

      const toggleBtn = screen.getByRole('button', { name: /Mettre à jour la situation/i });
      
      // Click to open
      fireEvent.click(toggleBtn);

      // Now the 3 buttons must be visible
      const improvingBtn = screen.getByRole('button', { name: /En amélioration/i });
      const inProgressBtn = screen.getByRole('button', { name: /En cours/i });
      const resolvedBtn = screen.getByRole('button', { name: /Terminé \/ Résolu/i });

      expect(improvingBtn).toBeTruthy();
      expect(inProgressBtn).toBeTruthy();
      expect(resolvedBtn).toBeTruthy();

      // Click "En amélioration"
      fireEvent.click(improvingBtn);

      // onEdit should have been called with currentStatus modified to 'en_amelioration'
      expect(handleEdit).toHaveBeenCalledTimes(1);
      const updatedPub = handleEdit.mock.calls[0][0];
      expect(updatedPub.currentStatus).toBe('en_amelioration');
      // Proof: pub.status is NEVER modified and remains 'PUBLISHED'
      expect(updatedPub.status).toBe(basePub.status);
      expect(updatedPub.status).toBe('PUBLISHED');

      // onFounderStatusChange is NOT called for situation updates
      expect(handleFounderStatusChange).not.toHaveBeenCalled();

      // The panel should collapse back automatically
      expect(screen.queryByRole('button', { name: /En amélioration/i })).toBeNull();
    });

    it('nest pas affiché pour un citoyen lambda qui nest pas auteur ni sentinelle', () => {
      const lambdaUser: SentinelleUser = {
        ...mockUser,
        id: 'lambda-user',
        role: 'USER',
        isFounder: false
      } as any;
      const lambdaFirebaseUser = {
        uid: 'lambda-user',
        email: 'lambda@example.com'
      };

      const otherPub: CitizenPublication = {
        ...basePub,
        authorId: 'other-author'
      } as any;

      render(
        <FeedCard
          {...defaultProps}
          publication={otherPub}
          currentUser={lambdaUser}
          firebaseUser={lambdaFirebaseUser}
          isSaved={false}
        />
      );

      expect(screen.queryByRole('button', { name: /Mettre à jour la situation/i })).toBeNull();
    });
  });

  describe('Point 3 : Hiérarchie visuelle et séparation titre / description', () => {
    it('affiche le titre en gras et la description en dessous séparément, même si caption contenait un tiret', () => {
      const pubWithDashedCaption: CitizenPublication = {
        ...basePub,
        title: undefined,
        caption: 'Accident grave de la circulation — Collision entre un minicar gbaka et un camion'
      } as any;

      render(
        <FeedCard
          {...defaultProps}
          publication={pubWithDashedCaption}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
        />
      );

      // Title line should be removed as per new layout rules
      expect(screen.queryByRole('heading', { level: 3 })).toBeNull();

      // Caption should be rendered in regular description paragraph below
      const descElement = screen.getByText('Collision entre un minicar gbaka et un camion');
      expect(descElement).toBeTruthy();
      expect(descElement.tagName).toBe('P');
    });

    it('affiche les badges de catégorie, sévérité et situation groupés', () => {
      render(
        <FeedCard
          {...defaultProps}
          publication={basePub}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
        />
      );

      // Incident category badge (should be colored by severity now)
      expect(screen.getByText('🌊 Inondation')).toBeTruthy();
      // Situation status badge
      expect(screen.getByText('🔴 En cours')).toBeTruthy();
    });

    it('affiche la localisation avec le quartier et la ville', () => {
      render(
        <FeedCard
          {...defaultProps}
          publication={basePub}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isSaved={false}
        />
      );

      expect(screen.getByText(/Boulevard François Mitterrand, Cocody Riviera Palmeraie, Abidjan/i)).toBeTruthy();
    });
  });
});
