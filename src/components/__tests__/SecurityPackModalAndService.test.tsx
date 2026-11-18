import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  purchasePack,
  resetSecurityPackPurchaseAttempt
} from '../../services/securityPackService';
import { SecurityPackModal } from '../SecurityPackModal';
import { DEFAULT_SECURITY_PACKS, DEFAULT_SECURITY_SETTINGS } from '../../config/securityPacks';

vi.mock('../../config/firebase', () => ({
  auth: {
    currentUser: {
      uid: 'user-test-123',
      getIdToken: vi.fn().mockResolvedValue('mock-firebase-token')
    }
  },
  db: null
}));

vi.mock('../../config/founder', () => ({
  FOUNDER_UID: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
  SUPER_FOUNDER_EMAIL: 'Jhs.kmj7@gmail.com',
  isSupremeFounder: () => false,
  useSupremeFounderClaim: () => false
}));

vi.mock('../../hooks/useWalletBalance', () => ({
  useWalletBalance: () => ({
    creditAccount: { availableCredits: 500, reservedCredits: 0 },
    loading: false,
    error: null
  })
}));

vi.mock('../ModuleStatusGuard', () => ({
  ModuleStatusGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

describe('securityPackService & SecurityPackModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSecurityPackPurchaseAttempt();
  });

  describe('securityPackService.purchasePack', () => {
    it('génère une clé d’idempotence par tentative et la réutilise lors d’un nouvel essai après erreur réseau', async () => {
      const fetchMock = vi.fn()
        .mockRejectedValueOnce(new Error('Network offline'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'Pack Sécurité activé avec succès !',
            newXofBalance: 4000
          })
        });
      vi.stubGlobal('fetch', fetchMock);

      const attempt1 = await purchasePack('sec_monthly', 1000);
      expect(attempt1.status).toBe('ERROR');
      expect(attempt1.idempotencyKey).toBeTruthy();

      const attempt2 = await purchasePack('sec_monthly', 1000);
      expect(attempt2.status).toBe('SUCCESS');
      expect(attempt2.idempotencyKey).toBe(attempt1.idempotencyKey);

      const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
      const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
      expect(firstBody.idempotencyKey).toBe(secondBody.idempotencyKey);
    });

    it('gère le code HTTP 409 (changement de prix) et renvoie PRICE_CHANGED avec serverPriceXof', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          success: false,
          error: 'Le prix du pack a changé.',
          serverPriceXof: 1500
        })
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await purchasePack('sec_monthly', 1000);
      expect(res.status).toBe('PRICE_CHANGED');
      expect(res.success).toBe(false);
      expect(res.serverPriceXof).toBe(1500);
    });
  });

  describe('SecurityPackModal', () => {
    it('affiche l’offre gratuite, la liste des packs actifs et l’état de solde insuffisant', async () => {
      const fetchMock = vi.fn((url: string) => {
        if (url === '/api/security-packs') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              packs: DEFAULT_SECURITY_PACKS,
              settings: DEFAULT_SECURITY_SETTINGS
            })
          });
        }
        if (url === '/api/security-packs/me') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              entitlement: null,
              effective: {
                plan: 'free',
                dailySosSmsLimit: 2,
                maxAutoContacts: 3
              },
              usedToday: 1
            })
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true })
        });
      });
      vi.stubGlobal('fetch', fetchMock);

      const onOpenRecharge = vi.fn();

      render(
        <SecurityPackModal
          isOpen={true}
          onClose={vi.fn()}
          currentUserId="user-test-123"
          availableXofBalance={500}
          onOpenRecharge={onOpenRecharge}
        />
      );

      await waitFor(() => {
        expect(
          screen.getAllByText(/jusqu'à 6/i).length
        ).toBeGreaterThan(0);
      });

      expect(screen.getByText(/Alertes aujourd'hui : 1 sur 2/i)).toBeTruthy();
      expect(screen.getByText(/Comment ça marche \?/i)).toBeTruthy();
      // L'explication sort maintenant dans une bulle : on touche le bouton pour la lire.
      fireEvent.click(screen.getByText(/Comment ça marche \?/i));
      expect(
        screen.getByText(
          /Chaque alerte SOS envoie un SMS à chacun de vos contacts de confiance/i
        )
      ).toBeTruthy();
      expect(
        screen.getByText(
          /Pack Mensuel : 6 alertes × 5 contacts = 30 SMS par jour ; sur 30 jours, 900 SMS au maximum\./i
        )
      ).toBeTruthy();

      expect(screen.getByText('Pack Sécurité Mensuel')).toBeTruthy();
      expect(screen.getByText('Pack Sécurité Trimestriel')).toBeTruthy();
      expect(screen.getByText('Pack Sécurité Annuel')).toBeTruthy();

      // Vérifie les calculs de totaux (30 SMS par jour ; 900, 2700, 10950 SMS au maximum)
      expect(screen.getAllByText("jusqu'à 30").length).toBeGreaterThan(0);
      expect(screen.getByText(/jusqu'à 900 \(plafond, pas une obligation\)/i)).toBeTruthy();
      expect(screen.getByText(/jusqu'à 2700 \(plafond, pas une obligation\)/i)).toBeTruthy();
      expect(screen.getByText(/jusqu'à 10950 \(plafond, pas une obligation\)/i)).toBeTruthy();

      expect(
        screen.getByText(
          /Toujours gratuits : alerte au fondateur, numéros d'urgence, envoi manuel par SMS ou WhatsApp\./i
        )
      ).toBeTruthy();

      const activerButtons = screen.getAllByRole('button', { name: /Activer/i });
      fireEvent.click(activerButtons[0]);

      await waitFor(() => {
        expect(screen.getByText(/Confirmation d['’]activation/i)).toBeTruthy();
      });

      const rechargeBtns = screen.getAllByRole('button', { name: /Recharger mon portefeuille/i });
      expect(rechargeBtns.length).toBeGreaterThan(0);

      fireEvent.click(rechargeBtns[0]);
      expect(onOpenRecharge).toHaveBeenCalledTimes(1);
    });

    it('calcule correctement les plafonds de SMS pour les 3 packs exemple', () => {
      // Pack Mensuel : 30 jours, 6 alertes/jour, 5 contacts
      const monthly = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_monthly')!;
      const monthlyDaily = monthly.dailySosSmsLimit * monthly.maxAutoContacts;
      const monthlyTotal = monthlyDaily * monthly.durationDays;
      expect(monthlyDaily).toBe(30);
      expect(monthlyTotal).toBe(900);

      // Pack Trimestriel : 90 jours, 6 alertes/jour, 5 contacts
      const quarterly = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_quarterly')!;
      const quarterlyDaily = quarterly.dailySosSmsLimit * quarterly.maxAutoContacts;
      const quarterlyTotal = quarterlyDaily * quarterly.durationDays;
      expect(quarterlyDaily).toBe(30);
      expect(quarterlyTotal).toBe(2700);

      // Pack Annuel : 365 jours, 6 alertes/jour, 5 contacts
      const yearly = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_yearly')!;
      const yearlyDaily = yearly.dailySosSmsLimit * yearly.maxAutoContacts;
      const yearlyTotal = yearlyDaily * yearly.durationDays;
      expect(yearlyDaily).toBe(30);
      expect(yearlyTotal).toBe(10950);
    });
  });
});
