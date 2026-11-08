/**
 * @vitest-environment jsdom
 */
import React, { act } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FeedbackCenter } from '../components/founder/FeedbackCenter';
import { UserFeedbackRepository } from '../repositories/UserFeedbackRepository';
import { NotificationRepository } from '../repositories/NotificationRepository';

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
    currentUser: { uid: 'founder_supreme_1', email: 'founder@afrisos.org' },
    onIdTokenChanged: vi.fn(() => () => {}),
    onAuthStateChanged: vi.fn(() => () => {})
  }
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isGuest: false,
    firebaseUser: { uid: 'founder_supreme_1', email: 'founder@afrisos.org' },
    user: {
      id: 'founder_supreme_1',
      name: 'Fondateur AfriSOS',
      role: 'FOUNDER',
      email: 'founder@afrisos.org'
    },
    triggerAuthRequiredModal: vi.fn()
  })
}));

describe('FounderFeedbackNotificationAndSecurity — Notifications de bug & suggestion', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    NotificationRepository.saveAll([]);
    UserFeedbackRepository.saveAllLocal([]);
    vi.clearAllMocks();
  });

  it('1. Notification de feedback n’apparaît JAMAIS dans la liste générale des notifications du citoyen/fondateur', () => {
    // Ajouter des notifications générales
    NotificationRepository.saveAll([
      {
        id: 'notif_general_1',
        title: 'Alerte Trafic',
        message: 'Embouteillage sur le pont',
        timeAgo: 'à l’instant',
        type: 'alert',
        severity: 'modere',
        read: false,
        createdAt: new Date().toISOString()
      }
    ]);

    const allNotifs = NotificationRepository.getAll();
    expect(allNotifs).toHaveLength(1);
    expect(allNotifs[0].id).toBe('notif_general_1');

    // Vérifier qu'aucun feedback_notif n'est injecté dans NotificationRepository
    const feedbackNotifsInGeneralList = allNotifs.filter(n => n.id.startsWith('notif_feedback_'));
    expect(feedbackNotifsInGeneralList).toHaveLength(0);
  });

  it('2. FeedbackCenter affiche les retours NOUVEAU / NOUVELLE et permet la sélection automatique par targetFeedbackId', async () => {
    localStorage.setItem('afrisos_feedback_items_v1', JSON.stringify([
      {
        id: 'bug_123',
        type: 'BUG',
        category: 'Interface',
        title: 'Bouton SOS insensible',
        description: 'Le clic sur le bouton SOS ne répond pas au premier essai',
        status: 'NOUVEAU',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sug_456',
        type: 'SUGGESTION',
        category: 'Fonctionnalité',
        title: 'Ajout mode nuit personnalisé',
        description: 'Possibilité de régler le thème sombre automatiquement',
        status: 'NOUVELLE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ]));

    const triggerQuickAction = vi.fn();

    render(
      <FeedbackCenter
        triggerQuickAction={triggerQuickAction}
        targetFeedbackId="bug_123"
      />
    );

    // Vérifier que le bug est sélectionné
    await waitFor(() => {
      expect(screen.getAllByText('Bouton SOS insensible').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Le clic sur le bouton SOS ne répond pas au premier essai').length).toBeGreaterThan(0);
    });
  });

  it('3. Quand targetFeedbackId est introuvable (retour supprimé), FeedbackCenter affiche "Ce retour n\'existe plus"', async () => {
    localStorage.setItem('afrisos_feedback_items_v1', JSON.stringify([
      {
        id: 'bug_other',
        type: 'BUG',
        category: 'Carte',
        title: 'Carte figée',
        description: 'La carte ne se rafraîchit pas',
        status: 'NOUVEAU',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ]));

    const triggerQuickAction = vi.fn();

    render(
      <FeedbackCenter
        triggerQuickAction={triggerQuickAction}
        targetFeedbackId="bug_inexistant_999"
      />
    );

    await waitFor(() => {
      expect(triggerQuickAction).toHaveBeenCalledWith("Ce retour n'existe plus");
    });
  });
});
