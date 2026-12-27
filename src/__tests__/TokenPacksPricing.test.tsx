import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

const mockPacksSnapshotDocs: Array<{ id: string; data: () => any }> = [];

vi.mock('firebase/auth', () => ({
  getAuth: () => ({
    currentUser: {
      uid: 'citizen_buyer_1',
      getIdToken: vi.fn().mockResolvedValue('mock-jwt-token')
    }
  })
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: any, name: string) => ({ __col: name }),
  doc: (_db: any, ...segments: string[]) => ({ __doc: segments.join('/') }),
  onSnapshot: (target: any, onNext: (snap: any) => void) => {
    if (target?.__col === 'tokenPacks') {
      onNext({
        empty: mockPacksSnapshotDocs.length === 0,
        forEach: (cb: (d: any) => void) => mockPacksSnapshotDocs.forEach(cb)
      });
    } else {
      onNext({
        exists: () => true,
        data: () => ({ balance: 250 })
      });
    }
    return () => {};
  }
}));

vi.mock('../config/firebase', () => ({
  auth: {
    currentUser: {
      uid: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      getIdToken: vi.fn().mockResolvedValue('founder-jwt-token')
    }
  },
  db: null
}));

vi.mock('../config/founder', () => ({
  useSupremeFounderClaim: () => true,
  FOUNDER_UID: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
  SUPER_FOUNDER_EMAIL: 'Jhs.kmj7@gmail.com',
  isSupremeFounder: () => false
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModuleStatus: () => 'ACTIVE',
    setModuleStatus: vi.fn(),
    isModuleCitizenVisible: () => true,
    setModuleCitizenVisibility: vi.fn(),
    isSuperFounder: false
  })
}));

import {
  getEffectivePrice as clientGetEffectivePrice,
  isOfferActive,
  TokenPackConfig
} from '../config/avatarShop';
import { getEffectivePrice as serverGetEffectivePrice } from '../../server';
import {
  CosmeticTokenSatchelModal,
  sortTokenPacks
} from '../components/Wallet/CosmeticTokenSatchelModal';
import {
  TokenPricingManagerPanel,
  computePackDiscountPercent,
  formatPackDiscountBadge,
  formatPackPricingPreview
} from '../components/founder/TokenPricingManagerPanel';

describe('Tarification des packs de jetons — Offres permanentes, Expirées, Tri, Facturation & Aperçu Fondateur', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPacksSnapshotDocs.length = 0;
  });

  it('1. Offre sans date de fin (offerEndsAt vide ou null) = prix réduit (les 2 copies client & serveur ont un comportement identique)', () => {
    const permanentPackWithCrossedPrice: TokenPackConfig = {
      id: 'pack_1000',
      label: 'Pack Souverain 1000',
      tokens: 1000,
      priceXof: 3000,
      originalPriceXof: 5000,
      offerEndsAt: null,
      active: true,
      sortOrder: 1
    };

    expect(isOfferActive(permanentPackWithCrossedPrice)).toBe(true);
    expect(clientGetEffectivePrice(permanentPackWithCrossedPrice)).toBe(3000);
    expect(serverGetEffectivePrice(permanentPackWithCrossedPrice)).toBe(3000);

    const permanentPackWithEmptyString: TokenPackConfig = {
      ...permanentPackWithCrossedPrice,
      offerEndsAt: ''
    };
    expect(isOfferActive(permanentPackWithEmptyString)).toBe(true);
    expect(clientGetEffectivePrice(permanentPackWithEmptyString)).toBe(3000);
    expect(serverGetEffectivePrice(permanentPackWithEmptyString)).toBe(3000);

    const permanentBaseOfferItem = {
      basePrice: 5000,
      offerPrice: 3000,
      offerEndsAt: null
    };
    expect(isOfferActive(permanentBaseOfferItem)).toBe(true);
    expect(clientGetEffectivePrice(permanentBaseOfferItem)).toBe(3000);
    expect(serverGetEffectivePrice(permanentBaseOfferItem)).toBe(3000);
  });

  it('2. Offre expirée (offerEndsAt dans le passé) = prix de base (les 2 copies client & serveur)', () => {
    const nowMs = new Date('2026-11-04T12:00:00.000Z').getTime();
    const pastIso = '2026-10-01T00:00:00.000Z';

    const expiredPack: TokenPackConfig = {
      id: 'pack_1000_exp',
      label: 'Pack Expiré',
      tokens: 1000,
      priceXof: 3000,
      originalPriceXof: 5000,
      offerEndsAt: pastIso,
      active: true,
      sortOrder: 1
    };

    expect(isOfferActive(expiredPack, nowMs)).toBe(false);
    expect(clientGetEffectivePrice(expiredPack, nowMs)).toBe(5000);
    expect(serverGetEffectivePrice(expiredPack, nowMs)).toBe(5000);

    const expiredBaseOffer = {
      basePrice: 5000,
      offerPrice: 3000,
      offerEndsAt: pastIso
    };
    expect(isOfferActive(expiredBaseOffer, nowMs)).toBe(false);
    expect(clientGetEffectivePrice(expiredBaseOffer, nowMs)).toBe(5000);
    expect(serverGetEffectivePrice(expiredBaseOffer, nowMs)).toBe(5000);
  });

  it('3. Tri correct de la boutique : par nombre de jetons croissant, puis par prix effectif croissant', () => {
    const unsortedPacks: TokenPackConfig[] = [
      { id: 'p_2000', label: 'Pack 2000', tokens: 2000, priceXof: 5000, active: true, sortOrder: 1 },
      { id: 'p_500_expensive', label: 'Pack 500 Standard', tokens: 500, priceXof: 2500, active: true, sortOrder: 2 },
      { id: 'p_100', label: 'Pack 100', tokens: 100, priceXof: 500, active: true, sortOrder: 4 },
      { id: 'p_500_promo', label: 'Pack 500 Promo', tokens: 500, priceXof: 1500, originalPriceXof: 2500, offerEndsAt: null, active: true, sortOrder: 3 }
    ];

    const sorted = sortTokenPacks(unsortedPacks);
    expect(sorted.map((p) => p.id)).toEqual([
      'p_100',
      'p_500_promo',
      'p_500_expensive',
      'p_2000'
    ]);
  });

  it('4. Prix facturé = prix affiché, et relecture complète de label, badge, specialOfferLabel et isSpecialOffer dans la boutique', async () => {
    const customPack: TokenPackConfig = {
      id: 'pack_1000_special',
      label: 'Coffre Royal 1000',
      tokens: 1000,
      priceXof: 3000,
      originalPriceXof: 5000,
      badge: '-40 %',
      isSpecialOffer: true,
      specialOfferLabel: '🔥 Promo Souveraine',
      offerEndsAt: null,
      popular: true,
      active: true,
      sortOrder: 1
    };

    mockPacksSnapshotDocs.push({
      id: customPack.id,
      data: () => customPack
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        packId: customPack.id,
        tokenAmount: 1000,
        priceXofPaid: serverGetEffectivePrice(customPack),
        newTokenBalance: 1250,
        newXofBalance: 7000,
        message: 'Achat réussi'
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <CosmeticTokenSatchelModal
        isOpen={true}
        onClose={vi.fn()}
        currentUserId="citizen_buyer_1"
        availableXofBalance={10000}
      />
    );

    // Vérifie que label, badge, specialOfferLabel et isSpecialOffer sont bien relus et affichés
    expect(screen.getByText('Coffre Royal 1000')).toBeTruthy();
    expect(screen.getByText('-40 %')).toBeTruthy();
    expect(screen.getByText('🔥 Promo Souveraine')).toBeTruthy();

    // Vérifie que le prix affiché dans la boutique et le prix facturé par le serveur proviennent de la même fonction
    const displayedEffectivePrice = clientGetEffectivePrice(customPack);
    const billedServerPrice = serverGetEffectivePrice(customPack);
    expect(displayedEffectivePrice).toBe(3000);
    expect(billedServerPrice).toBe(displayedEffectivePrice);

    // Déclenche l'achat et vérifie que expectedPriceXof envoyé à /api/boutique/tokens/buy = 3000 (= serverPriceXof)
    const buyButton = screen.getByRole('button', { name: /Acheter/i });
    fireEvent.click(buyButton);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/boutique/tokens/buy',
        expect.objectContaining({
          method: 'POST'
        })
      );
    });

    const callArgs = fetchMock.mock.calls.find((c) => c[0] === '/api/boutique/tokens/buy');
    expect(callArgs).toBeDefined();
    const sentBody = JSON.parse(callArgs![1].body);
    expect(sentBody.packId).toBe('pack_1000_special');
    expect(sentBody.expectedPriceXof).toBe(billedServerPrice);
    expect(sentBody.expectedPriceXof).toBe(3000);
    expect(sentBody.expectedTokens).toBe(1000);
  });

  it('5. Pack 1000 jetons 5000/3000 = -40 % et aperçu « 1000 jetons — 5 000 F barré — 3 000 F (-40 %) » dans le formulaire fondateur', () => {
    expect(computePackDiscountPercent(5000, 3000)).toBe(40);
    expect(formatPackDiscountBadge(5000, 3000)).toBe('-40 %');
    expect(
      formatPackPricingPreview({
        tokens: 1000,
        originalPriceXof: 5000,
        priceXof: 3000
      })
    ).toBe('1000 jetons — 5 000 F barré — 3 000 F (-40 %)');

    render(<TokenPricingManagerPanel />);

    // Ouvre le formulaire de création de pack
    const newOfferBtn = screen.getByRole('button', { name: /Nouvelle Offre/i });
    fireEvent.click(newOfferBtn);

    const previewEl = screen.getByTestId('new-pack-pricing-preview');
    expect(previewEl.textContent).toContain('1000 jetons — 5 000 F barré — 3 000 F (-40 %)');
    expect(previewEl.textContent).toContain('sans limite');
  });
});
