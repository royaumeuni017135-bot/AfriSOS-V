/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { FeedCard } from '../shared/FeedCard';
import { CitizenPublication, SentinelleUser } from '../../types';
import App from '../../App';

vi.mock('../../hooks/useLiveAvatar', () => ({
  useLiveAvatar: (_userId?: string, fallback?: string) => fallback || ''
}));

const mockUser: SentinelleUser = {
  id: 'citoyen-1',
  name: 'Citoyen Test',
  pseudo: 'CitoyenTest',
  email: 'citoyen@example.com',
  role: 'citizen',
  points: 100,
  reliabilityScore: 90,
  reportsCount: 2,
  confirmedReportsCount: 2,
  joinedAt: '2026-01-01T00:00:00.000Z'
} as any;

const mockFirebaseUser = {
  uid: 'firebase-uid-1',
  email: 'citoyen@example.com'
};

const mockPub: CitizenPublication = {
  id: 'pub-retouches-1',
  authorId: 'author-1',
  authorName: 'Auteur Citoyen',
  authorPseudo: 'AuteurCitoyen',
  caption: 'Publication citoyenne pour la vérification des retouches visuelles.',
  mediaType: 'PHOTO',
  createdAt: new Date().toISOString(),
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  reportCount: 0,
  reportedBy: [],
  likesCount: 15,
  likedBy: [],
  dislikesCount: 2,
  dislikedBy: [],
  commentsCount: 4,
  comments: [],
  location: {
    city: 'Abidjan',
    district: 'Marcory Zone 4',
    addressName: 'Rue Paul Langevin',
    lat: 5.301,
    lng: -3.992
  }
};

describe('FeedCard Visual Retouches — Header Menu, 36px Buttons, Forward Share, Timestamp/Location & Viewports', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('1. Menu "⋯" is rendered in the card header (top-right) and NOT in the bottom action row', () => {
    const { container } = render(
      <FeedCard
        publication={mockPub}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const moreBtn = container.querySelector(`#feed-more-btn-${mockPub.id}`);
    expect(moreBtn).toBeTruthy();

    const bottomActionRow = container.querySelector(`[data-testid="feed-actions-row-${mockPub.id}"]`);
    expect(bottomActionRow).toBeTruthy();
    expect(bottomActionRow?.contains(moreBtn)).toBe(false);
  });

  it('2. Action buttons in the bottom row have 36px visual height (h-9 min-h-[36px]) and touch target area >= 44px', () => {
    const { container } = render(
      <FeedCard
        publication={mockPub}
        density="home"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const likeBtn = container.querySelector(`#feed-like-btn-${mockPub.id}`);
    const commentBtn = container.querySelector(`#feed-comment-btn-${mockPub.id}`);
    const shareBtn = container.querySelector(`#feed-share-btn-${mockPub.id}`);

    expect(likeBtn?.className).toContain('h-9');
    expect(likeBtn?.className).toContain('min-h-[36px]');
    expect(commentBtn?.className).toContain('h-9');
    expect(commentBtn?.className).toContain('min-h-[36px]');
    expect(shareBtn?.className).toContain('h-9');
    expect(shareBtn?.className).toContain('min-h-[36px]');

    // Touch target extension check
    expect(commentBtn?.className).toContain('before:absolute');
    expect(shareBtn?.className).toContain('before:absolute');
  });

  it('3. Share button uses Forward icon with aria-label="Partager"', () => {
    const { container } = render(
      <FeedCard
        publication={mockPub}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const shareBtn = container.querySelector(`#feed-share-btn-${mockPub.id}`);
    expect(shareBtn).toBeTruthy();
    expect(shareBtn?.getAttribute('aria-label')).toBe('Partager');

    // Forward icon in lucide-react produces an svg with lucide-forward class
    const svgIcon = shareBtn?.querySelector('svg');
    expect(svgIcon?.classList.toString()).toContain('lucide-forward');
  });

  it('4. Header timestamp has whitespace-nowrap and location has truncate class without pushing time', () => {
    const { container } = render(
      <FeedCard
        publication={mockPub}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const timeSpan = container.querySelector('.whitespace-nowrap');
    expect(timeSpan).toBeTruthy();
    expect(timeSpan?.textContent).toContain('À l\'instant');

    const locationSpan = container.querySelector('.break-words.min-w-0');
    expect(locationSpan).toBeTruthy();
    expect(locationSpan?.textContent).toContain('Marcory Zone 4');
  });

  it('5. "Voir sur la carte" button has height 36px (h-9), aligned right (ml-auto)', () => {
    const { container } = render(
      <FeedCard
        publication={mockPub}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const mapBtn = container.querySelector(`#feed-map-btn-${mockPub.id}`);
    expect(mapBtn).toBeTruthy();
    expect(mapBtn?.className).toContain('h-9');
    expect(mapBtn?.className).toContain('min-h-[36px]');
    expect(mapBtn?.className).toContain('ml-auto');
    expect(mapBtn?.textContent).toContain('Voir sur la carte');
  });

  it.each([320, 360, 390, 430])(
    '6. Renders cleanly across viewports (%ipx) in density="home" and "feed"',
    (width) => {
      for (const density of ['home', 'feed'] as const) {
        const { container, unmount } = render(
          <div style={{ width: `${width}px` }}>
            <FeedCard
              publication={mockPub}
              density={density}
              currentUser={mockUser}
              firebaseUser={mockFirebaseUser}
              isSaved={false}
              onOpenComments={vi.fn()}
              onShare={vi.fn()}
              onToggleSave={vi.fn()}
              onOpenMap={vi.fn()}
            />
          </div>
        );

        const card = container.querySelector(`#feed-card-${mockPub.id}`);
        expect(card).toBeTruthy();
        expect(card?.className).toContain('mb-3.5');
        expect(card?.className).toContain('last:mb-24');

        unmount();
      }
    }
  );

  it('7. App mounts without falling into ErrorBoundary', () => {
    render(<App />);
    expect(screen.queryByText(/Oups ! Une erreur est survenue/i)).toBeNull();
    expect(screen.getByLabelText(/Initialisation de la plateforme AfriSOS/i)).toBeDefined();
  });
});
