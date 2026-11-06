import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BadgeCelebrationModal } from '../Badges/BadgeCelebrationModal';
import { BadgeService } from '../../services/BadgeService';
import { Badge } from '../../types';

describe('BadgeCelebrationModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Affiche le pop-up centré avec icône, nom, message et bouton Super !', async () => {
    const markSpy = vi.spyOn(BadgeService, 'markBadgeCelebrated').mockResolvedValue(true);

    render(<BadgeCelebrationModal />);

    // Initialement masqué
    expect(screen.queryByText('Nouveau Badge Débloqué !')).toBeNull();

    // Déclencher l'événement de célébration
    const testBadge: Badge = {
      id: 'b1',
      name: 'Premier Signalement',
      description: 'A publié au moins un signalement utile sur le réseau AfriSOS.',
      icon: '🚩',
      category: 'reporter',
      unlocked: true,
      unlockedAt: '2026-11-05T12:00:00.000Z',
      congratsMessage: 'Bravo pour votre premier signalement civique !'
    };

    window.dispatchEvent(new CustomEvent('afrisos_celebrate_badges', {
      detail: { badges: [testBadge] }
    }));

    // Le pop-up apparaît
    await waitFor(() => {
      expect(screen.getByText('Nouveau Badge Débloqué !')).toBeDefined();
    });

    expect(screen.getByText('Premier Signalement')).toBeDefined();
    expect(screen.getByText('🚩')).toBeDefined();
    expect(screen.getByText(/Bravo pour votre premier signalement civique/)).toBeDefined();
    expect(screen.getByRole('button', { name: /Super !/i })).toBeDefined();

    // Clic sur Super !
    fireEvent.click(screen.getByRole('button', { name: /Super !/i }));

    await waitFor(() => {
      expect(markSpy).toHaveBeenCalledWith('b1');
    });

    // Le pop-up disparaît
    await waitFor(() => {
      expect(screen.queryByText('Nouveau Badge Débloqué !')).toBeNull();
    });
  });

  it('2. Rattrapage groupé : affiche UN SEUL pop-up de synthèse pour plusieurs badges avec validation en une seule fois', async () => {
    const markBatchSpy = vi.spyOn(BadgeService, 'markBadgesCelebrated').mockResolvedValue(true);

    render(<BadgeCelebrationModal />);

    const badge1: Badge = {
      id: 'b1',
      name: 'Premier Signalement',
      description: 'Desc 1',
      icon: '🚩',
      tier: 'bronze',
      category: 'reporter',
      unlocked: true,
      congratsMessage: 'Félicitations pour le premier !'
    };

    const badge2: Badge = {
      id: 'b4',
      name: 'Observateur Vigilant',
      description: 'Desc 2',
      icon: '👁️',
      tier: 'bronze',
      category: 'community',
      unlocked: true,
      congratsMessage: 'Félicitations pour la vigilance !'
    };

    window.dispatchEvent(new CustomEvent('afrisos_celebrate_badges', {
      detail: { badges: [badge1, badge2] }
    }));

    // Pop-up de synthèse affiché (pas de pop-ups successifs)
    await waitFor(() => {
      expect(screen.getByText(/Tu as débloqué 2 badges !/)).toBeDefined();
    });

    // Les deux badges sont listés dans la vue de synthèse
    expect(screen.getByText('Premier Signalement')).toBeDefined();
    expect(screen.getByText('Observateur Vigilant')).toBeDefined();
    expect(screen.getByText('Desc 1')).toBeDefined();
    expect(screen.getByText('Desc 2')).toBeDefined();

    // Bouton unique de validation groupée
    const submitBtn = screen.getByRole('button', { name: /Super ! Tout valider \(2\)/i });
    expect(submitBtn).toBeDefined();

    // Clic sur le bouton unique
    fireEvent.click(submitBtn);

    // Valide tous les badges en un seul appel batch
    await waitFor(() => {
      expect(markBatchSpy).toHaveBeenCalledWith(['b1', 'b4']);
    });

    // Pop-up fermé immédiatement
    await waitFor(() => {
      expect(screen.queryByText(/Tu as débloqué 2 badges !/)).toBeNull();
    });
  });
});
