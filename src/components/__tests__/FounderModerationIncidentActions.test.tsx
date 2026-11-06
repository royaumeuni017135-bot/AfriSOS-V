import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ModerationCenter } from '../founder/ModerationCenter';
import { Incident } from '../../types';

vi.mock('../../config/firebase', () => ({
  db: {},
  auth: { currentUser: null }
}));

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(() => () => {}),
  onAuthStateChanged: vi.fn(() => () => {}),
  getAuth: vi.fn()
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  onSnapshot: vi.fn(() => () => {})
}));

vi.mock('../../hooks/useFounderPendingCounts', () => ({
  useFounderPendingCounts: () => ({
    archiveDoc: vi.fn(),
    unarchiveDoc: vi.fn(),
    notificationState: { archived: {} }
  })
}));

vi.mock('../../repositories/PublicationRepository', () => ({
  PublicationRepository: {
    getAll: () => [],
    subscribe: () => () => {},
    delete: vi.fn().mockResolvedValue({ success: true })
  }
}));

vi.mock('../../services/IncidentTrustService', () => ({
  markIncidentAsFalse: vi.fn().mockResolvedValue({ success: true }),
  calculateIncidentTrust: vi.fn().mockReturnValue({ score: 50, status: 'en_verification' })
}));

import { markIncidentAsFalse } from '../../services/IncidentTrustService';

describe('ModerationCenter — Séparation des actions Fondateur (Archiver vs Rejeter Faux)', () => {
  const mockSuspectIncident: Incident = {
    id: 'inc_suspect_test_42',
    authorId: 'author_42',
    title: 'Incendie suspect signalé',
    description: 'Fumée épaisse constatée près du marché',
    type: 'incendie',
    severity: 'critique',
    location: {
      lat: 5.35,
      lng: -4.01,
      city: 'Abidjan',
      addressName: 'Adjamé'
    },
    authorName: 'Citoyen 42',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    confirmationsCount: 0,
    contestationsCount: 2,
    confidenceStatus: 'en_verification',
    authorLevel: 'Observateur'
  };

  const onCertifyIncident = vi.fn();
  const onArchiveIncident = vi.fn();
  const onRejectIncidentAsFalse = vi.fn().mockResolvedValue(undefined);
  const triggerQuickAction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Onglet suspects : cliquer sur "Archiver" retire sans appeler markIncidentAsFalse (aucune pénalité)', async () => {
    render(
      <ModerationCenter
        incidents={[mockSuspectIncident]}
        onCertifyIncident={onCertifyIncident}
        onArchiveIncident={onArchiveIncident}
        onRejectIncidentAsFalse={onRejectIncidentAsFalse}
        triggerQuickAction={triggerQuickAction}
      />
    );

    // Basculer sur l'onglet "Incidents suspects"
    const suspectsTabBtn = screen.getByRole('button', { name: /incidents suspects/i });
    fireEvent.click(suspectsTabBtn);

    // Trouver le bouton "Archiver"
    const archiveBtn = screen.getByTestId(`btn-archive-incident-${mockSuspectIncident.id}`);
    expect(archiveBtn).toBeTruthy();
    expect(archiveBtn.textContent).toContain('Archiver');

    fireEvent.click(archiveBtn);

    await waitFor(() => {
      expect(onArchiveIncident).toHaveBeenCalledWith(mockSuspectIncident.id);
    });

    // markIncidentAsFalse ne doit JAMAIS être appelé lors d'un simple archivage
    expect(markIncidentAsFalse).not.toHaveBeenCalled();
    expect(onRejectIncidentAsFalse).not.toHaveBeenCalled();
    expect(triggerQuickAction).toHaveBeenCalledWith(expect.stringContaining('sans pénalité'));
  });

  it('2. Onglet suspects : cliquer sur "Rejeter (Faux)" ouvre la confirmation, puis confirme et appelle le rejet (-15 pts)', async () => {
    render(
      <ModerationCenter
        incidents={[mockSuspectIncident]}
        onCertifyIncident={onCertifyIncident}
        onArchiveIncident={onArchiveIncident}
        onRejectIncidentAsFalse={onRejectIncidentAsFalse}
        triggerQuickAction={triggerQuickAction}
      />
    );

    // Basculer sur l'onglet "Incidents suspects"
    const suspectsTabBtn = screen.getByRole('button', { name: /incidents suspects/i });
    fireEvent.click(suspectsTabBtn);

    // Trouver le bouton "Rejeter (Faux)"
    const rejectBtn = screen.getByTestId(`btn-reject-false-incident-${mockSuspectIncident.id}`);
    expect(rejectBtn).toBeTruthy();
    expect(rejectBtn.textContent).toContain('Rejeter (Faux)');

    // Clic initial -> la modale s'ouvre avec le message exact
    fireEvent.click(rejectBtn);

    const modal = screen.getByTestId('reject-confirm-modal');
    expect(modal).toBeTruthy();
    expect(screen.getByTestId('reject-confirm-text').textContent).toBe(
      "Cela retire 15 points de fiabilité à l'auteur. Confirmer ?"
    );

    // Clic sur "Confirmer"
    const confirmBtn = screen.getByTestId('btn-confirm-reject-false');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onRejectIncidentAsFalse).toHaveBeenCalledWith(mockSuspectIncident.id);
    });

    expect(triggerQuickAction).toHaveBeenCalledWith(expect.stringContaining('-15 pts'));
  });
});
