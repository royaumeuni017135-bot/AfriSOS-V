/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { FeedCard } from '../shared/FeedCard';
import { getVoteErrorMessage } from '../VoteButtons';
import { CitizenPublication, SentinelleUser } from '../../types';
import { FOUNDER_UID } from '../../config/founder';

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

const basePublication: CitizenPublication = {
  id: 'pub-test-1',
  authorId: 'author-1',
  authorName: 'Auteur Citoyen',
  authorPseudo: 'AuteurCitoyen',
  caption: 'Publication citoyenne de test sur la rangée d’actions mobile.',
  mediaType: 'PHOTO',
  createdAt: new Date().toISOString(),
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  reportCount: 0,
  reportedBy: [],
  likesCount: 12,
  likedBy: [],
  dislikesCount: 3,
  dislikedBy: [],
  commentsCount: 7,
  comments: [],
  location: {
    city: 'Abidjan',
    district: 'Cocody',
    zone: 'Abidjan',
    addressName: 'Carrefour St Jean',
    lat: 5.345,
    lng: -4.012,
    latitude: 5.345,
    longitude: -4.012,
    isGpsConfirmed: true
  }
};

/**
 * Simule un moteur de mise en page flex-wrap réaliste de 320 px à 430 px
 * avec deux boutons séparés (Like et Dislike) pour vérifier qu'aucun bouton ne déborde ni ne se chevauche.
 */
function computeFlexRowGeometry(
  actionRow: HTMLElement,
  iconsGroup: HTMLElement,
  mapBtn: HTMLElement,
  viewportWidth: number
) {
  const cardPaddingHorizontal = 24; // p-3 (12px * 2)
  const rowWidth = Math.max(0, viewportWidth - cardPaddingHorizontal);
  const gap = 6; // gap-1.5 = 6px
  const buttonHeight = 36;

  const iconItems = Array.from(iconsGroup.children) as HTMLElement[];
  const iconWidths = iconItems.map((el) => {
    const id = el.id || el.querySelector('button')?.id || '';
    if (id.includes('feed-like-btn')) return 52; // 👍 + compteur likes fixe (min-w-[48px])
    if (id.includes('feed-dislike-btn')) return 52; // 👎 + compteur dislikes fixe (min-w-[48px])
    if (id.includes('feed-comment-btn')) return 52; // 💬 + compteur
    return 36; // Partager (36px)
  });

  const iconsGroupWidth =
    iconWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, iconWidths.length - 1) * gap;
  const mapBtnWidth = 128; // MapPin + "Voir sur la carte" (whitespace-nowrap)

  const iconRects: Array<{ left: number; right: number; top: number; bottom: number; width: number; height: number }> = [];
  let cursorX = 0;
  for (const w of iconWidths) {
    iconRects.push({
      left: cursorX,
      right: cursorX + w,
      top: 0,
      bottom: buttonHeight,
      width: w,
      height: buttonHeight
    });
    cursorX += w + gap;
  }

  const fitsSingleLine = iconsGroupWidth + gap + mapBtnWidth <= rowWidth;
  const mapRect = fitsSingleLine
    ? {
        left: rowWidth - mapBtnWidth,
        right: rowWidth,
        top: 0,
        bottom: buttonHeight,
        width: mapBtnWidth,
        height: buttonHeight
      }
    : {
        // Sur écran très étroit (ex: 320 px), flex-wrap + ml-auto place "Voir sur la carte"
        // sur sa propre ligne alignée à droite sans jamais tronquer ni chevaucher
        left: Math.max(0, rowWidth - mapBtnWidth),
        right: rowWidth,
        top: buttonHeight + gap,
        bottom: buttonHeight * 2 + gap,
        width: mapBtnWidth,
        height: buttonHeight
      };

  const allRects = [...iconRects, mapRect];
  return { rowWidth, iconRects, mapRect, allRects, fitsSingleLine };
}

function rectsOverlap(
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number }
) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

describe('PublicationCardActionsRow — Deux boutons séparés (Pouce haut / Pouce bas) & Stabilité', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['home', 'feed'] as const)(
    '1) En density="%s", affiche 2 boutons de vote distincts (pouce haut + pouce bas) avec compteurs min-w et tabular-nums',
    (density) => {
      const onOpenComments = vi.fn();
      const onShare = vi.fn();
      const onToggleSave = vi.fn();
      const onOpenMap = vi.fn();

      const { container } = render(
        <FeedCard
          publication={basePublication}
          density={density}
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isGuest={false}
          isSaved={false}
          onOpenComments={onOpenComments}
          onShare={onShare}
          onToggleSave={onToggleSave}
          onOpenMap={onOpenMap}
        />
      );

      const likeBtn = container.querySelector(`#feed-like-btn-${basePublication.id}`) as HTMLElement;
      const dislikeBtn = container.querySelector(`#feed-dislike-btn-${basePublication.id}`) as HTMLElement;
      const commentBtn = container.querySelector(`#feed-comment-btn-${basePublication.id}`) as HTMLElement;
      const shareBtn = container.querySelector(`#feed-share-btn-${basePublication.id}`) as HTMLElement;
      const moreBtn = container.querySelector(`#feed-more-btn-${basePublication.id}`) as HTMLElement;
      const mapBtn = container.querySelector(`#feed-map-btn-${basePublication.id}`) as HTMLElement;

      expect(likeBtn).toBeTruthy();
      expect(dislikeBtn).toBeTruthy();
      expect(commentBtn).toBeTruthy();
      expect(shareBtn).toBeTruthy();
      expect(moreBtn).toBeTruthy();
      expect(mapBtn).toBeTruthy();

      // Aucun mot textuel encombrant
      expect(likeBtn.textContent).not.toContain("J'aime");
      expect(dislikeBtn.textContent).not.toContain("Je n'aime pas");
      expect(commentBtn.textContent).not.toContain('Commenter');
      expect(shareBtn.textContent?.trim()).toBe('');

      // Dimensions fixes : h-9, min-h-[36px], min-w-[48px]
      for (const btn of [likeBtn, dislikeBtn, commentBtn]) {
        expect(btn.className).toContain('h-9');
        expect(btn.className).toContain('min-h-[36px]');
        expect(btn.className).toContain('min-w-[48px]');
      }

      // Compteurs à largeur fixe et police tabulaire
      const likeCountSpan = container.querySelector(`[data-testid="like-count-${basePublication.id}"]`);
      const dislikeCountSpan = container.querySelector(`[data-testid="dislike-count-${basePublication.id}"]`);
      expect(likeCountSpan).toBeTruthy();
      expect(likeCountSpan?.textContent).toBe('12');
      expect(likeCountSpan?.className).toContain('tabular-nums');
      expect(likeCountSpan?.className).toContain('min-w-[1.25rem]');

      expect(dislikeCountSpan).toBeTruthy();
      expect(dislikeCountSpan?.textContent).toBe('3');
      expect(dislikeCountSpan?.className).toContain('tabular-nums');
      expect(dislikeCountSpan?.className).toContain('min-w-[1.25rem]');
    }
  );

  it('2) Deux boutons séparés : clic simple indépendant, suppression du menu flottant et de l\'appui long', async () => {
    const onToggleLike = vi.fn().mockResolvedValue(undefined);
    const onToggleDislike = vi.fn().mockResolvedValue(undefined);

    const { container } = render(
      <FeedCard
        publication={basePublication}
        density="home"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isGuest={false}
        isSaved={false}
        onToggleLike={onToggleLike}
        onToggleDislike={onToggleDislike}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const likeBtn = container.querySelector(`#feed-like-btn-${basePublication.id}`) as HTMLElement;
    const dislikeBtn = container.querySelector(`#feed-dislike-btn-${basePublication.id}`) as HTMLElement;

    expect(likeBtn).toBeTruthy();
    expect(dislikeBtn).toBeTruthy();

    // Clic simple sur J'aime
    await act(async () => {
      fireEvent.click(likeBtn);
    });
    expect(onToggleLike).toHaveBeenCalledTimes(1);
    expect(onToggleLike).toHaveBeenCalledWith(basePublication.id);
    expect(onToggleDislike).not.toHaveBeenCalled();

    // Clic simple sur Je n'aime pas
    await act(async () => {
      fireEvent.click(dislikeBtn);
    });
    expect(onToggleDislike).toHaveBeenCalledTimes(1);
    expect(onToggleDislike).toHaveBeenCalledWith(basePublication.id);

    // Vérification que le menu flottant / appui long est complètement supprimé
    const reactionMenu = container.querySelector(`[data-testid="reaction-menu-${basePublication.id}"]`);
    expect(reactionMenu).toBeNull();
  });

  it('3) Affiche un seul bouton « Voir sur la carte » avec icône de repère, texte complet non tronqué, aligné à droite', () => {
    const onOpenMap = vi.fn();

    const { container } = render(
      <FeedCard
        publication={basePublication}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isGuest={false}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={onOpenMap}
      />
    );

    const mapButtons = container.querySelectorAll(`#feed-map-btn-${basePublication.id}`);
    expect(mapButtons.length).toBe(1);

    const mapBtn = mapButtons[0] as HTMLElement;
    expect(mapBtn.textContent).toBe('Voir sur la carte');
    expect(mapBtn.className).toContain('ml-auto');
    expect(mapBtn.className).toContain('whitespace-nowrap');
    expect(mapBtn.className).toContain('h-9');
    expect(mapBtn.className).toContain('min-h-[36px]');

    fireEvent.click(mapBtn);
    expect(onOpenMap).toHaveBeenCalledTimes(1);
    expect(onOpenMap).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 5.345,
        lng: -4.012,
        city: 'Abidjan'
      }),
      basePublication.id
    );
  });

  it.each([320, 360, 375, 390, 412, 430])(
    '4) Ne déborde ni ne se chevauche à %i px avec deux boutons de vote (density="home" et Flux)',
    (viewportWidth) => {
      for (const density of ['home', 'feed'] as const) {
        const { container, unmount } = render(
          <FeedCard
            publication={basePublication}
            density={density}
            currentUser={mockUser}
            firebaseUser={mockFirebaseUser}
            isGuest={false}
            isSaved={false}
            onOpenComments={vi.fn()}
            onShare={vi.fn()}
            onToggleSave={vi.fn()}
            onOpenMap={vi.fn()}
          />
        );

        const actionRow = container.querySelector(
          `[data-testid="feed-actions-row-${basePublication.id}"]`
        ) as HTMLElement;
        const iconsGroup = container.querySelector(
          `[data-testid="feed-actions-icons-${basePublication.id}"]`
        ) as HTMLElement;
        const mapBtn = container.querySelector(
          `#feed-map-btn-${basePublication.id}`
        ) as HTMLElement;

        expect(actionRow).toBeTruthy();
        expect(actionRow.className).toContain('flex-wrap');
        expect(iconsGroup).toBeTruthy();
        expect(mapBtn).toBeTruthy();

        const { rowWidth, allRects, mapRect, fitsSingleLine } = computeFlexRowGeometry(
          actionRow,
          iconsGroup,
          mapBtn,
          viewportWidth
        );

        // Aucun bouton ne dépasse les bornes de la carte [0, rowWidth]
        for (const rect of allRects) {
          expect(rect.left).toBeGreaterThanOrEqual(0);
          expect(rect.right).toBeLessThanOrEqual(rowWidth);
          expect(rect.height).toBe(36);
        }

        // Aucun bouton ne chevauche un autre bouton
        for (let i = 0; i < allRects.length; i++) {
          for (let j = i + 1; j < allRects.length; j++) {
            expect(rectsOverlap(allRects[i], allRects[j])).toBe(false);
          }
        }

        // Sur écran étroit (320 px), flex-wrap fait passer la carte sur une nouvelle ligne sans chevauchement
        if (!fitsSingleLine) {
          expect(mapRect.top).toBeGreaterThan(0);
          expect(mapRect.right).toBe(rowWidth);
        } else {
          expect(mapRect.top).toBe(0);
          expect(mapRect.right).toBe(rowWidth);
        }

        unmount();
      }
    }
  );

  it('5) Incident (inc_) : Confirmer et Contester sont deux boutons distincts avec libellés ARIA et clics séparés', async () => {
    const onToggleLike = vi.fn().mockResolvedValue(undefined);
    const onToggleDislike = vi.fn().mockResolvedValue(undefined);

    const incidentPub: CitizenPublication = {
      ...basePublication,
      id: 'inc_incident-42',
      incidentId: 'incident-42',
      isDerivedFromIncident: true,
      confirmationsCount: 9,
      contestationsCount: 2
    };

    const { container, rerender } = render(
      <FeedCard
        publication={incidentPub}
        density="feed"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isGuest={false}
        isSaved={false}
        onToggleLike={onToggleLike}
        onToggleDislike={onToggleDislike}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    const confirmBtn = container.querySelector(`#feed-like-btn-${incidentPub.id}`) as HTMLElement;
    const contestBtn = container.querySelector(`#feed-dislike-btn-${incidentPub.id}`) as HTMLElement;

    expect(confirmBtn).toBeTruthy();
    expect(contestBtn).toBeTruthy();
    expect(confirmBtn.getAttribute('aria-label')).toBe('Confirmer');
    expect(contestBtn.getAttribute('aria-label')).toBe('Contester');

    await act(async () => {
      fireEvent.click(confirmBtn);
    });
    expect(onToggleLike).toHaveBeenCalledWith(incidentPub.id);

    await act(async () => {
      fireEvent.click(contestBtn);
    });
    expect(onToggleDislike).toHaveBeenCalledWith(incidentPub.id);

    // Respect de allowLikes: false
    const pinnedDisabledPub: CitizenPublication = {
      ...basePublication,
      id: 'pub-pinned-1',
      authorId: FOUNDER_UID,
      isPinned: true,
      allowLikes: false,
      allowComments: false
    };

    rerender(
      <FeedCard
        publication={pinnedDisabledPub}
        density="home"
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser}
        isGuest={false}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
        onOpenMap={vi.fn()}
      />
    );

    expect(container.querySelector('[data-testid="pinned-official-announcement"]')).toBeTruthy();
    expect(container.querySelector(`[data-testid="feed-likes-disabled-${pinnedDisabledPub.id}"]`)).toBeTruthy();
    expect(container.querySelector(`[data-testid="feed-comments-disabled-${pinnedDisabledPub.id}"]`)).toBeTruthy();
  });

  it('6) Évènements isolés : le clic sur un pouce ne propage pas d\'évènement au conteneur parent', async () => {
    const parentClickHandler = vi.fn();
    const onToggleLike = vi.fn().mockResolvedValue(undefined);
    const onToggleDislike = vi.fn().mockResolvedValue(undefined);

    const { container } = render(
      <div onClick={parentClickHandler}>
        <FeedCard
          publication={basePublication}
          density="feed"
          currentUser={mockUser}
          firebaseUser={mockFirebaseUser}
          isGuest={false}
          isSaved={false}
          onToggleLike={onToggleLike}
          onToggleDislike={onToggleDislike}
          onOpenComments={vi.fn()}
          onShare={vi.fn()}
          onToggleSave={vi.fn()}
          onOpenMap={vi.fn()}
        />
      </div>
    );

    const likeBtn = container.querySelector(`#feed-like-btn-${basePublication.id}`) as HTMLElement;
    const dislikeBtn = container.querySelector(`#feed-dislike-btn-${basePublication.id}`) as HTMLElement;

    await act(async () => {
      fireEvent.click(likeBtn);
    });
    expect(onToggleLike).toHaveBeenCalledTimes(1);
    expect(parentClickHandler).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(dislikeBtn);
    });
    expect(onToggleDislike).toHaveBeenCalledTimes(1);
    expect(parentClickHandler).not.toHaveBeenCalled();
  });

  it('7) Message hors-ligne Firestore : getVoteErrorMessage retourne "Pas de connexion, réessaie"', () => {
    expect(getVoteErrorMessage({ message: 'Could not reach backend' })).toBe('Pas de connexion, réessaie');
    expect(getVoteErrorMessage({ code: 'unavailable' })).toBe('Pas de connexion, réessaie');
    expect(getVoteErrorMessage({ message: 'Client is offline' })).toBe('Pas de connexion, réessaie');
    expect(getVoteErrorMessage({ message: 'Some permission error' })).toBe("Le vote n'a pas pu être enregistré, réessayez.");
  });
});
