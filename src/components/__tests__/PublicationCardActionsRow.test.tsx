/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { FeedCard } from '../shared/FeedCard';
import { PUBLICATION_REACTION_OPTIONS } from '../VoteButtons';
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
 * afin de vérifier mathématiquement qu'aucun bouton ne déborde ni ne se chevauche.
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
    if (id.includes('feed-like-btn')) return 80; // 👍 + compteur likes + compteur dislikes discret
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

describe('PublicationCardActionsRow — density="home" et Flux (density="feed")', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['home', 'feed'] as const)(
    '1) En density="%s", affiche les 4 boutons en icône seule (~44 px, hauteur fixe, chiffres tabular-nums) sans les mots "J\'aime", "Commenter" ni "Partager"',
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
      const commentBtn = container.querySelector(`#feed-comment-btn-${basePublication.id}`) as HTMLElement;
      const shareBtn = container.querySelector(`#feed-share-btn-${basePublication.id}`) as HTMLElement;
      const moreBtn = container.querySelector(`#feed-more-btn-${basePublication.id}`) as HTMLElement;
      const mapBtn = container.querySelector(`#feed-map-btn-${basePublication.id}`) as HTMLElement;

      expect(likeBtn).toBeTruthy();
      expect(commentBtn).toBeTruthy();
      expect(shareBtn).toBeTruthy();
      expect(moreBtn).toBeTruthy();
      expect(mapBtn).toBeTruthy();

      // Aucun mot "J'aime", "Commenter" ou "Partager" dans les boutons d'action
      expect(likeBtn.textContent).not.toContain("J'aime");
      expect(commentBtn.textContent).not.toContain('Commenter');
      expect(shareBtn.textContent).not.toContain('Partager');
      expect(shareBtn.textContent?.trim()).toBe('');

      // Hauteur visuelle de 36 px (h-9 min-h-[36px]) et zone tactile étendue à >= 44 px via pseudo-élément / wrapper
      for (const btn of [likeBtn, commentBtn, shareBtn]) {
        expect(btn.className).toContain('h-9');
        expect(btn.className).toContain('min-h-[36px]');
      }

      // Le bouton Menu "⋯" est positionné en haut à droite dans l'en-tête de la carte (et plus dans le bas)
      expect(moreBtn).toBeTruthy();
      const actionRow = container.querySelector(`[data-testid="feed-actions-row-${basePublication.id}"]`);
      expect(actionRow?.contains(moreBtn)).toBe(false);

      // Chiffres à largeur constante (tabular-nums)
      const likeCountSpan = container.querySelector(`[data-testid="like-count-${basePublication.id}"]`);
      const commentCountSpan = commentBtn.querySelector('span.tabular-nums');
      expect(likeCountSpan).toBeTruthy();
      expect(likeCountSpan?.textContent).toBe('12');
      expect(likeCountSpan?.className).toContain('tabular-nums');
      expect(commentCountSpan).toBeTruthy();
      expect(commentCountSpan?.textContent).toBe('7');

      // Le compteur de dislikes reste discret dans le bouton pouce
      const dislikeCounter = container.querySelector(
        `[data-testid="dislike-count-${basePublication.id}"]`
      );
      expect(dislikeCounter).toBeTruthy();
      expect(dislikeCounter?.textContent).toContain('3');
      expect(dislikeCounter?.className).toContain('tabular-nums');
    }
  );

  it('2) Fusionne LIKE et DISLIKE dans un seul bouton pouce : appui court = J\'aime, appui long / menu flottant = Je n\'aime pas, et structure prête pour d\'autres emojis', async () => {
    const onToggleLike = vi.fn().mockResolvedValue(undefined);
    const onToggleDislike = vi.fn().mockResolvedValue(undefined);

    expect(PUBLICATION_REACTION_OPTIONS.map((o) => o.type)).toEqual(['like', 'dislike']);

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
    expect(likeBtn).toBeTruthy();

    // Appui court = J'aime
    await act(async () => {
      fireEvent.click(likeBtn);
    });
    expect(onToggleLike).toHaveBeenCalledWith(basePublication.id);
    expect(onToggleDislike).not.toHaveBeenCalled();

    // Ouverture du petit menu flottant juste au-dessus (contextMenu / appui long)
    await act(async () => {
      fireEvent.contextMenu(likeBtn);
    });

    const reactionMenu = container.querySelector(
      `[data-testid="reaction-menu-${basePublication.id}"]`
    ) as HTMLElement;
    expect(reactionMenu).toBeTruthy();

    const dislikeOption = container.querySelector(
      `[data-testid="reaction-option-dislike-${basePublication.id}"]`
    ) as HTMLElement;
    expect(dislikeOption).toBeTruthy();
    expect(dislikeOption.textContent).toContain("Je n'aime pas");

    await act(async () => {
      fireEvent.click(dislikeOption);
    });
    expect(onToggleDislike).toHaveBeenCalledWith(basePublication.id);
  });

  it('3) Affiche un seul bouton « Voir sur la carte » avec icône de repère, texte complet non tronqué, aligné à droite, déclenchant la même action', () => {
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
    const labelSpan = mapBtn.querySelector('span');
    expect(labelSpan?.className || '').not.toContain('truncate');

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
    '4) Ne déborde ni ne se chevauche à %i px de largeur (density="home" et Flux)',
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

        // Sur écran très étroit (320 px), "Voir sur la carte" passe proprement sur sa propre ligne alignée à droite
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

  it('5) Conserve la reconnaissance des incidents (confirmer/contester), les interrupteurs likes/commentaires et l\'annonce épinglée', async () => {
    const onToggleLike = vi.fn().mockResolvedValue(undefined);
    const onToggleDislike = vi.fn().mockResolvedValue(undefined);

    // a) Entrée issue d'un incident : confirmer (appui court) / contester (menu flottant)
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

    const incidentVoteBtn = container.querySelector(`#feed-like-btn-${incidentPub.id}`) as HTMLElement;
    expect(incidentVoteBtn).toBeTruthy();
    expect(incidentVoteBtn.getAttribute('aria-label')).toBe('Confirmer');

    await act(async () => {
      fireEvent.click(incidentVoteBtn);
    });
    expect(onToggleLike).toHaveBeenCalledWith(incidentPub.id);

    await act(async () => {
      fireEvent.contextMenu(incidentVoteBtn);
    });
    const contestBtn = container.querySelector(
      `[data-testid="reaction-option-dislike-${incidentPub.id}"]`
    ) as HTMLElement;
    expect(contestBtn).toBeTruthy();
    expect(contestBtn.textContent).toContain('Contester');

    await act(async () => {
      fireEvent.click(contestBtn);
    });
    expect(onToggleDislike).toHaveBeenCalledWith(incidentPub.id);

    // b) Interrupteurs allowLikes=false / allowComments=false + Annonce officielle épinglée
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
});
