import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { isFaqCategoryEnabled, FAQCategoryData } from '../../services/faqConfigService';
import * as faqService from '../../services/faqConfigService';
import { FaqQuestionsManager } from '../founder/FaqQuestionsManager';
import { HelpSupportView } from '../Views/HelpSupportView';

describe('FAQ Category Disable / Enable Feature', () => {
  const mockCategories: FAQCategoryData[] = [
    {
      id: 'signalement_sos',
      title: '🚨 Signalements & SOS',
      description: 'Déclenchement d’alerte',
      enabled: true,
      items: [
        { id: 'q1', question: 'Comment signaler un incident ?', answer: 'Appuyez sur le bouton central' }
      ]
    },
    {
      id: 'carte',
      title: '🗺️ Carte & Territoires',
      description: 'Navigation cartographique',
      enabled: true,
      items: [
        { id: 'q2', question: 'Comment utiliser la carte interactive ?', answer: 'Ouvrez l’onglet Carte' }
      ]
    },
    {
      id: 'wallet',
      title: '💰 Wallet & Paiements',
      description: 'Recharges Mobile Money',
      enabled: false, // EXPLICITLY DISABLED
      items: [
        { id: 'q3', question: 'Comment recharger mon portefeuille ?', answer: 'Allez dans Wallet' }
      ]
    }
  ];

  it('1. isFaqCategoryEnabled correctly evaluates enabled status', () => {
    expect(isFaqCategoryEnabled(mockCategories[0])).toBe(true);
    expect(isFaqCategoryEnabled(mockCategories[1])).toBe(true);
    expect(isFaqCategoryEnabled(mockCategories[2])).toBe(false);
    expect(isFaqCategoryEnabled({ id: 'test', title: 'Test', description: '', items: [] })).toBe(true);
    expect(isFaqCategoryEnabled(null)).toBe(false);
  });

  it('2. FaqQuestionsManager displays Désactiver / Activer buttons and allows founder to toggle category status', async () => {
    vi.spyOn(faqService, 'subscribeToFaqSettings').mockImplementation((cb) => {
      cb(mockCategories);
      return () => {};
    });
    const saveSpy = vi.spyOn(faqService, 'saveFaqSettings').mockResolvedValue(undefined);
    const notifySpy = vi.fn();

    render(<FaqQuestionsManager onNotify={notifySpy} />);

    // Verify title and stats
    expect(screen.getByText(/Gestion Intégrale de la FAQ/i)).toBeTruthy();

    // Verify presence of buttons
    const deactiverButtons = screen.getAllByRole('button', { name: /Désactiver/i });
    expect(deactiverButtons.length).toBeGreaterThan(0);

    const activerButtons = screen.getAllByRole('button', { name: /Activer/i });
    expect(activerButtons.length).toBeGreaterThan(0);

    // Click "Désactiver" on an active category
    fireEvent.click(deactiverButtons[0]);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });

    // The saved categories should have the first item disabled
    const savedData = saveSpy.mock.calls[0][0];
    expect(savedData[0].enabled).toBe(false);
  });

  it('3. HelpSupportView hides disabled FAQ category and its questions from citizen view', async () => {
    vi.spyOn(faqService, 'subscribeToFaqSettings').mockImplementation((cb) => {
      cb(mockCategories);
      return () => {};
    });

    const mockUser: any = {
      id: 'citizen-1',
      displayName: 'Amadou Koné',
      email: 'amadou@example.com'
    };

    render(
      <HelpSupportView
        onBack={vi.fn()}
        user={mockUser}
        onOpenSupportChat={vi.fn()}
      />
    );

    // Active categories should appear
    expect(screen.getByText('Comment signaler un incident ?')).toBeTruthy();
    expect(screen.getByText('Comment utiliser la carte interactive ?')).toBeTruthy();

    // Disabled category questions MUST NOT appear in citizen view!
    expect(screen.queryByText('Comment recharger mon portefeuille ?')).toBeNull();
  });
});
