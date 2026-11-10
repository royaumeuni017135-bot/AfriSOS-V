import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../utils/emailVerificationGuard', () => ({
  assertEmailVerifiedForAction: () => true
}));

import { VoteButtons } from '../VoteButtons';

const user = { uid: 'user_123' };

const renderVote = (props: Partial<React.ComponentProps<typeof VoteButtons>> = {}) => {
  const serviceToggleLike = vi.fn().mockResolvedValue({ success: true });
  const base: React.ComponentProps<typeof VoteButtons> = {
    itemId: 'pub_flicker_1',
    itemType: 'publication',
    likesCount: 5,
    likedBy: ['a', 'b', 'c', 'd', 'e'],
    dislikesCount: 0,
    dislikedBy: [],
    firebaseUser: user,
    currentUserId: 'user_123',
    isGuest: false,
    triggerAuthRequiredModal: vi.fn(),
    serviceToggleLike,
    ...props
  };
  const utils = render(<VoteButtons {...base} />);
  return { ...utils, base, serviceToggleLike };
};

describe('VoteButtons : pas de clignotement après un vote', () => {
  it('garde le vote affiché tant que les données reçues sont encore anciennes, puis suit les vraies données', async () => {
    const { rerender, base } = renderVote();
    const countSpan = screen.getByTestId('like-count-pub_flicker_1');
    const likeBtn = screen.getByTestId('vote-like-btn-pub_flicker_1');
    expect(countSpan.textContent).toBe('5');

    await act(async () => {
      fireEvent.click(likeBtn);
    });
    // Vote affiché immédiatement
    expect(countSpan.textContent).toBe('6');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('true');

    // Une donnée ENCORE ANCIENNE arrive (écoute pas encore à jour) : l'affichage ne revient pas en arrière
    await act(async () => {
      rerender(<VoteButtons {...base} likesCount={5} likedBy={['a', 'b', 'c', 'd', 'e']} />);
    });
    expect(countSpan.textContent).toBe('6');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('true');

    // La donnée confirmée arrive : on suit les vraies données (6, aimé)
    await act(async () => {
      rerender(<VoteButtons {...base} likesCount={6} likedBy={['a', 'b', 'c', 'd', 'e', 'user_123']} />);
    });
    await waitFor(() => {
      expect(countSpan.textContent).toBe('6');
      expect(likeBtn.getAttribute('aria-pressed')).toBe('true');
    });
  });

  it("un vote refusé est annulé immédiatement (pas d'état coincé)", async () => {
    const serviceToggleLike = vi.fn().mockResolvedValue({ success: false });
    renderVote({ serviceToggleLike });
    const countSpan = screen.getByTestId('like-count-pub_flicker_1');
    const likeBtn = screen.getByTestId('vote-like-btn-pub_flicker_1');

    await act(async () => {
      fireEvent.click(likeBtn);
    });
    await waitFor(() => {
      expect(countSpan.textContent).toBe('5');
      expect(likeBtn.getAttribute('aria-pressed')).toBe('false');
    });
  });

  it('retire un vote (re-clic) sans clignotement avec des données encore anciennes', async () => {
    const { rerender, base } = renderVote({
      likesCount: 6,
      likedBy: ['a', 'b', 'c', 'd', 'e', 'user_123']
    });
    const countSpan = screen.getByTestId('like-count-pub_flicker_1');
    const likeBtn = screen.getByTestId('vote-like-btn-pub_flicker_1');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      fireEvent.click(likeBtn);
    });
    expect(countSpan.textContent).toBe('5');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('false');

    // Donnée ancienne (encore aimé) : on ne repasse pas à 6
    await act(async () => {
      rerender(<VoteButtons {...base} likesCount={6} likedBy={['a', 'b', 'c', 'd', 'e', 'user_123']} />);
    });
    expect(countSpan.textContent).toBe('5');
    expect(likeBtn.getAttribute('aria-pressed')).toBe('false');
  });
});
