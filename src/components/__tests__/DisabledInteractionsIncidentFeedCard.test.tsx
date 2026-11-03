/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FeedCard } from '../shared/FeedCard';
import { PublicationService } from '../../services/PublicationService';
import { addIncident, voteIncident, getStoredIncidents } from '../../utils/storage';
import { SentinelleUser } from '../../types';

vi.mock('../../hooks/useLiveAvatar', () => ({
  useLiveAvatar: (_userId?: string, fallback?: string) => fallback || ''
}));

const mockUser: SentinelleUser = {
  id: 'u20charfirebaseuid12345678',
  name: 'Citoyen Veilleur',
  publicPseudo: 'Veilleur-1234',
  email: 'citoyen@afrisos.org',
  role: 'USER',
  points: 10,
  trustScore: 80,
  totalReports: 1,
  badges: [],
  level: 'Nouveau',
  avatar: '',
  city: 'Abidjan',
  district: 'Cocody',
  badgeTitle: 'Citoyen',
  isVerified: true
} as any;

const mockFirebaseUser = {
  uid: 'u20charfirebaseuid12345678',
  email: 'citoyen@afrisos.org'
};

describe('Interactions désactivées sur carte issue d\'un incident (likesDisabled & commentsDisabled)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('ne montre pas le bouton J\'aime sur une carte unifiée issue d\'un incident avec likesDisabled: true, et refuse un voteIncident forcé', async () => {
    // 1. Création d'un incident avec likesDisabled: true
    const { newIncident } = addIncident({
      title: 'Incident route barricadée',
      description: 'Chaussée bloquée par chutes d obus',
      type: 'accident',
      severity: 'eleve',
      authorId: 'u20charfirebaseuid12345678',
      location: {
        lat: 5.35,
        lng: -4.00,
        addressName: 'Abidjan',
        city: 'Abidjan',
        district: 'Cocody'
      },
      city: 'Abidjan',
      district: 'Cocody',
      likesDisabled: true,
      commentsDisabled: true,
      allowLikes: false,
      allowComments: false
    } as any);

    expect(newIncident).toBeTruthy();
    expect(newIncident.likesDisabled).toBe(true);

    // 2. Conversion en carte unifiée via PublicationService.getUnifiedPublications
    const unifiedPubs = PublicationService.getUnifiedPublications(mockUser, mockFirebaseUser, [newIncident]);
    expect(unifiedPubs.length).toBeGreaterThan(0);

    const cardPub = unifiedPubs.find(p => p.id === newIncident.id || p.incidentId === newIncident.id);
    expect(cardPub).toBeTruthy();
    expect(cardPub?.likesDisabled).toBe(true);
    expect(cardPub?.commentsDisabled).toBe(true);

    // 3. Rendu du FeedCard
    render(
      <FeedCard
        publication={cardPub!}
        currentUser={mockUser}
        firebaseUser={mockFirebaseUser as any}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
      />
    );

    // Vérification : L'indicateur "Votes désactivés" est affiché à la place des boutons de vote
    expect(screen.getByTestId(`feed-likes-disabled-${cardPub!.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`vote-button-confirm-${cardPub!.id}`)).toBeNull();

    // 4. Tentative de vote forcé via voteIncident (contournement du bouton UI)
    const initialIncidents = getStoredIncidents();
    const incBefore = initialIncidents.find(i => i.id === newIncident.id);
    expect(incBefore?.confirmationsCount).toBe(0);

    const voteRes = await voteIncident(newIncident.id, 'confirm', 'u20charfirebaseuid87654321');
    
    // Preuve : Le vote forcé est strictement REFUSÉ et les compteurs ne changent pas
    const incAfter = voteRes.incidents.find(i => i.id === newIncident.id);
    expect(incAfter?.confirmationsCount).toBe(0);
    expect(incAfter?.confirmerIds || []).not.toContain('u20charfirebaseuid87654321');
  });
});
